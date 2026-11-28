package io.github.pahpuhbinny.multiview.ext

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostPolicyTest {

    @Test
    fun connectListMatchesHostsAndSubdomains() {
        val c = listOf("api.example.com", "cdn.test")
        assertTrue(HostPolicy.listed(c, "api.example.com", null))
        assertTrue(HostPolicy.listed(c, "v2.api.example.com", null))
        assertTrue(HostPolicy.listed(c, "CDN.TEST", null))
        assertFalse(HostPolicy.listed(c, "example.com", null))
        assertFalse(HostPolicy.listed(c, "evilapi.example.com", null))
        assertFalse(HostPolicy.listed(c, "api.example.com.evil.test", null))
        assertFalse(HostPolicy.listed(emptyList(), "api.example.com", null))
        assertTrue(HostPolicy.listed(listOf("*.example.com"), "a.example.com", null))
    }

    @Test
    fun selfAndStar() {
        assertTrue(HostPolicy.listed(listOf("self"), "www.page.test", "page.test"))
        assertTrue(HostPolicy.listed(listOf("self"), "page.test", "page.test"))
        assertFalse(HostPolicy.listed(listOf("self"), "other.test", "page.test"))
        assertFalse(HostPolicy.listed(listOf("self"), "page.test", null))
        assertTrue(HostPolicy.listed(listOf("*"), "anything.test", null))
    }

    @Test
    fun explicitListingNeedsTheExactName() {
        assertTrue(HostPolicy.explicitlyListed(listOf("localhost"), "localhost"))
        assertTrue(HostPolicy.explicitlyListed(listOf("192.168.1.5"), "192.168.1.5"))
        assertFalse(HostPolicy.explicitlyListed(listOf("*"), "192.168.1.5"))
        assertFalse(HostPolicy.explicitlyListed(listOf("self"), "self"))
        assertFalse(HostPolicy.explicitlyListed(listOf("example.com"), "api.example.com"))
    }

    @Test
    fun spotsLocalAddresses() {
        for (h in listOf(
            "localhost", "foo.localhost", "printer.local", "nas.lan", "router.home.arpa", "127.0.0.1", "127.9.9.9", "10.0.0.1", "10.255.255.255",
            "192.168.1.1", "172.16.0.1", "172.31.255.255", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
            "::1", "[::1]", "fe80::1", "fc00::1", "fd12:3456::1", "::", "::ffff:10.0.0.1", "ff02::1", "999.1.1.1"
        )) assertTrue("$h should be private", HostPolicy.isPrivateLiteral(h))
        for (h in listOf("example.com", "8.8.8.8", "1.1.1.1", "172.32.0.1", "172.15.0.1", "100.128.0.1", "2001:4860:4860::8888", "api.example.com", "93.184.216.34")) {
            assertFalse("$h should be public", HostPolicy.isPrivateLiteral(h))
        }
    }

    @Test
    fun checksResolvedAddressBytes() {
        assertTrue(HostPolicy.isPrivateAddress(byteArrayOf(10, 1, 2, 3)))
        assertFalse(HostPolicy.isPrivateAddress(byteArrayOf(8, 8, 8, 8)))
        assertEquals(true, HostPolicy.isPrivateAddress(ByteArray(3)))
    }
}
