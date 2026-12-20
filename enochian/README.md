# Enochian

An Android app (that also runs in any web browser) for learning **Enochian**, the "angelic" language recorded by John Dee and Edward Kelley in 1583–1584. It teaches the 21-letter script, the vocabulary of the Calls, and the first three Keys line by line. It works fully offline.

## What's inside

| Tab | What it does |
| --- | --- |
| **Learn** | A course of 16 short lessons: four on the letters, an alphabet review, seven on words (first words, words of calling, heaven and earth, counting, power and justice, directions and angels, body and garments) and four on lines of the Keys. Lessons teach with cards, then quiz you with multiple choice, matching pairs, spelling with glyph tiles and putting words in order. Mistakes come back at the end of the lesson. You earn XP, a daily streak and up to three stars per lesson. |
| **Letters** | All 21 letters with their names, English values, sounds and tips for telling them apart. Tap a letter to watch it drawn stroke by stroke, then **Trace it** with your finger and get a score. Sort in English order or in the order Dee received them. **Scribe** turns anything you type into Enochian letters, written right to left, with an on-screen Enochian keyboard. |
| **Practice** | Spaced review (Leitner boxes): what you learn comes back after 1, 2, 4, 8, 16 and 32 days, and resets when you miss it. Drills for letter names, letter sounds, reading, meanings and spelling, and a 60-second speed round with a best score. |
| **Keys** | The First, Second and Third Keys in Enochian letters and in transcription, with Dee's English under every line. Tap any word for its meaning. Hide the English to test yourself, then **Practise this Key**. |
| **Words** | 210 words with Dee's meanings, searchable in either language and filtered by Key. Each word shows its letters, the lines where it appears, and can be added to your review deck. |

The **ⓘ** button on the Learn tab has a short history of the language, notes on pronunciation, sources, the theme and daily-goal settings, and a progress code for backing up or moving your progress.

## Install on Android

1. Get `app-release.apk`. Either use the copy shared with you, or open this repository's **Actions** tab, pick the latest **Enochian APK** run, and download the `Enochian-apk` artifact (a zip with the APK inside).
2. Open the APK on your phone. Android asks you to allow installs from that app (for example Chrome or Files). Allow it, then tap **Install**.
3. Open **Enochian** from your app drawer.

The app needs Android 8.0 or newer. **Your progress** stays in the app. Installing a newer APK over the old one keeps it, because every build is signed with the same key (`android/keystore/`). Uninstalling deletes it, so back it up first with **ⓘ → Copy code** or **Share code**.

## Use it in a browser

Open `web/index.html`, or serve the folder (`python3 -m http.server` inside `web/`, then visit `http://localhost:8000`).

## Build the APK yourself

You need JDK 17 or newer and the Android SDK (platform 35 and build-tools 35).

```sh
cd android
export ANDROID_HOME=/path/to/android-sdk
./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

The Android app is a thin native shell around the web app. At build time Gradle copies `web/` into the APK, so `web/` is the only place to edit content and design. Every push that changes this folder also builds the APK on GitHub Actions (`.github/workflows/enochian-android.yml`).

## The content and its sources

All course content lives in [`web/data.js`](web/data.js):

- **Letters**: names, English values, sounds, Dee's order, and a hint for recognising each one.
- **Glyphs**: the letter shapes, drawn for this app as pen strokes on a 100 × 100 grid after the letter tables in Dee's manuscripts. They are not taken from any font.
- **Keys**: the first three Calls, line by line, with Dee's English.
- **Lexicon**: 210 words. Meanings are Dee's own English glosses, as collected in Donald Laycock's *The Complete Enochian Dictionary* (1978). Words from the three Keys are linked to every line they appear in automatically.
- **Lessons**: which letters, words or lines each lesson teaches.

To add a word, append `['word', 'meaning', 'Key 5']` to `LEXICON`. To add a lesson, append an entry to `LESSONS`.

Enochian has a small corpus and a lot of disagreement. Letter shapes, spellings (for example *zacar* and *zacare*) and pronunciation vary between Dee's manuscripts and later editions, and nobody knows for certain how Dee and Kelley pronounced the words. The app says so where it matters; treat it as a starting point.

## Files

```
web/                  The app (HTML, CSS, JS), shared by the browser version and the Android app
  data.js             Letters, glyphs, Keys, lexicon and lessons
  app.js              Lessons, exercises, spaced review, tracing, scribe
  fonts/              EB Garamond and Atkinson Hyperlegible (SIL Open Font License)
android/              Gradle project that wraps web/ in a WebView
tools/fetch_fonts.py  Downloads the fonts
```

## Credits

Fonts: EB Garamond and Atkinson Hyperlegible, under the SIL Open Font License 1.1 (`web/fonts/OFL.txt`). The Enochian texts are Dee's, from the 1580s, and are in the public domain.
