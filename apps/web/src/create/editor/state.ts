// 制作器的编辑状态：素材列表、设置、撤销重做和“有未保存更改”的判断。
// 全部是纯函数：每个操作接收旧状态、返回新状态；没有变化时返回同一个对象（不产生历史）。规则见 docs/dev-0.3.0.md 3A.11。
import {GENERATOR_LIMITS, selectByLength, trimToMusic, type AspectRatio, type LengthChoice, type Look, type TransitionChoice} from "@qyplayer/core";
import type {MediaEntry, MusicEntry} from "../buildPackage";
import type {AppearancePack} from "../appearancePacks";
import {DEFAULT_BUILTIN_TRACK_ID, findBuiltinTrack} from "../builtinMusicInfo";
import {moveItem, sortByCapturedAt} from "../files";
import {applyTransitionToAll, autoPages, fillCaptionsFromDates, followPageOrder, reconcilePages, type EditorPage, type PageContext, type PlanningInput} from "./pages";

/** 撤销栈最多保留的步数（3A.11） */
export const MAX_HISTORY = 50;
/** 标题连续输入时，两次输入间隔不超过这个毫秒数就合并为一步（3A.11） */
export const TITLE_MERGE_MS = 1000;
/** 滑块等连续调整同一项时，两次调整间隔不超过这个毫秒数就合并为一步（docs/dev-0.4.1.md 5） */
export const TWEAK_MERGE_MS = 1000;
/** 打开“自动压低配乐”时，有声视频页上配乐的增益（docs/dev-0.6.0.md 1） */
export const DUCKED_MUSIC_GAIN = 0.3;

/** 列表里的一个素材 */
export interface EditorMedia extends MediaEntry {
    /** 在整个编辑过程中唯一，界面用它做列表 key、缩略图缓存的键 */
    key: number;
    /** 为真表示 blob 已是最终文件，保存时不再转码（从包还原出来的素材） */
    final: boolean;
    /**
     * 连拍里没被默认留下的为 false。缺省表示采用。
     * 用户可以改回采用。不删除文件，只是不放进成片。
     */
    adopted?: boolean;
}

export type EditorMediaInput = Omit<EditorMedia, "key">;

export type AspectChoice = "auto" | AspectRatio;

/** 转场设置：auto 表示跟随模板 */
export type TransitionSetting = "auto" | TransitionChoice;

/** 滤镜设置：original 表示原片（清单里不写 look） */
export type LookSetting = "original" | Look;

export type MusicChoice =
    | {kind: "none"}
    | {
        kind: "builtin";
        trackId: string;
    }
    | {
        kind: "custom";
        entry: MusicEntry;
    };

/** 播放列表里的一首（不含「不用配乐」） */
export type MusicTrackRef =
    | {
        kind: "builtin";
        trackId: string;
    }
    | {
        kind: "custom";
        entry: MusicEntry;
    };

/** 第一首之后的配乐：按顺序接上，每段有自己的起点 */
export interface ExtraMusicTrack {
    track: MusicTrackRef;
    start: number;
}

/** 播放列表里的一段（含第一首） */
export interface MusicPlaylistItem {
    track: MusicTrackRef;
    start: number;
}

