# Multiview Car

The big-screen half of Multiview's **Send to car**. It runs on a car's head unit (built for a Honda Display Audio, **Android 4.2.2**) and plays the videos your phone shares. **The phone is the browser; the car is just the screen.**

## Why it's a separate app

Android 4.2.2's built-in browser engine dates from 2012. It can't open most of today's websites (it doesn't use TLS 1.2 by default), can't play modern web video, and the Multiview browser itself needs Android 8 or newer. So instead of porting the browser, the phone does the browsing, decrypting and downloading, and the car plays the result.

```
 phone (Multiview)  ── hotspot / Wi-Fi ──▶  car (Multiview Car)
 saved videos, web videos                    plays them on the big screen
```

## What you need

- The phone with the new Multiview (**Menu → Send to car**).
- The car's head unit on the **phone's Wi-Fi hotspot** (or the same Wi-Fi). If your unit has no Wi-Fi, this won't work as built: the connection is ordinary network traffic, so any link that carries IP between the two (Wi-Fi, a Bluetooth network connection, USB tethering) would do, but I could only build for Wi-Fi addressing and haven't tried the others.
- A way to install an APK on the head unit. Honda doesn't support that, and I couldn't test how your unit lets you do it. Use whatever got you into its Android Settings screen (for example a file manager app and a USB stick, or `adb install`).

## Using it

1. On the phone: **Multiview → Menu → Send to car → Start sharing**. It shows a 6-digit PIN.
2. Join the car to the phone's hotspot.
3. On the car, open **Multiview Car**. It fills in the phone's address (usually the hotspot's gateway, e.g. `192.168.43.1`); type the PIN on the on-screen keypad and tap **Connect**. Next time it reconnects by itself while the phone is still sharing.
4. Pick a video on the car, or tap **Play** next to a video on the phone. The phone also has pause, next, and ±30 s buttons.

Videos come from:
- **Your saved videos** (decrypted on the phone as the car reads them; nothing is written to disk). Open the vault, long-press to select, **Send to car**, or **Play on car** on one video.
- **Video files on web pages**: the video button in the address bar, or press and hold a link to a video file. The phone fetches it (with the page's logins) and passes it on. Streams (`.m3u8`) can't be sent directly: save them to the vault first, which turns them into an ordinary video file.

## Safety: parked only

Watching video on a car's front screen while driving is dangerous and illegal in many places.

- The car app reads the GPS speed and **pauses video and covers the picture whenever the car is moving** (above about 5 km/h). It resumes only when you press play after the car has stopped.
- If the head unit doesn't give the app a GPS speed, it can't tell. It then asks you to confirm "I'm parked" before the first video.
- There is no way to turn the guard off. It only protects you if the GPS data reaches the app; you are responsible for using this safely and legally.

## Video formats

The head unit decodes video itself, and on Android 4.2.2 that means **H.264 (AVC) video with AAC sound in MP4** works best (up to what that unit's hardware handles, often 1080p). HEVC/H.265, VP9, AV1 and Opus sound generally don't play on Android 4.2. When a video can't play, the car says so and tells the phone. Most videos from the web are H.264, and that's what the vault keeps them as.

## Security

- Sharing is **off until you start it**, and stops when you tap Stop (the phone also shows a notification while it's on).
- The car must type the **PIN**. After 5 wrong PINs in a row it locks for a minute and picks a new PIN. Each pairing gets a random token.
- The phone **only answers machines on private/local networks** (hotspot, home Wi-Fi), never the public internet.
- The car can only ask for videos you put on the playlist. It can't make the phone fetch any address of its own.
- The link is **plain HTTP**: old Android can't do modern encryption, so anyone *on the same hotspot or Wi-Fi* who also had the PIN-issued token could watch what's being shared. Use your own hotspot, not a public Wi-Fi.

## Building

```sh
cd car-receiver
export ANDROID_HOME=/path/to/android-sdk
./gradlew testDebugUnitTest assembleRelease lintDebug
# APK: app/build/outputs/apk/release/app-release.apk
```

Lint treats "uses something newer than Android 4.2" as an error, so the app can't quietly start needing a newer Android. The shared client (`shared/src/.../CarClient.java`) is also compiled into the phone app's tests, which run the phone's real server against it.

The APK is signed with the same shared sideload key as the phone app (see `../android/keystore/README.md`).
