// 封面（docs/dev-0.3.0.md 5.7、docs/editor-roadmap.md P1-3）：保存包时写入 cover.jpg。
// 取该页播放到一半时的整页画面（含拼图与滤镜，不含片头标题），长边不超过 640。
// 取不到画面时不写 cover，也不报错。
import type {Manifest} from "@qyplayer/core";
import {renderPageFrame, type ThumbnailSource} from "../player/thumbnails";
import type {BlobFile} from "./buildPackage";

export const COVER_PATH = "cover.jpg";
/** 封面长边不超过的像素数（T-25） */
export const COVER_MAX_SIDE = 640;
/** 封面取该页时长的这个比例处（页中点） */
export const COVER_AT = 0.5;
const COVER_QUALITY = 0.8;

/** 解析封面页下标：非法或越界时回退到第 0 页 */
export const resolvedCoverPageIndex = function resolvedCoverPageIndex(manifest: Manifest, preferred?: number | null): number {
    const fromGenerator = manifest.generator?.coverPageIndex;
    const raw = preferred !== undefined && preferred !== null ? preferred : fromGenerator;
    if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw < manifest.pages.length) {
        return raw;
    }
    return 0;
};

/** 把封面放进文件列表，并让清单的 cover 指向它 */
export const withCover = function withCover(manifest: Manifest, files: readonly BlobFile[], cover: Blob): {
    manifest: Manifest;
    files: BlobFile[];
} {
    return {manifest: {...manifest, cover: COVER_PATH}, files: [...files, {path: COVER_PATH, data: cover}]};
};

const canvasToJpeg = async function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob | undefined> {
    try {
        return await new Promise<Blob | undefined>((resolve) => {
            canvas.toBlob((blob) => resolve(blob ?? undefined), "image/jpeg", COVER_QUALITY);
        });
    } catch {
        return undefined;
    }
};

/** 渲染封面；解不了画面时返回 undefined */
export const renderCover = async function renderCover(
    manifest: Manifest,
    files: readonly BlobFile[],
    pageIndex?: number | null,
): Promise<Blob | undefined> {
    const index = resolvedCoverPageIndex(manifest, pageIndex);
    if (!manifest.pages[index]) {
        return undefined;
    }
    const byPath = new Map(files.map((f) => [f.path, f.data]));
    const source: ThumbnailSource = {
        manifest,
        // eslint-disable-next-line @typescript-eslint/require-await
        readBlob: async (path) => {
            const blob = byPath.get(path);
            if (!blob) {
                throw new Error(`missing ${path}`);
            }
            return blob;
        },
        unsupported: new Set(),
    };
    try {
        const canvas = await renderPageFrame(source, index, COVER_AT, COVER_MAX_SIDE);
        return await canvasToJpeg(canvas);
    } catch {
        return undefined;
    }
};

/** 给包加上封面；取不到画面就原样返回。pageIndex 缺省时读 generator.coverPageIndex，再缺省第 0 页 */
export const addCover = async function addCover(
    manifest: Manifest,
    files: readonly BlobFile[],
    pageIndex?: number | null,
): Promise<{
    manifest: Manifest;
    files: BlobFile[];
}> {
    const cover = await renderCover(manifest, files, pageIndex);
    return cover ? withCover(manifest, files, cover) : {manifest, files: [...files]};
};
