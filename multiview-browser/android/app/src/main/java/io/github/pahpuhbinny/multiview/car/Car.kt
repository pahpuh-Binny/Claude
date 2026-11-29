package io.github.pahpuhbinny.multiview.car

import android.content.Context
import android.webkit.CookieManager
import io.github.pahpuhbinny.multiview.Prefs
import io.github.pahpuhbinny.multiview.download.MediaCandidate
import io.github.pahpuhbinny.multiview.ext.HostPolicy
import io.github.pahpuhbinny.multiview.security.ContentBlocker
import io.github.pahpuhbinny.multiview.vault.Vault
import java.net.InetAddress
import java.net.URL
import java.security.SecureRandom

/** The phone's one car-sharing session, and the ways videos get onto its playlist. */
object Car {
    val share = CarShare()

    /** The port the server is listening on while sharing, else 0. */
    @Volatile var port = 0

    private val random = SecureRandom()
    private val webUrls = HashMap<String, String>() // address -> item id

    /** Which addresses the phone may fetch on the car's behalf: public, secure, and not on a blocklist. */
    fun webPolicy(u: URL): String? {
        val host = u.host?.lowercase() ?: return "No host in the address"
        if (u.protocol != "https" && !(u.protocol == "http" && !Prefs.httpsOnly)) return "Only secure (https) addresses can be sent"
        if (ContentBlocker.isMalicious(host)) return "$host is on the malware list"
        if (HostPolicy.isPrivateLiteral(host)) return "Addresses on your own network can't be sent"
        val addresses = try {
            InetAddress.getAllByName(host)
        } catch (e: Exception) {
            return "Can't find $host"
        }
        if (addresses.any { HostPolicy.isPrivateAddress(it.address) }) return "$host points at your own network, which can't be sent"
        return null
    }

    fun cookies(url: String): String? = try {
        CookieManager.getInstance().getCookie(url)
    } catch (e: Exception) {
        null
    }

    /** Adds saved videos (the vault must be open). Returns how many were added. */
    fun addVault(context: Context, items: List<Vault.Item>): Int {
        var n = 0
        for (v in items) if (share.item(v.id) == null && share.add(VaultCarItem(context.applicationContext, v))) n++
        return n
    }

    /** Makes the saved videos on the playlist exactly [ids]; videos from websites are left alone. */
    fun syncVault(context: Context, ids: List<String>) {
        for (item in share.items()) if (item is VaultCarItem && item.id !in ids) share.remove(item.id)
        addVault(context, ids.mapNotNull { Vault.item(it) })
    }

    /** Adds a video file from a website. Returns false for streams and when the playlist is full. */
    fun addWeb(c: MediaCandidate, userAgent: String, referer: String): Boolean {
        if (c.kind != MediaCandidate.Kind.FILE) return false
        synchronized(webUrls) {
            if (webUrls[c.url]?.let { share.item(it) } != null) return true
            val id = "w" + ByteArray(6).also { random.nextBytes(it) }.joinToString("") { "%02x".format(it) }
            val title = c.title.ifBlank { android.net.Uri.parse(c.url).host ?: "Video" }
            val item = WebCarItem(
                id, title.take(120), c.mimeType, (c.duration * 1000).toLong(), c.width, c.height,
                c.url, userAgent, referer, cookies = ::cookies, policy = ::webPolicy,
            )
            if (!share.add(item)) return false
            webUrls[c.url] = id
            return true
        }
    }
}
