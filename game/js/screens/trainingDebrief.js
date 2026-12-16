import { t } from "../core/i18n.js";
import { analyzeRace } from "../systems/raceAnalysis.js";
import { createTrainingRetry } from "../systems/training.js";
import { openStrategyLab } from "./strategy.js";

import { seconds, actionText } from "./trainingFormat.js";
import { renderTrainingExperiments } from "./trainingExperiments.js";

function comparison(entries, strategy) {
    const cell = entry => {
        if (!entry) return "—";
        return `${actionText(entry.action)}<br>${entry.valid === false ? t("training.dnf") : seconds(entry.lapTime)}`;
    };
    return `<details class="review-plan">
        <summary>${t("review.plan")}</summary>
        <p>${t("review.planNote")}</p>
        <table>
            <thead><tr><th>${t("race.lap")}</th><th>${t("review.original")}</th>
                <th>${t("review.optimal")}</th></tr></thead>
            <tbody>${strategy.map(step => `<tr><th scope="row">${step.lap}</th>
                <td>${cell(entries[step.lap - 1])}</td><td>${cell(step)}</td></tr>`).join("")}</tbody>
        </table>
    </details>`;
}

function statePanel(title, state, outlook) {
    const forecast = outlook.finishReachable ? seconds(outlook.bestTotalTime) : t("review.impossible");
    return `<section>
        <h2>${t(title)}</h2>
        <p>${t("race.fuel")} ${state.fuel} · ${t("race.tyres")} ${state.tyres}%</p>
        <p>${t("lab.elapsed")} · ${seconds(outlook.elapsedTime)}</p>
        <p>${t("review.forecast")} · <strong>${forecast}</strong></p>
    </section>`;
}

export function renderTrainingDebrief(host, race, previous, onRetry) {
    const report = analyzeRace(race);
    const { decisions, failedDecision, targetLostDecision, criticalDecision } = report;
    const entries = failedDecision ? [...decisions, failedDecision] : decisions;
    const initial = criticalDecision ?? failedDecision ?? report.keyDecisions[0]
        ?? targetLostDecision ?? entries[0];
    const event = (entry, key) => entry
        ? `<li>${t("race.lap")} ${entry.lap} · ${t(key)}</li>` : "";

    host.innerHTML = `
        <p class="eyebrow">${t("review.title")}</p>
        <details class="review-details"><summary>${t("review.title")}</summary><div class="review-metrics">
            <div>${t("review.minimum")}<strong>${seconds(report.optimalTime)}</strong></div>
            <div>${t("review.gap")}<strong>${seconds(report.totalTimeLoss)}</strong></div>
            <div>${t("review.target", { time: race.conditions.goals.targetTimeExclusive })}
                <strong>${t(report.targetAchieved ? "review.met" : "review.miss")}</strong></div>
        </div>
        ${previous ? `<p>${t("review.previous")} · ${previous.finished ? seconds(previous.time) : t("training.dnf")}</p>` : ""}
        ${report.finished && report.totalTimeLoss < 1e-8 ? `<p>${t("review.best")}</p>` : ""}
        <ul>
            ${event(targetLostDecision, "review.lostTarget")}
            ${event(criticalDecision, "review.lostFinish")}
            ${event(failedDecision, "review.failure")}
        </ul>
        ${failedDecision?.before.finishReachable ? `<p>${t("review.direct")}</p>` : ""}
        <h2>${t("review.choose")}</h2>
        <div class="review-laps">${entries.map(entry => `
            <button data-review-lap="${entry.lap}">${t("race.lap")} ${entry.lap}
                <small>${entry.valid ? actionText(entry.action) : t("training.dnf")}</small>
            </button>`).join("")}
        </div>
        <div id="review-decision" aria-live="polite"></div>
        ${comparison(entries, report.optimalStrategy)}</details>
        <section id="training-experiments"></section>`;
    renderTrainingExperiments(host.querySelector("#training-experiments"), race);

    const panel = host.querySelector("#review-decision");
    const buttons = host.querySelectorAll("[data-review-lap]");
    function select(entry) {
        for (const button of buttons) {
            button.setAttribute("aria-pressed", Number(button.dataset.reviewLap) === entry.lap);
        }
        panel.innerHTML = `
            <p>${t("review.original")} · <strong>${actionText(entry.action)}</strong>
                ${entry.valid ? " · " + seconds(entry.lapTime) : ""}</p>
            <div class="pre-race-grid">
                ${statePanel("review.before", entry.stateBefore, entry.before)}
                ${entry.valid ? statePanel("review.after", entry.stateAfter, entry.after)
                    : `<section><h2>${t("training.dnf")}</h2><p>${t(entry.reason === "INSUFFICIENT_FUEL"
                        ? "training.noFuel" : "training.noTyres")}</p><p>${t("review.rejected")}</p></section>`}
            </div>
            ${entry.timeLoss !== null ? `<p>${t("review.cost")} · <strong>${seconds(entry.timeLoss)}</strong></p>
                <p class="muted">${t("review.explain")}</p>` : ""}
            ${!entry.before.finishReachable ? `<p class="race-warning">${t("review.earlier")}</p>` : ""}
            <p>${t("review.retryNote")}</p>
            <button id="review-lab">${t("review.explore")}</button>
            <button id="retry-decision">${t("review.retry", { lap: entry.lap })}</button>`;

        panel.querySelector("#review-lab").onclick = () => {
            const copy = createTrainingRetry(race, entry.lap);
            if (copy) openStrategyLab(copy.race, entry.action);
        };
        panel.querySelector("#retry-decision").onclick = () => {
            const copy = createTrainingRetry(race, entry.lap);
            if (copy) onRetry(copy);
        };
    }
    buttons.forEach((button, index) => { button.onclick = () => select(entries[index]); });
    select(initial);
}
