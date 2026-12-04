import {describe, expect, it} from "vitest";
import example from "../../../spec/examples/example.manifest.json";
import {
    BGM_DUCK_FADE_SECONDS,
    VIDEO_AUDIO_FADE_SECONDS,
    bgmDuckAt,
    bgmDuckKnots,
    bgmFadeGainAt,
    bgmGainAt,
    bgmPlaybackAt,
    bgmPositionAt,
    easeInOut,
    isSoundPage,
    stateAt,
    videoAudioGain,
    videoSoundGain,
    videoVolumeOf,
    type Manifest,
} from "./index";

const generated = example as unknown as Manifest;

// 示例清单的入场延迟从页开始计时（与转场并行）。为了把转场和入场分开断言，
// 基准清单把每个入场延迟推迟一个转场时长，使入场在转场结束后才开始；并行的情形见最后的“parallel”用例。
const base = (() => {
    const copy = JSON.parse(JSON.stringify(generated)) as Manifest;
    for (const page of copy.pages) {
        for (const item of page.items) {
            if (item.enter) {
                item.enter.delay = (item.enter.delay ?? 0) + (page.transitionIn?.duration ?? 0);
            }
        }
    }
    return copy;
})();

const variant = function variant(change: (m: any) => void): Manifest {
    const copy = JSON.parse(JSON.stringify(base));
    change(copy);
    return copy as Manifest;
};

// 示例清单的时间轴：
//   p001 [0, 4.8)    fade 0.6
//   p002 [4.8, 11.2) slide left 0.6, 两张图 fade 入场 delay 0.6 / 0.75
//   p003 [11.2,19.2) fade 0.6, 视频 m004 (8 秒)
//   p004 [19.2,25.6) zoom 0.6, 三张图 slide / scale / scale 入场

describe("easeInOut", () => {
    it("hits the endpoints and midpoint and is symmetric", () => {
        expect(easeInOut(0)).toBe(0);
        expect(easeInOut(1)).toBe(1);
        expect(easeInOut(0.5)).toBe(0.5);
        expect(easeInOut(0.25)).toBeCloseTo(0.0625, 10);
        expect(easeInOut(0.75)).toBeCloseTo(0.9375, 10);
        expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1, 10);
    });

    it("clamps out-of-range input", () => {
        expect(easeInOut(-3)).toBe(0);
        expect(easeInOut(7)).toBe(1);
    });
});

describe("stateAt: time handling", () => {
    it("clamps time to the film", () => {
        expect(stateAt(base, -5).time).toBe(0);
        const end = stateAt(base, 999);
        expect(end.time).toBe(base.duration);
        expect(end.pageIndex).toBe(3);
    });

    it("switches page exactly at the boundary, still showing the previous page first", () => {
        const s = stateAt(base, 4.8);
        expect(s.pageIndex).toBe(1);
        expect(s.layers[0]?.pageId).toBe("p001");
    });
});

describe("stateAt: first page fade-in", () => {
    it("starts invisible, reaches 0.5 at the middle, then fully visible", () => {
        expect(stateAt(base, 0).layers).toHaveLength(1);
        expect(stateAt(base, 0).layers[0]?.opacity).toBe(0);
        expect(stateAt(base, 0.15).layers[0]?.opacity).toBeCloseTo(0.0625, 6);
        expect(stateAt(base, 0.3).layers[0]?.opacity).toBeCloseTo(0.5, 6);
        const done = stateAt(base, 2).layers[0]!;
        expect(done.opacity).toBe(1);
        expect(done.rect).toEqual({x: 0, y: 0, w: 1, h: 1});
        expect(done.clip).toEqual(done.rect);
        expect(done.fit).toBe("cover");
    });
});

