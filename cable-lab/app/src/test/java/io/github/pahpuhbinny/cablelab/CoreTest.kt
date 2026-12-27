package io.github.pahpuhbinny.cablelab

import io.github.pahpuhbinny.cablelab.core.*
import org.junit.Assert.*
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

private fun bytes(hex: String) = hex.filter { it.isLetterOrDigit() }.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

class CoreTest {
    private fun s(t: Long = 0, plug: Plug = Plug.AC, ma: Int? = 2000, mv: Int = 4000, temp: Float = 30f, level: Int = 40, thermal: Int = 0) =
        Sample(timeMs = t, plug = plug, charging = plug != Plug.NONE, level = level, millivolts = mv, milliamps = ma, tempC = temp, health = Health.GOOD, thermal = thermal)

    // Current

    @Test fun `microamps and milliamps are told apart`() {
        assertEquals(350, CurrentNormalizer().toMilliamps(350, true, true))
        val n = CurrentNormalizer()
        assertEquals(350, n.toMilliamps(350_000, true, true))
        assertEquals("unit is remembered", 5, n.toMilliamps(5_000, true, true))
    }

    @Test fun `sign is learned while unplugged`() {
        val n = CurrentNormalizer()
        assertEquals(-400, n.toMilliamps(400, false, false)) // this phone reports discharge as positive
        assertEquals(900, n.toMilliamps(-900, true, true))
        assertEquals("draining while plugged in", -300, n.toMilliamps(300, true, true))
    }

    @Test fun `missing current is null`() = assertNull(CurrentNormalizer().toMilliamps(Int.MIN_VALUE, true, true))

    @Test fun `matches the reading in the reference app`() {
        val x = s(plug = Plug.USB, ma = 350, mv = 3860)
        assertEquals(1.35f, x.watts!!, 0.01f)
        assertEquals(ChargeRate.TRICKLE, ChargeRate.of(x.watts!!))
        assertTrue(lowPowerReasons(x).single().contains("computer"))
    }

    // Charge test

    @Test fun `ramp up is ignored`() {
        val samples = (0 until 30).map { s(t = it * 1000L, ma = if (it < 5) 100 else 5000) }
        val r = summarise(samples, 0)!!
        assertEquals(20f, r.avgWatts, 0.01f); assertTrue(r.steady); assertEquals(29, r.seconds)
    }

    @Test fun `too few readings give no result`() = assertNull(summarise(listOf(s(), s()), 0))

    @Test fun `capacity estimate`() {
        assertEquals(5000, estimatedCapacityMah(s(level = 50).copy(chargeCounterUah = 2_500_000)))
        assertNull(estimatedCapacityMah(s(level = 5).copy(chargeCounterUah = 250_000)))
    }

    // Descriptors

    private val device2 = "12 01 00 02 00 00 00 40 81 07 81 55 00 01 01 02 03 01"
    private val stickHs = bytes(device2 + "09 02 20 00 01 01 00 80 64  09 04 00 00 02 08 06 50 00  07 05 81 02 00 02 00  07 05 02 02 00 02 00")
    private val stickSs = bytes("12 01 20 03 00 00 00 09 81 07 81 55 00 01 01 02 03 01" +
        "09 02 2c 00 01 01 00 80 70  09 04 00 00 02 08 06 50 00  07 05 81 02 00 04 00  06 30 0f 00 00 00  07 05 02 02 00 04 00  06 30 0f 00 00 00")

    @Test fun `high speed stick`() {
        val d = parseDescriptors(stickHs)!!
        assertEquals(0x0781, d.vendor); assertEquals(0x5581, d.product)
        assertEquals(LinkSpeed.HIGH, d.inferredSpeed); assertEquals(200, d.maxPowerMa); assertEquals("2.0", d.usbVersionText)
        assertEquals(2, d.interfaces.single().endpoints.size); assertTrue(d.interfaces.single().isStorage)
    }

    @Test fun `super speed stick uses 8 mA units`() {
        val d = parseDescriptors(stickSs)!!
        assertEquals(LinkSpeed.SUPER, d.inferredSpeed); assertEquals(896, d.maxPowerMa); assertEquals("3.2", d.usbVersionText)
    }

    @Test fun `malformed descriptors never crash`() {
        assertNull(parseDescriptors(ByteArray(0)))
        for (n in 0..stickSs.size) parseDescriptors(stickSs.copyOf(n))
        val r = java.util.Random(1)
        repeat(2000) { val b = stickSs.clone(); repeat(4) { b[r.nextInt(b.size)] = r.nextInt().toByte() }; parseDescriptors(b); parseBos(b) }
    }

    private val usb2ext = "07 10 02 06 00 00 00"
    private val ss = "0a 10 03 00 0e 00 01 0a ff 07"
    // One 10 Gbps lane: SSID 1, unit Gb/s, mantissa 10
    private val ssp = "14 10 0a 00 01 00 00 00 00 11 00 00 31 40 0a 00 b1 40 0a 00"

