package io.github.pahpuhbinny.cablelab.core

data class Link(val label: String, val url: String)

/** What the computer needs to talk to this phone, for each USB mode. */
data class PcMode(val key: String, val name: String, val windows: String, val mac: String, val linux: String)

val pcModes = listOf(
    PcMode("mtp", "File transfer (MTP)", "Built into Windows 10 and 11", "Needs an app such as OpenMTP", "Built in on most desktops"),
    PcMode("ptp", "Photo transfer (PTP)", "Built in", "Built in (Image Capture)", "Built in"),
    PcMode("rndis", "USB tethering (RNDIS)", "Built in", "Not supported", "Built in"),
    PcMode("ncm", "USB tethering (NCM)", "Built into Windows 11", "Built in", "Built in"),
    PcMode("midi", "MIDI", "Built in", "Built in", "Built in"),
    PcMode("adb", "USB debugging (ADB)", "Needs your phone maker's USB driver", "No driver needed", "No driver, but may need a udev rule"),
    PcMode("uvc", "Webcam", "Built in", "Built in", "Built in"),
    PcMode("accessory", "Android accessory", "Handled by the accessory", "Handled by the accessory", "Handled by the accessory"),
)

private val googleDriver = Link("Google USB Driver", "https://developer.android.com/studio/run/win-usb")
private val oemList = Link("Drivers for every phone maker", "https://developer.android.com/studio/run/oem-usb")

fun phoneDrivers(maker: String): List<Link> = when (maker.lowercase()) {
    "samsung" -> listOf(Link("Samsung Android USB Driver", "https://developer.samsung.com/android-usb-driver"), oemList)
    "google" -> listOf(googleDriver, oemList)
    else -> listOf(oemList, googleDriver)
}

enum class Support(val label: String) {
    BUILT_IN("Works on Android"), APP("Needs an app"), PARTIAL("Depends on the phone")
}

data class DriverInfo(
    val role: String, val support: Support, val android: String,
    val kernelDriver: String?, val windows: String, val link: Link? = null,
)

private val ftdi = Link("FTDI drivers", "https://ftdichip.com/drivers/")
private val silabs = Link("CP210x drivers", "https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers")
private val wch = Link("CH340 driver", "https://www.wch-ic.com/downloads/CH341SER_EXE.html")

/** Chips that need naming individually because their class code says only "vendor-specific". */
private fun chip(vid: Int, pid: Int): DriverInfo? {
    fun serial(name: String, k: String, link: Link?) = DriverInfo(
        "$name USB-to-serial", Support.APP, "Use a serial terminal app. It brings its own driver.", k,
        "Usually installs through Windows Update", link,
    )
    fun lan(name: String, k: String) = DriverInfo(
        "$name Ethernet", Support.PARTIAL, "Most recent phones include this driver. Look for an Ethernet icon.", k,
        "Built in or through Windows Update",
    )
    return when (vid) {
        0x0403 -> serial("FTDI", "ftdi_sio", ftdi)
        0x10c4 -> if (pid in 0xea60..0xea71) serial("Silicon Labs CP210x", "cp210x", silabs) else null
        0x1a86 -> if (pid in setOf(0x7523, 0x5523, 0x7522, 0x55d4, 0x55d3)) serial("WCH CH34x", "ch341", wch) else null
        0x067b -> if (pid in setOf(0x2303, 0x23a3, 0x23c3)) serial("Prolific PL2303", "pl2303", null) else null
        0x0bda -> if (pid in setOf(0x8150, 0x8152, 0x8153, 0x8155, 0x8156, 0x8157)) lan("Realtek", "r8152") else null
        0x0b95 -> lan("ASIX", if (pid in setOf(0x1790, 0x178a)) "ax88179_178a" else "asix")
        0x17e9 -> DriverInfo("DisplayLink display", Support.APP, "Install the DisplayLink Presenter app.", null,
            "Needs the DisplayLink driver", Link("DisplayLink drivers", "https://www.synaptics.com/products/displaylink-graphics/downloads"))
        else -> null
    }
}

fun driversFor(vid: Int, pid: Int, ifaces: List<UsbInterfaceInfo>): List<DriverInfo> {
    chip(vid, pid)?.let { return listOf(it) }
    return ifaces.map { i ->
        when (i.cls) {
            1 -> DriverInfo("Audio", Support.BUILT_IN, "Plays through any app.", "snd-usb-audio", "Built in")
            2, 0x0a -> if (i.sub in setOf(6, 0x0d, 0x0e)) DriverInfo("Network adapter", Support.PARTIAL, "Works if the phone includes the CDC network driver.", "cdc_ether / cdc_ncm", "Built in on Windows 11")
                else DriverInfo("Serial (CDC)", Support.APP, "Use a serial terminal app.", "cdc_acm", "Built into Windows 10 and 11")
            3 -> DriverInfo(className(3, i.sub, i.proto), Support.BUILT_IN, "Works straight away.", "usbhid", "Built in")
            6 -> DriverInfo("Camera or phone files", Support.BUILT_IN, "Opens in the Files app.", null, "Built in")
            7 -> DriverInfo("Printer", Support.APP, "Install the printer maker's print service.", "usblp", "Built in or from the maker")
            8 -> DriverInfo("Storage", Support.BUILT_IN, "Opens in the Files app if it is FAT32 or exFAT.", if (i.proto == 0x62) "uas" else "usb-storage", "Built in")
            0x0b -> DriverInfo("Smart card reader", Support.APP, "Needs an app that supports the reader.", null, "Built in")
            0x0e -> DriverInfo("Webcam or capture card", Support.PARTIAL, "Needs a USB camera app. Some phones support it directly.", "uvcvideo", "Built in")
            0x11 -> DriverInfo("Alternate mode notice", Support.PARTIAL, "The device wanted a mode such as DisplayPort that it could not get.", null, "None")
            0xe0 -> DriverInfo("Wireless adapter", Support.PARTIAL, "Rarely supported by phones.", "btusb", "Built in or from the maker")
            else -> DriverInfo(className(i.cls, i.sub, i.proto), Support.APP, "Needs an app from the maker.", null, "From the maker")
        }
    }.distinctBy { it.role }
}

/** Devices that pretend to be something else. */
fun suspicion(ifaces: List<UsbInterfaceInfo>): String? {
    val keyboard = ifaces.any { it.isKeyboard }
    return when {
        keyboard && ifaces.any { it.isStorage } ->
            "This storage device can also type like a keyboard. Real drives don't. Unplug it unless you know why."
        else -> null
    }
}

/** The USB ID database, held as lines and searched on demand. */
class UsbIds(private val lines: List<String>) {
    fun vendor(vid: Int): String? = find("%04x  ".format(vid))?.let { lines[it].substring(6) }

    fun product(vid: Int, pid: Int): String? {
        var i = (find("%04x  ".format(vid)) ?: return null) + 1
        val want = "\t%04x  ".format(pid)
        while (i < lines.size && lines[i].startsWith("\t")) {
            if (lines[i].startsWith(want)) return lines[i].substring(7)
            i++
        }
        return null
    }

    private fun find(prefix: String) = lines.indexOfFirst { it.startsWith(prefix) }.takeIf { it >= 0 }
}

/** Uncompressed 24-bit video bandwidth against what DisplayPort over USB-C carries. */
fun videoGbps(w: Int, h: Int, hz: Float) = w.toLong() * h * hz * 24 * 1.1f / 1e9f
