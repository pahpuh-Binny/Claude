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
- **47 symbols, each with its meaning,** to place in seven spots: above the
  door, across both doors, on the left and right door, on top of each pillar,
  and on the ground before the door like a rangoli.
  - Sky: sun, moon, sun-and-moon conjunction, eclipse, star polygons
    ({5/2}, {7/3} …), triple moon and an eye.
  - Sacred geometry: seed and flower of life, vesica piscis, spiral, yin-yang
    and tadpole swirls (tomoe).
  - Hindu: Om, trishula, conch (shankha), chakra, damaru, linga, tripundra,
    kalasha, diya lamp, rangoli, shatkona, Sri Yantra, lotus, a North Indian
    birth chart (kundli) and the swastika in its Hindu form.
  - Alchemy: the four elements, the tria prima (sulfur, mercury, salt), the
    seven metals and their planets, antimony, Dee's Monad, the caduceus, the
    ouroboros, the philosophers' stone and the four colours of the Great Work.
- **Draw your own symbols** in a small drafting table: line, compass circle,
  arc, curve, polygon, star polygon, golden spiral and freehand tools; guides
  for a compass rose, the seed, flower and fruit of life, the vesica piscis and
  a square grid; snapping to centres, ends, midpoints and every crossing;
  construction lines that never print; repeat round the centre up to 12 times
  and mirror. Pinch to zoom in for detail. Your symbols go anywhere a built-in
  one can, with a meaning you write.
- **Text on the door:** up to four inscriptions over the arch, on a tablet,
  across the doors, on the step, down the pillars or as a caption, in 10 fonts
  (Roman capitals, blackletter, uncial, old print, script, Devanagari) or a
  font file of your own. Finish them gilded, in ink or as outlines. Fourteen
  ready inscriptions, from AS ABOVE, SO BELOW to ॐ नमः शिवाय, each explained in
  the Meaning tab.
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
- **Saved designs**, eight starting presets (among them the Alchemist's Door
  and the Door of Om), shuffle, undo and redo, full-screen view with pinch zoom.

## Exports

The **Save** tab writes real image files:

| Button | File | Use it for |
|---|---|---|
| PNG | 3000 × 4200 px colour picture (for the portrait shape) | printing, wallpapers, painting over |
| Black and white PNG | pure black lines on white, no grey | stencils, tracing, engraving, laser or vinyl cutting |
| SVG | vector drawing | Inkscape, Illustrator, Cricut, plotters; scales to any size |

Text in the bundled fonts, and in your own fonts for Latin, Greek and Cyrillic
letters, is turned into outlines, so it stays exactly as drawn in every file.
Devanagari is drawn by the browser instead (its letters join in ways only a
full text engine can lay out), so the SVG carries the font inside it.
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

Your saved designs, the symbols you draw and the fonts you add are stored
inside the app. Installing a newer APK over the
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
  `data.js` holds the palettes, symbols, presets, inscriptions and the Meaning
  texts. `fonts.js` loads fonts, `draw.js` is the symbol editor and `app.js`
  is the interface.
- `android/` is a thin native shell (`MainActivity.java`) around the web app. At
  build time Gradle copies `web/` into the APK, so `web/` is the only place to
  edit the design. The shell adds saving to the phone's folders, the share
  sheet and the file picker for adding fonts. Every push that changes either folder builds the APK on GitHub Actions
  (`.github/workflows/threshold-android.yml`).
- Interface fonts: Cinzel and Alegreya Sans. `tools/fetch_fonts.py` downloads
  them again.
- Fonts for text on the door, in `web/fonts/text/`: Cinzel (The Cinzel Project
  Authors), Cinzel Decorative (Natanael Gama), IM Fell English (Igino Marini),
  UnifrakturMaguntia (j. 'mach' wust and Peter Wiegel), Uncial Antiqua (Brian
  J. Bonislawsky, Astigmatic), Metamorphous (Sorkin Type Co), Almendra (Ana
  Sanfelippo), Great Vibes (The Great Vibes Pro Project Authors), Yatra One (The
  Yatra Project Authors) and Tiro Devanagari Sanskrit (The Indigo Project
  Authors). `tools/fetch_text_fonts.py` downloads them again.
- Every font is under the SIL Open Font License 1.1 (`web/fonts/OFL.txt`).
- [opentype.js](https://github.com/opentypejs/opentype.js) 2.0.2 turns letters
  into outlines, under the MIT license (`web/vendor/opentype-LICENSE.txt`).
