# Cable Lab

A free USB tester for Android, with no ads. Name a cable, run the tests, and
the app keeps a record of what that cable has been proven to do: power, USB 2
data, USB 3 data and video. Anything it hasn't tested says so.

Needs Android 9 or newer.

| Tab | What it does |
| --- | --- |
| **Check** | 30-second cable check, verdict, and a wiggle test for loose plugs |
| **Power** | Live watts, volts and amps, charger limit, battery health, charging history |
| **Data** | Attached devices and their real link speed, drive and file speed tests, computer speed test, drivers, display and audio tests |
| **Safety** | Background guardian with heat, fault, weak-charger, dropout and charge-limit alerts |
| **Cables** | Every cable you've tested, ranked, with a report to share |

## Install

Download `CableLab-apk` from the latest **Cable Lab APK** run under the
repository's Actions tab, unzip it and open the APK on your phone. Android will
ask you to allow installs from that source.

## How the main tests work

- **Charging** is measured at the battery, which is all Android exposes. Units
  and sign differ between phones, so the app learns both from the readings.
- **USB 3 wires**: a USB 3 device states its top speed even when linked at
  USB 2. If it falls back on a phone that has made a USB 3 link before, the
  cable or adapter is the likely limit.
- **Drive test** sends read-only commands straight to the drive, so caching
  can't inflate the result, and reads data twice to catch corruption. It works
  with ordinary (bulk-only) USB drives.
- **Computer test**: the phone serves a speed-test page on the USB network and
  loopback only, never on Wi-Fi.

## Advanced access (optional)

Android keeps its USB-C diagnostics from ordinary apps. With
[Shizuku](https://shizuku.rikka.app/), or a one-time
`adb shell pm grant io.github.pahpuhbinny.cablelab android.permission.DUMP`,
the app can also read moisture detection, missing data wires, flaky-connection
warnings and display cable status. What appears depends on the phone. The app
only reads; it changes no system settings.

## What a phone can't do

It can't measure the charger's output voltage or a cable's resistance; that
takes an inline USB meter. The guardian can warn you but can't cut the power.
A clean result doesn't certify a cable or charger as safe.

## Build

```
./gradlew assembleRelease        # APK in app/build/outputs/apk/release
./gradlew testDebugUnitTest      # tests; screenshots land in app/build/screens
```

USB names come from the [USB ID database](http://www.linux-usb.org/usb-ids.html)
(3-clause BSD, see `app/src/main/assets/usb.ids.LICENSE.txt`).
