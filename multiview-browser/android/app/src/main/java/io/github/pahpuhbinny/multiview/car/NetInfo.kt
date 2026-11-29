package io.github.pahpuhbinny.multiview.car

import java.net.Inet4Address
import java.net.NetworkInterface

/** The addresses the car can use to reach this phone. */
object NetInfo {

    data class Addr(val label: String, val ip: String)

    /** A friendly name for a network, guessed from the interface name and address. */
    fun label(interfaceName: String, ip: String): String {
        val n = interfaceName.lowercase()
        return when {
            n.startsWith("ap") || n.startsWith("swlan") || ip.startsWith("192.168.43.") || ip.startsWith("192.168.49.") -> "Hotspot"
            n.startsWith("wlan") || n.startsWith("wifi") -> "Wi-Fi"
            n.startsWith("rndis") || n.startsWith("usb") || n.startsWith("ncm") -> "USB tethering"
            n.startsWith("bt") || n.startsWith("bnep") -> "Bluetooth"
            n.startsWith("eth") -> "Ethernet"
            else -> interfaceName
        }
    }

    /** True for addresses on a local network (including the carrier-grade range some hotspots use). */
    fun isLocalIpv4(ip: String): Boolean {
        val p = ip.split('.').mapNotNull { it.toIntOrNull() }
        if (p.size != 4) return false
        return p[0] == 10 || (p[0] == 172 && p[1] in 16..31) || (p[0] == 192 && p[1] == 168) || (p[0] == 100 && p[1] in 64..127)
    }

    fun addresses(): List<Addr> {
        val out = ArrayList<Addr>()
        try {
            for (ni in NetworkInterface.getNetworkInterfaces() ?: return out) {
                if (!ni.isUp || ni.isLoopback) continue
                for (a in ni.inetAddresses) {
                    val ip = (a as? Inet4Address)?.hostAddress ?: continue
                    if (isLocalIpv4(ip)) out.add(Addr(label(ni.name, ip), ip))
                }
            }
        } catch (e: Exception) {
        }
        return out
    }
}
