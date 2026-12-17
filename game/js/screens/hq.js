import { bindGarageAccess } from "./garageAccess.js";
import { isPreparationLocked, shouldIntroduceSeason } from "../systems/progression.js";
import { autosave } from "./saveNotice.js";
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
    const tutorial = gameState.tutorial;
    const garageNew = current?.round === 2 && !race && !tutorial.garageVisited && !tutorial.garageInvitationSeen;
    const gp2Next = current?.round === 2 && !race && gameState.setupSession?.finalized
        && !tutorial.gp2InvitationSeen;
    const gp1Next = current?.round === 1 && !race && tutorial.gp1InvitationPending && !tutorial.gp1InvitationSeen;
    const suspended = race?.status === RACE_STATUS.SUSPENDED;
    const player = gameState.season.standings.find(row => row.id === "player");

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button class="active">${t("season.hq")}</button>
                <button id="garage-button" ${isPreparationLocked(gameState) ? 'data-locked="true"' : ""}>${t("season.garage")}</button>
                <button id="season-button">${t("season.season")}</button>
            </nav>

            ${isPreparationLocked(gameState) ? `<p>${t("garage.unlockAfterGP1")}</p>` : ""}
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
    function acknowledge(key) {
        tutorial[key] = true;
        autosave();
    }
    function invite(key, selector, seen, route, finishLabel) {
        guideDialog(app, [[key, selector]], {
            onSkip: () => acknowledge(seen),
            onFinish: () => { acknowledge(seen); navigateTo(route); },
            finishLabel
        });
    }
    if (gp2Next) {
        invite("gp2Next", "#race-button", "gp2InvitationSeen", "preRace", "preRace.briefing");
    } else if (garageNew) {
        invite("garageOpen", "#garage-button", "garageInvitationSeen", "garage", "season.garage");
    } else if (shouldIntroduceSeason(gameState)) {
        guideDialog(app, [["seasonVisit", "#season-button"]], {
            finishLabel: "season.season",
            onFinish: () => navigateTo("season"),
            onSkip: () => { acknowledge("seasonIntroSeen"); renderHQ(); }
        });
    } else if (gp1Next) {
        invite("gp1Next", "#race-button", "gp1InvitationSeen", "preRace", "preRace.briefing");
    } else if (guided) {
        guideDialog(app, [["hqRole","h1"], ["hqPoints","#budget"], ["hqTesting","#testing"]]);
    }
    bindGarageAccess(app);

    document.getElementById("season-button")
        .addEventListener("click", function () {
            navigateTo("season");
        });

    document.getElementById("menu-button")
        .addEventListener("click", function () {
            navigateTo("menu");
        });

    document.getElementById("race-button")?.addEventListener("click", function () {
        if (gp1Next) acknowledge("gp1InvitationSeen");
        if (gp2Next) acknowledge("gp2InvitationSeen");
        navigateTo("preRace");
    });

    document.getElementById("resume-button")?.addEventListener("click", function () {
        if (resumeSeasonRace(race)) navigateTo("race");
    });

    document.getElementById("results-button")?.addEventListener("click", () => navigateTo("season"));
}
