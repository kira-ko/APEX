import { saves } from "../core/save.js";
import { t } from "../core/i18n.js";

export function showSaveNotice() {
    document.getElementById("save-notice")?.remove();
    if (!saves.issue) return;
    const notice = document.createElement("aside");
    notice.id = "save-notice";
    notice.setAttribute("role", "alert");
    notice.textContent = t("save." + saves.issue);
    if (saves.issue === "failed") {
        const retry = document.createElement("button");
        retry.textContent = t("save.retry");
        retry.addEventListener("click", autosave);
        notice.append(retry);
    }
    document.body.prepend(notice);
}

export function autosave() {
    saves.save();
    showSaveNotice();
}
