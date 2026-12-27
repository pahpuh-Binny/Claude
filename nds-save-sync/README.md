# NDS Save Sync

Save a DS game on one device, pick it up on another. Saves travel through a
folder called **NDS Saves** in your own Google Drive.

On Android it's an app (APK). Everywhere else it's one Python file, `nds_sync.py`, with
nothing else to install.

| Device | How it takes part |
|---|---|
| Home PC | Runs the program |
| Android phone, Anbernic RG DS (Android) | Runs the app |
| Linux-based RG handhelds | Runs the program |
| Wii U (DS Virtual Console, Aroma) | The PC or phone reaches it over Wi-Fi by FTP |
| Xbox One X in Dev Mode (RetroArch) | The PC or phone reaches it over Wi-Fi through Device Portal |

The Wii U and Xbox can't run it themselves, so **the PC or phone must be on, on the
same network**, when you sync those two.

## Two rules

1. **Save inside the game, and close it before you sync.** Save states (the
   emulator's own snapshots) only work in the emulator that made them, and are not synced.
2. **Sync before you play and after you play.**

If you forget and play the same game on two devices, nothing is overwritten. You get
a CONFLICT message and choose which save to keep.

## 1. Make your Google key (once)

Google requires a personal key for programs that use Drive. It's free. The menu
names may differ slightly from these.

1. Open <https://console.cloud.google.com>, create a project, then search for
   **Google Drive API** and press **Enable**.
2. Open **Google Auth Platform** and fill in the app name and your email. Choose **External**.
3. Under **Audience**, press **Publish app**. If you leave it in Testing, Google signs
   every device out after 7 days.
4. Under **Clients**, create a client of type **TVs and Limited Input devices**.
   Copy the client ID and secret, or download the JSON file.

The program can only see files it created itself, not the rest of your Drive.
Use the **same** client ID and secret on every device.

## 2. Set up each device

Running `nds_sync.py` with no arguments opens a menu. The first time, it asks for the
key and shows a code to type at google.com/device. Then choose **Add a save location**.

**Windows PC.** Install Python from python.org, then double-click `nds_sync.py`.
The commands below are typed as `py nds_sync.py ...`.

**Android phone and RG DS.** Install the APK (Android asks you to allow installs from
wherever you opened it; needs a 64-bit device with Android 8 or later). The big button
walks you through the setup:

1. Allow access to your save files.
2. Sign in to Google. Copy the JSON file from step 1 onto the device and open it, or type
   the ID and secret.
3. Add a save location. DraStic's saves are usually in `DraStic/backup`.

After that the same button is **Sync now**. In melonDS or RetroArch, set the save folder to
one in ordinary storage: Android lets no app into another's `Android/data` folder.
The app syncs when you tap the button; it doesn't run in the background.

The APK is built by the **NDS Save Sync APK** workflow on GitHub (Actions tab), or with
`./gradlew assembleRelease` in `android/`, which needs Python 3.13.

**Linux RG handhelds** (muOS, Knulli, ROCKNIX and so on). Copy the file over and run
`python3 nds_sync.py` through SSH. This needs firmware that includes Python 3.8 or later.

**Wii U** (add it from the PC or phone).
1. Install the [ftpiiu plugin](https://github.com/wiiu-env/ftpiiu_plugin) for Aroma.
2. Press L + D-pad Down + Minus and turn on **Allow access to system files**. The same
   screen shows the IP address and port.
3. Start each DS game once and save in it, then quit to the Wii U menu.
4. Choose **Add a save location > Wii U**. It lists saves it finds. Pick only DS games.

> Back up your Wii U saves with SaveMii first. The program only ever writes to the
> save files you pick, but FTP system access itself can reach files that would brick the
> console, so turn it off when you aren't syncing. If a game has a Virtual Console
> restore point, load the in-game save rather than the restore point.

**Xbox One X** (add it from the PC or phone).
1. In Dev Home, turn on Device Portal (Remote Access) and set a username and password.
2. Run a DS game in RetroArch once and save in it, then **quit** RetroArch.
3. Choose **Add a save location > Xbox**. If the saves are somewhere other than
   `\LocalState\saves`, enter that folder.

### Which extension?

| Emulator | Extension |
|---|---|
| melonDS, and the RetroArch melonDS core | `sav` |
| RetroArch melonDS DS core | `srm` |
| DraStic, DeSmuME, and the RetroArch DeSmuME core | `dsv` |

Look in the save folder if you're unsure. The program converts between them.

### Names must match

A game is recognised by its save's file name, so use the same ROM file name everywhere.
If one differs, link it:

```
nds_sync.py link phone "Pkmn Platinum" "Pokemon - Platinum Version (USA)"
```

Never link different regions or versions of a game.

## 3. Everyday use

| Command | What it does |
|---|---|
| `sync` | Sync everything this device can reach. `sync wiiu` does just one |
| `status` | Show what `sync` would do, without doing it |
| `run -- melonDS game.nds` | Sync, play, sync again when you quit |
| `watch` | Keep uploading new saves as you make them |
| `history "Game"` / `restore "Game" ID` | Go back to an earlier save |
| `resolve "Game" --keep drive --target pc` | Settle a conflict (`drive` or `device`) |

- `run` is the easiest choice on a PC: use it as your game shortcut.
- In the Android app, **Sync now** asks you directly when there's a conflict, and
  **More** has earlier saves, name matching and removing a location.
- `watch` always uploads. It only downloads where it can tell that no emulator is
  open: the PC, Linux handhelds and the Xbox. For the Wii U it tells you a newer save is
  waiting, and you run `sync`.

## How your saves are protected

- Every file is backed up to `~/.nds-sync/backups` before it's replaced (last 30 per game),
  and read back afterwards to check it.
- Google Drive keeps replaced versions for about 30 days.
- "Which save is newer" is worked out from content, not clocks, because console and handheld
  clocks are often wrong.
- Empty saves, save states and half-written files are never uploaded.

`~/.nds-sync/config.json` holds your Google key and the Xbox Device Portal password in
plain text, so don't share it.

## Tests

`pip install pyftpdlib`, then `python3 -m unittest`. They run against stand-in
Google Drive, Wii U and Xbox servers. **It has not yet been run on the real consoles or
handheld.** The save format inside Wii U DS Virtual Console games is the least certain
part: files that aren't a normal DS save size are refused rather than guessed at. Try one game
you don't mind losing first.
