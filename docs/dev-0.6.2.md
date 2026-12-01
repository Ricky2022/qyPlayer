# 青云播放器 0.6.2 开发说明

0.6.2 是制作器的下一版（P1），包格式升到 **0.5**。格式改动（P1-1、P1-2、P1-5）合并成一次升级，同一个版本发布；排序与规则见 [`editor-roadmap.md`](./editor-roadmap.md)。

**本分支 / 本 PR 已落地 P1-1～P1-5、iOS 播放器工程基线，以及 Linux AppImage/.deb 打包与 CI。** 打 `v0.6.2` tag / 正式 GitHub Release、README 下载链接改版、iOS 签名 CI 留给后续切片；**不**打 tag、**不**改 README 下载链接。

## 1. 本版范围总览

| 条目 | 本切片 | 说明 |
| --- | --- | --- |
| P1-1 每页说明文字 | **做** | 包格式 0.5；播放器 / 预览 / MP4 都显示 |
| P1-2 配乐起点 | **做** | 清单 `bgm.start`；滑块 + 试听；预览 / 播放 / MP4 一致 |
| P1-3 封面选择 | **做** | 页面条选封面；整页中点画面；记在 `generator.coverPageIndex` |
| P1-4 导出边写盘 + 可选分辨率 | **做** | 先选路径边编码边写；1080p / 720p；不改包格式 |
| P1-5 画面比例 1:1、4:3 | **做** | 画布 1080×1080、1440×1080；版式沿用 16:9；MP4 按画布 |
| iOS 播放器 | **做** | Tauri 2 `gen/apple` 基线 + 配置；真机构建须在 Mac |
| Linux 包（AppImage、.deb） | **做** | 播放器与制作器；本地 `bundle:linux` + CI |
| GitHub Actions（Linux） | **做** | `release.yml` 增加 linux job；保留 Windows + Android；`workflow_dispatch` 可出附件 |
| GitHub Release / tag | 后做 | 打 `v0.6.2`、挂产物、改 README 下载表 |
| iOS 签名 CI | 后做 | macos runner + Apple Developer 材料 |

版本号 0.6.2。应用内版本已 bump；**README 下载链接仍指向 v0.6.1**，本切片不打 `v0.6.2` tag、不开正式 GitHub Release。

## 2. 包格式 0.5

### 2.1 原则

- 0.5 只增加可选字段（及 `aspectRatio` 的预留取值），缺省时行为与 0.4 完全一致。
- 新播放器打开 0.1 到 0.5 的包；只懂到 0.4 的旧播放器打开 0.5 的包时提示版本不支持（与 0.4 当时的处理一致）。
- P1-5 的字段在本版 schema 里留好位，实现时不必再升一次主格式号。
- P1-3 **不改公共包格式**：封面选择只写在 `generator` 私有数据里。

### 2.2 已写入的字段（P1-1）

| 位置 | 字段 | 取值 | 缺省 | 说明 |
| --- | --- | --- | --- | --- |
| `pages[]` | `caption` | 对象 | 无 | 本页说明文字图层 |
| `caption` | `assetId` | 字符串 | — | 素材表里与画布同尺寸的透明 PNG |
| `caption` | `fadeIn` / `fadeOut` | 秒，≥ 0 | — | 页开始后淡入、页结束前淡出 |
| `caption` | `text` | 字符串，最多 40 字 | — | 重新打开时继续编辑用；播放只看图片 |

图层角色为 `caption`。做法与片头标题相同：制作器把文字画进 PNG 放进包里；播放器、预览、MP4 都画。播放器去掉标题层的逻辑只针对 `role === "title"`，不影响 `caption`。

文字留空的页不生成图片、不写 `caption`。单页说明记在 `generator.plan` 的 `caption` 里，与 `pages[].caption.text` 一致，重新打开后可改。

淡入淡出默认各 0.5 秒，且不超过页时长的一半（与片头标题同一套收束规则）。

### 2.3 已写入的字段（P1-2）

| 位置 | 字段 | 取值 | 缺省 | 说明 |
| --- | --- | --- | --- | --- |
| `bgm` | `start` | 秒，≥ 0 | 0 | 配乐从曲子这一秒起算；位置 = `start + 影片时间`，循环时对曲长取模 |

制作器有配乐时**总是写出** `bgm.start`（与 `duck` 相同），便于重新打开时还原。旧包没有该字段时按 0 处理。

### 2.4 生成器私有数据（P1-3，不升格式号）

