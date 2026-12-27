#!/usr/bin/env python3
"""nds-save-sync: carry Nintendo DS saves between devices through Google Drive.

One file, Python 3.8+, no packages to install. Run it with no arguments for a
menu, or with --help for the commands. See README.md for setup.
"""
import argparse
import ftplib
import hashlib
import http.client
import io
import json
import os
import posixpath
import re
import socket
import ssl
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from base64 import b64encode
from pathlib import Path
from xml.etree import ElementTree

HOME = Path(os.environ.get("NDS_SYNC_HOME") or Path.home() / ".nds-sync")
DRIVE_FOLDER = "NDS Saves"
KEEP_BACKUPS = 30
EMULATORS = ["melonds", "desmume", "drastic", "retroarch"]
ROM_EXTS = {".nds", ".dsi", ".srl", ".zip", ".7z"}


class SyncError(Exception):
    """A problem worth showing to the player as one line."""


class Offline(SyncError):
    """The other end cannot be reached right now."""


# ---------------------------------------------------------------- save format
#
# Most emulators store the bare cartridge memory (.sav, .srm). DeSmuME and
# DraStic append a 122-byte footer (.dsv). Drive always holds the bare form.

FOOTER_TEXT = (b"|<--Snip above here to create a raw sav by excluding "
               b"this DeSmuME savedata footer:")
FOOTER_COOKIE = b"|-DESMUME SAVE-|"
FOOTER_LEN = len(FOOTER_TEXT) + 24 + len(FOOTER_COOKIE)
KB = 1024
# size -> (DeSmuME save type, address bytes)
DESMUME_TYPES = {
    512: (1, 1), 8 * KB: (2, 2), 64 * KB: (3, 2), 32 * KB: (4, 2),
    256 * KB: (5, 3), 512 * KB: (6, 3), 1024 * KB: (7, 3), 2048 * KB: (8, 3),
    4096 * KB: (9, 3), 8192 * KB: (10, 3), 16384 * KB: (11, 3),
    32768 * KB: (12, 3), 65536 * KB: (13, 3),
}
SAVE_SIZES = set(DESMUME_TYPES) | {128 * KB}


def split_save(raw):
    """Return (cartridge bytes, footer bytes); raise if this is no DS save."""
    footer = b""
    if len(raw) >= FOOTER_LEN and raw.endswith(FOOTER_COOKIE):
        raw, footer = raw[:-FOOTER_LEN], raw[-FOOTER_LEN:]
        if not footer.startswith(FOOTER_TEXT):
            raise SyncError("has a damaged DeSmuME footer")
    if len(raw) not in SAVE_SIZES:
        raise SyncError("is %d bytes, which is not a DS save size (is it a save "
                        "state, or half-written?)" % len(raw))
    return raw, footer


def make_footer(size):
    kind, addr = DESMUME_TYPES.get(size, (0, 3))
    return (FOOTER_TEXT + struct.pack("<6I", size, size, kind, addr, size, 0)
            + FOOTER_COOKIE)


def is_blank(data):
    return not data.strip(b"\xff") or not data.strip(b"\0")


