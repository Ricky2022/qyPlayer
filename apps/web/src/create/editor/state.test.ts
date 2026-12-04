import {describe, expect, it} from "vitest";
import {APPEARANCE_PACKS} from "../appearancePacks";
import {DEFAULT_BUILTIN_TRACK_ID} from "../builtinMusicInfo";
import {
    MAX_HISTORY,
    TWEAK_MERGE_MS,
    addMedia,
    appendMusicTrack,
    canRedo,
    canUndo,
    createEditor,
    currentDoc,
    editPages,
    isDirty,
    loadEditor,
    markSaved,
    moveMedia,
    musicPlaylistOf,
    redo,
    referencedBlobs,
    removeMedia,
    removeMusicAt,
    resetEditor,
    setAspect,
    setDuckMusic,
    coverAfterMerge,
    coverAfterMove,
    coverAfterRemove,
    coverAfterSplit,
    maxMusicStart,
    setAdopted,
    setAppearance,
    fillCaptionsFromCaptureDates,
    setCoverPageIndex,
    setFitMusic,
    setMusic,
    setMusicStart,
    setMusicVolume,
    setSeed,
    selectedMedia,
    setLength,
    setLook,
    setShowTitle,
    setSubtitle,
    setTemplate,
    setTransition,
    setTitle,
    setVideoVolume,
    sortMediaByCapturedAt,
    undo,
    type EditorMediaInput,
    type EditorState,
} from "./state";

const photo = (name: string, capturedAt?: string): EditorMediaInput => ({
    fileName: name,
    type: "image",
    blob: new Blob([name]),
    width: 1600,
    height: 1067,
    mimeType: "image/jpeg",
    source: {mimeType: "image/jpeg", transcoded: false},
    final: false,
    // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
    ...capturedAt && {capturedAt},
});

const fresh = (): EditorState => createEditor(7, "clean");
const names = (state: EditorState): string[] => currentDoc(state).media.map((m) => m.fileName);
const withPhotos = (...list: string[]): EditorState => addMedia(fresh(), list.map((n) => photo(n))).state;

describe("编辑状态：素材列表", () => {
    it("一次添加多个素材算一步，追加在末尾并分配唯一编号", () => {
        const first = addMedia(fresh(), [photo("a"), photo("b")]).state;
        const second = addMedia(first, [photo("c")]).state;
        expect(names(second)).toEqual(["a", "b", "c"]);
        expect(currentDoc(second).media.map((m) => m.key)).toEqual([1, 2, 3]);
        expect(undo(second)).toMatchObject({present: {doc: {media: [{fileName: "a"}, {fileName: "b"}]}}});
    });

    it("添加空列表不产生历史", () => {
        const state = fresh();
        const result = addMedia(state, []);
        expect(result.state).toBe(state);
        expect(canUndo(result.state)).toBe(false);
    });

    it("超过 100 个素材的部分被拒绝并报告个数", () => {
        const full = addMedia(fresh(), Array.from({length: 99}, (_, i) => photo(`p${i}`))).state;
        const result = addMedia(full, [photo("x"), photo("y"), photo("z")]);
        expect(currentDoc(result.state).media).toHaveLength(100);
        expect(result.rejected).toBe(2);
        const again = addMedia(result.state, [photo("w")]);
        expect(again.state).toBe(result.state);
        expect(again.rejected).toBe(1);
    });

    it("删除一个素材，可以删到 0 个，撤销可恢复", () => {
        const state = withPhotos("a");
        const key = currentDoc(state).media[0]!.key;
        const emptied = removeMedia(state, key);
        expect(names(emptied)).toEqual([]);
        expect(names(undo(emptied))).toEqual(["a"]);
        expect(removeMedia(emptied, 999)).toBe(emptied);
    });

    it("移动素材：移到目标位置；原地或越界不产生历史", () => {
        const state = withPhotos("a", "b", "c");
        expect(names(moveMedia(state, 0, 2))).toEqual(["b", "c", "a"]);
        expect(names(moveMedia(state, 2, 1))).toEqual(["a", "c", "b"]);
        expect(moveMedia(state, 1, 1)).toBe(state);
        expect(moveMedia(state, 0, 3)).toBe(state);
        expect(moveMedia(state, -1, 0)).toBe(state);
    });

    it("按拍摄时间排序：缺少时间的排最后；已经有序时不产生历史", () => {
        const state = addMedia(fresh(), [photo("late", "2026-05-01T00:00:00Z"), photo("none"), photo("early", "2026-01-01T00:00:00Z")]).state;
        const sorted = sortMediaByCapturedAt(state);
        expect(names(sorted)).toEqual(["early", "late", "none"]);
        expect(sortMediaByCapturedAt(sorted)).toBe(sorted);
    });
});

