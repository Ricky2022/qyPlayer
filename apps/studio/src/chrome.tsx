import type {ReactElement, ReactNode} from "react";
import {createUseStyles} from "react-jss";
import {SiteFooter} from "./SiteFooter";

const useStyles = createUseStyles({
    "@global": {
        "html, body, #root": {margin: 0, minHeight: "100%"},
        body: {
            background: "#f3efe7",
            color: "#1c1612",
            fontFamily: "\"Songti SC\", \"STSong\", \"Noto Serif SC\", Palatino, Georgia, serif",
        },
        a: {color: "inherit"},
    },
    page: {minHeight: "100vh", display: "flex", flexDirection: "column"},
    header: {padding: "22px 0"},
    frame: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px 18px",
        width: "min(920px, calc(100% - 40px))",
        margin: "0 auto",
    },
    brand: {fontSize: 18, letterSpacing: "0.08em", textDecoration: "none"},
    nav: {display: "flex", gap: 18, fontFamily: "system-ui, sans-serif", fontSize: 14},
    navLink: {textDecoration: "none"},
    current: {color: "#9a3412", fontWeight: 600},
    main: {flex: 1, width: "min(920px, calc(100% - 40px))", margin: "0 auto"},
});

interface SiteChromeProps {
    children: ReactNode;
}

const isCurrent = function isCurrent(name: string): boolean {
    const path = window.location.pathname;
    if (name === "index.html") {
        return path.endsWith("/") || path.endsWith("/index.html");
    }
    return path.endsWith(`/${name}`);
};

export const SiteChrome = function SiteChrome({children}: SiteChromeProps): ReactElement {
    const classes = useStyles();
    const linkClass = (name: string): string => {
        if (isCurrent(name)) {
            return `${classes.navLink} ${classes.current}`;
        }
        return classes.navLink;
    };
    return (
        <div className={classes.page}>
            <header className={classes.header}>
                <div className={classes.frame}>
                    <a className={classes.brand} href="./index.html">光影工作台</a>
                    <nav className={classes.nav}>
                        <a className={linkClass("create.html")} href="./create.html" aria-current={isCurrent("create.html") ? "page" : undefined}>制作</a>
                        <a className={linkClass("play.html")} href="./play.html" aria-current={isCurrent("play.html") ? "page" : undefined}>播放</a>
                        <a className={linkClass("download.html")} href="./download.html" aria-current={isCurrent("download.html") ? "page" : undefined}>下载</a>
                    </nav>
                </div>
            </header>
            <main className={classes.main}>{children}</main>
            <SiteFooter />
        </div>
    );
};
