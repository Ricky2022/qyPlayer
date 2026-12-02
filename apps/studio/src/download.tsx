import {createRoot} from "react-dom/client";
import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {SiteChrome} from "./chrome";
import {DOWNLOADS, RELEASE_PAGE, RELEASE_TAG} from "./releases";

const useStyles = createUseStyles({
    title: {margin: "36px 0 8px", fontSize: 40, fontWeight: 500},
    lead: {margin: 0, maxWidth: 560, color: "#3f372f", fontSize: 18, lineHeight: 1.6},
    web: {margin: "18px 0 0", fontFamily: "system-ui, sans-serif", fontSize: 14},
    group: {margin: "36px 0"},
    heading: {margin: "0 0 6px", fontSize: 24, fontWeight: 500},
    detail: {margin: "0 0 14px", color: "#5e564e", fontFamily: "system-ui, sans-serif", fontSize: 14},
    list: {margin: 0, padding: 0, listStyle: "none", fontFamily: "system-ui, sans-serif"},
    item: {
        display: "grid",
        gridTemplateColumns: "minmax(140px, 180px) 1fr",
        gap: 12,
        padding: "12px 0",
        borderTop: "1px solid #e3d9cc",
        "@media (max-width: 560px)": {gridTemplateColumns: "1fr"},
    },
    label: {color: "#9a3412", textDecoration: "none"},
    note: {margin: 0, color: "#5e564e", fontSize: 14},
    more: {margin: "8px 0 48px", fontFamily: "system-ui, sans-serif", fontSize: 14},
});

const DownloadPage = function DownloadPage(): ReactElement {
    const classes = useStyles();
    return (
        <SiteChrome>
            <h1 className={classes.title}>下载</h1>
            <p className={classes.lead}>
                当前版本
                {" "}
                {RELEASE_TAG}
                。电脑和手机上的程序与网页使用同一套影片格式。
            </p>
            <p className={classes.web}>
                不安装也可以
                {" "}
                <a href="./create.html">在线制作</a>
                {" 或 "}
                <a href="./play.html">在线播放</a>
                。
            </p>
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
                <a href={RELEASE_PAGE}>全部版本</a>
            </p>
        </SiteChrome>
    );
};

createRoot(document.getElementById("root")!).render(<DownloadPage />);
