package io.github.pahpuhbinny.cablelab.device

object Native {
    private val loaded = runCatching { System.loadLibrary("cablelab") }.isSuccess

    @JvmStatic private external fun usbSpeed(fd: Int): Int
    @JvmStatic private external fun reattachDriver(fd: Int, iface: Int): Int
    @JvmStatic private external fun dropCache(fd: Int): Int

    fun speed(fd: Int) = if (loaded) usbSpeed(fd) else -1
    fun reattach(fd: Int, iface: Int) { if (loaded) reattachDriver(fd, iface) }
    fun forget(fd: Int) { if (loaded) dropCache(fd) }
}
