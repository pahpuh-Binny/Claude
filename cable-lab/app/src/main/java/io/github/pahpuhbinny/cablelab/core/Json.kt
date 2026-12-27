package io.github.pahpuhbinny.cablelab.core

import org.json.JSONArray
import org.json.JSONObject

private fun JSONObject.f(k: String) = if (isNull(k)) null else getDouble(k).toFloat()
private fun JSONObject.i(k: String) = if (isNull(k)) null else getInt(k)
private fun JSONObject.s(k: String) = if (isNull(k)) null else getString(k)
private fun JSONArray.strings() = (0 until length()).map { getString(it) }
private fun plug(s: String) = Plug.entries.firstOrNull { it.name == s } ?: Plug.NONE

fun ChargeTest.toJson(): JSONObject = JSONObject()
    .put("t", timeMs).put("sec", seconds).put("avg", avgWatts.toDouble()).put("peak", peakWatts.toDouble())
    .put("min", minWatts.toDouble()).put("ripple", ripplePct.toDouble()).put("drops", dropouts)
    .put("rise", tempRise.toDouble()).put("level", startLevel).put("plug", plug.name)
    .put("offer", offerWatts?.toDouble()).put("caveats", JSONArray(caveats))

fun chargeTest(o: JSONObject) = ChargeTest(
    o.getLong("t"), o.getInt("sec"), o.f("avg")!!, o.f("peak")!!, o.f("min")!!, o.f("ripple")!!, o.getInt("drops"),
    o.f("rise")!!, o.getInt("level"), plug(o.getString("plug")), o.f("offer"), o.getJSONArray("caveats").strings(),
)

fun Cable.toJson(): JSONObject = JSONObject()
    .put("id", id).put("name", name).put("notes", notes).put("charge", charge?.toJson())
    .put("data", dataWires).put("link", bestLinkMbps).put("fellBack", fellBackToUsb2)
    .put("read", readMBs?.toDouble()).put("write", writeMBs?.toDouble())
    .put("pcDown", pcDownMBs?.toDouble()).put("pcUp", pcUpMBs?.toDouble()).put("errors", dataErrors)
    .put("video", video).put("wSec", wiggleSeconds).put("wDrops", wiggleDrops)
    .put("ratedW", ratedWatts).put("ratedS", ratedSpeed).put("warnings", JSONArray(portWarnings)).put("updated", updatedMs)

fun cable(o: JSONObject) = Cable(
    o.getString("id"), o.getString("name"), o.optString("notes"), o.optJSONObject("charge")?.let(::chargeTest),
    if (o.isNull("data")) null else o.getBoolean("data"), o.i("link"), o.optBoolean("fellBack"),
    o.f("read"), o.f("write"), o.f("pcDown"), o.f("pcUp"), o.i("errors"), o.s("video"),
    o.i("wSec"), o.i("wDrops"), o.i("ratedW"), o.s("ratedS"),
    o.optJSONArray("warnings")?.strings() ?: emptyList(), o.optLong("updated"),
)

fun Session.toJson(): JSONObject = JSONObject().put("a", startMs).put("b", endMs).put("plug", plug.name)
    .put("l0", startLevel).put("l1", endLevel).put("avg", avgWatts.toDouble()).put("peak", peakWatts.toDouble())
    .put("temp", maxTemp.toDouble()).put("cable", cable).put("n", samples)

fun session(o: JSONObject) = Session(
    o.getLong("a"), o.getLong("b"), plug(o.getString("plug")), o.getInt("l0"), o.getInt("l1"),
    o.f("avg")!!, o.f("peak")!!, o.f("temp")!!, o.s("cable"), o.getInt("n"),
)
