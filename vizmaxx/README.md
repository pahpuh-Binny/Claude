# VizMaxx

A full-screen, very customizable music and art visualizer for the browser, styled after classic desktop media players. It reacts to a **microphone**, a **camera**, your own **music or video files**, a **picture**, or a **built-in demo track** synthesised live in the browser.

Everything runs locally in the browser: no installs and no uploads. Nothing you play, film or load leaves your device.

## Run it

- **On a computer:** open `index.html` in Chrome, Edge, Firefox or Safari. For the mic and camera, the browser asks for permission the first time.
- **Served:** run `python3 -m http.server` inside this folder, then visit `http://localhost:8000`. On a phone, the page has to be served over `https` for the mic and camera to work.
- **Inside Claude:** the published artifact runs everything except the live mic and camera, which Claude's frame blocks. Music, video, pictures and the demo all work there.
- **On Android:** install the APK (see below). It adds a **Phone audio** source that visualizes music playing in any other app.

## Android app

`android/` wraps the same web files in a small full-screen app (Android 8.0 or newer). The GitHub Actions workflow `VizMaxx APK` builds a signed `app-release.apk` on every push that touches VizMaxx; download it from the run's **Artifacts**. To build it yourself, install the Android SDK and run `./gradlew assembleRelease` in `android/`.

To install, open the APK on the phone and allow your browser or file manager to install unknown apps when Android asks. Later builds install over earlier ones and keep your settings and presets, because every build is signed with the same sideload key (`android/keystore/`).

What the app adds:

- **Phone audio.** Visualize music from music players, video apps, games, or anything else playing on the phone. On Android 10 and newer this uses Android's playback capture: Android asks you to allow screen recording or sharing each time you start it (VizMaxx uses only the sound) and shows a notification with a **Stop** button while it listens. Apps can opt out of being captured; for those, VizMaxx falls back to the phone's overall output when the phone allows that, and otherwise the mic still works. On Android 8 and 9, only the overall-output method exists, and some phones block it.
- The camera and mic work as in a browser, after Android's permission prompts.
- Snapshots save to **Pictures/VizMaxx** and recordings to **Movies/VizMaxx**.
- Always full screen, and the screen stays on. The back button closes open panels first. Double-tap the visuals to hide or show the controls.
- Works offline: the fonts are bundled in `fonts/` (SIL Open Font License, see `fonts/OFL.txt`).

Recordings made while using Phone audio have video only: the captured sound drives the visuals and is not saved.

### Google Play

`./gradlew bundlePlay` in `android/` builds `app/build/outputs/bundle/play/app-play.aab` for Google Play, signed with your private upload key. The build looks for the key in `android/keystore/upload.jks` and `android/keystore/upload.properties`; both are kept out of git. `android/play-store/LISTING.md` has the store text, the Play Console answers and the steps for a first upload, next to the icon, feature graphic and screenshots. `privacy.html` is the privacy policy page Play asks for.

To have GitHub build the Play bundle too, add two repository secrets: `VIZMAXX_UPLOAD_KEYSTORE_BASE64` (the output of `base64 -w0 upload.jks`) and `VIZMAXX_UPLOAD_KEY_PASSWORD`. The `VizMaxx APK` workflow then also uploads a `VizMaxx-aab` artifact.

## What's in it

| Part | What it does |
| --- | --- |
| **Player deck** | LCD with time, a scrolling title, a mini spectrum, live BPM and FPS; transport, seek, volume, shuffle, repeat; source buttons; preset switcher. Drag it anywhere by its title bar. |
| **13 scenes** | Plasma flow, Hyper tunnel, Kaleido bloom, Julia trip, Vortex spiral, Star warp, Liquid dream, Sonic rings, Hex pulse, Camera prism, Neon scope, Mandala, Fractal fold. All are GPU shaders. |
| **Trails** | Each frame feeds back into the next, zoomed, twisted, wobbled and hue-drifted, with three blend modes (smoke, glow, melt). |
| **Colour** | 16 palettes, a 5-stop gradient editor, rainbow spin, single colour, or colours sampled live from the **camera or picture**. Colour cycling, and colour jumps on beats, bass, treble, pitch or camera motion. |
| **Colour EQ** | 10 bands, from 31 Hz to 16 kHz. Each band has its own colour and level slider, and glows as loudly as that part of the music plays. It can paint the whole visual, or colour the visualizer bars. Includes band colour sets and level shapes. |
| **Audio EQ** | A real 10-band graphic equalizer with preamp, response curve and 11 presets. It shapes what you hear and what the visuals react to. |
| **Classic visualizer layer** | Spectrum bars (LED segments, falling peaks), mirror bars, dot matrix, circle spectrum, oscilloscope, radial wave, waterfall, and beat particles. |
| **Effects** | Glow, chromatic split, beat flash, screen mirrors (2-, 4- and 8-way), pixelate, posterize, invert, scanlines, film grain, vignette, brightness, contrast, saturation, hue rotate. |
| **Camera / video / art layer** | Six blends (mix, screen, thermal colourize, multiply, neon edges, difference), optionally sent through the kaleidoscope. With no sound playing, **your movement drives the visuals**. |
| **Presets** | 17 built-in looks, Chaos (randomise everything), Autopilot (timed or on the beat), save your own, and share a look as a copyable code. |
| **Extras** | Snapshot to PNG, record video (WebM) with sound, 6 player skins, panel opacity, render quality, auto-hiding controls, drag-and-drop files, fullscreen. |

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play / pause |
| F | Fullscreen (or double-click the visuals) |
| H | Hide / show all controls |
| E / L | Control room / playlist |
| R | Chaos |
| ← → | Previous / next preset |
| 1–9, 0 | Jump to a scene |
| [ ] | Previous / next palette |
| ↑ ↓ | Volume |
| M C D O | Mic, camera, demo, open files |
| S | Snapshot |
| A | Autopilot |

Drag on the visuals to move their centre; scroll to zoom.

## Files

- `index.html`: the page and the player markup
- `styles.css`: layout and the six skins
- `js/shaders.js`: the WebGL2 scene and post-processing shaders
- `js/audio.js`: audio graph (sources, EQ, analyser, recorder) and the synthesised demo track
- `js/app.js`: analysis, beat detection, colour engine, renderer, visualizer overlay, presets and UI
- `fonts/`: Chakra Petch and VT323, bundled for offline use
- `android/`: the Android app (WebView wrapper, phone-audio capture service, sideload signing key)
- `privacy.html`: the privacy policy for the Play listing

Plain scripts with no build step, so the app also works when opened straight from disk.