/** 一份完整的编辑内容；撤销重做保存的就是它的快照。不含转码开关（那是用户偏好，不进历史）。 */
export interface EditorDoc {
    media: readonly EditorMedia[];
    title: string;
    /** 副标题，可以为空 */
    subtitle: string;
    /** 是否在影片开头显示标题 */
    showTitle: boolean;
    aspect: AspectChoice;
    templateId: string;
    transition: TransitionSetting;
    look: LookSetting;
    /** 影片时长档位；只决定用哪些素材，不写进清单，重新打开一律是长 */
    length: LengthChoice;
    /** 第一首配乐；「不用」时 extraMusic 也应为空 */
    music: MusicChoice;
    /** 配乐音量，0 到 1。没选配乐时保留，选回来仍是这个值 */
    musicVolume: number;
    /** 第一首的配乐起点（秒）。没选配乐时保留，选回来仍是这个值 */
    musicStart: number;
    /** 第一首之后按顺序播放的配乐；空表示只有一首或不用 */
    extraMusic: readonly ExtraMusicTrack[];
    /** 为真时，整片时长对齐当前歌单从各段起点到结束的总长度。不写进包格式 */
    fitMusic: boolean;
    /** 整片的视频原声音量，0 到 1 */
    videoVolume: number;
    /** 视频有声音时把配乐压到 DUCKED_MUSIC_GAIN */
    duckMusic: boolean;
    seed: number;
    /**
     * 封面取自第几页（0 起）。null 表示默认第 0 页（与旧包、未选过封面相同）。
     * 记在 generator.coverPageIndex；不改包格式公共字段。
     */
    coverPageIndex: number | null;
    /** 单页编辑后的手动编排；null 表示自动编排（素材 + 设置 + 种子决定整部影片）。素材用 EditorMedia.key 标识 */
    pages: readonly EditorPage[] | null;
}

/** 新建或打开时用来整体替换编辑内容；pages 里的素材 key 是素材在 media 里的位置加 1（loadEditor 就是这样编 key 的） */
export interface EditorContent extends Omit<EditorDoc, "media"> {
    media: readonly EditorMediaInput[];
}

interface HistoryEntry {
    /** 历史位置的编号，只用于判断“当前位置是不是上次保存的位置” */
    id: number;
    doc: EditorDoc;
}

export interface EditorState {
    readonly past: readonly HistoryEntry[];
    readonly present: HistoryEntry;
    readonly future: readonly HistoryEntry[];
    /** 上次保存或打开时的历史位置；该位置已被挤出撤销栈时为 null（此后一直算有更改） */
    readonly savedId: number | null;
    readonly nextKey: number;
    readonly nextEntryId: number;
    /** 新建时使用的模板 */
    readonly defaultTemplateId: string;
    /** 最近一步是标题输入时，该次输入的时间；用于合并连续输入 */
    readonly lastTitleAt: number | null;
    /** 最近一步是滑块类调整时，调整的项和时间；用于合并连续调整 */
    readonly lastTweak: {
        key: string;
        at: number;
    } | null;
}

const initialDoc = function initialDoc(seed: number, templateId: string): EditorDoc {
    return {
        media: [],
        title: "",
        subtitle: "",
        showTitle: true,
        aspect: "auto",
        templateId,
        transition: "auto",
        look: "original",
        length: "long",
        music: {kind: "builtin", trackId: DEFAULT_BUILTIN_TRACK_ID},
        musicVolume: 1,
        musicStart: 0,
        extraMusic: [],
        fitMusic: false,
        videoVolume: 1,
        duckMusic: true,
        seed,
        coverPageIndex: null,
        pages: null,
    };
};

/** 把第 from 页挪到 to 后，封面下标跟着页走 */
export const coverAfterMove = function coverAfterMove(cover: number | null, from: number, to: number): number | null {
    if (cover === null || from === to) {
        return cover;
    }
    if (cover === from) {
        return to;
    }
    if (from < to && cover > from && cover <= to) {
        return cover - 1;
    }
    if (from > to && cover >= to && cover < from) {
        return cover + 1;
    }
    return cover;
};

/** 删除第 removed 页后：封面页被删则回到默认；其后的页下标减一 */
export const coverAfterRemove = function coverAfterRemove(cover: number | null, removed: number): number | null {
    if (cover === null) {
        return null;
    }
    if (cover === removed) {
        return null;
    }
    return cover > removed ? cover - 1 : cover;
};

/** 合并第 index 与 index+1 页后的封面下标 */
export const coverAfterMerge = function coverAfterMerge(cover: number | null, index: number): number | null {
    if (cover === null) {
        return null;
    }
    if (cover === index || cover === index + 1) {
        return index;
    }
    return cover > index + 1 ? cover - 1 : cover;
};

/** 在第 index 页拆出新页（新页在 index+1）后的封面下标 */
export const coverAfterSplit = function coverAfterSplit(cover: number | null, index: number): number | null {
    if (cover === null) {
        return null;
    }
    return cover > index ? cover + 1 : cover;
};

