import { t, getLanguage } from "../core/i18n.js";
import { audio } from "../core/audio.js";
import { learning } from "../core/learning.js";
import { createTutorialExperiment, temperatureExperiment } from "../systems/annealingTutorial.js";
import { runSetupAction, SETUP_ACTIONS, SETUP_SETTINGS, canRunSetupAction } from "../systems/setup.js";
import { seconds } from "./trainingFormat.js";

import { ANNEALING_SETTINGS } from "../optimization/annealing.js";

const tr = (key, values) => t("anneal." + key, values);
const number = (value, digits = 3) => value.toLocaleString(getLanguage(), {
    minimumFractionDigits: digits, maximumFractionDigits: digits
});
const config = c => [c.p, c.a, c.h].map(v => number(v, 1)).join(" / ");
const select = (name, keys) => `<select name="${name}" required><option value=""></option>
    ${keys.map(key => `<option value="${key}">${tr(key)}</option>`).join("")}</select>`;

export function renderTemperatureLab(host) {
    host.innerHTML = `<h2>${tr("temperatureLab")}</h2><p>${tr("sameDraw")}</p>
        ${["contrast", "control", "independent"].map(id => `<button data-thermal="${id}">${tr(id)}</button>`).join("")}
        <div id="thermal-experiment"></div><details><summary>${tr("controls")}</summary><div id="thermal-controls"></div></details>`;
    const experiment = host.querySelector("#thermal-experiment");
    function question(kind) {
        const practice = kind === "independent";
        const [cold, warm] = temperatureExperiment(kind);
        const outcomes = [["neither", false, false], ["warm", false, true], ["both", true, true], ["cold", true, false]];
        experiment.innerHTML = `<p>${t("setup.candidate")} · ${config(cold.candidate)} · +${seconds(cold.delta)}</p>
            <p>${t("setup.temperature")} · ${number(cold.temperature)} / ${number(warm.temperature)}</p>
            <form id="thermal-prediction">
                ${practice ? `<label>${tr("higherOdds")} ${select("odds", ["cold", "warm"])}</label>
                    <label>${tr("currentQuestion")} ${select("current", ["keeps", "changes"])}</label>
                    <label>${tr("bestQuestion")} ${select("best", ["keeps", "changes"])}</label>`
                    : `<label>${tr("whichAccepts")} ${select("outcome", outcomes.map(([key]) => key))}</label>`}
                <button>${t("lab.check")}</button>
            </form><div id="thermal-result" aria-live="polite"></div>`;
        const form = experiment.querySelector("form");
        const result = experiment.querySelector("#thermal-result");
        form.onchange = () => result.replaceChildren();
        form.onsubmit = event => {
            event.preventDefault();
            audio.play("experiment");
            const fields = form.elements;
            const correct = practice
                ? fields.odds.value === "warm" && fields.current.value === "changes" && fields.best.value === "keeps"
                : outcomes.some(([key, a, b]) => fields.outcome.value === key && a === cold.accepted && b === warm.accepted);
            result.innerHTML = `<p><strong>${t(correct ? "lab.correct" : "lab.wrong")}</strong></p>
                <p>${tr("draw")} · ${number(cold.randomDraw, 6)}</p>
                <div class="pre-race-grid">${[cold,warm].map(branch => `<section class="thermal-branch">
                    <h3>T = ${number(branch.temperature)}</h3>
                    <p>${t("setup.probability")} · ${number(branch.probability * 100)}% · ${t(branch.accepted ? "setup.accepted" : "setup.rejected")}</p>
                    <progress value="${branch.probability}" max="1" aria-label="${t("setup.probability")}"></progress>
                    <p>${t("setup.current")} · ${config(branch.currentConfiguration)} · ${seconds(branch.currentTime)}</p>
                    <p>${t("setup.best")} · ${config(branch.bestConfiguration)} · ${seconds(branch.bestTime)}</p>
                </section>`).join("")}</div><p>${tr("probabilityMeaning")}</p>
                ${practice ? `<p>${tr("practiceAnswer")}</p>` : ""}
                <details><summary>${t("lab.formula")}</summary><p>P = exp(−Δ / T)</p></details>`;
            if (practice) learning.markSeen("annealing", "temperaturePractice");
        };
    }
    for (const button of host.querySelectorAll("[data-thermal]")) button.onclick = () => question(button.dataset.thermal);
    question("contrast");

    const panel = host.querySelector("#thermal-controls");
    let session = createTutorialExperiment();
    function controls(change = "") {
        panel.innerHTML = `<p>${t("setup.temperature")} · ${number(session.temperature)} · ${t("setup.resources")} ${session.resources}</p>
            <p role="status">${change}</p>
            ${Object.entries(SETUP_ACTIONS).map(([action, settings]) => `<div>
                <button data-thermal-action="${action}" ${canRunSetupAction(session, action) ? "" : "disabled"}>${t("setup." + action.toLowerCase())} (${settings.cost})</button>
                <small>${tr(action.toLowerCase(), { iterations: settings.iterations, step: settings.maxStep, rate: settings.coolingRate, heat: SETUP_SETTINGS.reheatAmount, cap: ANNEALING_SETTINGS.initialTemperature })}</small>
            </div>`).join("")}<button id="reset-thermal">${t("training.repeat")}</button>`;
        for (const button of panel.querySelectorAll("[data-thermal-action]")) button.onclick = () => {
            const before = session.temperature;
            if (runSetupAction(session, button.dataset.thermalAction)) controls(`${number(before)} → ${number(session.temperature)}`);
        };
        panel.querySelector("#reset-thermal").onclick = () => { session = createTutorialExperiment(); controls(); };
    }
    controls();
}
