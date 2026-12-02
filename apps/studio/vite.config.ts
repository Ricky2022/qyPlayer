import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import react from "@vitejs/plugin-react";
import {defineConfig} from "vite";

const root = import.meta.dirname;
const webPackage = resolve(root, "../web/package.json");
const {version} = JSON.parse(readFileSync(webPackage, "utf8")) as {version: string};

export default defineConfig({
    define: {__APP_VERSION__: JSON.stringify(version)},
    base: "./",
    plugins: [react()],
    server: {fs: {allow: [resolve(root, "../..")]}},
    build: {
        outDir: "dist",
        target: ["chrome80", "edge80", "firefox78", "safari14"],
        rollupOptions: {
            input: {
                main: resolve(root, "index.html"),
                download: resolve(root, "download.html"),
                play: resolve(root, "play.html"),
                create: resolve(root, "create.html"),
            },
        },
    },
});
