// 发版一致性检查：版本号、下载文件名、协议文本。改了其中一处忘了改另一处时，这里会失败。
import {existsSync, readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {describe, expect, it} from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const read = (path: string): string => readFileSync(resolve(ROOT, path), "utf8").replace(/\r\n/g, "\n");
const version = (path: string): string => (JSON.parse(read(path)) as {version: string}).version;

const TAURI_CONFS = ["apps/desktop-player/src-tauri/tauri.conf.json", "apps/desktop-maker/src-tauri/tauri.conf.json"];
const VERSIONED_FILES = [...TAURI_CONFS, "apps/web/package.json", "apps/desktop-player/package.json", "apps/desktop-maker/package.json"];
const HOOKS = ["apps/desktop-player/src-tauri/nsis/installer-hooks.nsh", "apps/desktop-maker/src-tauri/nsis/installer-hooks.nsh"];

const VERSION = version("apps/web/package.json");
const ASSET_PATTERN = /\bqy(?:Player|Maker)-(\d+\.\d+\.\d+)-/g;

const assetNames = function assetNames(version: string): string[] {
    return [
        `qyPlayer-${version}-Setup-x64.exe`,
        `qyPlayer-${version}-x64-portable.zip`,
        `qyMaker-${version}-Setup-x64.exe`,
        `qyMaker-${version}-x64-portable.zip`,
        `qyPlayer-${version}-x86_64.AppImage`,
        `qyPlayer-${version}-amd64.deb`,
        `qyMaker-${version}-x86_64.AppImage`,
        `qyMaker-${version}-amd64.deb`,
        `qyPlayer-${version}-android-arm64.apk`,
    ];
};

const versionsIn = function versionsIn(text: string): string[] {
    return [...text.matchAll(ASSET_PATTERN)].map((m) => m[1] as string);
};

/** README「当前版本」链接上的版本 */
const publishedDownloadVersion = function publishedDownloadVersion(): string {
    const match = /releases\/tag\/v(\d+\.\d+\.\d+)/.exec(read("README.md"));
    return match?.[1] ?? VERSION;
};

describe("版本号", () => {
    it("网页、两个桌面程序、两个 Tauri 配置的版本号一致", () => {
        for (const file of VERSIONED_FILES) {
            expect(version(file), file).toBe(VERSION);
        }
    });

    it("三个 Rust crate 的版本号与应用一致", () => {
        for (const file of ["apps/desktop-common/Cargo.toml", "apps/desktop-player/src-tauri/Cargo.toml", "apps/desktop-maker/src-tauri/Cargo.toml"]) {
            expect(/^version = "([^"]+)"/m.exec(read(file))?.[1], file).toBe(VERSION);
        }
    });
});

describe("README 的下载表格", () => {
    for (const file of ["README.md", "README.en.md"]) {
        it(`${file}：下载链接带已发布版本，且没有“最新版”链接`, () => {
            const published = publishedDownloadVersion();
            const text = read(file);
            for (const name of assetNames(published)) {
                expect(text, name).toContain(`https://github.com/Ricky2022/qyPlayer/releases/download/v${published}/${name}`);
            }
            expect(text).toContain(`https://github.com/Ricky2022/qyPlayer/releases/tag/v${published}`);
            expect(text).not.toContain("releases/latest/download/");
        });

        it(`${file}：出现的文件名版本都是已发布版本`, () => {
            expect(new Set(versionsIn(read(file)))).toEqual(new Set([publishedDownloadVersion()]));
        });
    }
});

describe("发布说明", () => {
    const notes = read(".github/release-notes.md");
    const published = publishedDownloadVersion();

    it("文件表格含带已发布版本的文件名", () => {
        for (const name of assetNames(published)) {
            expect(notes, name).toContain(`\`${name}\``);
        }
    });

    it("下载文件名版本与 README 已发布版本一致", () => {
        expect(new Set(versionsIn(notes))).toEqual(new Set([published]));
    });
});

