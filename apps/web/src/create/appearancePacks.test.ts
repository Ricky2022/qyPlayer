import {describe, expect, it} from "vitest";
import {TEMPLATES} from "@qyplayer/core";
import {
    APPEARANCE_PACKS,
    allAppearanceTracksKnown,
    appearanceMatches,
    findAppearancePack,
    matchingAppearanceId,
    musicKeptForAppearance,
} from "./appearancePacks";
import {BUILTIN_TRACKS} from "./builtinMusicInfo";

describe("一套外观", () => {
    it("只组合现有模板、滤镜和内置曲，编号不重复", () => {
        const ids = APPEARANCE_PACKS.map((pack) => pack.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(allAppearanceTracksKnown()).toBe(true);
        for (const pack of APPEARANCE_PACKS) {
            expect(TEMPLATES.some((template) => template.id === pack.templateId)).toBe(true);
            expect(BUILTIN_TRACKS.some((track) => track.id === pack.trackId)).toBe(true);
            expect(findAppearancePack(pack.id)).toBe(pack);
        }
        expect(findAppearancePack("missing")).toBeUndefined();
    });

    it("模板、滤镜、内置曲都对上才算选中；自定义配乐时只看模板和滤镜", () => {
        const pack = APPEARANCE_PACKS[0]!;
        expect(appearanceMatches({
            templateId: pack.templateId,
            look: pack.look,
            music: {kind: "builtin", trackId: pack.trackId},
        }, pack)).toBe(true);
        const otherTrack = BUILTIN_TRACKS.find((track) => track.id !== pack.trackId)!.id;
        expect(appearanceMatches({
            templateId: pack.templateId,
            look: pack.look,
            music: {kind: "builtin", trackId: otherTrack},
        }, pack)).toBe(false);
        expect(appearanceMatches({
            templateId: pack.templateId,
            look: pack.look,
            music: {kind: "custom"},
        }, pack)).toBe(true);
        expect(appearanceMatches({
            templateId: "lively",
            look: pack.look,
            music: {kind: "custom"},
        }, pack)).toBe(false);
        expect(musicKeptForAppearance({kind: "custom"})).toBe(true);
        expect(musicKeptForAppearance({kind: "builtin", trackId: pack.trackId})).toBe(false);
        expect(matchingAppearanceId({
            templateId: pack.templateId,
            look: pack.look,
            music: {kind: "builtin", trackId: pack.trackId},
        })).toBe(pack.id);
    });
});
