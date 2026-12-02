// 文件夹导入（docs/plan-next.md P0-1）。选不了文件夹的浏览器只保留多选文件。

/** Chromium 等支持 webkitdirectory 的浏览器可以选文件夹。桌面壳另有系统对话框 */
export const canPickDirectory = function canPickDirectory(): boolean {
    return typeof HTMLInputElement !== "undefined" && "webkitdirectory" in HTMLInputElement.prototype;
};

const fileOf = async function fileOf(entry: FileSystemFileEntry): Promise<File> {
    return await new Promise((resolve, reject) => {
        entry.file(resolve, reject);
    });
};

const readEntries = async function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
    return await new Promise((resolve, reject) => {
        reader.readEntries(resolve, reject);
    });
};

const walkEntry = async function walkEntry(entry: FileSystemEntry, out: File[]): Promise<void> {
    if (entry.isFile) {
        out.push(await fileOf(entry as FileSystemFileEntry));
        return;
    }
    if (!entry.isDirectory) {
        return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    let batch = await readEntries(reader);
    while (batch.length > 0) {
        for (const child of batch) {
            await walkEntry(child, out);
        }
        batch = await readEntries(reader);
    }
};

/**
 * 拖进来的文件。包含子文件夹里的文件。
 * 必须在 drop 事件里同步开始调用，这样 webkitGetAsEntry 还有效。
 * 浏览器不提供目录条目时，退回普通文件列表。
 */
export const filesFromDataTransfer = async function filesFromDataTransfer(transfer: DataTransfer): Promise<File[]> {
    const entries: FileSystemEntry[] = [];
    for (const item of [...transfer.items]) {
        const entry = item.webkitGetAsEntry?.() ?? null;
        if (entry) {
            entries.push(entry);
        }
    }
    if (entries.length === 0) {
        return [...transfer.files];
    }
    const files: File[] = [];
    for (const entry of entries) {
        await walkEntry(entry, files);
    }
    return files;
};
