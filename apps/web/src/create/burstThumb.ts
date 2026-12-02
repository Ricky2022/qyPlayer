// 把照片画成长边 32 像素的灰度图，供连拍比较。解不出来（例如不支持的 HEIC）返回 null，这张就不参与分组。
import {BURST_EDGE} from "@qyplayer/core";

export const thumbnailPixels = async function thumbnailPixels(blob: Blob): Promise<Uint8Array | null> {
    try {
        const bitmap = await createImageBitmap(blob);
        const scale = BURST_EDGE / Math.max(bitmap.width, bitmap.height);
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = BURST_EDGE;
        canvas.height = BURST_EDGE;
        const context = canvas.getContext("2d", {willReadFrequently: true});
        if (!context) {
            bitmap.close();
            return null;
        }
        context.fillStyle = "#000";
        context.fillRect(0, 0, BURST_EDGE, BURST_EDGE);
        context.drawImage(bitmap, Math.floor((BURST_EDGE - width) / 2), Math.floor((BURST_EDGE - height) / 2), width, height);
        bitmap.close();
        const data = context.getImageData(0, 0, BURST_EDGE, BURST_EDGE).data;
        const gray = new Uint8Array(BURST_EDGE * BURST_EDGE);
        for (let i = 0; i < gray.length; i++) {
            const offset = i * 4;
            gray[i] = Math.round((0.299 * data[offset]!) + (0.587 * data[offset + 1]!) + (0.114 * data[offset + 2]!));
        }
        return gray;
    } catch {
        return null;
    }
};
