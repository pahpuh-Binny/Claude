plugins {
    id("com.android.application")
    id("com.chaquo.python")
}

android {
    namespace = "io.github.pahpuhbinny.ndssavesync"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.pahpuhbinny.ndssavesync"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }

    signingConfigs {
        // A shared, non-secret key for sideloading, so a newer APK installs over
        // an older one and keeps its settings. See keystore/README.md.
        create("sideload") {
            storeFile = rootProject.file("keystore/sideload.keystore")
            storePassword = "ndssavesync-sideload"
            keyAlias = "ndssavesync"
            keyPassword = "ndssavesync-sideload"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("sideload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// The app runs the same nds_sync.py as every other device.
val copySync = tasks.register<Copy>("copySync") {
    from("../../nds_sync.py")
    into(layout.buildDirectory.dir("syncPython"))
}

chaquopy {
    defaultConfig { version = "3.13" }
    sourceSets {
        getByName("main") { srcDir(layout.buildDirectory.dir("syncPython").get().asFile) }
    }
}

tasks.configureEach {
    if (name.startsWith("merge") && name.endsWith("PythonSources")) dependsOn(copySync)
}