/** 创建空的编辑状态；种子由调用方随机给出，保持函数纯净 */
export const createEditor = function createEditor(seed: number, defaultTemplateId: string): EditorState {
    return {
        past: [],
        present: {id: 0, doc: initialDoc(seed, defaultTemplateId)},
        future: [],
        savedId: 0,
        nextKey: 1,
        nextEntryId: 1,
        defaultTemplateId,
        lastTitleAt: null,
        lastTweak: null,
    };
};

export const currentDoc = (state: EditorState): EditorDoc => state.present.doc;
export const canUndo = (state: EditorState): boolean => state.past.length > 0;
export const canRedo = (state: EditorState): boolean => state.future.length > 0;
export const isDirty = (state: EditorState): boolean => state.present.id !== state.savedId;

/** 所有历史快照里还被引用的素材文件；不在其中的文件可以释放缩略图等资源 */
export const referencedBlobs = function referencedBlobs(state: EditorState): Set<Blob> {
    const blobs = new Set<Blob>();
    for (const entry of [...state.past, state.present, ...state.future]) {
        for (const media of entry.doc.media) {
            blobs.add(media.blob);
        }
    }
    return blobs;
};

const commit = function commit(state: EditorState, doc: EditorDoc, titleAt: number | null = null, tweak: EditorState["lastTweak"] = null): EditorState {
    const past = [...state.past, state.present].slice(-MAX_HISTORY);
    return {
        ...state,
        past,
        present: {id: state.nextEntryId, doc},
        future: [],
        nextEntryId: state.nextEntryId + 1,
        lastTitleAt: titleAt,
        lastTweak: tweak,
    };
};

const trackDurationOf = function trackDurationOf(track: MusicTrackRef): number | undefined {
    return track.kind === "custom" ? track.entry.duration : findBuiltinTrack(track.trackId)?.duration;
};

/** 当前编辑内容对应的配乐播放列表（第一首 + extraMusic） */
export const musicPlaylistOf = function musicPlaylistOf(doc: Pick<EditorDoc, "music" | "musicStart" | "extraMusic">): MusicPlaylistItem[] {
    if (doc.music.kind === "none") {
        return [];
    }
    return [
        {track: doc.music, start: doc.musicStart},
        ...doc.extraMusic,
    ];
};

/** 歌单从各段起点到结束还能播多少秒。没打开跟曲、或没有配乐时是 null */
export const musicPlayableSeconds = function musicPlayableSeconds(
    doc: Partial<Pick<EditorDoc, "fitMusic" | "music" | "musicStart" | "extraMusic">>,
): number | null {
    if (doc.fitMusic !== true || doc.music === undefined || doc.music.kind === "none") {
        return null;
    }
    const playlist = musicPlaylistOf({
        music: doc.music,
        musicStart: doc.musicStart ?? 0,
        extraMusic: doc.extraMusic ?? [],
    });
    let total = 0;
    for (const item of playlist) {
        const duration = trackDurationOf(item.track);
        if (duration === undefined || !(duration > 0)) {
            return null;
        }
        const playable = duration - Math.max(0, item.start);
        if (!(playable > 0)) {
            return null;
        }
        total += playable;
    }
    return total > 0 ? total : null;
};

/** 入选的素材。连拍未采用的不参与。大约 N 分钟时没有拍摄时间的排在最后。跟曲时再按歌曲能撑住的长度少留几张 */
export const selectedMedia = function selectedMedia(
    doc: Pick<EditorDoc, "media" | "length"> & Partial<Pick<EditorDoc, "fitMusic" | "music" | "musicStart" | "extraMusic">>,
): EditorMedia[] {
    const pool = doc.media.filter((item) => item.adopted !== false);
    const indexes = selectByLength(pool.map((item) => ({
        capturedAt: item.capturedAt,
        bytes: item.originalBytes ?? item.blob.size,
        type: item.type,
        duration: item.duration,
    })), doc.length);
    let chosen = indexes.map((index) => pool[index]!);
    const playable = musicPlayableSeconds(doc);
    if (playable !== null) {
        chosen = trimToMusic(chosen, playable);
    }
    return chosen;
};
const planningInputOf = function planningInputOf(doc: EditorDoc): PlanningInput {
    return {...doc, media: selectedMedia(doc)};
};