describe("stateAt: slide transition (p001 -> p002)", () => {
    it("at the start only the previous page is visible and the new page waits off-canvas", () => {
        const s = stateAt(base, 4.8);
        expect(s.layers).toHaveLength(3);
        const [prev, a, b] = s.layers as [any, any, any];
        expect(prev.opacity).toBe(1);
        expect(prev.rect.x).toBeCloseTo(0, 6);
        // 向左滑动：新页从右侧进入，起始位置完整在画布右侧之外
        expect(a.clip.x).toBeCloseTo(1, 6);
        expect(a.opacity).toBe(0); // 入场动画 delay 0.6，尚未开始
        expect(b.opacity).toBe(0);
    });

    it("at the midpoint both pages are half way across", () => {
        const [prev, a, b] = stateAt(base, 5.1).layers as [any, any, any];
        expect(prev.rect.x).toBeCloseTo(-0.5, 6);
        expect(a.clip.x).toBeCloseTo(0.5, 6);
        expect(b.clip.x).toBeCloseTo(0.5028 + 0.5, 6);
    });

    it("after the transition only the new page remains, and entrances run", () => {
        const early = stateAt(base, 5.5);
        expect(early.layers).toHaveLength(2);
        expect(early.layers.every((l) => l.pageId === "p002")).toBe(true);

        const mid = stateAt(base, 5.65).layers as [any, any];
        expect(mid[0].opacity).toBeCloseTo(0.5, 6); // delay 0.6, 经过 0.25/0.5
        expect(mid[1].opacity).toBeCloseTo(easeInOut(0.2), 6); // delay 0.75, 经过 0.1/0.5

        const done = stateAt(base, 7).layers as [any, any];
        expect(done[0].opacity).toBe(1);
        expect(done[1].opacity).toBe(1);
        expect(done[0].rect).toEqual(done[0].clip);
    });
});

describe("stateAt: video page and zoom transition (p003 -> p004)", () => {
    it("plays the video from clipStart and advances with page time", () => {
        const layer = stateAt(base, 13.2).layers.find((l) => l.kind === "video")!;
        expect(layer.videoTime).toBeCloseTo(2, 6);
        const late = stateAt(base, 19.1).layers.find((l) => l.kind === "video")!;
        expect(late.videoTime).toBeCloseTo(7.9, 6);
    });

    it("holds the previous video on its last frame while zooming out", () => {
        const s = stateAt(base, 19.5);
        const prev = s.layers[0]!;
        expect(prev.kind).toBe("video");
        expect(prev.videoTime).toBe(8);
        expect(prev.opacity).toBeCloseTo(0.5, 6);
        expect(prev.rect.w).toBeCloseTo(1.05, 6);
        expect(prev.rect.x).toBeCloseTo(-0.025, 6);
    });

    it("scales the incoming page up from 0.9", () => {
        const s = stateAt(base, 19.5);
        const incoming = s.layers[1]!;
        expect(incoming.clip.w).toBeCloseTo(0.4972 * 0.95, 6);
        // 入场动画尚未开始，素材仍不可见
        expect(incoming.opacity).toBe(0);
    });

    it("freezes a video that is shorter than the page", () => {
        const m = variant((x) => {
            x.assets[3].duration = 3;
        });
        const layer = stateAt(m, 17).layers.find((l) => l.kind === "video")!;
        expect(layer.videoTime).toBe(3);
    });

    it("honours clipStart", () => {
        const m = variant((x) => {
            x.pages[2].items[0].clipStart = 1.5;
        });
        const layer = stateAt(m, 13.2).layers.find((l) => l.kind === "video")!;
        expect(layer.videoTime).toBeCloseTo(3.5, 6);
    });
});

describe("stateAt: entrance animations on p004", () => {
    // p004 从 19.2 开始，转场 0.6，所以 t = 19.2 + pageTime
    it("slide enters from outside the cell, clipped to it", () => {
        const [a] = stateAt(base, 20.05).layers as [any]; // pageTime 0.85，入场 delay 0.6 -> 进度 0.5
        expect(a.opacity).toBe(1);
        expect(a.clip.x).toBe(0);
        // 向右滑动：从格子左侧之外进入，半程时偏移 -0.5 个格子宽度
        expect(a.rect.x).toBeCloseTo(-0.5 * 0.4972, 6);
        expect(a.rect.w).toBeCloseTo(0.4972, 6);
    });

    it("scale grows from 0.9 and fades in around the cell centre", () => {
        const layers = stateAt(base, 20.2).layers as any[]; // pageTime 1.0；第二张 delay 0.75 -> 进度 0.5
        const b = layers[1];
        expect(b.opacity).toBeCloseTo(0.5, 6);
        expect(b.rect.w).toBeCloseTo(0.4972 * 0.95, 6);
        const cellCentre = 0.5028 + (0.4972 / 2);
        expect(b.rect.x + (b.rect.w / 2)).toBeCloseTo(cellCentre, 6);
        expect(b.clip.w).toBeCloseTo(0.4972, 6);
    });

    it("zero-duration entrance switches on at its delay", () => {
        const m = variant((x) => {
            x.pages[1].items[0].enter = {type: "fade", delay: 1, duration: 0};
        });
        expect(stateAt(m, 5.7).layers[0]?.opacity).toBe(0); // pageTime 0.9 < 1
        expect(stateAt(m, 5.9).layers[0]?.opacity).toBe(1); // pageTime 1.1
    });
});

