import { asset } from "./teamShell.js";
import { renderTemperatureLab } from "./annealingTemperature.js";
import { audio } from "../core/audio.js";
import { t } from "../core/i18n.js";
import { learning } from "../core/learning.js";
import { navigateTo } from "../core/router.js";
import { createTutorialExperiment, inspectTutorialNeighbours,
    startTutorialSearch, continueTutorialSearch } from "../systems/annealingTutorial.js";
import { renderConfiguration, renderHistory } from "./setup.js";
import { guideDialog } from "./guideDialog.js";
import { seconds } from "./trainingFormat.js";

const scenario = "annealing";
const tr = (key, values) => t("anneal." + key, values);
const compact = ({ p, a, h }) => [p, a, h].map(value => Math.round(value * 100) + "%").join(" / ");
const difference = (value, baseline) => (value >= baseline ? "+" : "−") + seconds(Math.abs(value - baseline));

export function renderAnnealingTutorial() {
    const app = document.getElementById("app");
    let session;
    let options;
    let inspected;
    let first;
    let intro = !learning.hasSeen(scenario, "intro");
    learning.start(scenario);

    function start(local) {
        session = createTutorialExperiment(local);
        options = inspectTutorialNeighbours(session);
        inspected = new Set();
        first = null;
        shell();
        if (local) renderLocal();
        else renderComparison();
    }

    function shell() {
        app.innerHTML = `<section class="page-screen learning-setup learning-tutorial" style="--setup-art:url('${asset("environments/garage.webp")}')">
            <h1>${tr("title")}</h1>
            <p>${tr("isolated")}</p>
            <button id="leave-anneal">${t("setup.title")}</button>
            <button id="repeat-anneal">${t("training.repeat")}</button>
            <button id="local-anneal">${tr("localTitle")}</button>
            <button id="temperature-anneal">${tr("temperatureLab")}</button>
            <section id="anneal-experiment"></section>
        </section>`;
        app.querySelector("#leave-anneal").onclick = () => navigateTo("setup");
        app.querySelector("#repeat-anneal").onclick = () => { intro = true; start(false); };
        app.querySelector("#temperature-anneal").onclick = () => {
            app.querySelector(".guide-dialog [data-close]")?.click();
            renderTemperatureLab(panel());
        };
        app.querySelector("#local-anneal").onclick = () => start(true);
    }

    const panel = () => app.querySelector("#anneal-experiment");
    const card = (key, configuration, time) => renderConfiguration(t(key), configuration, time, seconds);
    const origin = () => card("anneal.origin", session.car.configuration, session.initialTime);
    function optionsMarkup() {
        const labels = { p: "setup.power", a: "setup.aero", h: "setup.suspension" };
        return options.map(({ configuration }, i) => {
            const axis = Object.keys(labels).find(key => configuration[key] !== session.car.configuration[key]);
            const shift = configuration[axis] > session.car.configuration[axis] ? "+10" : "−10";
            return `<option value="${i}">${t(labels[axis])} ${shift} · ${compact(configuration)}</option>`;
        }).join("");
    }

    function renderComparison() {
        const host = panel();
        host.innerHTML = `<h2>${tr("firstTitle")}</h2>${origin()}
            <form id="anneal-compare">
                <label>${tr("pick")} <select name="candidate">${optionsMarkup()}</select></label>
                <label>${tr("prediction")} <select name="prediction" required>
                    <option value=""></option>
                    <option value="better">${tr("better")}</option>
                    <option value="same">${tr("same")}</option>
                    <option value="worse">${tr("worse")}</option>
                </select></label>
                <button>${t("lab.check")}</button>
            </form><div role="status" id="anneal-observation"></div>`;
        const form = host.querySelector("form");
        const observation = host.querySelector("#anneal-observation");
        form.onchange = () => observation.replaceChildren();
        form.onsubmit = event => {
            event.preventDefault();
            audio.play("experiment");
            const { configuration, time } = options[Number(form.elements.candidate.value)];
            const delta = time - session.initialTime;
            const actual = Math.abs(delta) < 1e-8 ? "same" : delta < 0 ? "better" : "worse";
            const axis = ["p", "a", "h"].find(key => configuration[key] !== session.car.configuration[key]);
            const direction = configuration[axis] > session.car.configuration[axis] ? "increase" : "decrease";
            observation.innerHTML = `<p><strong>${compact(configuration)} · ${seconds(time)} · ${difference(time, session.initialTime)}</strong></p>
                <p>${t(form.elements.prediction.value === actual ? "lab.correct" : "lab.wrong")}</p>
                <p>${tr("change", { parameter: t({p:"setup.power", a:"setup.aero", h:"setup.suspension"}[axis]), direction: tr(direction), before: compact(session.car.configuration), after: compact(configuration), start: seconds(session.initialTime), finish: seconds(time), result: tr(actual) })}</p>
                <p>${tr("effect" + axis.toUpperCase())} ${form.elements.prediction.value !== actual ? tr("unexpected") : ""}</p>
                <p>${tr("neighbourExplanation")}</p><button class="primary-button" id="next-local">${tr("localTitle")} →</button>`;
            observation.querySelector("button").onclick = () => start(true);
            learning.markSeen(scenario, "comparison");
        };
        if (intro) {
            intro = false;
            learning.markSeen(scenario, "intro");
            guideDialog(app, [["annealIntro", "#anneal-compare"]]);
        }
    }

    function renderLocal() {
        const host = panel();
        host.innerHTML = `<h2>${tr("localTitle")}</h2><p>${tr("localStart")}</p>${origin()}
            <div id="neighbour-choices">${options.map(({ configuration }, i) =>
                `<button data-neighbour="${i}">${compact(configuration)}</button>`).join("")}</div>
            <button id="all-neighbours">${tr("all")}</button>
            <ul id="neighbour-results" aria-live="polite"></ul>
            <form id="local-hypothesis" hidden>
                <label>${tr("globalQuestion")} <select name="answer" required>
                    <option value=""></option><option value="yes">${tr("yes")}</option><option value="no">${tr("no")}</option>
                </select></label>
                <button>${t("lab.check")}</button>
            </form><div id="local-feedback" role="status"></div>`;
        const reveal = () => {
            host.querySelector("#neighbour-results").innerHTML = [...inspected].map(i => {
                const { configuration, time } = options[i];
                return `<li>${compact(configuration)} · ${seconds(time)} · ${difference(time, session.initialTime)}</li>`;
            }).join("");
            host.querySelector("form").hidden = inspected.size !== options.length;
        };
        for (const button of host.querySelectorAll("[data-neighbour]")) {
            button.onclick = () => { inspected.add(Number(button.dataset.neighbour)); reveal(); };
        }
        host.querySelector("#all-neighbours").onclick = () => {
            options.forEach((_, i) => inspected.add(i));
            reveal();
        };
        host.querySelector("form").onsubmit = event => {
            event.preventDefault();
            const feedback = host.querySelector("#local-feedback");
            feedback.innerHTML = `<p>${t(event.target.elements.answer.value === "no" ? "lab.correct" : "lab.wrong")} · ${tr("localMeaning")}</p>
                <button class="primary-button" id="first-anneal">${tr("runOne")} →</button>`;
            feedback.querySelector("button").onclick = () => {
                first = startTutorialSearch(session);
                renderSearch();
            };
        };
    }

    function renderSearch() {
        const host = panel();
        host.innerHTML = `<h2>${tr("search")}</h2>
            <div class="pre-race-grid">
                ${card("setup.current", session.currentConfiguration, session.currentTime)}
                ${card("setup.best", session.bestConfiguration, session.bestTime)}
            </div>
            <p>${tr("bestChange")} · ${difference(session.bestTime, session.initialTime)}</p>
            <p>${t("setup.iterations")} · ${session.iteration} · ${t("setup.resources")} · ${session.resources}</p>
            <button class="primary-button" id="continue-anneal" ${session.iteration >= 30 ? "hidden" : ""}>${tr("continue")} →</button>
            <p>${tr(session.bestTime < session.initialTime ? "escaped" : "retained")}</p>
            <details ${session.iteration === 1 ? "open" : ""}><summary>${tr("firstStep")}</summary>
                <p>${tr("previous")} · ${compact(first.configurationBefore)} · ${seconds(first.currentTimeBefore)}</p>
                <p>${t("setup.candidate")} · ${compact(first.candidate)} · ${seconds(first.candidateTime)} · ${difference(first.candidateTime, first.currentTimeBefore)}</p>
                <p>${t("setup.probability")} · ${(first.probability * 100).toLocaleString(document.documentElement.lang, {maximumFractionDigits: 3})}%
                    · ${t(first.accepted ? "setup.accepted" : "setup.rejected")}</p>
            </details>
            <details><summary>${t("setup.history")}</summary><div class="setup-history">${renderHistory(session, session.history.length)}</div></details>`;
        host.querySelector("#continue-anneal").onclick = () => {
            if (continueTutorialSearch(session)) renderSearch();
        };
        if (session.iteration >= 30) {
            learning.complete(scenario);
            const next = document.createElement("button");
            next.textContent = tr("temperatureLab");
            next.onclick = () => renderTemperatureLab(host);
            host.append(next);
        }
    }

    start(false);
}
