import {CANVAS_SIZE, defaultAspectRatio, generateManifest, planPages, type AspectRatio, type AssetSource, type CaptionInput, type Manifest, type Look, type MediaInput, type PagePlan, type TransitionChoice} from "@qyplayer/core";
import {writePackage} from "@qyplayer/qyp";
import {captionAssetId, captionPath, clampCaptionText, renderCaption, type CaptionRequest} from "./caption";
import {extensionForMimeType} from "./mediaType";
import {TITLE_ASSET_ID, TITLE_PATH, renderTitleCard, type TitleCardRequest} from "./titleCard";

/** 写进清单 generator.version 的应用版本；测试环境没有构建时注入的常量，用 0.0.0 */
const APP_VERSION = typeof __APP_VERSION__ === "undefined" ? "0.0.0" : __APP_VERSION__;

/** 已导入、可以放进影片的图片或视频：播放文件是原始文件的原样字节，或转码后的结果（见 source） */
export interface MediaEntry {
    /** 原文件名，用于排序的次级键和界面显示 */
    fileName: string;
    type: "image" | "video";
    blob: Blob;
    /** blob 的类型，写法见 docs/dev-0.3.0.md 4.3（含编码信息） */
    mimeType: string;
    /** 用户选的原始文件的类型，以及 blob 是否由它转码得到 */
    source: AssetSource;
    width: number;
    height: number;
    /** 视频必需，秒 */
    duration?: number;
    hasAudio?: boolean;
    /** 拍摄时间，UTC 的 ISO 8601 */
    capturedAt?: string;
    /** 拍摄时间其实是文件的修改时间（读不到 EXIF 或容器时间），界面要标注 */
    capturedAtFromModified?: boolean;
    /** 原始文件的大小（字节）；手机的素材总量限制按它累计。缺省时用 blob 的大小 */
    originalBytes?: number;
}

export interface MusicEntry {
    blob: Blob;
    /** blob 的类型，如 audio/mpeg、audio/mp4; codecs="mp4a.40.2" */
    mimeType: string;
    /** 缺省表示原样使用（transcoded 为 false） */
    source?: AssetSource;
    duration: number;
    title?: string;
    license?: string;
}

/** 歌单里的一首，带该段自己的起点 */
export interface MusicPlaylistEntry {
    entry: MusicEntry;
    start: number;
}

export interface BuildOptions {
    /** 按列表顺序使用，不再按拍摄时间重排 */
    media: readonly MediaEntry[];
    music?: MusicEntry;
    /**
     * 多首顺序配乐。有则优先于 music + musicStart。
     * 一首时仍写格式 0.5；多于一首时写格式 0.6。
     */
    musicPlaylist?: readonly MusicPlaylistEntry[];
    /** 缺省时按素材方向自动选择 */
    aspectRatio?: AspectRatio;
    templateId: string;
    /** 缺省表示转场跟随模板 */
    transition?: TransitionChoice;
    /** 缺省表示原片 */
    look?: Look;
    seed: number;
    /** 手动编排（单页编辑），素材用 idFor(位置) 的 id；缺省表示自动编排。给了就写进清单的 generator.plan */
    pages?: readonly PagePlan[];
    /** 整片的视频原声音量（0 到 1）；缺省时有配乐为 0，没有配乐为 1 */
    videoVolume?: number;
    /** 配乐音量（0 到 1），写进 bgm.volume；缺省 1 */
    musicVolume?: number;
    /** 有声视频页上配乐的增益（0 到 1），写进 bgm.duck；缺省 1 */
    duck?: number;
    /** 第一首配乐起点（秒），写进 bgm.start；缺省 0。musicPlaylist 有值时忽略 */
    musicStart?: number;
    /** 让整片时长对齐到这个秒数。缺省时仍按模板节奏 */
    fitSeconds?: number;
    /** 封面页下标（0 起），写进 generator.coverPageIndex；缺省不写（第 0 页） */
    coverPageIndex?: number | null;
    /** 缺省时用生成器的默认标题。空字符串写进清单，并且不画片头 */
    title?: string;
    /** 副标题；写进清单，用于重新打开时还原 */
    subtitle?: string;
    /** 画好的片头标题图片（与画布同尺寸的透明 PNG）；缺省则影片没有片头标题 */
    titleImage?: Blob;
    /** 已画好的每页说明图片，键是页下标；缺省或某页无条目则该页没有说明 */
    captionImages?: ReadonlyMap<number, Blob>;
    /** 默认标题里“日期 + 词”的词，界面按语言传入 */
    defaultTitleWord?: string;
}