describe("stateAt: entrance in parallel with the transition (PRD 8.3)", () => {
    it("shows the first item entering while the page slides in", () => {
    // p002 在 4.8 开始，滑入 0.6 秒；enter.delay 为 0 和 0.15，t = 5.1 时页内时间 0.3
        const [prev, a, b] = stateAt(generated, 5.1).layers as [any, any, any];
        expect(prev.pageId).toBe("p001");
        expect(a.opacity).toBeCloseTo(easeInOut(0.3 / 0.5), 6);
        expect(b.opacity).toBeCloseTo(easeInOut(0.15 / 0.5), 6);
    });

    it("never leaves the new page empty once its first item has started entering", () => {
        const s = stateAt(generated, 4.8 + 0.2);
        expect(s.layers.filter((l) => l.pageId === "p002").some((l) => l.opacity > 0)).toBe(true);
    });
});

describe("stateAt: degradation of unknown types (PRD 7.6)", () => {
    it("treats an unknown transition type as fade", () => {
        const unknown = variant((x) => x.pages[0].transitionIn.type = "cube3d");
        expect(stateAt(unknown, 0.3)).toEqual(stateAt(base, 0.3));
    });

    it("treats an unknown entrance type as none: visible from the start of the page", () => {
        const m = variant((x) => x.pages[1].items[0].enter.type = "sparkle");
        // 转场结束后立即完全可见，不等 delay
        expect(stateAt(m, 5.5).layers[0]?.opacity).toBe(1);
        expect(stateAt(m, 5.5).layers[0]?.rect).toEqual(stateAt(m, 5.5).layers[0]?.clip);
    });

    it("treats a missing or unknown slide direction as left", () => {
        const missing = variant((x) => delete x.pages[1].transitionIn.direction);
        const unknown = variant((x) => x.pages[1].transitionIn.direction = "diagonal");
        expect(stateAt(missing, 5.1)).toEqual(stateAt(base, 5.1));
        expect(stateAt(unknown, 5.1)).toEqual(stateAt(base, 5.1));
    });
});

describe("stateAt: transition types", () => {
    it("none cuts straight to the new page", () => {
        const m = variant((x) => x.pages[2].transitionIn = {type: "none", duration: 0});
        const s = stateAt(m, 11.2);
        expect(s.layers).toHaveLength(1);
        expect(s.layers[0]?.pageId).toBe("p003");
        expect(s.layers[0]?.opacity).toBe(1);
    });

    // [方向, 新页在中点的 [x, y] 偏移, 上一页在中点的 [x, y] 偏移]
    it.each<[string, [number, number], [number, number]]>([
        ["left", [0.5, 0], [-0.5, 0]],
        ["right", [-0.5, 0], [0.5, 0]],
        ["up", [0, 0.5], [0, -0.5]],
        ["down", [0, -0.5], [0, 0.5]],
    ])("slide %s moves the new page along that direction", (direction, incoming, outgoing) => {
        const m = variant((x) => {
            x.pages[2].transitionIn = {type: "slide", direction, duration: 0.6};
        });
        const s = stateAt(m, 11.5); // 转场中点
        const prev = s.layers[0]!;
        const next = s.layers[s.layers.length - 1]!;
        expect(next.clip.x).toBeCloseTo(incoming[0], 6);
        expect(next.clip.y).toBeCloseTo(incoming[1], 6);
        expect(prev.rect.x).toBeCloseTo(outgoing[0], 6);
        expect(prev.rect.y).toBeCloseTo(outgoing[1], 6);
    });

    it("rotate：新页从放大和小角度开始、转正并淡入；上一页转出、放大并淡出", () => {
        const m = variant((x) => {
            x.pages[2].transitionIn = {type: "rotate", duration: 0.6};
        });
        const angle = (6 * Math.PI) / 180;
        const start = stateAt(m, 11.2);
        const startNext = start.layers[start.layers.length - 1]!;
        expect(startNext.opacity).toBeCloseTo(0, 6);
        expect(startNext.rotation).toBeCloseTo(angle, 10);
        expect(startNext.rect.w).toBeCloseTo(1.15, 6);

        const mid = stateAt(m, 11.5); // 缓动值 0.5
        const prev = mid.layers[0]!;
        const next = mid.layers[mid.layers.length - 1]!;
        expect(next.rotation).toBeCloseTo(angle * 0.5, 10);
        expect(next.opacity).toBeCloseTo(0.5, 6);
        expect(next.rect.w).toBeCloseTo(1.075, 6);
        expect(prev.rotation).toBeCloseTo(-angle * 0.5, 10);
        expect(prev.opacity).toBeCloseTo(0.5, 6);
        expect(prev.rect.w).toBeCloseTo(0.4972 * 1.075, 6); // 上一页的格子宽 0.4972

        const done = stateAt(m, 11.8).layers; // 转场结束后只有新页，没有旋转
        expect(done).toHaveLength(1);
        expect(done[0]!.rotation).toBeUndefined();
    });

    it("没有旋转的图层不带 rotation 字段", () => {
        expect(stateAt(base, 3).layers[0]!.rotation).toBeUndefined();
    });

    it("a transition equal to the page duration still completes at the page end", () => {
        const m = variant((x) => x.pages[0].transitionIn.duration = 4.8);
        expect(stateAt(m, 4.7).layers[0]?.opacity).toBeGreaterThan(0.99);
    });
});

