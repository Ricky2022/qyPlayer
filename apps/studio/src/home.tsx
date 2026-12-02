import {createRoot} from "react-dom/client";
import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {SiteChrome} from "./chrome";

const useStyles = createUseStyles({
    hero: {padding: "48px 0 28px"},
    kicker: {
        margin: 0,
        fontFamily: "system-ui, sans-serif",
        fontSize: 13,
        letterSpacing: "0.16em",
        textTransform: "uppercase",
        color: "#8a7b6d",
    },
    title: {margin: "14px 0 0", fontSize: "clamp(40px, 7vw, 68px)", fontWeight: 500, letterSpacing: "0.04em"},
    lead: {maxWidth: 560, margin: "18px 0 0", fontSize: 20, lineHeight: 1.6, color: "#3f372f"},
    actions: {display: "flex", flexWrap: "wrap", gap: 12, marginTop: 32, fontFamily: "system-ui, sans-serif"},
    primary: {
        display: "inline-block",
        padding: "12px 22px",
        background: "#9a3412",
        color: "#fffaf5",
        textDecoration: "none",
        borderRadius: 999,
    },
    secondary: {
        display: "inline-block",
        padding: "12px 22px",
        border: "1px solid #1c1612",
        textDecoration: "none",
        borderRadius: 999,
    },
    steps: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: 18,
        margin: "28px 0 64px",
        padding: 0,
        listStyle: "none",
        fontFamily: "system-ui, sans-serif",
    },
    step: {paddingTop: 16, borderTop: "1px solid #e3d9cc"},
    stepNo: {display: "block", marginBottom: 8, color: "#9a3412", fontSize: 13, letterSpacing: "0.12em"},
    stepTitle: {display: "block", marginBottom: 6, fontSize: 18},
    stepText: {margin: 0, color: "#5e564e", fontSize: 14, lineHeight: 1.6},
});

const STEPS = [
    {no: "01", title: "放入照片", text: "从这台设备选择照片和视频。文件不会上传到服务器。"},
    {no: "02", title: "配上音乐", text: "选一段配乐，按拍摄时间铺开，生成可以观看的影片。"},
    {no: "03", title: "播放或带走", text: "在网页里播放，也可以导出，或装到电脑和手机上打开。"},
] as const;

const Home = function Home(): ReactElement {
    const classes = useStyles();
    return (
        <SiteChrome>
            <section className={classes.hero}>
                <p className={classes.kicker}>Lightwork Studio</p>
                <h1 className={classes.title}>光影工作台</h1>
                <p className={classes.lead}>把一组照片做成一段带音乐的影片。编排和播放都在浏览器里完成。</p>
                <div className={classes.actions}>
                    <a className={classes.primary} href="./create.html">开始制作</a>
                    <a className={classes.secondary} href="./play.html">打开播放</a>
                    <a className={classes.secondary} href="./download.html">下载应用</a>
                </div>
            </section>
            <ol className={classes.steps}>
                {STEPS.map((step) => (
                    <li key={step.no} className={classes.step}>
                        <span className={classes.stepNo}>{step.no}</span>
                        <span className={classes.stepTitle}>{step.title}</span>
                        <p className={classes.stepText}>{step.text}</p>
                    </li>
                ))}
            </ol>
        </SiteChrome>
    );
};

createRoot(document.getElementById("root")!).render(<Home />);