describe("iOS 播放器工程（0.6.2）", () => {
    it("tauri.conf 声明 iOS 最低版本与 .qyp exportedType", () => {
        const conf = JSON.parse(read("apps/desktop-player/src-tauri/tauri.conf.json")) as {
            bundle: {
                iOS?: {minimumSystemVersion?: string};
                fileAssociations: {
                    ext: string[];
                    exportedType?: {identifier: string};
                }[];
            };
        };
        expect(conf.bundle.iOS?.minimumSystemVersion).toBe("15.0");
        const qyp = conf.bundle.fileAssociations.find((a) => a.ext.includes("qyp"));
        expect(qyp?.exportedType?.identifier).toBe("io.github.ricky2022.qyplayer.qyp");
    });

    it("package.json 有 ios:init / ios:dev / ios:build，且 gen/apple 基线存在", () => {
        const pkg = JSON.parse(read("apps/desktop-player/package.json")) as {scripts: Record<string, string>};
        expect(pkg.scripts["ios:init"]).toContain("tauri ios init");
        expect(pkg.scripts["ios:dev"]).toContain("tauri ios dev");
        expect(pkg.scripts["ios:build"]).toContain("tauri ios build");
        expect(existsSync(resolve(ROOT, "apps/desktop-player/src-tauri/gen/apple/project.yml"))).toBe(true);
        expect(existsSync(resolve(ROOT, "apps/desktop-player/src-tauri/Info.ios.plist"))).toBe(true);
        expect(existsSync(resolve(ROOT, "scripts/init-ios-player.sh"))).toBe(true);
    });
});

describe("Linux 打包（0.6.2）", () => {
    for (const [label, confPath, pkgPath] of [
        ["播放器", "apps/desktop-player/src-tauri/tauri.conf.json", "apps/desktop-player/package.json"],
        ["制作器", "apps/desktop-maker/src-tauri/tauri.conf.json", "apps/desktop-maker/package.json"],
    ] as const) {
        it(`${label}：tauri.conf 含 appimage/deb 与 linux.deb.depends`, () => {
            const conf = JSON.parse(read(confPath)) as {
                version: string;
                productName: string;
                bundle: {
                    targets: string[];
                    linux?: {deb?: {depends?: string[]}};
                };
            };
            expect(conf.version).toBe(VERSION);
            expect(conf.bundle.targets).toEqual(expect.arrayContaining(["appimage", "deb"]));
            expect(conf.bundle.linux?.deb?.depends).toEqual(
                expect.arrayContaining(["libwebkit2gtk-4.1-0", "libgtk-3-0"]),
            );
            expect(conf.productName).toMatch(/^qy(Player|Maker)$/);
        });

        it(`${label}：package.json 有 bundle:linux`, () => {
            const pkg = JSON.parse(read(pkgPath)) as {scripts: Record<string, string>};
            expect(pkg.scripts["bundle:linux"]).toContain("--bundles appimage,deb");
        });
    }

    it("release.yml 有 linux job、linux-apps 附件，且 publish 仍依赖 windows/android", () => {
        const yml = read(".github/workflows/release.yml");
        expect(yml).toContain("workflow_dispatch");
        expect(yml).toMatch(/\n {2}linux:\n/);
        expect(yml).toContain("name: linux-apps");
        expect(yml).toContain("bundle:linux");
        const ver = "${" + "APP_VERSION}";
        expect(yml).toContain(`qyPlayer-${ver}-x86_64.AppImage`);
        expect(yml).toContain(`qyMaker-${ver}-amd64.deb`);
        expect(yml).toContain("needs: [windows, linux, android]");
        expect(yml).toContain("name: windows-apps");
        expect(yml).toContain("uses: ./.github/workflows/android.yml");
        expect(yml).not.toContain("macos-latest");
    });
});

describe("安装包协议页", () => {
    const licensePath = "apps/desktop-common/nsis/license.zh-CN.txt";
    const SEPARATOR = "──────── 以下为许可证英文原文 ────────\n\n";

    it("中文协议文件以 BOM 开头（NSIS 才不会把中文当乱码）", () => {
        const bytes = readFileSync(resolve(ROOT, licensePath));
        expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    });

    it("中文说明声明以英文原文为准，并以仓库 LICENSE 全文结尾", () => {
        const text = read(licensePath).replace(/^\uFEFF/, "");
        const index = text.indexOf(SEPARATOR);
        expect(index).toBeGreaterThan(0);
        expect(text.slice(0, index)).toContain("以英文原文为准");
        expect(text.slice(index + SEPARATOR.length)).toBe(read("LICENSE"));
    });

    for (const hooks of HOOKS) {
        it(`${hooks} 指向存在的中文协议文件`, () => {
            const match = /!define QY_LICENSE_ZH "\$\{__FILEDIR__\}\\(.+)"/.exec(read(hooks));
            expect(match, "缺少 QY_LICENSE_ZH").not.toBeNull();
            const target = resolve(dirname(resolve(ROOT, hooks)), (match?.[1] ?? "").replaceAll("\\", "/"));
            expect(existsSync(target), target).toBe(true);
            expect(target).toBe(resolve(ROOT, licensePath));
        });
    }
});