const pageContextOf = function pageContextOf(doc: EditorDoc): PageContext {
    const videos = new Set(doc.media.filter((m) => m.type === "video").map((m) => m.key));
    return {isVideo: (key) => videos.has(key)};
};

/** 换一份素材列表；手动编排时让页跟着对齐（去掉没了的素材，新素材分页接在末尾） */
const withMedia = function withMedia(doc: EditorDoc, media: readonly EditorMedia[]): EditorDoc {
    const next = {...doc, media};
    if (doc.pages === null) {
        return next;
    }
    return {...next, pages: reconcilePages(doc.pages, planningInputOf(next), pageContextOf(next))};
};

export interface AddResult {
    state: EditorState;
    /** 因超过素材数量上限而没有加入的个数 */
    rejected: number;
}

/** 把素材追加到列表末尾；一次添加算一步 */
export const addMedia = function addMedia(state: EditorState, inputs: readonly EditorMediaInput[]): AddResult {
    const doc = state.present.doc;
    const room = Math.max(0, GENERATOR_LIMITS.maxMedia - doc.media.length);
    const accepted = inputs.slice(0, room);
    const rejected = inputs.length - accepted.length;
    if (accepted.length === 0) {
        return {state, rejected};
    }
    const added = accepted.map((input, index) => ({...input, key: state.nextKey + index}));
    const next = commit({...state, nextKey: state.nextKey + accepted.length}, withMedia(doc, [...doc.media, ...added]));
    return {state: next, rejected};
};

export const removeMedia = function removeMedia(state: EditorState, key: number): EditorState {
    const doc = state.present.doc;
    if (!doc.media.some((m) => m.key === key)) {
        return state;
    }
    return commit(state, withMedia(doc, doc.media.filter((m) => m.key !== key)));
};

/** 把第 from 项移到第 to 项的位置（拖动和 Alt+方向键都用它） */
export const moveMedia = function moveMedia(state: EditorState, from: number, to: number): EditorState {
    const doc = state.present.doc;
    if (from === to || from < 0 || to < 0 || from >= doc.media.length || to >= doc.media.length) {
        return state;
    }
    return commit(state, {...doc, media: moveItem(doc.media, from, to - from), pages: null});
};

/** 按拍摄时间升序重排整个列表 */
export const sortMediaByCapturedAt = function sortMediaByCapturedAt(state: EditorState): EditorState {
    const doc = state.present.doc;
    const sorted = sortByCapturedAt(doc.media, (m) => m);
    if (sorted.every((m, i) => m === doc.media[i])) {
        return state;
    }
    return commit(state, {...doc, media: sorted, pages: null});
};

export const setAspect = function setAspect(state: EditorState, aspect: AspectChoice): EditorState {
    const doc = state.present.doc;
    return doc.aspect === aspect ? state : commit(state, {...doc, aspect});
};

export const setTemplate = function setTemplate(state: EditorState, templateId: string): EditorState {
    const doc = state.present.doc;
    return doc.templateId === templateId ? state : commit(state, {...doc, templateId, pages: null});
};

export const setTransition = function setTransition(state: EditorState, transition: TransitionSetting): EditorState {
    const doc = state.present.doc;
    if (doc.transition === transition) {
        return state;
    }
    // 手动编排时，固定类型的全片转场覆盖各页的转场；选回“跟随模板”不改各页已有的转场
    const pages = doc.pages && transition !== "auto" ? applyTransitionToAll(doc.pages, transition) : doc.pages;
    return commit(state, {...doc, transition, pages});
};

export const setLength = function setLength(state: EditorState, length: LengthChoice): EditorState {
    const doc = state.present.doc;
    return doc.length === length ? state : commit(state, {...doc, length, pages: null});
};

