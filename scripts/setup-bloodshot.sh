#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENDOR="$ROOT/vendor"
DEST="$VENDOR/bloodshot"

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  echo "This Codespaces setup script currently targets Linux x86_64." >&2
  exit 1
fi

echo "[1/4] Installing common Linux build dependencies..."
sudo apt-get update
sudo apt-get install -y build-essential clang llvm lld pkg-config cmake ninja-build \
  curl git unzip zip ffmpeg glslc libvulkan-dev mesa-vulkan-drivers \
  libwayland-dev libxkbcommon-dev libx11-xcb-dev libxcb1-dev \
  libfontconfig1-dev libharfbuzz-dev libfreetype-dev libfribidi-dev \
  libicu-dev libglu1-mesa-dev libcairo2-dev libpng-dev libexif-dev zlib1g-dev \
  libavcodec-dev libavformat-dev libavutil-dev libswscale-dev libswresample-dev

echo "[2/4] Cloning the official Bloodshot source..."
mkdir -p "$VENDOR"
if [[ ! -d "$DEST/.git" ]]; then
  git clone --depth 1 --branch dev https://github.com/anomalyco/bloodshot.git "$DEST"
else
  echo "Existing Bloodshot checkout found at $DEST"
fi

echo "[3/4] Installing the pinned Blood compiler and workspace packages..."
cd "$DEST"
./scripts/install-toolchain.sh

echo "[4/4] Installing wgpu-native v29.0.1.1..."
WG_ROOT="${HOME}/.local/opt/wgpu-29"
mkdir -p "$WG_ROOT"
if [[ ! -f "$WG_ROOT/include/webgpu/webgpu.h" ]]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  curl -fL https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip -o "$TMP/wgpu.zip"
  unzip -q "$TMP/wgpu.zip" -d "$WG_ROOT"
fi

echo
echo "Base setup complete. Bloodshot's Linux build guide requires FFmpeg 8.0+ development headers."
FFMPEG_VERSION="$(ffmpeg -version | head -n1 | sed -E 's/^ffmpeg version ([0-9]+).*/\1/')"
echo "Detected FFmpeg major version: ${FFMPEG_VERSION:-unknown}"
if [[ "${FFMPEG_VERSION:-0}" -lt 8 ]]; then
  echo "WARNING: This Codespaces image has FFmpeg older than 8.0. Bloodshot native build/render may fail until FFmpeg 8.0+ and its development headers are available."
else
  echo "FFmpeg major version is new enough for the documented minimum; still run the upstream dependency check."
fi
echo "Next: cd vendor/bloodshot && ./scripts/bloodshot setup"
