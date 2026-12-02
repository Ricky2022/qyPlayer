import {createRoot} from "react-dom/client";
import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {SiteChrome, SiteSteps} from "./chrome";
import {DOWNLOADS, RELEASE_PAGE, RELEASE_TAG} from "./releases";
import {theme} from "./theme";

const useStyles = createUseStyles({
    main: {
        maxWidth: 1180,
        margin: "0 auto",
        padding: "28px 24px 8px",
        "@media (max-width: 768px)": {padding: "20px 14px 8px"},
    },
    head: {marginBottom: 22},
    kicker: {
        width: "fit-content",
        border: `1px solid ${theme.line}`,
        borderRadius: 999,
        padding: "6px 10px",
        background: theme.panel,
        color: theme.accent,
        fontSize: 12,
        fontWeight: 800,
    },
    title: {marginTop: 12, color: theme.ink, fontSize: "clamp(28px, 4vw, 40px)", fontWeight: 800, lineHeight: 1.15},
    lead: {maxWidth: 640, marginTop: 8, fontSize: 15, color: theme.inkSoft, lineHeight: 1.75},
    group: {
        marginTop: 22,
        padding: "18px 18px 6px",
        border: `1px solid ${theme.line}`,
        borderRadius: theme.radius,
        background: theme.panel,
    },
    heading: {margin: 0, fontSize: 18, fontWeight: 800},
    detail: {margin: "6px 0 0", color: theme.inkSoft, fontSize: 13},
    list: {margin: "12px 0 0", padding: 0, listStyle: "none"},
    item: {
        display: "grid",
        gridTemplateColumns: "minmax(140px, 200px) 1fr",
        gap: 12,
        padding: "12px 0",
        borderTop: `1px solid ${theme.line}`,
        "@media (max-width: 560px)": {gridTemplateColumns: "1fr"},
    },
    label: {color: theme.accent, fontWeight: 700, textDecoration: "none", "&:hover": {color: theme.ink}},
    note: {margin: 0, color: theme.inkSoft, fontSize: 14},
    more: {margin: "18px 0 8px", fontSize: 14, fontWeight: 700},
    moreLink: {color: theme.accent, textDecoration: "none", "&:hover": {color: theme.ink}},
});

const DownloadPage = function DownloadPage(): ReactElement {
    const classes = useStyles();
    return (
        <SiteChrome>
            <SiteSteps />
            <main className={classes.main}>
                <header className={classes.head}>
                    <div className={classes.kicker}>{RELEASE_TAG}</div>
                    <h1 className={classes.title}>下载</h1>
                    <p className={classes.lead}>
                        电脑和手机上的程序与网页使用同一套影片格式。不安装也可以
                        {" "}
                        <a href="./create.html">在线制作</a>
                        {" 或 "}
                        <a href="./play.html">在线播放</a>
                        。
                    </p>
                </header>
                {DOWNLOADS.map((group) => (
                    <section key={group.title} className={classes.group}>
                        <h2 className={classes.heading}>{group.title}</h2>
                        <p className={classes.detail}>{group.detail}</p>
                        <ul className={classes.list}>
                            {group.files.map((item) => (
                                <li key={item.href} className={classes.item}>
                                    <a className={classes.label} href={item.href}>{item.label}</a>
                                    <p className={classes.note}>{item.note}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
                <p className={classes.more}>
                    <a className={classes.moreLink} href={RELEASE_PAGE}>全部版本</a>
                </p>
            </main>
        </SiteChrome>
    );
};

createRoot(document.getElementById("root")!).render(<DownloadPage />);