/** 把连拍里未采用的一张改回采用，或再标成不采用。改的是谁入选，所以清掉手动编排 */
export const setAdopted = function setAdopted(state: EditorState, key: number, adopted: boolean): EditorState {
    const doc = state.present.doc;
    const index = doc.media.findIndex((item) => item.key === key);
    if (index < 0) {
        return state;
    }
    const item = doc.media[index]!;
    if ((item.adopted !== false) === adopted) {
        return state;
    }
    const media = doc.media.map((entry, i) => i === index ? {...entry, adopted} : entry);
    return commit(state, {...doc, media, pages: null});
};

/** 打开或关掉“让影片跟这首歌走完”。页的时长要重算，所以清掉手动编排 */
export const setFitMusic = function setFitMusic(state: EditorState, fitMusic: boolean): EditorState {
    const doc = state.present.doc;
    return doc.fitMusic === fitMusic ? state : commit(state, {...doc, fitMusic, pages: null});
};

export const setLook = function setLook(state: EditorState, look: LookSetting): EditorState {
    const doc = state.present.doc;
    return doc.look === look ? state : commit(state, {...doc, look});
};

const sameMusic = function sameMusic(a: MusicChoice, b: MusicChoice): boolean {
    if (a.kind !== b.kind) {
        return false;
    }
    if (a.kind === "builtin" && b.kind === "builtin") {
        return a.trackId === b.trackId;
    }
    if (a.kind === "custom" && b.kind === "custom") {
        return a.entry === b.entry;
    }
    return true;
};

/** 换成一首配乐（或不用）；会清空后面的顺序曲目，保持「单选一首」的旧交互 */
export const setMusic = function setMusic(state: EditorState, music: MusicChoice): EditorState {
    const doc = state.present.doc;
    const same = sameMusic(doc.music, music) && doc.extraMusic.length === 0;
    if (same) {
        return state;
    }
    return commit(state, {
        ...doc,
        music,
        extraMusic: [],
        ...doc.fitMusic ? {pages: null} : {},
    });
};

const sameTrackRef = function sameTrackRef(a: MusicTrackRef, b: MusicTrackRef): boolean {
    if (a.kind !== b.kind) {
        return false;
    }
    if (a.kind === "builtin" && b.kind === "builtin") {
        return a.trackId === b.trackId;
    }
    if (a.kind === "custom" && b.kind === "custom") {
        return a.entry === b.entry;
    }
    return false;
};

/** 在现有歌单末尾追加一首；当前是「不用」时变成这一首 */
export const appendMusicTrack = function appendMusicTrack(state: EditorState, track: MusicTrackRef, start = 0): EditorState {
    const doc = state.present.doc;
    const capped = Math.max(0, Math.round(start));
    if (doc.music.kind === "none") {
        return commit(state, {
            ...doc,
            music: track,
            musicStart: capped,
            extraMusic: [],
            ...doc.fitMusic ? {pages: null} : {},
        });
    }
    return commit(state, {
        ...doc,
        extraMusic: [...doc.extraMusic, {track, start: capped}],
        ...doc.fitMusic ? {pages: null} : {},
    });
};

/** 去掉歌单第 index 首（0 是第一首）。去掉后若空则变成不用配乐 */
export const removeMusicAt = function removeMusicAt(state: EditorState, index: number): EditorState {
    const doc = state.present.doc;
    const playlist = musicPlaylistOf(doc);
    if (index < 0 || index >= playlist.length) {
        return state;
    }
    const next = playlist.filter((_, i) => i !== index);
    if (next.length === 0) {
        return commit(state, {
            ...doc,
            music: {kind: "none"},
            extraMusic: [],
            ...doc.fitMusic ? {pages: null} : {},
        });
    }
    const [first, ...rest] = next;
    return commit(state, {
        ...doc,
        music: first!.track,
        musicStart: first!.start,
        extraMusic: rest,
        ...doc.fitMusic ? {pages: null} : {},
    });
};

/**
 * 一套外观：模板、整片滤镜、内置曲一步改完（docs/plan-next.md P1-1）。
 * 用户已经导入自己的配乐时不覆盖配乐；模板变了或跟曲且配乐变了时清掉手动编排。
 * 换成外观自带的内置曲时，顺带清掉后面追加的顺序曲目。
 */
