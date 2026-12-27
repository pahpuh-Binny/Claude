package io.github.pahpuhbinny.cablelab

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import io.github.pahpuhbinny.cablelab.core.GuardConfig
import io.github.pahpuhbinny.cablelab.ui.LabScreen
import io.github.pahpuhbinny.cablelab.ui.LabTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity(), LabActions {
    private val vm: LabViewModel by viewModels()

    private val folder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { if (it != null) vm.testFolder(it) }
    // The guardian still runs without notification permission, but its alarms would be silent.
    private val notify = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) vm.setGuard(true) else toast("Allow notifications for Cable Lab in Settings so alarms can reach you.")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { vm.pollPeripherals() } }
        setContent {
            val s by vm.state.collectAsStateWithLifecycle()
            LaunchedEffect(s.running != null) {
                if (s.running != null) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
            LabTheme { LabScreen(s, this) }
        }
    }

    override fun onStart() { super.onStart(); vm.visible(true) }
    override fun onStop() { vm.visible(false); super.onStop() }

    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()

    override fun check() = vm.check()
    override fun wiggle() = vm.wiggle()
    override fun cancel() = vm.cancel()
    override fun dismissOutcome() = vm.dismissOutcome()
    override fun addCable(name: String) { vm.addCable(name) }
    override fun selectCable(id: String) = vm.selectCable(id)
    override fun editCable(id: String, name: String, notes: String) = vm.editCable(id, name, notes)
    override fun resetCable(id: String) = vm.resetCable(id)
    override fun deleteCable(id: String) = vm.deleteCable(id)
    override fun markChargeOnly() = vm.markChargeOnly()
    override fun allowDevice(key: String) = vm.allow(key)
    override fun testDrive(key: String) = vm.testDrive(key)
    override fun pickFolder() { runCatching { folder.launch(null) }.onFailure { toast("No file picker is available.") } }
    override fun togglePcLink() = vm.togglePcLink()
    override fun toggleTestPattern(id: Int) { vm.peripherals.togglePattern(this, id) }
    override fun playTone(id: Int) = vm.playTone(id)
    override fun setGuard(on: Boolean) {
        if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            notify.launch(Manifest.permission.POST_NOTIFICATIONS)
        else vm.setGuard(on)
    }
    override fun setGuardConfig(c: GuardConfig) = vm.setGuardConfig(c)
    override fun clearLog() = vm.clearLog()
    override fun requestAccess() = vm.requestAccess()
    override fun open(url: String) { runCatching { startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }.onFailure { copy(url) } }
    override fun copy(text: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Cable Lab", text))
        if (Build.VERSION.SDK_INT < 33) toast("Copied")
    }
    override fun share() {
        val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, report(vm.state.value))
        startActivity(Intent.createChooser(i, "Share report"))
    }
}
