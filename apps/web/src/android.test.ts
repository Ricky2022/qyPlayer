import {describe, expect, it} from "vitest";
import {isAppleMobileUa} from "./android";

describe("isAppleMobileUa", () => {
    it("recognises iPhone and iPad", () => {
        expect(isAppleMobileUa("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
        expect(isAppleMobileUa("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)")).toBe(true);
    });

    it("rejects Android and desktop", () => {
        expect(isAppleMobileUa("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36")).toBe(false);
        expect(isAppleMobileUa("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
    });
});
