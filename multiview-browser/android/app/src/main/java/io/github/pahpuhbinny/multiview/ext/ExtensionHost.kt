package io.github.pahpuhbinny.multiview.ext

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.WebSettings
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewFeature
import io.github.pahpuhbinny.multiview.Prefs
import io.github.pahpuhbinny.multiview.browser.ExtCommand
import io.github.pahpuhbinny.multiview.browser.Tab
import io.github.pahpuhbinny.multiview.browser.TabManager
import io.github.pahpuhbinny.multiview.browser.UrlTools
import io.github.pahpuhbinny.multiview.security.ContentBlocker
import org.json.JSONObject
import java.net.InetAddress
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Answers the messages scripts send from web pages. Every message must carry the secret of the
 * extension it claims to be from, and each action is checked against what that extension was
 * granted when it was installed, whatever the page-side code says.
 */
class ExtensionHost(private val context: Context, private val tabs: TabManager) {

    private val main = Handler(Looper.getMainLooper())
    private val pool = Executors.newFixedThreadPool(3)
    private val cancels = ConcurrentHashMap<String, AtomicBoolean>()
    private val running = ConcurrentHashMap<String, AtomicInteger>()
    private val userAgent by lazy { UrlTools.mobileUserAgent(WebSettings.getDefaultUserAgent(context)) }

    // Called on the main thread by the browser for each message from a page.
    fun onMessage(tab: Tab, raw: String, proxy: JavaScriptReplyProxy) {
        if (raw.length > 2_000_000 || !Prefs.extensionsEnabled) return
        val o = try {
            JSONObject(raw)
        } catch (e: Exception) {
            return
        }
        val ext = ExtensionManager.get(o.optString("e")) ?: return
        if (!ext.enabled || ext.secret.isEmpty()) return
        if (!MessageDigest.isEqual(o.optString("s").toByteArray(), ext.secret.toByteArray())) return
        val op = o.optString("op")
        val id = o.optString("id")
        val data = o.optJSONObject("data") ?: JSONObject()
        val grants = ext.grants
        val isScript = ext.kind == ExtKind.USERSCRIPT
        when (op) {
            "ran" -> {
                if (tab.extRan.add(ext.name)) tabs.listener.onTabUpdated(tab)
            }
            "error" -> ExtensionManager.recordError(ext.id, data.optString("message").take(300))
            "set" -> {
                val allowed = !isScript || "setvalue" in grants || "deletevalue" in grants
                if (!allowed) return
                val key = data.optString("k")
                val value = if (data.isNull("v")) null else data.optString("v")
                if (ExtensionManager.store().setValue(ext.id, key, value)) {
                    ExtensionManager.valuesChanged()
                } else {
                    ExtensionManager.recordError(ext.id, "Couldn't save “${key.take(40)}”: it's too large or the script's storage is full.")
                }
            }
            "openTab" -> {
                if (!isScript || "opentab" !in grants || tab.extTabsOpened >= MAX_TABS_PER_PAGE) return
                val url = data.optString("url")
                val host = UrlTools.hostOf(url)
                if (!UrlTools.isWeb(url) || host.isEmpty() || ContentBlocker.isMalicious(host)) return
                tab.extTabsOpened++
                val background = !data.optBoolean("active")
                tabs.openLink(tab, url, background)
            }
            "clip" -> {
                if (!isScript || "setclipboard" !in grants || tab.extClips >= MAX_CLIPS_PER_PAGE) return
                tab.extClips++
                context.getSystemService(ClipboardManager::class.java)
                    ?.setPrimaryClip(ClipData.newPlainText(ext.name, data.optString("text").take(100_000)))
            }
            "notify" -> {
                if (!isScript || "notification" !in grants || tab.extNotes >= MAX_NOTES_PER_PAGE) return
                tab.extNotes++
                tabs.listener.onExtNotification(tab, ext.name, data.optString("title"), data.optString("text"))
            }
            "menu" -> {
                if (!isScript || "registermenucommand" !in grants || tab.extCommands.size >= MAX_COMMANDS_PER_PAGE) return
                val cmdId = data.optString("id")
                tab.extCommands.removeAll { it.extId == ext.id && it.id == cmdId && it.proxy === proxy }
                tab.extCommands.add(ExtCommand(ext.id, ext.name, cmdId, data.optString("label").take(80), proxy))
                tabs.listener.onExtCommandsChanged(tab)
            }
            "menuRemove" -> {
                val cmdId = data.optString("id")
                tab.extCommands.removeAll { it.extId == ext.id && it.id == cmdId && it.proxy === proxy }
                tabs.listener.onExtCommandsChanged(tab)
            }
            "xhr" -> {
                if (!isScript || "xmlhttprequest" !in grants) return reply(proxy, id, "ev" to "error", "error" to "Not allowed: the script didn't ask for GM_xmlhttpRequest.")
                startRequest(ext, tab, id, data, proxy)
            }
            "xhrAbort" -> cancels[ext.id + ":" + id]?.set(true)
        }
    }

