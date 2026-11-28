package io.github.pahpuhbinny.multiview.ext

import java.net.InetAddress
import java.util.Locale

/** Which sites a script's network requests may reach. */
object HostPolicy {

    /** True if [host] is allowed by the script's @connect list ([pageHost] is what `self` means). */
    fun listed(connects: List<String>, host: String, pageHost: String?): Boolean {
        val h = host.lowercase(Locale.ROOT)
        for (raw in connects) {
            val c = raw.trim().lowercase(Locale.ROOT)
            when {
                c == "*" -> return true
                c == "self" -> if (pageHost != null && sameOrSub(h, pageHost.lowercase(Locale.ROOT))) return true
                else -> if (sameOrSub(h, c.removePrefix("*."))) return true
            }
        }
        return false
    }

    /** True if the list names this exact machine (so a script may be allowed to reach it even on the local network). */
    fun explicitlyListed(connects: List<String>, host: String): Boolean {
        val h = host.lowercase(Locale.ROOT)
        return connects.any { it.trim().lowercase(Locale.ROOT).let { c -> c != "*" && c != "self" && c == h } }
    }

    private fun sameOrSub(host: String, base: String) = host == base || host.endsWith(".$base")

    private val v4 = Regex("""^\d{1,3}(\.\d{1,3}){3}$""")

    /** Names and address literals that obviously point at this phone or the local network. */
    fun isPrivateLiteral(host: String): Boolean {
        val h = host.lowercase(Locale.ROOT).trim('[', ']')
        if (h == "localhost" || h == "ip6-localhost" || h.endsWith(".localhost") || h.endsWith(".local") ||
            h.endsWith(".internal") || h.endsWith(".lan") || h.endsWith(".home.arpa") || h.endsWith(".intranet")
        ) return true
        if (v4.matches(h)) {
            val bytes = h.split('.').map { it.toIntOrNull() ?: return true }
            if (bytes.any { it > 255 }) return true
            return isPrivateAddress(ByteArray(4) { bytes[it].toByte() })
        }
        if (h.contains(':')) {
            return try {
                isPrivateAddress(InetAddress.getByName(h).address)
            } catch (e: Exception) {
                true
            }
        }
        return false
    }

    /** Loopback, local network, link-local, carrier-grade NAT, multicast and unspecified addresses. */
    fun isPrivateAddress(a: ByteArray): Boolean {
        fun u(i: Int) = a[i].toInt() and 0xff
        if (a.size == 4) {
            val x = u(0)
            val y = u(1)
            return x == 0 || x == 10 || x == 127 || x >= 224 ||
                (x == 100 && y in 64..127) || (x == 169 && y == 254) ||
                (x == 172 && y in 16..31) || (x == 192 && y == 168) || (x == 192 && y == 0 && u(2) == 0)
        }
        if (a.size == 16) {
            // IPv4 inside IPv6 (::ffff:a.b.c.d)
            if ((0 until 10).all { a[it].toInt() == 0 } && u(10) == 0xff && u(11) == 0xff) return isPrivateAddress(a.copyOfRange(12, 16))
            if ((0 until 15).all { a[it].toInt() == 0 }) return true // :: and ::1
            val first = u(0)
            return first == 0xff || (first and 0xfe) == 0xfc || (first == 0xfe && (u(1) and 0xc0) == 0x80)
        }
        return true
    }
}
