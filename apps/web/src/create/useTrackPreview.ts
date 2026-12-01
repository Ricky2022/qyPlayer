import {useCallback, useEffect, useRef, useState} from "react";
import type {BuiltinTrack} from "./builtinMusicInfo";

/** 起点试听大约播这么久后自动停（秒） */
const START_PREVIEW_SECONDS = 5;

export interface TrackPreview {
    /** 正在试听的曲目编号；起点试听用固定 id "music-start" */
    playing: string | null;
    /** 没在试听这首就开始（同时停掉别的），正在试听就停止 */
    toggle: (track: BuiltinTrack) => void;
    /** 从指定秒数试听任意 URL（配乐起点试听） */
    toggleFrom: (url: string, startSeconds: number) => void;
    stop: () => void;
}

const START_PREVIEW_ID = "music-start";

/** 内置曲目与配乐起点的试听：同一时间只播一首；播完、出错、离开设置面板时自动停止 */
export const useTrackPreview = function useTrackPreview(): TrackPreview {
    const [playing, setPlaying] = useState<string | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const stop = useCallback((): void => {
        if (timerRef.current !== null) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        audioRef.current?.pause();
        audioRef.current = null;
        setPlaying(null);
    }, []);

    useEffect(() => stop, [stop]);

    const play = useCallback(
        (id: string, url: string, startSeconds: number, autoStopAfter: number | null): void => {
            const wasPlaying = audioRef.current !== null && playing === id;
            stop();
            if (wasPlaying) {
                return;
            }
            const audio = new Audio(url);
            const finish = (): void => {
                if (audioRef.current !== audio) {
                    return;
                }
                stop();
            };
            audio.addEventListener("ended", finish);
            audio.addEventListener("error", finish);
            const begin = (): void => {
                try {
                    audio.currentTime = Math.max(0, startSeconds);
                } catch {
                // 部分设备在未就绪时设 currentTime 会抛错，等 loadedmetadata 再设
                }
                void audio.play().catch(finish);
            };
            if (startSeconds > 0) {
                audio.addEventListener("loadedmetadata", begin, {once: true});
                audio.load();
            } else {
                begin();
            }
            audioRef.current = audio;
            setPlaying(id);
            if (autoStopAfter !== null) {
                timerRef.current = setTimeout(finish, autoStopAfter * 1000);
            }
        },
        [playing, stop],
    );

    const toggle = useCallback(
        (track: BuiltinTrack): void => {
            play(track.id, new URL(track.path, document.baseURI).href, 0, null);
        },
        [play],
    );

    const toggleFrom = useCallback(
        (url: string, startSeconds: number): void => {
            play(START_PREVIEW_ID, url, startSeconds, START_PREVIEW_SECONDS);
        },
        [play],
    );

    return {playing, toggle, toggleFrom, stop};
};

export const MUSIC_START_PREVIEW_ID = START_PREVIEW_ID;
