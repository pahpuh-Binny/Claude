package io.github.pahpuhbinny.cablelab.device

import android.content.Context
import androidx.core.content.edit
import io.github.pahpuhbinny.cablelab.core.Cable
import io.github.pahpuhbinny.cablelab.core.GuardConfig
import io.github.pahpuhbinny.cablelab.core.Session
import io.github.pahpuhbinny.cablelab.core.cable
import io.github.pahpuhbinny.cablelab.core.session
import io.github.pahpuhbinny.cablelab.core.toJson
import org.json.JSONArray
import org.json.JSONObject

data class LogEntry(val timeMs: Long, val title: String, val detail: String, val severe: Boolean)

/** Everything the app remembers. Kept on the phone only. */
class Store(ctx: Context) {
    private val p = ctx.getSharedPreferences("cablelab", Context.MODE_PRIVATE)

    private fun <T> list(key: String, f: (JSONObject) -> T): List<T> = runCatching {
        val a = JSONArray(p.getString(key, "[]"))
        (0 until a.length()).mapNotNull { i -> runCatching { f(a.getJSONObject(i)) }.getOrNull() }
    }.getOrDefault(emptyList())

    private fun put(key: String, items: List<JSONObject>) = p.edit { putString(key, JSONArray(items).toString()) }

    var cables: List<Cable>
        get() = list("cables", ::cable)
        set(v) = put("cables", v.map { it.toJson() })
    var activeCable: String?
        get() = p.getString("active", null)
        set(v) = p.edit { putString("active", v) }
    var sessions: List<Session>
        get() = list("sessions", ::session)
        set(v) = put("sessions", v.takeLast(100).map { it.toJson() })
    var log: List<LogEntry>
        get() = list("log") { LogEntry(it.getLong("t"), it.getString("a"), it.getString("b"), it.getBoolean("s")) }
        set(v) = put("log", v.takeLast(150).map { JSONObject().put("t", it.timeMs).put("a", it.title).put("b", it.detail).put("s", it.severe) })

    var guardOn: Boolean
        get() = p.getBoolean("guard", false)
        set(v) = p.edit { putBoolean("guard", v) }
    var guard: GuardConfig
        get() = GuardConfig(p.getInt("gWarn", 40), p.getInt("gDanger", 45), p.getInt("gLimit", 0), p.getBoolean("gSound", true))
        set(v) = p.edit { putInt("gWarn", v.warnTemp); putInt("gDanger", v.dangerTemp); putInt("gLimit", v.chargeLimit); putBoolean("gSound", v.soundAlarm) }

    var microamps: Boolean
        get() = p.getBoolean("uA", false)
        set(v) = p.edit { putBoolean("uA", v) }
    var dischargeSign: Int
        get() = p.getInt("sign", 0)
        set(v) = p.edit { putInt("sign", v) }
    /** Fastest link this phone has ever made, so a slow one can be blamed on the cable. */
    var phoneBestMbps: Int
        get() = p.getInt("phoneBest", 0)
        set(v) = p.edit { putInt("phoneBest", v) }
}
