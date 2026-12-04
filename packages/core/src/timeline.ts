import {bgmTracksOf, type Direction, type Fit, type Frame, type Item, type Manifest, type Motion, type Page} from "./manifest";

/** 画布归一化坐标下的矩形：与 Frame 同义，坐标和尺寸都是画布宽高的比例 */
export type Rect = Frame;

export interface Layer {
    /** 特殊图层：backdrop 是页的模糊背景；title 是片头标题；caption 是每页说明（二者都盖满画布、画在滤镜之后）；缺省为普通素材层 */
    role?: "backdrop" | "title" | "caption";
    pageId: string;
    assetId: string;
    kind: "image" | "video";
    fit: Fit;
    /** 裁切区域：整页变换后的格子范围。内容只在此范围内可见 */
    clip: Rect;
    /** 内容矩形：格子经入场动画和整页变换后的位置与大小。素材按 fit 填入此矩形 */
    rect: Rect;
    opacity: number;
    /** 绕画布中心的旋转角（弧度，顺时针为正）；缺省为 0。裁切区域和内容矩形一起转 */
    rotation?: number;
    /** 仅视频：应显示的素材时间点（秒） */
    videoTime?: number;
}

export interface FrameState {
    /** 已限制在 [0, duration] 内的时间 */
    time: number;
    pageIndex: number;
    /** 绘制顺序：先画的在下。转场期间上一页在下，当前页在上 */
    layers: Layer[];
}

/** 统一的缓入缓出曲线（PRD 7.5：v0.1 所有动画共用，不可配置） */
export const easeInOut = function easeInOut(p: number): number {
    const x = Math.min(1, Math.max(0, p));
    return x < 0.5 ? 4 * x * x * x : 1 - (Math.pow((-2 * x) + 2, 3) / 2);
};

const ZOOM_FROM = 0.9; // 新页 / 入场 scale 的起始比例
const ZOOM_OUT_TO = 1.1; // zoom 转场中上一页放大到的比例
const ROTATE_DEGREES = 6; // rotate 转场的旋转角度
const ROTATE_SCALE = 1.15; // rotate 转场中新页起始、上一页结束时的放大比例（减少转动时露出的角）

interface PageTransform {
    scale: number;
    offsetX: number;
    offsetY: number;
    opacity: number;
    /** 弧度，缺省为 0 */
    rotation?: number;
}

const IDENTITY: PageTransform = {scale: 1, offsetX: 0, offsetY: 0, opacity: 1};

const directionVector = function directionVector(direction: string | undefined): {
    dx: number;
    dy: number;
} {
    switch (direction as Direction | undefined) {
        case "right":
            return {dx: 1, dy: 0};
        case "up":
            return {dx: 0, dy: -1};
        case "down":
            return {dx: 0, dy: 1};
        case "left":
        default: // 缺省或未知方向按 left 处理
            return {dx: -1, dy: 0};
    }
};

/**
 * 转场期间新页与上一页的整页变换（PRD 8.1）。p 是已缓动的进度 0..1。
 * 未知的转场类型按 fade 处理（PRD 7.6）。
 * 上一页按字面“淡出”：不透明度 1-p；因此 fade/zoom 的中点会略暗于纯交叉淡化。
 */
const transitionTransforms = function transitionTransforms(
    type: string,
    direction: string | undefined,
    p: number,
): {
    incoming: PageTransform;
    outgoing: PageTransform;
} {
    switch (type) {
        case "none":
            return {incoming: IDENTITY, outgoing: {...IDENTITY, opacity: 0}};
        case "slide": {
            const {dx, dy} = directionVector(direction);
            // 新页沿 direction 移动：从相反一侧进入，把上一页推出画面
            return {
                incoming: {scale: 1, offsetX: -dx * (1 - p), offsetY: -dy * (1 - p), opacity: 1},
                outgoing: {scale: 1, offsetX: dx * p, offsetY: dy * p, opacity: 1},
            };
        }
        case "zoom":
            return {
                incoming: {scale: ZOOM_FROM + ((1 - ZOOM_FROM) * p), offsetX: 0, offsetY: 0, opacity: p},
                outgoing: {scale: 1 + ((ZOOM_OUT_TO - 1) * p), offsetX: 0, offsetY: 0, opacity: 1 - p},
            };
        case "rotate": {
            // 新页从小角度转正、从放大状态收回并淡入；上一页转出、放大并淡出
            const angle = (ROTATE_DEGREES * Math.PI) / 180;
            return {
                incoming: {scale: ROTATE_SCALE + ((1 - ROTATE_SCALE) * p), offsetX: 0, offsetY: 0, opacity: p, rotation: angle * (1 - p)},
                outgoing: {scale: 1 + ((ROTATE_SCALE - 1) * p), offsetX: 0, offsetY: 0, opacity: 1 - p, rotation: -angle * p},
            };
        }
        case "fade":
        default:
            return {
                incoming: {...IDENTITY, opacity: p},
                outgoing: {...IDENTITY, opacity: 1 - p},
            };
    }
};

