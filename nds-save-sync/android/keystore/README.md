# Sideloading key

`sideload.keystore` is a shared, **non-secret** key: its password is in
`app/build.gradle.kts`. Every build uses it, so a new APK installs over an old one
and keeps its settings. Anyone could sign with it, so only install APKs you built or
got from this repository.
