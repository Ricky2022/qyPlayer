// 打开已有 .qyp 时，把包还原成可编辑的内容（规则见 docs/dev-0.3.0.md 3A.5）。
import {bgmTracksOf, KNOWN_LOOKS, TEMPLATES, TRANSITION_CHOICES, planProblems, videoVolumeOf, type Asset, type Manifest, type PagePlan} from "@qyplayer/core";
import {mimeForPath, type OpenedPackage} from "@qyplayer/qyp";
import type {MusicEntry} from "../buildPackage";
import {codecMimeWithLevel, patchAvcLevel} from "../transcode/avcLevel";
import {VIDEO_BITRATE, VIDEO_MAX_FPS} from "../transcode/size";
import {BUILTIN_TRACKS, type BuiltinTrack} from "../builtinMusicInfo";
import {pagesFromPlan, type EditorPage} from "./pages";
import type {EditorContent, EditorMediaInput, ExtraMusicTrack, MusicChoice, MusicTrackRef} from "./state";

/** 本工具生成的包在清单里写的生成器名字 */
export const GENERATOR_NAME = "qyPlayer web";

export type RestoreErrorCode = "too-large";

/** 还原失败。界面按 code 翻译 */
export class RestoreError extends Error {
    constructor(readonly code: RestoreErrorCode) {
        super(`restore failed: ${code}`);
        this.name = "RestoreError";
    }
}

export interface RestoreOptions {
    /** 生成“照片 1”“视频 2”这样的序号名；序号按类型分别从 1 开始 */
    serialName: (type: "image" | "video", index: number) => string;
    /** 素材总大小上限（字节），超过则抛出 RestoreError("too-large")；手机环境使用 */
    maxTotalBytes?: number;
    /** 没有 `generator.seed` 时用的种子 */
    fallbackSeed: number;
    builtinTracks?: readonly BuiltinTrack[];
}

export interface RestoredPackage {
    content: EditorContent;
    /** 包不是由本工具生成，重新生成后的排版可能与原影片不同，界面要提示 */
    layoutMayDiffer: boolean;
}

/** 素材在页里首次出现的顺序（先按页，页内按 items 顺序）；同一素材只算一次，未被引用的忽略 */
export const assetsInFirstAppearanceOrder = function assetsInFirstAppearanceOrder(manifest: Manifest): Asset[] {
    const byId = new Map(manifest.assets.map((a) => [a.id, a]));
    const seen = new Set<string>();
    const ordered: Asset[] = [];
    for (const page of manifest.pages) {
        for (const item of page.items) {
            const asset = byId.get(item.assetId);
            if (!asset || seen.has(asset.id) || (asset.type !== "image" && asset.type !== "video")) {
                continue;
            }
            seen.add(asset.id);
            ordered.push(asset);
        }
    }
    return ordered;
};

const isCc0 = function isCc0(license: string | undefined): boolean {
    return license?.replace(/[^a-z0-9]/gi, "").toLowerCase() === "cc010";
};

const restoreTrackRef = async function restoreTrackRef(
    opened: OpenedPackage,
    asset: Asset,
    tracks: readonly BuiltinTrack[],
): Promise<MusicTrackRef> {
    const builtin = isCc0(asset.license) && tracks.find((track) => track.titleEn === asset.title || track.title === asset.title);
    // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
    if (builtin) {
        return {kind: "builtin", trackId: builtin.id};
    }
    const blob = await opened.readBlob(asset.src);
    const entry: MusicEntry = {
        blob,
        mimeType: asset.mimeType ?? mimeForPath(asset.src),
        ...asset.source !== undefined && {source: asset.source},
        duration: asset.duration ?? 0,
        ...asset.title !== undefined && {title: asset.title},
        ...asset.license !== undefined && {license: asset.license},
    };
    return {kind: "custom", entry};
};

