import { raceBackdrop } from "./raceArt.js";
import { audio } from "../core/audio.js";
import { gameState } from "../core/state.js";
import { autosave } from "./saveNotice.js";
import { t } from "../core/i18n.js";
import { navigateTo, getCurrentScreen } from "../core/router.js";
import { RACE_SETTINGS } from "../data/settings.js";
import { SETUP_SETTINGS } from "../systems/setup.js";
import { canStartSeasonRace, getCurrentTrack, startSeasonRace } from "../systems/season.js";

function panel(title, rows) {
    return `
        <section>
            <h2>${t(title)}</h2>
            <dl>${rows.map(([key, value]) => `
                <div><dt>${t(key)}</dt><dd>${value}</dd></div>
            `).join("")}</dl>
        </section>
    `;
}

function percent(value) {
    return Math.round(value * 100) + "%";
}

export function renderPreRace() {
    if (!canStartSeasonRace()) {
        navigateTo("hq");
        return;
    }

    const round = gameState.season.currentRound;
    const track = getCurrentTrack();
    const { development, configuration } = gameState.car;
    const session = gameState.setupSession;
    const resources = session?.resources ?? SETUP_SETTINGS.initialResources;
    const seconds = t("preRace.seconds");
    const app = document.getElementById("app");

    app.innerHTML = `
        <section class="page-screen pre-race weekend-briefing" ${raceBackdrop(track)}>
            <p class="eyebrow">${t("preRace.briefing")} · ${t("season.round")} ${round}</p>
            <h1>${track.name}</h1>
            <div class="pre-race-grid">
                ${panel("preRace.track", [
                    ["season.laps", track.laps],
                    ["preRace.time", track.baseLapTime + " " + seconds],
                    ["preRace.speed", percent(track.highSpeedRatio)],
                    ["preRace.preferred", percent(track.preferredSuspension)],
                    ["preRace.wear", "×" + track.tyreWearFactor]
                ])}
                ${panel("preRace.resources", [
                    ["race.fuel", RACE_SETTINGS.initialFuel],
                    ["race.tyres", RACE_SETTINGS.initialTyres + "%"],
                    ["preRace.pit", RACE_SETTINGS.pitStopTime + " " + seconds],
                    ["season.budget", gameState.team.budget],
                    session?.finalized ? ["setup.title", t("setup.finalized")] : ["preRace.tests", resources]
                ])}
                ${panel("garage.title", [
                    ["garage.engine", t("garage.level") + " " + development.engine],
                    ["setup.aero", t("garage.level") + " " + development.aerodynamics],
                    ["setup.suspension", t("garage.level") + " " + development.suspension]
                ])}
                ${panel("garage.configuration", [
                    ["setup.power", percent(configuration.p)],
                    ["setup.aero", percent(configuration.a)],
                    ["setup.suspension", percent(configuration.h)]
                ])}
            </div>
            ${round === 1 ? `<p><strong>${t("engineer.title")}</strong> · ${t("gp.intro")}</p><details><summary>${t("gp.basics")}</summary><p>${t("gp.help")}</p></details>` : ""}
            <p>${t("race.officialGoal")}</p>
            <p>${t("preRace.notice")}</p>
            <button id="confirm-start" class="primary-button">${t("preRace.confirm")} →</button>
            <button id="back-hq">${t("season.return")}</button>
        </section>
    `;

    document.getElementById("back-hq").addEventListener("click", () => navigateTo("hq"));
    document.getElementById("confirm-start").addEventListener("click", () => {
        if (getCurrentScreen() === "preRace" && startSeasonRace(round)) {
            audio.play("start");
            autosave();
            navigateTo("race");
        }
    });
}
