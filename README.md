# SuperMux Code

> **4-step mobile launcher: GitHub Codespace → Termux SSH Bridge → AI Agent → Live Prompt Relay.**

**Live Link:** [https://hackdaytiu.terminalabs.workers.dev](https://hackdaytiu.terminalabs.workers.dev)

[![Winner HackdayTIU](https://img.shields.io/badge/Winner-HackdayTIU-F3B94D?style=for-the-badge)](https://github.com/Hello-Mirage/HackdayTIU)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-hackdaytiu.terminalabs.workers.dev-38BDF8?style=for-the-badge)](https://hackdaytiu.terminalabs.workers.dev)
[![Made on a Phone](https://img.shields.io/badge/Made%20on-A%20Phone-34D399?style=for-the-badge)](#the-story-literally-made-on-a-phone)
[![Coded with Antigravity CLI](https://img.shields.io/badge/Coded%20with-Antigravity%20CLI%20(agy)-A78BFA?style=for-the-badge)](https://antigravity.google/cli)

---

## The Story (Literally Made on a Phone)

My laptop got stolen right around **HackdayTIU**, so I built this hackathon project **entirely from a phone**.

Many developers and students only have a phone, can't pay for cloud IDEs like Replit, and need a **free / mostly free cloud coding platform**. **GitHub Codespaces** gives you full Linux cloud machines — **but setting up SSH via Termux is painful**.

**SuperMux Code** turns that entire setup into **4 clean taps**, and it was **coded using Antigravity CLI (`agy`)** right inside GitHub Codespaces on a phone.

---

## The 4-Step Flow

1. **Step 1 — Start a GitHub Codespace**
   - Connect GitHub directly via **Personal Access Token** or **OAuth Device Flow** (8-character browser login code).
   - Switch between **Codespaces** and **Repos** (searchable list of all your GitHub repos) to pick whichever repo you want to work on.
   - Tap **`+`** to **create a brand new GitHub repository** (public/private, auto-initialized `main` branch) and optionally spin up a Codespace on it immediately!
2. **Step 2 — Connect Termux Bridge**
   - Detects whether **Termux** (`com.termux`) and `com.termux.permission.RUN_COMMAND` are ready via our **real Kotlin native module** (`TermuxBridgeModule.kt`).
   - If not installed or set up yet, offers one-tap install (F-Droid) and auto-bootstrap (`openssh`, `gh`, `tmux`, `nodejs-lts`, `allow-external-apps = true`).
   - Connects SSH to the selected Codespace inside a persistent **`tmux` session (`codeserver`)**.
3. **Step 3 — Install Your Favourite Agent**
   - Pick **Antigravity CLI (`agy`)**, **Claude Code (`claude`)**, or **Codex CLI (`codex`)** (or install all 3).
   - Installs directly inside your Codespace over SSH and launches its interactive shell inside the `codeserver` tmux session:
     - **Antigravity CLI:** `curl -fsSL https://antigravity.google/cli/install.sh | bash`
     - **Claude Code:** `curl -fsSL https://claude.ai/install.sh | bash`
     - **Codex CLI:** `npm install -g @openai/codex`
4. **Step 4 — Prompt Studio + Voice**
   - A clean, centered text box where you simply **tell your agent what to build**.
   - Sends the prompt straight through **Termux Bridge → open agent shell (`tmux send-keys`) → GitHub Codespace via SSH**!
   - Tap the **Mic** icon (or the mic settings button in the top bar) to configure:
     - **Offline Whisper Small** — downloadable `ggml-small.bin` / `ggml-small.en.bin` (~466 MB) with live progress bar, cancel, and delete support.
     - **Gemini API + Latest Gemini TTS** — cloud voice transcription (`gemini-2.5-flash`) and expressive WAV read-back using **`gemini-3.8-flash-tts`** or **`gemini-3.8-flash-lite-tts`** (voices: `Kore`, `Puck`, `Zephyr`, `Charon`, `Aoede`, `Fenrir`).

---

## Real Native Android Termux Bridge

Unlike generic clipboard-only wrappers, CodeServer includes a real **Expo Config Plugin** (`plugins/withTermuxPermission.js`) + **Kotlin Native Module** (`plugins/termux-native/TermuxBridgeModule.kt`):

- Adds `com.termux.permission.RUN_COMMAND`, `<queries><package android:name="com.termux" /></queries>`, and registers **`TermuxResultReceiver`** in `AndroidManifest.xml`.
- Copies `TermuxBridgeModule.kt`, `TermuxBridgePackage.kt`, and `TermuxResultReceiver.kt` and registers `TermuxBridgePackage()` in `MainApplication.kt` automatically during `npx expo prebuild`.
- Dispatches commands **headlessly in the background** (`RUN_COMMAND_BACKGROUND=true`) using Android **`startForegroundService()`** targeting `com.termux.app.RunCommandService`, and streams real `stdout`, `stderr`, and `exitCode` back into CodeServer via a mutable `PendingIntent`!
- Includes a one-tap **runtime permission request** (`requestPermission()`) + **App settings** shortcut.

## Built-in In-App Terminal & Bundled `gh` CLI (No Termux Required!)

CodeServer **`v1.3.0`** cross-compiles the official **GitHub CLI (`cli/cli`)** into `jniLibs/arm64-v8a/libgh.so` right inside GitHub Actions and loads it via **`GhTunnelModule.kt`** (with `useLegacyPackaging = true` so Android 10+ allows executing it from `nativeLibraryDir`, authenticated via `GH_TOKEN` — zero `gh auth login`, zero Termux!).

Tap the **Terminal** icon in the top bar (or the card in Step 2) to open a live terminal **directly inside CodeServer**:
- **Open Codespace (`WebView`)** — Opens your GitHub Codespace `web_url` (full VS Code + integrated terminal) or any `ttyd` URL right inside the app — zero external apps.
- **Start SSH (`GhTunnelModule.kt` + `DirectSshModule.kt` + `JSch 2.28.9` + `xterm.js`)** — Real interactive ANSI PTY shell inside the app with mobile extra keys (`ESC`, `CTRL`, `TAB`, arrows, `PASTE`, `+ agy`, `+ claude`, `+ codex`).
- Gracefully falls back to clipboard + Open Termux drawer inside **Expo Go** or **Web preview**.

---

## Project Structure

```
HackdayTIU/
├── App.tsx                                 # Clean 4-step guided flow
├── app.json                                # Expo config + Termux native plugin
├── plugins/
│   ├── withTermuxPermission.js             # Injects manifest permission & native module
│   └── termux-native/
│       ├── TermuxBridgeModule.kt           # Real startService() bridge to Termux
│       └── TermuxBridgePackage.kt          # ReactPackage registration
├── termux/
│   ├── codeserver-bridge.sh                # One-command Termux + tmux SSH helper CLI
│   └── setup-agents.sh                     # Standalone installer for agy, claude, codex
└── src/
    ├── theme/tokens.ts                     # Deep pine-green & saffron tokens (from CodeServer.html)
    ├── types/index.ts                      # Flow & bridge types
    ├── data/catalog.ts                     # Agents, demo Codespaces, quick prompts
    ├── services/
    │   ├── github.ts                       # Real GitHub Codespaces REST API
    │   ├── termux.ts                       # Native bridge + tmux SSH relay commands
    │   └── storage.ts                      # AsyncStorage persistence
    ├── components/
    │   ├── StepHeader.tsx                  # 4-bar top stepper (Space • Termux • Agent • Prompt)
    │   ├── Toast.tsx                       # Floating ivory toast feedback
    │   └── PayloadDrawer.tsx               # Command inspection & Open Termux sheet
    └── screens/
        ├── Step1Codespace.tsx              # Start / pick GitHub Codespace
        ├── Step2Termux.tsx                 # Connect Termux bridge & SSH tunnel
        ├── Step3Agent.tsx                  # Install Antigravity, Claude Code, or Codex
        └── Step4Prompt.tsx                 # Centered live prompt box → agent shell
```

---

## Run & Build

### Preview in Expo Go (instant)
```bash
npm install
npx expo start --tunnel ngrok
```
*(In Expo Go, commands auto-copy to clipboard with a quick Open Termux sheet.)*

### Build Native Android APK (direct `startService` Termux bridge)
```bash
npx expo prebuild --platform android
npx expo run:android
```

### Termux Companion Setup (one time)
Install **Termux** from [F-Droid](https://f-droid.org/packages/com.termux/) (not Play Store), then run:
```bash
bash termux/codeserver-bridge.sh
gh auth login --web --scopes codespace,read:org,repo
```

---

### Deploy Landing Page (Cloudflare Workers)
The standalone single-file landing page lives at `landing/index.html` with a ready-to-use `wrangler.jsonc`:
1. In the **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**, select `Hello-Mirage/HackdayTIU`.
2. Leave build command blank — `wrangler.jsonc` serves `./landing` directly as static assets!
3. Or deploy from the CLI:
   ```bash
   npx wrangler deploy
   ```

---

## Credits

- **Built at:** HackdayTIU
- **Built on:** Literally a phone (after a stolen laptop)
- **Coded with:** [Antigravity CLI (`agy`)](https://antigravity.google/cli) inside GitHub Codespaces
- **Supported Agents:** [Antigravity CLI](https://antigravity.google/cli) • [Claude Code](https://docs.anthropic.com/en/docs/claude-code) • [Codex CLI](https://github.com/openai/codex)