describe("编辑状态：设置", () => {
    it("改比例、模板、转场、配乐、种子各算一步；改成相同的值不算", () => {
        let state = withPhotos("a");
        const base = state;
        state = setAspect(state, "9:16");
        state = setTemplate(state, "lively");
        state = setMusic(state, {kind: "builtin", trackId: "goldberg-aria"});
        state = setSeed(state, 99);
        state = setTransition(state, "rotate");
        state = setLook(state, "warm");
        expect(currentDoc(state)).toMatchObject({aspect: "9:16", templateId: "lively", transition: "rotate", look: "warm", music: {kind: "builtin", trackId: "goldberg-aria"}, seed: 99});
        expect(setTransition(state, "rotate")).toBe(state);
        expect(setLook(state, "warm")).toBe(state);
        state = setShowTitle(state, false);
        expect(currentDoc(state).showTitle).toBe(false);
        expect(setShowTitle(state, false)).toBe(state);
        state = setLength(state, "short");
        expect(currentDoc(state).length).toBe("short");
        expect(setLength(state, "short")).toBe(state);
        expect(setAspect(state, "9:16")).toBe(state);
        expect(setTemplate(state, "lively")).toBe(state);
        expect(setMusic(state, {kind: "builtin", trackId: "goldberg-aria"})).toBe(state);
        expect(setSeed(state, 99)).toBe(state);
        for (let i = 0; i < 8; i++) {
            state = undo(state);
        }
        expect(state.present.id).toBe(base.present.id);
    });

    it("新建时原声开着、配乐音量 100%、起点 0、没有追加曲、自动压低配乐、封面默认", () => {
        expect(currentDoc(fresh())).toMatchObject({
            musicVolume: 1,
            musicStart: 0,
            extraMusic: [],
            videoVolume: 1,
            duckMusic: true,
            coverPageIndex: null,
        });
    });

    it("按拍摄日期一批填说明：空页写成 YYYY-MM-DD，已有文字的页不动，可撤销", () => {
        // 验收：10 页里 8 页有拍摄日期、2 页已手写；执行后那 8 页变成日期、手写的 2 页不变
        const inputs = Array.from({length: 10}, (_, i) =>
            photo(`p${i}.jpg`, `2026-03-${String(i + 1).padStart(2, "0")}T10:00:00Z`));
        let state = addMedia(fresh(), inputs).state;
        // 模板可能拼页；这里固定成 10 个单图页，方便对齐验收人数
        const singles = currentDoc(state).media.map((item, index) => ({
            items: [{key: item.key, kenBurns: "in" as const}],
            ...index === 0 && {caption: "手写甲"},
            ...index === 1 && {caption: "手写乙"},
        }));
        state = editPages(state, () => singles);
        expect(currentDoc(state).pages).toHaveLength(10);
        const before = currentDoc(state).pages!.map((page) => page.caption);
        expect(before[0]).toBe("手写甲");
        expect(before[1]).toBe("手写乙");

        const result = fillCaptionsFromCaptureDates(state);
        expect(result.filled).toBe(8);
        state = result.state;
        const after = currentDoc(state).pages!;
        expect(after[0]!.caption).toBe("手写甲");
        expect(after[1]!.caption).toBe("手写乙");
        for (let i = 2; i < 10; i++) {
            expect(after[i]!.caption).toBe(`2026-03-${String(i + 1).padStart(2, "0")}`);
        }

        const undone = undo(state);
        expect(currentDoc(undone).pages!.map((page) => page.caption)).toEqual(before);
        expect(fillCaptionsFromCaptureDates(state).state).toBe(state);
        expect(fillCaptionsFromCaptureDates(state).filled).toBe(0);
    });

    it("一套外观一步改模板、滤镜和内置曲；撤销一次三项都回去；自定义配乐不覆盖", () => {
        const before = APPEARANCE_PACKS.find((pack) => pack.id === "fresh")!;
        const after = APPEARANCE_PACKS.find((pack) => pack.id === "serene")!;
        let state = setAppearance(withPhotos("a"), before);
        expect(currentDoc(state)).toMatchObject({
            templateId: before.templateId,
            look: before.look,
            music: {kind: "builtin", trackId: before.trackId},
        });
        const snapshot = currentDoc(state);
        state = setAppearance(state, after);
        expect(currentDoc(state)).toMatchObject({
            templateId: after.templateId,
            look: after.look,
            music: {kind: "builtin", trackId: after.trackId},
        });
        state = undo(state);
        expect(currentDoc(state)).toMatchObject({
            templateId: snapshot.templateId,
            look: snapshot.look,
            music: snapshot.music,
        });
        expect(setAppearance(state, before)).toBe(state);

        const custom = {
            blob: new Blob(["x"], {type: "audio/mpeg"}),
            mimeType: "audio/mpeg",
            duration: 12,
            title: "mine.mp3",
        };
        state = setMusic(state, {kind: "custom", entry: custom});
        const withCustom = setAppearance(state, after);
        expect(currentDoc(withCustom)).toMatchObject({
            templateId: after.templateId,
            look: after.look,
            music: {kind: "custom", entry: custom},
        });
        expect(currentDoc(withCustom).music).toBe(currentDoc(state).music);
    });

    it("拖动同一个音量滑块，1 秒内合并成一步；换一个滑块或间隔更久则另起一步", () => {
        const start = setMusicVolume(fresh(), 0.8, 0);
        const merged = setMusicVolume(start, 0.6, TWEAK_MERGE_MS);
        expect(merged.present.id).toBe(start.present.id);
        expect(currentDoc(merged).musicVolume).toBe(0.6);
        expect(canUndo(undo(merged))).toBe(false);
        const other = setVideoVolume(merged, 0.4, TWEAK_MERGE_MS);
        expect(other.present.id).not.toBe(merged.present.id);
        const late = setMusicVolume(merged, 0.2, TWEAK_MERGE_MS + TWEAK_MERGE_MS + 1);
        expect(late.present.id).not.toBe(merged.present.id);
        expect(setMusicVolume(late, 0.2, 9_000)).toBe(late);
        const ducked = setDuckMusic(late, false);
        expect(ducked.present.doc.duckMusic).toBe(false);
        expect(setDuckMusic(ducked, false)).toBe(ducked);
    });

    it("配乐起点按秒取整，受曲长限制，连续拖动可合并", () => {
        expect(maxMusicStart(115)).toBe(114);
        expect(maxMusicStart(0.5)).toBe(0);
        const start = setMusicStart(fresh(), 20.4, 0, 115);
        expect(currentDoc(start).musicStart).toBe(20);
        const merged = setMusicStart(start, 25, TWEAK_MERGE_MS, 115);
        expect(merged.present.id).toBe(start.present.id);
        expect(currentDoc(merged).musicStart).toBe(25);
        expect(currentDoc(setMusicStart(merged, 200, 9_000, 115)).musicStart).toBe(114);
        expect(setMusicStart(merged, 25, 9_000, 115)).toBe(merged);
    });

    it("封面页可指定；删除该页回到默认；移动/合并/拆分页下标跟着走", () => {
        const set = setCoverPageIndex(fresh(), 2);
        expect(currentDoc(set).coverPageIndex).toBe(2);
        expect(setCoverPageIndex(set, 2)).toBe(set);
        expect(currentDoc(setCoverPageIndex(set, null)).coverPageIndex).toBeNull();
        expect(coverAfterRemove(2, 2)).toBeNull();
        expect(coverAfterRemove(2, 0)).toBe(1);
        expect(coverAfterMove(2, 2, 0)).toBe(0);
        expect(coverAfterMove(1, 0, 2)).toBe(0);
        expect(coverAfterMerge(3, 1)).toBe(2);
        expect(coverAfterMerge(1, 1)).toBe(1);
        expect(coverAfterSplit(2, 0)).toBe(3);
        expect(coverAfterSplit(0, 0)).toBe(0);
    });

    it("导入的配乐按文件对象比较", () => {
        const entry = {blob: new Blob(["m"]), mimeType: "audio/mpeg", duration: 30};
        const state = setMusic(fresh(), {kind: "custom", entry});
        expect(setMusic(state, {kind: "custom", entry})).toBe(state);
        expect(setMusic(state, {kind: "custom", entry: {...entry}})).not.toBe(state);
    });

    it("可追加多首顺序配乐；移除后回到单首或不用；换单曲会清空追加", () => {
        let state = setMusic(fresh(), {kind: "builtin", trackId: "goldberg-aria"});
        state = appendMusicTrack(state, {kind: "builtin", trackId: "goldberg-var1"});
        state = appendMusicTrack(state, {kind: "builtin", trackId: "goldberg-var3"}, 3);
        expect(musicPlaylistOf(currentDoc(state))).toEqual([
            {track: {kind: "builtin", trackId: "goldberg-aria"}, start: 0},
            {track: {kind: "builtin", trackId: "goldberg-var1"}, start: 0},
            {track: {kind: "builtin", trackId: "goldberg-var3"}, start: 3},
        ]);
        state = removeMusicAt(state, 1);
        expect(musicPlaylistOf(currentDoc(state))).toHaveLength(2);
        state = setMusic(state, {kind: "builtin", trackId: "goldberg-aria"});
        expect(currentDoc(state).extraMusic).toEqual([]);
    });
});

