package dev.hackdaytiu.codeserver.termux

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader
import java.util.concurrent.Executors

/**
 * Executes the bundled GitHub CLI (`libgh.so`) directly from the APK's
 * nativeLibraryDir — zero Termux app, zero `gh auth login`, zero external tools.
 */
class GhTunnelModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "GhTunnel"

    private val executor = Executors.newCachedThreadPool()
    @Volatile private var tunnelProcess: Process? = null

    private fun getGhBinary(): File {
        return File(reactContext.applicationInfo.nativeLibraryDir, "libgh.so")
    }

    private fun emit(eventName: String, line: String) {
        if (!reactContext.hasActiveReactInstance()) return
        val payload = Arguments.createMap().apply {
            putString("line", line)
        }
        reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, payload)
    }

    private fun configureEnv(pb: ProcessBuilder, ghToken: String?) {
        val homeDir = reactContext.filesDir
        val cfgDir = File(homeDir, ".config").apply { mkdirs() }
        val cacheDir = File(homeDir, ".cache").apply { mkdirs() }
        val env = pb.environment()
        env["HOME"] = homeDir.absolutePath
        env["XDG_CONFIG_HOME"] = cfgDir.absolutePath
        env["XDG_CACHE_HOME"] = cacheDir.absolutePath
        env["GH_NO_UPDATE_NOTIFIER"] = "1"
        env["NO_COLOR"] = "1"
        env["GH_PROMPT_DISABLED"] = "1"
        if (!ghToken.isNullOrBlank()) {
            env["GH_TOKEN"] = ghToken.trim()
        }
        pb.directory(homeDir)
        pb.redirectErrorStream(true)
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
        val bin = getGhBinary()
        val map = Arguments.createMap().apply {
            putBoolean("bundled", bin.exists() && bin.canExecute())
            putString("path", bin.absolutePath)
            putBoolean("tunnelRunning", tunnelProcess?.isAlive == true)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun runGh(args: ReadableArray, ghToken: String?, promise: Promise) {
        val bin = getGhBinary()
        if (!bin.exists()) {
            promise.reject("GH_NOT_BUNDLED", "Bundled libgh.so is missing in this build.")
            return
        }

        val cmd = mutableListOf(bin.absolutePath)
        for (i in 0 until args.size()) {
            args.getString(i)?.let { cmd.add(it) }
        }

        executor.execute {
            try {
                val pb = ProcessBuilder(cmd)
                configureEnv(pb, ghToken)
                val proc = pb.start()
                val out = BufferedReader(InputStreamReader(proc.inputStream)).use { it.readText() }
                val exitCode = proc.waitFor()

                val res = Arguments.createMap().apply {
                    putInt("exitCode", exitCode)
                    putString("output", out)
                }
                promise.resolve(res)
            } catch (e: Exception) {
                promise.reject("GH_EXEC_ERROR", e.message ?: "Failed to run bundled gh", e)
            }
        }
    }

    @ReactMethod
    fun startPortForward(
        codespaceName: String,
        remotePort: Int,
        localPort: Int,
        ghToken: String?,
        promise: Promise
    ) {
        val bin = getGhBinary()
        if (!bin.exists()) {
            promise.reject("GH_NOT_BUNDLED", "Bundled libgh.so is missing in this build.")
            return
        }

        stopTunnelInternal()

        executor.execute {
            try {
                val pb = ProcessBuilder(
                    bin.absolutePath,
                    "codespace",
                    "ports",
                    "forward",
                    "$remotePort:$localPort",
                    "-c",
                    codespaceName
                )
                configureEnv(pb, ghToken)
                val proc = pb.start()
                tunnelProcess = proc

                val ok = Arguments.createMap().apply {
                    putBoolean("ok", true)
                    putInt("localPort", localPort)
                }
                promise.resolve(ok)

                BufferedReader(InputStreamReader(proc.inputStream)).use { reader ->
                    var line: String?
                    while (reader.readLine().also { line = it } != null) {
                        line?.let { emit("GhTunnelOutput", it) }
                    }
                }
                val code = proc.waitFor()
                emit("GhTunnelClosed", "exit $code")
            } catch (e: Exception) {
                try {
                    promise.reject("GH_TUNNEL_ERROR", e.message ?: "Failed to start gh tunnel", e)
                } catch (_: Exception) {
                    emit("GhTunnelOutput", "error: ${e.message}")
                }
            } finally {
                tunnelProcess = null
            }
        }
    }

    @ReactMethod
    fun stopTunnel(promise: Promise) {
        executor.execute {
            stopTunnelInternal()
            promise.resolve(true)
        }
    }

    private fun stopTunnelInternal() {
        try {
            tunnelProcess?.destroyForcibly()
        } catch (_: Exception) {
        }
        tunnelProcess = null
    }
}
