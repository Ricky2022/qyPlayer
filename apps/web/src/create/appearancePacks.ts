// 一套外观：把现有模板、整片滤镜和一首内置曲捆成一个选项（docs/plan-next.md P1-1）。
// 不新增风格、不从网上拉歌；只组合 TEMPLATES / KNOWN_LOOKS / BUILTIN_TRACKS 里已有的项。
import {KNOWN_LOOKS, findTemplate, type Look} from "@qyplayer/core";
import {BUILTIN_TRACKS, findBuiltinTrack} from "./builtinMusicInfo";

/** 与 EditorDoc.look 相同：original 表示清单里不写 look */
export type AppearanceLook = "original" | Look;

export interface AppearancePack {
    id: string;
    name: {
        zh: string;
        en: string;
    };
    /** 一句话说明这套会换成什么，方便对照下面的三项 */
    description: {
        zh: string;
        en: string;
    };
    templateId: string;
    look: AppearanceLook;
    trackId: string;
}

export interface AppearanceMatchInput {
    templateId: string;
    look: AppearanceLook;
    music: {
        kind: "none";
    } | {
        kind: "builtin";
        trackId: string;
    } | {
        kind: "custom";
    };
    /** 有追加曲目时不算选中某一套外观（外观只对应一首内置曲） */
    extraMusic?: readonly unknown[];
}

/** 精选组合；顺序即设置面板里的顺序 */
export const APPEARANCE_PACKS: readonly AppearancePack[] = [
    {
        id: "fresh",
        name: {zh: "清爽", en: "Fresh"},
        description: {zh: "简洁 · 原片 · 轻快", en: "Clean · Original · Lively"},
        templateId: "clean",
        look: "original",
        trackId: "goldberg-var1",
    },
    {
        id: "serene",
        name: {zh: "宁静", en: "Serene"},
        description: {zh: "简洁 · 冷色 · 宁静", en: "Clean · Cool · Serene"},
        templateId: "clean",
        look: "cool",
        trackId: "goldberg-aria",
    },
    {
        id: "bright",
        name: {zh: "明亮", en: "Bright"},
        description: {zh: "简洁 · 暖色 · 明亮", en: "Clean · Warm · Bright"},
        templateId: "clean",
        look: "warm",
        trackId: "goldberg-var3",
    },
    {
        id: "lively",
        name: {zh: "活泼", en: "Lively"},
        description: {zh: "活泼 · 原片 · 欢快", en: "Lively · Original · Joyful"},
        templateId: "lively",
        look: "original",
        trackId: "goldberg-var7",
    },
    {
        id: "warm-lively",
        name: {zh: "暖意", en: "Warm"},
        description: {zh: "活泼 · 暖色 · 轻快", en: "Lively · Warm · Lively"},
        templateId: "lively",
        look: "warm",
        trackId: "goldberg-var1",
    },
    {
        id: "lyrical",
        name: {zh: "抒情", en: "Lyrical"},
        description: {zh: "经典 · 暖色 · 抒情", en: "Classic · Warm · Lyrical"},
        templateId: "classic",
        look: "warm",
        trackId: "goldberg-var13",
    },
    {
        id: "vintage",
        name: {zh: "怀旧", en: "Vintage"},
        description: {zh: "经典 · 怀旧 · 抒情", en: "Classic · Vintage · Lyrical"},
        templateId: "classic",
        look: "vintage",
        trackId: "goldberg-var13",
    },
    {
        id: "mono",
        name: {zh: "黑白", en: "Mono"},
        description: {zh: "经典 · 黑白 · 宁静", en: "Classic · Mono · Serene"},
        templateId: "classic",
        look: "mono",
        trackId: "goldberg-aria",
    },
];

const assertPacks = function assertPacks(packs: readonly AppearancePack[]): void {
    const ids = new Set<string>();
    for (const pack of packs) {
        if (ids.has(pack.id)) {
            throw new Error(`duplicate appearance pack id: ${pack.id}`);
        }
        ids.add(pack.id);
        if (findTemplate(pack.templateId) === undefined) {
            throw new Error(`appearance pack ${pack.id}: unknown template ${pack.templateId}`);
        }
        if (pack.look !== "original" && !(KNOWN_LOOKS as readonly string[]).includes(pack.look)) {
            throw new Error(`appearance pack ${pack.id}: unknown look ${pack.look}`);
        }
        if (findBuiltinTrack(pack.trackId) === undefined) {
            throw new Error(`appearance pack ${pack.id}: unknown track ${pack.trackId}`);
        }
    }
};

assertPacks(APPEARANCE_PACKS);

export const findAppearancePack = function findAppearancePack(id: string): AppearancePack | undefined {
    return APPEARANCE_PACKS.find((pack) => pack.id === id);
};

/** 用户自己的配乐文件时，换外观不覆盖配乐；匹配时也只看模板和滤镜 */
export const musicKeptForAppearance = function musicKeptForAppearance(music: AppearanceMatchInput["music"]): boolean {
    return music.kind === "custom";
};

const musicMatchesPack = function musicMatchesPack(music: AppearanceMatchInput["music"], pack: AppearancePack): boolean {
    if (musicKeptForAppearance(music)) {
        return true;
    }
    return music.kind === "builtin" && music.trackId === pack.trackId;
};

/** 当前设置是否就是这一套（自定义配乐时只比模板和滤镜；有顺序追加曲时不算） */
export const appearanceMatches = function appearanceMatches(doc: AppearanceMatchInput, pack: AppearancePack): boolean {
    if ((doc.extraMusic?.length ?? 0) > 0 && !musicKeptForAppearance(doc.music)) {
        return false;
    }
    return doc.templateId === pack.templateId && doc.look === pack.look && musicMatchesPack(doc.music, pack);
};

/** 设置面板里当前高亮的那一套；没有完全对上则 undefined */
export const matchingAppearanceId = function matchingAppearanceId(doc: AppearanceMatchInput): string | undefined {
    return APPEARANCE_PACKS.find((pack) => appearanceMatches(doc, pack))?.id;
};

/** 测试和文档用：确认组合里的曲目都在内置列表里 */
export const appearanceTrackIds = (): readonly string[] => APPEARANCE_PACKS.map((pack) => pack.trackId);

/** 测试用：内置曲目表是否覆盖了全部组合 */
export const allAppearanceTracksKnown = function allAppearanceTracksKnown(): boolean {
    return APPEARANCE_PACKS.every((pack) => BUILTIN_TRACKS.some((track) => track.id === pack.trackId));
};
