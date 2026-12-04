## 青云播放器 0.6.6 / qyPlayer 0.6.6

### 中文

0.6.6 汇总制作器 P1-1 / P1-2 / P1-3：一套外观、按拍摄日期填写说明、多首配乐顺序播放。单首配乐的包格式仍是 0.5；写出多首播放列表时包格式升为 0.6，旧播放器会提示版本不支持。

- P1-1 一套外观：设置里可选一套外观，同时换风格模板、整片滤镜和一首内置配乐。已经导入自己的配乐文件时，只改模板和滤镜，不覆盖配乐。
- P1-2 按拍摄日期填写说明：给还没有说明的页填上该页主要素材的拍摄日期（`YYYY-MM-DD`）。已有文字的页不改；没有拍摄时间的页跳过。
- P1-3 多首配乐顺序播放：可按顺序接多段本地音乐；播完一段接下一段，整表可循环；每段有自己的起点。只选一首时行为与包格式与 0.5 一致。

### English

0.6.6 ships creator P1-1 / P1-2 / P1-3: one look, captions from capture dates, and a multi-track playlist. Single-track packages stay format 0.5; writing more than one track raises the package format to 0.6, and older players ask you to upgrade.

- P1-1 One look: pick a look in settings to change the style template, whole-film filter and one built-in track together. If you already imported your own music file, only the template and filter change.
- P1-2 Captions from capture dates: fill empty page captions with the main asset’s capture date (`YYYY-MM-DD`). Pages that already have text are left alone; pages without a capture time are skipped.
- P1-3 Multi-track playlist: play several local tracks in order; when one ends the next starts, and the whole list can loop; each track has its own start offset. With a single track, behavior and package format stay the same as 0.5.

## 青云播放器 0.6.3 / qyPlayer 0.6.3

### 中文

0.6.3 是制作器的下一步：文件夹导入、连拍只留一张、大约 1/3/5/10 分钟按拍摄日期铺开、影片长度跟一首配乐走完。包格式仍是 0.5，0.6.2 的播放器可以打开。

- 文件夹导入：网页和桌面制作器都可以选文件夹，包含子文件夹。不能用的文件进失败列表，不打断其余文件。
- 连拍只留一张：拍摄时间接近、画面也接近的照片默认只采用更大的一张。未采用的还在列表里，可以再点「采用」。不删除原文件。
- 大约 N 分钟：除长、中、短外，可以选大约 1、3、5、10 分钟。素材会按拍摄时间铺开，不会全来自同一个小时。素材填不满时按实际长度，并在界面上说明。
- 跟曲：打开「让影片跟这首歌走完」后，整片时长对齐这首歌从起点到结束，歌和画面一起结束。导出的 MP4 带这段音乐。

### English

0.6.3 is the next creator step: folder import, one photo from a burst, about 1/3/5/10 minutes spread across capture dates, and a film that runs as long as one track. The package format stays 0.5, so a 0.6.2 player can open it.

- Folder import: the web and desktop creator can pick a folder, including subfolders. Unsupported files go to the failure list and do not stop the rest.
- Burst: photos from almost the same moment with similar content keep the larger file by default. The others stay in the list and can be used again. Nothing is deleted.
- About N minutes: besides long, medium and short, choose about 1, 3, 5 or 10 minutes. Photos are spread across capture time instead of all coming from one hour. If there is not enough media, the film uses the length it can fill and says so.
- Fit to the song: when “let the film run as long as this song” is on, the film matches the track from the start point to the end. The exported MP4 includes that music.

## 青云播放器 0.6.2 / qyPlayer 0.6.2

### 中文

0.6.2 是制作器的 P1：每页说明、配乐起点、封面选择、边写盘导出与新画面比例；包格式升到 0.5。同时提供 Linux 安装包，并提交 iOS 播放器工程基线（需 Mac 自行签名）。0.6.1 及更早的播放器打开 0.5 的包会提示版本不支持，需要升级。

