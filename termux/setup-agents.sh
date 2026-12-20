#!/usr/bin/env bash
# ==============================================================================
# CodeServer — One-Command Agentic CLI Installer
# Installs Claude Code, Antigravity CLI (agy), and OpenAI Codex CLI
# ==============================================================================
set -euo pipefail

install_claude() {
  echo "→ Installing Claude Code CLI..."
  curl -fsSL https://claude.ai/install.sh | bash
}

install_antigravity() {
  echo "→ Installing Antigravity CLI (agy)..."
  curl -fsSL https://antigravity.google/cli/install.sh | bash
}

install_codex() {
  echo "→ Installing OpenAI Codex CLI..."
  npm install -g @openai/codex
}

TARGET="${1:-all}"
case "$TARGET" in
  claude) install_claude ;;
  antigravity|agy) install_antigravity ;;
  codex) install_codex ;;
  all)
    install_claude
    install_antigravity
    install_codex
    ;;
  *)
    echo "Usage: $0 [claude|antigravity|codex|all]"
    exit 1
    ;;
esac

echo "✔ Done!"