    @Test fun `device object store`() {
        assertEquals(LinkSpeed.HIGH, parseBos(bytes("05 0f 0c 00 01 $usb2ext"))!!.best)
        assertEquals(LinkSpeed.SUPER, parseBos(bytes("05 0f 16 00 02 $usb2ext $ss"))!!.best)
        assertEquals(LinkSpeed.SUPER_PLUS, parseBos(bytes("05 0f 2a 00 03 $usb2ext $ss $ssp"))!!.best)
        assertEquals(LinkSpeed.SUPER_20, parseBos(bytes("05 0f 2a 00 03 $usb2ext $ss" + ssp.replace("00 11 00 00", "00 22 00 00")))!!.best)
        assertNull(parseBos(ByteArray(3)))
    }

    // System port dump, in the layout DualDumpOutputStream prints

    private fun dump(warnings: String = "[]", moisture: String = "not detected", dp: String = "") = """
        USB MANAGER STATE (dumpsys usb):
        {
          device_manager={
            handler={
              current_functions=mtp
              connected=false
            }
          }
          port_manager={
            is_simulation_active=false
            usb_ports=[
              {
                port={
                  id=port0
                  supported_modes=dual
                  supports_compliance_warnings=true
                }
                status={
                  connected=false
                  current_mode=none
                  power_role=no-power
                  data_role=no-data
                }
              }
              {
                port={
                  id=port1
                  supported_modes=dual
                  supports_compliance_warnings=true
                }
                status={
                  connected=true
                  current_mode=ufp
                  power_role=sink
                  data_role=device
                  role_combinations={
                    power_role=source
                    data_role=host
                  }
                  contaminant_presence_status=$moisture
                  usb_data_status=enabled
                  is_power_transfer_limited=false
                  usb_power_brick_status=connected
                  compliance_warning_status=$warnings
                  $dp
                }
              }
            ]
          }
        }
    """.trimIndent()

    @Test fun `picks the connected port`() {
        val p = parsePortDump(dump())!!
        assertEquals("port1", p.id); assertTrue(p.connected); assertEquals("sink", p.powerRole); assertEquals("device", p.dataRole)
        assertTrue(p.warnings.isEmpty()); assertTrue(p.supportsWarnings); assertFalse(p.wet)
    }

    @Test fun `warnings, moisture and display`() {
        val p = parsePortDump(dump("[missing data lines, flaky connection, Unknown(42)]", "detected",
            "displayport_alt_mode_status=DisplayPortAltModeInfo{partnerSink=enabled, cable=capable disabled, numLanes=2, hotPlugDetect=true, linkTrainingStatus=success}"))!!
        assertEquals(listOf("No data wires", "Flaky connection", "Unknown(42)"), p.warnings.map { it.title })
        assertTrue(p.wet); assertEquals(2, p.dpLanes); assertEquals("capable disabled", p.dpCable); assertEquals("success", p.dpTraining)
    }

    @Test fun `denied dump gives nothing`() {
        assertNull(parsePortDump("Permission Denial: can't dump UsbManager")); assertNull(parsePortDump(""))
    }

    @Test fun `cable chip and charger offers`() {
        // 5 A, 50 V, EPR, USB4 40 Gbps
        val m = decodeCableVdo((1L shl 17) or (3L shl 9) or (2L shl 5) or 3)!!
        assertEquals(240, m.watts); assertEquals("USB4, 40 Gbps", m.speed); assertEquals(50, m.maxVolts)
        assertEquals(60, decodeCableVdo(1L shl 5)!!.watts); assertNull(decodeCableVdo(0))
        val t = parseTypeC("""
            /sys/class/typec/port0-cable/type=passive
            /sys/class/typec/port0-cable/identity/product_type_vdo1=0x00000040
            /sys/class/typec/port0-partner/usb_power_delivery/source-capabilities/1:fixed_supply/voltage=5000mV
            /sys/class/typec/port0-partner/usb_power_delivery/source-capabilities/1:fixed_supply/maximum_current=3000mA
            /sys/class/typec/port0-partner/usb_power_delivery/source-capabilities/4:programmable_supply/maximum_voltage=11000mV
            /sys/class/typec/port0-partner/usb_power_delivery/source-capabilities/4:programmable_supply/maximum_current=5000mA
        """.trimIndent())!!
        assertEquals(100, t.emarker!!.watts); assertEquals(listOf(15f, 55f), t.offers.map { it.watts })
        assertNull(parseTypeC("")); assertNull(parseTypeC("sh: permission denied"))
    }

    // Guardian

    @Test fun `each alert fires once until it clears`() {
        val g = Guard(); val c = GuardConfig()
        assertTrue(g.check(s(0), c).isEmpty())
        assertEquals(listOf(AlertKind.HOT), g.check(s(600_000, temp = 41f), c).map { it.kind })
        assertTrue(g.check(s(601_000, temp = 41.5f), c).isEmpty())
        assertTrue(g.check(s(602_000, temp = 39f), c).isEmpty())
        assertTrue("no re-fire inside the 2 degree band", g.check(s(603_000, temp = 40f), c).isEmpty())
        g.check(s(604_000, temp = 37f), c)
        assertEquals(listOf(AlertKind.HOT), g.check(s(900_000, temp = 40f), c).map { it.kind })
    }

