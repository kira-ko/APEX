import { navigateTo } from "../core/router.js";
import { gameState } from "../core/state.js";
import { saves } from "../core/save.js";
import { showSaveNotice } from "./saveNotice.js";
import { RACE_STATUS } from "../systems/race.js";

import {
    t,
    getLanguage,
    setLanguage
} from "../core/i18n.js";

export function renderMenu() {

    const app = document.getElementById("app");

    const language = getLanguage();
    showSaveNotice();
    const debrief = gameState.race && gameState.race.status !== RACE_STATUS.SUSPENDED;
    const completed = gameState.season.completed && !debrief;

    app.innerHTML = `

        <section class="start-screen">

            <div class="language-switch">

                <button
                    data-language="ru"
                    class="${language === "ru" ? "selected" : ""}"
                    aria-pressed="${language === "ru"}"
                >
                    RU
                </button>

                <button
                    data-language="en"
                    class="${language === "en" ? "selected" : ""}"
                    aria-pressed="${language === "en"}"
                >
                    EN
                </button>

            </div>

            <p class="eyebrow">
                ${t("menu.subtitle")}
            </p>

            <h1>APEX</h1>

            <button id="start-button" class="primary-button">

                ${t(!saves.active ? "menu.start" : completed ? "save.finished" : "common.continue")}

            </button>

            ${saves.active ? `
                <p>${t("season.round")} ${gameState.season.currentRound} ·
                    ${t("season.points")}: ${gameState.team.points} ·
                    ${t("season.budget")}: ${gameState.team.budget}</p>
                <button id="new-season">${t("save.new")}</button>
            ` : ""}
            ${saves.issue ? "" : `<p class="muted">${t("save.auto")}</p>`}
            <p class="muted">

                ${t("menu.build")}

            </p>

        </section>

    `;

    document.getElementById("start-button").addEventListener("click", () => {
        if (!saves.active) return startNew();
        navigateTo(debrief ? "race" : completed ? "season" : "hq");
    });
    document.getElementById("new-season")?.addEventListener("click", startNew);

    for (const button of app.querySelectorAll("[data-language]")) {

        button.addEventListener("click", function () {

            setLanguage(button.dataset.language);

            renderMenu();
        });
    }
}

export function startNew() {
    const overwrite = saves.active || ["corrupt", "version"].includes(saves.issue);
    if (overwrite && !window.confirm(t(saves.active ? "save.confirm" : "save.replace"))) return;
    if (saves.newSeason(true)) navigateTo("hq");
    showSaveNotice();
}
