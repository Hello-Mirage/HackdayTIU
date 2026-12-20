package dev.hackdaytiu.codeserver.termux

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicInteger

class TermuxBridgeModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    init {
        activeContextRef = WeakReference(reactContext)
    }

    override fun getName(): String = "TermuxBridge"

    companion object {
        const val TERMUX_PACKAGE = "com.termux"
        const val TERMUX_SERVICE = "com.termux.app.RunCommandService"
        const val ACTION_RUN_COMMAND = "com.termux.RUN_COMMAND"
        const val PERMISSION_RUN_COMMAND = "com.termux.permission.RUN_COMMAND"
        const val TERMUX_BASH = "/data/data/com.termux/files/usr/bin/bash"
        const val TERMUX_HOME = "/data/data/com.termux/files/home"
        const val EVENT_RESULT = "TermuxCommandResult"
        const val PERMISSION_REQUEST_CODE = 4207

        private val requestCounter = AtomicInteger(1000)
        private var activeContextRef: WeakReference<ReactApplicationContext>? = null

        fun emitResult(payload: WritableMap) {
            val ctx = activeContextRef?.get() ?: return
            if (!ctx.hasActiveReactInstance()) return
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_RESULT, payload)
        }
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
    fun addListener(eventName: String) {
        // Required by NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required by NativeEventEmitter
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        val result = Arguments.createMap()
        val info = getTermuxPackageInfo()
        result.putBoolean("installed", info != null)
        result.putBoolean("hasPermission", checkPermission())
        result.putBoolean("nativeBridge", true)
        result.putString("versionName", info?.versionName ?: "")
        promise.resolve(result)
    }

    private fun getTermuxPackageInfo() = try {
        reactContext.packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
    } catch (_: PackageManager.NameNotFoundException) {
        null
    }

    @ReactMethod
    fun isTermuxInstalled(promise: Promise) {
        promise.resolve(checkInstalled())
    }

    @ReactMethod
    fun requestPermission(promise: Promise) {
        if (!checkInstalled()) {
            promise.resolve(false)
            return
        }
        if (checkPermission()) {
            promise.resolve(true)
            return
        }

        val activity = reactContext.currentActivity
        if (activity !is PermissionAwareActivity) {
            promise.resolve(false)
            return
        }

        try {
            activity.requestPermissions(
                arrayOf(PERMISSION_RUN_COMMAND),
                PERMISSION_REQUEST_CODE,
                PermissionListener { requestCode, _, grantResults ->
                    if (requestCode == PERMISSION_REQUEST_CODE) {
                        val granted = grantResults.isNotEmpty() &&
                            grantResults[0] == PackageManager.PERMISSION_GRANTED
                        promise.resolve(granted)
                        return@PermissionListener true
                    }
                    false
                }
            )
        } catch (e: Exception) {
            promise.reject("PERMISSION_REQUEST_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun openAppSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", reactContext.packageName, null)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SETTINGS_ERROR", e.message, e)
        }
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
     * Dispatches a shell command directly to Termux's RunCommandService.
     * When background = true (default headless mode), Termux executes without
     * leaving CodeServer and posts stdout/stderr/exitCode back via PendingIntent
     * to TermuxResultReceiver -> JS event "TermuxCommandResult".
     */
    @ReactMethod
    fun runCommand(command: String, background: Boolean, execId: String, promise: Promise) {
        if (!checkInstalled()) {
            promise.reject(
                "TERMUX_NOT_INSTALLED",
                "Termux (com.termux) is not installed. Install the F-Droid build first."
            )
            return
        }
        if (!checkPermission()) {
            promise.reject(
                "TERMUX_PERMISSION_DENIED",
                "Grant 'Run commands in Termux environment' permission to CodeServer."
            )
            return
        }

        try {
            val reqCode = requestCounter.incrementAndGet()
            val resultIntent = Intent(reactContext, TermuxResultReceiver::class.java).apply {
                action = TermuxResultReceiver.ACTION_RESULT
                putExtra(TermuxResultReceiver.EXTRA_EXEC_ID, execId)
            }

            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getBroadcast(
                reactContext,
                reqCode,
                resultIntent,
                flags
            )

            val intent = Intent(ACTION_RUN_COMMAND).apply {
                component = ComponentName(TERMUX_PACKAGE, TERMUX_SERVICE)
                putExtra("com.termux.RUN_COMMAND_PATH", TERMUX_BASH)
                putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", command))
                putExtra("com.termux.RUN_COMMAND_WORKDIR", TERMUX_HOME)
                putExtra("com.termux.RUN_COMMAND_BACKGROUND", background)
                putExtra("com.termux.RUN_COMMAND_SESSION_ACTION", if (background) "1" else "0")
                putExtra("com.termux.RUN_COMMAND_LABEL", "CodeServer")
                putExtra("com.termux.RUN_COMMAND_DESCRIPTION", "Running CodeServer command in Termux")
                putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", pendingIntent)
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    reactContext.startForegroundService(intent)
                } catch (_: Exception) {
                    reactContext.startService(intent)
                }
            } else {
                reactContext.startService(intent)
            }

            val map = Arguments.createMap()
            map.putBoolean("ok", true)
            map.putString("execId", execId)
            map.putString("message", if (background) "Running headlessly in Termux" else "Sent to Termux")
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("TERMUX_DISPATCH_ERROR", e.message ?: "Failed to start Termux service", e)
        }
    }
}