export const setAppearance = function setAppearance(state: EditorState, pack: AppearancePack): EditorState {
    const doc = state.present.doc;
    const keepMusic = doc.music.kind === "custom";
    const nextMusic: MusicChoice = keepMusic ? doc.music : {kind: "builtin", trackId: pack.trackId};
    const nextExtra = keepMusic ? doc.extraMusic : [];
    const templateChanged = doc.templateId !== pack.templateId;
    const lookChanged = doc.look !== pack.look;
    const musicChanged = !sameMusic(doc.music, nextMusic) || nextExtra.length !== doc.extraMusic.length
        || nextExtra.some((item, i) => !sameTrackRef(item.track, doc.extraMusic[i]!.track) || item.start !== doc.extraMusic[i]!.start);
    if (!templateChanged && !lookChanged && !musicChanged) {
        return state;
    }
    const clearPages = templateChanged || (doc.fitMusic && musicChanged);
    return commit(state, {
        ...doc,
        templateId: pack.templateId,
        look: pack.look,
        music: nextMusic,
        extraMusic: nextExtra,
        ...clearPages ? {pages: null} : {},
    });
};

const unitVolume = (value: number): number => Math.min(1, Math.max(0, value));

/** 连续调整同一项、间隔不超过 TWEAK_MERGE_MS、且当前位置不是刚保存的位置时，合并到这一步 */
const tweakMerges = function tweakMerges(state: EditorState, key: string, at: number): boolean {
    const last = state.lastTweak;
    return last?.key === key && at - last.at <= TWEAK_MERGE_MS && state.present.id !== state.savedId;
};

const setVolumeField = function setVolumeField(state: EditorState, field: "musicVolume" | "videoVolume", value: number, at: number): EditorState {
    const doc = state.present.doc;
    const next = unitVolume(value);
    if (doc[field] === next) {
        return state;
    }
    const edited = {...doc, [field]: next};
    if (tweakMerges(state, field, at)) {
        return {...state, present: {id: state.present.id, doc: edited}, lastTitleAt: null, lastTweak: {key: field, at}};
    }
    return commit(state, edited, null, {key: field, at});
};

/** 修改配乐音量。连续拖动间隔不超过 TWEAK_MERGE_MS 时合并成一步撤销 */
export const setMusicVolume = function setMusicVolume(state: EditorState, value: number, at: number): EditorState {
    return setVolumeField(state, "musicVolume", value, at);
};

/** 修改整片的视频原声音量，合并规则同配乐音量 */
export const setVideoVolume = function setVideoVolume(state: EditorState, value: number, at: number): EditorState {
    return setVolumeField(state, "videoVolume", value, at);
};

/** 配乐起点允许的最大秒数：至少留 1 秒可播；曲长短于 1 秒则为 0 */
export const maxMusicStart = function maxMusicStart(durationSeconds: number): number {
    return Math.max(0, Math.floor(durationSeconds) - 1);
};

/** 修改歌单第 index 首的起点（秒）。连续拖动合并规则同音量滑块 */
export const setMusicStartAt = function setMusicStartAt(
    state: EditorState,
    index: number,
    value: number,
    at: number,
    trackDuration?: number,
): EditorState {
    const doc = state.present.doc;
    const playlist = musicPlaylistOf(doc);
    if (index < 0 || index >= playlist.length) {
        return state;
    }
    const capped = trackDuration === undefined ? value : Math.min(value, maxMusicStart(trackDuration));
    const next = Math.max(0, Math.round(capped));
    if (playlist[index]!.start === next) {
        return state;
    }
    const tweakKey = `musicStart:${index}`;
    let edited: EditorDoc;
    if (index === 0) {
        edited = {...doc, musicStart: next, ...doc.fitMusic ? {pages: null} : {}};
    } else {
        const extraMusic = doc.extraMusic.map((item, i) => i === index - 1 ? {...item, start: next} : item);
        edited = {...doc, extraMusic, ...doc.fitMusic ? {pages: null} : {}};
    }
    if (tweakMerges(state, tweakKey, at)) {
        return {...state, present: {id: state.present.id, doc: edited}, lastTitleAt: null, lastTweak: {key: tweakKey, at}};
    }
    return commit(state, edited, null, {key: tweakKey, at});
};

