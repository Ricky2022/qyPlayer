import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {FEEDBACK_URL, ICP_NUMBER, ICP_URL} from "./filing";
import {theme} from "./theme";

const useStyles = createUseStyles({
    paper: {
        marginTop: 40,
        padding: "20px 24px 28px",
        borderTop: `1px solid ${theme.line}`,
        textAlign: "center",
    },
    paperLink: {
        fontSize: 12,
        color: theme.inkMuted,
        textDecoration: "none",
        letterSpacing: "0.02em",
        "&:hover": {color: theme.accent},
    },
    ink: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px 18px",
        padding: "12px 20px",
        fontSize: 13,
        lineHeight: 1.4,
        color: "#94a3b8",
        background: "#070b12",
        borderTop: "1px solid rgba(148, 163, 184, 0.25)",
    },
    inkLink: {color: "inherit", textDecoration: "none"},
});

interface SiteFooterProps {
    tone?: "paper" | "ink";
}

export const SiteFooter = function SiteFooter({tone = "paper"}: SiteFooterProps): ReactElement {
    const classes = useStyles();
    if (tone === "ink") {
        return (
            <footer className={classes.ink}>
                <a className={classes.inkLink} href="./index.html">光影工作台</a>
                <a className={classes.inkLink} href={FEEDBACK_URL}>反馈</a>
                <a className={classes.inkLink} href={ICP_URL} target="_blank" rel="noreferrer">{ICP_NUMBER}</a>
            </footer>
        );
    }
    return (
        <footer className={classes.paper}>
            <a className={classes.paperLink} href={ICP_URL} target="_blank" rel="noreferrer">{ICP_NUMBER}</a>
        </footer>
    );
};