def fit(data, size):
    """Resize to what the target expects, never dropping real data."""
    if len(data) <= size:
        return data + b"\xff" * (size - len(data))
    if is_blank(data[size:]):
        return data[:size]
    raise SyncError("holds %d KB of data but this device's file is only %d KB"
                    % (len(data) // KB, size // KB))


def same_save(a, b):
    small, big = sorted((a, b), key=len)
    return big.startswith(small) and is_blank(big[len(small):])


def sha(data):
    return hashlib.sha256(data).hexdigest()


def md5(data):
    return hashlib.md5(data).hexdigest()


# --------------------------------------------------------------- small helpers

def read_json(path, default):
    try:
        return json.loads(path.read_text("utf-8"))
    except FileNotFoundError:
        return default
    except ValueError:
        raise SyncError("%s is not valid JSON; fix or delete it" % path)


def write_file(path, data):
    """Replace a file in one step, so a crash cannot leave half of it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".nds-sync-tmp")
    try:
        with open(tmp, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()


def write_json(path, value, private=False):
    if private:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch(mode=0o600)
        # os.replace keeps the new file's mode, so write private files in place
        with open(path, "w", encoding="utf-8") as f:
            json.dump(value, f, indent=2)
        try:
            path.chmod(0o600)
        except OSError:
            pass
    else:
        write_file(path, json.dumps(value, indent=2, ensure_ascii=False).encode())


def safe(name):
    return re.sub(r'[\\/:*?"<>|\0]', "_", name)


def running_programs():
    """Names of running programs, or None if this system will not say."""
    if os.name == "nt":
        try:
            out = subprocess.run(["tasklist", "/fo", "csv", "/nh"],
                                 capture_output=True, text=True).stdout
        except OSError:
            return None
        return [line.split('"')[1] for line in out.splitlines() if '"' in line]
    if hasattr(sys, "getandroidapilevel") or "com.termux" in os.environ.get("PREFIX", ""):
        return None  # Android hides other apps' processes
    try:
        out = subprocess.run(["ps", "-A", "-o", "comm="], capture_output=True, text=True)
        if out.returncode == 0:
            return out.stdout.split("\n")
    except OSError:
        pass
    names = []
    for comm in Path("/proc").glob("[0-9]*/comm"):
        try:
            names.append(comm.read_text())
        except OSError:
            pass
    return names or None


def emulator_in(programs):
    if programs is None:
        return None
    return any(e in os.path.basename(p.strip()).lower() for p in programs for e in EMULATORS)


# --------------------------------------------------------------- Google Drive

class Drive:
    AUTH = "https://oauth2.googleapis.com"
    API = "https://www.googleapis.com"
    SCOPE = "https://www.googleapis.com/auth/drive.file"  # only files we create
    FIELDS = "id,name,md5Checksum,modifiedTime,createdTime,appProperties"

    def __init__(self, config):
        self.client = config.get("client") or {}
        self.device = config.get("device", "unknown")
        self.token_path = HOME / "token.json"
        self.access = None
        self.expires = 0
        self._folder = None

    # sign-in
    def _form(self, path, **fields):
        req = urllib.request.Request(self.AUTH + path, urllib.parse.urlencode(fields).encode())
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                return json.load(e)
            except ValueError:
                raise SyncError("Google sign-in failed: HTTP %d" % e.code)
        except (OSError, http.client.HTTPException) as e:
            raise Offline("cannot reach Google: %s" % e)

    def login(self):
        if not self.client.get("id"):
            raise SyncError("no Google client saved yet; run: nds_sync.py setup")
        r = self._form("/device/code", client_id=self.client["id"], scope=self.SCOPE)
        if "device_code" not in r:
            raise SyncError("Google refused the client ID (%s). It must be of type "
                            "'TVs and Limited Input devices'."
                            % r.get("error_description", r.get("error")))
        show_code(r.get("verification_url") or r.get("verification_uri"), r["user_code"])
        print("Waiting for you to approve...", flush=True)
        wait = int(r.get("interval", 5))
        end = time.monotonic() + int(r.get("expires_in", 1800))
        while time.monotonic() < end:
            time.sleep(wait)
            try:
                t = self._form("/token", client_id=self.client["id"],
                               client_secret=self.client["secret"],
                               device_code=r["device_code"],
                               grant_type="urn:ietf:params:oauth:grant-type:device_code")
            except Offline:  # a phone may cut us off while its browser is in front
                continue
            if t.get("refresh_token"):
                write_json(self.token_path, {"refresh_token": t["refresh_token"]}, private=True)
                print("Signed in.")
                return
            if t.get("error") == "slow_down":
                wait += 5
            elif t.get("error") != "authorization_pending":
                raise SyncError("sign-in failed: %s"
                                % t.get("error_description", t.get("error")))
        raise SyncError("the code expired; run login again")

    def _token(self):
        if self.access and time.monotonic() < self.expires:
            return self.access
        saved = read_json(self.token_path, {})
        if not saved.get("refresh_token"):
            raise SyncError("not signed in on this device; run: nds_sync.py login")
        r = self._form("/token", client_id=self.client.get("id", ""),
                       client_secret=self.client.get("secret", ""),
                       refresh_token=saved["refresh_token"], grant_type="refresh_token")
        if "access_token" not in r:
            raise SyncError("Google sign-in has expired (%s); run: nds_sync.py login\n"
                            "  If this happens every week, publish your OAuth app "
                            "(README, step 1)." % r.get("error"))
        self.access = r["access_token"]
        self.expires = time.monotonic() + int(r.get("expires_in", 3600)) - 120
        return self.access

    # requests
    def _call(self, method, path, params=None, body=None, ctype=None, raw=False):
        url = self.API + path + ("?" + urllib.parse.urlencode(params) if params else "")
        for attempt in range(4):
            headers = {"Authorization": "Bearer " + self._token()}
            if ctype:
                headers["Content-Type"] = ctype
            req = urllib.request.Request(url, body, headers, method=method)
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
                return data if raw else json.loads(data)
            except urllib.error.HTTPError as e:
                text = e.read().decode("utf-8", "replace")
                busy = e.code == 429 or e.code >= 500 or "ateLimitExceeded" in text
                # A create that failed oddly may still have happened: don't repeat it.
                if busy and attempt < 3 and method != "POST":
                    time.sleep(2 ** attempt)
                    continue
                try:
                    text = json.loads(text)["error"]["message"]
                except (ValueError, KeyError, TypeError):
                    text = text[:200]
                raise SyncError("Google Drive: %s (HTTP %d)" % (text, e.code))
            except (OSError, http.client.HTTPException) as e:
                raise Offline("cannot reach Google Drive: %s" % e)

    def _list(self, q):
        files, page = [], None
        while True:
            params = {"q": q, "fields": "nextPageToken,files(%s)" % self.FIELDS,
                      "orderBy": "createdTime", "pageSize": 200}
            if page:
                params["pageToken"] = page
            r = self._call("GET", "/drive/v3/files", params)
            files += r.get("files", [])
            page = r.get("nextPageToken")
            if not page:
                return files

    def folder(self, create=False):
        if not self._folder:
            kind = "application/vnd.google-apps.folder"
            found = self._list("name = '%s' and mimeType = '%s' and trashed = false"
                               % (DRIVE_FOLDER, kind))
            if found:
                self._folder = found[0]["id"]
            elif create:
                self._folder = self._call(
                    "POST", "/drive/v3/files", {"fields": "id"},
                    json.dumps({"name": DRIVE_FOLDER, "mimeType": kind}).encode(),
                    "application/json")["id"]
        return self._folder

    def games(self):
        """{game key: file}. If two files share a name, the older one counts."""
        folder = self.folder()
        out = {}
        if folder:
            for f in self._list("'%s' in parents and trashed = false" % folder):
                if not f["name"].lower().endswith(".sav") or "md5Checksum" not in f:
                    continue
                f["game"] = f["name"][:-4]
                if f["game"].casefold() in out:
                    print("  ! Drive has two files named %s; using the older one" % f["name"])
                else:
                    out[f["game"].casefold()] = f
        return out

    def download(self, file):
        data = self._call("GET", "/drive/v3/files/%s" % file["id"], {"alt": "media"}, raw=True)
        if md5(data) != file["md5Checksum"]:
            raise SyncError("changed in Drive while downloading; sync again")
        return split_save(data)[0]

    def upload(self, game, data, existing):
        """Create or replace, refusing if Drive moved on since we looked."""
        if existing:
            now = self._call("GET", "/drive/v3/files/%s" % existing["id"],
                             {"fields": self.FIELDS})
            if now["md5Checksum"] != existing["md5Checksum"]:
                raise SyncError("was just updated by another device; sync again")
        elif game.casefold() in self.games():
            raise SyncError("was just uploaded by another device; sync again")
        meta = {"appProperties": {"device": self.device[:60]}}
        if not existing:
            meta.update(name=game + ".sav", parents=[self.folder(create=True)])
        mark = uuid.uuid4().hex
        body = (("--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n%s\r\n--%s\r\n"
                 "Content-Type: application/octet-stream\r\n\r\n"
                 % (mark, json.dumps(meta), mark)).encode()
                + data + ("\r\n--%s--\r\n" % mark).encode())
        f = self._call("PATCH" if existing else "POST",
                       "/upload/drive/v3/files" + ("/" + existing["id"] if existing else ""),
                       {"uploadType": "multipart", "fields": self.FIELDS},
                       body, "multipart/related; boundary=" + mark)
        if f.get("md5Checksum") != md5(data):
            raise SyncError("did not arrive in Drive intact; sync again")
        f["game"] = f["name"][:-4]
        return f

    def revisions(self, file):
        out, page = [], None
        while True:
            params = {"fields": "nextPageToken,revisions(id,modifiedTime,md5Checksum,size)",
                      "pageSize": 200}
            if page:
                params["pageToken"] = page
            r = self._call("GET", "/drive/v3/files/%s/revisions" % file["id"], params)
            out += r.get("revisions", [])
            page = r.get("nextPageToken")
            if not page:
                return out

    def download_revision(self, file, rev):
        data = self._call("GET", "/drive/v3/files/%s/revisions/%s" % (file["id"], rev),
                          {"alt": "media"}, raw=True)
        return split_save(data)[0]


# -------------------------------------------------------------------- targets
#
# A target is one place that holds saves. Each has:
#   games()        {game name: path}
#   read(path)     bytes, or None if there is no such file
#   write(path, b)
#   new_path(game) where a save this target lacks should go, or None
#   playing()      True / False / None when it cannot tell

class Folder:
    """A folder on the device this program runs on."""
    kind = "folder"
    can_resize = True

    def __init__(self, name, cfg):
        self.name, self.cfg = name, cfg
        self.dir = Path(cfg["path"]).expanduser()
        self.ext = "." + cfg.get("ext", "sav").lower().lstrip(".")
        self.alias = cfg.get("names", {})
        roms = cfg.get("roms")
        self.roms = Path(roms).expanduser() if roms else None
        if not self.roms and not cfg.get("nds_only"):
            raise SyncError('needs "roms" (your DS ROM folder) or "nds_only": true, so that '
                            "other consoles' saves are not mixed in")

    def _rom_names(self):
        if not self.roms:
            return None
        if not self.roms.is_dir():
            raise Offline("ROM folder %s is not there" % self.roms)
        return {p.stem for p in self.roms.rglob("*") if p.suffix.lower() in ROM_EXTS}

    def games(self):
        if not self.dir.is_dir():
            raise Offline("folder %s is not there" % self.dir)
        roms = self._rom_names()
        return {self.alias.get(p.stem, p.stem): p for p in sorted(self.dir.iterdir())
                if p.suffix.lower() == self.ext and p.is_file()
                and (roms is None or p.stem in roms)}

    def new_path(self, game):
        stems = [s for s, g in self.alias.items() if g.casefold() == game.casefold()]
        roms = self._rom_names()
        if roms is not None:
            stems = [r for r in roms if r in stems or
                     (r not in self.alias and r.casefold() == game.casefold())]
            if not stems:
                return None
        return self.dir / ((stems[0] if stems else safe(game)) + self.ext)

    def read(self, path):
        try:
            return path.read_bytes()
        except FileNotFoundError:
            return None

    def write(self, path, data):
        write_file(path, data)

    def playing(self):
        return emulator_in(running_programs())

    def close(self):
        pass


class WiiU:
    """DS Virtual Console saves, over the ftpiiu plugin's FTP server."""
    kind = "wiiu"
    can_resize = False  # the console made the file; keep its exact size
    ROOTS = ["/storage_usb/usr", "/storage_mlc/usr"]

    def __init__(self, name, cfg):
        self.name, self.cfg = name, cfg
        self.ftp = None

    def connect(self):
        if not self.ftp:
            ftp = ftplib.FTP(timeout=15)
            try:
                ftp.connect(self.cfg["host"], int(self.cfg.get("port", 21)))
                ftp.login(self.cfg.get("user", ""), self.cfg.get("password", ""))
            except (OSError, EOFError, ftplib.Error) as e:
                raise Offline("Wii U not reachable at %s (%s)" % (self.cfg["host"], e))
            self.ftp = ftp
        return self.ftp

    def games(self):
        self.connect()
        return dict(self.cfg.get("games", {}))

    def new_path(self, game):
        return None

    def read(self, path):
        out = io.BytesIO()
        try:
            self.connect().retrbinary("RETR " + path, out.write)
        except ftplib.error_perm as e:
            if str(e).startswith("550"):
                return None
            raise SyncError("Wii U refused to read %s: %s" % (path, e))
        except (OSError, EOFError, ftplib.Error) as e:
            self.ftp = None
            raise Offline("lost the Wii U connection (%s)" % e)
        return out.getvalue()

    def write(self, path, data):
        try:
            self.connect().storbinary("STOR " + path, io.BytesIO(data))
        except (OSError, EOFError, ftplib.Error) as e:
            self.ftp = None
            raise SyncError("could not write to the Wii U (%s)" % e)

    def playing(self):
        return None

    def ls(self, path):
        """[(name, is_dir, size)]"""
        try:
            return [(n, f.get("type") == "dir", int(f.get("size", 0)))
                    for n, f in self.connect().mlsd(path)
                    if n not in (".", "..") and f.get("type") not in ("cdir", "pdir")]
        except ftplib.error_perm:
            return []
        except (OSError, EOFError, ftplib.Error) as e:
            self.ftp = None
            raise Offline("lost the Wii U connection (%s)" % e)

    def title(self, root, high, low):
        raw = self.read("%s/title/%s/%s/meta/meta.xml" % (root, high, low))
        try:
            name = ElementTree.fromstring(raw or b"").findtext("longname_en") or ""
        except ElementTree.ParseError:
            name = ""
        return " ".join(name.split()) or low

    def find(self):
        """Every file in a title's save folder that could be a DS save."""
        for root in self.ROOTS:
            for high, d, _ in self.ls(root + "/save"):
                if not d:
                    continue
                for low, d, _ in self.ls("%s/save/%s" % (root, high)):
                    hits = []
                    todo = ["%s/save/%s/%s/user" % (root, high, low)] if d else []
                    while todo:
                        here = todo.pop()
                        for n, isdir, size in self.ls(here):
                            path = posixpath.join(here, n)
                            if isdir:
                                todo.append(path)
                            elif size in SAVE_SIZES or size - FOOTER_LEN in SAVE_SIZES:
                                hits.append((path, size))
                    if hits:
                        title = self.title(root, high, low)
                        for path, size in hits:
                            yield title, path, size

    def close(self):
        if self.ftp:
            try:
                self.ftp.quit()
            except (OSError, EOFError, ftplib.Error):
                pass
            self.ftp = None


class Xbox:
    """RetroArch's private storage on a Dev Mode Xbox, over Device Portal."""
    kind = "xbox"
    can_resize = True

    def __init__(self, name, cfg):
        self.name, self.cfg = name, cfg
        self.ext = "." + cfg.get("ext", "srm").lower().lstrip(".")
        self.dir = cfg.get("path", "\\LocalState\\saves")
        self.alias = cfg.get("names", {})
        self._package = None
        if not cfg.get("nds_only") and not cfg.get("games"):
            raise SyncError('needs "games" (list of DS game names) or "nds_only": true')

    def _request(self, method, path, params=None, body=None, ctype=None):
        conn = http.client.HTTPSConnection(
            self.cfg["host"], int(self.cfg.get("port", 11443)), timeout=20,
            context=ssl._create_unverified_context())
        try:
            # The console's certificate is self-signed, so nothing vouches for it.
            # Check it is the one seen at setup BEFORE sending the password.
            conn.connect()
            seen = sha(conn.sock.getpeercert(True))
            if not self.cfg.get("cert"):
                self.cfg["cert"] = seen
            elif self.cfg["cert"] != seen:
                raise SyncError('the console\'s certificate changed. If you reset Dev Mode, '
                                'delete "cert" for this target in config.json')
            login = "auto-%s:%s" % (self.cfg["user"], self.cfg["password"])
            headers = {"Authorization": "Basic " + b64encode(login.encode()).decode()}
            if ctype:
                headers["Content-Type"] = ctype
            if params:
                path += "?" + urllib.parse.urlencode(params, quote_via=urllib.parse.quote)
            conn.request(method, path, body, headers)
            r = conn.getresponse()
            return r.status, r.read()
        except (OSError, http.client.HTTPException) as e:
            raise Offline("Xbox not reachable at %s (%s)" % (self.cfg["host"], e))
        finally:
            conn.close()

    def _json(self, path, params=None):
        status, data = self._request("GET", path, params)
        if status in (401, 403):
            raise SyncError("Xbox Device Portal rejected the username or password")
        if status != 200:
            raise SyncError("Xbox Device Portal answered HTTP %d for %s" % (status, path))
        return json.loads(data)

    def _where(self, folder=None, **more):
        if not self._package:
            want = self.cfg.get("package", "RetroArch").lower()
            found = [p["PackageFullName"] for p in
                     self._json("/api/app/packagemanager/packages").get("InstalledPackages", [])
                     if want in (p.get("Name", "") + " " + p["PackageFullName"]).lower()]
            if len(found) != 1:
                raise SyncError("%s app on the Xbox matches '%s'%s"
                                % ("more than one" if found else "no", want,
                                   ": " + ", ".join(found) if found else ""))
            self._package = found[0]
        return dict(knownfolderid="LocalAppData", packagefullname=self._package,
                    path=self.dir if folder is None else folder, **more)

    def ls(self, folder=None):
        items = self._json("/api/filesystem/apps/files", self._where(folder)).get("Items", [])
        return [(i["Name"], bool(i.get("Type", 0) & 0x10), i.get("FileSize", 0)) for i in items]

    def games(self):
        allowed = {g.casefold() for g in self.cfg.get("games", [])}
        out = {}
        for name, isdir, _ in self.ls():
            stem, ext = os.path.splitext(name)
            game = self.alias.get(stem, stem)
            if not isdir and ext.lower() == self.ext and (not allowed or game.casefold() in allowed):
                out[game] = name
        return out

    def new_path(self, game):
        allowed = {g.casefold() for g in self.cfg.get("games", [])}
        if allowed and game.casefold() not in allowed:
            return None
        stems = [s for s, g in self.alias.items() if g.casefold() == game.casefold()]
        return (stems[0] if stems else safe(game)) + self.ext

    def read(self, path):
        status, data = self._request("GET", "/api/filesystem/apps/file",
                                     self._where(filename=path))
        if status == 404:
            return None
        if status != 200:
            raise SyncError("Xbox would not send %s (HTTP %d)" % (path, status))
        return data

    def write(self, path, data):
        mark = uuid.uuid4().hex
        body = (('--%s\r\nContent-Disposition: form-data; name="%s"; filename="%s"\r\n'
                 'Content-Type: application/octet-stream\r\n\r\n' % (mark, path, path)).encode()
                + data + ("\r\n--%s--\r\n" % mark).encode())
        status, _ = self._request("POST", "/api/filesystem/apps/file", self._where(),
                                  body, "multipart/form-data; boundary=" + mark)
        if status != 200:
            raise SyncError("Xbox refused the upload (HTTP %d)" % status)

    def playing(self):
        try:
            procs = self._json("/api/resourcemanager/processes").get("Processes", [])
        except SyncError:
            return None
        return emulator_in([p.get("ImageName", "") for p in procs])

    def close(self):
        pass


KINDS = {c.kind: c for c in (Folder, WiiU, Xbox)}


# ----------------------------------------------------------------- sync engine

class Engine:
    """Three-way sync. For each target and game, the state file remembers the
    save both sides last agreed on, so 'who changed' never depends on clocks
    (the consoles' and handhelds' clocks are often wrong)."""

    def __init__(self, config, drive=None):
        self.config = config
        self.drive = drive or Drive(config)
        self.state_path = HOME / "state.json"
        self.state = read_json(self.state_path, {})
        self.seen = {}
        self.said = set()
        self.conflicts = []  # (target, game) found by the last sync

    def target(self, name):
        cfg = self.config.get("targets", {}).get(name)
        if cfg is None:
            raise SyncError("no target called '%s' (have: %s)"
                            % (name, ", ".join(self.config.get("targets", {})) or "none"))
        try:
            return KINDS[cfg["type"]](name, cfg)
        except KeyError as e:
            raise SyncError("target '%s' in config.json lacks or misspells %s" % (name, e))
        except SyncError as e:
            raise SyncError("target '%s' %s" % (name, e))

    def _remember(self, t, key, local, remote):
        self.state.setdefault(t.name, {})[key] = {"local": sha(local), "remote": remote}
        write_json(self.state_path, self.state)

    def _backup(self, t, game, raw):
        folder = HOME / "backups" / safe(t.name) / safe(game)
        path = folder / ("%s-%s.bak" % (time.strftime("%Y%m%d-%H%M%S"), sha(raw)[:8]))
        write_file(path, raw)
        for old in sorted(folder.glob("*.bak"), key=lambda p: p.stat().st_mtime)[:-KEEP_BACKUPS]:
            if old != path:
                old.unlink()
        return path

    def _last_good(self, t, game):
        folder = HOME / "backups" / safe(t.name) / safe(game)
        for p in sorted(folder.glob("*.bak"), key=lambda p: p.stat().st_mtime, reverse=True):
            try:
                split_save(p.read_bytes())
                return p.read_bytes()
            except SyncError:
                pass
        raise SyncError("the save on %s is damaged and there is no backup of it here" % t.name)

    def decide(self, t, key, payload, remote):
        """-> (action, downloaded data or None)
        action: same, link, push, pull, conflict, skip"""
        s = self.state.get(t.name, {}).get(key)
        if remote is None:
            return ("skip" if payload is None or is_blank(payload) else "push"), None
        if payload is None:
            return "pull", None
        here = s is None or sha(payload) != s["local"]
        there = s is None or remote["md5Checksum"] != s["remote"]
        interrupted = s and s.get("writing")
        if interrupted and here and sha(payload) != s["writing"]:
            return "conflict", None
        if not here and not there:
            return "same", None
        if not here:
            return "pull", None
        data = self.drive.download(remote)
        if same_save(payload, data):
            return "link", data
        if is_blank(payload):
            return "pull", data  # an emulator just made an empty save
        if not there or is_blank(data):
            return "push", data
        # Both moved. If ours is simply an old version Drive already had, it is
        # behind, not different.
        if md5(payload) in {r.get("md5Checksum") for r in self.drive.revisions(remote)}:
            return "pull", data
        return "conflict", data

    def push(self, t, key, game, payload, remote):
        f = self.drive.upload(remote["game"] if remote else game, payload, remote)
        self._remember(t, key, payload, f["md5Checksum"])

    def pull(self, t, key, game, path, raw, remote, data=None):
        data = self.drive.download(remote) if data is None else data
        old, footer = split_save(raw) if raw is not None else (None, b"")
        if old is None or (is_blank(old) and t.can_resize):
            new = data
            footer = make_footer(len(new)) if footer or str(path).lower().endswith(".dsv") else b""
        else:
            new = fit(data, len(old))
        if t.read(path) != raw:
            raise SyncError("changed on the device just now; sync again")
        if raw is not None:
            backup = self._backup(t, game, raw)
        # Note the write first: if it is cut off, the next sync knows not to
        # mistake the damaged file for new progress.
        entry = self.state.setdefault(t.name, {}).setdefault(key, {"local": "", "remote": ""})
        if raw is not None:
            entry["local"] = sha(old)
        entry["writing"] = sha(new)
        write_json(self.state_path, self.state)
        try:
            t.write(path, new + footer)
            ok, why = t.read(path) == new + footer, "read back different"
        except SyncError as e:
            ok, why = False, str(e)
        if not ok:
            hint = ""
            if raw is not None:
                try:
                    t.write(path, raw)
                    restored = t.read(path) == raw
                except SyncError:
                    restored = False
                hint = ("; the old save was put back" if restored else
                        "; DON'T PLAY it yet - sync again, or restore %s" % backup)
            raise SyncError("write failed (%s)%s" % (why, hint))
        self._remember(t, key, new, remote["md5Checksum"])

    def say(self, t, game, text, important=False):
        """In watch mode, say each thing about a game only once in a row."""
        line = "  %-10s %s: %s" % (t.name, game, text)
        if line not in self.said:
            print(("! " if important else "  ") + line.strip(), flush=True)
        return line

    def sync(self, names=None, dry=False, watching=False):
        """Returns the number of games that need the player's attention."""
        names = names or list(self.config.get("targets", {}))
        if not names:
            raise SyncError("no targets yet; run: nds_sync.py add")
        problems, lines = 0, set()
        self.conflicts = []
        remotes = self.drive.games()
        for name in names:
            t = self.target(name)
            try:
                mine = t.games()
                keys = {}
                for game, path in mine.items():
                    if game.casefold() in keys:
                        raise SyncError("two saves here both count as '%s'" % game)
                    keys[game.casefold()] = (game, path)
                for key, f in remotes.items():
                    if key not in keys and t.new_path(f["game"]) is not None:
                        keys[key] = (f["game"], t.new_path(f["game"]))
                playing = None
                for key, (game, path) in sorted(keys.items()):
                    try:
                        raw = t.read(path)
                        if raw is None and not t.can_resize:
                            raise SyncError("no save on the console yet; start the game "
                                            "once and save (looked for %s)" % path)
                        payload = split_save(raw)[0] if raw is not None else None
                        remote = remotes.get(key)
                        action, data = self.decide(t, key, payload, remote)
                        if action == "pull" and not dry:
                            playing = t.playing() if playing is None else playing
                            if playing:
                                lines.add(self.say(t, game, "newer save waiting; close the "
                                                            "emulator first", True))
                                continue
                            if watching and playing is None and not t.cfg.get("auto_pull"):
                                lines.add(self.say(t, game, "newer save waiting; run 'sync' "
                                                            "before you play"))
                                continue
                        if action == "push" and watching:
                            # Wait until two looks agree, so a save in progress
                            # is not uploaded half done.
                            last = self.seen.get((name, key))
                            self.seen[(name, key)] = sha(payload)
                            if last != sha(payload):
                                continue
                        if action == "conflict":
                            problems += 1
                            self.conflicts.append((name, game))
                            lines.add(self.say(t, game, "CONFLICT - played on two devices "
                                               "since the last sync. Nothing was changed."
                                               + conflict_help(name, game), True))
                        elif action == "push":
                            if not dry:
                                self.push(t, key, game, payload, remote)
                                remotes = self.drive.games()
                            self.say(t, game, "would upload" if dry else "uploaded")
                        elif action == "pull":
                            who = (remote.get("appProperties") or {}).get("device", "?")
                            if not dry:
                                self.pull(t, key, game, path, raw, remote, data)
                            self.say(t, game, "%s (saved on %s)"
                                     % ("would download" if dry else "downloaded", who))
                        elif action == "link":
                            if not dry:
                                self._remember(t, key, payload, remote["md5Checksum"])
                            if not watching:
                                self.say(t, game, "up to date")
                        elif not watching:
                            self.say(t, game, "up to date" if action == "same"
                                     else "empty save, ignored")
                    except Offline:
                        raise
                    except SyncError as e:
                        problems += 1
                        lines.add(self.say(t, game, str(e), True))
            except Offline as e:
                lines.add(self.say(t, "skipped", str(e)))
            except SyncError as e:
                problems += 1
                lines.add(self.say(t, "skipped", str(e), True))
            finally:
                t.close()
        self.said = lines if watching else set()
        return problems

    def resolve(self, game, keep, name):
        t = self.target(name)
        key = game.casefold()
        try:
            remote = self.drive.games().get(key)
            path = next((p for g, p in t.games().items() if g.casefold() == key), None)
            raw = t.read(path) if path is not None else None
            if not remote or raw is None:
                raise SyncError("'%s' is not in both Drive and '%s'" % (game, name))
            if keep == "device":
                self.push(t, key, game, split_save(raw)[0], remote)
                print("Drive now has the save from %s. The other one is still in: "
                      'nds_sync.py history "%s"' % (name, game))
                return
            if t.playing():
                raise SyncError("close the emulator first")
            try:
                split_save(raw)
            except SyncError:  # damaged file: back it up, then replace it whole
                good = b"\xff" * 512
                if not t.can_resize:
                    good = self._last_good(t, game)
                self._backup(t, game, raw)
                t.write(path, good)
                raw = t.read(path)
            self.pull(t, key, game, path, raw, remote)
            print("%s now has the save from Drive. The old one is in %s"
                  % (name, HOME / "backups" / safe(name) / safe(game)))
        finally:
            t.close()


# -------------------------------------------------------------------- commands

def ask(text, default=None):
    try:
        got = input("%s%s: " % (text, " [%s]" % default if default else "")).strip()
    except EOFError:
        raise SyncError("this step needs answers typed in")
    return got.strip('"') or default or ""


def yes(text):
    return ask(text + " (y/n)", "y").lower().startswith("y")


def ask_folder(text):
    return ask(text)


def choose(text, options):
    """Let the player pick one; returns its index, or None for no choice."""
    print(text)
    for i, option in enumerate(options, 1):
        print("%3d  %s" % (i, option))
    got = ask("Number (Enter for none)")
    return int(got) - 1 if got.isdigit() and 1 <= int(got) <= len(options) else None


def show_code(url, code):
    print("\nOn any phone or computer open  %s\nand enter the code  %s\n" % (url, code))


def conflict_help(target, game):
    return (" Keep one with:\n"
            '      nds_sync.py resolve "%s" --keep drive --target %s\n'
            '      nds_sync.py resolve "%s" --keep device --target %s'
            % (game, target, game, target))


# The Android app replaces the functions above with dialogs.

EXTENSIONS = {
    "folder": [("sav", "melonDS, or RetroArch's melonDS core"),
               ("dsv", "DraStic, DeSmuME"), ("srm", "RetroArch's melonDS DS core")],
    "xbox": [("srm", "melonDS DS core"), ("sav", "melonDS core"), ("dsv", "DeSmuME core")],
}


def ask_ext(kind):
    exts = EXTENSIONS[kind]
    n = choose("Which kind of save files?", ["%s  (.%s)" % (who, e) for e, who in exts])
    if n is None:
        raise SyncError("nothing chosen, so nothing was added")
    return exts[n][0]


def load_config():
    return read_json(HOME / "config.json", {})


def save_config(config):
    write_json(HOME / "config.json", config, private=True)


def cmd_setup(config, client_file=None):
    if client_file:
        data = read_json(Path(client_file).expanduser(), None)
        if not data:
            raise SyncError("%s was not found" % client_file)
        c = data.get("installed") or data.get("web") or data
        config["client"] = {"id": c["client_id"], "secret": c["client_secret"]}
    elif not config.get("client") or not yes("Keep the Google client already saved?"):
        print("Paste these from Google Cloud Console (README, step 1).")
        config["client"] = {"id": ask("Client ID"), "secret": ask("Client secret")}
    config["device"] = ask("Name for this device", config.get("device") or socket.gethostname())
    save_config(config)
    Drive(config).login()


def cmd_add(config):
    n = choose("What holds the saves?", ["A folder on this device", "A Wii U on my network",
                                         "An Xbox in Dev Mode on my network"])
    if n is None:
        return
    kind = ("folder", "wiiu", "xbox")[n]
    name = ask("Short name for it", {"folder": "local"}.get(kind, kind))
    if name in config.get("targets", {}) and not yes("Replace the existing '%s'?" % name):
        return
    cfg = {"type": kind}
    if kind == "folder":
        cfg["path"] = ask_folder("Folder the emulator keeps its saves in")
        if not Path(cfg["path"]).expanduser().is_dir():
            raise SyncError("there is no folder %s" % cfg["path"])
        cfg["ext"] = ask_ext(kind)
        if yes("Does that folder hold ONLY Nintendo DS saves?"):
            cfg["nds_only"] = True
        else:
            cfg["roms"] = ask_folder("Folder with your DS ROMs")
    elif kind == "wiiu":
        cfg["host"] = ask("Wii U IP address (L + D-pad Down + Minus shows it)")
        cfg["port"] = int(ask("Port", "21"))
        cfg["games"] = {}
        t = WiiU(name, cfg)
        print("Looking through the console's saves; this can take a few minutes...")
        found = list(t.find())
        t.close()
        if not found:
            raise SyncError("found no DS-sized saves. In the ftpiiu settings turn on 'Allow "
                            "access to system files', and save once inside each DS game.")
        while True:
            left = [f for f in found if f[1] not in cfg["games"].values()]
            n = choose("Pick a DS game to add (only DS games)",
                       ["%s, %d KB  [%s]" % (title, size // KB, path.split("/save/", 1)[1])
                        for title, path, size in left]) if left else None
            if n is None:
                break
            game = ask("Name for %s, EXACTLY like its save on your other devices without the "
                       "extension, e.g. Pokemon - Platinum Version (USA)" % left[n][0])
            if game:
                cfg["games"][game] = left[n][1]
        if not cfg["games"]:
            raise SyncError("no games picked, so nothing was added")
    else:
        cfg["host"] = ask("Xbox IP address (shown in Dev Home)")
        cfg["port"] = int(ask("Port", "11443"))
        cfg["user"] = ask("Device Portal username")
        cfg["password"] = ask("Device Portal password")
        cfg["path"] = ask("Save folder inside RetroArch", "\\LocalState\\saves")
        cfg["ext"] = ask_ext(kind)
        if yes("Does that folder hold ONLY Nintendo DS saves?"):
            cfg["nds_only"] = True
        else:
            print("List the DS games to sync, named exactly like their saves.")
            cfg["games"] = []
            while True:
                game = ask("Game (Enter when done)")
                if not game:
                    break
                cfg["games"].append(game)
        for n, isdir, size in Xbox(name, cfg).ls():
            print("  %s%s" % (n, "\\" if isdir else "  (%d KB)" % (size // KB)))
    config.setdefault("targets", {})[name] = cfg
    save_config(config)
    print("Added '%s'. Preview with: nds_sync.py status" % name)


def cmd_ls(config, name, path):
    t = Engine(config).target(name)
    if isinstance(t, Folder):
        for game, p in t.games().items():
            print("  %s  ->  %s" % (p.name, game))
        return
    try:
        for n, isdir, size in t.ls(path or (None if t.kind == "xbox" else "/")):
            print("  %s%s" % (n, "/" if isdir else "  (%d bytes)" % size))
    finally:
        t.close()


def cmd_link(config, name, local, shared):
    cfg = config.get("targets", {}).get(name)
    if not cfg or cfg["type"] == "wiiu":
        raise SyncError("'%s' is not a folder or Xbox target" % name)
    cfg.setdefault("names", {})[local] = shared
    save_config(config)
    print("On %s, '%s' is now the shared game '%s'" % (name, local, shared))


def find_game(drive, game):
    games = drive.games()
    if game.casefold() not in games:
        raise SyncError("'%s' is not in Drive. Games there:\n  %s"
                        % (game, "\n  ".join(f["game"] for f in games.values()) or "(none)"))
    return games[game.casefold()]


def cmd_history(config, game):
    drive = Drive(config)
    if not game:
        for f in drive.games().values():
            print("  %s  %s  %s" % (f["modifiedTime"][:16].replace("T", " "), f["game"],
                                    (f.get("appProperties") or {}).get("device", "")))
        return
    for r in drive.revisions(find_game(drive, game)):
        print("  %s UTC   %s" % (r["modifiedTime"][:16].replace("T", " "), r["id"]))
    print('Go back to one with: nds_sync.py restore "%s" ID' % game)


def cmd_restore(config, game, rev):
    drive = Drive(config)
    f = find_game(drive, game)
    drive.upload(f["game"], drive.download_revision(f, rev), f)
    print("Restored in Drive. Now run sync on each device.")


def cmd_run(config, names, command):
    if command[:1] == ["--"]:
        command = command[1:]
    if not command:
        raise SyncError("give the emulator command: nds_sync.py run -- melonDS game.nds")

    def attempt():
        try:
            Engine(config).sync(names)
        except SyncError as e:
            print("! %s" % e)
    attempt()
    try:
        code = subprocess.call(command)
    except OSError as e:
        raise SyncError("could not start %s: %s" % (command[0], e))
    attempt()
    return code


def cmd_watch(config, names, every):
    engine = Engine(config)
    print("Watching every %d s. Ctrl+C stops." % every, flush=True)
    last = None
    while True:
        try:
            engine.sync(names, watching=True)
            last = None
        except SyncError as e:
            if str(e) != last:
                print("! %s" % e, flush=True)
            last = str(e)
        save_pins(config)
        time.sleep(every)


def save_pins(config):
    """Keep the Xbox certificate noted on first contact."""
    on_disk = load_config()
    changed = False
    for name, cfg in config.get("targets", {}).items():
        disk = on_disk.get("targets", {}).get(name)
        if disk and cfg.get("cert") and not disk.get("cert"):
            disk["cert"] = cfg["cert"]
            changed = True
    if changed:
        save_config(on_disk)


def menu():
    while True:
        config = load_config()
        if not config.get("client") or not (HOME / "token.json").exists():
            print("First, connect this device to your Google Drive.")
            try:
                cmd_setup(config)
            except SyncError as e:
                print("! %s" % e)
                if not yes("Try again?"):
                    return
            continue
        print("\nNDS Save Sync\n  1  Sync now\n  2  Preview\n  3  Add a save location\n"
              "  4  Games in Drive\n  5  Keep watching for new saves\n  0  Quit")
        choice = ask("Choose", "1")
        if choice == "0":
            return
        args = {"1": ["sync"], "2": ["status"], "3": ["add"], "4": ["history"],
                "5": ["watch"]}.get(choice)
        if args:
            main(args)


def main(argv=None):
    p = argparse.ArgumentParser(description="Sync Nintendo DS saves through Google Drive.")
    sub = p.add_subparsers(dest="cmd")
    s = sub.add_parser("setup", help="connect this device to Google Drive")
    s.add_argument("--client", help="client JSON file downloaded from Google")
    sub.add_parser("login", help="sign in to Google again")
    sub.add_parser("add", help="add a save folder, Wii U or Xbox")
    for name, text in (("sync", "sync now, both ways"), ("status", "show what sync would do")):
        s = sub.add_parser(name, help=text)
        s.add_argument("targets", nargs="*")
    s = sub.add_parser("watch", help="keep syncing in the background")
    s.add_argument("targets", nargs="*")
    s.add_argument("--every", type=int, default=30, metavar="SECONDS")
    s = sub.add_parser("run", help="sync, run an emulator, sync again")
    s.add_argument("--target", action="append")
    s.add_argument("command", nargs=argparse.REMAINDER)
    s = sub.add_parser("resolve", help="settle a conflict")
    s.add_argument("game")
    s.add_argument("--keep", choices=["drive", "device"], required=True)
    s.add_argument("--target", required=True)
    s = sub.add_parser("link", help="match a save whose file name differs here")
    s.add_argument("target")
    s.add_argument("local", help="name on this target, no extension")
    s.add_argument("shared", help="name in Drive, no extension")
    s = sub.add_parser("ls", help="look at a target's files")
    s.add_argument("target")
    s.add_argument("path", nargs="?")
    s = sub.add_parser("history", help="list games, or one game's past saves")
    s.add_argument("game", nargs="?")
    s = sub.add_parser("restore", help="bring back a past save")
    s.add_argument("game")
    s.add_argument("id")
    a = p.parse_args(argv)
    try:
        config = load_config()
        if not a.cmd:
            return menu() or 0
        if a.cmd == "setup":
            cmd_setup(config, a.client)
        elif a.cmd == "login":
            Drive(config).login()
        elif a.cmd == "add":
            cmd_add(config)
        elif a.cmd in ("sync", "status"):
            problems = Engine(config).sync(a.targets, dry=a.cmd == "status")
            save_pins(config)
            return 1 if problems else 0
        elif a.cmd == "watch":
            cmd_watch(config, a.targets, max(5, a.every))
        elif a.cmd == "run":
            return cmd_run(config, a.target, a.command)
        elif a.cmd == "resolve":
            Engine(config).resolve(a.game, a.keep, a.target)
        elif a.cmd == "link":
            cmd_link(config, a.target, a.local, a.shared)
        elif a.cmd == "ls":
            cmd_ls(config, a.target, a.path)
        elif a.cmd == "history":
            cmd_history(config, a.game)
        elif a.cmd == "restore":
            cmd_restore(config, a.game, a.id)
        return 0
    except SyncError as e:
        print("! %s" % e, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print()
        return 130


if __name__ == "__main__":
    sys.exit(main())
