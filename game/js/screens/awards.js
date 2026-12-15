import { t } from "../core/i18n.js";

export function renderAwards(result) {
    if (!result) return "";
    return `
        <p class="race-awards">
            ${t("season.points")}: +${result.points} ·
            ${t("season.prize")}: +${result.prize}
            ${result.funding ? ` · ${t("season.funding")}: +${result.funding}` : ""}
        </p>
    `;
}