describe("编辑状态：时长档位", () => {
    const timedPhotos = (n: number) => {
        let state = fresh();
        state = addMedia(state, Array.from({length: n}, (_, i) => ({...photo(`p${i}`), capturedAt: new Date(Date.UTC(2026, 2, 1, 0, i * 10)).toISOString()}))).state;
        return state;
    };

    it("长档用全部素材；素材少于 10 个时任何档位都是全部", () => {
        expect(selectedMedia(currentDoc(timedPhotos(12)))).toHaveLength(12);
        expect(selectedMedia(currentDoc(setLength(timedPhotos(9), "short")))).toHaveLength(9);
    });

    it("中、短档按比例选用，选用的素材保持列表顺序，删除素材后重新计算", () => {
        let state = setLength(timedPhotos(20), "medium");
        expect(selectedMedia(currentDoc(state))).toHaveLength(12);
        state = setLength(state, "short");
        const doc = currentDoc(state);
        const chosen = selectedMedia(doc);
        expect(chosen).toHaveLength(6);
        expect(chosen.map((m) => doc.media.indexOf(m))).toEqual([...chosen.map((m) => doc.media.indexOf(m))].sort((a, b) => a - b));
        state = removeMedia(state, doc.media[0]!.key);
        expect(selectedMedia(currentDoc(state))).toHaveLength(6);
    });

    it("连拍未采用的不进成片，改回采用后出现；只有一张时不需要标", () => {
        const at = (minute: number): string => new Date(Date.UTC(2026, 9, 2, 14, minute)).toISOString();
        let state = addMedia(fresh(), [
            {...photo("a.jpg", at(0)), adopted: false},
            photo("b.jpg", at(1)),
        ]).state;
        expect(selectedMedia(currentDoc(state)).map((item) => item.fileName)).toEqual(["b.jpg"]);
        state = setAdopted(state, currentDoc(state).media[0]!.key, true);
        expect(selectedMedia(currentDoc(state)).map((item) => item.fileName)).toEqual(["a.jpg", "b.jpg"]);
        expect(setAdopted(state, currentDoc(state).media[0]!.key, true)).toBe(state);
        expect(selectedMedia(currentDoc(addMedia(fresh(), [photo("only.jpg")]).state))).toHaveLength(1);
    });

    it("跟这首歌走完时，素材多过歌曲能撑住的长度就少用一些", () => {
        let state = timedPhotos(80);
        const entry = {blob: new Blob(["m"]), mimeType: "audio/mpeg", duration: 30, source: {mimeType: "audio/mpeg", transcoded: false as const}};
        state = setMusic(state, {kind: "custom", entry});
        expect(selectedMedia(currentDoc(state))).toHaveLength(80);
        state = setFitMusic(state, true);
        const chosen = selectedMedia(currentDoc(state));
        expect(chosen.length).toBeLessThan(80);
        expect(chosen.length).toBeGreaterThan(1);
        expect(setFitMusic(state, true)).toBe(state);
        expect(currentDoc(fresh()).fitMusic).toBe(false);
    });
});

