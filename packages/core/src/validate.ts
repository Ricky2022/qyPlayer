import {
    KNOWN_DIRECTIONS,
    KNOWN_ENTER_TYPES,
    KNOWN_TRANSITION_TYPES,
    SUPPORTED_FORMAT_VERSIONS,
    hasAssetTypeInfo,
    type Manifest,
} from "./manifest";
import {checkPackagePath} from "./paths";
import validateSchema from "./schemaValidator.generated";

export interface ValidationIssue {
    /** 稳定的问题类别，界面据此显示用户能看懂的说明 */
    code: string;
    /** 出问题的位置，JSON Pointer 风格，例如 /pages/1/items/0/frame */
    path: string;
    /** 面向开发者的英文说明 */
    message: string;
}

export interface ValidationResult {
    ok: boolean;
    errors: ValidationIssue[];
    /** 不影响播放的问题，例如未知的转场类型（播放时会降级） */
    warnings: ValidationIssue[];
    /** 仅在 ok 为 true 时存在 */
    manifest?: Manifest;
}

/** 时间比较的容差（秒）。生成器输出按毫秒取整。 */
const TIME_EPSILON = 1e-3;
const GEOMETRY_EPSILON = 1e-9;

const fail = function fail(errors: ValidationIssue[]): ValidationResult {
    return {ok: false, errors, warnings: []};
};

/**
 * 校验清单对象（PRD F-PKG-05）。分三层：版本 → JSON Schema 结构 → 跨字段语义。
 * 结构不通过时不再做语义校验，避免对残缺数据产生误导性的二次报错。
 */
