import { simulateLap } from "../optimization/model.js";
import { t } from "../core/i18n.js";
import {
    twoLapExercise, checkTwoLapChoice, memoPaths, checkMemoPrediction
} from "../systems/trainingExperiments.js";
import { actionText, seconds } from "./trainingFormat.js";

function pathSummary(path) {
    const { state, elapsed } = path;
    return `<p>${path.actions.map(actionText).join(" → ")}</p>
        <p>${t("race.lap")} ${state.lap} · ${t("race.fuel")} ${state.fuel} · ${t("race.tyres")} ${state.tyres}%</p>
        <p>${t("lab.elapsed")} ${seconds(elapsed)}</p>`;
}

function twoLaps(host, race, index) {
    const exercise = twoLapExercise(race, index);
    if (!exercise) return;
    const { state, options, minimumTime } = exercise;
    host.innerHTML = `
        <strong>${t("exercise.start")}</strong>${pathSummary(exercise)}
        <fieldset class="last-lap-choice"><legend>${t("guide.backward")}</legend>
        <select aria-label="${t("exercise.decision")}">${options.map((o,i) => o.valid ? `<option value="${i}">${actionText(o.action)}</option>` : "").join("")}</select>
        <div></div><output></output></fieldset>
        <p>${t("exercise.prompt")}</p>
        <form>
            <table>
                <thead><tr><th>${t("exercise.decision")}</th>
                    <th>${t("race.lap")} ${state.lap}</th><th>${t("race.lap")} ${state.lap + 1}</th>
                    <th hidden>${t("exercise.sum")}</th></tr></thead>
                <tbody>${options.map((option, i) => `<tr>
                    <td><label><input name="choice" type="radio" value="${i}"> ${actionText(option.action)}</label></td>
                    <td>${option.valid ? seconds(option.lapTime) : t("exercise.unavailable")}</td>
                    <td><details><summary>${t("guide.future")}</summary>${!option.valid ? "—" : option.continuationFeasible
                        ? seconds(option.remainingTime) : t("exercise.blocked")}</details></td>
                    <td hidden></td>
                </tr>`).join("")}</tbody>
            </table>
            <label class="exercise-sum">${t("exercise.estimate")}
                <input name="estimate" inputmode="decimal" autocomplete="off">
            </label>
            <button type="submit" disabled>${t("lab.check")}</button>
        </form>
        <section role="status"></section>
        <button data-change>${t("exercise.change")}</button>`;

    const branch = host.querySelector("select");
    const choices = host.querySelector(".last-lap-choice div");
    const answer = host.querySelector(".last-lap-choice output");
    function finalLap() {
        const option = options[Number(branch.value)];
        choices.replaceChildren();
        answer.textContent = "";
        for (const {action} of options) {
            const step = simulateLap(option.nextState, action, race.conditions.car, race.conditions.track);
            const button = document.createElement("button");
            button.textContent = actionText(action) + " · " + (step.valid ? seconds(step.lapTime) : t("exercise.unavailable"));
            button.disabled = !step.valid;
            button.onclick = () => {
                const best = Math.abs(step.lapTime - option.remainingTime) < 1e-8;
                if (best) host.querySelectorAll("tbody tr")[Number(branch.value)].querySelector("details").open = true;
                answer.textContent = t(Math.abs(step.lapTime - option.remainingTime) < 1e-8 ? "exercise.optimal" : "exercise.slower")
                    + " · " + seconds(option.lapTime) + " + " + seconds(step.lapTime) + " = " + seconds(option.lapTime + step.lapTime);
            };
            choices.append(button);
        }
    }
    branch.onchange = finalLap;
    finalLap();
    const form = host.querySelector("form");
    const result = host.querySelector('[role="status"]');
    const submit = form.querySelector("button");
    const estimate = form.elements.estimate;
    form.onchange = event => {
        if (event.target.name !== "choice") return;
        submit.disabled = false;
        estimate.disabled = !Number.isFinite(options[event.target.value].total);
        result.replaceChildren();
    };
    form.onsubmit = event => {
        event.preventDefault();
        if (submit.disabled) return;
        const selected = Number(form.elements.choice.value);
        const answer = checkTwoLapChoice(exercise, selected, estimate.value);
        if (!answer) {
            result.textContent = t("exercise.invalid");
            return;
        }
        const option = options[selected];
        submit.disabled = true;
        submit.hidden = true;
        for (const input of form.querySelectorAll("input")) input.disabled = true;
        form.querySelector("th[hidden]").hidden = false;
        form.querySelectorAll("tbody tr").forEach((row, i) => {
            const cell = row.lastElementChild;
            cell.hidden = false;
            cell.textContent = seconds(options[i].total);
            row.classList.toggle("exercise-best", Math.abs(options[i].total - minimumTime) < 1e-8);
        });
        let reason;
        if (!option.valid) reason = t(option.reason === "INSUFFICIENT_FUEL" ? "race.lowFuel" : "race.lowTyres");
        else if (!option.continuationFeasible) reason = t("lab.blocked");
        else reason = t(answer.optimal ? "exercise.optimal" : "exercise.slower");
        result.innerHTML = `
            <p><strong>${reason}</strong></p>
            ${answer.sumCorrect === null ? "" : `<p>${t(answer.sumCorrect ? "exercise.arithmetic" : "exercise.recalculate")}</p>`}
            <p>${t("exercise.minimum")} · ${seconds(minimumTime)}
                ${answer.loss === null ? "" : `<br>${t("exercise.regret")} · ${seconds(answer.loss)}`}</p>
            <p>${t("exercise.principle")}</p><small>${t("lab.round")}</small>
            <details><summary>${t("lab.formula")}</summary>
                <p>V(s) = minₐ [c(s, a) + V(s′)]</p><p>${t("exercise.terminal")}</p>
            </details>
            <button data-again>${t("exercise.retry")}</button>`;
        result.querySelector("[data-again]").onclick = () => twoLaps(host, race, index);
    };
    host.querySelector("[data-change]").onclick = () => twoLaps(host, race, (index + 1) % 3);
}

