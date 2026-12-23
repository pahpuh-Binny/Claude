# Latin

An Android app (that also runs in any web browser) for learning **Latin**, from the first sounds to the opening of Vergil's *Aeneid*. It works fully offline.

## What's inside

| Tab | What it does |
| --- | --- |
| **Learn** | A course of 36 short lessons: sounds, 12 sets of words, 14 points of grammar and 8 readings. Lessons teach with cards, then quiz you with multiple choice, matching pairs, spelling with letter tiles and rebuilding lines. Mistakes come back at the end of the lesson. You earn XP, a daily streak and up to three stars per lesson. |
| **Grammar** | Tables for every noun, adjective and verb family, the explanations from the course, a pronunciation guide (classical, with church Latin where it differs), and **Look up**: type any form, such as *puellarum* or *virumque*, to see what it is. |
| **Practice** | Spaced review (Leitner boxes): what you learn comes back after 1, 2, 4, 8, 16 and 32 days, and resets when you miss it. Drills for meanings, spelling, noun endings, verb endings, and sounds and stress, plus a 60-second speed round. |
| **Read** | Six graded texts: a beginner's story, famous sayings, Genesis 1, Caesar, Catullus and Vergil. Tap any word for its meaning and form. Hide the English to test yourself, or show the text in Roman capitals. |
| **Words** | 358 words with meanings, dictionary forms, stress and full tables. Search in Latin (any form, long marks optional) or English. |

The **ⓘ** button on the Learn tab has notes on the language, the theme and daily-goal settings, and a progress code for backing up or moving your progress.

## Install on Android

1. Get `app-release.apk`. Either use the copy shared with you, or open this repository's **Actions** tab, pick the latest **Latin APK** run, and download the `Latin-apk` artifact (a zip with the APK inside).
2. Open the APK on your phone. Android asks you to allow installs from that app (for example Chrome or Files). Allow it, then tap **Install**.
3. Open **Latin** from your app drawer.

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

The Android app is a thin native shell around the web app. At build time Gradle copies `web/` into the APK, so `web/` is the only place to edit content and design. Every push that changes `web/` or `android/` also builds the APK on GitHub Actions (`.github/workflows/latin-android.yml`).

## Changing the content

All course content is in [`web/data.js`](web/data.js), with notes on the format beside each list. You only enter a word's stems; [`web/grammar.js`](web/grammar.js) builds the forms. After a change, run:

```sh
node tests/check.js     # paradigms, stress, and that every word in the texts has a gloss and a headword
node tests/browser.js   # plays every lesson and opens every page (needs Playwright)
```

Don't mark Latin text with `lang="la"`: EB Garamond then draws every u as v.

## Limits

- The tables cover the indicative (all six active tenses and the present passive), infinitives and commands. The subjunctive is explained only where a text uses it.
- There is no recorded audio; pronunciation is written out.

## Files

```
web/                  The app (HTML, CSS, JS), shared by the browser version and the Android app
  data.js             Sounds, words, texts and lessons
  grammar.js          Builds and looks up forms; syllables and stress
  app.js              Lessons, exercises, spaced review, reader
  fonts/              EB Garamond and Atkinson Hyperlegible (SIL Open Font License)
android/              Gradle project that wraps web/ in a WebView
tests/                Content and browser checks
tools/fetch_fonts.py  Downloads the fonts
```

## Credits

Fonts: EB Garamond and Atkinson Hyperlegible, under the SIL Open Font License 1.1 (`web/fonts/OFL.txt`). The story “Julia and Argus” and the translations were written for this app; the other texts are in the public domain.
