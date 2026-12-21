# SuperMux Code

> **4-step mobile launcher: GitHub Codespace → Embedded Termux → AI Agent → Live Prompt Relay.**

**Live Link:** [https://hackdaytiu.terminalabs.workers.dev](https://hackdaytiu.terminalabs.workers.dev)

[![Winner HackdayTIU](https://img.shields.io/badge/Winner-HackdayTIU-F3B94D?style=for-the-badge)](https://github.com/Hello-Mirage/HackdayTIU)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-hackdaytiu.terminalabs.workers.dev-38BDF8?style=for-the-badge)](https://hackdaytiu.terminalabs.workers.dev)
[![Made on a Phone](https://img.shields.io/badge/Made%20on-A%20Phone-34D399?style=for-the-badge)](#the-story-literally-made-on-a-phone)
[![Coded with Antigravity CLI](https://img.shields.io/badge/Coded%20with-Antigravity%20CLI%20(agy)-A78BFA?style=for-the-badge)](https://antigravity.google/cli)

---

## The Story (Literally Made on a Phone)

My laptop got stolen right around **HackdayTIU**, so I built this hackathon project **entirely from a phone** — and **won HackdayTIU**.

Many developers and students only have a phone, can't pay for cloud IDEs like Replit, and need a **free / mostly free cloud coding platform**. **GitHub Codespaces** gives you full Linux cloud machines — **but setting up SSH via Termux is painful**.

**SuperMux Code** turns that entire setup into **4 clean taps**, packs a **real embedded Termux runtime** inside the APK, and was **coded using Antigravity CLI (`agy`)** right inside GitHub Codespaces on a phone.

---

## The 4-Step Flow

1. **Step 1 — Start a GitHub Codespace**
   - Connect GitHub directly via **Personal Access Token** or **OAuth Device Flow** (8-character browser login code).
   - Switch between **Codespaces** and **Repos** (searchable list of all your GitHub repos) to pick whichever repo you want to work on.
   - Tap **`+`** to **create a brand new GitHub repository** (public/private, auto-initialized `main` branch) and spin up a Codespace on it immediately.
2. **Step 2 — Connect Built-in Terminal**
   - Minimal 2-row card: **GitHub** + **Built-in Terminal** with one primary **`Set up & Connect`** button.
   - Extracts the bundled official Termux rootfs (`bootstrap-aarch64.zip`) once inside the app, spawns a real POSIX PTY (`libtermux.so`), and connects SSH to your Codespace inside a persistent **`tmux` session (`codeserver`)** — **no separate Termux install needed**.
   - Option to **Open Web IDE instead** right inside the app, with manual SSH / custom SSH host / fallback commands tucked under **Advanced options**.
3. **Step 3 — Pick Your Agent**
   - Pick **Antigravity CLI (`agy`)**, **Claude Code (`claude`)**, or **Codex CLI (`codex`)** — or install all three.
   - Installs automatically inside your Codespace over SSH and launches its interactive shell:
     - **Antigravity CLI:** `curl -fsSL https://antigravity.google/cli/install.sh | bash`
     - **Claude Code:** `curl -fsSL https://claude.ai/install.sh | bash`
     - **Codex CLI:** `npm install -g @openai/codex`
4. **Step 4 — Prompt Studio + Voice**
   - A clean, centered text box where you simply **tell your agent what to build**.
   - Sends prompts straight into the open agent shell (`tmux send-keys`) inside your GitHub Codespace.
   - Tap the **Mic** icon to configure:
     - **Offline Whisper Small** — downloadable `ggml-small.bin` / `ggml-small.en.bin` (~466 MB) with live progress bar, cancel, and delete support.
     - **Gemini API + Latest Gemini TTS** — cloud voice transcription (`gemini-2.5-flash`) and expressive WAV read-back using **`gemini-3.8-flash-tts`** or **`gemini-3.8-flash-lite-tts`** (voices: `Kore`, `Puck`, `Zephyr`, `Charon`, `Aoede`, `Fenrir`).

---

## Embedded Headless Termux Runtime (`v1.4+`)

Unlike clipboard wrappers or external IPC bridges that require installing F-Droid Termux separately, **SuperMux Code** embeds a real Termux runtime directly inside the APK:

- **`libtermux.so` (POSIX PTY engine):** Compiled via CMake/NDK from [termux.c](plugins/termux-native/jni/termux.c) — opens `/dev/ptmx`, forks `bash`, handles window resizing, and streams I/O straight to `xterm.js`.
- **`bootstrap-aarch64.zip`:** Downloaded from official `termux/termux-packages` GitHub Releases during CI and extracted on first launch by [EmbeddedTermuxModule.kt](plugins/termux-native/EmbeddedTermuxModule.kt) (with `SYMLINKS.txt` and executable permissions).
- **`libgh.so` (Bundled GitHub CLI):** Cross-compiled from `cli/cli` for Android `arm64-v8a` and loaded via [GhTunnelModule.kt](plugins/termux-native/GhTunnelModule.kt) (`useLegacyPackaging = true`).
- **Native Termux identity:** Uses package `com.termux` and `targetSdkVersion = 28` so `pkg install`, `openssh`, `gh`, `tmux`, `nodejs-lts`, and agent CLIs execute natively.
- **Built-in Terminal Modal:** 3 tabs right inside the app — **Termux** (embedded PTY + `xterm.js` + mobile extra keys), **Web IDE** (embedded Codespace `WebView`), and **SSH** (`JSch 2.28.9` custom host client).

---

## Project Structure

```
HackdayTIU/
├── App.tsx                                 # Clean 4-step guided flow
├── app.json                                # Expo config (SuperMux Code, com.termux)
├── .github/workflows/android-apk.yml       # CI: fetches bootstrap, compiles libgh.so & APK
├── plugins/
│   ├── withTermuxPermission.js             # Expo plugin: CMake, targetSdk 28, native modules
│   └── termux-native/
│       ├── jni/
│       │   ├── termux.c                    # POSIX PTY engine (libtermux.so)
│       │   └── CMakeLists.txt              # NDK build config (16 KB page aligned)
│       ├── TermuxPty.kt                    # JNI wrapper for libtermux.so
│       ├── EmbeddedTermuxModule.kt         # Bootstrap extractor, PTY & headless runner
│       ├── GhTunnelModule.kt               # Runs bundled libgh.so
│       ├── DirectSshModule.kt              # Native JSch SSH PTY client
│       ├── TermuxBridgeModule.kt           # Optional external Termux IPC fallback
│       ├── TermuxResultReceiver.kt         # Broadcast receiver for external bridge
│       └── TermuxBridgePackage.kt          # Registers all native modules
├── termux/
│   ├── codeserver-bridge.sh                # Standalone tmux SSH helper CLI
│   └── setup-agents.sh                     # Standalone installer for agy, claude, codex
├── landing/index.html                      # Single-file landing page (Cloudflare Workers)
└── src/
    ├── theme/tokens.ts                     # Deep pine-green & saffron design tokens
    ├── types/index.ts                      # Flow & bridge types
    ├── data/catalog.ts                     # Agents, demo Codespaces, quick prompts
    ├── services/
    │   ├── embeddedTermux.ts               # JS wrapper for EmbeddedTermux native module
    │   ├── ghEmbedded.ts                   # JS wrapper for GhTunnel (libgh.so)
    │   ├── directSsh.ts                    # JS wrapper for DirectSsh (JSch)
    │   ├── github.ts                       # GitHub Codespaces & Repos REST API
    │   ├── termux.ts                       # Shell command builders + fallback bridge
    │   ├── voice.ts                        # Whisper Small download + Gemini STT/TTS
    │   └── storage.ts                      # AsyncStorage persistence
    ├── components/
    │   ├── StepHeader.tsx                  # 4-bar top stepper (Space • Termux • Agent • Prompt)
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
        └── Step4Prompt.tsx                 # Centered live prompt box → agent shell
```

---

## Install (Android)

1. Download the latest APK from [GitHub Releases](https://github.com/Hello-Mirage/HackdayTIU/releases/latest) (`CodeServer.apk`).
2. **Uninstall F-Droid Termux first** if you have it installed (SuperMux Code uses package `com.termux` to bundle the native Termux environment).
3. Install the APK, open **SuperMux Code**, connect GitHub in **Step 1**, and tap **Set up & Connect** in **Step 2**.

---

## Run & Build

### Preview UI in Browser / Expo Go
```bash
npm ci
npx expo start --web
```
*(In web/Expo Go preview, native modules gracefully fall back to the preview banner and clipboard copy.)*

### Build Native Android APK
Builds automatically in GitHub Actions on any `v*` tag push (or manual `workflow_dispatch`):
```bash
npx tsc --noEmit
npx expo prebuild --platform android --clean
```
*(Requires Android SDK/NDK, CMake, JDK 21, and Go for `libgh.so` — configured in [android-apk.yml](.github/workflows/android-apk.yml).)*

### Deploy Landing Page (Cloudflare Workers)
The standalone landing page lives at [landing/index.html](landing/index.html) with [wrangler.jsonc](wrangler.jsonc):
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