/** 要放进包里的一个文件 */
export interface BlobFile {
    path: string;
    data: Blob;
}

export interface BuiltPackage {
    blob: Blob;
    manifest: Manifest;
}

/** 第 index 个素材在清单里的 id（m001、m002……） */
export const idFor = function idFor(index: number): string {
    return `m${String(index + 1).padStart(3, "0")}`;
};

/** 包内扩展名按 4.3 的表取；表外的类型（只可能来自别的程序生成的包）退回该类型的通用扩展名，播放器以 mimeType 为准 */
const extensionFor = function extensionFor(entry: MediaEntry): string {
    return extensionForMimeType(entry.mimeType) ?? (entry.type === "image" ? ".jpg" : ".mp4");
};

/** 第 index 个素材交给生成器的描述；包内路径统一重命名为 media/m001.jpg 这样，不把用户的文件名带进路径 */
export const mediaInputOf = function mediaInputOf(entry: MediaEntry, index: number): MediaInput {
    const id = idFor(index);
    return {
        id,
        type: entry.type,
        src: `media/${id}${extensionFor(entry)}`,
        mimeType: entry.mimeType,
        source: entry.source,
        fileName: entry.fileName,
        width: entry.width,
        height: entry.height,
        ...entry.duration !== undefined && {duration: entry.duration},
        ...entry.hasAudio !== undefined && {hasAudio: entry.hasAudio},
        ...entry.capturedAt !== undefined && {capturedAt: entry.capturedAt},
    };
};

/** 画面比例：指定了用指定的，否则按素材方向自动选 */
const aspectOf = function aspectOf(options: Pick<BuildOptions, "media" | "aspectRatio">): AspectRatio {
    return options.aspectRatio ?? defaultAspectRatio(options.media.map(mediaInputOf));
};

/** 只做自动编排（不打包）：输入与 planPackage 里的自动编排完全相同，所以结果相同 */
export const planPagesFor = function planPagesFor(options: Pick<BuildOptions, "media" | "aspectRatio" | "templateId" | "seed" | "transition">): PagePlan[] {
    return planPages({
        media: options.media.map(mediaInputOf),
        aspectRatio: aspectOf(options),
        templateId: options.templateId,
        seed: options.seed,
        keepOrder: true,
        ...options.transition && {transition: options.transition},
    });
};

