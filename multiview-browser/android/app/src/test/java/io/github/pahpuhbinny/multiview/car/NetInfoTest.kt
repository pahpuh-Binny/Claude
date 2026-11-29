package io.github.pahpuhbinny.multiview.car

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetInfoTest {
    @Test
    fun namesTheNetworkTheCarWouldUse() {
        assertEquals("Hotspot", NetInfo.label("wlan0", "192.168.43.1"))
        assertEquals("Hotspot", NetInfo.label("ap0", "10.1.2.3"))
        assertEquals("Hotspot", NetInfo.label("swlan0", "192.168.1.1"))
        assertEquals("Wi-Fi", NetInfo.label("wlan0", "192.168.1.23"))
        assertEquals("USB tethering", NetInfo.label("rndis0", "192.168.42.129"))
        assertEquals("Bluetooth", NetInfo.label("bt-pan", "192.168.44.1"))
        assertEquals("Bluetooth", NetInfo.label("bnep0", "192.168.44.1"))
        assertEquals("Ethernet", NetInfo.label("eth0", "10.0.0.5"))
        assertEquals("weird0", NetInfo.label("weird0", "10.0.0.5"))
    }

    @Test
    fun onlyLocalAddressesAreListed() {
        for (ip in listOf("192.168.43.1", "10.0.0.2", "172.16.5.5", "172.31.255.1", "100.64.0.9", "100.127.1.1")) assertTrue(ip, NetInfo.isLocalIpv4(ip))
        for (ip in listOf("8.8.8.8", "172.32.0.1", "100.128.0.1", "169.254.1.1", "127.0.0.1", "not an ip", "1.2.3", "")) assertFalse(ip, NetInfo.isLocalIpv4(ip))
    }
}
