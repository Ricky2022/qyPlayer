import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {FEEDBACK_URL, ICP_NUMBER, ICP_URL} from "./filing";

const useStyles = createUseStyles({
    bar: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px 18px",
        padding: "12px 0",
        fontSize: 13,
        lineHeight: 1.4,
    },
    paper: {
        color: "#6b6258",
        background: "#f3efe7",
        borderTop: "1px solid #e3d9cc",
    },
    ink: {
        padding: "12px 20px",
        color: "#94a3b8",
        background: "#070b12",
        borderTop: "1px solid rgba(148, 163, 184, 0.25)",
    },
    link: {
        color: "inherit",
        textDecoration: "none",
    },
    split: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px 18px",
        width: "min(920px, calc(100% - 40px))",
        margin: "0 auto",
    },
    meta: {display: "flex", flexWrap: "wrap", gap: "8px 18px"},
});

interface SiteFooterProps {
    tone?: "paper" | "ink";
}

export const SiteFooter = function SiteFooter({tone = "paper"}: SiteFooterProps): ReactElement {
    const classes = useStyles();
    return (
        <footer className={`${classes.bar} ${tone === "ink" ? classes.ink : classes.paper}`}>
            {tone === "ink"
                ? (
                    <>
                        <a className={classes.link} href="./index.html">光影工作台</a>
                        <a className={classes.link} href={FEEDBACK_URL}>反馈</a>
                        <a className={classes.link} href={ICP_URL} target="_blank" rel="noreferrer">{ICP_NUMBER}</a>
                    </>
                )
                : (
                    <div className={classes.split}>
                        <a className={classes.link} href="./index.html">光影工作台</a>
                        <span className={classes.meta}>
                            <a className={classes.link} href={FEEDBACK_URL}>反馈</a>
                            <a className={classes.link} href={ICP_URL} target="_blank" rel="noreferrer">{ICP_NUMBER}</a>
                        </span>
                    </div>
                )}
        </footer>
    );
};