describe("stateAt: 模糊背景层（格式 0.3）", () => {
    // eslint-disable-next-line no-empty-function
    const blurred = (change: (m: any) => void = () => {}): Manifest => variant((m) => (m.canvas.backdrop = "blur", change(m)));

    it("没有声明 backdrop 时不生成背景层", () => {
        for (const t of [2, 8, 15, 22]) {
            expect(stateAt(base, t).layers.some((l) => l.role === "backdrop")).toBe(false);
        }
    });

    it("单张 cover 照片和 cover 视频填满画面，不需要背景层", () => {
        expect(stateAt(blurred(), 2).layers.some((l) => l.role === "backdrop")).toBe(false);
        expect(stateAt(blurred(), 15).layers.some((l) => l.role === "backdrop")).toBe(false);
    });

    it("拼图页：背景层在所有素材层下面，取页里第一个素材，铺满画面", () => {
        const {layers} = stateAt(blurred(), 8);
        expect(layers.map((l) => l.role)).toEqual(["backdrop", undefined, undefined]);
        expect(layers[0]).toMatchObject({assetId: "m002", kind: "image", fit: "cover", opacity: 1, rect: {x: 0, y: 0, w: 1, h: 1}, clip: {x: 0, y: 0, w: 1, h: 1}});
    });

    it("完整显示（contain）的单张照片需要背景层", () => {
        const m = blurred((x) => x.pages[0].items[0].fit = "contain");
        expect(stateAt(m, 2).layers.map((l) => l.role)).toEqual(["backdrop", undefined]);
    });

    it("完整显示的视频页：背景层带同一时刻的 videoTime", () => {
        const m = blurred((x) => x.pages[2].items[0].fit = "contain");
        const layers = stateAt(m, 13).layers;
        expect(layers[0]).toMatchObject({role: "backdrop", assetId: "m004", kind: "video"});
        expect(layers[0]!.videoTime).toBeCloseTo(1.8, 10);
        expect(layers[1]!.videoTime).toBeCloseTo(1.8, 10);
    });

    it("转场中背景层跟随整页变换：滑动时跟着新页进入，淡入时随整页不透明度变化", () => {
    // p001 -> p002 滑动，进度 0.5 处缓动值 0.5
        const slide = stateAt(blurred(), 4.8 + 0.3).layers.filter((l) => l.role === "backdrop");
        expect(slide).toHaveLength(1);
        expect(slide[0]!.rect.x).toBeCloseTo(0.5, 6); // 新页向左滑入，偏移 (1-p) = 0.5
        const fade = blurred((x) => {
            x.pages[1].transitionIn = {type: "fade", duration: 0.6};
        });
        expect(stateAt(fade, 4.8 + 0.3).layers.find((l) => l.role === "backdrop")!.opacity).toBeCloseTo(0.5, 6);
    });
});