describe("编辑状态：标题输入合并", () => {
    it("间隔不超过 1 秒的连续输入合并为一步，停顿超过 1 秒另起一步", () => {
        let state = fresh();
        state = setTitle(state, "春", 0);
        state = setTitle(state, "春游", 400);
        state = setTitle(state, "春游记", 1400);
        expect(state.past).toHaveLength(1);
        state = setTitle(state, "春游记!", 2500);
        expect(state.past).toHaveLength(2);
        expect(currentDoc(undo(state)).title).toBe("春游记");
        expect(currentDoc(undo(undo(state))).title).toBe("");
    });

    it("副标题输入同样合并；改成相同的值不算", () => {
        let state = setSubtitle(fresh(), "三", 0);
        state = setSubtitle(state, "三月", 300);
        expect(state.past).toHaveLength(1);
        expect(currentDoc(state).subtitle).toBe("三月");
        expect(setSubtitle(state, "三月", 400)).toBe(state);
    });

    it("其他操作打断合并", () => {
        let state = withPhotos("a");
        state = setTitle(state, "a", 0);
        state = setAspect(state, "9:16");
        state = setTitle(state, "ab", 100);
        expect(state.past).toHaveLength(4);
    });

    it("保存后再改标题，即使在 1 秒内也要另起一步，并且算有更改", () => {
        let state = setTitle(fresh(), "春", 0);
        state = markSaved(state);
        expect(isDirty(state)).toBe(false);
        state = setTitle(state, "春游", 100);
        expect(isDirty(state)).toBe(true);
        expect(isDirty(undo(state))).toBe(false);
    });

    it("相同的标题不产生历史", () => {
        const state = setTitle(fresh(), "x", 0);
        expect(setTitle(state, "x", 10)).toBe(state);
    });
});

