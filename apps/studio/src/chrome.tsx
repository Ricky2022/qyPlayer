import type {ReactElement, ReactNode} from "react";
import {createUseStyles} from "react-jss";
import {FEEDBACK_URL} from "./filing";
import {SiteFooter} from "./SiteFooter";
import {theme} from "./theme";

const useStyles = createUseStyles({
    "@global": {
        "html, body, #root": {margin: 0, minHeight: "100%"},
        html: {background: theme.bg},
        body: {
            background: `linear-gradient(180deg, rgba(255, 253, 248, 0.92), rgba(244, 241, 234, 0.98)), ${theme.bg}`,
            color: theme.ink,
            fontFamily: theme.font,
            fontWeight: 400,
            WebkitFontSmoothing: "antialiased",
        },
        "body::before": {
            content: "\"\"",
            position: "fixed",
            inset: 0,
            backgroundImage: "linear-gradient(rgba(36, 36, 36, 0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(36, 36, 36, 0.035) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
            pointerEvents: "none",
            zIndex: -1,
            opacity: 0.7,
        },
        "button, input": {font: "inherit"},
        a: {color: "inherit"},
    },
    page: {minHeight: "100vh", display: "flex", flexDirection: "column"},
    top: {
        display: "flex",
        justifyContent: "flex-end",
        alignItems: "center",
        gap: 16,
        maxWidth: 1180,
        margin: "0 auto",
        padding: "10px 24px 0",
        "@media (max-width: 640px)": {padding: "8px 14px 0"},
    },
    nav: {display: "flex", gap: 16, fontSize: 13, fontWeight: 700},
    navLink: {color: theme.inkSoft, textDecoration: "none"},
    current: {color: theme.accent},
    feedback: {
        color: theme.inkMuted,
        fontSize: 12,
        textDecoration: "none",
        "&:hover": {color: theme.accent},
    },
    body: {flex: 1},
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

const NAV = [
    {name: "create.html", label: "制作"},
    {name: "play.html", label: "播放"},
    {name: "download.html", label: "下载"},
] as const;

export const SiteChrome = function SiteChrome({children}: SiteChromeProps): ReactElement {
    const classes = useStyles();
    return (
        <div className={classes.page}>
            <div className={classes.top}>
                <nav className={classes.nav} aria-label="页面">
                    {NAV.map((item) => (
                        <a
                            key={item.name}
                            className={isCurrent(item.name) ? `${classes.navLink} ${classes.current}` : classes.navLink}
                            href={`./${item.name}`}
                            aria-current={isCurrent(item.name) ? "page" : undefined}
                        >
                            {item.label}
                        </a>
                    ))}
                </nav>
                <a className={classes.feedback} href={FEEDBACK_URL}>反馈</a>
            </div>
            <div className={classes.body}>{children}</div>
            <SiteFooter />
        </div>
    );
};

const useSteps = createUseStyles({
    nav: {
        position: "sticky",
        top: 0,
        zIndex: 20,
        borderBottom: `1px solid ${theme.line}`,
        background: "rgba(244, 241, 234, 0.88)",
        backdropFilter: "blur(14px)",
    },
    track: {
        maxWidth: 1180,
        margin: "0 auto",
        padding: "12px 24px",
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: 8,
        "@media (max-width: 768px)": {
            display: "flex",
            overflowX: "auto",
            padding: "10px 14px",
        },
    },
    tab: {
        minWidth: 132,
        minHeight: 42,
        border: `1px solid ${theme.line}`,
        borderRadius: theme.radius,
        background: "rgba(255, 253, 248, 0.68)",
        color: theme.inkSoft,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        textDecoration: "none",
        fontSize: 13,
        fontWeight: 700,
        "&:hover": {borderColor: theme.lineStrong, color: theme.ink},
    },
    active: {
        borderColor: theme.accent,
        background: theme.accent,
        color: theme.white,
        "&:hover": {color: theme.white},
    },
    num: {
        width: 22,
        height: 22,
        borderRadius: 999,
        background: "rgba(255, 255, 255, 0.56)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 12,
        color: theme.accent,
    },
});

const STEPS = [
    {name: "create.html", n: "1", label: "在线制作"},
    {name: "play.html", n: "2", label: "在线播放"},
    {name: "download.html", n: "3", label: "下载应用"},
] as const;

export const SiteSteps = function SiteSteps(): ReactElement {
    const classes = useSteps();
    return (
        <nav className={classes.nav} aria-label="去向">
            <div className={classes.track}>
                {STEPS.map((step) => (
                    <a
                        key={step.name}
                        className={isCurrent(step.name) ? `${classes.tab} ${classes.active}` : classes.tab}
                        href={`./${step.name}`}
                        aria-current={isCurrent(step.name) ? "page" : undefined}
                    >
                        <span className={classes.num}>{step.n}</span>
                        <span>{step.label}</span>
                    </a>
                ))}
            </div>
        </nav>
    );
};
