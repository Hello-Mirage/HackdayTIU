#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <jni.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <termios.h>
#include <unistd.h>

#define UNUSED(x) ((void)(x))

static int throw_runtime_exception(JNIEnv* env, const char* message) {
    jclass ex_class = (*env)->FindClass(env, "java/lang/RuntimeException");
    if (ex_class != NULL) {
        (*env)->ThrowNew(env, ex_class, message);
    }
    return -1;
}

static int create_subprocess(
    JNIEnv* env,
    const char* cmd,
    const char* cwd,
    char* const argv[],
    char** envp,
    int* process_id,
    jint rows,
    jint cols,
    jint cell_width,
    jint cell_height
) {
    int ptm = open("/dev/ptmx", O_RDWR | O_CLOEXEC);
    if (ptm < 0) {
        return throw_runtime_exception(env, "Cannot open /dev/ptmx");
    }

    char devname[64];
    if (grantpt(ptm) || unlockpt(ptm) || ptsname_r(ptm, devname, sizeof(devname))) {
        close(ptm);
        return throw_runtime_exception(env, "Cannot grant/unlock/get PTY slave name");
    }

    // Enable UTF-8 mode and disable flow control on the PTY
    struct termios tios;
    if (tcgetattr(ptm, &tios) == 0) {
        tios.c_iflag |= IUTF8;
        tios.c_iflag &= ~(IXON | IXOFF);
        tcsetattr(ptm, TCSANOW, &tios);
    }

    struct winsize sz = {
        .ws_row = (unsigned short)rows,
        .ws_col = (unsigned short)cols,
        .ws_xpixel = (unsigned short)(cols * cell_width),
        .ws_ypixel = (unsigned short)(rows * cell_height),
    };
    ioctl(ptm, TIOCSWINSZ, &sz);

    pid_t pid = fork();
    if (pid < 0) {
        close(ptm);
        return throw_runtime_exception(env, "fork() failed");
    }

    if (pid > 0) {
        *process_id = (int)pid;
        return ptm;
    }

    // ---- Child process ----
    sigset_t signals_to_unblock;
    sigfillset(&signals_to_unblock);
    sigprocmask(SIG_UNBLOCK, &signals_to_unblock, NULL);

    close(ptm);
    setsid();

    int pts = open(devname, O_RDWR);
    if (pts < 0) {
        _exit(1);
    }

    if (ioctl(pts, TIOCSCTTY, 0) < 0) {
        // Non-fatal on some kernels, keep going
    }

    dup2(pts, 0);
    dup2(pts, 1);
    dup2(pts, 2);
    if (pts > 2) {
        close(pts);
    }

    // Close all inherited file descriptors above stderr
    DIR* self_dir = opendir("/proc/self/fd");
    if (self_dir != NULL) {
        int dir_fd = dirfd(self_dir);
        struct dirent* entry;
        while ((entry = readdir(self_dir)) != NULL) {
            char* endptr = NULL;
            long fd = strtol(entry->d_name, &endptr, 10);
            if (endptr != entry->d_name && fd > 2 && fd != dir_fd) {
                close((int)fd);
            }
        }
        closedir(self_dir);
    }

    clearenv();
    if (envp != NULL) {
        for (; *envp != NULL; envp++) {
            putenv(*envp);
        }
    }

    if (cwd != NULL && chdir(cwd) != 0) {
        // Fallback to root if cwd is unavailable
        if (chdir("/") != 0) {
            // ignore
        }
    }

    execvp(cmd, argv);
    dprintf(2, "[EmbeddedTermux] execvp(%s) failed: %s\n", cmd, strerror(errno));
    _exit(127);
}

