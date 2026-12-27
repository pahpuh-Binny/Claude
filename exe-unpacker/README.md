# Exe Unpacker

An Android app that turns a Windows installer into the folder of files it would
install. It does not run the installer. It reads the package and unpacks it.

## Use it

1. Tap **Choose installer** and pick an `.exe` or `.msi`. You can also use
   *Open with* or *Share* from a file manager.
2. The files appear in `Download/Exe Unpacker/<installer name>/`.
3. Install files found inside are listed on the result page. Tap one to unpack
   it, to install it if it is an `.apk`, or to open it in another app.

With **Unpack inner installers too** on (the default), setup files found inside
the installer are unpacked as well, each into a folder next to it.

If an installer comes in several pieces (`setup.exe` with `setup-1.bin`, or an
`.msi` with a `.cab`), select all the pieces together.

## What it can open

| Installer type | Result |
| --- | --- |
| Inno Setup | Program files under `app/` |
| NSIS | Program files |
| MSI | Real folder and file names, such as `Program Files/...` |
| Self-extracting 7z, ZIP and CAB | The packed files |
| Setup bundles (WiX Burn and similar) | Each package, with its original name when the bundle lists it |

Limits:

- Android cannot run Windows programs. Unpacked programs need Windows, or an
  emulator app such as Winlator.
- Registry entries, services and shortcuts are not created, because the
  installer's own steps never run.
- Small "web installers" download their files when run on Windows, so there is
  nothing inside to unpack. The app says so and puts a copy in the folder.
- InstallShield `.cab` files and RAR-based self-extractors are not supported.
- Keep the app open while it works. Android may pause it in the background.
- The installer is copied to private storage first, so allow free space for it
  as well as for the unpacked files.

## Build

You need JDK 17, the Android SDK, and Android NDK r27 or newer.

```sh
ANDROID_NDK_HOME=/path/to/ndk native/build.sh   # once: builds the engines
./gradlew assembleRelease
```

The APK is `app/build/outputs/apk/release/app-release.apk`. GitHub Actions also
builds it on every push: open the **Exe Unpacker APK** run and download
`ExeUnpacker-apk`.

The tests unpack small installers with the real engines on your computer:

```sh
SEVENZIP_BIN=$(which 7zz) INNOEXTRACT_BIN=$(which innoextract) ./gradlew testReleaseUnitTest
```

`app/src/test/fixtures/make.sh` regenerates those installers.

## Engines and licences

- [7-Zip](https://www.7-zip.org/) 26.06, GNU LGPL, built without its RAR code
- [innoextract](https://constexpr.org/innoextract/) 1.13.0 (crazy-max fork), zlib licence,
  with Boost, XZ Utils (liblzma), bzip2 and zlib

Both are separate programs that the app starts. `native/sources/` holds the
source of the two engines, and `native/build.sh` fetches the libraries and
checks every download against a fixed checksum.
