import { gameState } from "../core/state.js";
import { navigateTo } from "../core/router.js";
import { t } from "../core/i18n.js";
import { getSeasonCalendar, resumeSeasonRace } from "../systems/season.js";
import { RACE_STATUS } from "../systems/race.js";

import { guideDialog } from "./guideDialog.js";

export function renderHQ(guided = false) {
    const app = document.getElementById("app");
    const calendar = getSeasonCalendar();
    const current = calendar.find(entry => entry.status === "CURRENT");
    const race = gameState.race;
    const suspended = race?.status === RACE_STATUS.SUSPENDED;
    const player = gameState.season.standings.find(row => row.id === "player");

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button class="active">${t("season.hq")}</button>
                <button id="garage-button">${t("season.garage")}</button>
                <button id="season-button">${t("season.season")}</button>
            </nav>

            <p class="eyebrow">${t("season.team")}</p>

            <h1>${gameState.team.name}</h1>

            ${current?.round === 1 && !race ? `<button id="testing">${t("training.menu")}</button>` : ""}
            <p id="budget">${t("season.budget")}: ${gameState.team.budget}</p>
            <p>${t("season.points")}: ${gameState.team.points}</p>
            ${gameState.season.results.length
                ? `<p>${t("season.position")}: ${player.rank}</p>` : ""}
            ${current ? `
                <h2>${t("season.round")} ${current.round} / ${calendar.length}</h2>
                <p>${current.track.name} · ${t("season.laps")}: ${current.track.laps}</p>
                ${suspended ? `
                    <p>${t("preRace.paused")} · ${t("race.lap")} ${race.lap} / ${race.track.laps}</p>
                    <button id="resume-button" class="primary-button">${t("preRace.resume")} →</button>
                ` : `
                    <button id="race-button" class="primary-button">${t("preRace.briefing")} →</button>
                `}
            ` : `
                <h2>${t("season.done")}</h2>
                <p>${t("season.count")}: ${gameState.season.results.length} / ${calendar.length}</p>
                <button id="results-button" class="primary-button">${t("results.view")} →</button>
            `}
            <button id="menu-button">${t("season.menu")}</button>

        </section>
    `;

    app.querySelector("#testing")?.addEventListener("click", () => navigateTo("preseason"));
    if (guided) {
        guideDialog(app, [["hqRole","h1"], ["hqPoints","#budget"], ["hqTesting","#testing"]]);
    }
    document.getElementById("garage-button")
        .addEventListener("click", function () {
            navigateTo("garage");
        });

    document.getElementById("season-button")
        .addEventListener("click", function () {
            navigateTo("season");
        });

    document.getElementById("menu-button")
        .addEventListener("click", function () {
            navigateTo("menu");
        });

    document.getElementById("race-button")?.addEventListener("click", function () {
        navigateTo("preRace");
    });

    document.getElementById("resume-button")?.addEventListener("click", function () {
        if (resumeSeasonRace(race)) navigateTo("race");
    });

    document.getElementById("results-button")?.addEventListener("click", () => navigateTo("season"));
}
