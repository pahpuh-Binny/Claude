# Threshold

A door and gateway visualizer for making art. You build a door out of sacred
geometry and old symbols, and one slider moves the whole picture between
**sun and moon**: masculine and feminine, solar and lunar.

It runs on Android (an APK) and in any web browser. It needs no internet and
keeps everything on your device.

## What you can make

- **Polarity slider.** At the sun end the rays are straight, the metal is gold,
  the pillars are fluted and square-capped with a sun on top, and the sky is warm.
  At the moon end the rays ripple like water, the metal is silver, the pillars are
  ringed with bell capitals and crescents, and the sky deepens toward night.
  Between them the two meet: the rays alternate straight and wavy, the left
  pillar is solar and the right one lunar (you can swap sides).
- **Door shapes:** flat lintel, round, pointed, lancet, horseshoe, ogee,
  trefoil, gable, stepped (ziggurat), keyhole, moon gate and vesica, with up to
  6 nested frames in golden, √2, √3, √5 or double-square proportions.
- **20 symbols** for the crown above the door and the heart on the doors: sun,
  moon, sun-and-moon conjunction, eclipse, star polygons ({5/2}, {7/3} …),
  six-pointed star (shatkona), Sri Yantra, lotus, yin-yang, tadpole swirls
  (tomoe), spiral, ouroboros, seed and flower of life, vesica piscis, the
  philosophers' stone, a North Indian birth chart (kundli), triple moon and an
  eye.
- **Snakes:** kundalini serpents (Ida and Pingala) winding up the door seam
  through seven chakras, serpents coiled round the pillars, a band of twin nagas.
- **Hindu astrology:** a lintel of the nine grahas (Navagraha, with Rahu as the
  serpent's head and Ketu as its tail), a band or wheel of the 27 nakshatras,
  and a wheel of the 12 rashis.
- **Beyond the door:** a starfield with constellations and the Milky Way
  (Akash Ganga), a long river winding to a far mountain, pure light, a void, or
  doors inside doors without end.
- **Bands round the frame:** stars, moon phases, tadpole swirls, lotus petals,
  nakshatras, nagas or beads.
- **Guides for drawing:** centre axis, golden rectangle and spiral, vesica
  construction, circle lattice and rule of thirds.
- **8 palettes**, including two line-art palettes (ink on paper, chalk on slate)
  that leave every shape open for colouring in or tracing.
- **Meaning tab:** a short note on every symbol and choice in the current design.
- **Saved designs**, six starting presets, shuffle, undo and redo, full-screen
  view with pinch zoom.

## Exports

The **Save** tab writes real image files:

| Button | File | Use it for |
|---|---|---|
| PNG | 3000 × 4200 px colour picture (for the portrait shape) | printing, wallpapers, painting over |
| Black and white PNG | pure black lines on white, no grey | stencils, tracing, engraving, laser or vinyl cutting |
| SVG | vector drawing | Inkscape, Illustrator, Cricut, plotters; scales to any size |
| Share | the colour PNG, through Android's share sheet | sending to another app |

On Android, PNGs go to **Pictures/Threshold** (they show up in your gallery)
and SVGs to **Download/Threshold**. On Android 9 and older, Save opens the share
sheet instead. In a browser, the files download.

## Install on Android

1. Get `app-release.apk`. Either use the copy shared with you, or open this
   repository's **Actions** tab, pick the latest **Threshold APK** run, and
   download the `Threshold-apk` artifact (a zip with the APK inside).
2. Open the APK on your phone. Android asks you to allow installs from that app
   (for example Chrome or Files). Allow it, then tap **Install**.
3. Open **Threshold** from your app drawer.

Your saved designs are stored inside the app. Installing a newer APK over the
old one keeps them, because every build is signed with the same key (see
`android/keystore/`). Uninstalling deletes them, so export anything you want to
keep first.

Needs Android 8.0 or newer.

## Build the APK yourself

You need JDK 17 or newer and the Android SDK (platform 35).

```sh
cd threshold/android
./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

To try the web app on a computer, serve the `web` folder with any static
server, for example `python3 -m http.server --directory threshold/web`, and
open http://localhost:8000.

## How it's made

- `web/` is the app. `geometry.js` draws every design as one SVG; the PNG
  exports rasterize that SVG, so what you see is what you export.
  `data.js` holds the palettes, symbols, presets and the Meaning texts.
  `app.js` is the interface.
- `android/` is a thin native shell (`MainActivity.java`) around the web app. At
  build time Gradle copies `web/` into the APK, so `web/` is the only place to
  edit the design. The shell adds saving to the phone's folders and the share
  sheet. Every push that changes either folder builds the APK on GitHub Actions
  (`.github/workflows/threshold-android.yml`).
- Fonts: Cinzel and Alegreya Sans, under the SIL Open Font License
  (`web/fonts/OFL.txt`). `tools/fetch_fonts.py` downloads them again.
