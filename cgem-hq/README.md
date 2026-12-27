# C-Gem HQ

An Android app for running C-Gem Casa Grande Electronics Market together. Both phones see the same information, and changes show up within a second or two.

| Tab | What it does |
| --- | --- |
| **Today** | Shared to-dos with due dates, the next step in each area, and what your partner just did. |
| **Guides** | 14 step-by-step guides (142 steps): LLC, bookkeeping, website, stock, factories in China, Pokémon cards, bulk grading, night market, swap meet, conventions, brick and mortar, Android apps, loans and vehicle. Tick off, assign and add notes to each step. |
| **Board** | A whiteboard with draggable notes and drawing. |
| **Chat** | Group chat sorted by topic. Tap a message to pin it, turn it into a to-do, or put it on the whiteboard. |
| **Team** | Who's on the team, sharing setup, invites and locking. |

Prices and rules in the guides were checked in December 2026. They are general information, not legal or tax advice.

## Install

1. Get `app-release.apk` on each phone (or download the `CGemHQ-apk` artifact from the latest *C-Gem HQ APK* run under Actions).
2. Tap the file and allow your browser or file app to install unknown apps when Android asks.

## Turn on sharing

Until sharing is on, everything stays on one phone. Sharing uses your own Google Firebase project; the free plan is plenty for a small team.

1. **Create the project** at <https://console.firebase.google.com>.
2. **Authentication** → Get started → Email/Password → Enable.
3. **Firestore Database** → Create database → production mode. On the **Rules** tab, replace everything with [`web/firestore.rules`](web/firestore.rules) and publish. The app can also copy these for you.
4. **Project settings** → Your apps → Web (`</>`) → copy the `firebaseConfig` block.
5. In the app: **Team → Set up sharing**, paste the block, and choose an email and password for the app.
6. **Send an invite.** Your partner installs the app, taps **I have an invite code**, pastes the message and picks their own password.
7. **Lock the team** so the code stops working for anyone new.

Never put the invite code or `firebaseConfig` in this public repository.

## Limits

- No notifications while the app is closed. New messages show when you open it.
- Chat is text only and loads the latest 500 messages.

## Develop

`web/` is the whole app; `android/` wraps it in an APK.

```sh
cd android && ./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
cd tools && npm install && npm run build    # only to update the bundled Firebase library
```

`tools/test/e2e.mjs` drives two phones against a local Firebase with the real security rules. It needs Playwright and `firebase-tools`:

```sh
firebase emulators:exec --project demo-cgem "node tools/test/e2e.mjs"
```
