import {describe, expect, it} from "vitest";
import {openPackage, writePackage} from "@qyplayer/qyp";
import {planPackage, type MediaEntry} from "./buildPackage";
import {COVER_PATH, resolvedCoverPageIndex, withCover} from "./cover";

const photo = function photo(name: string): MediaEntry {
    return {fileName: name, type: "image", blob: new Blob([name]), mimeType: "image/jpeg", source: {mimeType: "image/jpeg", transcoded: false}, width: 1600, height: 1067};
};

describe("resolvedCoverPageIndex", () => {
    it("缺省第 0 页；有合法 coverPageIndex 时用它；越界回退 0", () => {
        const {manifest} = planPackage({
            media: [photo("a.jpg"), photo("b.jpg"), photo("c.jpg"), photo("d.jpg"), photo("e.jpg"), photo("f.jpg")],
            templateId: "clean",
            seed: 1,
        });
        expect(manifest.pages.length).toBeGreaterThanOrEqual(3);
        expect(resolvedCoverPageIndex(manifest)).toBe(0);
        expect(resolvedCoverPageIndex(manifest, 2)).toBe(2);
        expect(resolvedCoverPageIndex({...manifest, generator: {...manifest.generator!, coverPageIndex: 2}})).toBe(2);
        expect(resolvedCoverPageIndex(manifest, 99)).toBe(0);
        expect(resolvedCoverPageIndex({...manifest, pages: []})).toBe(0);
    });

    it("preferred 优先于 generator 里的值", () => {
        const {manifest} = planPackage({media: [photo("a.jpg"), photo("b.jpg"), photo("c.jpg")], templateId: "clean", seed: 1, coverPageIndex: 1});
        expect(manifest.generator?.coverPageIndex).toBe(1);
        expect(resolvedCoverPageIndex(manifest, 0)).toBe(0);
        expect(resolvedCoverPageIndex(manifest, null)).toBe(1);
    });
});

describe("withCover", () => {
    it("清单的 cover 指向 cover.jpg，包里有这个文件，包能正常打开", async () => {
        const {manifest, files} = planPackage({media: [photo("a.jpg")], templateId: "clean", seed: 1});
        expect(manifest.cover).toBeUndefined();
        const withIt = withCover(manifest, files, new Blob(["cover-bytes"]));
        expect(withIt.manifest.cover).toBe(COVER_PATH);

        const opened = await openPackage(await writePackage(withIt.manifest, withIt.files));
        expect(opened.manifest.cover).toBe("cover.jpg");
        expect(await (await opened.readBlob("cover.jpg")).text()).toBe("cover-bytes");
        await opened.close();
    });
});

describe("planPackage coverPageIndex", () => {
    it("选了封面页才写进 generator；缺省不写", () => {
        const base = {media: [photo("a.jpg"), photo("b.jpg"), photo("c.jpg")], templateId: "clean" as const, seed: 1};
        expect(planPackage(base).manifest.generator).not.toHaveProperty("coverPageIndex");
        expect(planPackage({...base, coverPageIndex: null}).manifest.generator).not.toHaveProperty("coverPageIndex");
        expect(planPackage({...base, coverPageIndex: 2}).manifest.generator?.coverPageIndex).toBe(2);
    });
});
