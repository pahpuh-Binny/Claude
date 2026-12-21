import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.FileSystemOperations
import org.gradle.api.file.FileTree
import java.util.Properties
import javax.inject.Inject

plugins {
    id("com.android.application")
}

/**
 * Copies the web app (index.html, styles.css, js/ and fonts/ from ../..) into the
 * APK's assets under www/. The vizmaxx folder is the single source for both the
 * website and the Android app.
 */
abstract class SyncWebAssets : DefaultTask() {
    // The folder also holds this Android project and its build output, so only
    // the web files themselves count as inputs.
    @get:Internal
    abstract val webDir: DirectoryProperty

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    val webFiles: FileTree
        get() = webDir.asFileTree.matching { include(WEB_FILES) }

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun sync() {
        fs.sync {
            from(webDir) { include(WEB_FILES) }
            into(outputDir.dir("www"))
        }
    }

    companion object {
        val WEB_FILES = listOf("index.html", "styles.css", "js/**", "fonts/**")
    }
}

val syncWebAssets = tasks.register<SyncWebAssets>("syncWebAssets") {
    webDir.set(layout.projectDirectory.dir("../.."))
}

// Your private Google Play upload key, if present. Never commit these files:
// keystore/upload.properties names the key file and its passwords.
val uploadProps = rootProject.file("keystore/upload.properties").takeIf { it.isFile }?.let { f ->
    Properties().apply { f.inputStream().use { load(it) } }
}

android {
    namespace = "io.github.pahpuhbinny.vizmaxx"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.pahpuhbinny.vizmaxx"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "1.1"
    }

    signingConfigs {
        // A shared, non-secret key for sideloading. Every build signs with the
        // same key, so a newer APK installs over an older one and your saved
        // presets are kept. Make your own private key before publishing to a store.
        create("sideload") {
            storeFile = rootProject.file("keystore/sideload.keystore")
            storePassword = "vizmaxx-sideload"
            keyAlias = "vizmaxx"
            keyPassword = "vizmaxx-sideload"
        }
        if (uploadProps != null) {
            create("upload") {
                storeFile = rootProject.file("keystore/" + uploadProps.getProperty("storeFile"))
                storePassword = uploadProps.getProperty("storePassword")
                keyAlias = uploadProps.getProperty("keyAlias")
                keyPassword = uploadProps.getProperty("keyPassword")
            }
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
        // For Google Play: ./gradlew bundlePlay makes app-play.aab, signed with your upload key.
        create("play") {
            initWith(getByName("release"))
            signingConfig = signingConfigs.findByName("upload")
            matchingFallbacks += listOf("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Fonts are already compressed.
    androidResources {
        noCompress += listOf("woff2")
    }
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(syncWebAssets, SyncWebAssets::outputDir)
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}