describe("stateAt: Ken Burns（格式 0.3 的 motion）", () => {
    // p001 [0, 4.8)：单张 cover 照片 m001，格子铺满画布
    const withMotion = (motion: unknown): Manifest => variant((m) => m.pages[0].items[0].motion = motion);
    const zoomIn = withMotion({from: {scale: 1, x: 0, y: 0}, to: {scale: 1.1, x: 0.04, y: -0.02}});

    it("整页时长内匀速从 from 变到 to：中点在两者正中间，末尾到达 to", () => {
        const mid = stateAt(zoomIn, 2.4).layers[0]!.rect;
        expect(mid.w).toBeCloseTo(1.05, 10);
        expect(mid.h).toBeCloseTo(1.05, 10);
        // 偏移以格子宽、高为单位，围绕格子中心
        expect(mid.x).toBeCloseTo(0.5 + 0.02 - (1.05 / 2), 10);
        expect(mid.y).toBeCloseTo(0.5 - 0.01 - (1.05 / 2), 10);
        const end = stateAt(zoomIn, 4.79).layers[0]!.rect;
        expect(end.w).toBeCloseTo(1.1, 2);
    });

    it("裁切区域仍是格子本身，素材超出格子的部分不可见", () => {
        expect(stateAt(zoomIn, 3).layers[0]!.clip).toEqual({x: 0, y: 0, w: 1, h: 1});
    });

    it("没有 motion 时内容矩形不变", () => {
        expect(stateAt(base, 3).layers[0]!.rect).toEqual({x: 0, y: 0, w: 1, h: 1});
    });

    it("与入场动画叠加：缩放相乘", () => {
        const m = variant((x) => {
            x.pages[1].items[0].motion = {from: {scale: 1.1, x: 0, y: 0}, to: {scale: 1.1, x: 0, y: 0}};
            x.pages[1].items[0].enter = {type: "scale", delay: 0, duration: 0.5};
        });
        // 入场结束后（页内 1 秒）缩放为 1 × 1.1
        const layer = stateAt(m, 4.8 + 1).layers.find((l) => l.assetId === "m002")!;
        expect(layer.rect.w).toBeCloseTo(0.4972 * 1.1, 10);
    });

    it("转场中上一页停在它最后一刻的 motion 状态", () => {
        const m = variant((x) => {
            x.pages[0].items[0].motion = {from: {scale: 1, x: 0, y: 0}, to: {scale: 1.08, x: 0, y: 0}};
        });
        const outgoing = stateAt(m, 4.8 + 0.1).layers[0]!;
        expect(outgoing.assetId).toBe("m001");
        expect(outgoing.rect.w).toBeGreaterThanOrEqual(1.08 - 1e-9);
    });
});

describe("stateAt: 片头标题层（格式 0.3）", () => {
    const titled = variant((m) => {
        m.assets.push({id: "t001", type: "image", src: "media/title.png", width: 1920, height: 1080});
        m.titleCard = {assetId: "t001", start: 0.3, duration: 2.7, fadeIn: 0.5, fadeOut: 0.5};
    });
    const titleOf = (t: number) => stateAt(titled, t).layers.find((l) => l.role === "title");

    it("显示时间内出现在最上层，盖满画布；之前和之后没有", () => {
        expect(titleOf(0.2)).toBeUndefined();
        expect(titleOf(3)).toBeUndefined();
        expect(stateAt(titled, 1).layers.at(-1)).toMatchObject({role: "title", assetId: "t001", kind: "image", rect: {x: 0, y: 0, w: 1, h: 1}});
    });

    it("淡入、满、淡出", () => {
        expect(titleOf(0.3 + 0.25)!.opacity).toBeCloseTo(0.5, 6);
        expect(titleOf(1.5)!.opacity).toBe(1);
        expect(titleOf(3 - 0.25)!.opacity).toBeCloseTo(0.5, 6);
        expect(titleOf(0.3)).toBeUndefined();
    });

    it("没有 titleCard 时不出现", () => {
        expect(stateAt(base, 1).layers.some((l) => l.role === "title")).toBe(false);
    });
});

describe("stateAt: 每页说明层（格式 0.5）", () => {
    const page = base.pages[0]!;
    const captioned = variant((m) => {
        m.assets.push({id: "c001", type: "image", src: "media/c001.png", width: 1920, height: 1080});
        m.pages[0].caption = {assetId: "c001", fadeIn: 0.5, fadeOut: 0.5, text: "说明"};
        // 关掉转场，避免淡入阶段再乘上转场透明度
        m.pages[0].transitionIn = {type: "none", duration: 0};
    });
    const captionOf = (t: number) => stateAt(captioned, t).layers.find((l) => l.role === "caption");

    it("页内出现在图层里，盖满画布；omitTitle 只去掉 title 不影响它", () => {
        const mid = page.start + (page.duration / 2);
        expect(captionOf(mid)).toMatchObject({role: "caption", assetId: "c001", rect: {x: 0, y: 0, w: 1, h: 1}, opacity: 1});
        const layers = stateAt(captioned, mid).layers.filter((l) => l.role !== "title");
        expect(layers.some((l) => l.role === "caption")).toBe(true);
    });

    it("页开始后淡入、页结束前淡出", () => {
        expect(captionOf(page.start + 0.25)!.opacity).toBeCloseTo(0.5, 6);
        expect(captionOf(page.start + (page.duration / 2))!.opacity).toBe(1);
        expect(captionOf(page.start + page.duration - 0.25)!.opacity).toBeCloseTo(0.5, 6);
        expect(captionOf(page.start)).toBeUndefined();
    });

    it("没有 caption 时不出现", () => {
        expect(stateAt(base, page.start + 1).layers.some((l) => l.role === "caption")).toBe(false);
    });
});

