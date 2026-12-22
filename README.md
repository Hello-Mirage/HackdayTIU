# SuperMux Code

> **GitHub Codespaces + native Termux built right inside the app + AI coding agents — in 4 taps on Android.**

[![Winner HackdayTIU](https://img.shields.io/badge/Winner-HackdayTIU-F3B94D?style=for-the-badge)](https://github.com/Hello-Mirage/HackdayTIU)
[![Native Termux Built In](https://img.shields.io/badge/Native%20Termux-Built%20Inside-86D9A4?style=for-the-badge)](#native-termux-built-inside)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-hackdaytiu.terminalabs.workers.dev-38BDF8?style=for-the-badge)](https://hackdaytiu.terminalabs.workers.dev)
[![Made on a Phone](https://img.shields.io/badge/Made%20on-A%20Phone-34D399?style=for-the-badge)](#the-story)
[![Coded with Antigravity CLI](https://img.shields.io/badge/Coded%20with-Antigravity%20CLI%20(agy)-A78BFA?style=for-the-badge)](https://antigravity.google/cli)

**SuperMux Code (`v1.4.1`)** has **native Termux built directly inside the APK** — no separate Termux install, no `allow-external-apps` hacks, no external IPC permissions. Install one app, sign into GitHub, tap once to open a live Codespace SSH session inside the built-in Termux shell, and run **Antigravity CLI (`agy`)**, **Claude Code (`claude`)**, or **Codex CLI (`codex`)** straight from your phone.

**Live Website:** [https://hackdaytiu.terminalabs.workers.dev](https://hackdaytiu.terminalabs.workers.dev)  
**Latest Release:** [GitHub Releases (`v1.5.8`)](https://github.com/Hello-Mirage/HackdayTIU/releases/latest)

## Demo Trailer

<video src="https://raw.githubusercontent.com/Hello-Mirage/HackdayTIU/main/trailer/supermux-code-trailer.mp4" controls width="100%"></video>

*(If your viewer doesn't play inline video: [watch or download trailer/supermux-code-trailer.mp4](https://github.com/Hello-Mirage/HackdayTIU/raw/main/trailer/supermux-code-trailer.mp4) — 40s · 1080p · voiceover)*

---

## Native Termux Built Inside

Unlike wrappers that rely on an external F-Droid Termux app over `RUN_COMMAND` intents, **SuperMux Code *is* a native Termux runtime** with a guided React Native UI on top:

| Layer | What's Bundled | Where |
| --- | --- | --- |
| **Native Termux Identity** | Package `com.termux` + `targetSdkVersion = 28` so Android allows direct `execve()` inside app storage (`pkg`, `openssh`, `gh`, `tmux`, `node` all work natively) | [app.json](app.json), [withTermuxPermission.js](plugins/withTermuxPermission.js) |
| **Termux Rootfs (`bootstrap-aarch64.zip`)** | Official `termux/termux-packages` `arm64-v8a` bootstrap fetched during CI and extracted on first run (preserving `SYMLINKS.txt` and executable permissions) | [android-apk.yml](.github/workflows/android-apk.yml), [EmbeddedTermuxModule.kt](plugins/termux-native/EmbeddedTermuxModule.kt) |
| **POSIX PTY Engine (`libtermux.so`)** | Real `/dev/ptmx` C/JNI engine compiled with CMake/NDK (16 KB page aligned) streaming live stdin/stdout/stderr to `xterm.js` | [termux.c](plugins/termux-native/jni/termux.c), [TermuxPty.kt](plugins/termux-native/TermuxPty.kt) |
| **Headless Runner** | Runs shell commands directly inside embedded `bash -lc` and returns `{ exitCode, stdout, stderr, timedOut }` to JS | [EmbeddedTermuxModule.kt](plugins/termux-native/EmbeddedTermuxModule.kt), [embeddedTermux.ts](src/services/embeddedTermux.ts) |
| **Bundled GitHub CLI (`libgh.so`)** | Official `cli/cli` cross-compiled for Android `arm64-v8a` and executed from `nativeLibraryDir` (`useLegacyPackaging = true`) | [GhTunnelModule.kt](plugins/termux-native/GhTunnelModule.kt) |
| **In-App Terminal Modal** | 3 tabs inside the app: **Termux** (native embedded PTY + `xterm.js` + mobile extra keys), **Web IDE** (Codespace `WebView`), and **SSH** (`JSch 2.28.9` custom host client) | [BuiltInTerminalModal.tsx](src/components/BuiltInTerminalModal.tsx) |

---

## The 4-Step Flow

1. **Step 1 — Space**
   - Connect GitHub via **Personal Access Token** or **OAuth Device Flow**.
   - Browse **Codespaces** or searchable **Repos**, or tap **`+`** to create a new GitHub repo (auto-initialized with `main`) and spin up a Codespace immediately.
2. **Step 2 — Termux (Simplified 1-Tap Setup)**
   - One clean card with just **GitHub** + **Built-in Terminal** and a single **`Set up & Connect`** button.
   - Extracts the bundled Termux bootstrap once inside the app, starts the native PTY shell, and connects SSH into your Codespace inside a persistent **`tmux` session (`codeserver`)**.
   - Prefer the browser editor? Tap **Open Web IDE instead**. Manual SSH, package install commands, and custom SSH host live under collapsed **Advanced options**.
3. **Step 3 — Agent**
   - Pick **Antigravity CLI (`agy`)**, **Claude Code (`claude`)**, or **Codex CLI (`codex`)** — or install all three.
   - Everything heavy installs and runs **inside the GitHub Codespace after SSH**, keeping the phone fast and light:
     - Antigravity CLI: `curl -fsSL https://antigravity.google/cli/install.sh | bash`
     - Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`
     - Codex CLI: `npm install -g @openai/codex`
4. **Step 4 — Prompt + Voice**
   - Send prompts directly into the live agent shell via `tmux send-keys`.
   - Tap the **Mic** icon to configure:
     - **Offline Whisper Small:** Download & manage `ggml-small.bin` / `ggml-small.en.bin` on-device (live progress, cancel, delete).
     - **Gemini API + TTS:** Cloud speech-to-text (`gemini-2.5-flash`) and read-back with **`gemini-3.8-flash-tts`** / **`gemini-3.8-flash-lite-tts`** (`Kore`, `Puck`, `Zephyr`, `Charon`, `Aoede`, `Fenrir`).

> **Note:** On-device Whisper Small inference currently downloads/manages the `ggml-small*.bin` weights; live voice transcription inside the app uses Gemini API (`gemini-2.5-flash`).

---

## Install on Android

1. Download the latest APK (`CodeServer.apk`) from [GitHub Releases](https://github.com/Hello-Mirage/HackdayTIU/releases/latest) *(requires `arm64-v8a` Android device)*.
2. **Uninstall F-Droid Termux first** if installed — SuperMux Code uses package `com.termux` so native Termux packages execute inside the app.
3. Install the APK, open **SuperMux Code**, connect GitHub in **Step 1**, and tap **Set up & Connect** in **Step 2**.

*(Since it uses `targetSdkVersion = 28` for native Termux binary execution, it is distributed via GitHub Releases rather than the Play Store — the same approach used by F-Droid Termux.)*

---

## The Story

My laptop got stolen right around **HackdayTIU**, so I built this project **entirely from a phone** — and **won HackdayTIU**.

Many developers and students only have a phone and can't pay for cloud IDEs like Replit. **GitHub Codespaces** gives you full Linux cloud machines, and **SuperMux Code** removes the painful SSH/Termux setup by shipping **native Termux built directly inside the app**. The entire app was coded using **Antigravity CLI (`agy`)** inside GitHub Codespaces on a phone.

---

## Tech Stack & Project Structure

- **App:** Expo SDK 58 · React Native `0.88.2` · React `19.3.0` · TypeScript `6`
- **Native Android:** Kotlin modules · C/JNI (`libtermux.so`) · CMake/NDK · `mwiede/jsch:2.28.9` · cross-compiled Go `libgh.so`
- **Landing Page:** Single-file HTML/CSS/JS deployed via Cloudflare Workers Static Assets (`./landing`)

```
HackdayTIU/
├── App.tsx                                 # 4-step guided flow & embedded Termux routing
├── app.json                                # Expo config (name: "SuperMux Code", package: "com.termux")
├── wrangler.jsonc                          # Cloudflare Workers config serving ./landing
├── .github/workflows/android-apk.yml       # CI: bootstrap-aarch64.zip + libgh.so + Gradle APK
├── landing/index.html                      # Interactive landing page
├── plugins/
│   ├── withTermuxPermission.js             # Config plugin: CMake, targetSdk 28, lint, native copy
│   └── termux-native/
│       ├── jni/
│       │   ├── termux.c                    # POSIX PTY engine (libtermux.so)
│       │   └── CMakeLists.txt              # NDK build (16 KB page aligned)
│       ├── TermuxPty.kt                    # JNI bridge for libtermux.so
│       ├── EmbeddedTermuxModule.kt         # Rootfs extractor, PTY sessions & headless runner
│       ├── GhTunnelModule.kt               # Runs bundled libgh.so
│       ├── DirectSshModule.kt              # Native JSch SSH PTY client
│       ├── TermuxBridgeModule.kt           # Optional external Termux IPC fallback
│       ├── TermuxResultReceiver.kt         # Broadcast receiver for external fallback
│       └── TermuxBridgePackage.kt          # Registers all 4 native modules
├── termux/
│   ├── codeserver-bridge.sh                # Standalone tmux SSH helper script
│   └── setup-agents.sh                     # Standalone installer for agy, claude, codex
└── src/
    ├── theme/tokens.ts                     # Deep pine-green & saffron design tokens
    ├── types/index.ts                      # Flow & bridge types
    ├── data/catalog.ts                     # Agents, demo Codespaces, quick prompts
    ├── services/
    │   ├── embeddedTermux.ts               # Typed JS wrapper for EmbeddedTermux
    │   ├── ghEmbedded.ts                   # Typed JS wrapper for GhTunnel (libgh.so)
    │   ├── directSsh.ts                    # Typed JS wrapper for DirectSsh (JSch)
    │   ├── github.ts                       # GitHub Codespaces & Repos REST API
    │   ├── termux.ts                       # Base64-safe shell builders + fallback bridge
    │   ├── voice.ts                        # Whisper Small downloader + Gemini STT/TTS
    │   └── storage.ts                      # AsyncStorage persistence
    ├── components/
    │   ├── StepHeader.tsx                  # Top stepper (Space • Termux • Agent • Prompt)
    │   ├── BuiltInTerminalModal.tsx        # Termux / Web IDE / SSH modal (xterm.js)
    │   ├── AgentSignInModal.tsx            # Interactive agent login & API keys
    │   ├── VoiceSettingsModal.tsx          # Whisper Small & Gemini 3.8 TTS settings
    │   ├── GitHubSheets.tsx                # Connect GitHub & Create Repo sheets
    │   ├── PayloadDrawer.tsx               # Command inspection & copy sheet
    │   └── Toast.tsx                       # Floating toast feedback
    └── screens/
        ├── Step1Codespace.tsx              # Start / pick GitHub Codespace or Repo
        ├── Step2Termux.tsx                 # Simplified 2-row built-in terminal setup
        ├── Step3Agent.tsx                  # Pick Antigravity, Claude Code, or Codex
        └── Step4Prompt.tsx                 # Prompt studio → live agent shell
```

---

## Run & Build

### Preview UI on PC (Web / Expo Go)
```bash
npm ci
npx expo start --web
```
*(In browser or Expo Go preview, the UI works fully and native Termux displays a preview fallback banner.)*

### Build Native Android APK
Push a `v*` tag (or trigger `workflow_dispatch` in GitHub Actions) to run [android-apk.yml](.github/workflows/android-apk.yml), which automatically:
1. Runs `npx tsc --noEmit` and `npx expo prebuild --platform android --clean`.
2. Downloads the latest official `bootstrap-aarch64.zip` from `termux/termux-packages`.
3. Cross-compiles `cli/cli` into `jniLibs/arm64-v8a/libgh.so`.
4. Compiles `libtermux.so` via CMake/NDK and assembles the release APK.

*(To build locally on Windows/macOS/Linux, you need Android SDK/NDK, CMake, **JDK 21**, and Go.)*

### Deploy Landing Page
```bash
npx wrangler deploy
```

---

## Credits

- **Winner:** HackdayTIU
- **Built on:** Literally a phone (after a stolen laptop)
- **Coded with:** [Antigravity CLI (`agy`)](https://antigravity.google/cli) inside GitHub Codespaces
- **Powered by:** [Termux](https://github.com/termux/termux-packages) • [GitHub CLI](https://github.com/cli/cli) • [JSch](https://github.com/mwiede/jsch) • [xterm.js](https://xtermjs.org)
- **Supported Agents:** [Antigravity CLI](https://antigravity.google/cli) • [Claude Code](https://docs.anthropic.com/en/docs/claude-code) • [Codex CLI](https://github.com/openai/codex)

---

## License

Licensed under the [MIT License](LICENSE).