/** 修改第一首配乐起点（秒）。连续拖动合并规则同音量滑块 */
export const setMusicStart = function setMusicStart(state: EditorState, value: number, at: number, trackDuration?: number): EditorState {
    return setMusicStartAt(state, 0, value, at, trackDuration);
};

/** 视频有声音时是否压低配乐。不影响已记住的配乐音量 */
export const setDuckMusic = function setDuckMusic(state: EditorState, duckMusic: boolean): EditorState {
    const doc = state.present.doc;
    return doc.duckMusic === duckMusic ? state : commit(state, {...doc, duckMusic});
};

/** 指定封面页（0 起）。传 null 表示恢复默认（第 0 页） */
export const setCoverPageIndex = function setCoverPageIndex(state: EditorState, coverPageIndex: number | null): EditorState {
    const doc = state.present.doc;
    const next = coverPageIndex === null ? null : Math.max(0, Math.floor(coverPageIndex));
    return doc.coverPageIndex === next ? state : commit(state, {...doc, coverPageIndex: next});
};

/** “换一版”：换一个随机种子 */
export const setSeed = function setSeed(state: EditorState, seed: number): EditorState {
    const doc = state.present.doc;
    return doc.seed === seed ? state : commit(state, {...doc, seed, pages: null});
};

/**
 * 修改标题。at 是此刻的毫秒时间戳。连续输入间隔不超过 TITLE_MERGE_MS 时合并到上一步，
 * 但如果上一步正好是已保存的位置，就必须另起一步，否则保存后再改会被误判为没有更改。
 */
const setText = function setText(state: EditorState, field: "title" | "subtitle", value: string, at: number): EditorState {
    const doc = state.present.doc;
    if (doc[field] === value) {
        return state;
    }
    const mergeable = state.lastTitleAt !== null && at - state.lastTitleAt <= TITLE_MERGE_MS && state.present.id !== state.savedId;
    if (mergeable) {
        return {...state, present: {id: state.present.id, doc: {...doc, [field]: value}}, lastTitleAt: at, lastTweak: null};
    }
    return commit(state, {...doc, [field]: value}, at);
};
export const setTitle = function setTitle(state: EditorState, title: string, at: number): EditorState {
    return setText(state, "title", title, at);
};

/** 修改副标题，输入合并的规则同标题 */
export const setSubtitle = function setSubtitle(state: EditorState, subtitle: string, at: number): EditorState {
    return setText(state, "subtitle", subtitle, at);
};

export const setShowTitle = function setShowTitle(state: EditorState, showTitle: boolean): EditorState {
    const doc = state.present.doc;
    return doc.showTitle === showTitle ? state : commit(state, {...doc, showTitle});
};

export const undo = function undo(state: EditorState): EditorState {
    const previous = state.past[state.past.length - 1];
    if (!previous) {
        return state;
    }
    return {
        ...state,
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
        lastTitleAt: null,
        lastTweak: null,
    };
};

export const redo = function redo(state: EditorState): EditorState {
    const [next, ...rest] = state.future;
    if (!next) {
        return state;
    }
    return {
        ...state,
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: rest,
        lastTitleAt: null,
        lastTweak: null,
    };
};

/** 保存成功后调用：把当前位置记为已保存 */
export const markSaved = function markSaved(state: EditorState): EditorState {
    return {...state, savedId: state.present.id, lastTitleAt: null, lastTweak: null};
};

/** 新建：回到与 createEditor 完全相同的初始状态，历史清空 */
export const resetEditor = function resetEditor(state: EditorState, seed: number): EditorState {
    return createEditor(seed, state.defaultTemplateId);
};

