import {describe, expect, it} from "vitest";
import {MAX_CAPTION_LENGTH} from "@qyplayer/core";
import {CAPTION_FONT_RATIO, captionAssetId, captionPath, clampCaptionText, layoutCaption} from "./caption";

describe("clampCaptionText", () => {
    it("trims and caps at MAX_CAPTION_LENGTH code points", () => {
        expect(clampCaptionText("  你好  ")).toBe("你好");
        expect(clampCaptionText("")).toBe("");
        expect(clampCaptionText("字".repeat(MAX_CAPTION_LENGTH + 5))).toHaveLength(MAX_CAPTION_LENGTH);
    });
});

describe("caption paths", () => {
    it("uses page-aligned asset ids", () => {
        expect(captionAssetId(0)).toBe("c001");
        expect(captionPath(2)).toBe("media/c003.png");
    });
});

describe("layoutCaption", () => {
    const tenPerChar = (text: string): number => text.length * 10;

    it("centers a single line near the bottom", () => {
        const layout = layoutCaption({text: "春天", width: 1000, height: 500}, tenPerChar);
        expect(layout.lines).toHaveLength(1);
        const line = layout.lines[0]!;
        expect(line.text).toBe("春天");
        expect(line.x).toBe(Math.round((1000 - 20) / 2));
        expect(line.fontPx).toBe(Math.round(500 * CAPTION_FONT_RATIO));
        expect(line.y).toBeGreaterThan(400);
    });

    it("returns no lines for empty text and ellipsizes when too wide", () => {
        expect(layoutCaption({text: "   ", width: 200, height: 200}, tenPerChar).lines).toEqual([]);
        const tight = layoutCaption({text: "很长很长的一句话", width: 80, height: 200}, (t) => t.length * 40);
        expect(tight.lines[0]!.text.endsWith("…")).toBe(true);
    });
});
