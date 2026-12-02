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
    header: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "22px 28px",
    },
    brand: {fontSize: 18, letterSpacing: "0.08em", textDecoration: "none"},
    nav: {display: "flex", gap: 18, fontFamily: "system-ui, sans-serif", fontSize: 14},
    navLink: {textDecoration: "none"},
    main: {flex: 1, width: "min(920px, calc(100% - 48px))", margin: "0 auto"},
});

interface SiteChromeProps {
    children: ReactNode;
}

export const SiteChrome = function SiteChrome({children}: SiteChromeProps): ReactElement {
    const classes = useStyles();
    return (
        <div className={classes.page}>
            <header className={classes.header}>
                <a className={classes.brand} href="./index.html">光影工作台</a>
                <nav className={classes.nav}>
                    <a className={classes.navLink} href="./create.html">制作</a>
                    <a className={classes.navLink} href="./play.html">播放</a>
                    <a className={classes.navLink} href="./download.html">下载</a>
                </nav>
            </header>
            <main className={classes.main}>{children}</main>
            <SiteFooter />
        </div>
    );
};
