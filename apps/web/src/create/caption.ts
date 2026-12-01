// 每页说明文字图片（docs/dev-0.6.2.md / editor-roadmap P1-1）：
// 制作时画成与画布同尺寸的透明 PNG；播放器只负责按淡入淡出盖到画面上。
import {MAX_CAPTION_LENGTH} from "@qyplayer/core";

/** 字号占画布短边的比例（介于标题与副标题之间） */
export const CAPTION_FONT_RATIO = 0.045;
/** 左右和底部留白占画布短边的比例 */
export const CAPTION_MARGIN_RATIO = 0.06;
const LINE_HEIGHT = 1.25;
const ELLIPSIS = "…";

/** 第 index 页说明在包内的素材 id 与路径（与页号对齐，缺页可跳号） */
export const captionAssetId = function captionAssetId(pageIndex: number): string {
    return `c${String(pageIndex + 1).padStart(3, "0")}`;
};
export const captionPath = function captionPath(pageIndex: number): string {
    return `media/${captionAssetId(pageIndex)}.png`;
};

export type MeasureCaption = (text: string, fontPx: number) => number;

export interface CaptionRequest {
    text: string;
    width: number;
    height: number;
}

export interface CaptionLine {
    text: string;
    x: number;
    y: number;
    fontPx: number;
}

export interface CaptionLayout {
    lines: CaptionLine[];
}

/** 去掉首尾空白并截到最多 MAX_CAPTION_LENGTH 个码点 */
export const clampCaptionText = function clampCaptionText(text: string): string {
    return Array.from(text.trim()).slice(0, MAX_CAPTION_LENGTH).join("");
};

const FONT_FAMILY = "\"PingFang SC\", \"Microsoft YaHei\", \"Noto Sans CJK SC\", system-ui, sans-serif";
const fontOf = (fontPx: number): string => `500 ${fontPx}px ${FONT_FAMILY}`;

/** 单行居中；过宽时末尾加省略号。空文字返回空排版 */
export const layoutCaption = function layoutCaption(request: CaptionRequest, measure: MeasureCaption): CaptionLayout {
    const text = clampCaptionText(request.text);
    if (text === "") {
        return {lines: []};
    }
    const {width, height} = request;
    const shortSide = Math.min(width, height);
    const margin = Math.round(shortSide * CAPTION_MARGIN_RATIO);
    const fontPx = Math.round(shortSide * CAPTION_FONT_RATIO);
    const maxWidth = width - (margin * 2);
    const widthOf = (s: string): number => measure(s, fontPx);
    let line = text;
    if (widthOf(line) > maxWidth) {
        let chars = Array.from(line);
        while (chars.length > 0 && widthOf(chars.join("") + ELLIPSIS) > maxWidth) {
            chars = chars.slice(0, -1);
        }
        line = chars.join("") + ELLIPSIS;
    }
    const lineBottom = height - margin;
    const y = Math.round(lineBottom - (fontPx * (LINE_HEIGHT - 1) * 0.5));
    const x = Math.round((width - widthOf(line)) / 2);
    return {lines: [{text: line, x, y, fontPx}]};
};

/** 画出说明图片并导出 PNG */
export const renderCaption = async function renderCaption(request: CaptionRequest): Promise<Blob> {
    const canvas = new OffscreenCanvas(request.width, request.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("Canvas 2D is not available");
    }
    const layout = layoutCaption(request, (text, fontPx) => {
        ctx.font = fontOf(fontPx);
        return ctx.measureText(text).width;
    });
    if (layout.lines.length === 0) {
        return canvas.convertToBlob({type: "image/png"});
    }
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = Math.round(Math.min(request.width, request.height) * 0.006);
    ctx.fillStyle = "#ffffff";
    for (const line of layout.lines) {
        ctx.font = fontOf(line.fontPx);
        ctx.fillText(line.text, line.x, line.y);
    }
    return canvas.convertToBlob({type: "image/png"});
};
