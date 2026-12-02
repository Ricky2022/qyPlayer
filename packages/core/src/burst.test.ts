import {describe, expect, it} from "vitest";
import {BURST_DIFF_THRESHOLD, BURST_WINDOW_MS, burstRejects, meanAbsDiff, type BurstPhoto} from "./burst";

const solid = (value: number, length = 8): Uint8Array => new Uint8Array(length).fill(value);

const photo = (index: number, ms: number | null, bytes: number, pixels: Uint8Array | null): BurstPhoto => ({
    index,
    capturedAtMs: ms,
    bytes,
    pixels,
});

describe("meanAbsDiff", () => {
    it("相同图是 0，空图是无限大", () => {
        expect(meanAbsDiff(solid(10), solid(10))).toBe(0);
        expect(meanAbsDiff(solid(0), solid(20))).toBe(20);
        expect(meanAbsDiff(new Uint8Array(), solid(1))).toBe(Infinity);
    });
});

describe("burstRejects", () => {
    it("同一连拍的 6 张只留下文件最大的那张", () => {
        const shots = [0, 200, 400, 600, 800, 1000].map((ms, index) => photo(index, ms, index === 2 ? 500 : 100, solid(40)));
        expect(burstRejects(shots)).toEqual([0, 1, 3, 4, 5]);
    });

    it("只有一张、没有拍摄时间、或缩略图解不出来时不分组", () => {
        expect(burstRejects([photo(0, 0, 10, solid(1))])).toEqual([]);
        expect(burstRejects([
            photo(0, null, 10, solid(1)),
            photo(1, null, 20, solid(1)),
        ])).toEqual([]);
        expect(burstRejects([
            photo(0, 0, 10, null),
            photo(1, 100, 20, solid(1)),
        ])).toEqual([]);
    });

    it("内容差达到阈值、或时间超过 2 秒，就不是同一组", () => {
        const far = solid(40 + BURST_DIFF_THRESHOLD);
        expect(burstRejects([
            photo(0, 0, 10, solid(40)),
            photo(1, 100, 10, far),
        ])).toEqual([]);
        expect(burstRejects([
            photo(0, 0, 10, solid(40)),
            photo(1, BURST_WINDOW_MS + 1, 10, solid(40)),
        ])).toEqual([]);
        expect(burstRejects([
            photo(0, 0, 10, solid(40)),
            photo(1, BURST_WINDOW_MS, 20, solid(40)),
        ])).toEqual([0]);
    });

    it("文件一样大时留下更早的那张；超过首张 2 秒的不再并进同一组", () => {
        expect(burstRejects([
            photo(3, 100, 10, solid(1)),
            photo(1, 0, 10, solid(1)),
        ])).toEqual([3]);
        const chain = [0, 1500, 3000].map((ms, index) => photo(index, ms, 10 + index, solid(8)));
        expect(burstRejects(chain)).toEqual([0]);
    });
});