describe("编辑状态：撤销和重做", () => {
    it("撤销、重做回到对应内容；栈空时原样返回", () => {
        const state = withPhotos("a");
        expect(undo(fresh())).toEqual(fresh());
        const undone = undo(state);
        expect(names(undone)).toEqual([]);
        expect(canRedo(undone)).toBe(true);
        expect(names(redo(undone))).toEqual(["a"]);
        const end = redo(undone);
        expect(redo(end)).toBe(end);
    });

    it("执行新操作清空重做栈", () => {
        let state = withPhotos("a", "b");
        state = undo(state);
        expect(canRedo(state)).toBe(true);
        state = setAspect(state, "9:16");
        expect(canRedo(state)).toBe(false);
    });

    it("撤销栈最多 50 步，超出时丢弃最旧的步", () => {
        let state = fresh();
        for (let i = 1; i <= MAX_HISTORY + 10; i++) {
            state = setSeed(state, 1000 + i);
        }
        expect(state.past).toHaveLength(MAX_HISTORY);
        let steps = 0;
        while (canUndo(state)) {
            state = undo(state);
            steps++;
        }
        expect(steps).toBe(MAX_HISTORY);
        expect(currentDoc(state).seed).toBe(1010);
    });

    it("被删除的素材仍被撤销栈引用；挤出撤销栈后才不再被引用", () => {
        let state = withPhotos("a");
        const {key, blob} = currentDoc(state).media[0]!;
        state = removeMedia(state, key);
        expect(referencedBlobs(state).has(blob)).toBe(true);
        for (let i = 1; i <= MAX_HISTORY; i++) {
            state = setSeed(state, 2000 + i);
        }
        expect(referencedBlobs(state).has(blob)).toBe(false);
    });

    it("新建时默认选中第一首内置配乐，预览和保存都会播放它", () => {
        expect(currentDoc(fresh()).music).toEqual({kind: "builtin", trackId: DEFAULT_BUILTIN_TRACK_ID});
    });

    it("转码开关不在历史里（状态里没有它）", () => {
        expect(Object.keys(currentDoc(fresh())).sort()).toEqual([
            "aspect",
            "coverPageIndex",
            "duckMusic",
            "extraMusic",
            "fitMusic",
            "length",
            "look",
            "media",
            "music",
            "musicStart",
            "musicVolume",
            "pages",
            "seed",
            "showTitle",
            "subtitle",
            "templateId",
            "title",
            "transition",
            "videoVolume",
        ]);
    });
});