    /** Runs a menu command the person picked. */
    fun runCommand(cmd: ExtCommand) {
        reply(cmd.proxy, "", "cmd" to "extCmd", "e" to cmd.extId, "id" to cmd.id)
    }

    private fun reply(proxy: JavaScriptReplyProxy, id: String, vararg fields: Pair<String, Any?>) {
        val o = JSONObject().put("id", id)
        for ((k, v) in fields) o.put(k, v)
        main.post {
            try {
                if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) proxy.postMessage(o.toString())
            } catch (e: Exception) {
                // The page is gone.
            }
        }
    }

    // ------------------------------------------------------------------ network requests

    private fun startRequest(ext: Extension, tab: Tab, id: String, data: JSONObject, proxy: JavaScriptReplyProxy) {
        val counter = running.getOrPut(ext.id) { AtomicInteger() }
        if (counter.get() >= MAX_PARALLEL_REQUESTS) return reply(proxy, id, "ev" to "error", "error" to "Too many requests at once")
        val method = data.optString("method", "GET").uppercase(Locale.ROOT)
        if (method !in ExtNet.allowedMethods) return reply(proxy, id, "ev" to "error", "error" to "The $method method isn't supported")
        val headers = LinkedHashMap<String, String>()
        data.optJSONObject("headers")?.let { h -> h.keys().forEach { k -> headers[k] = h.optString(k) } }
        val body = if (data.isNull("body")) null else data.optString("body")
        val asBase64 = data.optString("rt") == "b64"
        val timeout = data.optInt("timeout", 0).coerceIn(0, 120_000)
        val url = data.optString("url")
        val pageHost = tab.pageHost
        val cancel = AtomicBoolean(false)
        val key = ext.id + ":" + id
        cancels[key] = cancel
        counter.incrementAndGet()
        pool.execute {
            try {
                val maxBytes = if (asBase64) 8 * 1024 * 1024 else 16 * 1024 * 1024
                val r = ExtNet.fetch(
                    url, method, headers, body, timeout, maxBytes, userAgent,
                    policy = { u -> policy(ext, pageHost, u) }, cancelled = { cancel.get() },
                )
                val resp = JSONObject()
                    .put("status", r.status).put("statusText", r.statusText).put("url", r.finalUrl).put("headers", r.headers)
                if (asBase64) resp.put("b64", Base64.encodeToString(r.body, Base64.NO_WRAP)) else resp.put("text", r.body.toString(Charsets.UTF_8))
                reply(proxy, id, "ev" to "load", "resp" to resp)
            } catch (e: ExtNet.Cancelled) {
                reply(proxy, id, "ev" to "abort")
            } catch (e: ExtNet.TimedOut) {
                reply(proxy, id, "ev" to "timeout")
            } catch (e: ExtNet.Failure) {
                reply(proxy, id, "ev" to "error", "error" to (e.message ?: "Request refused"))
            } catch (e: Exception) {
                reply(proxy, id, "ev" to "error", "error" to (e.message ?: "Network error"))
            } finally {
                cancels.remove(key)
                counter.decrementAndGet()
            }
        }
    }

    /** Whether a script on [pageHost] may contact [u]; null if yes, otherwise the reason. */
    private fun policy(ext: Extension, pageHost: String, u: URL): String? {
        val host = u.host?.lowercase(Locale.ROOT) ?: return "No host in the address"
        if (u.protocol != "https" && !(u.protocol == "http" && !Prefs.httpsOnly)) return "Only secure (https) connections are allowed"
        if (!HostPolicy.listed(ext.connects, host, pageHost)) return "“$host” isn't in the script's @connect list"
        if (ContentBlocker.check(host, null, false) != null) return "“$host” is blocked as an ad, tracker or dangerous site"
        if (!HostPolicy.explicitlyListed(ext.connects, host)) {
            if (HostPolicy.isPrivateLiteral(host)) return "Addresses on your own network are blocked"
            val addresses = try {
                InetAddress.getAllByName(host)
            } catch (e: Exception) {
                return "Can't find “$host”"
            }
            if (addresses.any { HostPolicy.isPrivateAddress(it.address) }) return "“$host” points at your own network, which is blocked"
        }
        return null
    }

    companion object {
        private const val MAX_TABS_PER_PAGE = 5
        private const val MAX_CLIPS_PER_PAGE = 20
        private const val MAX_NOTES_PER_PAGE = 5
        private const val MAX_COMMANDS_PER_PAGE = 30
        private const val MAX_PARALLEL_REQUESTS = 6
    }
}