| 位置 | 字段 | 取值 | 缺省 | 说明 |
| --- | --- | --- | --- | --- |
| `generator` | `coverPageIndex` | 整数，≥ 0 | 无（当第 0 页） | 封面取自哪一页；播放器忽略 |

保存时仍写公共字段 `cover` → `cover.jpg`（与从前一样）。画面改为该页**时长中点**的整页渲染（拼图 + 滤镜 + 说明文字，**不含**片头标题），长边 640。用户未选过封面时不写 `coverPageIndex`，行为与旧版默认第 0 页一致。

### 2.5 已写入的取值（P1-5）

| 位置 | 字段 | 取值 | 画布 |
| --- | --- | --- | --- |
| `canvas.aspectRatio` | `"1:1"` | 正方形 | 1080×1080 |
| `canvas.aspectRatio` | `"4:3"` | 横屏 4:3 | 1440×1080 |

### 2.6 已确认的产品决定（摘自 roadmap，本切片遵守）

- 每页说明在播放器、预览、MP4 三处都显示。
- 片头标题维持现状：播放器不显示，预览和 MP4 显示。
- 配乐起点在预览、播放器、MP4 三处一致；旧包缺省 0。
- 封面选择不改包格式公共字段；删掉封面页后回到默认。
- 格式改动（P1-1、P1-2、P1-5）同一次升到 0.5。

## 3. P1-1 实现要点

| 位置 | 内容 |
| --- | --- |
| `packages/core` | 格式 0.5；`Page.caption`；时间线产出 `role: "caption"` 层；校验引用与淡入淡出 |
| `spec/manifest.schema.json` | 0.5 字段；预留 `bgm.start` 与新比例 |
| `packages/renderer` | `caption` 与 `title` 一样在滤镜之后整幅覆盖 |
| `apps/web/.../caption.ts` | 底部居中排版并导出透明 PNG（最多 40 字） |
| `apps/web/.../buildPackage.ts` | 有文字的页才生成图片并写入清单 |
| `apps/web/.../PagePanel.tsx` | 「本页」面板输入说明文字（中英） |
| 播放器 | 预载 caption 素材；`omitTitleLayers` 仍只去掉 `title` |

## 4. P1-2 实现要点

| 位置 | 内容 |
| --- | --- |
| `packages/core` | `Bgm.start`；`bgmPositionAt` = `(start ?? 0) + t`（循环取模）；`MusicInput.start`；生成时总是写出 |
| `apps/web/.../export/audio.ts` | OfflineAudioContext 用同一公式 `start + from` |
| `apps/web/.../state.ts` | `musicStart`；滑块合并历史；上限 `floor(duration) - 1` |
| `apps/web/.../SettingsPanel.tsx` | 滑块 +「试听起点」按钮（约 5 秒） |
| `apps/web/.../useTrackPreview.ts` | `toggleFrom(url, startSeconds)` |
| 草稿 / 还原 | 写出与读回 `musicStart`；旧稿件缺省 0 |

### 4.1 取舍（roadmap 未写死时）

- 起点按**整秒**调节；上限为曲长向下取整再减 1，保证至少还能播 1 秒。
- 有配乐时清单**总是写** `bgm.start`（即使是 0），与 `duck` 策略一致。
- 打包时若 `musicStart` 超过当前曲长上限，按曲长截断后再写入。
- 试听起点约播 5 秒后自动停。

## 5. P1-3 实现要点

| 位置 | 内容 |
| --- | --- |
| `packages/core` / schema | `GeneratorInfo.coverPageIndex`（私有，可选） |
| `apps/web/.../state.ts` | `coverPageIndex`；删/移/合/拆页时重映射 |
| `apps/web/.../PagePanel.tsx` | 「设为封面」；页面条封面角标 |
| `apps/web/.../cover.ts` | 用 `renderPageFrame` 画页中点整页 JPEG（长边 640） |
| `apps/web/.../buildPackage.ts` | 用户选过时写入 `generator.coverPageIndex` |
| 草稿 / 还原 | 写出与读回；缺省或越界 → `null`（第 0 页） |

### 5.1 取舍（roadmap 未写死时）

- 封面下标 **0 起**；`null` / 不写字段 = 默认第 0 页。
- 封面画面与缩略图同一套渲染（`stateAt` + `omitTitleLayers` + `renderFrame`），时刻为页内 **50%**；说明文字（caption）留在画面里，片头标题去掉。
- 移动、合并、拆分页时封面下标跟着那一页走；**删除封面页**则回到默认（`null`）。
- 「设为封面」放在本页操作区；页面条上用「封面」角标标出当前封面页。

