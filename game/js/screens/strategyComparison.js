import { engineerPortrait } from "./teamShell.js";
import { audio } from "../core/audio.js";
import { createTrainingSession } from "../systems/training.js";
import { t } from "../core/i18n.js";
import { DRIVING_MODES, RACE_SETTINGS } from "../data/settings.js";
import { compareTrainingActions, PREDICTIONS } from "../systems/strategy.js";

import { seconds } from "./trainingFormat.js";

function label(id) {
    return id === "A" || id === "B" ? t("lab.branch") + " " + id : t("lab." + id);
}

function choices(id, action) {
    return `<fieldset data-branch="${id}">
        <legend>${label(id)}</legend>
        ${Object.keys(DRIVING_MODES).map(mode => `
            <button type="button" data-strategy-mode="${mode}"
                aria-pressed="${mode === action.mode}">${t("mode." + mode)}</button>`).join("")}
        <label class="strategy-pit"><input type="checkbox" ${action.pitStop ? "checked" : ""}>
            ${t("preRace.pit")} (+${RACE_SETTINGS.pitStopTime} ${t("preRace.seconds")})
        </label>
    </fieldset>`;
}

function branchResult(branch, target) {
    if (!branch.valid) {
        const warning = branch.reason === "INSUFFICIENT_FUEL" ? "race.lowFuel" : "race.lowTyres";
        return `<p class="race-warning">${t(warning)}</p>`;
    }
    const { fuel, tyres } = branch.nextState;
    const row = (key, value) => `<div><span>${t("lab." + key)}</span><b>${value}</b></div>`;
    const lap = row("lap", seconds(branch.lapTime));
    const resources = `<div class="lab-resources"><label>${t("race.fuel")} · ${fuel}
        <progress value="${fuel}" max="100"></progress></label>
        <label>${t("race.tyres")} · ${tyres}%
        <progress value="${tyres}" max="100"></progress></label></div>`;
    if (!branch.finishReachable) {
        return lap + resources + `<p class="race-warning">${t("lab.blocked")}</p>`;
    }
    return lap + row("future", "+ " + seconds(branch.remainingTime))
        + row("sum", "= " + seconds(branch.fromHere))
        + row("total", seconds(branch.bestTotalTime)) + resources
        + `<p>${t(branch.targetReachable ? "lab.target" : "lab.miss", { time: target })}</p>`;
}

function feedback(report, lastLap) {
    const [a, b] = report.branches;
    const notes = [];
    if (report.gap === null) notes.push(t("lab.failed"));
    else if (report.outcome !== "tie") {
        notes.push(t("lab.gap", { time: seconds(report.gap) }));
        if ((a.lapTime - b.lapTime) * (a.fromHere - b.fromHere) < 0) notes.push(t("lab.reversal"));
    }
    if (a.action.pitStop !== b.action.pitStop) {
        notes.push(t(a.action.mode === b.action.mode ? "lab.pit" : "lab.mixed"));
    }
    if (lastLap && report.outcome !== "neither") notes.push(t("lab.last"));
    return `<strong>${t(report.correct ? "lab.correct" : "lab.wrong")}</strong>
        <p data-prediction="${report.prediction}">${t("lab.yourPrediction")} · ${label(report.prediction)}</p>
        <p>${t("lab.outcome")} · ${label(report.outcome)}</p>
        <p>${notes.join(" ")}</p>
        <section class="lab-explanation"><p class="lab-engineer">${engineerPortrait()}<strong>${t("engineer.title")}</strong></p><p>${t("lab.principle")} ${t("guide.subproblem")}</p>
        ${(a.lapTime - b.lapTime) * (a.fromHere - b.fromHere) < 0 ? "" : `<p>${t("guide.followup")}</p>`}
        <details><summary>${t("lab.formula")}</summary>
            <p>V(s) = minₐ [c(s, a) + V(s′)]</p><p>${t("lab.theory")}</p>
        </details>
        <p class="muted">${t("lab.round")}</p></section>`;
}

