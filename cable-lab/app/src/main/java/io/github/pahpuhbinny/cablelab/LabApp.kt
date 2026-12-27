package io.github.pahpuhbinny.cablelab

import android.app.Application
import io.github.pahpuhbinny.cablelab.device.Advanced
import io.github.pahpuhbinny.cablelab.device.Monitor
import io.github.pahpuhbinny.cablelab.device.Store
import io.github.pahpuhbinny.cablelab.device.UsbHost

class LabApp : Application() {
    val store by lazy { Store(this) }
    val advanced by lazy { Advanced(this) }
    val monitor by lazy { Monitor(this, store, advanced) }
    val host by lazy { UsbHost(this) }
}