## 6. P1-4 实现要点

| 位置 | 内容 |
| --- | --- |
| `export/spec.ts` | `ExportResolution`；720p 尺寸与 4 Mbps 码率 |
| `export/destination.ts` | 网页 `showSaveFilePicker`；桌面 Tauri `.part` 会话；否则内存 |
| `export/run.ts` | `StreamTarget` + `fastStart: false`；`onMoov` 就地改 AVC 级别 |
| `desktop-maker` | `begin/write/finish/abort_export_mp4` |
| `Dialogs` / `CreatorApp` | 导出前选 1080p / 720p；仅内存路径保留长片确认 |

### 6.1 取舍（roadmap 未写死时）

- 导出对话框先选分辨率，默认按钮为 1080p。
- 边写盘成功时**不再**弹出「超过 10 分钟」确认；该提示只用于退回内存导出。
- 桌面先写同目录 `.part`，成功再改名；取消 / 失败删掉 `.part`，正式路径不留半截文件。
- 网页取消时尽量 `writable.abort()` + `handle.remove()`；不支持 `remove` 的旧 Chromium 可能留下空/半截文件（已记风险）。
- 边写盘时用 `onMoov` 就地改 H.264 级别，避免再把整文件读回内存做 `patchAvcLevel`。
- 720p：相对画布统一缩到 2/3（16:9 → 1280×720，9:16 → 720×1280；P1-5 起 1:1 → 720×720，4:3 → 960×720）。

## 7. P1-5 实现要点

| 位置 | 内容 |
| --- | --- |
| `packages/core` | `AspectRatio` / `CANVAS_SIZE` 增加 `1:1`、`4:3`；`defaultLayout` 对二者沿用 16:9 |
| `export/spec.ts` | 1080p = 画布尺寸；720p = 画布 × 2/3 |
| `SettingsPanel` | 比例选项增加方形 1:1、横屏 4:3（中英） |
| 播放器 | 仍按 `canvas.width/height` 等比居中，无需特判新比例 |

### 7.1 取舍（roadmap 未写死时）

- 「沿用 16:9 排法」指缺省版式名与结构（2 张 side、3 张 big-left、4 张 grid）；格子像素间距仍按各自画布短边算。
- 自动比例（`auto`）仍只在 16:9 / 9:16 之间选择，不自动落到 1:1 或 4:3。
- 720p 对新比例与旧比例同一缩放规则（×2/3），避免再写一套硬编码尺寸。

## 8. iOS 播放器实现要点

与 Android 一样复用 `apps/web` 的播放器前端（`frontendDist: dist-player`），不另做一套 UI。Tauri 2 把 iOS 工程放在 **`apps/desktop-player/src-tauri/gen/apple`**（不是 `gen/ios`）。

| 位置 | 内容 |
| --- | --- |
| `tauri.conf.json` | `bundle.iOS.minimumSystemVersion: "15.0"`；`fileAssociations` 增加 `exportedType`（自定义 `.qyp` UTI） |
| `Info.ios.plist` | 与 `tauri.conf.json` 同级，合并横竖屏方向 |
| `gen/apple/` | 模板对齐的基线（Sources、Assets、Info.plist、project.yml…）；Mac 上 `ios:init` 刷新后提交 |
| `src/lib.rs` | iOS 上 `RunEvent::Opened` → 拷入 `received/` + `pending.txt` + `qyp-file-received`；并轮询 pending（与 Android 同约定） |
| `apps/web` | `isMobileShell`：iOS 上也常亮、选文件不限 `.qyp`；`viewport-fit=cover` + CSS safe-area（仅苹果机，避免与 Android 原生垫白重复） |
| 脚本 | `pnpm --filter @qyplayer/desktop-player ios:{init,dev,build}`；`scripts/init-ios-player.sh` |

播放画面仍由 `PlayerView` 按画布宽高 **等比缩放并居中**（`Math.min`），横竖屏与 1:1 / 4:3 都不拉伸；四周可用模糊背景填空。

### 8.1 今天在 iPhone 上能验什么