const checkSemantics = function checkSemantics(m: Manifest, errors: ValidationIssue[], warnings: ValidationIssue[]): void {
    const err = (code: string, path: string, message: string) => errors.push({code, path, message});
    const checkAnimation = function checkAnimation(
        kind: "transitionIn" | "enter",
        type: string,
        direction: string | undefined,
        known: readonly string[],
        path: string,
    ): void {
        const code = kind === "transitionIn" ? "unknown-transition-type" : "unknown-enter-type";
        if (!known.includes(type)) {
            warnings.push({code, path: `${path}/type`, message: `unknown ${kind} type "${type}" will be degraded by players`});
        }
        if (type === "slide") {
            if (direction === undefined) {
                err("missing-direction", `${path}/direction`, `${kind} "slide" requires a direction`);
            } else if (!(KNOWN_DIRECTIONS as readonly string[]).includes(direction)) {
                warnings.push({code: "unknown-direction", path: `${path}/direction`, message: `unknown direction "${direction}"`});
            }
        }
    };

    // 画布比例与尺寸一致（含格式 0.5 的 1:1、4:3）
    const ratioOf = (aspect: string): number | undefined => {
        switch (aspect) {
            case "16:9":
                return 16 / 9;
            case "9:16":
                return 9 / 16;
            case "1:1":
                return 1;
            case "4:3":
                return 4 / 3;
            default:
                return undefined;
        }
    };
    const expectedRatio = ratioOf(m.canvas.aspectRatio);
    if (expectedRatio !== undefined && Math.abs((m.canvas.width / m.canvas.height) - expectedRatio) > 0.01) {
        err("canvas-ratio-mismatch", "/canvas", `${m.canvas.width}x${m.canvas.height} does not match ${m.canvas.aspectRatio}`);
    }

    // 标识唯一
    const assets = new Map<string, Manifest["assets"][number]>();
    m.assets.forEach((a, i) => {
        if (assets.has(a.id)) {
            err("duplicate-id", `/assets/${i}/id`, `duplicate asset id ${a.id}`);
        }
        assets.set(a.id, a);
    });
    const pageIds = new Set<string>();
    m.pages.forEach((p, i) => {
        if (pageIds.has(p.id)) {
            err("duplicate-id", `/pages/${i}/id`, `duplicate page id ${p.id}`);
        }
        pageIds.add(p.id);
    });

    // 素材类型信息（仅 0.2 起；必需字段由 schema 保证存在）
    if (hasAssetTypeInfo(m.formatVersion)) {
        m.assets.forEach((a, i) => {
            for (const [key, value] of [
                ["mimeType", a.mimeType],
                ["source/mimeType", a.source?.mimeType],
            ] as const) {
                if (value !== undefined && !value.startsWith(`${a.type}/`)) {
                    err("mime-type-mismatch", `/assets/${i}/${key}`, `${key} "${value}" does not match asset type ${a.type}`);
                }
            }
            if (a.source && !a.source.transcoded && a.source.mimeType !== a.mimeType) {
                err("source-not-transcoded-mismatch", `/assets/${i}/source`, "source is not transcoded but its mimeType differs from the asset mimeType");
            }
        });
    }

    // 路径安全（PRD 7.3）
    m.assets.forEach((a, i) => {
        for (const key of ["src", "original"] as const) {
            const value = a[key];
            if (value === undefined) {
                continue;
            }
            const problem = checkPackagePath(value);
            if (problem) {
                err(problem, `/assets/${i}/${key}`, `unsafe path "${value}": ${problem}`);
            }
        }
    });
    if (m.cover !== undefined) {
        const problem = checkPackagePath(m.cover);
        if (problem) {
            err(problem, "/cover", `unsafe path "${m.cover}": ${problem}`);
        }
    }

    // 背景音乐引用（含多首 tracks）
    if (m.bgm) {
        const a = assets.get(m.bgm.assetId);
        if (!a) {
            err("unknown-reference", "/bgm/assetId", `bgm refers to unknown asset ${m.bgm.assetId}`);
        } else if (a.type !== "audio") {
            err("wrong-asset-type", "/bgm/assetId", `bgm asset ${a.id} is ${a.type}, expected audio`);
        }
        if (m.bgm.tracks) {
            if (m.bgm.tracks.length === 0) {
                err("schema", "/bgm/tracks", "bgm.tracks must not be empty when present");
            }
            if (m.bgm.tracks[0] && m.bgm.tracks[0].assetId !== m.bgm.assetId) {
                err("schema", "/bgm/tracks/0/assetId", "bgm.tracks[0].assetId must equal bgm.assetId");
            }
            m.bgm.tracks.forEach((track, index) => {
                const trackAsset = assets.get(track.assetId);
                if (!trackAsset) {
                    err("unknown-reference", `/bgm/tracks/${index}/assetId`, `bgm track refers to unknown asset ${track.assetId}`);
                } else if (trackAsset.type !== "audio") {
                    err("wrong-asset-type", `/bgm/tracks/${index}/assetId`, `bgm track asset ${trackAsset.id} is ${trackAsset.type}, expected audio`);
                }
            });
        }
    }

    // 片头标题图片（格式 0.3）：引用图片素材，显示时间落在影片内
    if (m.titleCard) {
        const a = assets.get(m.titleCard.assetId);
        if (!a) {
            err("unknown-reference", "/titleCard/assetId", `titleCard refers to unknown asset ${m.titleCard.assetId}`);
        } else if (a.type !== "image") {
            err("wrong-asset-type", "/titleCard/assetId", `titleCard asset ${a.id} is ${a.type}, expected image`);
        }
        if (m.titleCard.start + m.titleCard.duration > m.duration + TIME_EPSILON) {
            err("title-card-out-of-range", "/titleCard", `titleCard ends at ${m.titleCard.start + m.titleCard.duration}s, after the film ends at ${m.duration}s`);
        }
    }

    // 页：时间连续、转场、素材引用、格子、说明文字
    let expectedStart = 0;
    m.pages.forEach((page, pi) => {
        const at = `/pages/${pi}`;
        if (Math.abs(page.start - expectedStart) > TIME_EPSILON) {
            err("page-timeline", `${at}/start`, `page ${page.id} starts at ${page.start}, expected ${expectedStart}`);
        }
        expectedStart = page.start + page.duration;

        const tr = page.transitionIn;
        if (tr) {
            if (tr.duration > page.duration + TIME_EPSILON) {
                err("transition-too-long", `${at}/transitionIn/duration`, `transition ${tr.duration}s exceeds page duration ${page.duration}s`);
            }
            checkAnimation("transitionIn", tr.type, tr.direction, KNOWN_TRANSITION_TYPES, `${at}/transitionIn`);
        }

        if (page.caption) {
            const a = assets.get(page.caption.assetId);
            if (!a) {
                err("unknown-reference", `${at}/caption/assetId`, `caption refers to unknown asset ${page.caption.assetId}`);
            } else if (a.type !== "image") {
                err("wrong-asset-type", `${at}/caption/assetId`, `caption asset ${a.id} is ${a.type}, expected image`);
            }
            if (page.caption.fadeIn + page.caption.fadeOut > page.duration + TIME_EPSILON) {
                err("caption-fade-too-long", `${at}/caption`, `caption fades ${page.caption.fadeIn + page.caption.fadeOut}s exceed page duration ${page.duration}s`);
            }
        }

        page.items.forEach((item, ii) => {
            const ip = `${at}/items/${ii}`;
            const a = assets.get(item.assetId);
            if (!a) {
                err("unknown-reference", `${ip}/assetId`, `item refers to unknown asset ${item.assetId}`);
            } else if (a.type === "audio") {
                err("wrong-asset-type", `${ip}/assetId`, `item asset ${a.id} is audio, expected image or video`);
            }

            const f = item.frame;
            if (f.x + f.w > 1 + GEOMETRY_EPSILON || f.y + f.h > 1 + GEOMETRY_EPSILON) {
                err("frame-out-of-canvas", `${ip}/frame`, "frame extends beyond the canvas");
            }
            if (item.enter) {
                checkAnimation("enter", item.enter.type, item.enter.direction, KNOWN_ENTER_TYPES, `${ip}/enter`);
            }
        });

        for (let i = 0; i < page.items.length; i++) {
            for (let j = i + 1; j < page.items.length; j++) {
                const a = page.items[i]!.frame;
                const b = page.items[j]!.frame;
                const overlap
                    = a.x < b.x + b.w - GEOMETRY_EPSILON
                        && b.x < a.x + a.w - GEOMETRY_EPSILON
                        && a.y < b.y + b.h - GEOMETRY_EPSILON
                        && b.y < a.y + a.h - GEOMETRY_EPSILON;
                if (overlap) {
                    err("frames-overlap", `${at}/items`, `items ${i} and ${j} overlap`);
                }
            }
        }
    });

    if (Math.abs(m.duration - expectedStart) > TIME_EPSILON) {
        err("duration-mismatch", "/duration", `duration ${m.duration} does not equal the sum of page durations ${expectedStart}`);
    }
};
export const validateManifest = function validateManifest(input: unknown): ValidationResult {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
        return fail([{code: "schema", path: "", message: "manifest must be a JSON object"}]);
    }

    const version = (input as {formatVersion?: unknown}).formatVersion;
    if (typeof version === "string" && !SUPPORTED_FORMAT_VERSIONS.includes(version)) {
        return fail([
            {
                code: "unsupported-version",
                path: "/formatVersion",
                message: `format version ${version} is not supported (supported: ${SUPPORTED_FORMAT_VERSIONS.join(", ")})`,
            },
        ]);
    }

    // 结构校验用预编译的函数（由 spec/manifest.schema.json 生成，见 docs/dev-0.3.0.md 7.2）
    if (!validateSchema(input)) {
        return fail(
            (validateSchema.errors ?? []).map((e) => ({
                code: "schema",
                path: e.instancePath,
                message: `${e.instancePath || "/"} ${e.message ?? "is invalid"}`,
            })),
        );
    }

    const manifest = input as unknown as Manifest;
    const errors: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];
    checkSemantics(manifest, errors, warnings);
    return errors.length > 0 ? {ok: false, errors, warnings} : {ok: true, errors, warnings, manifest};
};
