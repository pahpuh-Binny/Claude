# FABRICATOR: 3D Printer Acquisition Protocol

A retro 16-bit, cyber-futuristic field guide to getting a 3D printer, ideally for free. It runs as an Android app or in any web browser and works fully offline.

Your mission: acquire a fabricator. Explore eight sectors, clear rooms by ticking off checklist objectives, earn XP, rank up and unlock upgrades along the way. NOZ-1, your hovering nozzle drone, hands out tips.

## Sectors (routes)

| # | Sector | Route | What's inside |
| --- | --- | --- | --- |
| 00 | **Briefing Deck** | Recon | FDM vs resin, specs that matter, budget, free slicers, free CAD, safety, scouting your area |
| 01 | **Salvage Wastes** | Free | Asking your network, Buy Nothing / Freecycle, free listings, repairing broken printers, upgrade waves, institutional surplus, e-waste |
| 02 | **Signal Towers** | Earn · Win | Design contests, creator points (Printables, MakerWorld), grants (DonorsChoose), robotics/maker teams, asking your employer, pooled gifts, giveaways, becoming a reviewer |
| 03 | **Access Nodes** | Use free | Libraries, makerspaces, campus fab labs, a friend's printer, print services |
| 04 | **Barter Nexus** | Trade | Trading stuff, trading skills, trade-up chains, co-op printers, trade-in promotions |
| 05 | **Forge Depths** | Build | Builder skills, kits, Voron builds, rebuilding old printers, scrapyard RepRap, group buys |
| 06 | **Credit Spire** | Buy | Used market, a used-printer inspection checklist, haggling, refurbished, sale timing, buying new, discount stacking, saving up, payment plans (with warnings) |
| 07 | **Fabrication Core** | Post-acquisition | Unlocks when you log your printer: setup, first layer, calibration, maintenance, upgrades, earning it back, paying it forward |

That's 55 rooms and 252 objectives in total. Each room shows its cost, threat (difficulty), time, and odds of actually landing you a printer. Some rooms add hazard warnings, NOZ-1 tips and links.

## Game systems

- **XP and ranks:** every objective earns XP, cleared rooms and boss rooms give bonuses, and 10 ranks run from SCRAP DRONE to OMNIFORGE. The XP bar is drawn as segmented energy tanks.
- **Sector map:** a map of rooms that light up as you explore and clear them.
- **Route scanner:** answer 7 questions (budget, timeline, tinkering, trade goods, school/work, social comfort, design interest). It picks a primary and backup route and marks 6 waypoint rooms on your map.
- **Daily directive and streaks:** one suggested objective a day, plus a day-streak counter.
- **25 upgrades (achievements)** such as Scavenger, The Closer, Boss Hunter, Zero-Credit Legend and Full Map.
- **Log:** a Credit Cache savings tracker with a goal, Signals (a lead tracker with statuses from SIGNAL to SECURED), and Field Notes.
- **"I got a printer!":** log your printer for a fanfare, +250 XP and the Fabrication Core sector.
- **Polish:** chiptune sound effects, haptics on Android, CRT scanlines, an animated pixel-art parallax background and a boot sequence. Sound, scanlines, animations and the boot screen can each be turned off under STATUS → SYSTEM.
- **Save codes:** back up or move your progress (STATUS → SAVE CODE).

## Install on Android

1. Get `app-release.apk`. Either use the copy shared with you, or open this repository's **Actions** tab, pick the latest **Fabricator APK** run and download the `Fabricator-apk` artifact (a zip with the APK inside).
2. Open the APK on your phone. Android asks you to allow installs from that app (for example Chrome or Files). Allow it, then tap **Install**.
3. Open **Fabricator** from your app drawer.

You need Android 8.0 or newer. Everything, including the fonts, is inside the app.

**Your progress** is stored inside the app. A newer APK installs over the old one and keeps your progress, because every build is signed with the same key (see `android/keystore/`). Uninstalling deletes it, so back up a save code first.

## Use it in a browser

Serve the `web/` folder (run `python3 -m http.server` inside it, then visit `http://localhost:8000`), or host it on GitHub Pages and use **Add to Home Screen** on your phone.

## Build the APK yourself

You need JDK 17 or newer and the Android SDK (platform 35, build-tools 35).

```sh
cd android
export ANDROID_HOME=/path/to/android-sdk
./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

The Android app is a thin native shell (`android/app/src/main/java/.../MainActivity.java`) around the web app. Gradle copies `web/` into the APK at build time, so `web/` is the only place to edit content and design. Every push that changes these folders also builds the APK on GitHub Actions (`.github/workflows/fabricator-android.yml`).

## Editing the guide

All guide content lives in [`web/data.js`](web/data.js) as plain objects: sectors, rooms, checklists, tips, links, the scanner questions and the rank names. Step progress is saved by position (`roomId.stepIndex`), so add new steps at the end of a room's list to keep existing progress lined up.

Pixel art lives in [`web/sprites.js`](web/sprites.js) as text grids. The Android launcher icon is generated from the same `printer` sprite.

## Accuracy

Prices, models, reward programs, contests and store policies change often. The guide gives rough price ranges and names programs as examples. Check the current details before you spend money or count on a program. Links open in your phone's browser.

## Credits

Fonts: Press Start 2P, VT323 and Silkscreen, under the SIL Open Font License (see `web/fonts/OFL.txt`). `tools/fetch_fonts.py` downloads them again if needed. All pixel art and code are original to this project.
