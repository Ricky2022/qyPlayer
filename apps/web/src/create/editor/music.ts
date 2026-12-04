import type {MusicEntry} from "../buildPackage";
import {loadBuiltinMusic} from "../builtinMusic";
import {findBuiltinTrack} from "../builtinMusicInfo";
import {musicPlaylistOf, type EditorDoc, type MusicChoice, type MusicTrackRef} from "./state";

const builtinCache = new Map<string, Promise<MusicEntry>>();

/** 把一首配乐引用换成可以放进包的音频文件；内置曲目下载一次后缓存，失败不缓存 */
export const resolveMusicTrack = async function resolveMusicTrack(track: MusicTrackRef): Promise<MusicEntry | undefined> {
    switch (track.kind) {
        case "custom":
            return track.entry;
        case "builtin": {
            const info = findBuiltinTrack(track.trackId);
            if (!info) {
                return undefined;
            }
            let loading = builtinCache.get(track.trackId);
            if (!loading) {
                loading = loadBuiltinMusic(info);
                builtinCache.set(track.trackId, loading);
                loading.catch(() => builtinCache.delete(track.trackId));
            }
            return loading;
        }
    }
};

/** 把配乐选择换成可以放进包的音频文件；内置曲目下载一次后缓存，失败不缓存 */
export const resolveMusic = async function resolveMusic(choice: MusicChoice): Promise<MusicEntry | undefined> {
    if (choice.kind === "none") {
        return undefined;
    }
    return resolveMusicTrack(choice);
};

export interface ResolvedMusicTrack {
    entry: MusicEntry;
    start: number;
}

/** 解析整份歌单；任一首失败则整单失败（返回已解析的前缀不算成功） */
export const resolveMusicPlaylist = async function resolveMusicPlaylist(
    doc: Pick<EditorDoc, "music" | "musicStart" | "extraMusic">,
): Promise<ResolvedMusicTrack[] | undefined> {
    const playlist = musicPlaylistOf(doc);
    if (playlist.length === 0) {
        return undefined;
    }
    const resolved: ResolvedMusicTrack[] = [];
    for (const item of playlist) {
        const entry = await resolveMusicTrack(item.track);
        if (!entry) {
            return undefined;
        }
        resolved.push({entry, start: item.start});
    }
    return resolved;
};

/** 保存和导出前要不要提示用户确认音乐的使用权（5.6）：只要歌单里有导入的音频就需要 */
export const needsMusicRightsConfirm = (choice: MusicChoice): boolean => choice.kind === "custom";

export const playlistNeedsMusicRightsConfirm = function playlistNeedsMusicRightsConfirm(
    doc: Pick<EditorDoc, "music" | "extraMusic">,
): boolean {
    if (doc.music.kind === "custom") {
        return true;
    }
    return doc.extraMusic.some((item) => item.track.kind === "custom");
};
