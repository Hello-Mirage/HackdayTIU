#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# CodeServer — Termux Bridge & SSH Agent Relay
# Connects Termux -> GitHub Codespace SSH -> Live tmux agent shell (agy/claude/codex)
# Built at HackdayTIU on a phone using Antigravity CLI (agy)
# ==============================================================================
set -euo pipefail

GREEN='\033[0;32m'
CYAN='\033[0;36m'
AMBER='\033[0;33m'
NC='\033[0m'

SESSION_NAME="codeserver"

echo -e "${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║   CodeServer • Termux Bridge Bootstrapper    ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════════╝${NC}"

echo -e "\n${AMBER}[1/5] Installing core packages (openssh, gh, tmux, nodejs)...${NC}"
pkg update -y
pkg install -y openssh gh git curl jq tmux nodejs-lts termux-api

echo -e "\n${AMBER}[2/5] Enabling Termux RUN_COMMAND bridge for CodeServer...${NC}"
mkdir -p "$HOME/.termux"
PROPS="$HOME/.termux/termux.properties"
touch "$PROPS"
if grep -q '^allow-external-apps' "$PROPS"; then
  sed -i 's/^allow-external-apps.*/allow-external-apps = true/' "$PROPS"
else
  echo "allow-external-apps = true" >> "$PROPS"
fi

echo -e "\n${AMBER}[3/5] Ensuring Ed25519 SSH key exists...${NC}"
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
if [ ! -f "$HOME/.ssh/id_ed25519" ]; then
  ssh-keygen -t ed25519 -N "" -f "$HOME/.ssh/id_ed25519" -C "codeserver-termux"
  echo -e "${GREEN}Generated ~/.ssh/id_ed25519${NC}"
else
  echo -e "${GREEN}Using existing ~/.ssh/id_ed25519${NC}"
fi

echo -e "\n${AMBER}[4/5] Installing 'codeserver' live-session helper CLI...${NC}"
mkdir -p "$HOME/.local/bin"
cat <<'EOF' > "$HOME/.local/bin/codeserver"
#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

SESSION="codeserver"
STATE_FILE="$HOME/.codeserver_active_cs"
ACTION="${1:-help}"
shift || true

save_cs() {
  if [ -n "${1:-}" ]; then
    printf "%s" "$1" > "$STATE_FILE"
  fi
}

get_cs() {
  if [ -n "${1:-}" ]; then
    printf "%s" "$1"
  elif [ -f "$STATE_FILE" ]; then
    cat "$STATE_FILE"
  else
    echo ""
  fi
}

case "$ACTION" in
  connect)
    CS="$(get_cs "${1:-}")"
    if [ -z "$CS" ]; then
      echo "Usage: codeserver connect <codespace-name>"
      exit 1
    fi
    save_cs "$CS"
    if ! gh auth status >/dev/null 2>&1; then
      gh auth login --web --scopes codespace,read:org,repo
    fi
    if tmux has-session -t "$SESSION" 2>/dev/null; then
      tmux send-keys -t "$SESSION" "gh codespace ssh -c '$CS'" Enter
      tmux attach-session -t "$SESSION"
    else
      tmux new-session -s "$SESSION" "gh codespace ssh -c '$CS'; exec bash"
    fi
    ;;
  install)
    AGENT="${1:-antigravity}"
    CS="$(get_cs "${2:-}")"
    case "$AGENT" in
      claude) CMD='curl -fsSL https://claude.ai/install.sh | bash' ;;
      antigravity|agy) CMD='curl -fsSL https://antigravity.google/cli/install.sh | bash' ;;
      codex) CMD='npm install -g @openai/codex' ;;
      all) CMD='curl -fsSL https://claude.ai/install.sh | bash && curl -fsSL https://antigravity.google/cli/install.sh | bash && npm install -g @openai/codex' ;;
      *) echo "Unknown agent: $AGENT"; exit 1 ;;
    esac
    if [ -n "$CS" ]; then
      save_cs "$CS"
      gh codespace ssh -c "$CS" -- "$CMD"
    else
      bash -c "$CMD"
    fi
    ;;
  shell)
    AGENT_BIN="${1:-agy}"
    CS="$(get_cs "${2:-}")"
    if [ -n "$CS" ]; then
      save_cs "$CS"
      TARGET_CMD="gh codespace ssh -c '$CS' -- '$AGENT_BIN'"
    else
      TARGET_CMD="$AGENT_BIN"
    fi
    if tmux has-session -t "$SESSION" 2>/dev/null; then
      tmux send-keys -t "$SESSION" "$TARGET_CMD" Enter
      tmux attach-session -t "$SESSION"
    else
      tmux new-session -s "$SESSION" "$TARGET_CMD; exec bash"
    fi
    ;;
  send)
    AGENT_BIN="${1:-agy}"
    PROMPT="${2:-}"
    CS="$(get_cs "${3:-}")"
    if [ -z "$PROMPT" ]; then
      echo "Usage: codeserver send <agy|claude|codex> <prompt> [codespace]"
      exit 1
    fi
    if tmux has-session -t "$SESSION" 2>/dev/null; then
      tmux send-keys -t "$SESSION" "$PROMPT" Enter
      tmux attach-session -t "$SESSION"
    elif [ -n "$CS" ]; then
      save_cs "$CS"
      gh codespace ssh -c "$CS" -- "$AGENT_BIN" "$PROMPT"
    else
      "$AGENT_BIN" "$PROMPT"
    fi
    ;;
  status)
    echo "Active Codespace: $(get_cs || echo 'none')"
    tmux has-session -t "$SESSION" 2>/dev/null && echo "tmux session '$SESSION': RUNNING" || echo "tmux session '$SESSION': NOT STARTED"
    ;;
  *)
    echo "CodeServer Bridge CLI"
    echo "  codeserver connect <cs>               # Open SSH session inside tmux"
    echo "  codeserver install <agent> [cs]       # Install claude | agy | codex | all"
    echo "  codeserver shell <bin> [cs]           # Open live agent shell in tmux"
    echo "  codeserver send <bin> <prompt> [cs]   # Send prompt to open shell (via SSH)"
    echo "  codeserver status                     # Show Codespace & tmux status"
    ;;
esac
EOF
chmod +x "$HOME/.local/bin/codeserver"

if ! grep -q '$HOME/.local/bin' "$HOME/.bashrc" 2>/dev/null; then
  echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.bashrc"
fi

echo -e "\n${AMBER}[5/5] Reloading Termux settings...${NC}"
if command -v termux-reload-settings >/dev/null 2>&1; then
  termux-reload-settings || true
fi

echo -e "\n${GREEN}✔ CodeServer Termux bridge is ready!${NC}"
if ! gh auth status >/dev/null 2>&1; then
  echo -e "${CYAN}Next:${NC} Run ${GREEN}gh auth login --web --scopes codespace,repo${NC}"
fi
