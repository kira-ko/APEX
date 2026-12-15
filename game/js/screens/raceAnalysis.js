import { analyzeRace } from "../systems/raceAnalysis.js";

function formatSeconds(value) {

    return Number.isFinite(value)
        ? value.toFixed(2) + " s"
        : "—";
}

function formatAction(action) {

    if (!action) {
        return "—";
    }

    return action.mode
        + (action.pitStop ? " + PIT" : "");
}

function renderKeyDecisions(analysis) {

    if (analysis.criticalDecision) {

        const entry = analysis.criticalDecision;

        return `
            <div class="analysis-decision">

                <strong>LAP ${entry.lap}</strong>

                <p>${formatAction(entry.action)}</p>

                <p class="race-warning">
                    After this decision, finishing
                    the race became impossible.
                </p>

                <p class="muted">
                    Possible alternative:
                    ${formatAction(entry.alternativeAction)}
                </p>

            </div>
        `;
    }

    if (analysis.keyDecisions.length === 0) {

        return `
            <p class="muted">
                ${analysis.finished && analysis.feasible
                    ? "No significant strategic time loss detected."
                    : "No significant time loss detected on completed laps."}
            </p>
        `;
    }

    return analysis.keyDecisions.map(function (entry) {

        return `
            <div class="analysis-decision">

                <div class="analysis-decision-heading">

                    <strong>LAP ${entry.lap}</strong>

                    <span class="race-warning">
                        +${formatSeconds(entry.timeLoss)}
                    </span>

                </div>

                <p>
                    Your decision:
                    ${formatAction(entry.action)}
                </p>

                <p class="muted">
                    Possible alternative:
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
                No feasible starting strategy.
            </p>
        `;
    }

    return `

        <details class="analysis-details">

            <summary>
                VIEW OPTIMAL STRATEGY
            </summary>

            <div class="analysis-table">

                <div class="analysis-table-row muted">
                    <span>LAP</span>
                    <span>MODE</span>
                    <span>PIT</span>
                    <span>FUEL</span>
                    <span>TYRES</span>
                    <span>TIME</span>
                </div>

                ${analysis.optimalStrategy.map(function (entry) {

                    return `
                        <div class="analysis-table-row">

                            <span>${entry.lap}</span>

                            <strong>${entry.action.mode}</strong>

                            <span>
                                ${entry.action.pitStop ? "YES" : "—"}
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

            <p class="eyebrow">STRATEGY ANALYSIS</p>

            <h2>Race Debrief</h2>

            <div class="strategy-metrics">

                <div>
                    <span class="muted">YOUR TIME</span>

                    <strong>
                        ${analysis.finished
                            ? formatSeconds(analysis.actualTime)
                            : "DNF"}
                    </strong>
                </div>

                <div>
                    <span class="muted">OPTIMAL TIME</span>

                    <strong>
                        ${formatSeconds(analysis.optimalTime)}
                    </strong>
                </div>

                <div>
                    <span class="muted">TIME LOST</span>

                    <strong>
                        ${analysis.totalTimeLoss !== null
                            ? "+" + formatSeconds(analysis.totalTimeLoss)
                            : "—"}
                    </strong>
                </div>

            </div>

            <div class="strategy-section">

                <p class="eyebrow">KEY DECISIONS</p>

                ${renderKeyDecisions(analysis)}

            </div>

            ${renderOptimalStrategy(analysis)}

            <p class="muted analysis-note">
                Based on Bellman's dynamic programming method.
            </p>

        </section>

    `;
}

