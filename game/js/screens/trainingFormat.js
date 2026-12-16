import { getLanguage, t } from "../core/i18n.js";

export function seconds(value) {
    if (!Number.isFinite(value)) return "—";
    return value.toLocaleString(getLanguage(), {
        minimumFractionDigits: 3, maximumFractionDigits: 3
    }) + " " + t("preRace.seconds");
}

export function actionText(action) {
    if (!action) return "—";
    return t("mode." + action.mode) + (action.pitStop ? " + " + t("preRace.pit") : "");
}
