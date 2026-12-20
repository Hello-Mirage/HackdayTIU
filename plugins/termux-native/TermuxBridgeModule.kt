package dev.hackdaytiu.codeserver.termux

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class TermuxBridgeModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "TermuxBridge"

    companion object {
        const val TERMUX_PACKAGE = "com.termux"
        const val TERMUX_SERVICE = "com.termux.app.RunCommandService"
        const val ACTION_RUN_COMMAND = "com.termux.RUN_COMMAND"
        const val PERMISSION_RUN_COMMAND = "com.termux.permission.RUN_COMMAND"
        const val TERMUX_BASH = "/data/data/com.termux/files/usr/bin/bash"
        const val TERMUX_HOME = "/data/data/com.termux/files/home"
    }

    private fun checkInstalled(): Boolean {
        return try {
            reactContext.packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }
    }

    private fun checkPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            reactContext,
            PERMISSION_RUN_COMMAND
        ) == PackageManager.PERMISSION_GRANTED
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        val result = Arguments.createMap()
        result.putBoolean("installed", checkInstalled())
        result.putBoolean("hasPermission", checkPermission())
        result.putBoolean("nativeBridge", true)
        promise.resolve(result)
    }

    @ReactMethod
    fun isTermuxInstalled(promise: Promise) {
        promise.resolve(checkInstalled())
    }

    @ReactMethod
    fun openTermux(promise: Promise) {
        try {
            val launchIntent = reactContext.packageManager.getLaunchIntentForPackage(TERMUX_PACKAGE)
            if (launchIntent == null) {
                promise.resolve(false)
                return
            }
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            reactContext.startActivity(launchIntent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("TERMUX_OPEN_ERROR", e.message, e)
        }
    }

    /**
     * Dispatches a shell command directly to Termux's RunCommandService via startService().
     * Requires:
     * 1. Termux installed from F-Droid / GitHub Releases
     * 2. allow-external-apps = true in ~/.termux/termux.properties
     * 3. com.termux.permission.RUN_COMMAND granted in Android app settings
     */
    @ReactMethod
    fun runCommand(command: String, background: Boolean, promise: Promise) {
        if (!checkInstalled()) {
            promise.reject("TERMUX_NOT_INSTALLED", "Termux (com.termux) is not installed on this device.")
            return
        }
        if (!checkPermission()) {
            promise.reject(
                "TERMUX_PERMISSION_DENIED",
                "Grant 'Run commands in Termux environment' permission to CodeServer in Android Settings."
            )
            return
        }

        try {
            val intent = Intent(ACTION_RUN_COMMAND).apply {
                component = ComponentName(TERMUX_PACKAGE, TERMUX_SERVICE)
                putExtra("com.termux.RUN_COMMAND_PATH", TERMUX_BASH)
                putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", command))
                putExtra("com.termux.RUN_COMMAND_WORKDIR", TERMUX_HOME)
                putExtra("com.termux.RUN_COMMAND_BACKGROUND", background)
                // 0 = create new session & switch to it; 1 = stay in background
                putExtra("com.termux.RUN_COMMAND_SESSION_ACTION", if (background) "1" else "0")
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && background) {
                reactContext.startForegroundService(intent)
            } else {
                reactContext.startService(intent)
            }

            val map = Arguments.createMap()
            map.putBoolean("ok", true)
            map.putString("message", "Dispatched to Termux RunCommandService")
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("TERMUX_DISPATCH_ERROR", e.message ?: "Failed to start Termux service", e)
        }
    }
}
