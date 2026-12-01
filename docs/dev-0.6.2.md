# 青云播放器 0.6.2 开发说明

0.6.2 是制作器的下一版（P1），包格式升到 **0.5**。格式改动（P1-1、P1-2、P1-5）合并成一次升级，同一个版本发布；排序与规则见 [`editor-roadmap.md`](./editor-roadmap.md)。

**本分支 / 本 PR 已落地 P1-1（每页说明文字）与 P1-2（配乐起点）。** P1-3、P1-4、P1-5、iOS、Linux 打包、GitHub Release 工作流改动留给后续切片，不要在本切片里做。

## 1. 本版范围总览

| 条目 | 本切片 | 说明 |
| --- | --- | --- |
| P1-1 每页说明文字 | **做** | 包格式 0.5；播放器 / 预览 / MP4 都显示 |
| P1-2 配乐起点 | **做** | 清单 `bgm.start`；滑块 + 试听；预览 / 播放 / MP4 一致 |
| P1-3 封面选择 | 后做 | 不改包格式；记在 `generator` 私有数据 |
| P1-4 导出边写盘 + 可选分辨率 | 后做 | 不改包格式 |
| P1-5 画面比例 1:1、4:3 | 后做 | 清单 schema 预留取值，本切片无界面、无运行时 |
| iOS 播放器 | 后做 | Tauri 2 壳，对齐现有 Android 播放器能力 |
| Linux 包（AppImage、.deb） | 后做 | 播放器与制作器，本地与 CI |
| GitHub Actions | 后做 | 保留 Windows + Android；再加 Linux；iOS 用 macOS runner |

版本号 0.6.2。应用内版本已 bump；**README 下载链接仍指向 v0.6.1**，本切片不打 `v0.6.2` tag、不开 GitHub Release。

## 2. 包格式 0.5

### 2.1 原则

- 0.5 只增加可选字段（及 `aspectRatio` 的预留取值），缺省时行为与 0.4 完全一致。
- 新播放器打开 0.1 到 0.5 的包；只懂到 0.4 的旧播放器打开 0.5 的包时提示版本不支持（与 0.4 当时的处理一致）。
- P1-5 的字段在本版 schema 里留好位，实现时不必再升一次主格式号。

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

### 2.4 为后续切片预留（本切片不实现）

| 位置 | 字段 | 用途 |
| --- | --- | --- |
| `canvas.aspectRatio` | `"1:1"` / `"4:3"` | P1-5：画布 1080×1080、1440×1080 |

### 2.5 已确认的产品决定（摘自 roadmap，本切片遵守）

- 每页说明在播放器、预览、MP4 三处都显示。
- 片头标题维持现状：播放器不显示，预览和 MP4 显示。
- 配乐起点在预览、播放器、MP4 三处一致；旧包缺省 0。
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

### 4.1 本切片取舍（roadmap 未写死时）

- 起点按**整秒**调节；上限为曲长向下取整再减 1，保证至少还能播 1 秒。
- 有配乐时清单**总是写** `bgm.start`（即使是 0），与 `duck` 策略一致。
- 打包时若 `musicStart` 超过当前曲长上限，按曲长截断后再写入（换曲后未再拖滑块也能得到合法值）。
- 试听起点约播 5 秒后自动停，与整曲试听共用一套 `useTrackPreview`。

## 5. 后续切片（不在本 PR）

### 5.1 P1-3 封面选择

页面条上任选一页为封面；取该页播放到一半时的整页画面（含拼图与滤镜，不含片头标题），最长边 640。选择记在 `generator` 私有数据，不改包格式。

### 5.2 P1-4 导出边写盘、可选分辨率

导出前先选保存位置，边编码边写；可选 1080p / 720p。网页用文件系统访问接口，桌面用 Tauri；都不可用时退回内存方式。

### 5.3 P1-5 画面比例 1:1、4:3

画布 1080×1080、1440×1080；2～4 张版式沿用 16:9 排法；MP4 按画布输出。

### 5.4 iOS 播放器

Tauri 2 壳，能力对齐现有 Android（`apps/desktop-player/src-tauri/gen/android`）：打开 .qyp、分享/打开方式、旋转、全屏、常亮。正式签名 IPA 需要 Apple 开发者账号和 Mac；本版先加工程与 CI。

### 5.5 Linux 与 CI

播放器与制作器的 AppImage、.deb，本地与 CI 都构建。GitHub Actions：继续保留 Windows + Android 产物；再加 Linux job；iOS 用 macOS runner。

## 6. 验收

### 6.1 P1-1

- 某页填写说明后，预览、保存的包在播放器里、导出的 MP4 里，文字位置和淡入淡出一致。
- 留空的页包内没有 caption 图片。
- 重新打开后文字仍可编辑。
- 新播放器能打开 0.1～0.4 的旧包；用只支持到 0.4 的播放器打开 0.5 包时提示版本不支持。

### 6.2 P1-2

- 起点设为 20 秒时，编辑器预览、播放器、导出的 MP4 第一声都是曲子的第 20 秒。
- 旧包没有 `bgm.start` 时行为与从前相同（从 0 起）。
- 设置面板有滑块与试听按钮；中英文文案齐全。

### 6.3 公共

- `pnpm test`、`pnpm typecheck`、`pnpm lint` 通过。
