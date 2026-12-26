# Unpack

An archive extractor for Android 8.0 and newer. Open an archive, look inside,
and extract all of it or just the files you tick, to your phone or SD card.

- **Opens** ZIP, 7z, RAR (including RAR5), TAR (plain, gz, bz2, xz, zst), CAB,
  ISO, CPIO and LHA, plus single compressed files like `notes.txt.gz`.
- **Password-protected ZIPs** work, both classic and AES.
- **Several at once**: pick more than one archive and each gets its own folder.
- **Never overwrites**: files go into a new folder named after the archive.
- **Private**: no internet or storage permission. The app only sees the files
  and folders you pick.

It can't open encrypted RAR or 7z files, split archives (`.part1.rar`, `.7z.001`)
or software installers.

## Install

Copy `app-release.apk` to your phone, tap it, and allow installs from that app
when Android asks. The APK is built by the "Unpack APK" GitHub Actions workflow
and by the command below.

Android doesn't let apps extract straight into the top level of internal storage
or into Download. Make or pick a folder inside them.

## Build and test

    ./gradlew assembleRelease            # app/build/outputs/apk/release/app-release.apk
    ./gradlew testDebugUnitTest          # path safety and selection
    ./gradlew connectedDebugAndroidTest  # real archives; needs a device or emulator

Reading archives is done by [libarchive](https://www.libarchive.org/), through
[libarchive-android](https://github.com/zhanghai/libarchive-android) (Apache 2.0).