describe("bgm helpers", () => {
    it("fades in and out per fadeIn / fadeOut (A-03)", () => {
        expect(bgmGainAt(base, 0)).toBe(0);
        expect(bgmGainAt(base, 0.5)).toBeCloseTo(0.5, 6);
        expect(bgmGainAt(base, 10)).toBe(1);
        expect(bgmGainAt(base, base.duration - 1)).toBeCloseTo(0.5, 6);
        expect(bgmGainAt(base, base.duration)).toBe(0);
    });

    it("applies volume and handles zero fades", () => {
        const m = variant((x) => {
            x.bgm.volume = 0.4;
            x.bgm.fadeIn = 0;
            x.bgm.fadeOut = 0;
        });
        expect(bgmGainAt(m, 0)).toBeCloseTo(0.4, 6);
        expect(bgmGainAt(m, m.duration)).toBeCloseTo(0.4, 6);
    });

    it("returns silence and no position without bgm", () => {
        const m = variant((x) => delete x.bgm);
        expect(bgmGainAt(m, 5)).toBe(0);
        expect(bgmPositionAt(m, 5)).toBeNull();
    });

    it("maps film time to audio position, looping or stopping (A-04)", () => {
        expect(bgmPositionAt(base, 10)).toBe(10);
        const shortLoop = variant((x) => {
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 10;
            x.bgm.loop = true;
        });
        expect(bgmPositionAt(shortLoop, 25)).toBeCloseTo(5, 6);
        const shortNoLoop = variant((x) => {
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 10;
        });
        expect(bgmPositionAt(shortNoLoop, 25)).toBeNull();
        expect(bgmPositionAt(shortNoLoop, 9)).toBe(9);
    });

    it("bgm.start 把位置整体前移；缺省 0 与旧包相同；循环时对曲长取模", () => {
        expect(bgmPositionAt(base, 0)).toBe(0);
        const started = variant((x) => {
            x.bgm.start = 20;
        });
        expect(bgmPositionAt(started, 0)).toBe(20);
        expect(bgmPositionAt(started, 5)).toBe(25);
        const shortLoop = variant((x) => {
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 30;
            x.bgm.loop = true;
            x.bgm.start = 20;
        });
        expect(bgmPositionAt(shortLoop, 15)).toBeCloseTo(5, 6);
        const shortNoLoop = variant((x) => {
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 25;
            x.bgm.start = 20;
        });
        expect(bgmPositionAt(shortNoLoop, 0)).toBe(20);
        expect(bgmPositionAt(shortNoLoop, 5)).toBeNull();
    });

    it("多首配乐按可播时长接力；第 30、60 秒换曲；loop 时整表再来", () => {
        const multi = variant((x) => {
            x.assets.push(
                {id: "a2", type: "audio", src: "audio/b.m4a", duration: 30},
                {id: "a3", type: "audio", src: "audio/c.m4a", duration: 30},
            );
            x.bgm.assetId = "a001";
            x.bgm.start = 0;
            x.bgm.loop = true;
            x.bgm.tracks = [
                {assetId: "a001", start: 0},
                {assetId: "a2", start: 0},
                {assetId: "a3", start: 0},
            ];
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 30;
            x.duration = 100;
        });
        expect(bgmPlaybackAt(multi, 0)).toMatchObject({assetId: "a001", position: 0, trackIndex: 0});
        expect(bgmPlaybackAt(multi, 29)).toMatchObject({assetId: "a001", trackIndex: 0});
        expect(bgmPlaybackAt(multi, 30)).toMatchObject({assetId: "a2", position: 0, trackIndex: 1});
        expect(bgmPlaybackAt(multi, 60)).toMatchObject({assetId: "a3", position: 0, trackIndex: 2});
        expect(bgmPlaybackAt(multi, 90)).toMatchObject({assetId: "a001", position: 0, trackIndex: 0});
        const noLoop = {...multi, bgm: {...multi.bgm!, loop: false}};
        expect(bgmPlaybackAt(noLoop, 90)).toBeNull();
    });

    it("多首时每段起点只作用于该段", () => {
        const multi = variant((x) => {
            x.assets.push({id: "a2", type: "audio", src: "audio/b.m4a", duration: 40});
            // eslint-disable-next-line max-nested-callbacks
            x.assets.find((a: any) => a.id === "a001").duration = 40;
            x.bgm.assetId = "a001";
            x.bgm.start = 10;
            x.bgm.loop = false;
            x.bgm.tracks = [
                {assetId: "a001", start: 10},
                {assetId: "a2", start: 5},
            ];
            x.duration = 50;
        });
        // 第一段可播 30 秒（40-10）；影片 0 对应曲子 10
        expect(bgmPlaybackAt(multi, 0)).toMatchObject({assetId: "a001", position: 10, trackIndex: 0});
        expect(bgmPlaybackAt(multi, 30)).toMatchObject({assetId: "a2", position: 5, trackIndex: 1});
    });
});

