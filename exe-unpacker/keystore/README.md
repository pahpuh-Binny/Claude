# Sideload signing key

`sideload.keystore` signs every build with the same key, so a newer APK
installs over an older one. It is **not secret**: its passwords are in
`app/build.gradle.kts`. Generate your own private key before publishing the app
to a store.