| 方式 | 需要 | 能做什么 |
| --- | --- | --- |
| **Safari / 网页播放器** | 无签名、无 Mac 产物 | 打开站点或本机开发服，选本地 `.qyp`，验说明文字、配乐起点、封面、新比例与横竖屏居中 |
| **原生 iOS 壳** | Mac + Xcode；真机签名还需 Apple Developer | `ios:init` / `ios:dev` 后装模拟器或真机；分享/「用其他应用打开」`.qyp` |

播放器打开的是 **`.qyp` 包**（包内可含视频素材），与桌面/Android 一致；不单独做「打开裸 MP4 当影片」的入口。

### 8.2 在 Mac 上构建 / 运行

前置：macOS、Xcode（含命令行工具）、Rust（`rustup target add aarch64-apple-ios aarch64-apple-ios-sim`）、本仓库依赖已 `pnpm install`。

```bash
# 一键：构建前端 + tauri ios init --ci
./scripts/init-ios-player.sh

# 或分步
pnpm --filter @qyplayer/web build:player
pnpm --filter @qyplayer/desktop-player ios:init   # 刷新 gen/apple
pnpm --filter @qyplayer/desktop-player ios:dev    # 模拟器或已连接真机
pnpm --filter @qyplayer/desktop-player ios:build  # release
```

也可用 Xcode 打开 `gen/apple` 里生成的 `.xcodeproj` / workspace（`ios:init` 之后才有完整工程）。`ios:init` 会写入本机 tauri 路径；请把刷新后的 `gen/apple` 再提交。

### 8.3 签名 IPA（本切片不产出）

- 需要 **Apple Developer** 账号、证书与描述文件；Team ID 用环境变量 **`APPLE_DEVELOPMENT_TEAM`**（或本机 Xcode 登录账号），**不要**把 Team ID / 证书写进仓库。
- `tauri ios build` 在配置好签名后可导出；分发 IPA（TestFlight / Ad Hoc）不在本切片、也不改 `release.yml`。
- **本云环境不是 Mac、没有 Xcode**，无法在此跑 `tauri ios`，也**不会**产出已签名、可安装的 IPA。

### 8.4 取舍与日后 CI 草图

- Linux 上的 `@tauri-apps/cli` **没有** `ios` 子命令；仓库提交的是可审阅基线 + 配置。
- Android 仍用手工 `MainActivity` 收 intent；iOS 走官方 `fileAssociations` + `RunEvent::Opened`，前端事件名不变（`qyp-file-received`）。
- **本 PR 已改** `release.yml` 增加 Linux job，但**仍不加** macos iOS 签名 job。日后 Release 切片可用 `macos-latest` 草稿步骤：

```yaml
# 草图 only —— 勿当已落地的 workflow
# runs-on: macos-latest
# - pnpm install
# - pnpm --filter @qyplayer/web build:player
# - pnpm --filter @qyplayer/desktop-player ios:init
# - pnpm --filter @qyplayer/desktop-player ios:build
# 签名材料走 Secrets / APPLE_DEVELOPMENT_TEAM；产物上传留给 Release 切片
```

## 9. Linux 打包（AppImage + .deb）

播放器与制作器共用 Tauri 2：`bundle.targets` 含 `appimage`、`deb`（Windows 仍用脚本 `--bundles nsis`）。产物命名与 CI 收集名：

| 产物 | 文件名 |
| --- | --- |
| 播放器 AppImage | `qyPlayer-0.6.2-x86_64.AppImage` |
| 播放器 deb | `qyPlayer-0.6.2-amd64.deb` |
| 制作器 AppImage | `qyMaker-0.6.2-x86_64.AppImage` |
| 制作器 deb | `qyMaker-0.6.2-amd64.deb` |

应用名 / 图标 / `.desktop` 由 Tauri 按 `productName`、`identifier`、`icons/`、`shortDescription` / `longDescription`、`fileAssociations`（播放器 `.qyp`）生成；`bundle.linux.deb.depends` 声明运行时 `libwebkit2gtk-4.1-0`、`libgtk-3-0`。

### 9.1 本机系统依赖（Ubuntu 24.04 / Debian 同类）

```bash
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
  build-essential curl wget file \
  libxdo-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev patchelf \
  libwebkit2gtk-4.1-dev libgtk-3-dev \
  libfuse2t64
```

另需：Node 22、pnpm 10、Rust stable（与仓库 `Cargo.lock` 兼容；过旧的 rustc 可能编不过）。AppImage 构建会拉取 linuxdeploy；运行/校验 AppImage 需要 FUSE（`libfuse2` / `fuse3`）。

### 9.2 本地构建命令

