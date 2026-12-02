const VERSION = "0.6.3";
const TAG = `v${VERSION}`;
const BASE = `https://github.com/Ricky2022/qyPlayer/releases/download/${TAG}`;

export const RELEASE_TAG = TAG;
export const RELEASE_PAGE = `https://github.com/Ricky2022/qyPlayer/releases/tag/${TAG}`;

export interface DownloadFile {
    label: string;
    href: string;
    note: string;
}

export interface DownloadGroup {
    title: string;
    detail: string;
    files: readonly DownloadFile[];
}

const file = (name: string, label: string, note: string): DownloadFile => ({
    label,
    href: `${BASE}/${name}`,
    note,
});

export const DOWNLOADS: readonly DownloadGroup[] = [
    {
        title: "Windows",
        detail: "Windows 10 / 11，64 位。安装包不需要管理员权限。",
        files: [
            file(`qyPlayer-${VERSION}-Setup-x64.exe`, "播放器安装包", "安装后双击 .qyp 即可打开"),
            file(`qyPlayer-${VERSION}-x64-portable.zip`, "播放器免安装", "解压后运行 qyPlayer.exe"),
            file(`qyMaker-${VERSION}-Setup-x64.exe`, "制作器安装包", "用来选照片、配乐并导出"),
            file(`qyMaker-${VERSION}-x64-portable.zip`, "制作器免安装", "解压后运行 qyMaker.exe"),
        ],
    },
    {
        title: "Linux",
        detail: "x86_64。需要系统有 WebKitGTK 4.1。",
        files: [
            file(`qyPlayer-${VERSION}-x86_64.AppImage`, "播放器 AppImage", "赋予执行权限后直接运行"),
            file(`qyPlayer-${VERSION}-amd64.deb`, "播放器 deb", "用 apt 安装"),
            file(`qyMaker-${VERSION}-x86_64.AppImage`, "制作器 AppImage", "赋予执行权限后直接运行"),
            file(`qyMaker-${VERSION}-amd64.deb`, "制作器 deb", "用 apt 安装"),
        ],
    },
    {
        title: "Android",
        detail: "Android 10 及以上，arm64。直接安装，不上应用商店。",
        files: [
            file(`qyPlayer-${VERSION}-android-arm64.apk`, "播放器", "只有播放器，制作请用电脑或网页"),
        ],
    },
];