interface EnterState {
    opacity: number;
    scale: number;
    offsetX: number; // 单位：格子宽度
    offsetY: number; // 单位：格子高度
}

/** 单个素材的入场动画状态（PRD 8.3）。未知类型按 none 处理，即随页面直接出现。 */
const enterState = function enterState(enter: NonNullable<Page["items"][number]["enter"]>, pageTime: number): EnterState {
    const shown: EnterState = {opacity: 1, scale: 1, offsetX: 0, offsetY: 0};
    if (enter.type !== "fade" && enter.type !== "slide" && enter.type !== "scale") {
        return shown;
    }

    const local = pageTime - (enter.delay ?? 0);
    const raw = enter.duration > 0 ? local / enter.duration : local >= 0 ? 1 : 0;
    if (local < 0) {
        return {opacity: 0, scale: enter.type === "scale" ? ZOOM_FROM : 1, offsetX: 0, offsetY: 0};
    }
    const p = easeInOut(raw);

    switch (enter.type) {
        case "fade":
            return {...shown, opacity: p};
        case "scale":
            return {...shown, opacity: p, scale: ZOOM_FROM + ((1 - ZOOM_FROM) * p)};
        case "slide": {
            // 素材沿 direction 移动：从格子外相反一侧滑入，裁切在格子内，所以视觉上是从格子边缘划入
            const {dx, dy} = directionVector(enter.direction);
            return {...shown, offsetX: -dx * (1 - p), offsetY: -dy * (1 - p)};
        }
    }
};

/** Ken Burns 在页内时刻 pageTime 的状态：整页时长内从 from 匀速变到 to；没有 motion 时不变 */
const motionState = function motionState(motion: Motion | undefined, pageTime: number, pageDuration: number): {
    scale: number;
    x: number;
    y: number;
} {
    if (!motion) {
        return {scale: 1, x: 0, y: 0};
    }
    const p = pageDuration > 0 ? Math.min(1, Math.max(0, pageTime / pageDuration)) : 1;
    const lerp = (a: number, b: number): number => a + ((b - a) * p);
    return {scale: lerp(motion.from.scale, motion.to.scale), x: lerp(motion.from.x, motion.to.x), y: lerp(motion.from.y, motion.to.y)};
};

const transformRect = function transformRect(r: Rect, t: PageTransform): Rect {
    return {
        x: 0.5 + ((r.x - 0.5) * t.scale) + t.offsetX,
        y: 0.5 + ((r.y - 0.5) * t.scale) + t.offsetY,
        w: r.w * t.scale,
        h: r.h * t.scale,
    };
};

const FULL_CANVAS: Rect = {x: 0, y: 0, w: 1, h: 1};

/** 页是否会露出画布背景：多于一个素材（拼图），或有完整显示（contain）的素材 */
const pageNeedsBackdrop = function pageNeedsBackdrop(page: Page): boolean {
    return page.items.length > 1 || page.items.some((item) => item.fit === "contain");
};

