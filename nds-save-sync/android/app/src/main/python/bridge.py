"""Runs nds_sync inside the Android app: its prompts become dialogs, its output
goes to the app's log."""
import re
import sys
from pathlib import Path

import nds_sync as n

ui = None
WORDS = [
    (r"run: nds_sync\.py (login|setup)", "tap More > Sign in to Google"),
    (r"run: nds_sync\.py add", "tap Add a save location"),
    (r"\. Preview with: nds_sync\.py status", ". Tap Sync now when ready"),
    (r"The other one is still in: nds_sync\.py history .*", "The other one is in More > Earlier saves"),
]


class Log:
    def write(self, text):
        for old, new in WORDS:
            text = re.sub(old, new, text)
        if text:
            ui.log(text)
        return len(text)

    def flush(self):
        pass


class Cancelled(n.SyncError):
    pass


def ask(text, default=None):
    got = ui.ask(text, default or "", "password" in text.lower())
    if got is None:
        raise Cancelled("cancelled")
    return got.strip() or default or ""


def choose(text, options):
    i = ui.choose(text, list(options))
    return None if i < 0 else i


def yes(text):
    i = choose(text, ["Yes", "No"])
    if i is None:
        raise Cancelled("cancelled")
    return i == 0


def ask_folder(text):
    """Browse folders, one tap at a time."""
    here = root = Path(str(ui.storage()))
    while True:
        try:
            subs = sorted((p for p in here.iterdir() if p.is_dir() and p.name[0] != "."),
                          key=lambda p: p.name.lower())
            files = sum(p.is_file() for p in here.iterdir())
        except OSError:
            subs, files = [], 0
        up = here != root
        i = choose("%s\n%s" % (text, here),
                   ["\u2714 Use this folder (%d files)" % files] + ["\u2191 Up"] * up
                   + ["\U0001F4C1 " + p.name for p in subs])
        if i is None:
            # An SD card has a path of its own outside the main storage.
            if yes("Type the folder's path instead (for an SD card)?"):
                return ask("Full path, e.g. /storage/1234-ABCD/saves", str(here))
            raise Cancelled("cancelled")
        if i == 0:
            return str(here)
        here = here.parent if up and i == 1 else subs[i - 1 - up]


def start(activity, home, model):
    global ui
    ui = activity
    sys.stdout = sys.stderr = Log()
    n.HOME = Path(home)
    n.ask, n.choose, n.yes, n.ask_folder = ask, choose, yes, ask_folder
    n.show_code = lambda url, code: ui.showCode(url, code)
    n.conflict_help = lambda target, game: ""
    config = n.load_config()
    if not config.get("device"):
        config["device"] = model
        n.save_config(config)


def signed_in():
    return bool(n.load_config().get("client")) and (n.HOME / "token.json").exists()


def has_targets():
    return bool(n.load_config().get("targets"))


def sign_in(config):
    if config.get("client") and yes("Use the Google key already saved?"):
        n.Drive(config).login()
        return
    i = choose("Your Google key (see the README, step 1)",
               ["Open the JSON file from Google", "Type the ID and secret"])
    if i is None:
        return
    if i == 1:
        client = {"id": ask("Client ID"), "secret": ask("Client secret")}
    else:
        text = ui.readFile()
        if text is None:
            return
        try:
            data = n.json.loads(text)
            data = data.get("installed") or data.get("web") or data
            client = {"id": data["client_id"], "secret": data["client_secret"]}
        except (ValueError, KeyError, AttributeError, TypeError):
            raise n.SyncError("that is not the client JSON file from Google")
    config["client"] = client
    config["device"] = ask("Name for this device", config.get("device"))
    n.save_config(config)
    n.Drive(config).login()


def sync(config):
    engine = n.Engine(config)
    problems = engine.sync()
    n.save_pins(config)
    for target, game in list(engine.conflicts):
        i = choose("%s was played on two devices since the last sync. Which save do you want "
                   "to keep?" % game,
                   ["The one in Google Drive", "The one on '%s'" % target, "Decide later"])
        if i in (0, 1):
            engine.resolve(game, ("drive", "device")[i], target)
            problems -= 1
    print("Done.\n" if not problems else "Done, but %d need attention (see !).\n" % problems)


def earlier(config):
    drive = n.Drive(config)
    games = list(drive.games().values())
    if not games:
        raise n.SyncError("there are no saves in Drive yet")
    i = choose("Which game?", [f["game"] for f in games])
    if i is None:
        return
    revs = drive.revisions(games[i])[::-1]
    j = choose("Go back to which save? (times are UTC)",
               [r["modifiedTime"][:16].replace("T", "  ") + ("  (current)" if k == 0 else "")
                for k, r in enumerate(revs)])
    if not j:
        return
    drive.upload(games[i]["game"], drive.download_revision(games[i], revs[j]["id"]), games[i])
    print("Restored in Drive. Sync each device to get it.")


def link(config):
    names = [t for t, c in config.get("targets", {}).items() if c["type"] != "wiiu"]
    i = choose("Where is the save with the different name?", names) if names else None
    if i is None:
        return
    t = n.Engine(config).target(names[i])
    here = [p.stem if isinstance(p, Path) else p.rsplit(".", 1)[0] for p in t.games().values()]
    shared = [f["game"] for f in n.Drive(config).games().values()]
    if not here or not shared:
        raise n.SyncError("there must be a save both there and in Drive")
    a = choose("Which save there?", here)
    b = choose("Which game in Drive is it? (never mix regions or versions)",
               shared) if a is not None else None
    if b is not None:
        n.cmd_link(config, names[i], here[a], shared[b])


def remove(config):
    names = list(config.get("targets", {}))
    i = choose("Stop syncing which location? No saves are deleted.", names) if names else None
    if i is not None:
        del config["targets"][names[i]]
        n.save_config(config)
        print("Removed '%s'" % names[i])


ACTIONS = {
    "sign_in": sign_in, "sync": sync, "add": n.cmd_add, "earlier": earlier, "link": link,
    "remove": remove, "preview": lambda c: n.Engine(c).sync(dry=True),
}


def run(action):
    try:
        ACTIONS[action](n.load_config())
    except Cancelled:
        print("Cancelled.")
    except n.SyncError as e:
        print("! %s" % e)
    except Exception as e:
        print("! Unexpected problem: %s: %s" % (type(e).__name__, e))
