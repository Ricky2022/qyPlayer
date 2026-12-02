// 导入后的连拍：只给新加入的照片打“未采用”，不删除文件。像素由调用方解码。
import {burstRejects, type BurstPhoto} from "@qyplayer/core";
import type {EditorMediaInput} from "./editor/state";

const capturedMs = function capturedMs(item: EditorMediaInput): number | null {
    if (item.capturedAt === undefined || item.capturedAt === "") {
        return null;
    }
    const time = Date.parse(item.capturedAt);
    return Number.isFinite(time) ? time : null;
};

/**
 * 这一批里至少两张照片时，把连拍里没被留下的标成 adopted: false。
 * 视频不参与。只有一张照片时原样返回。
 */
export const applyBurst = async function applyBurst(
    items: readonly EditorMediaInput[],
    decode: (blob: Blob) => Promise<Uint8Array | null>,
): Promise<EditorMediaInput[]> {
    const photoIndexes = items.flatMap((item, index) => item.type === "image" ? [index] : []);
    if (photoIndexes.length < 2) {
        return [...items];
    }
    const described: BurstPhoto[] = [];
    for (const index of photoIndexes) {
        const item = items[index]!;
        described.push({
            index,
            capturedAtMs: capturedMs(item),
            bytes: item.originalBytes ?? item.blob.size,
            pixels: await decode(item.blob),
        });
    }
    const rejected = new Set(burstRejects(described));
    if (rejected.size === 0) {
        return [...items];
    }
    return items.map((item, index) => rejected.has(index) ? {...item, adopted: false} : item);
};
