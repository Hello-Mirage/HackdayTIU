# CodeServer — Session Handoff (`HANDOFF.md`)

> Written for the next **Antigravity CLI (`agy`)** session.  
> Repo: `https://github.com/Hello-Mirage/HackdayTIU` (branch: `main`)  
> Built at **HackdayTIU** — literally **on a phone** using **Antigravity CLI (`agy`)** inside GitHub Codespaces.

---

## 1. Current State & Releases

| Release | Status | Highlights |
| --- | --- | --- |
| `v1.0.0` | **Published** (6m 43s) | Initial 4-step pine & saffron app, Kotlin `TermuxBridgeModule` (`startService`), GitHub repo picker + create repo |
| `v1.1.0` | **Published** (8m 51s) | Voice input (downloadable Whisper Small + `gemini-3.8-flash-tts`), headless Termux `PendingIntent` callbacks (`TermuxResultReceiver`) |
| `v1.2.0` | **Published** (8m 17s) | Built-in terminal modal: embedded Codespace IDE (`WebView`) + native `DirectSshModule` (`JSch 2.28.9` + `xterm.js`) |
| `v1.3.0` | **Published** (11m 43s, ~45.4 MB) | Cross-compiled `cli/cli` into `jniLibs/arm64-v8a/libgh.so`, `GhTunnelModule.kt`, `expo.useLegacyPackaging=true`, simplified beginner Step 2 |
| `v1.3.1` | **Building** (`run 50605894921`) | Added Agent Sign-In modal (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`), self-contained interactive Termux commands (`-t` TTY), Gradle retry in CI |

**Direct APK links:**
- Latest live right now (`v1.3.0`): `https://github.com/Hello-Mirage/HackdayTIU/releases/download/v1.3.0/CodeServer.apk`
- Compiling now (`v1.3.1`): `https://github.com/Hello-Mirage/HackdayTIU/actions/runs/50605894921`  
  *(Once green: `https://github.com/Hello-Mirage/HackdayTIU/releases/download/v1.3.1/CodeServer.apk`)*

**Note on Expo Go:** The temporary Metro ngrok tunnel (`exps://i22uzda-anonymous-8081.exp.direct`) only lives while this Codespace session is active. Use the compiled APK releases for real phone testing, or restart with `npx expo start --tunnel ngrok --clear` in the next session.

---

## 2. What Has Been Built

### Design Language (matched to `CodeServer.html`)
- Deep pine-green & saffron tokens in `src/theme/tokens.ts` (`#0e2425`, `#153234`, `#1c4144`, `#2a5558`, `#eaf1ea`, `#92b0aa`, `#f3b94d`, `#2a1d00`, `#86d9a4`).
- Fonts loaded via `expo-font`: **Bricolage Grotesque**, **Instrument Sans**, **JetBrains Mono**.
- Exact agent badges: Antigravity (`A`, `#1d4a63`/`#8fd3f4`), Claude Code (`C`, `#5a3a22`/`#f3b94d`), Codex CLI (`X`, `#1f4d3a`/`#86d9a4`).

### App Structure (4-Step Flow)
- **Step 1 — `src/screens/Step1Codespace.tsx` + `src/components/GitHubSheets.tsx` + `src/services/github.ts`**
  - Demo Mode + live GitHub REST API (Personal Access Token + optional OAuth Device Flow).
  - Switcher between `Codespaces` and searchable `Repos`.
  - Create a new GitHub repo (`auto_init: true`) + auto-launch Codespace with 3-attempt retry for `main` branch initialization timing.
- **Step 2 — `src/screens/Step2Termux.tsx`**
  - Simplified beginner UX: `Open Codespace` (embedded IDE WebView) and `Start SSH` (bundled `libgh.so` tunnel + `JSch` + `xterm.js` terminal).
  - Tucked `Advanced: External Termux bridge` with runtime permission button, App Settings button, F-Droid link, package one-liner, and manual SSH command.
- **Step 3 — `src/screens/Step3Agent.tsx` + `src/components/AgentSignInModal.tsx`**
  - Pick Antigravity CLI (`agy`), Claude Code (`claude`), Codex CLI (`codex`), or `Install all three`.
  - Official installers:
    - Antigravity CLI: `curl -fsSL https://antigravity.google/cli/install.sh | bash`
    - Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`
    - Codex CLI: `npm install -g @openai/codex`
  - `Sign in` / `Signed in` pills open `AgentSignInModal` (interactive terminal login + optional `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` stored locally and auto-exported on launch).
  - In `v1.3.1`, Step 3 install, Sign-In, and Step 4 prompts run in **interactive foreground Termux (`background = false`)** inside a persistent `codeserver` `tmux` session with `-t` TTY, and self-bootstrap `openssh`, `gh`, `git`, `curl`, `jq`, `tmux`, `nodejs-lts` if missing.
- **Step 4 — `src/screens/Step4Prompt.tsx` + `src/components/VoiceSettingsModal.tsx` + `src/services/voice.ts`**
  - Clean prompt box sending via `tmux send-keys` into the open agent shell over SSH, plus recent history + live output card.
  - **Voice settings** (mic icon in `StepHeader.tsx`):
    - **Offline Whisper Small**: downloadable `ggml-small.bin` / `ggml-small.en.bin` (~466 MB) from official `whisper.cpp` Hugging Face repo via `expo-file-system` `DownloadTask` (progress bar, cancel, delete).
    - **Gemini API + latest TTS**: voice recording (`expo-audio`) → `gemini-2.5-flash` STT, plus **`gemini-3.8-flash-tts`** / **`gemini-3.8-flash-lite-tts`** WAV read-back (`Kore`, `Puck`, `Zephyr`, `Charon`, `Aoede`, `Fenrir`).

### Native Android Modules (injected by `plugins/withTermuxPermission.js`)
- `plugins/termux-native/TermuxBridgeModule.kt` — `startService()` / `startForegroundService()` to `com.termux.app.RunCommandService`, `requestPermission()`, `openAppSettings()`, `openTermux()`, mutable `PendingIntent` result callback.
- `plugins/termux-native/TermuxResultReceiver.kt` — Exported `BroadcastReceiver` emitting `TermuxCommandResult` (`stdout`, `stderr`, `exitCode`, `err`, `errmsg`) back to JS.
- `plugins/termux-native/DirectSshModule.kt` — Native SSH PTY client using `com.github.mwiede:jsch:2.28.9` paired with `xterm.js` inside `src/components/BuiltInTerminalModal.tsx`.
- `plugins/termux-native/GhTunnelModule.kt` — Runs bundled `jniLibs/arm64-v8a/libgh.so` with `GH_TOKEN` (`expo.useLegacyPackaging=true` enabled in `gradle.properties`).
- `plugins/termux-native/TermuxBridgePackage.kt` — Registers all 3 native modules in `MainApplication.kt`.

### Landing Page & CI
- `landing/index.html` — Single self-contained mobile-friendly HTML page matching the deep pine & saffron design, with sticky bottom APK download bar and interactive 4-step phone mockup.
- `wrangler.jsonc` — Ready to connect straight to **Cloudflare Workers** Static Assets (`./landing`).
- `.github/workflows/android-apk.yml` — Triggered on `v*` tags; runs `tsc`, `expo prebuild`, cross-compiles `cli/cli` into `libgh.so`, runs `./gradlew assembleRelease` (with 1 automatic retry), and publishes `CodeServer.apk` to GitHub Releases.

---

## 3. What the User Is Doing Right Now (Phone Setup)
The user exited SSH to install **Termux from F-Droid**:
1. Uninstall Play Store Termux (if installed) and install **F-Droid Termux**: `https://f-droid.org/packages/com.termux/`
2. Open Termux once, then run:
   ```bash
   pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts
   mkdir -p ~/.termux && echo "allow-external-apps = true" >> ~/.termux/termux.properties
   termux-reload-settings
   gh auth login --web --scopes codespace,repo,read:org
   ```
3. Install **`CodeServer.apk`** (`v1.3.1` if run `50605894921` finished green, otherwise `v1.3.0`).
4. Android **Settings → Apps → CodeServer → Permissions** → enable **Run commands in Termux environment**.

---

## 4. Recommended Next Steps for Next `agy` Session

1. **Confirm `v1.3.1` release succeeded:**
   ```bash
   gh run view 50605894921 --repo Hello-Mirage/HackdayTIU
   gh release view v1.3.1 --repo Hello-Mirage/HackdayTIU
   ```
   *(If `v1.3.1` failed, inspect `--log-failed` and re-tag `v1.3.2`.)*
2. **Test end-to-end on the real phone with F-Droid Termux installed:**
   - Verify Step 1 live GitHub sync → Repo picker → Create repo.
   - Verify Step 3 `Install and open <agent>` launches Termux foreground TTY, installs `agy`/`claude`/`codex` in the Codespace, and prompts sign-in cleanly.
   - Verify Step 4 prompt sends into the live `codeserver` `tmux` session.
   - Verify Voice mic + `gemini-3.8-flash-tts` playback.
   - Verify `GhTunnelModule` (`libgh.so`) runs on arm64 Android (`adb logcat` or an inline debug check button if needed).
3. **Polish items (not yet done):**
   - **Real on-device Whisper Small inference:** Right now Whisper Small downloads/manages `ggml-small*.bin` cleanly, but in-app transcription requires a native binding (`whisper.rn`) or passing the file path to Termux `whisper.cpp`.
   - **OAuth Device Flow default Client ID:** Currently asks user to supply their own OAuth App Client ID; registering a dedicated public GitHub OAuth App with Device Flow enabled will make 1-tap GitHub login effortless for new users.
   - **Verify Cloudflare Workers deploy:** Connect `Hello-Mirage/HackdayTIU` in Cloudflare Dashboard (leave build command blank — `wrangler.jsonc` serves `./landing`).
   - **Remove unused `termux/setup-agents.sh` or sync it** with any changes to `src/services/termux.ts`.
   - **Optional:** Update GitHub Actions `setup-java@v4` → `v5` (minor deprecation warning in logs).

---

## 5. Quick Verification Commands

```bash
npx tsc --noEmit
bash -n termux/codeserver-bridge.sh && bash -n termux/setup-agents.sh
EXPO_NO_TELEMETRY=1 npx expo export --platform android --output-dir /tmp/cs-check && rm -rf /tmp/cs-check
```

Remember the user preference: **after every finished change in a session, verify, commit, and push to `origin main`.**
