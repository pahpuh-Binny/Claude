package io.github.pahpuhbinny.multiview.car

import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.CopyOnWriteArrayList

/**
 * What the phone is sharing with the car: the playlist, the PIN and who has paired, what the
 * car says it's playing, and the remote-control commands waiting for it.
 */
class CarShare(
    private val now: () -> Long = { System.currentTimeMillis() },
    private val random: SecureRandom = SecureRandom(),
) {

    sealed class PairResult {
        class Ok(val token: String) : PairResult()
        object Wrong : PairResult()
        class Locked(val retryMs: Long) : PairResult()
    }

    /** What the car last reported. */
    class Status(
        val itemId: String,
        val positionMs: Long,
        val durationMs: Long,
        /** loading, playing, paused, ended or error. */
        val state: String,
        val message: String,
        val seenAt: Long,
    )

    companion object {
        const val MAX_WRONG_PINS = 5
        const val LOCK_MS = 60_000L
        const val MAX_TOKENS = 4
        const val MAX_ITEMS = 200
        const val CONNECTED_WITHIN_MS = 12_000L
    }

    private val items = LinkedHashMap<String, CarItem>()
    private val tokens = ArrayList<String>()
    private val listeners = CopyOnWriteArrayList<() -> Unit>()
    private var failures = 0
    private var lockedUntil = 0L
    private var rev = 0L
    private var cmdSeq = 0L
    private var cmdAction = ""
    private var cmdArg = 0L

    @get:Synchronized
    var active = false
        private set

    @get:Synchronized
    var pin = ""
        private set

    @get:Synchronized
    var current = ""
        private set

    @get:Synchronized
    var status: Status? = null
        private set

    fun addListener(l: () -> Unit) = listeners.add(l)
    fun removeListener(l: () -> Unit) = listeners.remove(l)
    private fun changed() = listeners.forEach { it() }

    private fun newPin(): String = "%06d".format(random.nextInt(1_000_000))

    private fun newToken(): String = ByteArray(16).also { random.nextBytes(it) }.joinToString("") { "%02x".format(it) }

    private fun same(a: String, b: String) = MessageDigest.isEqual(a.toByteArray(), b.toByteArray())

    /** Starts sharing with a fresh PIN. Everyone has to pair again. */
    fun start() {
        synchronized(this) {
            active = true
            pin = newPin()
            tokens.clear()
            failures = 0
            lockedUntil = 0
            status = null
            rev++
        }
        changed()
    }

    fun stop() {
        synchronized(this) {
            active = false
            tokens.clear()
            status = null
            rev++
        }
        changed()
    }

    /**
     * Checks a PIN typed on the car. After [MAX_WRONG_PINS] wrong tries in a row it locks for a
     * minute and picks a new PIN, so guessing six digits is hopeless.
     */
    fun pair(entered: String): PairResult {
        val result = synchronized(this) {
            if (!active) return PairResult.Wrong
            val t = now()
            if (t < lockedUntil) return PairResult.Locked(lockedUntil - t)
            if (same(entered, pin)) {
                failures = 0
                val token = newToken()
                tokens.add(token)
                while (tokens.size > MAX_TOKENS) tokens.removeAt(0)
                PairResult.Ok(token)
            } else {
                failures++
                if (failures >= MAX_WRONG_PINS) {
                    failures = 0
                    lockedUntil = t + LOCK_MS
                    pin = newPin()
                    tokens.clear()
                    rev++
                    PairResult.Locked(LOCK_MS)
                } else {
                    PairResult.Wrong
                }
            }
        }
        changed()
        return result
    }

    @Synchronized
    fun isValidToken(token: String): Boolean = active && tokens.any { same(it, token) }

    // ------------------------------------------------------------------ playlist

    @Synchronized
    fun items(): List<CarItem> = items.values.toList()

    @Synchronized
    fun item(id: String): CarItem? = items[id]

    /** Adds (or replaces) a video. False when the playlist is full. */
    fun add(item: CarItem): Boolean {
        val ok = synchronized(this) {
            if (items.size >= MAX_ITEMS && !items.containsKey(item.id)) {
                false
            } else {
                items[item.id] = item
                rev++
                true
            }
        }
        if (ok) changed()
        return ok
    }

    fun remove(id: String) {
        synchronized(this) {
            if (items.remove(id) == null) return
            if (current == id) current = ""
            rev++
        }
        changed()
    }

    fun clear() {
        synchronized(this) {
            items.clear()
            current = ""
            rev++
        }
        changed()
    }

    /** Asks the car to play this video now. */
    fun play(id: String) {
        synchronized(this) {
            if (!items.containsKey(id)) return
            current = id
            rev++
        }
        changed()
    }

    /** Remote control: play, pause, toggle, next, prev, stop, seek (to [arg] ms) or seekBy (by [arg] ms). */
    fun command(action: String, arg: Long = 0) {
        synchronized(this) {
            cmdSeq++
            cmdAction = action
            cmdArg = arg
            rev++
        }
        changed()
    }

    fun report(itemId: String, positionMs: Long, durationMs: Long, state: String, message: String) {
        synchronized(this) {
            status = Status(itemId.take(64), positionMs.coerceAtLeast(0), durationMs.coerceAtLeast(0), state.take(16), message.take(200), now())
        }
        changed()
    }

    fun carGone() {
        synchronized(this) { status = null }
        changed()
    }

    @Synchronized
    fun connected(): Boolean = status?.let { now() - it.seenAt < CONNECTED_WITHIN_MS } == true

    /** What the car fetches: the playlist, what to play now, and the latest remote command. */
    fun stateJson(deviceName: String): JSONObject {
        // Copy what we need under the lock; asking an item for its size can take a network trip, so that happens outside it.
        val snapshot: List<CarItem>
        val r: Long
        val cur: String
        val seq: Long
        val action: String
        val arg: Long
        synchronized(this) {
            snapshot = items.values.toList()
            r = rev
            cur = current
            seq = cmdSeq
            action = cmdAction
            arg = cmdArg
        }
        val arr = JSONArray()
        for (it in snapshot) {
            val size = try {
                it.size()
            } catch (e: Exception) {
                -1L
            }
            arr.put(
                JSONObject().put("id", it.id).put("title", it.title).put("mime", it.mime).put("durationMs", it.durationMs)
                    .put("width", it.width).put("height", it.height).put("size", size).put("thumb", true)
            )
        }
        return JSONObject().put("v", 1).put("rev", r).put("name", deviceName).put("current", cur).put("items", arr)
            .put("cmd", JSONObject().put("seq", seq).put("action", action).put("arg", arg))
    }
}