const pageLayers = function pageLayers(
    manifest: Manifest,
    page: Page,
    pageTime: number,
    pageTransform: PageTransform,
): Layer[] {
    const layers: Layer[] = [];
    for (const item of page.items) {
        const asset = manifest.assets.find((a) => a.id === item.assetId);
        if (!asset || (asset.type !== "image" && asset.type !== "video")) {
            continue;
        }

        const enter = item.enter ? enterState(item.enter, pageTime) : {opacity: 1, scale: 1, offsetX: 0, offsetY: 0};
        const motion = motionState(item.motion, pageTime, page.duration);
        const f = item.frame;
        const cell: Rect = f;
        // 入场动画与 Ken Burns 叠加：缩放相乘，偏移相加（偏移以格子宽、高为单位）
        const scale = enter.scale * motion.scale;
        const content: Rect = {
            x: f.x + (f.w / 2) + ((enter.offsetX + motion.x) * f.w) - ((f.w * scale) / 2),
            y: f.y + (f.h / 2) + ((enter.offsetY + motion.y) * f.h) - ((f.h * scale) / 2),
            w: f.w * scale,
            h: f.h * scale,
        };

        const layer: Layer = {
            pageId: page.id,
            assetId: item.assetId,
            kind: asset.type,
            fit: item.fit ?? "cover",
            clip: transformRect(cell, pageTransform),
            rect: transformRect(content, pageTransform),
            opacity: pageTransform.opacity * enter.opacity,
        };
        // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
        if (pageTransform.rotation) {
            layer.rotation = pageTransform.rotation;
        }
        if (asset.type === "video") {
            // 素材不够长时停在最后一帧
            const wanted = (item.clipStart ?? 0) + Math.max(0, pageTime);
            layer.videoTime = asset.duration === undefined ? wanted : Math.min(wanted, asset.duration);
        }
        layers.push(layer);
    }

    // 格式 0.3：留空处画模糊背景。取页里第一个素材，铺满画面，跟随整页变换，画在所有素材层下面
    const first = layers[0];
    if (manifest.canvas.backdrop === "blur" && first && pageNeedsBackdrop(page)) {
        const backdrop: Layer = {
            role: "backdrop",
            pageId: page.id,
            assetId: first.assetId,
            kind: first.kind,
            fit: "cover",
            clip: transformRect(FULL_CANVAS, pageTransform),
            rect: transformRect(FULL_CANVAS, pageTransform),
            opacity: pageTransform.opacity,
        };
        // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
        if (pageTransform.rotation) {
            backdrop.rotation = pageTransform.rotation;
        }
        if (first.videoTime !== undefined) {
            backdrop.videoTime = first.videoTime;
        }
        layers.unshift(backdrop);
    }

    // 格式 0.5：页说明。相对页内时间淡入淡出，不透明度再乘整页变换；几何上仍盖满画布（与 title 相同，渲染器不按 rect 变形）
    const caption = page.caption;
    if (caption) {
        const fadeIn = caption.fadeIn > 0 ? pageTime / caption.fadeIn : 1;
        const fadeOut = caption.fadeOut > 0 ? (page.duration - pageTime) / caption.fadeOut : 1;
        const opacity = Math.min(1, fadeIn, fadeOut) * pageTransform.opacity;
        if (opacity > 0) {
            const layer: Layer = {
                role: "caption",
                pageId: page.id,
                assetId: caption.assetId,
                kind: "image",
                fit: "cover",
                clip: FULL_CANVAS,
                rect: FULL_CANVAS,
                opacity,
            };
            // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
            if (pageTransform.rotation) {
                layer.rotation = pageTransform.rotation;
            }
            layers.push(layer);
        }
    }
    return layers;
};

/**
 * 时间线引擎的核心纯函数：给定清单和时间 t，返回这一刻需要绘制的全部图层。
 * 预览和将来的 MP4 导出共用它，渲染器只负责按结果绘制。
 */
const titleLayer = function titleLayer(manifest: Manifest, time: number): Layer | undefined {
    const card = manifest.titleCard;
    if (!card) {
        return undefined;
    }
    const local = time - card.start;
    if (local < 0 || local >= card.duration) {
        return undefined;
    }
    const fadeIn = card.fadeIn > 0 ? local / card.fadeIn : 1;
    const fadeOut = card.fadeOut > 0 ? (card.duration - local) / card.fadeOut : 1;
    const opacity = Math.min(1, fadeIn, fadeOut);
    if (opacity <= 0) {
        return undefined;
    }
    return {role: "title", pageId: "", assetId: card.assetId, kind: "image", fit: "cover", clip: FULL_CANVAS, rect: FULL_CANVAS, opacity};
};
const pagesStateAt = function pagesStateAt(manifest: Manifest, t: number): FrameState {
    const pages = manifest.pages;
    const time = Math.min(Math.max(t, 0), manifest.duration);

    let pageIndex = pages.length - 1;
    for (let i = 0; i < pages.length; i++) {
        const p = pages[i]!;
        if (time < p.start + p.duration) {
            pageIndex = i;
            break;
        }
    }
    const page = pages[pageIndex]!;
    const pageTime = time - page.start;

    const tr = page.transitionIn;
    const inTransition = tr !== undefined && tr.duration > 0 && pageTime < tr.duration;

    if (!inTransition) {
        return {time, pageIndex, layers: pageLayers(manifest, page, pageTime, IDENTITY)};
    }

    const p = easeInOut(pageTime / tr.duration);
    const {incoming, outgoing} = transitionTransforms(tr.type, tr.direction, p);
    const layers: Layer[] = [];
    const previous = pages[pageIndex - 1];
    if (previous) {
    // 上一页停在它最后一刻：入场动画已完成，视频停在末帧
        layers.push(...pageLayers(manifest, previous, previous.duration, outgoing));
    }
    layers.push(...pageLayers(manifest, page, pageTime, incoming));
    return {time, pageIndex, layers};
};
export const stateAt = function stateAt(manifest: Manifest, t: number): FrameState {
    const state = pagesStateAt(manifest, t);
    const title = titleLayer(manifest, state.time);
    if (title) {
        state.layers.push(title);
    }
    return state;
};