function memoExperiment(host, race, index) {
    const paths = memoPaths(race, index);
    if (!paths) return;
    host.innerHTML = `
        <div class="pre-race-grid">${paths.map((path, i) => `
            <section><h2>${t("lab.branch")} ${i ? "B" : "A"}</h2>${pathSummary(path)}
                <div class="memo-reading"></div>
            </section>`).join("")}</div>
        <p>${t("exercise.memoPrompt")}</p>
        <button data-reuse="yes">${t("exercise.reuse")}</button>
        <button data-reuse="no">${t("exercise.compute")}</button>
        <section role="status"></section>
        <button data-change>${t("exercise.change")}</button>`;
    const buttons = host.querySelectorAll("[data-reuse]");
    for (const button of buttons) {
        button.onclick = () => {
            const report = checkMemoPrediction(race, index, button.dataset.reuse === "yes");
            for (const item of buttons) {
                item.disabled = true;
                item.classList.toggle("selected", item === button);
            }
            host.querySelectorAll(".memo-reading").forEach((panel, i) => {
                const path = report.paths[i];
                panel.innerHTML = `<strong>${t(path.reused ? "exercise.cache" : "exercise.fresh")}</strong>
                    <p>${t("exercise.count")} · ${path.newStates}</p>
                    <p>${t("lab.future")} · ${seconds(path.minimumTime)}</p>
                    <p>${t("lab.total")} · ${seconds(path.bestTotalTime)}</p>`;
            });
            host.querySelector('[role="status"]').innerHTML = `
                <p><strong>${t(report.correct ? "lab.correct" : "lab.wrong")}</strong></p>
                <p>${t(report.paths[1].reused ? "exercise.same" : "exercise.different")}</p>
                <small>${t("exercise.countNote")}</small>`;
        };
    }
    host.querySelector("[data-change]").onclick = () => memoExperiment(host, race, 1 - index);
}

export function renderTrainingExperiments(host, race) {
    host.innerHTML = `<h2>${t("exercise.extra")}</h2><p>${t("exercise.sandbox")}</p>`;
    for (const [id, render] of [["step", twoLaps], ["memo", memoExperiment]]) {
        const panel = document.createElement("details");
        panel.className = "review-plan";
        panel.id = "exercise-" + id;
        panel.innerHTML = `<summary>${t("exercise." + id)}</summary><div></div>`;
        const body = panel.querySelector("div");
        panel.ontoggle = () => {
            if (panel.open && !body.childElementCount) render(body, race, 0);
        };
        host.append(panel);
    }
}
