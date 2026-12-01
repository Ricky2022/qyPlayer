#!/usr/bin/env bash
# 在 Mac 上初始化 / 刷新桌面播放器的 iOS 工程（gen/apple）。
# Linux / 本云环境没有 `tauri ios` 子命令，请勿在此脚本失败时改 release.yml。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "init-ios-player.sh 只能在 macOS 上运行（需要 Xcode 与 tauri ios）。" >&2
  exit 1
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "未找到 xcodebuild。请先安装 Xcode 与命令行工具。" >&2
  exit 1
fi

echo "==> 构建网页播放器前端（frontendDist = dist-player）"
pnpm --filter @qyplayer/web build:player

echo "==> tauri ios init --ci（写入 apps/desktop-player/src-tauri/gen/apple）"
# 签名用的 Team ID 不要写进仓库；本机可 export APPLE_DEVELOPMENT_TEAM=XXXXXXXXXX
pnpm --filter @qyplayer/desktop-player ios:init

echo
echo "完成。接下来任选："
echo "  模拟器 / 真机调试:  pnpm --filter @qyplayer/desktop-player ios:dev"
echo "  打 release 包:      pnpm --filter @qyplayer/desktop-player ios:build"
echo "  正式签名 IPA 需要 Apple Developer 账号、证书与描述文件；见 docs/dev-0.6.2.md。"
echo "  请把 gen/apple 的刷新结果一并提交（与 Android gen/android 相同）。"
