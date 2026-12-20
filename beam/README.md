# Beam: video calls for Android

Beam is a free, FaceTime-style video calling app for Android phones. Pick a name, get a call code like `max-4821`, share it, and call friends who also have Beam, face to face.

| | |
| --- | --- |
| **Video calls** | Full-screen video of your friend, with your own camera in a small window you can drag to any corner. |
| **Call controls** | Mute, camera on/off, flip between front and back camera, hang up. The buttons fade away during a call; tap the screen to bring them back. |
| **Ringing** | Incoming calls play your phone's ringtone and vibrate (silent and vibrate mode are respected). If Beam isn't on screen, a call notification with **Answer** and **Decline** appears and can wake the phone. |
| **Keeps working in the background** | Press Back or Home and Beam stays online so friends can still reach you. A small "Beam is on" notification shows while it's running, with a **Go offline** button. |
| **Picture-in-picture** | Leave the app during a call and the call shrinks into a floating window. An "On a video call" notification has a **Hang up** button. |
| **Recents** | Every call you make or get, including missed and declined calls. Tap someone to call them back, rename them, or remove them. |
| **See when they mute** | You'll see "Muted" or "Camera off" when the other person turns them off. |
| **Busy and unavailable** | Callers hear back if you're on another call, if you decline, if nobody answers, or if the code isn't online. |

## Install on Android

1. Get `app-release.apk`. Either use the copy shared with you, or open this repository's **Actions** tab, pick the latest **Beam APK** run, and download the `Beam-apk` artifact (a zip with the APK inside).
2. Open the APK on your phone. Android asks you to allow installs from that app (for example Chrome or Files). Allow it, then tap **Install**.
3. Open **Beam**, allow the camera, microphone and notifications, type your name, and tap **Get started**.

Beam needs Android 8.0 or newer. Your friends need to install it too.

## Making a call

1. Share your code with the share button next to it (or tell them it).
2. Your friend types your code in **Enter a friend's code** and taps **Call**. You can also paste a whole invite message; Beam finds the code in it.
3. Tap **Accept**. After the first call, they're in your Recents, so next time it's one tap.

**Beam has to be running to get calls.** Opening it once and pressing Back or Home is enough; it stays online in the background. Swiping it away in the Recents screen, or tapping **Go offline**, takes you offline. Some phone makers (Samsung, Xiaomi, Huawei, OnePlus and others) stop background apps aggressively. If calls stop arriving when Beam is in the background, set Beam's battery usage to **Unrestricted** in **Settings → Apps → Beam → Battery**.

## How it works

Beam is a small Android app around a web page (`web/`), which also runs in any modern browser.

- **Connecting:** when Beam is open, it registers your code with a *PeerServer*, a small signalling service that only introduces two phones to each other. By default Beam uses the free public PeerJS server (`0.peerjs.com`).
- **The call itself** goes directly between the two phones over WebRTC, which is always encrypted. If a network blocks direct connections (some mobile networks and office Wi-Fi do), it is relayed through PeerJS's public TURN server; it's still encrypted end to end. Nothing is recorded or stored anywhere.
- **Calling a code:** the caller opens a data channel to the other phone and sends "ring"; the other phone rings, and on **Accept** the video call starts. The same channel carries mute and camera status, and hang-up.

### Using your own server

The public server is shared by everyone who uses PeerJS and has had outages. If it's down or slow, or you want full control, run your own PeerServer:

```sh
npx peer --port 9000
# or: docker run -p 9000:9000 -d peerjs/peerjs-server
```

Put it behind HTTPS (or use a host that provides it), then in Beam open **Settings → Call server (advanced)** and enter its host, port, path and key. **Everyone who calls each other must use the same server.**

## Use it in a browser

Serve the `web/` folder over HTTPS (browsers only allow the camera on `https://` pages or `localhost`), for example with GitHub Pages, or locally:

```sh
cd web && python3 -m http.server 8000
# then open http://localhost:8000
```

Browser and app users can call each other. In the browser, the share button adds a link (`…?call=your-code`) that fills in your code for the person who opens it. A browser tab only receives calls while it's open.

## Build the APK yourself

You need JDK 17 or newer and the Android SDK (platform 35 and build-tools 35).

```sh
cd android
export ANDROID_HOME=/path/to/android-sdk
./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
```

At build time Gradle copies `web/` into the APK, so `web/` is the only place to edit the calling screens. Every push that changes `beam/` also builds the APK on GitHub Actions (`.github/workflows/beam-android.yml`).

Builds are signed with the non-secret key in `android/keystore/` so a newer APK installs over an older one and keeps your Recents. Make your own private key before publishing to a store.

## Files

```
web/                     The calling app (HTML, CSS, JS), shared by the browser and the Android app
  app.js                 Calls, ringing, recents, settings
  vendor/peerjs.min.js   PeerJS 1.5.5 (MIT), the WebRTC + signalling library
android/                 The Android app
  app/src/main/java/io/github/pahpuhbinny/beam/
    MainActivity.java    Hosts the page; camera/mic permissions, picture-in-picture, Back button
    BeamService.java     Foreground service that keeps Beam reachable in the background
    Notifications.java   Incoming call, missed call and status notifications
    CallActionReceiver.java  Answer / Decline / Hang up / Go offline buttons
    Ringer.java          Your phone's ringtone and vibration
```

## Limits

- Calls are one-to-one (no group calls yet).
- Beam can't call FaceTime, WhatsApp or phone numbers; both people need Beam (or the web version).
- Incoming calls only arrive while Beam is running (open or in the background). Waking a fully closed app would need a push-notification service and a server of your own.
- The quality depends on both connections. On a slow network the picture gets softer before it freezes.
