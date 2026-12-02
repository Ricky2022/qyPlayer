import {describe, expect, it} from "vitest";
import {applyBurst} from "./burst";
import type {EditorMediaInput} from "./editor/state";

const solid = (value: number): Uint8Array => new Uint8Array(4).fill(value);
const at = (ms: number): string => new Date(ms).toISOString();

const photo = (name: string, capturedAt: string, bytes: number): EditorMediaInput => ({
    fileName: name,
    type: "image",
    blob: new Blob([name]),
    originalBytes: bytes,
    width: 32,
    height: 32,
    mimeType: "image/jpeg",
    source: {mimeType: "image/jpeg", transcoded: false},
    final: false,
    capturedAt,
});

describe("applyBurst", () => {
    it("只有一张照片时不分组", async () => {
        const items = [photo("a.jpg", at(0), 10)];
        const marked = await applyBurst(items, async () => await Promise.resolve(solid(1)));
        expect(marked.every((item) => item.adopted !== false)).toBe(true);
    });

    it("六张相近的连拍只默认采用文件更大的那张，视频不参与", async () => {
        const shots = [0, 200, 400, 600, 800, 1000].map((ms, index) => photo(`${index}.jpg`, at(1_000 + ms), index === 4 ? 900 : 100));
        const video: EditorMediaInput = {
            fileName: "clip.mp4",
            type: "video",
            blob: new Blob(["v"]),
            width: 320,
            height: 180,
            mimeType: "video/mp4",
            source: {mimeType: "video/mp4", transcoded: false},
            final: false,
            duration: 3,
            capturedAt: at(1_200),
        };
        const marked = await applyBurst([...shots, video], async () => await Promise.resolve(solid(30)));
        expect(marked.filter((item) => item.adopted === false).map((item) => item.fileName)).toEqual(["0.jpg", "1.jpg", "2.jpg", "3.jpg", "5.jpg"]);
        expect(marked[4]?.adopted).toBeUndefined();
        expect(marked[6]?.adopted).toBeUndefined();
    });

    it("改回采用由编辑状态负责；这里只标未采用，不删文件", async () => {
        const items = [photo("a.jpg", at(0), 10), photo("b.jpg", at(100), 20)];
        const marked = await applyBurst(items, async () => await Promise.resolve(solid(1)));
        expect(marked).toHaveLength(2);
        expect(marked[0]?.adopted).toBe(false);
        expect(marked[1]?.fileName).toBe("b.jpg");
    });
});
