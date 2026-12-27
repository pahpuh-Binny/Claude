package io.github.pahpuhbinny.cablelab.core

/** A problem the phone's own USB-C controller noticed. */
data class PortWarning(val title: String, val detail: String, val severe: Boolean)

/** What Android's USB service knows about the port. Needs advanced access. */
data class PortStatus(
    val id: String = "",
    val connected: Boolean = false,
    val mode: String = "none",
    val powerRole: String = "no-power",
    val dataRole: String = "no-data",
    val moisture: String = "not-supported",
    val dataStatus: String = "unknown",
    val powerLimited: Boolean = false,
    val powerBrick: String = "unknown",
    val warnings: List<PortWarning> = emptyList(),
    val supportsWarnings: Boolean = false,
    val dpPartner: String? = null,
    val dpCable: String? = null,
    val dpLanes: Int? = null,
    val dpTraining: String? = null,
) {
    val wet get() = moisture == "detected"
}

private val knownWarnings = mapOf(
    "other" to PortWarning("Unusual power source", "The charger or cable breaks a USB-C rule the phone could not name.", false),
    "debug accessory" to PortWarning("Presents as a debug accessory", "Both CC pins are pulled up. Common on badly wired USB-A to C cables.", true),
    "bc12" to PortWarning("Old-style charger signalling", "The charger uses the older battery charging standard without USB-C signalling.", false),
    "missing rp" to PortWarning("Missing pull-up resistor", "The cable or charger lacks the Rp resistor USB-C requires, so the phone cannot tell how much current is safe.", true),
    "input power limited" to PortWarning("Input power limited", "The charger, cable or temperature is holding power back.", false),
    "missing data lines" to PortWarning("No data wires", "The phone sees power but no D+/D- lines. This is a charge-only cable.", false),
    "enumeration fail" to PortWarning("Data handshake failed", "Data lines exist but the connection could not be set up. Often a damaged cable.", true),
    "flaky connection" to PortWarning("Flaky connection", "The connection keeps dropping. Worn plug, dirty port or broken wire.", true),
    "unreliable io" to PortWarning("Data errors", "Transfers over this cable have errors.", true),
)

private fun line(text: String, key: String) =
    Regex("(?m)^\\s*${Regex.escape(key)}=(.*?)\\s*$").find(text)?.groupValues?.get(1)

/** Reads the output of `dumpsys usb`. Null when it holds no port status (denied, or no USB-C HAL). */
fun parsePortDump(text: String): PortStatus? {
    // Phones with two ports list both; use the connected one.
    val blocks = text.split(Regex("(?m)^\\s*port=\\{")).drop(1).ifEmpty { listOf(text) }
    val b = blocks.firstOrNull { line(it, "connected") == "true" && line(it, "power_role") != null }
        ?: blocks.firstOrNull { line(it, "power_role") != null } ?: return null
    val status = b.substringAfter("status={", b)
    // The DisplayPort line itself contains '=' signs, so pick it apart separately.
    val dp = line(status, "displayport_alt_mode_status")
    fun dpField(k: String) = dp?.let { Regex("$k=([^,}]*)").find(it)?.groupValues?.get(1) }
    return PortStatus(
        id = line(b, "id") ?: "",
        connected = line(status, "connected") == "true",
        mode = line(status, "current_mode") ?: "none",
        powerRole = line(status, "power_role") ?: "no-power",
        dataRole = line(status, "data_role") ?: "no-data",
        moisture = line(status, "contaminant_presence_status") ?: "not-supported",
        dataStatus = line(status, "usb_data_status") ?: "unknown",
        powerLimited = line(status, "is_power_transfer_limited") == "true",
        powerBrick = line(status, "usb_power_brick_status") ?: "unknown",
        warnings = (line(status, "compliance_warning_status") ?: "").trim('[', ']').split(", ")
            .map { it.trim() }.filter { it.isNotEmpty() }
            .map { knownWarnings[it] ?: PortWarning(it, "Reported by the phone's USB controller.", false) },
        supportsWarnings = line(b, "supports_compliance_warnings") == "true",
        dpPartner = dpField("partnerSink"), dpCable = dpField("cable"),
        dpLanes = dpField("numLanes")?.toIntOrNull(), dpTraining = dpField("linkTrainingStatus"),
    )
}

/** What a cable's built-in chip (e-marker) says it is rated for. */
data class EMarker(val speed: String, val amps: Int, val maxVolts: Int, val epr: Boolean) {
    val watts get() = if (epr && amps == 5) 240 else amps * 20
}

/** Decodes a passive cable VDO (USB PD 3.x, Discover Identity response). */
fun decodeCableVdo(vdo: Long): EMarker? {
    if (vdo == 0L) return null
    val amps = when (((vdo shr 5) and 3).toInt()) { 1 -> 3; 2 -> 5; else -> return null }
    val speed = when ((vdo and 7).toInt()) {
        0 -> "USB 2 only (480 Mbps)"; 1 -> "5 Gbps"; 2 -> "10 Gbps per lane"
        3 -> "USB4, 40 Gbps"; 4 -> "USB4 v2, 80 Gbps"; else -> "Unknown"
    }
    return EMarker(speed, amps, 20 + 10 * ((vdo shr 9) and 3).toInt(), (vdo shr 17) and 1 == 1L)
}

/** A voltage the charger offers over USB Power Delivery. */
data class PowerOffer(val millivolts: Int, val milliamps: Int, val kind: String) {
    val watts get() = millivolts / 1000f * milliamps / 1000f
}

data class TypeCDetails(val emarker: EMarker?, val offers: List<PowerOffer>, val cableType: String?)

/** Reads "path:value" lines from /sys/class/typec and /sys/class/usb_power_delivery. */
fun parseTypeC(text: String): TypeCDetails? {
    val kv = text.lines().mapNotNull {
        val at = it.indexOf('=')
        if (at < 0) null else it.substring(0, at) to it.substring(at + 1).trim()
    }
    if (kv.isEmpty()) return null
    val vdo = kv.firstOrNull { "cable" in it.first && it.first.endsWith("product_type_vdo1") }?.second
        ?.removePrefix("0x")?.toLongOrNull(16)
    fun num(s: String) = Regex("\\d+").find(s)?.value?.toIntOrNull()
    val offers = kv.filter { "/source-capabilities/" in it.first && "partner" in it.first }
        .groupBy { it.first.substringBeforeLast('/') }.mapNotNull { (dir, vals) ->
            val m = vals.associate { it.first.substringAfterLast('/') to it.second }
            val mv = num(m["voltage"] ?: m["maximum_voltage"] ?: "") ?: return@mapNotNull null
            val ma = num(m["maximum_current"] ?: "") ?: return@mapNotNull null
            PowerOffer(mv, ma, if ("programmable" in dir) "Adjustable (PPS)" else "Fixed")
        }.sortedBy { it.millivolts }
    val type = kv.firstOrNull { it.first.contains("cable/type") }?.second
    if (vdo == null && offers.isEmpty() && type == null) return null
    return TypeCDetails(vdo?.let(::decodeCableVdo), offers, type)
}