```bash
pnpm install --frozen-lockfile

# 播放器（不带内置配乐）
pnpm --filter @qyplayer/web build:player
pnpm --filter @qyplayer/desktop-player bundle:linux
# → target/release/bundle/appimage/qyPlayer_*.AppImage
# → target/release/bundle/deb/qyPlayer_*.deb

# 制作器（需要 samples 配乐；可从 samples-v1 Release 下载 mp3 到 apps/web/public/samples）
pnpm --filter @qyplayer/web build:maker
pnpm --filter @qyplayer/desktop-maker bundle:linux
# → target/release/bundle/appimage/qyMaker_*.AppImage
# → target/release/bundle/deb/qyMaker_*.deb
```

`bundle:linux` = `tauri build --bundles appimage,deb -- --locked`。Tauri 原始文件名形如 `qyPlayer_0.6.2_amd64.AppImage` / `qyPlayer_0.6.2_amd64.deb`；CI 会改名为上表带连字符的发布名。先后构建播放器与制作器时，`bundle/appimage/` 会被后一次覆盖，请先拷走再编下一个。不要把构建产物提交进 git。

### 9.3 CI（`.github/workflows/release.yml`）

- 已有 `workflow_dispatch`：可不打 tag，手动跑出 Windows / Linux / Android 附件。
- 新增 **`linux`** job（`ubuntu-24.04`）：装上节系统包 → 构建播放器与制作器 → 上传 artifact **`linux-apps`**（上表四个文件名）。
- **`windows`**、**`android`** 行为保持；`publish` 在推 `v*` tag 时额外下载 `linux-apps` 一并挂 Release（本切片仍不打 tag）。
- **不**在本切片加 macos iOS 签名 job。

## 10. 后续切片（Release / tag）

- 打 `v0.6.2`、走正式 GitHub Release（含 Linux 产物写入 release-notes / README 下载表）。
- iOS 签名与 macos-runner CI（见 §8.3 / §8.4）。
- 合并 `main`（本 PR 在发布前不合并）。

## 11. 验收

### 11.1 P1-1

- 某页填写说明后，预览、保存的包在播放器里、导出的 MP4 里，文字位置和淡入淡出一致。
- 留空的页包内没有 caption 图片。
- 重新打开后文字仍可编辑。
- 新播放器能打开 0.1～0.4 的旧包；用只支持到 0.4 的播放器打开 0.5 包时提示版本不支持。

### 11.2 P1-2

- 起点设为 20 秒时，编辑器预览、播放器、导出的 MP4 第一声都是曲子的第 20 秒。
- 旧包没有 `bgm.start` 时行为与从前相同（从 0 起）。
- 设置面板有滑块与试听按钮；中英文文案齐全。

### 11.3 P1-3

- 把第 3 页设为封面，保存后播放器首页 / 系统文件预览显示第 3 页中点画面。
- 重新打开后仍是第 3 页；删掉该页后回到默认（第 1 页）。
- 中英文文案齐全。

### 11.4 P1-4

- 支持边写盘时，导出 15 分钟影片页面内存不随进度持续上涨；中途取消不留下半截正式文件。
- 720p 输出为 1280×720 或 720×1280。
- 不支持边写盘时退回内存导出，并保留长片确认。

### 11.5 P1-5

- 四种比例下各版式格子不重叠、不出画布。
- 播放器横竖屏画面居中不变形。
- 1080p 导出尺寸与画布一致（1:1 → 1080×1080，4:3 → 1440×1080）。
- 中英文文案齐全。

### 11.6 iOS

- Mac 上 `ios:init` / `ios:dev` 能启动播放器；能打开 0.5 的 `.qyp`（说明、配乐起点、封面、新比例）。
- 横竖屏画布居中不变形（含 1:1 / 4:3）；iPhone 上控件躲开刘海 / Home 条。
- 无 Mac / 无签名前，用 Safari 打开网页播放器做同样验收。
- 仓库不含证书、Team ID、已签名 IPA；本环境未跑通 `tauri ios`。

### 11.7 Linux

- `tauri.conf.json` 含 `appimage` / `deb`；`bundle:linux` 脚本存在。
- 本机或 CI 能产出 §9 表中的四个文件名（或文档写明本环境缺哪些系统依赖）。
- `release.yml` 的 `linux` job 在 `workflow_dispatch` 下上传 `linux-apps`；Windows / Android 行为未回退。

### 11.8 公共

- `pnpm test`、`pnpm typecheck`、`pnpm lint` 通过。