describe("videoAudioGain (A-05)", () => {
    const FADE = VIDEO_AUDIO_FADE_SECONDS;
    const duration = 8;

    it("淡入淡出时长是 0.1 秒", () => {
        expect(FADE).toBe(0.1);
    });

    it("页开头和结尾为 0，淡入淡出中点为 0.5，中段为 1", () => {
        expect(videoAudioGain(0, duration)).toBe(0);
        expect(videoAudioGain(FADE / 2, duration)).toBeCloseTo(0.5, 9);
        expect(videoAudioGain(FADE, duration)).toBe(1);
        expect(videoAudioGain(duration / 2, duration)).toBe(1);
        expect(videoAudioGain(duration - FADE, duration)).toBeCloseTo(1, 9);
        expect(videoAudioGain(duration - (FADE / 2), duration)).toBeCloseTo(0.5, 9);
        expect(videoAudioGain(duration, duration)).toBe(0);
    });

    it("在淡入淡出区间内连续、单调", () => {
        let previous = -1;
        for (let i = 0; i <= 100; i++) {
            const gain = videoAudioGain((FADE * i) / 100, duration);
            expect(gain).toBeGreaterThanOrEqual(previous);
            previous = gain;
        }
        previous = 2;
        for (let i = 0; i <= 100; i++) {
            const gain = videoAudioGain(duration - FADE + ((FADE * i) / 100), duration);
            expect(gain).toBeLessThanOrEqual(previous);
            previous = gain;
        }
    });

    it("范围外的时间被限制在 0 到 1；很短的页淡入淡出重叠，最大值小于 1", () => {
        expect(videoAudioGain(-1, duration)).toBe(0);
        expect(videoAudioGain(duration + 1, duration)).toBe(0);
        expect(videoAudioGain(0.05, 0.1)).toBeCloseTo(0.25, 9);
    });

    it("连续两个视频页：边界两侧的增益都降到 0，不会从非零直接跳到零", () => {
        expect(videoAudioGain(duration, duration)).toBe(0);
        expect(videoAudioGain(0, duration)).toBe(0);
        expect(videoAudioGain(duration - 0.001, duration)).toBeLessThan(0.02);
        expect(videoAudioGain(0.001, duration)).toBeLessThan(0.02);
    });
});

/** 照片、有声视频、照片三段，配乐压到 duck。docs/dev-0.6.0.md 1.2 的例子 */
const mixingFilm = function mixingFilm(change?: (m: Manifest) => void): Manifest {
    const page = (id: string, start: number, duration: number, assetId: string): Manifest["pages"][number] => ({id, start, duration, items: [{assetId, frame: {x: 0, y: 0, w: 1, h: 1}}]});
    const manifest: Manifest = {
        formatVersion: "0.4",
        id: "mix",
        title: "mix",
        createdAt: "2026-11-25T00:00:00Z",
        canvas: {aspectRatio: "16:9", width: 1920, height: 1080, background: "#000000"},
        duration: 14,
        assets: [
            {id: "p1", type: "image", src: "media/p1.jpg", width: 100, height: 100},
            {id: "v1", type: "video", src: "media/v1.mp4", width: 100, height: 100, duration: 6, hasAudio: true},
            {id: "p2", type: "image", src: "media/p2.jpg", width: 100, height: 100},
            {id: "a1", type: "audio", src: "audio/bgm.m4a", duration: 60},
        ],
        bgm: {assetId: "a1", volume: 1, fadeIn: 0, fadeOut: 0, duck: 0.3},
        videoVolume: 1,
        pages: [page("a", 0, 4, "p1"), page("b", 4, 6, "v1"), page("c", 10, 4, "p2")],
    };
    change?.(manifest);
    return manifest;
};

