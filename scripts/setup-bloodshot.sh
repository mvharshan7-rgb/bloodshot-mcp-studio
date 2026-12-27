#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENDOR="$ROOT/vendor"
DEST="$VENDOR/bloodshot"

sudo apt-get update
sudo apt-get install -y build-essential clang llvm lld pkg-config cmake ninja-build \
  curl git unzip zip ffmpeg glslc libvulkan-dev mesa-vulkan-drivers \
  libwayland-dev libxkbcommon-dev libx11-xcb-dev libxcb1-dev \
  libfontconfig1-dev libharfbuzz-dev libfreetype-dev libfribidi-dev \
  libicu-dev libglu1-mesa-dev libcairo2-dev libpng-dev libexif-dev zlib1g-dev \
  libavcodec-dev libavformat-dev libavutil-dev libswscale-dev libswresample-dev

mkdir -p "$VENDOR"
if [[ ! -d "$DEST/.git" ]]; then
  git clone --depth 1 --branch dev https://github.com/anomalyco/bloodshot.git "$DEST"
else
  echo "Existing Bloodshot checkout found at $DEST"
fi

cd "$DEST"
./scripts/bloodshot setup

WG_ROOT="${HOME}/.local/opt/wgpu-29"
mkdir -p "$WG_ROOT"
if [[ ! -f "$WG_ROOT/include/webgpu/webgpu.h" ]]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  curl -fL https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip -o "$TMP/wgpu.zip"
  unzip -q "$TMP/wgpu.zip" -d "$WG_ROOT"
fi

echo
echo "Bloodshot source/toolchain setup finished."
echo "Check FFmpeg: ffmpeg -version"
echo "Bloodshot documents FFmpeg 8.0+ development headers for Linux. If this Codespace has an older FFmpeg, rendering/build may require a newer FFmpeg development environment."
