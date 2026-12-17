import { circuitArt } from "./raceArt.js";
import { drawTrack } from "../rendering/track.js";
import { teamShell, bindTeamTools, escapeMarkup } from "./teamShell.js";
import { bindGarageAccess } from "./garageAccess.js";
import { shouldIntroduceSeason } from "../systems/progression.js";
import { guideDialog } from "./guideDialog.js";
import { autosave } from "./saveNotice.js";
import { gameState } from "../core/state.js";
import { t, getLanguage } from "../core/i18n.js";
import { getSeasonCalendar } from "../systems/season.js";
import { getSeasonSummary } from "../systems/championship.js";
import { renderSeasonResults } from "./seasonResults.js";
import { startNew } from "./menu.js";
import { RACE_STATUS } from "../systems/race.js";
import { navigateTo } from "../core/router.js";
import { renderAwards } from "./awards.js";

function renderRound({ round, track, status, result }) {
    let outcome = "";
    if (result) {
        outcome = result.status === RACE_STATUS.DNF
            ? t("season.dnf") : "P" + result.position;
    }

    return `
        <article class="team-card season-round-card" data-round="${round}" data-status="${status}">
            <img class="round-cover" src="${circuitArt(track)}" alt="">
            <h2>${t("season.round")} ${round} · ${track.name}</h2>
            <p>${t("season." + status)} ${outcome ? "· " + outcome : ""}</p>
            ${renderAwards(result)}
            <details><summary>${t("preRace.track")}</summary>
                <canvas width="640" height="420" role="img" aria-label="${t("ui.schematic")}"></canvas>
                <dl><div><dt>${t("season.laps")}</dt><dd>${track.laps}</dd></div>
                <div><dt>${t("preRace.speed")}</dt><dd>${Math.round(track.highSpeedRatio * 100)}%</dd></div>
                <div><dt>${t("preRace.wear")}</dt><dd>×${track.tyreWearFactor.toLocaleString(getLanguage())}</dd></div></dl>
            </details>
        </article>
    `;
}

function renderChampionship({ standings, results }) {
    return `
        <div class="championship">
            <table>
                <caption>${t("season.table")}</caption>
                <thead><tr>
                    <th scope="col">${t("season.rank")}</th>
                    <th scope="col">${t("season.name")}</th>
                    <th scope="col">${t("season.wins")}</th>
                    <th scope="col">${t("season.points")}</th>
                </tr></thead>
                <tbody>
                    ${standings.map(row => `
                        <tr class="${row.id === "player" ? "player-row" : ""}">
                            <td>${results.length ? row.rank : "—"}</td>
                            <th scope="row">${escapeMarkup(row.name)}</th>
                            <td>${row.finishes[0]}</td>
                            <td><strong>${row.points}</strong></td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
        <p class="muted">${t("season.ties")}</p>
    `;
}

import { restoreRaceArchive } from "../systems/raceArchive.js";
import { renderRaceAnalysis, bindRaceAnalysis } from "./raceAnalysis.js";

export function renderSeason() {
    const app = document.getElementById("app");
    const calendar = getSeasonCalendar();
    const summary = getSeasonSummary(gameState);

    app.innerHTML = teamShell("season", `
            ${summary ? renderSeasonResults(summary, calendar, renderChampionship(gameState.season)) : `
                <p class="eyebrow">${t("season.title")}</p>
                <h1>${t("season.season")} 01</h1>
                <p>${t("season.points")}: ${gameState.team.points}</p>
                <p>${t("season.count")}: ${gameState.season.results.length} / ${calendar.length}</p>
                ${renderChampionship(gameState.season)}
                <div id="season-calendar">${calendar.map(renderRound).join("")}</div>
            `}

    `, { menuId: "team-main-menu" });
    bindTeamTools(app, renderSeason, "team-main-menu");
    const screen = app.querySelector(".team-content");
    for (const canvas of screen.querySelectorAll("canvas")) drawTrack(canvas, []);
    for (const result of gameState.season.results.filter(row => row.strategyHistory)) {
        const archive = document.createElement("details");
        archive.innerHTML = `<summary>${t("race.debrief")} · ${t("season.round")} ${result.round}</summary><div></div>`;
        archive.ontoggle = () => {
            const host = archive.lastElementChild;
            if (!archive.open || host.childElementCount) return;
            const race = restoreRaceArchive(result);
            if (!race) return;
            host.innerHTML = renderAwards(result) + renderRaceAnalysis(race);
            bindRaceAnalysis(host, race);
        };
        (screen.querySelector(`[data-round="${result.round}"]`) ?? screen).append(archive);
    }

    if (summary) {
        window.scrollTo(0, 0);
        document.getElementById("new-season").addEventListener("click", startNew);
        document.getElementById("menu-button").addEventListener("click", () => navigateTo("menu"));
    }

    const introducing = shouldIntroduceSeason(gameState);
    const returnToHQ = () => {
        if (introducing) acknowledge();
        navigateTo("hq");
    };
    function acknowledge() {
        gameState.tutorial.seasonIntroSeen = true;
        autosave();
    }
    app.querySelector("#hq-button").onclick = returnToHQ;
    bindGarageAccess(app);
    if (introducing) guideDialog(app, [
        ["seasonCalendar", "#season-calendar"],
        ["seasonChampionship", ".championship"],
        ["seasonReturn", "#hq-button"]
    ], { onSkip: acknowledge, onFinish: returnToHQ, finishLabel: "season.hq", revealTarget: true });
}
