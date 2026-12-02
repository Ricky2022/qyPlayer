import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import type {ReactElement} from "react";
import {createUseStyles} from "react-jss";
import {SiteChrome, SiteSteps} from "./chrome";
import {theme} from "./theme";

const useStyles = createUseStyles({
    hero: {
        borderBottom: `1px solid ${theme.line}`,
        background: "rgba(255, 253, 248, 0.82)",
    },
    inner: {
        maxWidth: 1180,
        margin: "0 auto",
        padding: "22px 24px 28px",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) 430px",
        gap: 48,
        alignItems: "center",
        "@media (max-width: 920px)": {gridTemplateColumns: "1fr"},
        "@media (max-width: 640px)": {padding: "18px 14px 20px", gap: 20},
    },
    kicker: {
        width: "fit-content",
        padding: "5px 10px",
        border: `1px solid ${theme.line}`,
        borderRadius: 999,
        color: theme.accent,
        background: theme.accentSoft,
        fontSize: 12,
        fontWeight: 700,
    },
    title: {
        marginTop: 16,
        color: theme.ink,
        fontSize: "clamp(36px, 7vw, 72px)",
        fontWeight: 800,
        lineHeight: 0.98,
    },
    subtitle: {
        maxWidth: 560,
        marginTop: 16,
        color: theme.inkSoft,
        fontSize: 17,
        lineHeight: 1.7,
    },
    actions: {display: "flex", alignItems: "center", gap: 14, marginTop: 24, flexWrap: "wrap"},
    primary: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 44,
        padding: "0 20px",
        borderRadius: theme.radius,
        background: theme.ink,
        color: theme.white,
        fontSize: 14,
        fontWeight: 700,
        textDecoration: "none",
        "&:hover": {background: theme.accent},
    },
    ghost: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 44,
        padding: "0 18px",
        borderRadius: theme.radius,
        border: `1px solid ${theme.lineStrong}`,
        background: "transparent",
        color: theme.inkSoft,
        fontSize: 14,
        fontWeight: 700,
        textDecoration: "none",
        "&:hover": {color: theme.ink, background: theme.panel},
    },
    note: {marginTop: 14, color: theme.inkMuted, fontSize: 13},
    preview: {
        width: "100%",
        border: `1px solid ${theme.lineStrong}`,
        borderRadius: theme.radius,
        background: theme.panel,
        boxShadow: theme.shadow,
        overflow: "hidden",
        "@media (max-width: 920px)": {maxWidth: 540},
    },
    previewTop: {
        height: 36,
        padding: "0 13px",
        borderBottom: `1px solid ${theme.line}`,
        display: "flex",
        alignItems: "center",
        gap: 7,
    },
    dotWin: {width: 8, height: 8, borderRadius: 999, background: theme.lineStrong},
    stage: {position: "relative", minHeight: 272, background: "#0c0a08", overflow: "hidden", "@media (max-width: 640px)": {minHeight: 200}},
    slide: {
        position: "absolute",
        inset: 0,
        opacity: 0,
        transition: "opacity 0.65s",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
    },
    on: {opacity: 1},
    titleSlide: {
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: "32px 28px",
        background: "radial-gradient(#2a2018, #0e0a06)",
    },
    ornament: {
        width: "55%",
        height: 1,
        background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)`,
        opacity: 0.65,
    },
    titleMain: {
        fontFamily: theme.display,
        fontSize: 30,
        fontWeight: 500,
        letterSpacing: "0.1em",
        color: theme.accent,
        lineHeight: 1,
        "@media (max-width: 640px)": {fontSize: 22},
    },
    titleRule: {width: 30, height: 1, background: theme.accent, opacity: 0.65},
    titleSub: {
        fontFamily: theme.caption,
        fontSize: 11,
        letterSpacing: "0.18em",
        color: "rgba(245, 237, 224, 0.45)",
    },
    vignette: {
        position: "absolute",
        inset: 0,
        background: "radial-gradient(transparent 30%, rgba(0, 0, 0, 0.55) 100%)",
        zIndex: 5,
    },
    card: {
        position: "absolute",
        border: "3px solid rgba(245, 237, 224, 0.9)",
        borderRadius: 2,
        boxShadow: "0 6px 22px rgba(0, 0, 0, 0.72)",
        zIndex: 10,
    },
    dots: {
        position: "absolute",
        bottom: 9,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        gap: 5,
        zIndex: 20,
    },
    pip: {width: 5, height: 5, borderRadius: 999, background: "rgba(245, 237, 224, 0.35)"},
    pipOn: {width: 14, background: "rgba(245, 237, 224, 0.85)"},
    metrics: {
        maxWidth: 1180,
        margin: "0 auto",
        padding: "0 24px 28px",
        display: "flex",
        gap: 12,
        "@media (max-width: 640px)": {
            padding: "0 14px 20px",
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 8,
        },
    },
    metric: {
        flex: "0 1 126px",
        border: `1px solid ${theme.line}`,
        borderRadius: theme.radius,
        background: "rgba(255, 253, 248, 0.72)",
        padding: "12px 14px",
    },
    metricStrong: {display: "block", color: theme.ink, fontSize: 20, lineHeight: 1},
    metricSpan: {display: "block", marginTop: 6, color: theme.inkMuted, fontSize: 12},
    main: {
        maxWidth: 1180,
        margin: "0 auto",
        padding: "28px 24px 8px",
        "@media (max-width: 768px)": {padding: "20px 14px 8px"},
    },
    section: {marginBottom: 28},
    sectionHead: {
        marginBottom: 14,
        display: "grid",
        gridTemplateColumns: "92px minmax(0, 1fr)",
        gap: 18,
        alignItems: "start",
        "@media (max-width: 640px)": {gridTemplateColumns: "1fr", gap: 10},
    },
    label: {
        width: "fit-content",
        border: `1px solid ${theme.line}`,
        borderRadius: 999,
        padding: "6px 10px",
        background: theme.panel,
        color: theme.accent,
        fontSize: 12,
        fontWeight: 800,
    },
    sectionTitle: {color: theme.ink, fontSize: "clamp(24px, 4vw, 38px)", fontWeight: 800, lineHeight: 1.15},
    desc: {maxWidth: 720, marginTop: 8, fontSize: 14, color: theme.inkSoft, lineHeight: 1.75},
});

const METRICS = [
    {strong: "本地", text: "不上传服务器"},
    {strong: "4 种", text: "输出比例"},
    {strong: "自动", text: "排版节奏"},
] as const;

const Home = function Home(): ReactElement {
    const classes = useStyles();
    const [slide, setSlide] = useState(0);
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return undefined;
        }
        const timer = window.setInterval(() => {
            setSlide((current) => (current + 1) % 3);
        }, 3600);
        return () => window.clearInterval(timer);
    }, []);
    const slideClass = (index: number): string => {
        if (slide === index) {
            return `${classes.slide} ${classes.on}`;
        }
        return classes.slide;
    };
    return (
        <SiteChrome>
            <header className={classes.hero}>
                <div className={classes.inner}>
                    <div>
                        <div className={classes.kicker}>Photo Video Studio</div>
                        <h1 className={classes.title}>光影工作台</h1>
                        <p className={classes.subtitle}>上传照片、选择风格和音乐，快速整理成一支有节奏的纪念视频。</p>
                        <div className={classes.actions}>
                            <a className={classes.primary} href="./create.html">开始制作</a>
                            <a className={classes.ghost} href="./play.html">打开播放</a>
                        </div>
                        <p className={classes.note}>本地处理 · 批量排序 · 多比例导出</p>
                    </div>
                    <div className={classes.preview} aria-hidden="true">
                        <div className={classes.previewTop}>
                            <span className={classes.dotWin} />
                            <span className={classes.dotWin} />
                            <span className={classes.dotWin} />
                        </div>
                        <div className={classes.stage}>
                            <div className={slideClass(0)}>
                                <div className={classes.titleSlide}>
                                    <div className={classes.ornament} />
                                    <div className={classes.titleMain}>光影工作台</div>
                                    <div className={classes.titleRule} />
                                    <div className={classes.titleSub}>我们的春日相册 · 2026 · Shanghai</div>
                                    <div className={classes.ornament} />
                                </div>
                            </div>
                            <div className={slideClass(1)}>
                                <div className={classes.vignette} />
                                <div className={classes.card} style={{width: "52%", height: "72%", top: "7%", left: "5%", transform: "rotate(-1.5deg)", background: "linear-gradient(155deg, #e8cfbf, #c8a888 42%, #8a6850)"}} />
                                <div className={classes.card} style={{width: "30%", height: "44%", top: "11%", right: "6%", transform: "rotate(2.5deg)", background: "linear-gradient(140deg, #d0d8e0, #909ab0 42%, #506078)"}} />
                                <div className={classes.card} style={{width: "25%", height: "34%", bottom: "5%", left: "34%", transform: "rotate(-2.5deg)", background: "linear-gradient(150deg, #e0d8b8, #c0a870 42%, #7a6040)"}} />
                            </div>
                            <div className={slideClass(2)}>
                                <div className={classes.vignette} />
                                <div className={classes.card} style={{width: "56%", height: "50%", top: "23%", left: "6%", transform: "rotate(-1deg)", background: "linear-gradient(145deg, #c8d8c0, #88a878 42%, #3a5830)"}} />
                                <div className={classes.card} style={{width: "32%", height: "68%", top: "4%", right: "5%", transform: "rotate(3deg)", background: "linear-gradient(155deg, #e0d0b0, #c0a068 42%, #7a6030)"}} />
                                <div className={classes.card} style={{width: "22%", height: "30%", bottom: "4%", left: "8%", transform: "rotate(-3.5deg)", background: "linear-gradient(160deg, #d8d0e8, #9888b8 42%, #584878)"}} />
                            </div>
                            <div className={classes.dots}>
                                {[0, 1, 2].map((index) => {
                                    const pip = slide === index ? `${classes.pip} ${classes.pipOn}` : classes.pip;
                                    return <span key={index} className={pip} />;
                                })}
                            </div>
                        </div>
                    </div>
                </div>
                <div className={classes.metrics}>
                    {METRICS.map((item) => (
                        <div key={item.text} className={classes.metric}>
                            <strong className={classes.metricStrong}>{item.strong}</strong>
                            <span className={classes.metricSpan}>{item.text}</span>
                        </div>
                    ))}
                </div>
            </header>
            <SiteSteps />
            <main className={classes.main}>
                <section className={classes.section}>
                    <div className={classes.sectionHead}>
                        <span className={classes.label}>Step 01</span>
                        <div>
                            <h2 className={classes.sectionTitle}>在这台设备上制作</h2>
                            <p className={classes.desc}>选择照片和视频，配上音乐，按时间铺开。文件留在浏览器里，不会上传到服务器。</p>
                        </div>
                    </div>
                    <a className={classes.primary} href="./create.html">开始制作</a>
                </section>
                <section className={classes.section}>
                    <div className={classes.sectionHead}>
                        <span className={classes.label}>Step 02</span>
                        <div>
                            <h2 className={classes.sectionTitle}>打开已经做好的影片</h2>
                            <p className={classes.desc}>网页播放器和电脑、手机上的程序使用同一套影片格式。装好的应用也可以直接打开。</p>
                        </div>
                    </div>
                    <a className={classes.ghost} href="./play.html">打开播放</a>
                </section>
            </main>
        </SiteChrome>
    );
};

createRoot(document.getElementById("root")!).render(<Home />);
