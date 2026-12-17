import { openStrategyLab } from "./strategy.js";
import { RACE_STATUS, getRaceStandings } from "../systems/race.js";
import { analyzeRace } from "../systems/raceAnalysis.js";

import { t } from "../core/i18n.js";
import { seconds as formatSeconds, actionText as formatAction } from "./trainingFormat.js";

function renderKeyDecisions(analysis) {

    if (analysis.criticalDecision) {

        const entry = analysis.criticalDecision;

        return `
            <div class="analysis-decision">

                <strong>${t("race.lap")} ${entry.lap}</strong>

                <p>${formatAction(entry.action)}</p>

                <p class="race-warning">
                    ${t("review.lostFinish")}
                </p>

                <p class="muted">
                    ${t("race.alternative")} ·
                    ${formatAction(entry.alternativeAction)}
                </p>

            </div>
        `;
    }

    if (analysis.keyDecisions.length === 0) {

        return `
            <p class="muted">
                ${analysis.finished && analysis.feasible
                    ? t("race.clean")
                    : t("race.partial")}
            </p>
        `;
    }

    return analysis.keyDecisions.map(function (entry) {

        return `
            <div class="analysis-decision">

                <div class="analysis-decision-heading">

                    <strong>${t("race.lap")} ${entry.lap}</strong>

                    <span class="race-warning">
                        +${formatSeconds(entry.timeLoss)}
                    </span>

                </div>

                <p>
                    ${t("review.original")} ·
                    ${formatAction(entry.action)}
                </p>

                <p class="muted">
                    ${t("race.alternative")} ·
                    ${formatAction(entry.alternativeAction)}
                </p>

            </div>
        `;

    }).join("");
}

function renderOptimalStrategy(analysis) {

    if (!analysis.feasible) {

        return `
            <p class="muted">
                ${t("lab.noPath")}
            </p>
        `;
    }

    return `

        <details class="analysis-details">

            <summary>
                ${t("race.plan")}
            </summary>

            <div class="analysis-table">

                <div class="analysis-table-row muted">
                    <span>${t("race.lap")}</span>
                    <span>${t("race.mode")}</span>
                    <span>${t("preRace.pit")}</span>
                    <span>${t("race.fuel")}</span>
                    <span>${t("race.tyres")}</span>
                    <span>${t("setup.time")}</span>
                </div>

                ${analysis.optimalStrategy.map(function (entry) {

                    return `
                        <div class="analysis-table-row">

                            <span>${entry.lap}</span>

                            <strong>${t("mode." + entry.action.mode)}</strong>

                            <span>
                                ${entry.action.pitStop ? t("race.on") : "—"}
                            </span>

                            <span>
                                ${entry.stateAfter.fuel}
                            </span>

                            <span>
                                ${entry.stateAfter.tyres}%
                            </span>

                            <span>
                                ${formatSeconds(entry.lapTime)}
                            </span>

                        </div>
                    `;

                }).join("")}

            </div>

        </details>
    `;
}

export function renderRaceAnalysis(race) {

    const analysis = analyzeRace(race);

    if (!analysis) {
        return "";
    }

    const standings = getRaceStandings(race);
    const player = standings.find(row => row.isPlayer);
    const leader = standings.find(row => row.status === RACE_STATUS.FINISHED);
    const reaction = !analysis.finished ? "dnf" : analysis.totalTimeLoss < 0.001 ? "optimal"
        : analysis.totalTimeLoss <= 5 ? "near" : "loss";
    return `

        <section class="race-analysis">

            <p class="eyebrow">${t("race.analysis")}</p>

            <h2>${t("race.debrief")}</h2>
            ${race.seasonRound === 1 ? `<p>${t("gp." + reaction)} ${t("gp.next")}</p>` : ""}
            ${analysis.finished && leader ? `<p>${t("gp.leaderGap")} · ${formatSeconds(race.totalTime - leader.totalTime)}</p>` : ""}
            <p>${t("gp.position")} · ${analysis.finished ? "P" + player.position : t("season.dnf")}
                · ${t("gp.bestPosition")} · ${analysis.bestPosition ? "P" + analysis.bestPosition : "—"}</p>

            <div class="strategy-metrics">

                <div>
                    <span class="muted">${t("race.yourTime")}</span>

                    <strong>
                        ${analysis.finished
                            ? formatSeconds(analysis.actualTime)
                            : t("season.dnf")}
                    </strong>
                </div>

                <div>
                    <span class="muted">${t("review.minimum")}</span>

                    <strong>
                        ${formatSeconds(analysis.optimalTime)}
                    </strong>
                </div>

                ${analysis.finished ? `<div>
                    <span class="muted">${t("review.gap")}</span>

                    <strong>
                        ${analysis.totalTimeLoss !== null
                            ? "+" + formatSeconds(analysis.totalTimeLoss)
                            : "—"}
                    </strong>
                </div>` : ""}

            </div>

            <details class="strategy-section"><summary>${t("race.key")}</summary>

                ${renderKeyDecisions(analysis)}
                ${analysis.failedDecision ? `<p>${t("gp.dnfLap", { lap: analysis.failedDecision.lap })} · ${t(race.dnfReason === "INSUFFICIENT_FUEL" ? "training.noFuel" : "training.noTyres")}</p>` : ""}
                <ul>${[...analysis.decisions, ...(analysis.failedDecision ? [analysis.failedDecision] : [])].map(entry =>
                    `<li>${t("race.lap")} ${entry.lap} · ${formatAction(entry.action)} · ${formatSeconds(entry.timeLoss)}
                    <button data-gp-lap="${entry.lap}">${t("review.explore")}</button></li>`).join("")}</ul>
            </details>

            ${renderOptimalStrategy(analysis)}

            <details><summary>${t("lab.formula")}</summary>
                <p>δ(s,a) = c(s,a) + V(T(s,a)) − V(s)</p>
                <p class="muted analysis-note">${t("race.method")}</p>
            </details>

        </section>

    `;
}

export function bindRaceAnalysis(host, race) {
    for (const button of host.querySelectorAll("[data-gp-lap]")) {
        button.onclick = () => {
            const lap = Number(button.dataset.gpLap);
            const entry = race.actionHistory[lap - 1] ?? race.failedAttempt;
            if (entry?.lap !== lap) return;
            const { car, track } = race.conditions;
            openStrategyLab({ ...entry.stateBefore, car, track, status: RACE_STATUS.DECISION,
                type: race.type, totalTime: entry.elapsedBefore }, entry.action);
        };
    }
}

