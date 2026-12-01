// 导出 MP4 的落盘目标（docs/editor-roadmap.md P1-4）：
// 网页优先 File System Access API；桌面用 Tauri 边写 .part；都不可用时退回内存。
import {StreamTarget, type StreamTargetChunk} from "mediabunny";
import {beginExportMp4, finishExportMp4, abortExportMp4, writeExportMp4, isDesktop} from "../../desktop";

export type ExportDestinationKind = "stream" | "memory";

export interface ExportDestination {
    kind: ExportDestinationKind;
    /** 边写盘时给 mediabunny 的 StreamTarget；内存导出时为 null */
    streamTarget: StreamTarget | null;
    /** 编码成功后收尾（关闭可写流 / 把 .part 改名为正式文件） */
    finalize: () => Promise<void>;
    /** 取消或失败时清理，不留下半截正式文件 */
    abort: () => Promise<void>;
}

const memoryDestination = function memoryDestination(): ExportDestination {
    return {
        kind: "memory",
        streamTarget: null,
        // eslint-disable-next-line @typescript-eslint/require-await
        finalize: async () => undefined,
        // eslint-disable-next-line @typescript-eslint/require-await
        abort: async () => undefined,
    };
};

/** 用户取消选路径时返回 null；环境不支持流式写盘时返回 memory */
export const openExportDestination = async function openExportDestination(fileName: string): Promise<ExportDestination | null> {
    if (isDesktop()) {
        const started = await beginExportMp4(fileName);
        // null：壳太旧不支持流式写盘 → 内存；false：用户取消
        if (started === null) {
            return memoryDestination();
        }
        if (!started) {
            return null;
        }
        const writable = new WritableStream<StreamTargetChunk>({
            write: async (chunk) => {
                await writeExportMp4(chunk.position, chunk.data);
            },
        });
        return {
            kind: "stream",
            streamTarget: new StreamTarget(writable, {chunked: true}),
            finalize: async () => finishExportMp4(),
            abort: async () => abortExportMp4(),
        };
    }

    type SavePicker = (options: {
        suggestedName?: string;
        types?: {description: string; accept: Record<string, string[]>}[];
    }) => Promise<{
        createWritable: () => Promise<{
            write: (data: unknown) => Promise<void>;
            close: () => Promise<void>;
            abort: () => Promise<void>;
        }>;
        remove?: () => Promise<void>;
    }>;
    const picker = typeof window !== "undefined"
        ? (window as unknown as {showSaveFilePicker?: SavePicker}).showSaveFilePicker
        : undefined;
    if (typeof picker !== "function") {
        return memoryDestination();
    }
    try {
        const handle = await picker({
            suggestedName: fileName,
            types: [{description: "MP4", accept: {"video/mp4": [".mp4"]}}],
        });
        const writable = await handle.createWritable();
        return {
            kind: "stream",
            streamTarget: new StreamTarget(writable as unknown as WritableStream<StreamTargetChunk>, {chunked: true}),
            finalize: async () => {
                await writable.close();
            },
            abort: async () => {
                try {
                    await writable.abort();
                } catch {
                // 已关闭或中止失败时继续尽量删掉半截文件
                }
                if (typeof handle.remove === "function") {
                    try {
                        await handle.remove();
                    } catch {
                    // 旧浏览器没有 remove；半截文件可能残留，见 docs/dev-0.6.2.md
                    }
                }
            },
        };
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            return null;
        }
        return memoryDestination();
    }
};
