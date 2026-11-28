package io.github.pahpuhbinny.multiview.ext

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Base64
import io.github.pahpuhbinny.multiview.Prefs
import io.github.pahpuhbinny.multiview.browser.UrlTools
import io.github.pahpuhbinny.multiview.security.ContentBlocker
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList

/**
 * The installed userscripts and extensions: installing, switching on and off, removing, and
 * building the scripts the browser adds to pages.
 */
object ExtensionManager {

    private lateinit var appContext: Context
    private lateinit var store: ExtensionStore
    @Volatile private var loaded: List<Extension> = emptyList()
    @Volatile private var cache: List<String>? = null
    private var template: String? = null
    private val listeners = CopyOnWriteArrayList<() -> Unit>()
    private val main = Handler(Looper.getMainLooper())
    @Volatile var generation = 0
        private set

    private const val MAX_PACKAGE = 64 * 1024 * 1024
    private const val MAX_SCRIPT = 2 * 1024 * 1024
    private const val MAX_LIBRARY = 2 * 1024 * 1024

    private val supportedGrants = setOf(
        "getvalue", "setvalue", "deletevalue", "listvalues", "addvaluechangelistener", "removevaluechangelistener",
        "xmlhttprequest", "addstyle", "opentab", "setclipboard", "registermenucommand", "unregistermenucommand",
        "getresourcetext", "getresourceurl", "notification", "log", "info",
    )

    fun init(context: Context) {
        appContext = context.applicationContext
        store = ExtensionStore(File(appContext.filesDir, "extensions"))
        reload()
    }

    private fun reload() {
        loaded = store.list()
        cache = null
    }

    fun all(): List<Extension> = loaded
    fun get(id: String): Extension? = loaded.firstOrNull { it.id == id }
    fun store(): ExtensionStore = store

    fun addListener(l: () -> Unit) = listeners.add(l)
    fun removeListener(l: () -> Unit) = listeners.remove(l)

    private val notifyRunnable = Runnable {
        generation++
        listeners.forEach { it() }
    }

    private fun changedNow() {
        cache = null
        main.removeCallbacks(notifyRunnable)
        main.post(notifyRunnable)
    }

    /** A script saved a value: pages loaded from now on should see it, but not on every keystroke. */
    fun valuesChanged() {
        cache = null
        main.removeCallbacks(notifyRunnable)
        main.postDelayed(notifyRunnable, 1500)
    }

    // ------------------------------------------------------------------ installing

    /** Something that has been read and checked, and is waiting for you to say yes. */
    class Prepared internal constructor(
        val ext: Extension,
        internal val source: String?,
        internal val tempDir: File?,
        internal val requires: List<String>,
        internal val resourceUrls: List<String>,
        val updating: Extension?,
    ) {
        val kind get() = ext.kind

        /** What the person is agreeing to, in plain words. */
        fun summary(): List<String> {
            val out = ArrayList<String>()
            out.add("Reads and changes the pages it runs on" + if (ext.runsEverywhere) " — and it runs on EVERY website you visit." else ".")
            if (ext.kind == ExtKind.USERSCRIPT) out.addAll(UserscriptParser.describeGrants(ext.grants, ext.connects))
            if (ext.kind == ExtKind.CHROME && ext.permissions.any { it == "storage" || it == "unlimitedStorage" }) out.add("Save its own settings on this phone")
            if (ext.kind == ExtKind.USERSCRIPT && (requires.isNotEmpty() || resourceUrls.isNotEmpty())) {
                out.add("Download " + (requires.size + resourceUrls.size) + " extra file(s) when you install it")
            }
            return out
        }
    }

