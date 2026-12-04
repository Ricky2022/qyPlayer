import {describe, expect, it} from "vitest";
import {estimateFilmSeconds, LENGTH_CHOICES, minFilmSeconds, minuteSeconds, selectByLength, targetCount, trimToMusic} from "./select";

const at = (minutes: number): string => new Date(Date.UTC(2026, 9, 1, 0, minutes)).toISOString();
const timed = (minutes: readonly number[]) => minutes.map((m) => ({capturedAt: at(m)}));
const untimed = (n: number) => Array.from({length: n}, () => ({}));

describe("targetCount", () => {
    it("长档和少于 10 个素材时是全部；中、短取 ceil(n × 比例)", () => {
        expect(targetCount(9, "short")).toBe(9);
        expect(targetCount(50, "long")).toBe(50);
        expect(targetCount(10, "medium")).toBe(6);
        expect(targetCount(10, "short")).toBe(3);
        expect(targetCount(11, "medium")).toBe(7);
        expect(targetCount(100, "short")).toBe(30);
        expect(targetCount(0, "m3")).toBe(0);
        expect(targetCount(100, "m1")).toBe(20);
        expect(targetCount(100, "m3")).toBe(60);
        expect(targetCount(100, "m5")).toBe(100);
        expect(targetCount(100, "m10")).toBe(100);
        expect(targetCount(9, "m1")).toBe(9);
        expect(minuteSeconds("m3")).toBe(180);
        expect(minuteSeconds("long")).toBeNull();
    });
});

describe("selectByLength", () => {
    it("长档、素材太少时全部入选", () => {
        expect(selectByLength(timed([0, 1, 2]), "short")).toEqual([0, 1, 2]);
        expect(selectByLength(timed(Array.from({length: 20}, (_, i) => i)), "long")).toHaveLength(20);
        expect(selectByLength([], "short")).toEqual([]);
    });

    it("先去掉间隔最小一对里靠后的那张", () => {
    // 10 张：第 4、5 张只差 1 分钟，其余至少差 60 分钟
        const items = timed([0, 60, 120, 180, 240, 241, 360, 420, 480, 540]);
        const medium = selectByLength(items, "medium");
        expect(medium).toHaveLength(6);
        expect(medium).not.toContain(5);
        expect(medium).toContain(4);
    });

    it("去掉一张后相邻关系重新计算，连拍的几张只留下最前面的", () => {
        const items = timed([0, 1, 2, 3, 600, 1200, 1800, 2400, 3000, 3600]);
        // 依次去掉 1、2、3；之后各相邻间隔都是 600 分钟，并列时去掉靠前一对里靠后的 4
        expect(selectByLength(items, "medium")).toEqual([0, 5, 6, 7, 8, 9]);
    });

    it("没有拍摄时间时按顺序均匀抽取，保留首尾", () => {
        const kept = selectByLength(untimed(10), "short");
        expect(kept).toEqual([0, 5, 9]);
        const kept100 = selectByLength(untimed(100), "short");
        expect(kept100).toHaveLength(30);
        expect(kept100[0]).toBe(0);
        expect(kept100.at(-1)).toBe(99);
    });

    it("时间只有一部分可用时，先按可用的丢，丢到没有可比较的相邻对再均匀抽取", () => {
        const items = [...timed([0, 1]), ...untimed(8)];
        const kept = selectByLength(items, "medium");
        expect(kept).toHaveLength(6);
        expect(kept).not.toContain(1);
        expect(kept[0]).toBe(0);
        expect(kept.at(-1)).toBe(9);
    });

    it("结果升序、不重复、数量等于目标；相同输入结果相同", () => {
        const items = timed(Array.from({length: 37}, (_, i) => (i * i * 7) % 500));
        for (const length of LENGTH_CHOICES) {
            const kept = selectByLength(items, length);
            expect(kept).toHaveLength(targetCount(37, length));
            expect([...kept].sort((a, b) => a - b)).toEqual(kept);
            expect(new Set(kept).size).toBe(kept.length);
            expect(selectByLength(items, length)).toEqual(kept);
        }
    });

    it("大约 3 分钟时，密集的一下午不会挤掉前后两天", () => {
        const day = (date: number, hour: number, count: number, stepSeconds: number) => Array.from({length: count}, (_, i) => ({
            capturedAt: new Date(Date.UTC(2026, 9, date, hour, 0, i * stepSeconds)).toISOString(),
            bytes: 1000,
        }));
        const items = [...day(1, 10, 5, 60), ...day(2, 14, 90, 20), ...day(3, 10, 5, 60)];
        const kept = selectByLength(items, "m3");
        expect(kept).toHaveLength(60);
        const days = new Set(kept.map((index) => items[index]!.capturedAt.slice(0, 10)));
        expect([...days].sort()).toEqual(["2026-10-01", "2026-10-02", "2026-10-03"]);
        expect(kept.filter((index) => !items[index]!.capturedAt.startsWith("2026-10-02"))).toHaveLength(10);
    });

    it("同一小时里优先留下更大的文件，没有拍摄时间的只补空位并排在最后", () => {
        const hour = Array.from({length: 30}, (_, i) => ({
            capturedAt: new Date(Date.UTC(2026, 9, 2, 14, 0, i)).toISOString(),
            bytes: i + 1,
        }));
        expect(selectByLength(hour, "m1")).toEqual(Array.from({length: 20}, (_, i) => i + 10));

        const timed = Array.from({length: 15}, (_, i) => ({capturedAt: new Date(Date.UTC(2026, 9, 2, 14, 0, i)).toISOString(), bytes: 1}));
        const mixed = [...timed, ...Array.from({length: 10}, () => ({}))];
        const kept = selectByLength(mixed, "m1");
        expect(kept).toEqual([...Array.from({length: 15}, (_, i) => i), 15, 16, 17, 18, 19]);

        const untimedMiddle = [
            {capturedAt: new Date(Date.UTC(2026, 9, 2, 14, 0, 0)).toISOString()},
            {},
            {capturedAt: new Date(Date.UTC(2026, 9, 2, 15, 0, 0)).toISOString()},
        ];
        expect(selectByLength(untimedMiddle, "m1")).toEqual([0, 2, 1]);
    });
});

describe("trimToMusic", () => {
    it("歌曲更短时从最密的小时少留几张，最短成片不超过歌曲加 2 秒", () => {
        const photos = Array.from({length: 80}, (_, i) => ({
            type: "image" as const,
            capturedAt: new Date(Date.UTC(2026, 9, 2, 14, 0, i)).toISOString(),
        }));
        const kept = trimToMusic(photos, 130);
        expect(kept).toHaveLength(62);
        expect(minFilmSeconds(kept)).toBeLessThanOrEqual(132);
        expect(minFilmSeconds([...kept, photos[62]!])).toBeGreaterThan(132);
        expect(estimateFilmSeconds(kept)).toBe(62 * 3);
    });
});
