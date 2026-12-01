# iOS（`gen/apple`）

Tauri 2 在 Mac 上把 iOS 工程放在这里（不是 `gen/ios`）。本目录先提交一份与官方模板对齐的**基线**，方便在无 Xcode 的环境审阅；**真机 / 模拟器构建必须在 Mac 上重新 init**。

## 在 Mac 上生成可构建工程

见仓库根目录 [`docs/dev-0.6.2.md`](../../../../../docs/dev-0.6.2.md) 的「iOS 播放器」一节，或：

```bash
pnpm --filter @qyplayer/web build:player
pnpm --filter @qyplayer/desktop-player ios:init
pnpm --filter @qyplayer/desktop-player ios:dev
```

`ios:init` 会刷新 `project.yml`、Xcode 工程与图标；之后把本目录的变更一并提交（与 Android 的 `gen/android` 相同策略）。

## 本环境未做的事

- Linux 上的 `@tauri-apps/cli` **没有** `ios` 子命令（仅 macOS host）。
- 未产生已签名 IPA；未写入 Apple Team ID / 证书 / 描述文件。