/** 整片的视频原声音量（格式 0.4）。清单没写时：有背景音乐为 0（视频静音），没有背景音乐为 1 */
export const videoVolumeOf = function videoVolumeOf(manifest: Manifest): number {
    return manifest.videoVolume ?? (manifest.bgm ? 0 : 1);
};

/** 有声视频页：整片原声音量大于 0，且页里有带音轨、没被静音的视频（PRD A-09） */
export const isSoundPage = function isSoundPage(manifest: Manifest, page: Page): boolean {
    if (videoVolumeOf(manifest) <= 0) {
        return false;
    }
    return page.items.some((item) => {
        if (item.muted === true) {
            return false;
        }
        const asset = manifest.assets.find((a) => a.id === item.assetId);
        return asset?.type === "video" && asset.hasAudio !== false;
    });
};

/** 有声视频页占的时间段，按时间升序；首尾相接的页并成一段 */
const soundSpans = function soundSpans(manifest: Manifest): {
    start: number;
    end: number;
}[] {
    const spans: {
        start: number;
        end: number;
    }[] = [];
    for (const page of manifest.pages) {
        if (!isSoundPage(manifest, page)) {
            continue;
        }
        const last = spans[spans.length - 1];
        const end = page.start + page.duration;
        if (last && page.start - last.end <= 1e-6) {
            last.end = end;
        } else {
            spans.push({start: page.start, end});
        }
    }
    return spans;
};

/** 配乐压低和恢复的过渡时长（秒）：有声视频页开始前这么久开始压低，结束后这么久恢复 */
export const BGM_DUCK_FADE_SECONDS = 0.5;

/**
 * 背景音乐在影片时间 t 的压低系数（PRD A-09）：在有声视频页内是 bgm.duck，离开越远越接近 1，
 * 距离达到 BGM_DUCK_FADE_SECONDS 时为 1。没有 bgm.duck、没有有声视频页时恒为 1。
 */
export const bgmDuckAt = function bgmDuckAt(manifest: Manifest, t: number): number {
    const duck = manifest.bgm?.duck ?? 1;
    if (duck >= 1) {
        return 1;
    }
    let distance = Number.POSITIVE_INFINITY;
    for (const span of soundSpans(manifest)) {
        distance = Math.min(distance, t < span.start ? span.start - t : Math.max(0, t - span.end));
    }
    return duck + ((1 - duck) * Math.min(1, distance / BGM_DUCK_FADE_SECONDS));
};

/** bgmDuckAt 这条分段线性曲线的全部折点（影片时间，秒，未排序）；导出时据此把曲线取成折线 */
export const bgmDuckKnots = function bgmDuckKnots(manifest: Manifest): number[] {
    const fade = BGM_DUCK_FADE_SECONDS;
    const spans = soundSpans(manifest);
    const knots: number[] = [];
    spans.forEach((span, index) => {
        knots.push(span.start - fade, span.start, span.end, span.end + fade);
        // 两段离得近时，恢复到一半就又开始压低，中点是折点
        const next = spans[index + 1];
        if (next && next.start - span.end < 2 * fade) {
            knots.push((span.end + next.start) / 2);
        }
    });
    return knots;
};

/**
 * 背景音乐的音量和首尾淡入淡出（PRD 第 9 节 A-03）：bgm.volume × 开头淡入 × 影片结尾淡出，不含压低。
 * 没有背景音乐时返回 0。
 */
export const bgmFadeGainAt = function bgmFadeGainAt(manifest: Manifest, t: number): number {
    const bgm = manifest.bgm;
    if (!bgm) {
        return 0;
    }
    const time = Math.min(Math.max(t, 0), manifest.duration);
    const volume = bgm.volume ?? 1;
    const fadeIn = bgm.fadeIn ?? 0;
    const fadeOut = bgm.fadeOut ?? 0;
    const inGain = fadeIn > 0 ? Math.min(1, time / fadeIn) : 1;
    const outGain = fadeOut > 0 ? Math.min(1, (manifest.duration - time) / fadeOut) : 1;
    return volume * inGain * outGain;
};