    fun prepare(bytes: ByteArray, sourceUrl: String): Prepared {
        if (bytes.isEmpty()) throw ExtensionException("The file is empty.")
        if (bytes.size > MAX_PACKAGE) throw ExtensionException("The file is too large.")
        val isPackage = Archive.isZip(bytes) || Archive.isCrx(bytes)
        if (!isPackage) return prepareUserscript(bytes, sourceUrl)
        val zip = Archive.zipBytes(bytes)
        val prefix = Archive.manifestPrefix(zip) ?: throw ExtensionException("This package has no manifest.json, so it isn't an extension.")
        val temp = File(appContext.cacheDir, "ext-install-" + ExtensionStore.newSecret().take(12))
        try {
            Archive.extract(zip, temp, prefix)
            val manifest = File(temp, "manifest.json").readText()
            val files = object : ChromeManifest.Files {
                override fun exists(path: String) = File(temp, path).canonicalFile.let { it.path.startsWith(temp.canonicalPath + File.separator) && it.isFile }
                override fun readText(path: String) = File(temp, path).takeIf { exists(path) }?.readText()
            }
            val ext = ChromeManifest.parse(manifest, files, sourceUrl)
            return Prepared(ext, null, temp, emptyList(), emptyList(), get(ext.id))
        } catch (e: Exception) {
            temp.deleteRecursively()
            throw e
        }
    }

    private fun prepareUserscript(bytes: ByteArray, sourceUrl: String): Prepared {
        if (bytes.size > MAX_SCRIPT) throw ExtensionException("This script is too large (over 2 MB).")
        val text = bytes.toString(Charsets.UTF_8).removePrefix("\uFEFF")
        val meta = UserscriptParser.parse(text)
            ?: throw ExtensionException("This file isn't a userscript or an extension package. (A userscript starts with a “// ==UserScript==” block.)")
        val id = UserscriptParser.idFor(meta.namespace, meta.name)
        val warnings = ArrayList<String>()
        if (meta.matches.isEmpty() && meta.includes.isEmpty()) warnings.add("It doesn't say which websites to run on, so it won't run anywhere.")
        val unsupported = ArrayList<String>()
        if ("download" in meta.grants) unsupported.add("Saving files straight to the phone (downloads in Multiview go through the encrypted vault)")
        val unknown = meta.grants.filter { it !in supportedGrants && it != "download" }
        if (unknown.isNotEmpty()) unsupported.add("Features Multiview doesn't offer: " + unknown.joinToString(", "))
        if ("xmlhttprequest" in meta.grants && meta.connects.isEmpty()) warnings.add("It makes web requests but lists no @connect sites, so they'll be refused.")
        val requires = meta.requires.map { it.trim() }
        val resourceUrls = meta.resources.map { it.second }
        val ext = Extension(
            id = id, kind = ExtKind.USERSCRIPT, name = meta.name.take(120), version = meta.version.take(40),
            description = meta.description.take(400), author = meta.author.take(120), sourceUrl = sourceUrl,
            grants = meta.grants, connects = meta.connects,
            units = listOf(
                ExtUnit(
                    matches = meta.matches, excludeMatches = meta.excludeMatches, includes = meta.includes, excludes = meta.excludes,
                    runAt = meta.runAt, allFrames = !meta.noFrames,
                    js = requires.indices.map { "require/$it.js" } + "main.user.js",
                )
            ),
            resources = meta.resources.withIndex().associate { (i, r) -> r.first to ExtResource("resource/$i", Mime.forPath(r.second.substringBefore('#').substringBefore('?'))) },
            unsupported = unsupported, warnings = warnings, header = meta.header, namespace = meta.namespace,
        )
        return Prepared(ext, text, null, requires, resourceUrls, get(id))
    }

    fun discard(p: Prepared) {
        p.tempDir?.deleteRecursively()
    }

