import { circuitArt, raceBackdrop } from "./raceArt.js";
import { escapeMarkup } from "./teamShell.js";
import { gameState } from "../core/state.js";
import { t } from "../core/i18n.js";
import { renderAwards } from "./awards.js";

function metric(key, value) {
    return `<div><dt>${t(key)}</dt><dd>${value}</dd></div>`;
}

function roundResult({ round, track, result }) {
    const place = result.position === null ? t("season.dnf") : "P" + result.position;
    return `
        <article class="team-card season-round-card" data-round="${round}" data-status="COMPLETED">
            <img class="round-cover" src="${circuitArt(track)}" alt="">
            <strong>${track.name} · ${place}</strong>
            <p>${t("results.laps")}: ${result.completedLaps}/${track.laps}
                ${result.status === "DNF" ? "" : `· ${result.totalTime.toFixed(2)} ${t("preRace.seconds")}`}</p>
            ${renderAwards(result)}
        </article>
    `;
}

export function renderSeasonResults(summary, calendar, table) {
    const { champions, rank, tied, points, wins, podiums, bestFinish, dnfs } = summary;
    const { team, car } = gameState;
    const reaction = rank === 1 ? (tied ? "shared" : "won") : rank <= 3 ? "podium" : "finished";
    const title = rank === 1 ? (tied ? "results.shared" : "results.won") : "results.title";

    return `
        <section class="season-results weekend-result" ${raceBackdrop()}>
            <p class="eyebrow">${t("season.done")} · ${escapeMarkup(team.name)}</p>
            <h1>${t(title)}</h1>
            <p id="championship-radio"><strong>${t("engineer.title")}</strong> · ${t("results.radio." + reaction)}</p>
            <p>${t(champions.length > 1 ? "results.winners" : "results.winner")}:
                <strong>${champions.map(escapeMarkup).join(" · ")}</strong></p>
            <dl class="season-metrics">
                ${metric(tied ? "results.tied" : "season.rank", "P" + rank)}
                ${metric("season.points", points)}
                ${metric("season.wins", wins)}
                ${metric("results.podiums", podiums)}
                ${metric("results.best", bestFinish ? "P" + bestFinish : "—")}
                ${metric("results.dnfs", dnfs)}
            </dl>
            <div class="season-report">
                <section>${table}</section>
                <section>
                    <h2>${t("results.rounds")}</h2>
                    ${calendar.map(roundResult).join("")}
                </section>
            </div>
            <h2>${t("results.team")}</h2>
            <dl class="season-progress">
                ${metric("season.prize", "+" + summary.prize)}
                ${metric("season.funding", "+" + summary.funding)}
                ${metric("results.spent", summary.spent)}
                ${metric("season.budget", team.budget)}
            </dl>
            <dl class="season-progress">
                ${metric("garage.engine", t("garage.level") + " " + car.development.engine)}
                ${metric("setup.aero", t("garage.level") + " " + car.development.aerodynamics)}
                ${metric("setup.suspension", t("garage.level") + " " + car.development.suspension)}
            </dl>
            <button id="new-season" class="primary-button">${t("results.retry")}</button>
            <button id="menu-button">${t("season.menu")}</button>
        </section>
    `;
}
