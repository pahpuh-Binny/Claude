plugins {
    id("com.android.application")
}

android {
    namespace = "io.github.pahpuhbinny.exeunpacker"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.pahpuhbinny.exeunpacker"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        // A shared, non-secret key for sideloading. See keystore/README.md.
        create("sideload") {
            storeFile = rootProject.file("keystore/sideload.keystore")
            storePassword = "exeunpacker-sideload"
            keyAlias = "exeunpacker"
            keyPassword = "exeunpacker-sideload"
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
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        jniLibs {
            // The engines are programs, so Android has to write them to disk.
            useLegacyPackaging = true
            // Already stripped by native/build.sh.
            keepDebugSymbols += "**/*.so"
        }
    }
}

// The engines come from native/build.sh. Without them the app would install
// but could not unpack anything, so stop the build instead.
val checkEngines = tasks.register("checkEngines") {
    val libs = layout.projectDirectory.dir("src/main/jniLibs").asFile
    doLast {
        for (abi in listOf("arm64-v8a", "armeabi-v7a", "x86_64"))
            for (name in listOf("lib7zz.so", "libinnoextract.so"))
                if (!File(libs, "$abi/$name").isFile)
                    throw GradleException("Missing $abi/$name. Run native/build.sh first.")
    }
}
tasks.named("preBuild") { dependsOn(checkEngines) }

dependencies {
    implementation("androidx.core:core:1.13.1")
    testImplementation("junit:junit:4.13.2")
}
