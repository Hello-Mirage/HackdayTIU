package dev.hackdaytiu.codeserver.termux

import android.os.Build
import android.os.ParcelFileDescriptor
import android.system.Os
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.BufferedReader
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.lang.ref.WeakReference
import java.nio.charset.StandardCharsets
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.zip.ZipInputStream

/**
 * Real embedded headless Termux runtime inside the APK.
 *
 * - Extracts assets/bootstrap-aarch64.zip into $filesDir/usr on first run
 *   (honoring SYMLINKS.txt and executable permissions).
 * - Spawns real POSIX PTY sessions via libtermux.so (TermuxPty).
 * - Runs headless commands directly inside embedded bash and returns
 *   stdout, stderr, and exitCode to JS with zero external app needed.
 */
class EmbeddedTermuxModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    init {
        activeInstance = WeakReference(this)
    }

    override fun getName(): String = "EmbeddedTermux"

    private val executor = Executors.newCachedThreadPool()
    private val bootstrapLock = Any()
    @Volatile private var isBootstrapping = false
    @Volatile private var lastBootstrapError: String? = null

    private data class PtySession(
        val id: String,
        val pid: Int,
        val fd: Int,
        val pfd: ParcelFileDescriptor,
        val out: OutputStream,
        @Volatile var alive: Boolean = true
    )

    private val sessions = ConcurrentHashMap<String, PtySession>()

    private val filesDir: File get() = reactContext.filesDir
    private val usrDir: File get() = File(filesDir, "usr")
    private val homeDir: File get() = File(filesDir, "home")
    private val tmpDir: File get() = File(usrDir, "tmp")
    private val stagingDir: File get() = File(filesDir, "usr-staging")
    private val markerFile: File get() = File(usrDir, ".codeserver_bootstrapped")
    private val bashFile: File get() = File(usrDir, "bin/bash")
    private val shFile: File get() = File(usrDir, "bin/sh")

    private fun emit(eventName: String, payload: com.facebook.react.bridge.WritableMap) {
        if (!reactContext.hasActiveReactInstance()) return
        reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, payload)
    }

    private fun emitBootstrap(stage: String, percent: Int, done: Boolean = false, error: String? = null) {
        val map = Arguments.createMap().apply {
            putString("stage", stage)
            putInt("percent", percent.coerceIn(0, 100))
            putBoolean("done", done)
            if (error != null) putString("error", error)
        }
        emit("EmbeddedTermuxBootstrap", map)
    }

    private fun hasBootstrapAsset(): Boolean {
        return try {
            reactContext.assets.open(BOOTSTRAP_ASSET).use { true }
        } catch (_: Exception) {
            false
        }
    }

    private fun isBootstrapped(): Boolean {
        return markerFile.exists() && (bashFile.exists() || shFile.exists())
    }

    private fun buildEnvList(extraEnv: ReadableMap?): List<String> {
        val prefix = usrDir.absolutePath
        val home = homeDir.absolutePath
        val tmp = tmpDir.absolutePath
        val map = LinkedHashMap<String, String>()

        map["TERM"] = "xterm-256color"
        map["COLORTERM"] = "truecolor"
        map["HOME"] = home
        map["PREFIX"] = prefix
        map["TMPDIR"] = tmp
        map["TEMP"] = tmp
        map["TMP"] = tmp
        map["LANG"] = "en_US.UTF-8"
        map["LC_ALL"] = "en_US.UTF-8"
        map["SHELL"] = if (bashFile.exists()) bashFile.absolutePath else "/system/bin/sh"
        map["PATH"] = "$home/.local/bin:$home/.npm-global/bin:$prefix/bin:$prefix/bin/applets:/system/bin:/system/xbin"
        map["TERMUX_VERSION"] = "0.118.1-codeserver"
        map["TERMUX_APP_PID"] = android.os.Process.myPid().toString()
        map["TERMUX__USER_ID"] = "0"
        map["TERMUX_MAIN_PACKAGE_FORMAT"] = "debian"
        map["TERMUX_APK_RELEASE"] = "F_DROID"
        map["ANDROID_ROOT"] = "/system"
        map["ANDROID_DATA"] = "/data"
        map["EXTERNAL_STORAGE"] = "/sdcard"
        map["GH_NO_UPDATE_NOTIFIER"] = "1"
        map["GH_PROMPT_DISABLED"] = "1"

        val termuxExec = File(usrDir, "lib/libtermux-exec.so")
        if (termuxExec.exists()) {
            map["LD_PRELOAD"] = termuxExec.absolutePath
        }

        val nativeLibDir = reactContext.applicationInfo.nativeLibraryDir
        if (!nativeLibDir.isNullOrBlank()) {
            map["CODESERVER_NATIVE_LIBS"] = nativeLibDir
        }

        if (extraEnv != null) {
            val iter = extraEnv.keySetIterator()
            while (iter.hasNextKey()) {
                val key = iter.nextKey()
                val value = extraEnv.getString(key)
                if (value != null) {
                    map[key] = value
                }
            }
        }

        return map.entries.map { "${it.key}=${it.value}" }
    }

    private fun ensureHomeSetup() {
        homeDir.mkdirs()
        tmpDir.mkdirs()
        val termuxCfgDir = File(homeDir, ".termux").apply { mkdirs() }
        val propsFile = File(termuxCfgDir, "termux.properties")
        if (!propsFile.exists()) {
            propsFile.writeText("allow-external-apps = true\n")
        }
        val bashrc = File(homeDir, ".bashrc")
        if (!bashrc.exists()) {
            bashrc.writeText(
                """
                # CodeServer embedded Termux environment
                export PREFIX="${usrDir.absolutePath}"
                export HOME="${homeDir.absolutePath}"
                export TMPDIR="${tmpDir.absolutePath}"
                export PATH="${'$'}HOME/.local/bin:${'$'}HOME/.npm-global/bin:${'$'}PREFIX/bin:${'$'}PREFIX/bin/applets:/system/bin:/system/xbin"
                [ -f "${'$'}HOME/.codeserver_env" ] && source "${'$'}HOME/.codeserver_env"
                """.trimIndent() + "\n"
            )
        }
    }

    private fun shouldChmodExec(relPath: String): Boolean {
        return relPath.startsWith("bin/") ||
            relPath.startsWith("libexec/") ||
            relPath.startsWith("lib/apt/apt-helper") ||
            relPath.startsWith("lib/apt/methods/") ||
            relPath.endsWith(".so")
    }

    private fun deleteRecursive(target: File) {
        if (!target.exists()) return
        try {
            // Do not follow symlinks when deleting staging directory
            val lstat = Os.lstat(target.absolutePath)
            val isSymlink = (lstat.st_mode and 0xF000) == 0xA000
            if (!isSymlink && target.isDirectory) {
                target.listFiles()?.forEach { deleteRecursive(it) }
            }
        } catch (_: Exception) {
            if (target.isDirectory) {
                target.listFiles()?.forEach { deleteRecursive(it) }
            }
        }
        target.delete()
    }

    private fun performBootstrap() {
        synchronized(bootstrapLock) {
            if (isBootstrapped()) {
                ensureHomeSetup()
                return
            }
            if (!hasBootstrapAsset()) {
                throw IllegalStateException(
                    "bootstrap-aarch64.zip is not bundled in this build (assets/bootstrap-aarch64.zip missing)."
                )
            }

            isBootstrapping = true
            lastBootstrapError = null
            try {
                emitBootstrap("Preparing Termux rootfs…", 5)
                if (stagingDir.exists()) deleteRecursive(stagingDir)
                stagingDir.mkdirs()

                val symlinks = mutableListOf<Pair<String, String>>()
                val buffer = ByteArray(16 * 1024)
                val stagingCanonical = stagingDir.canonicalPath
                var entriesCount = 0

                reactContext.assets.open(BOOTSTRAP_ASSET).use { raw ->
                    ZipInputStream(BufferedInputStream(raw)).use { zis ->
                        while (true) {
                            val entry = zis.nextEntry ?: break
                            val entryName = entry.name.trimStart('/')
                            if (entryName.isEmpty()) {
                                zis.closeEntry()
                                continue
                            }

                            if (entryName == "SYMLINKS.txt") {
                                val text = zis.readBytes().toString(StandardCharsets.UTF_8)
                                for (line in text.lineSequence()) {
                                    if (line.isBlank()) continue
                                    val parts = line.split("\u2190")
                                    if (parts.size == 2) {
                                        symlinks.add(parts[0] to parts[1])
                                    }
                                }
                                zis.closeEntry()
                                continue
                            }

                            val outFile = File(stagingDir, entryName)
                            val outCanonical = outFile.canonicalPath
                            if (outCanonical != stagingCanonical && !outCanonical.startsWith("$stagingCanonical/")) {
                                throw SecurityException("Blocked unsafe zip entry: $entryName")
                            }

                            if (entry.isDirectory) {
                                outFile.mkdirs()
                            } else {
                                outFile.parentFile?.mkdirs()
                                BufferedOutputStream(FileOutputStream(outFile)).use { bos ->
                                    while (true) {
                                        val read = zis.read(buffer)
                                        if (read == -1) break
                                        bos.write(buffer, 0, read)
                                    }
                                }
                                if (shouldChmodExec(entryName)) {
                                    try {
                                        Os.chmod(outFile.absolutePath, 493) // 0755
                                    } catch (_: Exception) {
                                        outFile.setExecutable(true, false)
                                    }
                                }
                            }
                            zis.closeEntry()
                            entriesCount++
                            if (entriesCount % 250 == 0) {
                                val pct = (10 + (entriesCount / 25)).coerceAtMost(75)
                                emitBootstrap("Extracting packages ($entriesCount files)…", pct)
                            }
                        }
                    }
                }

                emitBootstrap("Linking ${symlinks.size} Termux symlinks…", 82)
                for ((target, linkRel) in symlinks) {
                    val cleanRel = linkRel.trimStart('/')
                    val linkFile = File(stagingDir, cleanRel)
                    linkFile.parentFile?.mkdirs()
                    if (linkFile.exists()) {
                        linkFile.delete()
                    }
                    try {
                        Os.symlink(target, linkFile.absolutePath)
                    } catch (_: Exception) {
                        // Ignore duplicate/existing symlink
                    }
                }

                emitBootstrap("Finalizing embedded Termux…", 94)
                if (usrDir.exists()) {
                    deleteRecursive(usrDir)
                }
                if (!stagingDir.renameTo(usrDir)) {
                    throw IllegalStateException("Failed to move usr-staging into usr")
                }

                ensureHomeSetup()
                markerFile.writeText("bootstrapped=${System.currentTimeMillis()}\n")
                emitBootstrap("Embedded Termux ready", 100, done = true)
            } catch (e: Exception) {
                lastBootstrapError = e.message ?: "Bootstrap failed"
                emitBootstrap("Bootstrap failed", 0, done = false, error = lastBootstrapError)
                throw e
            } finally {
                isBootstrapping = false
            }
        }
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
        val map = Arguments.createMap().apply {
            putBoolean("available", TermuxPty.loaded && hasBootstrapAsset())
            putBoolean("ptyLoaded", TermuxPty.loaded)
            putBoolean("hasBootstrapAsset", hasBootstrapAsset())
            putBoolean("bootstrapped", isBootstrapped())
            putBoolean("bootstrapping", isBootstrapping)
            putString("packageName", reactContext.packageName)
            putString("prefix", usrDir.absolutePath)
            putString("home", homeDir.absolutePath)
            putString("arch", Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown")
            putInt("sessionCount", sessions.size)
            putInt("targetSdk", reactContext.applicationInfo.targetSdkVersion)
            putString("error", lastBootstrapError ?: "")
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun bootstrap(promise: Promise) {
        executor.execute {
            try {
                performBootstrap()
                val map = Arguments.createMap().apply {
                    putBoolean("ok", true)
                    putString("prefix", usrDir.absolutePath)
                    putString("home", homeDir.absolutePath)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("EMBEDDED_TERMUX_BOOTSTRAP_FAILED", e.message ?: "Bootstrap failed", e)
            }
        }
    }

    @ReactMethod
    fun startSession(
        command: String?,
        cols: Int,
        rows: Int,
        extraEnv: ReadableMap?,
        promise: Promise
    ) {
        if (!TermuxPty.loaded) {
            promise.reject("PTY_NOT_LOADED", "Native libtermux.so PTY library is not loaded.")
            return
        }

        executor.execute {
            try {
                performBootstrap()

                val shellPath = when {
                    bashFile.exists() -> bashFile.absolutePath
                    shFile.exists() -> shFile.absolutePath
                    else -> "/system/bin/sh"
                }

                val args = if (!command.isNullOrBlank()) {
                    arrayOf(shellPath, "-lc", command)
                } else {
                    arrayOf("-bash")
                }

                val envArray = buildEnvList(extraEnv).toTypedArray()
                val pidOut = IntArray(1)
                val safeCols = cols.coerceAtLeast(20)
                val safeRows = rows.coerceAtLeast(8)

                val masterFd = TermuxPty.createSubprocess(
                    shellPath,
                    homeDir.absolutePath,
                    args,
                    envArray,
                    pidOut,
                    safeRows,
                    safeCols,
                    0,
                    0
                )

                val sessionId = "et-${UUID.randomUUID().toString().take(8)}"
                val pfd = ParcelFileDescriptor.adoptFd(masterFd)
                val outStream = FileOutputStream(pfd.fileDescriptor)
                val inStream = FileInputStream(pfd.fileDescriptor)

                val session = PtySession(
                    id = sessionId,
                    pid = pidOut[0],
                    fd = masterFd,
                    pfd = pfd,
                    out = outStream
                )
                sessions[sessionId] = session
                TermuxKeepAliveService.start(reactContext)

                // Reader thread streaming live PTY output to xterm.js
                executor.execute {
                    val buf = ByteArray(8192)
                    try {
                        while (session.alive) {
                            val read = inStream.read(buf)
                            if (read <= 0) break
                            val chunk = String(buf, 0, read, StandardCharsets.UTF_8)
                            val payload = Arguments.createMap().apply {
                                putString("sessionId", sessionId)
                                putString("data", chunk)
                            }
                            emit("EmbeddedTermuxData", payload)
                        }
                    } catch (_: Exception) {
                        // Stream closed when session ends
                    }
                }

                // Process waiter thread
                executor.execute {
                    val exitCode = TermuxPty.waitFor(session.pid)
                    session.alive = false
                    sessions.remove(sessionId)
                    if (sessions.isEmpty()) {
                        TermuxKeepAliveService.stop(reactContext)
                    }
                    try {
                        session.pfd.close()
                    } catch (_: Exception) {
                    }
                    val exitPayload = Arguments.createMap().apply {
                        putString("sessionId", sessionId)
                        putInt("exitCode", exitCode)
                    }
                    emit("EmbeddedTermuxExit", exitPayload)
                }

                val res = Arguments.createMap().apply {
                    putBoolean("ok", true)
                    putString("sessionId", sessionId)
                    putInt("pid", pidOut[0])
                }
                promise.resolve(res)
            } catch (e: Exception) {
                promise.reject("EMBEDDED_TERMUX_SESSION_ERROR", e.message ?: "Failed to start PTY session", e)
            }
        }
    }

    @ReactMethod
    fun writeSession(sessionId: String, data: String, promise: Promise) {
        val session = sessions[sessionId]
        if (session == null || !session.alive) {
            promise.reject("SESSION_NOT_FOUND", "Embedded Termux session is not active.")
            return
        }
        executor.execute {
            try {
                synchronized(session.out) {
                    session.out.write(data.toByteArray(StandardCharsets.UTF_8))
                    session.out.flush()
                }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("SESSION_WRITE_ERROR", e.message ?: "Write failed", e)
            }
        }
    }

    @ReactMethod
    fun resizeSession(sessionId: String, cols: Int, rows: Int) {
        val session = sessions[sessionId] ?: return
        if (!session.alive) return
        try {
            TermuxPty.setPtyWindowSize(
                session.fd,
                rows.coerceAtLeast(8),
                cols.coerceAtLeast(20),
                0,
                0
            )
        } catch (_: Exception) {
            // ignore
        }
    }

    @ReactMethod
    fun killSession(sessionId: String, promise: Promise) {
        val session = sessions.remove(sessionId)
        if (sessions.isEmpty()) {
            TermuxKeepAliveService.stop(reactContext)
        }
        if (session == null) {
            promise.resolve(false)
            return
        }
        executor.execute {
            session.alive = false
            try {
                TermuxPty.killPid(session.pid, 9)
            } catch (_: Exception) {
            }
            try {
                session.pfd.close()
            } catch (_: Exception) {
            }
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun runHeadless(
        command: String,
        timeoutMs: Int,
        extraEnv: ReadableMap?,
        promise: Promise
    ) {
        executor.execute {
            try {
                performBootstrap()
                val shellPath = when {
                    bashFile.exists() -> bashFile.absolutePath
                    shFile.exists() -> shFile.absolutePath
                    else -> "/system/bin/sh"
                }

                val pb = ProcessBuilder(shellPath, "-lc", command)
                pb.directory(homeDir)
                val env = pb.environment()
                env.clear()
                for (entry in buildEnvList(extraEnv)) {
                    val idx = entry.indexOf('=')
                    if (idx > 0) {
                        env[entry.substring(0, idx)] = entry.substring(idx + 1)
                    }
                }

                val proc = pb.start()
                val stdoutBuf = StringBuilder()
                val stderrBuf = StringBuilder()

                val outTask = executor.submit {
                    BufferedReader(InputStreamReader(proc.inputStream, StandardCharsets.UTF_8)).use { r ->
                        var line: String?
                        while (r.readLine().also { line = it } != null) {
                            stdoutBuf.append(line).append('\n')
                        }
                    }
                }
                val errTask = executor.submit {
                    BufferedReader(InputStreamReader(proc.errorStream, StandardCharsets.UTF_8)).use { r ->
                        var line: String?
                        while (r.readLine().also { line = it } != null) {
                            stderrBuf.append(line).append('\n')
                        }
                    }
                }

                val safeTimeout = if (timeoutMs > 0) timeoutMs.toLong() else 120_000L
                val finished = proc.waitFor(safeTimeout, TimeUnit.MILLISECONDS)
                var exitCode = -1
                if (finished) {
                    exitCode = proc.exitValue()
                } else {
                    proc.destroyForcibly()
                }

                try {
                    outTask.get(2, TimeUnit.SECONDS)
                } catch (_: Exception) {
                }
                try {
                    errTask.get(2, TimeUnit.SECONDS)
                } catch (_: Exception) {
                }

                val res = Arguments.createMap().apply {
                    putInt("exitCode", exitCode)
                    putString("stdout", stdoutBuf.toString())
                    putString("stderr", stderrBuf.toString())
                    putBoolean("timedOut", !finished)
                }
                promise.resolve(res)
            } catch (e: Exception) {
                promise.reject("EMBEDDED_TERMUX_EXEC_ERROR", e.message ?: "Headless execution failed", e)
            }
        }
    }

    fun killAllSessionsInternal() {
        val snapshot = sessions.values.toList()
        sessions.clear()
        for (session in snapshot) {
            session.alive = false
            try {
                TermuxPty.killPid(session.pid, 9)
            } catch (_: Exception) {
            }
            try {
                session.pfd.close()
            } catch (_: Exception) {
            }
            val exitPayload = Arguments.createMap().apply {
                putString("sessionId", session.id)
                putInt("exitCode", -9)
            }
            emit("EmbeddedTermuxExit", exitPayload)
        }
        TermuxKeepAliveService.stop(reactContext)
    }

    companion object {
        const val BOOTSTRAP_ASSET = "bootstrap-aarch64.zip"
        @Volatile private var activeInstance: WeakReference<EmbeddedTermuxModule>? = null

        fun killAllSessionsFromService() {
            activeInstance?.get()?.killAllSessionsInternal()
        }
    }
}