- 每页说明文字：制作时可为每页填写最多 40 字，播放器、预览和导出的 MP4 都会显示。
- 配乐起点：可从曲子中间起播；预览、播放器、MP4 一致。
- 封面选择：可把任意一页设为封面。
- 导出：支持边编码边写盘，可选 1080p / 720p。
- 画面比例：增加正方形 1:1 与横屏 4:3。
- Linux：播放器与制作器提供 AppImage 与 `.deb`（x86_64）。
- iOS：仓库含 Tauri 工程基线；本 Release **不含**已签名 IPA。

### English

0.6.2 is the creator P1 release: per-page captions, music start offset, cover choice, streamed MP4 export and new aspect ratios. The package format is now 0.5. Linux packages are included, and an iOS player project baseline is in the repo (sign it yourself on a Mac). Players from 0.6.1 and earlier ask you to upgrade when they open a 0.5 package.

- Per-page captions: up to 40 characters per page; shown in the player, preview and exported MP4.
- Music start: begin the track partway through; preview, player and MP4 match.
- Cover: pick any page as the cover.
- Export: write the MP4 while encoding; 1080p or 720p.
- Aspect ratios: square 1:1 and landscape 4:3.
- Linux: AppImage and `.deb` for player and creator (x86_64).
- iOS: project baseline in the repo; this Release has **no** signed IPA.

## 青云播放器 0.6.1 / qyPlayer 0.6.1

### 中文

0.6.1 修正播放器的两处界面问题。

- 全屏后按新的画面尺寸重算影片，不再停在进入全屏之前的大小。
- 页面缩略图条画在影片之上。点「显示页面缩略图」后，整条都看得见，不会被画面挡住。

### English

0.6.1 fixes two player issues.

- After entering fullscreen the film is measured again, instead of staying at the size it had before.
- The page thumbnail strip is drawn above the film. Turning it on shows the whole row, not only the part the picture does not cover.

## 青云播放器 0.6.0 / qyPlayer 0.6.0

### 中文

0.6.0 给制作器加上配乐和视频原声的混音、草稿自动保存，并修正转码视频在旧手机上可能放不出来的问题。包格式升到 0.4。0.5.1 及更早的播放器打开新包会提示版本不支持，需要升级。

- 混音：配乐音量和视频原声音量分开调。新建影片默认开着原声，有声音的视频页把配乐压到 30%，也可以把某一页的视频静音。重新打开的旧影片仍按原来的方式静音。
- 草稿：电脑上停止编辑 2 秒后自动保存，下次打开可以恢复或丢弃。
- 转码和导出的 H.264 按画面实际需要写级别。已经保存的影片重新打开再保存即可。

### English

0.6.0 adds mixing of music with the original video sound, automatic draft saving, and a fix for transcoded video that some older phones could not play. The package format is now 0.4. Players from 0.5.1 and earlier ask you to upgrade when they open a new package.

- Mixing: music volume and original video volume are separate. A new film plays the original sound and lowers the music to 30% on a video page that has sound. One video page can be muted. An older film stays silent the way it was.
- Drafts: on a computer the creator saves two seconds after you stop, and offers to restore or discard it next time.
- Transcoding and MP4 export write the H.264 level the picture actually needs. Open an existing film and save it again to repair it.

## 青云播放器 0.5.1 / qyPlayer 0.5.1

### 中文

0.5.1 修掉 Android 上播放界面黑屏的问题，并改善手机上看影片的观感。其余功能与 0.5.0 相同（Android 播放器、按需读取、用其他应用打开、返回键逐级返回、播放时常亮）。

