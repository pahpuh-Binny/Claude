plugins {
    id("com.android.application")
}

android {
    namespace = "io.github.pahpuhbinny.multiview.car"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.pahpuhbinny.multiview.car"
        // The Honda Display Audio runs Android 4.2.2 (API 17).
        minSdk = 17
        targetSdk = 33
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        // The same shared, non-secret sideload key as the phone app (see ../android/keystore/README.md).
        create("sideload") {
            storeFile = rootProject.file("../android/keystore/sideload.keystore")
            storePassword = "multiview-sideload"
            keyAlias = "multiview"
            keyPassword = "multiview-sideload"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("sideload")
        }
        debug {
            signingConfig = signingConfigs.getByName("sideload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    sourceSets {
        // The client code the phone app's tests also use, so both sides stay in agreement.
        getByName("main").java.srcDir("../shared/src")
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    lint {
        // An old head unit is the whole point: fail if anything needs a newer Android than API 17.
        abortOnError = true
        checkReleaseBuilds = true
        error += "NewApi"
        error += "InlinedApi"
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
