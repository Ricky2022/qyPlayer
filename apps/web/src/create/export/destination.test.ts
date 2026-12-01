import {afterEach, describe, expect, it, vi} from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({invoke}));

const {openExportDestination} = await import("./destination");

afterEach(() => {
    invoke.mockReset();
    vi.unstubAllGlobals();
});

describe("openExportDestination", () => {
    it("网页没有 showSaveFilePicker 时退回内存导出", async () => {
        vi.stubGlobal("window", {});
        const destination = await openExportDestination("a.mp4");
        expect(destination?.kind).toBe("memory");
        expect(destination?.streamTarget).toBeNull();
    });

    it("用户取消另存为时返回 null", async () => {
        vi.stubGlobal("window", {
            // eslint-disable-next-line @typescript-eslint/require-await
            showSaveFilePicker: vi.fn(async () => {
                throw new DOMException("cancelled", "AbortError");
            }),
        });
        await expect(openExportDestination("a.mp4")).resolves.toBeNull();
    });

    it("桌面用户取消另存为时返回 null", async () => {
        vi.stubGlobal("window", {__TAURI_INTERNALS__: {}});
        invoke.mockResolvedValueOnce(false);
        await expect(openExportDestination("a.mp4")).resolves.toBeNull();
        expect(invoke).toHaveBeenCalledWith("begin_export_mp4", {fileName: "a.mp4"});
    });

    it("桌面壳不支持流式命令时退回内存", async () => {
        vi.stubGlobal("window", {__TAURI_INTERNALS__: {}});
        invoke.mockRejectedValueOnce(new Error("unknown command"));
        const destination = await openExportDestination("a.mp4");
        expect(destination?.kind).toBe("memory");
    });
});
