package dev.hackdaytiu.codeserver.termux

/**
 * JNI bridge to libtermux.so (POSIX PTY engine modeled on termux-app).
 */
object TermuxPty {
    @JvmStatic
    val loaded: Boolean = try {
        System.loadLibrary("termux")
        true
    } catch (_: UnsatisfiedLinkError) {
        false
    }

    @JvmStatic
    external fun createSubprocess(
        cmd: String,
        cwd: String,
        args: Array<String>,
        envVars: Array<String>,
        processIdArray: IntArray,
        rows: Int,
        cols: Int,
        cellWidth: Int,
        cellHeight: Int
    ): Int

    @JvmStatic
    external fun setPtyWindowSize(
        fd: Int,
        rows: Int,
        cols: Int,
        cellWidth: Int,
        cellHeight: Int
    )

    @JvmStatic
    external fun waitFor(pid: Int): Int

    @JvmStatic
    external fun closeFd(fd: Int)

    @JvmStatic
    external fun killPid(pid: Int, signalNum: Int): Int
}
