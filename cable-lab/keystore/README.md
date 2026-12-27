# Sideload signing key

`sideload.keystore` signs every APK this project builds, so a newer APK
installs over an older one and keeps your saved cables.

This key is **not secret**: its passwords are in `app/build.gradle.kts`.
Generate your own private key, kept out of the repository, before
publishing to a store.