- 黑屏修复：手机用的是系统自带 WebView，版本可能很旧（实测 Android 11 自带 Chrome 83）。播放界面原来用了 `inset` 简写、`aspect-ratio`、flex `gap` 等新 CSS，旧 WebView 不支持，播放区域被算成 0×0；现在改成兼容写法，画布尺寸由脚本按可用空间计算。
- 竖屏看横屏影片不再四周死黑：把当前画面模糊、压暗后铺满背景，影片本身做成带圆角和投影的卡片，观感接近 Apple 影集的播放界面。
- 播放时不再叠片头标题（第一页左下角的片名）。制作时勾选「显示标题」的话，预览和导出的 MP4 仍会带上。
- 安卓上的视频原声：视频常常在按下播放很久以后才出现，系统原来只允许在那一次点击里出声，所以画面在走、没有声音。现在可以稍后出声。
- 已知问题：部分机型的帧率可能达不到 30 帧；只提供 arm64 包，32 位设备装不上；手机版只有播放器，制作影片请用 Windows 版或网页版。没有背景音乐时，照片页本来就没有声音，只有带音轨的视频页才出声。

### English

0.5.1 fixes the black playback screen on Android and improves how a film looks on a phone. Everything else is the same as 0.5.0 (Android player, on-demand reading, "Open with", step-by-step back button, screen kept on while playing).

- Black screen fix: phones use the system WebView, which can be old (Chrome 83 ships on some Android 11 devices). The player used newer CSS (`inset` shorthand, `aspect-ratio`, flex `gap`) that the old WebView does not support, so the playback area collapsed to 0×0. It now uses compatible CSS and sizes the canvas in script.
- A landscape film in portrait no longer sits in a sea of black: the current frame is blurred and dimmed to fill the background, and the film itself is a rounded card with a soft shadow, close to the Apple Memories player.
- Playback no longer draws the opening title in the lower left of the first page. The creator preview and an exported MP4 still include it when "Show title" is on.
- Video sound on Android: a clip often starts long after play is pressed, and the system used to allow sound only during that tap, so the picture moved without audio. Sound can now start later.
- Known issues: some phones may not reach 30 fps; only an arm64 build is provided, so 32-bit devices cannot install it; the mobile build is player-only, so use the Windows or web version to create films. With no background music, photo pages are silent; only a video page with an audio track makes sound.

## 下载 / Downloads

| 文件 / File | 说明 / Description |
| --- | --- |
| `qyPlayer-0.6.6-Setup-x64.exe` | 播放器安装包，装好后双击 .qyp 文件即可播放 / Player installer |
| `qyPlayer-0.6.6-x64-portable.zip` | 播放器免安装版，解压后运行 `qyPlayer.exe` / Player, portable |
| `qyMaker-0.6.6-Setup-x64.exe` | 制作器安装包 / Creator installer |
| `qyMaker-0.6.6-x64-portable.zip` | 制作器免安装版，解压后运行 `qyMaker.exe` / Creator, portable |
| `qyPlayer-0.6.6-x86_64.AppImage` | Linux 播放器 AppImage / Linux player AppImage |
| `qyPlayer-0.6.6-amd64.deb` | Linux 播放器 deb / Linux player .deb |
| `qyMaker-0.6.6-x86_64.AppImage` | Linux 制作器 AppImage / Linux creator AppImage |
| `qyMaker-0.6.6-amd64.deb` | Linux 制作器 deb / Linux creator .deb |
| `qyPlayer-0.6.6-android-arm64.apk` | Android 播放器，Android 10 及以上、arm64 / Android player, Android 10+ on arm64 |

系统要求：Windows 10 / 11（64 位）；Linux x86_64（需 WebKitGTK 4.1）；Android 10 及以上（arm64），系统的 Android System WebView 80 及以上。
Requires Windows 10 / 11 (64-bit), Linux x86_64 with WebKitGTK 4.1, or Android 10 and later on arm64 with Android System WebView 80 or later.

Android 首次安装要允许“安装未知来源应用”：在文件管理器里点开 APK，按提示在系统设置里为这个来源打开权限。
On Android, the first install has to allow "install unknown apps": open the APK in your file manager and allow that source in the system settings when prompted.

这些程序没有代码签名，第一次运行时 Windows SmartScreen 可能提示“未知发布者”，点“更多信息”，再点“仍要运行”即可。所有处理都在本机完成，不会上传任何文件。
The programs are not code-signed: if SmartScreen warns about an unknown publisher, click "More info", then "Run anyway". Everything is processed locally; no file is uploaded.