export function renderComparison(dialog, race, explorePath, historicalAction, example = false) {
    const first = historicalAction ? { ...historicalAction } : { mode: "ATTACK", pitStop: false };
    const actions = [first, { mode: first.mode === "BALANCED" ? "ATTACK" : "BALANCED", pitStop: first.pitStop }];
    function render() {
        dialog.classList.add("comparison");
        dialog.innerHTML = `
            ${example ? `<p>${t("guide.example")}</p>` : ""}<header class="strategy-header"><h2>${t("race.lab")}</h2>
                <button id="strategy-close">${t("common.close")}</button></header>
            <p>${t("lab.intro")}</p>
            ${historicalAction ? `<p>${t("review.original")} · ${t("mode." + historicalAction.mode)}
                ${historicalAction.pitStop ? "+ " + t("preRace.pit") : ""}</p>` : ""}
            <p class="lab-state">${t("race.lap")} ${race.lap} / ${race.track.laps} ·
                ${t("race.fuel")} ${race.fuel} · ${t("race.tyres")} ${race.tyres}% ·
                ${t("lab.elapsed")} ${seconds(race.totalTime)}</p>
            <form>
                <div class="lab-pair">${choices("A", actions[0])}${choices("B", actions[1])}</div>
                <p class="race-warning" hidden>${t("lab.same")}</p>
                <fieldset class="lab-prediction">
                    <legend>${t("lab.predict")}</legend>
                    ${PREDICTIONS.map(id => `<label><input type="radio" name="prediction" value="${id}">
                        ${label(id)}</label>`).join("")}
                </fieldset>
                <button class="primary-button" id="check-prediction" disabled>${t("lab.check")}</button>
            </form>
            <section id="lab-feedback" aria-live="polite"></section>`;
        dialog.scrollTop = 0;
        const form = dialog.querySelector("form");
        const fields = [...form.querySelectorAll("[data-branch]")];
        const predict = form.elements.prediction;
        const check = form.querySelector("#check-prediction");
        dialog.querySelector("#strategy-close").onclick = () => dialog.close();

        function update() {
            const [a, b] = actions;
            const same = a.mode === b.mode && a.pitStop === b.pitStop;
            form.querySelector(".race-warning").hidden = !same;
            check.disabled = same || !predict.value;
        }

        fields.forEach((field, i) => {
            const buttons = field.querySelectorAll("button");
            for (const button of buttons) {
                button.onclick = () => {
                    if (actions[i].mode === button.dataset.strategyMode) return;
                    actions[i].mode = button.dataset.strategyMode;
                    for (const item of buttons) item.setAttribute("aria-pressed", item === button);
                    for (const input of predict) input.checked = false;
                    update();
                };
            }
            field.querySelector("input").onchange = event => {
                actions[i].pitStop = event.target.checked;
                for (const input of predict) input.checked = false;
                update();
            };
        });
        form.onchange = update;
        form.onsubmit = event => {
            event.preventDefault();
            const report = compareTrainingActions(race, ...actions, predict.value);
            if (!report) return;
            audio.play("experiment");
            check.hidden = true;
            form.querySelector(".lab-prediction").disabled = true;
            form.hidden = true;
            const panel = dialog.querySelector("#lab-feedback");
            panel.innerHTML = feedback(report, race.lap === race.track.laps) + `
                <button id="compare-again">${t("lab.repeat")}</button>
                <button id="explore-path">${t("lab.free")}</button>
                <button id="return-to-race">${t(historicalAction ? "review.return" : "lab.return")}</button>`;
            const explanation = panel.querySelector(".lab-explanation");
            const calculations = document.createElement("details");

            const comparison = document.createElement("div");
            comparison.className = "lab-result-pair";
            comparison.innerHTML = report.branches.map((branch, i) =>
                `<section class="lab-result" data-result="${i ? "B" : "A"}">
                    <h3>${label(i ? "B" : "A")} · ${t("mode." + branch.action.mode)}${branch.action.pitStop ? " + " + t("preRace.pit") : ""}</h3>
                    ${branchResult(branch, race.conditions.goals.targetTimeExclusive)}</section>`).join("");
            calculations.innerHTML = `<summary>${t("lab.calculations")}</summary><p>${t("lab.round")}</p>`;
            panel.append(comparison, explanation, calculations);
            const [a,b] = report.branches;
            if (!example && !((a.lapTime - b.lapTime) * (a.fromHere - b.fromHere) < 0)) {
                const button = document.createElement("button");
                button.textContent = t("guide.example");
                button.onclick = () => renderComparison(dialog, createTrainingSession().race, explorePath, null, true);
                explanation.append(button);
            }
            if (example) panel.querySelector("#explore-path").hidden = true;
            panel.querySelector("#return-to-race").onclick = () => dialog.close();
            panel.querySelector("#compare-again").onclick = render;
            panel.querySelector("#explore-path").onclick = () => {
                dialog.classList.remove("comparison");
                dialog.scrollTop = 0;
                explorePath();
            };
            panel.tabIndex = -1;
            panel.focus({ preventScroll: true });
            panel.scrollIntoView({ block: "start" });
        };
    }
    render();
}