/** 打开已有包：用还原出的内容整体替换，历史清空，不算有更改 */
export const loadEditor = function loadEditor(state: EditorState, content: EditorContent): EditorState {
    const media = content.media.map((input, index) => ({...input, key: index + 1}));
    return {
        past: [],
        present: {id: 0, doc: {...content, media}},
        future: [],
        savedId: 0,
        nextKey: media.length + 1,
        nextEntryId: 1,
        defaultTemplateId: state.defaultTemplateId,
        lastTitleAt: null,
        lastTweak: null,
    };
};

/** 恢复草稿：内容和打开包一样整体替换，但算有未保存的更改，撤销历史是空的 */
export const loadDraft = function loadDraft(state: EditorState, content: EditorContent): EditorState {
    return {...loadEditor(state, content), savedId: null};
};

// ---------- 单页编辑（docs/dev-0.4.1.md 2） ----------

/**
 * 修改手动编排：第一次修改时先把当前自动编排存成手动编排（画面不变），再应用 update。
 * update 返回 null（不允许）或原数组（没有变化）时状态不变。素材列表的顺序随之跟随页的顺序。
 * 传了 tweakKey 的连续调整（滑块、拖动取景）间隔不超过 TWEAK_MERGE_MS 时合并成一步撤销；at 是此刻的毫秒时间戳。
 */
export const editPages = function editPages(
    state: EditorState,
    update: (pages: readonly EditorPage[], ctx: PageContext) => readonly EditorPage[] | null,
    tweak?: {
        key: string;
        at: number;
    },
): EditorState {
    const doc = state.present.doc;
    const base = doc.pages ?? autoPages(planningInputOf(doc));
    const next = update(base, pageContextOf(doc));
    if (next === null || next === base) {
        return state;
    }
    const edited: EditorDoc = {...doc, pages: next, media: followPageOrder(doc.media, next)};
    // 第一次单页修改会新建手动编排，不能并进上一步
    const mergeable = tweak && doc.pages !== null && tweakMerges(state, tweak.key, tweak.at);
    // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
    if (mergeable) {
        return {...state, present: {id: state.present.id, doc: edited}, lastTitleAt: null, lastTweak: tweak};
    }
    return commit(state, edited, null, tweak ?? null);
};

/**
 * 按拍摄日期一批填写每页说明（docs/plan-next.md P1-2）。
 * 只改还没有说明、且主要素材有拍摄时间的页；一步写入撤销历史。
 * 返回填了几页；没有可填的页时状态不变。
 */
export interface FillCaptionsResult {
    state: EditorState;
    filled: number;
}

export const fillCaptionsFromCaptureDates = function fillCaptionsFromCaptureDates(state: EditorState): FillCaptionsResult {
    const doc = state.present.doc;
    if (doc.media.length === 0) {
        return {state, filled: 0};
    }
    const byKey = new Map(doc.media.map((item) => [item.key, item.capturedAt]));
    let filled = 0;
    const next = editPages(state, (pages) => {
        const updated = fillCaptionsFromDates(pages, (key) => byKey.get(key));
        if (updated === pages) {
            return pages;
        }
        filled = updated.filter((page, index) => page.caption !== pages[index]?.caption).length;
        return updated;
    });
    return {state: next, filled};
};

/** 删除一页：这一页的素材一并从影片里去掉（可撤销）；封面页被删则回到默认 */
export const removePage = function removePage(state: EditorState, pageIndex: number): EditorState {
    const doc = state.present.doc;
    const base = doc.pages ?? autoPages(planningInputOf(doc));
    const page = base[pageIndex];
    if (!page) {
        return state;
    }
    const gone = new Set(page.items.map((item) => item.key));
    const coverPageIndex = coverAfterRemove(doc.coverPageIndex, pageIndex);
    return commit(state, withMedia({...doc, pages: base, coverPageIndex}, doc.media.filter((m) => !gone.has(m.key))));
};

/** 恢复自动编排：丢掉所有单页修改，按当前素材和设置重新编排 */
export const resetPages = function resetPages(state: EditorState): EditorState {
    const doc = state.present.doc;
    return doc.pages === null ? state : commit(state, {...doc, pages: null});
};
