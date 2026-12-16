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

    return `

        <section class="race-analysis">

            <p class="eyebrow">${t("race.analysis")}</p>

            <h2>${t("race.debrief")}</h2>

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

                <div>
                    <span class="muted">${t("review.gap")}</span>

                    <strong>
                        ${analysis.totalTimeLoss !== null
                            ? "+" + formatSeconds(analysis.totalTimeLoss)
                            : "—"}
                    </strong>
                </div>

            </div>

            <div class="strategy-section">

                <p class="eyebrow">${t("race.key")}</p>

                ${renderKeyDecisions(analysis)}

            </div>

            ${renderOptimalStrategy(analysis)}

            <p class="muted analysis-note">
                ${t("race.method")}
            </p>

        </section>

    `;
}

