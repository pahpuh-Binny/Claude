# Sideload signing key

`sideload.keystore` signs the VizMaxx APKs this project builds, so every
build has the same signature and a newer APK installs over an older one
without wiping your saved settings and presets.

This key is **not secret**: its passwords are in `app/build.gradle.kts`.
It is only meant for installing the app on your own devices. If you ever
publish the app to a store, generate your own private key and keep it out
of the repository.

## Google Play upload key

Google Play builds (`./gradlew bundlePlay`) are signed with a separate,
private upload key instead: `upload.jks`, with its passwords in
`upload.properties` next to it. Both files are listed in `.gitignore` and
must never be committed. Keep a backup of them: every Play update has to be
signed with the same upload key.