describe("mixing (format 0.4)", () => {
    it("videoVolume 缺省：有配乐为 0，没有配乐为 1", () => {
        expect(videoVolumeOf(base)).toBe(0);
        expect(videoVolumeOf(variant((m) => delete m.bgm))).toBe(1);
        expect(videoVolumeOf(mixingFilm((m) => {
            m.videoVolume = 0.5;
        }))).toBe(0.5);
    });

    it("没有 duck 的旧清单，配乐增益与只算淡入淡出相同", () => {
        for (let t = 0; t <= base.duration; t += 0.25) {
            expect(bgmDuckAt(base, t)).toBe(1);
            expect(bgmGainAt(base, t)).toBeCloseTo(bgmFadeGainAt(base, t), 9);
        }
    });

    it("有声视频页开始前 0.5 秒压低，页内保持，结束后 0.5 秒恢复（A-09）", () => {
        const m = mixingFilm();
        expect(bgmDuckAt(m, 3.5)).toBeCloseTo(1, 9);
        expect(bgmDuckAt(m, 3.75)).toBeCloseTo(0.65, 9);
        expect(bgmDuckAt(m, 4)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(m, 7)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(m, 10)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(m, 10.5)).toBeCloseTo(1, 9);
        expect(bgmGainAt(m, 7)).toBeCloseTo(0.3, 9);
    });

    it("相邻两个有声视频页之间不回升；第一页就是视频时从 0 秒起就是 duck", () => {
        const joined = mixingFilm((m) => {
            m.pages = [
                {id: "a", start: 0, duration: 4, items: [{assetId: "v1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
                {id: "b", start: 4, duration: 4, items: [{assetId: "v1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
                {id: "c", start: 8, duration: 6, items: [{assetId: "p1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
            ];
        });
        expect(bgmDuckAt(joined, 0)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(joined, 4)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(joined, 8)).toBeCloseTo(0.3, 9);
        expect(bgmDuckAt(joined, 8 + BGM_DUCK_FADE_SECONDS)).toBeCloseTo(1, 9);
    });

    it("静音的视频、没有音轨的视频、原声音量为 0 都不算有声视频页", () => {
        const m = mixingFilm();
        expect(isSoundPage(m, m.pages[1]!)).toBe(true);
        expect(isSoundPage(m, m.pages[0]!)).toBe(false);
        const muted = mixingFilm((film) => {
            film.pages[1]!.items[0]!.muted = true;
        });
        expect(isSoundPage(muted, muted.pages[1]!)).toBe(false);
        expect(bgmDuckAt(muted, 7)).toBe(1);
        const silent = mixingFilm((film) => {
            film.assets[1]!.hasAudio = false;
        });
        expect(isSoundPage(silent, silent.pages[1]!)).toBe(false);
        const quiet = mixingFilm((film) => {
            film.videoVolume = 0;
        });
        expect(isSoundPage(quiet, quiet.pages[1]!)).toBe(false);
    });

    it("视频原声：整片音量乘每页首尾淡入淡出；静音为 0；旧包有配乐时为 0", () => {
        const m = mixingFilm();
        const page = m.pages[1]!;
        const item = page.items[0]!;
        expect(videoSoundGain(m, page, item, 0)).toBe(0);
        expect(videoSoundGain(m, page, item, page.duration / 2)).toBeCloseTo(1, 9);
        expect(videoSoundGain(m, page, {...item, muted: true}, page.duration / 2)).toBe(0);
        expect(videoSoundGain(base, base.pages[2]!, base.pages[2]!.items[0]!, 4)).toBe(0);
        const noMusic = variant((film) => delete film.bgm);
        const bare = noMusic.pages[2]!;
        expect(videoSoundGain(noMusic, bare, bare.items[0]!, bare.duration / 2)).toBeCloseTo(1, 9);
    });

    it("压低曲线的折点覆盖渐变的两端和中点", () => {
        const knots = bgmDuckKnots(mixingFilm());
        expect(knots).toEqual([3.5, 4, 10, 10.5]);
        const close = mixingFilm((m) => {
            m.duration = 12;
            m.pages = [
                {id: "a", start: 0, duration: 4, items: [{assetId: "v1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
                {id: "b", start: 4.4, duration: 4, items: [{assetId: "v1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
                {id: "c", start: 8.4, duration: 3.6, items: [{assetId: "p1", frame: {x: 0, y: 0, w: 1, h: 1}}]},
            ];
        });
        expect(bgmDuckKnots(close)).toContain(4.2);
        expect(bgmDuckAt(close, 4.2)).toBeCloseTo(0.58, 9);
    });
});
