import {GENERATOR_LIMITS} from "./generate";

/** 影片时长：长中短按比例；大约 N 分钟按日期把名额铺开（docs/plan-next.md P0-3） */
export const RATIO_LENGTHS = ["long", "medium", "short"] as const;
export type RatioLength = typeof RATIO_LENGTHS[number];
export const MINUTE_LENGTHS = ["m1", "m3", "m5", "m10"] as const;
export type MinuteLength = typeof MINUTE_LENGTHS[number];
export const LENGTH_CHOICES = [...RATIO_LENGTHS, ...MINUTE_LENGTHS] as const;
export type LengthChoice = typeof LENGTH_CHOICES[number];

/** 大约 N 分钟对应的分钟数 */
export const MINUTE_OF: Record<MinuteLength, number> = {m1: 1, m3: 3, m5: 5, m10: 10};

/** 各档保留素材的比例。大约 N 分钟不按比例，见 targetCount */
export const LENGTH_RATIO: Record<RatioLength, number> = {long: 1, medium: 0.6, short: 0.3};
/** 素材少于这个数量时，长中短不分档，一律全部使用。大约 N 分钟不受这条限制 */
export const LENGTH_MIN_MEDIA = 10;

export const isMinuteLength = function isMinuteLength(length: LengthChoice): length is MinuteLength {
    return (MINUTE_LENGTHS as readonly string[]).includes(length);
};

/** 大约 N 分钟这一档要的秒数；长中短没有固定秒数 */
export const minuteSeconds = function minuteSeconds(length: LengthChoice): number | null {
    return isMinuteLength(length) ? MINUTE_OF[length] * 60 : null;
};

/**
 * 目标素材数量。长中短：ceil(n × 比例)，素材太少时是全部。
 * 大约 N 分钟：按单张照片的基准页长估计能放进多少个，不超过现有数量。
 */
export const targetCount = function targetCount(total: number, length: LengthChoice): number {
    if (total <= 0) {
        return 0;
    }
    if (isMinuteLength(length)) {
        const slots = Math.max(1, Math.round((MINUTE_OF[length] * 60) / GENERATOR_LIMITS.baseSingleSeconds));
        return Math.min(total, slots);
    }
    if (length === "long" || total < LENGTH_MIN_MEDIA) {
        return total;
    }
    return Math.ceil(total * LENGTH_RATIO[length]);
};

export interface SelectableItem {
    capturedAt?: string;
    /** 大约 N 分钟时，同一时段里更大的文件优先留下 */
    bytes?: number;
    type?: "image" | "video";
    /** 视频时长（秒），估算成片时长和跟曲裁剪时用 */
    duration?: number;
}

const capturedMs = function capturedMs(item: SelectableItem): number | null {
    if (item.capturedAt === undefined || item.capturedAt === "") {
        return null;
    }
    const time = Date.parse(item.capturedAt);
    return Number.isFinite(time) ? time : null;
};

/**
 * 按档位挑出要用的素材，返回它们在 items 里的下标。
 * 长中短：下标升序（列表顺序）。大约 N 分钟：有拍摄时间的按列表顺序在前，没有时间的排在最后。
 * 长中短的规则：反复在“相邻两项都有拍摄时间”的组合里找间隔最小的一对（并列取靠前的），去掉其中靠后的那项，
 * 直到只剩目标数量；没有这样的一对时，按顺序均匀抽取并保留首尾。
 * 大约 N 分钟：把有拍摄时间的按小时分桶，每小时轮流取文件更大的，避免名额都被同一个小时占满；
 * 没有拍摄时间的只补剩余名额。
 * 纯函数：相同输入必定得到相同结果。
 */
const timeGap = function timeGap(a: SelectableItem, b: SelectableItem): number {
    const x = capturedMs(a);
    const y = capturedMs(b);
    return x !== null && y !== null ? Math.abs(y - x) : Infinity;
};
const spread = function spread(kept: readonly number[], count: number): number[] {
    if (count <= 1) {
        return kept.slice(0, count);
    }
    return Array.from({length: count}, (_, i) => kept[Math.round((i * (kept.length - 1)) / (count - 1))]!);
};

const orderMinute = function orderMinute(items: readonly SelectableItem[], picked: readonly number[]): number[] {
    const timed = picked.filter((index) => capturedMs(items[index]!) !== null).sort((a, b) => a - b);
    const untimed = picked.filter((index) => capturedMs(items[index]!) === null).sort((a, b) => a - b);
    return [...timed, ...untimed];
};

const selectRatio = function selectRatio(items: readonly SelectableItem[], length: RatioLength): number[] {
    const kept = items.map((_, index) => index);
    const target = targetCount(items.length, length);
    while (kept.length > target) {
        let drop = -1;
        let smallest = Infinity;
        for (let i = 1; i < kept.length; i++) {
            const gap = timeGap(items[kept[i - 1]!]!, items[kept[i]!]!);
            if (gap < smallest) {
                smallest = gap;
                drop = i;
            }
        }
        if (drop < 0) {
            return spread(kept, target);
        }
        kept.splice(drop, 1);
    }
    return kept;
};