/** 按列表顺序生成清单，并列出要放进包里的文件。 */
export const planPackage = function planPackage(options: BuildOptions): {
    manifest: Manifest;
    files: BlobFile[];
} {
    const media = options.media.map(mediaInputOf);
    const files: BlobFile[] = options.media.map((entry, index) => ({path: media[index]!.src, data: entry.blob}));

    const playlist = options.musicPlaylist && options.musicPlaylist.length > 0
        ? options.musicPlaylist
        : options.music
            ? [{entry: options.music, start: options.musicStart ?? 0}]
            : [];
    const musicInputs = playlist.map((item, index) => {
        const entry = item.entry;
        const id = index === 0 ? "bgm" : `bgm${index + 1}`;
        const src = `audio/${id}${extensionForMimeType(entry.mimeType) ?? ".mp3"}`;
        files.push({path: src, data: entry.blob});
        const start = Math.max(0, Math.min(item.start, Math.max(0, Math.floor(entry.duration) - 1)));
        return {
            id,
            src,
            mimeType: entry.mimeType,
            source: entry.source ?? {mimeType: entry.mimeType, transcoded: false},
            duration: entry.duration,
            ...entry.title !== undefined && {title: entry.title},
            ...entry.license !== undefined && {license: entry.license},
            ...index === 0 && options.musicVolume !== undefined && {volume: options.musicVolume},
            ...index === 0 && options.duck !== undefined && {duck: options.duck},
            start,
        };
    });

    const titleGiven = options.title !== undefined;
    const title = options.title?.trim() ?? "";
    const subtitle = options.subtitle?.trim();
    const aspectRatio = aspectOf(options);
    const canvasSize = CANVAS_SIZE[aspectRatio];
    if (options.titleImage) {
        files.push({path: TITLE_PATH, data: options.titleImage});
    }
    const captions = new Map<number, CaptionInput>();
    if (options.captionImages && options.pages) {
        for (const [index, blob] of options.captionImages) {
            const text = clampCaptionText(options.pages[index]?.caption ?? "");
            if (text === "") {
                continue;
            }
            const id = captionAssetId(index);
            const src = captionPath(index);
            files.push({path: src, data: blob});
            captions.set(index, {id, src, mimeType: "image/png", ...canvasSize, text});
        }
    }
    const manifest = generateManifest({
        media,
        aspectRatio,
        ...options.titleImage && {titleCard: {id: TITLE_ASSET_ID, src: TITLE_PATH, mimeType: "image/png", ...canvasSize}},
        ...captions.size > 0 && {captions},
        // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
        ...subtitle && {subtitle},
        templateId: options.templateId,
        seed: options.seed,
        keepOrder: true,
        ...options.pages && {pages: options.pages},
        ...options.transition && {transition: options.transition},
        ...options.look && {look: options.look},
        ...titleGiven && {title},
        // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
        ...options.defaultTitleWord && {defaultTitleWord: options.defaultTitleWord},
        ...musicInputs.length === 1 && {music: musicInputs[0]},
        ...musicInputs.length > 1 && {musicPlaylist: musicInputs},
        ...options.videoVolume !== undefined && {videoVolume: options.videoVolume},
        ...options.fitSeconds !== undefined && options.fitSeconds > 0 && {fitSeconds: options.fitSeconds},
        generator: {name: "qyPlayer web", version: APP_VERSION},
    });
    // 手动编排写进 generator.plan（私有数据，播放器不读），重新打开时据此还原
    if (options.pages && manifest.generator) {
        manifest.generator.plan = options.pages;
    }
    // 封面页：仅在用户选过时写入；缺省表示第 0 页
    if (manifest.generator && options.coverPageIndex !== undefined && options.coverPageIndex !== null) {
        manifest.generator.coverPageIndex = options.coverPageIndex;
    }
    return {manifest, files};
};

/** 画片头标题图片的函数；测试里可以换成假的 */
export type RenderTitleImage = (request: TitleCardRequest) => Promise<Blob>;
/** 画每页说明图片的函数；测试里可以换成假的 */
export type RenderCaptionImage = (request: CaptionRequest) => Promise<Blob>;

/**
 * 同 planPackage，但按需先量一次画布尺寸，再画片头标题和每页说明，最后生成带图片的清单。
 * 没勾选标题或标题为空时不放片头图；说明文字为空的页不生成图片。
 */
export const planPackageWithTitle = async function planPackageWithTitle(
    options: BuildOptions,
    show: boolean,
    render: RenderTitleImage = renderTitleCard,
    renderPageCaption: RenderCaptionImage = renderCaption,
): Promise<{
    manifest: Manifest;
    files: BlobFile[];
}> {
    const first = planPackage(options);
    const {width, height} = first.manifest.canvas;
    const needTitle = show && first.manifest.title.trim() !== "";
    const captionImages = new Map<number, Blob>();
    if (options.pages) {
        for (const [index, page] of options.pages.entries()) {
            const text = clampCaptionText(page.caption ?? "");
            if (text === "") {
                continue;
            }
            captionImages.set(index, await renderPageCaption({text, width, height}));
        }
    }
    if (!needTitle && captionImages.size === 0) {
        return first;
    }
    const titleImage = needTitle
        ? await render({title: first.manifest.title, subtitle: first.manifest.subtitle ?? "", width, height})
        : undefined;
    return planPackage({
        ...options,
        ...titleImage && {titleImage},
        ...captionImages.size > 0 && {captionImages},
    });
};

/** 按列表顺序生成清单并打成 .qyp */
export const buildPackage = async function buildPackage(options: BuildOptions): Promise<BuiltPackage> {
    const {manifest, files} = planPackage(options);
    return {blob: await writePackage(manifest, files), manifest};
};
