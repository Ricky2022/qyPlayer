import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import {App} from "../../web/src/App";
import {I18nProvider} from "../../web/src/i18n";
import {SiteFooter} from "./SiteFooter";

const FILING_CLASS = "studio-filing";

const Play = function Play() {
    const [playing, setPlaying] = useState(false);
    useEffect(() => {
        document.body.classList.toggle(FILING_CLASS, !playing);
        return () => document.body.classList.remove(FILING_CLASS);
    }, [playing]);
    return (
        <>
            <I18nProvider title={(t) => t("appName")}>
                <App onStageChange={(stage) => setPlaying(stage === "playing")} />
            </I18nProvider>
            {!playing && (
                <div className="studio-filing-bar">
                    <SiteFooter tone="ink" />
                </div>
            )}
        </>
    );
};

createRoot(document.getElementById("root")!).render(<Play />);
window.__qyMounted = true;
