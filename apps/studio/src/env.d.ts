/** 构建时由 vite.config.ts 注入，值取自 apps/web/package.json 的 version */
declare const __APP_VERSION__: string;

interface Window {
    __qyMounted?: boolean;
}