describe("编辑状态：有未保存的更改", () => {
    it("新状态没有更改；改动后有；撤销回到保存点后变回没有", () => {
        let state = fresh();
        expect(isDirty(state)).toBe(false);
        state = addMedia(state, [photo("a")]).state;
        expect(isDirty(state)).toBe(true);
        state = markSaved(state);
        expect(isDirty(state)).toBe(false);
        state = setAspect(state, "9:16");
        expect(isDirty(state)).toBe(true);
        state = undo(state);
        expect(isDirty(state)).toBe(false);
        state = undo(state);
        expect(isDirty(state)).toBe(true);
        state = redo(state);
        expect(isDirty(state)).toBe(false);
    });

    it("保存点被新操作覆盖后，回不到保存点", () => {
        let state = markSaved(withPhotos("a"));
        state = undo(state);
        state = setAspect(state, "9:16");
        state = undo(state);
        expect(isDirty(state)).toBe(true);
    });

    it("保存点被挤出撤销栈后一直算有更改", () => {
        let state = markSaved(withPhotos("a"));
        for (let i = 1; i <= MAX_HISTORY + 1; i++) {
            state = setSeed(state, 3000 + i);
        }
        while (canUndo(state)) {
            state = undo(state);
        }
        expect(isDirty(state)).toBe(true);
    });
});

describe("编辑状态：新建和打开", () => {
    it("新建得到与初始状态完全相同的结果，包括清空历史", () => {
        let state = withPhotos("a", "b");
        state = setTitle(setTemplate(state, "classic"), "x", 0);
        state = undo(state);
        expect(resetEditor(state, 7)).toEqual(createEditor(7, "clean"));
        expect(isDirty(resetEditor(state, 7))).toBe(false);
    });

    it("打开：整体替换内容、分配编号、清空历史、不算有更改", () => {
        const dirty = withPhotos("old");
        const state = loadEditor(dirty, {
            media: [photo("照片 1"), photo("照片 2")],
            title: "T",
            subtitle: "",
            showTitle: true,
            length: "long",
            aspect: "9:16",
            templateId: "classic",
            transition: "auto",
            look: "original",
            music: {kind: "none"},
            musicVolume: 1,
            musicStart: 0,
            extraMusic: [],
            fitMusic: false,
            videoVolume: 0.4,
            duckMusic: false,
            seed: 5,
            coverPageIndex: null,
            pages: null,
        });
        expect(names(state)).toEqual(["照片 1", "照片 2"]);
        expect(currentDoc(state).media.map((m) => m.key)).toEqual([1, 2]);
        expect(canUndo(state) || canRedo(state)).toBe(false);
        expect(isDirty(state)).toBe(false);
        expect(addMedia(state, [photo("c")]).state.present.doc.media[2]!.key).toBe(3);
    });
});