JNIEXPORT jint JNICALL
Java_dev_hackdaytiu_codeserver_termux_TermuxPty_createSubprocess(
    JNIEnv* env,
    jclass clazz,
    jstring cmd,
    jstring cwd,
    jobjectArray args,
    jobjectArray env_vars,
    jintArray process_id_array,
    jint rows,
    jint cols,
    jint cell_width,
    jint cell_height
) {
    UNUSED(clazz);

    jsize argc = args ? (*env)->GetArrayLength(env, args) : 0;
    char** argv = (char**)calloc((size_t)argc + 1, sizeof(char*));
    if (argv == NULL) {
        return throw_runtime_exception(env, "Out of memory allocating argv");
    }

    for (jsize i = 0; i < argc; i++) {
        jstring arg_j = (jstring)(*env)->GetObjectArrayElement(env, args, i);
        const char* arg_utf = (*env)->GetStringUTFChars(env, arg_j, NULL);
        argv[i] = strdup(arg_utf ? arg_utf : "");
        (*env)->ReleaseStringUTFChars(env, arg_j, arg_utf);
        (*env)->DeleteLocalRef(env, arg_j);
    }
    argv[argc] = NULL;

    jsize envc = env_vars ? (*env)->GetArrayLength(env, env_vars) : 0;
    char** envp = (char**)calloc((size_t)envc + 1, sizeof(char*));
    if (envp == NULL) {
        for (jsize i = 0; i < argc; i++) free(argv[i]);
        free(argv);
        return throw_runtime_exception(env, "Out of memory allocating envp");
    }

    for (jsize i = 0; i < envc; i++) {
        jstring env_j = (jstring)(*env)->GetObjectArrayElement(env, env_vars, i);
        const char* env_utf = (*env)->GetStringUTFChars(env, env_j, NULL);
        envp[i] = strdup(env_utf ? env_utf : "");
        (*env)->ReleaseStringUTFChars(env, env_j, env_utf);
        (*env)->DeleteLocalRef(env, env_j);
    }
    envp[envc] = NULL;

    const char* cmd_cwd = cwd ? (*env)->GetStringUTFChars(env, cwd, NULL) : NULL;
    const char* cmd_utf = (*env)->GetStringUTFChars(env, cmd, NULL);

    int proc_id = 0;
    int ptm = create_subprocess(
        env, cmd_utf, cmd_cwd, argv, envp, &proc_id, rows, cols, cell_width, cell_height
    );

    (*env)->ReleaseStringUTFChars(env, cmd, cmd_utf);
    if (cmd_cwd != NULL) {
        (*env)->ReleaseStringUTFChars(env, cwd, cmd_cwd);
    }

    for (jsize i = 0; i < argc; i++) free(argv[i]);
    free(argv);
    for (jsize i = 0; i < envc; i++) free(envp[i]);
    free(envp);

    if (ptm >= 0 && process_id_array != NULL) {
        jint pid_val = (jint)proc_id;
        (*env)->SetIntArrayRegion(env, process_id_array, 0, 1, &pid_val);
    }

    return ptm;
}

JNIEXPORT void JNICALL
Java_dev_hackdaytiu_codeserver_termux_TermuxPty_setPtyWindowSize(
    JNIEnv* env,
    jclass clazz,
    jint fd,
    jint rows,
    jint cols,
    jint cell_width,
    jint cell_height
) {
    UNUSED(env);
    UNUSED(clazz);
    struct winsize sz = {
        .ws_row = (unsigned short)(rows > 0 ? rows : 24),
        .ws_col = (unsigned short)(cols > 0 ? cols : 80),
        .ws_xpixel = (unsigned short)(cols * cell_width),
        .ws_ypixel = (unsigned short)(rows * cell_height),
    };
    ioctl(fd, TIOCSWINSZ, &sz);
}

JNIEXPORT jint JNICALL
Java_dev_hackdaytiu_codeserver_termux_TermuxPty_waitFor(
    JNIEnv* env,
    jclass clazz,
    jint pid
) {
    UNUSED(env);
    UNUSED(clazz);
    int status = 0;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) {
            return -1;
        }
    }
    if (WIFEXITED(status)) {
        return WEXITSTATUS(status);
    } else if (WIFSIGNALED(status)) {
        return -WTERMSIG(status);
    }
    return 0;
}

JNIEXPORT void JNICALL
Java_dev_hackdaytiu_codeserver_termux_TermuxPty_closeFd(
    JNIEnv* env,
    jclass clazz,
    jint fd
) {
    UNUSED(env);
    UNUSED(clazz);
    if (fd >= 0) {
        close(fd);
    }
}

JNIEXPORT jint JNICALL
Java_dev_hackdaytiu_codeserver_termux_TermuxPty_killPid(
    JNIEnv* env,
    jclass clazz,
    jint pid,
    jint signal_num
) {
    UNUSED(env);
    UNUSED(clazz);
    if (pid == 0) return -1;
    return kill(pid, signal_num);
}