    /** Writes the extension to disk, downloading a userscript's @require and @resource files first. */
    fun commit(p: Prepared, progress: (String) -> Unit): Extension {
        val old = p.updating
        val id = p.ext.id
        val finalDir = store.dir(id)
        val staging = File(appContext.cacheDir, "ext-stage-" + ExtensionStore.newSecret().take(12))
        try {
            val staged = File(staging, "files").apply { mkdirs() }
            var resources = p.ext.resources
            if (p.kind == ExtKind.USERSCRIPT) {
                File(staged, "main.user.js").writeText(p.source!!)
                var total = 0L
                p.requires.forEachIndexed { i, ref ->
                    progress("Downloading library ${i + 1} of ${p.requires.size}…")
                    val r = fetchForInstall(ref)
                    val text = r.body.toString(Charsets.UTF_8)
                    if (r.body.size > MAX_LIBRARY) throw ExtensionException("A library this script needs is too large.")
                    if (looksLikeWebPage(text)) throw ExtensionException("A library this script needs (${UrlTools.hostOf(ref)}) returned a web page instead of code.")
                    total += r.body.size
                    if (total > 5 * 1024 * 1024) throw ExtensionException("This script's libraries are too large.")
                    File(staged, "require/$i.js").apply { parentFile!!.mkdirs() }.writeBytes(r.body)
                }
                val newRes = LinkedHashMap<String, ExtResource>()
                p.ext.resources.entries.forEachIndexed { i, (name, res) ->
                    progress("Downloading resource ${i + 1} of ${p.resourceUrls.size}…")
                    val r = fetchForInstall(p.resourceUrls[i])
                    if (r.body.size > MAX_LIBRARY) throw ExtensionException("A resource this script needs is too large.")
                    File(staged, res.file).apply { parentFile!!.mkdirs() }.writeBytes(r.body)
                    val mime = r.contentType.substringBefore(';').trim().ifEmpty { res.mime }
                    newRes[name] = ExtResource(res.file, mime)
                }
                resources = newRes
            } else {
                progress("Installing…")
                p.tempDir!!.copyRecursively(staged, overwrite = true)
            }
            // Replace the old files, but keep saved data when updating.
            val values = if (old != null) File(finalDir, "values.json").takeIf { it.isFile }?.readBytes() else null
            finalDir.deleteRecursively()
            finalDir.mkdirs()
            staged.copyRecursively(File(finalDir, "files"), overwrite = true)
            values?.let { File(finalDir, "values.json").writeBytes(it) }
            val ext = p.ext.copy(
                resources = resources, enabled = old?.enabled ?: true, installedAt = System.currentTimeMillis(),
                secret = old?.secret?.takeIf { it.isNotEmpty() } ?: ExtensionStore.newSecret(), lastError = "",
            )
            store.save(ext)
            reload()
            changedNow()
            return ext
        } finally {
            staging.deleteRecursively()
            p.tempDir?.deleteRecursively()
        }
    }

    private fun looksLikeWebPage(t: String): Boolean {
        val head = t.trimStart().take(200).lowercase()
        return head.startsWith("<!doctype") || head.startsWith("<html") || head.startsWith("<head")
    }

    /** Downloads a file a userscript needs, checking a `#sha256=` style fragment if there is one. */
    private fun fetchForInstall(ref: String): ExtNet.Response {
        val base = ref.substringBefore('#')
        val fragment = ref.substringAfter('#', "")
        val url = try {
            URL(base)
        } catch (e: Exception) {
            throw ExtensionException("A file this script needs has a bad address: ${ref.take(80)}")
        }
        val r = try {
            ExtNet.fetch(
                base, "GET", emptyMap(), null, 30_000, MAX_LIBRARY + 1, UrlTools.mobileUserAgent(""),
                policy = { u -> installPolicy(u) }, cancelled = { false },
            )
        } catch (e: ExtNet.Failure) {
            throw ExtensionException("Couldn't download ${url.host}: ${e.message}")
        } catch (e: java.io.IOException) {
            throw ExtensionException("Couldn't download ${url.host}: ${e.message ?: "network error"}")
        }
        if (r.status !in 200..299) throw ExtensionException("${url.host} answered HTTP ${r.status}.")
        verifyHash(fragment, r.body, url.host)
        return r
    }