const restoreMusic = async function restoreMusic(
    opened: OpenedPackage,
    tracks: readonly BuiltinTrack[],
): Promise<{
    music: MusicChoice;
    musicStart: number;
    extraMusic: ExtraMusicTrack[];
}> {
    const manifest = opened.manifest;
    if (!manifest.bgm) {
        return {music: {kind: "none"}, musicStart: 0, extraMusic: []};
    }
    const bgmTracks = bgmTracksOf(manifest.bgm);
    const resolved: {
        track: MusicTrackRef;
        start: number;
    }[] = [];
    for (const item of bgmTracks) {
        const asset = manifest.assets.find((a) => a.id === item.assetId);
        if (!asset) {
            continue;
        }
        resolved.push({
            track: await restoreTrackRef(opened, asset, tracks),
            start: item.start ?? (resolved.length === 0 ? manifest.bgm.start ?? 0 : 0),
        });
    }
    if (resolved.length === 0) {
        return {music: {kind: "none"}, musicStart: 0, extraMusic: []};
    }
    const [first, ...rest] = resolved;
    return {
        music: first!.track,
        musicStart: first!.start,
        extraMusic: rest,
    };
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** generator.plan 的外形是否像 PagePlan[]（来自文件，先确认再用；内容是否合法由 planProblems 检查） */
const looksLikePlan = function looksLikePlan(plan: unknown): plan is PagePlan[] {
    return (
        Array.isArray(plan)
        && plan.every((page) => isRecord(page) && Array.isArray(page.items) && page.items.every((item) => isRecord(item) && typeof item.assetId === "string"))
    );
};

/** 还原手动编排：generator.plan 合法（外形对、每个素材恰好用一次、取值在范围内）才采用，素材 key 是它在 media 里的位置加 1 */
const restorePages = function restorePages(plan: unknown, assets: readonly Asset[]): EditorPage[] | null {
    if (!looksLikePlan(plan)) {
        return null;
    }
    const media = assets.map((a) => ({id: a.id, type: a.type as "image" | "video"}));
    if (planProblems(plan, media) !== null) {
        return null;
    }
    return pagesFromPlan(plan, new Map(assets.map((a, index) => [a.id, index + 1])));
};

/** 读出包里的素材并还原设置。有合法的 generator.plan 时还原手动编排，否则页的版式、转场、时长由生成器重新生成 */
export const restorePackage = async function restorePackage(opened: OpenedPackage, options: RestoreOptions): Promise<RestoredPackage> {
    const manifest = opened.manifest;
    const counters = {image: 0, video: 0};
    const media: EditorMediaInput[] = [];
    let totalBytes = 0;

    const assets = assetsInFirstAppearanceOrder(manifest);
    for (const asset of assets) {
        const type = asset.type as "image" | "video";
        let blob = await opened.readBlob(asset.src);
        totalBytes += blob.size;
        if (options.maxTotalBytes !== undefined && totalBytes > options.maxTotalBytes) {
            throw new RestoreError("too-large");
        }
        counters[type] += 1;
        // 0.2 的包带 mimeType 和 source；0.1 的包由扩展名推断，并视为最终文件（本来就是基准格式）
        let mimeType = asset.mimeType ?? mimeForPath(asset.src);
        const source = asset.source ?? {mimeType, transcoded: false};
        // 本工具转码过的 H.264 可能被写成级别 5.0。打开时改回码流实际需要的级别，重新保存即修好
        if (type === "video" && source.transcoded && mimeType.includes("avc1")) {
            const patched = await patchAvcLevel(blob, {fps: VIDEO_MAX_FPS, bitrate: VIDEO_BITRATE});
            if (patched.changed && patched.levelIdc !== undefined) {
                blob = patched.blob;
                mimeType = codecMimeWithLevel(mimeType, patched.levelIdc);
            }
        }
        media.push({
            fileName: options.serialName(type, counters[type]),
            type,
            blob,
            mimeType,
            source,
            final: asset.source === undefined || asset.source.transcoded,
            width: asset.width ?? 0,
            height: asset.height ?? 0,
            ...asset.duration !== undefined && {duration: asset.duration},
            ...asset.hasAudio !== undefined && {hasAudio: asset.hasAudio},
            ...asset.capturedAt !== undefined && {capturedAt: asset.capturedAt},
        });
    }

    const generator = manifest.generator;
    const templateId = TEMPLATES.some((t) => t.id === generator?.templateId) ? (generator?.templateId as string) : TEMPLATES[0]!.id;
    const seed = Number.isInteger(generator?.seed) ? (generator?.seed as number) : options.fallbackSeed;
    const pages = restorePages(generator?.plan, assets);

    return {
        content: {
            media,
            title: manifest.title,
            aspect: manifest.canvas.aspectRatio,
            templateId,
            transition: TRANSITION_CHOICES.find((choice) => choice === generator?.transition) ?? "auto",
            length: "long",
            subtitle: manifest.subtitle ?? "",
            showTitle: manifest.titleCard !== undefined,
            look: KNOWN_LOOKS.find((look) => look === manifest.look) ?? "original",
            musicVolume: manifest.bgm?.volume ?? 1,
            fitMusic: false,
            videoVolume: videoVolumeOf(manifest),
            // 旧包没有 duck：按新影片的默认打开压低；写过 duck 的包按它是否小于 1
            duckMusic: manifest.bgm?.duck === undefined ? true : manifest.bgm.duck < 1,
            seed,
            coverPageIndex: (() => {
                const index = generator?.coverPageIndex;
                return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < manifest.pages.length
                    ? index
                    : null;
            })(),
            pages,
            ...await restoreMusic(opened, options.builtinTracks ?? BUILTIN_TRACKS),
        },
        layoutMayDiffer: pages === null && (generator?.name !== GENERATOR_NAME || !Number.isInteger(generator?.seed)),
    };
};