    @Test fun `danger, fast rise and weak charger`() {
        val g = Guard(); val c = GuardConfig()
        g.check(s(0, temp = 30f), c)
        assertEquals(setOf(AlertKind.DANGER_HOT, AlertKind.RISING), g.check(s(60_000, temp = 46f), c).map { it.kind }.toSet())
        val h = Guard()
        assertTrue(h.check(s(1, ma = -300), c).isEmpty())
        assertEquals(AlertKind.WEAK, h.check(s(130_000, ma = -300), c).single().kind)
    }

    @Test fun `flapping connection and charge limit`() {
        val g = Guard(); val c = GuardConfig(chargeLimit = 80)
        val seen = (0 until 6).flatMap { g.check(s(it * 1000L, plug = if (it % 2 == 0) Plug.AC else Plug.NONE), c) }
        assertEquals(listOf(AlertKind.FLAKY), seen.map { it.kind })
        assertEquals(AlertKind.LIMIT, Guard().check(s(level = 80), c).single().kind)
        assertEquals(AlertKind.WET, Guard().check(s(), c, PortStatus(moisture = "detected")).single().kind)
    }

    // Raw drive reads

    @Test fun `only read commands, correctly framed`() {
        val cbw = ByteBuffer.wrap(Bot.command(7, 1 shl 20, 0, Bot.read10(0x01020304, 2048))).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals(31, cbw.capacity()); assertEquals(0x43425355, cbw.int); assertEquals(7, cbw.int); assertEquals(1 shl 20, cbw.int)
        val rest = ByteArray(13).also { cbw.get(it) }
        assertArrayEquals(bytes("80 00 0a 28 00 01 02 03 04 00 08 00 00"), rest)
        assertEquals(0, Bot.status(bytes("55 53 42 53 07 00 00 00 00 00 00 00 00"), 7))
        assertNull("wrong tag", Bot.status(bytes("55 53 42 53 08 00 00 00 00 00 00 00 00"), 7))
        assertEquals(0x1_0000_0000L to 512, Bot.parseCapacity(bytes("ff ff ff ff 00 00 02 00")))
        assertEquals(setOf(0x00, 0x03, 0x12, 0x25, 0x28), listOf(Bot.testUnitReady(), Bot.requestSense(), Bot.inquiry(), Bot.readCapacity(), Bot.read10(0, 1)).map { it[0].toInt() }.toSet())
    }

    // Verdicts

    private val blank = Cable("1", "Test")
    private val good = summarise((0 until 10).map { s(it * 1000L, ma = 5000) }, 0)

    @Test fun `verdicts follow the evidence`() {
        assertEquals("Not tested yet", headline(blank))
        assertTrue(findings(blank).all { it.grade == Grade.UNKNOWN })
        assertEquals("Charges. Data not tested yet", headline(blank.copy(charge = good)))
        assertEquals("Charge-only cable", headline(blank.copy(charge = good, dataWires = false)))
        assertEquals("Everyday cable: USB 2 data only", headline(blank.copy(dataWires = true, bestLinkMbps = 480, fellBackToUsb2 = true)))
        assertEquals("Fast data cable (USB 3)", headline(blank.copy(dataWires = true, bestLinkMbps = 10_000)))
        assertEquals("Unreliable: it loses contact", headline(blank.copy(bestLinkMbps = 10_000, wiggleDrops = 2, wiggleSeconds = 20)))
    }

    @Test fun `a USB 2 device does not condemn a cable`() {
        val c = blank.copy(dataWires = true, bestLinkMbps = 480)
        assertEquals(LaneState.UNTESTED, lanes(c).usb3)
        assertEquals(Grade.UNKNOWN, findings(c).first { it.title == "Speed" }.grade)
    }

    @Test fun `drivers and device spoofing`() {
        assertEquals("FTDI USB-to-serial", driversFor(0x0403, 0x6001, emptyList()).single().role)
        val stick = UsbInterfaceInfo(0, 0, 8, 6, 0x50); val kb = UsbInterfaceInfo(1, 0, 3, 1, 1)
        assertNull(suspicion(listOf(stick))); assertNull(suspicion(listOf(kb))); assertNotNull(suspicion(listOf(stick, kb)))
        assertTrue(phoneDrivers("samsung").first().url.contains("samsung"))
    }

    @Test fun `usb id lookup`() {
        val ids = UsbIds(java.io.File("src/main/assets/usb.ids").readLines())
        assertEquals("SanDisk Corp.", ids.vendor(0x0781)); assertNotNull(ids.product(0x0781, 0x5581))
        assertNull(ids.vendor(0xfffe)); assertNull(ids.product(0x0781, 0xfffe))
    }
}
