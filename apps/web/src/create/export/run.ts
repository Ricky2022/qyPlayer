// 导出 MP4 的编码主循环（docs/dev-0.3.0.md 10.3、10.4、10.6；P1-4 边写盘）。
// 视频逐帧用 stateAt + renderFrame 画到画布再编码；音频分段混音后编码。两路同时进行，互相等对方跟上。
import {stateAt, type Manifest} from "@qyplayer/core";
import {renderFrame} from "@qyplayer/renderer";
import {AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, type Target} from "mediabunny";
import {patchAvcLevel, patchMoovBytes} from "../transcode/avcLevel";
import {abortError} from "../transcode/run";
import {createAudioMixer} from "./audio";
import type {ExportDestination} from "./destination";
import {createFrameProvider} from "./frames";
import {
    EXPORT_AUDIO_BITRATE,
    EXPORT_FPS,
    EXPORT_KEY_FRAME_INTERVAL,
    EXPORT_VIDEO_CODEC,
    exportSize,
    exportVideoBitrate,
    frameCount,
    remainingSeconds,
    type ExportResolution,
} from "./spec";

export interface ExportProgress {
    /** 0 到 1，已渲染帧数占总帧数的比例 */
    fraction: number;
    /** 预计剩余秒数；刚开始、推算不可靠时没有 */
    remainingSeconds?: number;
}

export interface ExportRequest {
    manifest: Manifest;
    readBlob: (path: string) => Promise<Blob>;
    signal: AbortSignal;
    onProgress?: (progress: ExportProgress) => void;
    /** 缺省 1080p */
    resolution?: ExportResolution;
    /** 缺省内存 BufferTarget；边写盘时传入 openExportDestination 的结果 */
    destination?: ExportDestination;
}

/** 进度回调的最短间隔（毫秒），避免每一帧都刷新界面 */
const PROGRESS_INTERVAL_MS = 250;

/**
 * 把影片导出成 MP4。
 * - 内存目标：返回 Blob（调用方再 saveBlob）。
 * - 边写盘目标：写完后返回 null（文件已在用户选的路径）。
 * 取消（signal 中止）时抛出 AbortError，并调用 destination.abort，不留下半截正式文件。
 */
export const exportMp4 = async function exportMp4(request: ExportRequest): Promise<Blob | null> {
    const {manifest, readBlob, signal, onProgress} = request;
    const resolution = request.resolution ?? "1080p";
    const destination = request.destination ?? {
        kind: "memory" as const,
        streamTarget: null,
        // eslint-disable-next-line @typescript-eslint/require-await
        finalize: async () => undefined,
        // eslint-disable-next-line @typescript-eslint/require-await
        abort: async () => undefined,
    };
    if (signal.aborted) {
        throw abortError();
    }
    const bitrate = exportVideoBitrate(resolution);
    const {width, height} = exportSize(manifest.canvas.aspectRatio, resolution);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("export: canvas is not available");
    }

    const streaming = destination.kind === "stream" && destination.streamTarget !== null;
    const bufferTarget = streaming ? null : new BufferTarget();
    const target: Target = streaming ? destination.streamTarget! : bufferTarget!;
    const output = new Output({
        format: new Mp4OutputFormat({
            // 边写盘不能把整部影片缓存在内存里；moov 写在末尾，并用 onMoov 就地改级别
            fastStart: streaming ? false : "in-memory",
            ...streaming && {
                onMoov: (data: Uint8Array) => {
                    patchMoovBytes(data, {fps: EXPORT_FPS, bitrate});
                },
            },
        }),
        target,
    });
    const videoSource = new CanvasSource(canvas, {
        codec: "avc",
        bitrate,
        keyFrameInterval: EXPORT_KEY_FRAME_INTERVAL,
        fullCodecString: EXPORT_VIDEO_CODEC,
    });
    const audioSource = new AudioBufferSource({codec: "aac", bitrate: EXPORT_AUDIO_BITRATE});
    output.addVideoTrack(videoSource, {frameRate: EXPORT_FPS});
    output.addAudioTrack(audioSource);

    const frames = createFrameProvider(manifest, readBlob);
    const mixer = createAudioMixer(manifest, readBlob);
    // 任一路出错或外部取消，另一路也要尽快停下
    const stop = new AbortController();
    const onAbort = (): void => stop.abort();
    signal.addEventListener("abort", onAbort);

    const total = frameCount(manifest.duration);
    const started = performance.now();
    let reportedAt = 0;

    const videoLoop = async (): Promise<void> => {
        for (let i = 0; i < total; i++) {
            if (stop.signal.aborted) {
                throw abortError();
            }
            const state = stateAt(manifest, i / EXPORT_FPS);
            await frames.prepare(state);
            renderFrame(ctx, manifest, state, frames.resolve);
            await videoSource.add(i / EXPORT_FPS, 1 / EXPORT_FPS);
            const now = performance.now();
            const fraction = (i + 1) / total;
            if (onProgress && (now - reportedAt >= PROGRESS_INTERVAL_MS || i + 1 === total)) {
                reportedAt = now;
                const remaining = remainingSeconds(now - started, fraction);
                onProgress({fraction, ...remaining !== undefined && {remainingSeconds: remaining}});
            }
        }
    };

    const audioLoop = async (): Promise<void> => {
        for (let k = 0; k < mixer.windowCount; k++) {
            if (stop.signal.aborted) {
                throw abortError();
            }
            await audioSource.add(await mixer.render(k));
        }
    };

    const guarded = async (loop: () => Promise<void>): Promise<void> => {
        try {
            await loop();
        } catch (error) {
            stop.abort();
            throw error;
        }
    };

    try {
        await output.start();
        await Promise.all([guarded(videoLoop), guarded(audioLoop)]);
        if (signal.aborted) {
            throw abortError();
        }
        await output.finalize();
        await destination.finalize();
        if (streaming) {
            return null;
        }
        if (!bufferTarget?.buffer) {
            throw new Error("export: no output");
        }
        const raw = new Blob([bufferTarget.buffer], {type: "video/mp4"});
        const patched = await patchAvcLevel(raw, {fps: EXPORT_FPS, bitrate});
        return patched.blob;
    } catch (error) {
        await output.cancel().catch(() => undefined);
        await destination.abort().catch(() => undefined);
        throw signal.aborted ? abortError() : error;
    } finally {
        signal.removeEventListener("abort", onAbort);
        frames.dispose();
        mixer.dispose();
    }
};
