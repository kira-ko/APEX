import { copy } from "./playtestLocales.js";
import { getLanguage, setLanguage } from "../game/js/core/i18n.js";
import { createTrainingSession } from "../game/js/systems/training.js";
import { evaluateStrategyAction } from "../game/js/systems/strategy.js";
import { simulateLap } from "../game/js/optimization/model.js";
import { actionText, seconds } from "../game/js/screens/trainingFormat.js";

// Only this document runs with a fresh, disposable player profile.
const profile = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => profile.get(key) ?? null,
    setItem: (key, value) => profile.set(key, String(value)),
    removeItem: key => profile.delete(key)
} });

const study = document.querySelector("#study");
const app = document.querySelector("#app");
const report = { version: "07.1.10", answers: {}, events: [] };
let started;

function form(title, fields, submit, next, intro = "") {
    const words = copy[getLanguage()];
    study.innerHTML = `<h1>${words[title]}</h1>${intro}<form>
        ${fields.map(key => `<label>${words[key]}<textarea required rows="3" name="${key}"></textarea></label>`).join("")}
        <button>${words[submit]}</button></form>`;
    study.querySelector("form").onsubmit = event => {
        event.preventDefault();
        Object.assign(report.answers, Object.fromEntries(new FormData(event.target)));
        next();
    };
    window.scrollTo(0, 0);
}

function welcome(lang) {
    const answers = [...study.querySelectorAll("textarea")].map(field => field.value);
    setLanguage(lang);
    const words = copy[lang];
    form("title", ["experience", "baseline"], "start", run,
        `<button id="language">${lang === "ru" ? "English" : "Русский"}</button>
         <p>${words.privacy}</p><p>${words.task}</p>`);
    study.querySelectorAll("textarea").forEach((field, i) => field.value = answers[i] ?? "");
    study.querySelector("#language").onclick = () => welcome(lang === "ru" ? "en" : "ru");
}

function record(event) {
    const button = event.target.closest("button");
    if (!button) return;
    const entry = { ms: Math.round(performance.now() - started), language: getLanguage() };
    if (button.matches("[data-reuse]")) entry.reuse = button.dataset.reuse;
    else if (button.matches("#exercise-step button[type=submit]")) {
        entry.choice = app.querySelector('[name="choice"]:checked')?.value;
    } else if (["start-button", "guided", "direct", "testing", "try-step", "training-button", "start-testing", "leave-testing",
        "strategy-button", "check-prediction", "review-lab", "retry-decision",
        "repeat-testing", "continue-button"].includes(button.id)) {
        entry.action = button.id;
        if (button.id === "continue-button") {
            entry.mode = app.querySelector("[data-mode].selected")?.dataset.mode;
            entry.pitStop = !!app.querySelector("#pit-button.selected");
        }
        if (button.id === "check-prediction") {
            entry.prediction = app.querySelector('[name="prediction"]:checked')?.value;
        }
    } else return;
    report.events.push(entry);
}

async function run() {
    report.startLanguage = getLanguage();
    started = performance.now();
    app.hidden = false;
    app.after(study);
    study.innerHTML = '<button id="questions"></button>';
    const questions = study.querySelector("button");
    const update = () => questions.textContent = copy[getLanguage()].finish;
    update();
    const observer = new MutationObserver(update);
    observer.observe(app, { childList: true });
    app.addEventListener("click", record, true);
    questions.onclick = () => {
        report.durationMs = Math.round(performance.now() - started);
        report.endLanguage = getLanguage();
        observer.disconnect();
        app.removeEventListener("click", record, true);
        app.hidden = true;
        form("after", ["explain", "state", "failure"], "transfer", transfer);
    };
    await import("../game/js/main.js");
}

function transfer() {
    const { initialState, car, track } = createTrainingSession().race.conditions;
    let state = initialState;
    for (const mode of ["BALANCED", "BALANCED", "ATTACK"]) {
        state = simulateLap(state, { mode, pitStop: false }, car, track).nextState;
    }
    const rows = ["ATTACK", "BALANCED", "SAVE"].map(mode => {
        const action = { mode, pitStop: false };
        const { lapTime, remainingTime } = evaluateStrategyAction(state, action, car, track);
        return `<tr><th>${actionText(action)}</th><td>${seconds(lapTime)}</td><td>${seconds(remainingTime)}</td></tr>`;
    });
    const words = copy[getLanguage()];
    form("transfer", ["problem", "memo", "help"], "save", download,
        `<table><thead><tr><th></th><th>${words.current}</th><th>${words.future}</th></tr></thead>
         <tbody>${rows.join("")}</tbody></table>`);
}

function download() {
    const words = copy[getLanguage()];
    study.innerHTML = `<p>${words.done}</p><a download="apex-playtest.json">${words.download}</a>`;
    study.querySelector("a").href = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], { type: "application/json" })
    );
}

welcome("ru");