    private fun verifyHash(fragment: String, body: ByteArray, host: String) {
        for (part in fragment.split(',', ';', '&')) {
            val pieces = part.split('=', limit = 2)
            if (pieces.size != 2) continue
            val algo = pieces[0].lowercase()
            val expected = pieces[1].trim()
            val name = when (algo) {
                "sha256" -> "SHA-256"
                "sha384" -> "SHA-384"
                "sha512" -> "SHA-512"
                else -> continue
            }
            val digest = MessageDigest.getInstance(name).digest(body)
            val hex = digest.joinToString("") { "%02x".format(it) }
            val b64 = Base64.encodeToString(digest, Base64.NO_WRAP)
            val e = expected.removePrefix("sha256-").removePrefix("sha384-").removePrefix("sha512-")
            if (!e.equals(hex, ignoreCase = true) && e != b64) throw ExtensionException("A file from $host doesn't match the checksum the script lists, so it was not installed.")
        }
    }

    private fun installPolicy(u: URL): String? {
        val host = u.host?.lowercase() ?: return "no host"
        if (u.protocol != "https" && !(u.protocol == "http" && !Prefs.httpsOnly)) return "only secure (https) addresses are allowed"
        if (ContentBlocker.isMalicious(host)) return "$host is on the malware list"
        if (HostPolicy.isPrivateLiteral(host)) return "local network addresses are blocked"
        return null
    }

    /** Downloads something to install, from a link. */
    fun download(url: String, progress: (String) -> Unit = {}): ByteArray {
        progress("Downloading…")
        val r = try {
            ExtNet.fetch(
                url, "GET", emptyMap(), null, 60_000, MAX_PACKAGE, UrlTools.mobileUserAgent(""),
                policy = { u -> installPolicy(u) }, cancelled = { false },
            )
        } catch (e: java.io.IOException) {
            throw ExtensionException("Couldn't download it: ${e.message ?: "network error"}")
        }
        if (r.status !in 200..299) throw ExtensionException("The site answered HTTP ${r.status}.")
        return r.body
    }

    // ------------------------------------------------------------------ managing

    fun setEnabled(id: String, enabled: Boolean) {
        val e = get(id) ?: return
        store.save(e.copy(enabled = enabled))
        reload()
        changedNow()
    }

    fun remove(id: String) {
        store.remove(id)
        reload()
        changedNow()
    }

    fun recordError(id: String, message: String) {
        val e = get(id) ?: return
        if (e.lastError == message) return
        store.save(e.copy(lastError = message))
        reload()
    }

    fun clearData(id: String) {
        store.clearValues(id)
        changedNow()
    }

    // ------------------------------------------------------------------ for pages

    private fun template(): String =
        template ?: appContext.assets.open("js/ext-unit.js").use { it.readBytes().toString(Charsets.UTF_8) }.also { template = it }

    /** One document-start script per unit of every enabled extension. */
    fun scripts(): List<String> {
        if (!Prefs.extensionsEnabled) return emptyList()
        cache?.let { return it }
        val r = ScriptAssembler.assemble(template(), loaded, store, Prefs.extBridgeName) { Base64.encodeToString(it, Base64.NO_WRAP) }
        r.errors.forEach { (id, message) -> recordError(id, message) }
        cache = r.scripts
        return r.scripts
    }

    /** A file a page may load from an extension (by address), or null. */
    fun resource(id: String, path: String): Pair<String, ByteArray>? {
        if (!Prefs.extensionsEnabled) return null
        val e = get(id) ?: return null
        if (!e.enabled || e.kind != ExtKind.CHROME) return null
        val clean = Archive.safeName(path.removePrefix("/")) ?: return null
        if (e.webAccessible.none { globMatches(it, clean) }) return null
        val f = store.file(id, clean) ?: return null
        if (f.length() > 8 * 1024 * 1024) return null
        return Mime.forPath(clean) to f.readBytes()
    }
}
