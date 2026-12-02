import {createRoot} from "react-dom/client";
import {CreatorApp} from "../../web/src/create/CreatorApp";
import {I18nProvider} from "../../web/src/i18n";

createRoot(document.getElementById("root")!).render(
    <I18nProvider title={(t) => t("makerName")}>
        <CreatorApp />
    </I18nProvider>,
);
window.__qyMounted = true;
