/** 连拍判定（docs/plan-next.md P0-2）：拍摄时间相距不超过这个毫秒数，且缩略图平均差低于阈值 */
export const BURST_WINDOW_MS = 2000;
/** 长边 32 像素的缩略图，像素平均绝对差低于此值视为内容接近（0–255） */
export const BURST_DIFF_THRESHOLD = 12;
/** 比较用缩略图的长边像素 */
export const BURST_EDGE = 32;

/** 一张参与连拍比较的照片。视频不要传进来。pixels 解不出来时为 null，这张不进任何组 */
export interface BurstPhoto {
    index: number;
    /** 没有拍摄时间时为 null，不参与分组 */
    capturedAtMs: number | null;
    bytes: number;
    pixels: Uint8Array | null;
}

/** 两张缩略图的平均绝对差。长度不一致时只比公共部分；空图视为差无限大 */
export const meanAbsDiff = function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
    const count = Math.min(a.length, b.length);
    if (count === 0) {
        return Infinity;
    }
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum += Math.abs(a[i]! - b[i]!);
    }
    return sum / count;
};

const eligible = function eligible(photo: BurstPhoto): photo is BurstPhoto & {
    capturedAtMs: number;
    pixels: Uint8Array;
} {
    return photo.capturedAtMs !== null && photo.pixels !== null && photo.pixels.length > 0;
};

const larger = function larger(a: BurstPhoto, b: BurstPhoto): BurstPhoto {
    if (a.bytes !== b.bytes) {
        return a.bytes > b.bytes ? a : b;
    }
    return a.index < b.index ? a : b;
};

/**
 * 新增照片里，默认不采用的下标。
 * 一组里拍摄时间都落在首张起 2 秒内，并且和当前留下的那张缩略图接近。
 * 一组至少两张才算连拍；留下文件更大的那张，一样大则留下更早的下标。不删除，只返回该标成未采用的下标。
 */
export const burstRejects = function burstRejects(photos: readonly BurstPhoto[]): number[] {
    const sorted = photos.filter(eligible).sort((a, b) => a.capturedAtMs - b.capturedAtMs || a.index - b.index);
    if (sorted.length < 2) {
        return [];
    }
    const clusters: BurstPhoto[][] = [];
    for (const photo of sorted) {
        let placed = false;
        for (const cluster of clusters) {
            const start = cluster[0]!.capturedAtMs as number;
            if (photo.capturedAtMs - start > BURST_WINDOW_MS) {
                continue;
            }
            const kept = cluster.reduce(larger);
            if (meanAbsDiff(photo.pixels, kept.pixels!) < BURST_DIFF_THRESHOLD) {
                cluster.push(photo);
                placed = true;
                break;
            }
        }
        if (!placed) {
            clusters.push([photo]);
        }
    }
    const rejects: number[] = [];
    for (const cluster of clusters) {
        if (cluster.length < 2) {
            continue;
        }
        const kept = cluster.reduce(larger);
        for (const photo of cluster) {
            if (photo.index !== kept.index) {
                rejects.push(photo.index);
            }
        }
    }
    return rejects.sort((a, b) => a - b);
};