const selectByMinute = function selectByMinute(items: readonly SelectableItem[], length: MinuteLength): number[] {
    const target = targetCount(items.length, length);
    if (target >= items.length) {
        return orderMinute(items, items.map((_, index) => index));
    }
    const timed: {
        index: number;
        hour: number;
        bytes: number;
    }[] = [];
    const untimed: number[] = [];
    items.forEach((item, index) => {
        const time = capturedMs(item);
        if (time === null) {
            untimed.push(index);
            return;
        }
        timed.push({index, hour: Math.floor(time / 3_600_000), bytes: item.bytes ?? 0});
    });
    if (timed.length === 0) {
        return spread(untimed, target);
    }
    const buckets = new Map<number, typeof timed>();
    for (const item of timed) {
        const list = buckets.get(item.hour) ?? [];
        list.push(item);
        buckets.set(item.hour, list);
    }
    const hours = [...buckets.keys()].sort((a, b) => a - b);
    for (const hour of hours) {
        buckets.get(hour)!.sort((a, b) => b.bytes - a.bytes || a.index - b.index);
    }
    const cursor = new Map(hours.map((hour) => [hour, 0]));
    const picked: number[] = [];
    let moved = true;
    while (picked.length < target && moved) {
        moved = false;
        for (const hour of hours) {
            const list = buckets.get(hour)!;
            const at = cursor.get(hour)!;
            if (at < list.length && picked.length < target) {
                picked.push(list[at]!.index);
                cursor.set(hour, at + 1);
                moved = true;
            }
        }
    }
    for (const index of untimed) {
        if (picked.length >= target) {
            break;
        }
        picked.push(index);
    }
    return orderMinute(items, picked);
};

export const selectByLength = function selectByLength(items: readonly SelectableItem[], length: LengthChoice): number[] {
    return isMinuteLength(length) ? selectByMinute(items, length) : selectRatio(items, length);
};

/** 照片页在现有缩放下最短大约这么多秒。跟曲时，短于歌曲能撑住的部分就少用素材，而不是把每页压得更短 */
export const MIN_PHOTO_SECONDS = GENERATOR_LIMITS.baseSingleSeconds * GENERATOR_LIMITS.minScale;

/** 这些素材按最短页长加起来大约有多长。视频用自身时长 */
export const minFilmSeconds = function minFilmSeconds(items: readonly SelectableItem[]): number {
    return items.reduce((sum, item) => {
        if (item.type === "video" && item.duration !== undefined && item.duration > 0) {
            return sum + item.duration;
        }
        return sum + MIN_PHOTO_SECONDS;
    }, 0);
};

/** 按单张基准页长粗估成片秒数，用来提示“大约 N 分钟”填不满 */
export const estimateFilmSeconds = function estimateFilmSeconds(items: readonly SelectableItem[]): number {
    return items.reduce((sum, item) => {
        if (item.type === "video" && item.duration !== undefined && item.duration > 0) {
            return sum + item.duration;
        }
        return sum + GENERATOR_LIMITS.baseSingleSeconds;
    }, 0);
};

const hourKey = function hourKey(item: SelectableItem): string {
    const time = capturedMs(item);
    return time === null ? "untimed" : String(Math.floor(time / 3_600_000));
};

/** 从素材最多的那一小时丢掉靠后的一张。并列时丢掉更晚的小时；没有时间的桶最后丢 */
const densestDrop = function densestDrop(kept: readonly number[], items: readonly SelectableItem[]): number {
    const counts = new Map<string, number>();
    for (const index of kept) {
        const key = hourKey(items[index]!);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let bestKey = "";
    let best = -1;
    for (const [key, count] of counts) {
        if (count > best || (count === best && key > bestKey)) {
            best = count;
            bestKey = key;
        }
    }
    for (let i = kept.length - 1; i >= 0; i--) {
        if (hourKey(items[kept[i]!]!) === bestKey) {
            return i;
        }
    }
    return kept.length - 1;
};

/**
 * 歌曲比这些素材撑得起的最短成片更短时，从最密的那一小时少留几张，直到最短成片不超过歌曲加 2 秒。
 * 至少留一张。不删除文件，只返回仍使用的那些（保持原有相对顺序）。
 */
export const trimToMusic = function trimToMusic<T extends SelectableItem>(items: readonly T[], playableSeconds: number): T[] {
    const kept = items.map((_, index) => index);
    const limit = playableSeconds + 2;
    while (kept.length > 1 && minFilmSeconds(kept.map((index) => items[index]!)) > limit) {
        kept.splice(densestDrop(kept, items), 1);
    }
    return kept.map((index) => items[index]!);
};