/** 背景音乐在影片时间 t 的音量：bgmFadeGainAt × bgmDuckAt。没有背景音乐时返回 0。 */
export const bgmGainAt = function bgmGainAt(manifest: Manifest, t: number): number {
    return manifest.bgm ? bgmFadeGainAt(manifest, t) * bgmDuckAt(manifest, t) : 0;
};

/** 多首顺序播放时，影片时间对应到哪一段、段内哪一秒 */
export interface BgmPlayback {
    assetId: string;
    position: number;
    trackIndex: number;
}

/** 一段配乐从起点起还能播多久 */
const trackPlayable = function trackPlayable(duration: number, start: number): number {
    return Math.max(0, duration - Math.max(0, start));
};

/**
 * 背景音乐在影片时间 t 应播哪一段、段内位置。
 * 单首：与旧算法相同（start + t，loop 时对曲长取模）。
 * 多首：按各段可播时长接力；loop 时整表循环，不循环且越出总长返回 null。
 */
export const bgmPlaybackAt = function bgmPlaybackAt(manifest: Manifest, t: number): BgmPlayback | null {
    const bgm = manifest.bgm;
    if (!bgm) {
        return null;
    }
    const tracks = bgmTracksOf(bgm);
    const time = Math.min(Math.max(t, 0), manifest.duration);

    if (tracks.length === 1) {
        const track = tracks[0]!;
        const asset = manifest.assets.find((a) => a.id === track.assetId);
        if (!asset || asset.duration === undefined) {
            return null;
        }
        const start = track.start ?? bgm.start ?? 0;
        const position = start + time;
        // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
        if (bgm.loop) {
            return {assetId: track.assetId, position: position % asset.duration, trackIndex: 0};
        }
        return position < asset.duration ? {assetId: track.assetId, position, trackIndex: 0} : null;
    }

    const segments: {
        assetId: string;
        start: number;
        playable: number;
        duration: number;
    }[] = [];
    for (const track of tracks) {
        const asset = manifest.assets.find((a) => a.id === track.assetId);
        if (!asset || asset.duration === undefined) {
            return null;
        }
        const start = track.start ?? 0;
        const playable = trackPlayable(asset.duration, start);
        if (playable <= 0) {
            continue;
        }
        segments.push({assetId: track.assetId, start, playable, duration: asset.duration});
    }
    if (segments.length === 0) {
        return null;
    }
    const total = segments.reduce((sum, segment) => sum + segment.playable, 0);
    let offset = time;
    // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
    if (bgm.loop) {
        offset = offset % total;
    } else if (offset >= total) {
        return null;
    }
    let cursor = 0;
    for (let index = 0; index < segments.length; index++) {
        const segment = segments[index]!;
        if (offset < cursor + segment.playable) {
            const position = segment.start + (offset - cursor);
            return {assetId: segment.assetId, position, trackIndex: index};
        }
        cursor += segment.playable;
    }
    const last = segments[segments.length - 1]!;
    return {assetId: last.assetId, position: last.start + last.playable - 1e-6, trackIndex: segments.length - 1};
};

/** 背景音乐在影片时间 t 应处的音频位置（秒）。多首时是当前段内位置；需要知道哪一首时用 bgmPlaybackAt。 */
export const bgmPositionAt = function bgmPositionAt(manifest: Manifest, t: number): number | null {
    return bgmPlaybackAt(manifest, t)?.position ?? null;
};

/** 视频原声每页开头淡入、结尾淡出的时长（秒，docs/dev-0.3.0.md T-21） */
export const VIDEO_AUDIO_FADE_SECONDS = 0.1;

/**
 * 视频页原声每页首尾的淡入淡出（A-05）：页开头 FADE 秒内线性淡入，结尾 FADE 秒内线性淡出。
 * `localTime` 是相对该页开始的秒数；结果在 0 到 1 之间。预览和导出共用。
 */
export const videoAudioGain = function videoAudioGain(localTime: number, pageDuration: number): number {
    const fade = VIDEO_AUDIO_FADE_SECONDS;
    const gain = Math.min(1, localTime / fade) * Math.min(1, (pageDuration - localTime) / fade);
    return Math.min(1, Math.max(0, gain));
};

/**
 * 页里一个视频的原声增益：整片原声音量 × 每页首尾的淡入淡出；被静音的视频为 0。
 * `localTime` 是相对该页开始的秒数。播放和导出共用。
 */
export const videoSoundGain = function videoSoundGain(manifest: Manifest, page: Page, item: Item, localTime: number): number {
    return item.muted === true ? 0 : videoVolumeOf(manifest) * videoAudioGain(localTime, page.duration);
};
