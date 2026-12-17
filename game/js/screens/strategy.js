import { RACE_STATUS, RACE_TYPE } from "../systems/race.js";
import { RACE_SETTINGS } from "../data/settings.js";
import { getLanguage, t } from "../core/i18n.js";
import { renderComparison } from "./strategyComparison.js";
import { simulateLap } from "../optimization/model.js";

import {
    evaluateStrategyAction
} from "../systems/strategy.js";

function formatSeconds(value) {

    if (!Number.isFinite(value)) {
        return "—";
    }

    return value.toLocaleString(getLanguage(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + t("preRace.seconds");
}

const reasonMessages = {
    INSUFFICIENT_FUEL: "race.lowFuel",
    INSUFFICIENT_TYRES: "race.lowTyres",
    RACE_FINISHED: "lab.finish",
    INVALID_ACTION: "lab.invalid"
};

export function openStrategyLab(race, historicalAction = null, onClose) {

    if (race.status !== RACE_STATUS.DECISION) {
        return;
    }

    const previous = document.getElementById("strategy-lab");
    if (previous?.open) return;
    // The browser queues the close event. A new visit can happen before it fires.
    previous?.remove();

    const initialState = {
        lap: race.lap,
        fuel: race.fuel,
        tyres: race.tyres
    };

    let path = [];
    let experiments = [];
    let errorMessage = "";
    const training = race.type === RACE_TYPE.TRAINING;
    const officialForecast = !training && historicalAction === null;
    const elapsed = training || historicalAction ? race.totalTime : 0;

    const dialog = document.createElement("dialog");

    dialog.id = "strategy-lab";
    dialog.setAttribute("aria-label", t("race.lab"));
    dialog.className = "strategy-lab";

    document.body.appendChild(dialog);

    function getCurrentState() {

        if (path.length === 0) {
            return initialState;
        }

        return path[path.length - 1].nextState;
    }

    function getSimulatedTime() {

        return path.reduce(function (total, entry) {
            return total + entry.lapTime;
        }, 0);
    }
    function renderForecast() {

        if (path.length === 0) {
            return `
                <p class="muted">
                    ${t("lab.explore")}
                </p>
            `;
        }

        const last = path[path.length - 1];

        if (officialForecast) return `<div class="strategy-metrics"><div>
            <span class="muted">${t("lab.selectedTime")}</span>
            <strong>${formatSeconds(getSimulatedTime())}</strong></div></div>
            <p class="muted">${t("lab.noOptimalForecast")}</p>`;

        if (!last.continuationFeasible) {

            return `
                <p class="race-warning">
                    ${t("lab.noPath")}
                </p>
            `;
        }

        const forecast =
            elapsed + getSimulatedTime() + last.remainingTime;

        return `
            <div class="strategy-metrics">

                <div>
                    <span class="muted">${t("lab.simulated")}</span>
                    <strong>
                        ${formatSeconds(getSimulatedTime())}
                    </strong>
                </div>

                <div>
                    <span class="muted">${t("lab.future")}</span>
                    <strong>
                        ${formatSeconds(last.remainingTime)}
                    </strong>
                </div>

                <div>
                    <span class="muted">${t(training ? "lab.total" : "lab.minimum")}</span>
                    <strong>
                        ${formatSeconds(forecast)}
                    </strong>
                </div>

            </div>
        `;
    }
        function renderPath() {

        if (path.length === 0) {
            return `<p class="muted">${t("lab.empty")}</p>`;
        }

        return path.map(function (entry, index) {

            return `
                <div class="strategy-history-row">

                    <span>
                        ${t("race.lap")} ${entry.nextState.lap - 1}
                    </span>

                    <strong>
                        ${t("mode." + entry.action.mode)}
                    </strong>

                    <span>
                        ${entry.action.pitStop ? t("preRace.pit") : "—"}
                    </span>

                    <span>
                        ${formatSeconds(entry.lapTime)}
                    </span>

                    ${officialForecast ? `<span>${t("race.fuel")} ${entry.nextState.fuel} · ${t("race.tyres")} ${entry.nextState.tyres}%</span>` : ""}

                </div>
            `;

        }).join("");
    }

    function renderExperiments() {

        if (experiments.length === 0) {
            return "";
        }

        return `
            <div class="strategy-section">

                <p class="eyebrow">${t("lab.recent")}</p>

                ${experiments.map(function (entry) {
                    return `
                        <div class="strategy-experiment">
                            <span>${entry.label}</span>

                            <strong>
                                ${Number.isFinite(entry.forecast)
                                    ? formatSeconds(entry.forecast)
                                    : t("review.impossible")}
                            </strong>
                        </div>
                    `;
                }).join("")}

            </div>
        `;
    }
    function renderNavigation() {
        return `<div class="strategy-navigation">
            <button id="strategy-back" ${path.length === 0 ? "disabled" : ""}>${t("common.back")}</button>
            <button id="strategy-reset" ${path.length === 0 ? "disabled" : ""}>${t("lab.reset")}</button>
        </div>`;
    }
    function render() {

        const state = getCurrentState();

        const isFinished = state.lap > race.track.laps;

        dialog.innerHTML = `

            <header class="strategy-header">

                <div>
                    <p class="eyebrow">${t("lab.heading")}</p>
                    <h2>${t("race.lab")}</h2>
                </div>

                <button id="strategy-close">
                    ${t("common.close")}
                </button>

            </header>

            ${training ? `<button id="compare-actions">${t("lab.back")}</button>` : ""}
            <p class="muted">
                ${t(officialForecast ? "lab.officialSandbox" : "lab.sandbox")}
                ${training || historicalAction ? t("lab.elapsed") + " " + formatSeconds(elapsed) : ""}
                ${historicalAction && !training ? `<p>${t("review.original")} · ${t("mode." + historicalAction.mode)}${historicalAction.pitStop ? " + " + t("preRace.pit") : ""}</p>` : ""}
            </p>

            <div class="strategy-metrics">

                <div>
                    <span class="muted">${t("race.lap")}</span>
                    <strong>
                        ${isFinished
                            ? t("lab.finish")
                            : state.lap + " / " + race.track.laps}
                    </strong>
                </div>

                <div>
                    <span class="muted">${t("race.fuel")}</span>
                    <strong>${state.fuel}</strong>
                </div>

                <div>
                    <span class="muted">${t("race.tyres")}</span>
                    <strong>${state.tyres}%</strong>
                </div>

            </div>

            <div class="strategy-section">

                <p class="eyebrow">${t("lab.nextAction")}</p>

                <label class="strategy-pit">
                    <input
                        type="checkbox"
                        id="strategy-pit"
                        ${isFinished || (officialForecast && path.length >= 2) ? "disabled" : ""}
                    >
                    ${t("preRace.pit")} (+${RACE_SETTINGS.pitStopTime} ${t("preRace.seconds")})
                </label>

                <div class="mode-buttons">

                    ${["ATTACK", "BALANCED", "SAVE"]
                        .map(function (mode) {
                            return `
                                <button
                                    data-strategy-mode="${mode}"
                                    ${isFinished || (officialForecast && path.length >= 2) ? "disabled" : ""}
                                >
                                    ${t("mode." + mode)}
                                </button>
                            `;
                        }).join("")}

                </div>

                ${officialForecast && path.length >= 2 && !isFinished ? `<p>${t("lab.twoLapLimit")}</p>` : ""}

                ${officialForecast ? renderNavigation() : ""}

                ${errorMessage
                    ? `<p class="race-warning">${errorMessage}</p>`
                    : ""}

            </div>

            <div class="strategy-section">

                <p class="eyebrow">${t("lab.forecast")}</p>

                ${renderForecast()}

            </div>

            <div class="strategy-section">

                <p class="eyebrow">${t("lab.path")}</p>

                ${renderPath()}

                ${officialForecast ? "" : renderNavigation()}

            </div>

            ${renderExperiments()}
        `;

        bindControls();
    }

    function explore(mode) {

        if (officialForecast && path.length >= 2) return;

        const state = getCurrentState();

        const action = {
            mode: mode,

            pitStop: document
                .getElementById("strategy-pit")
                .checked
        };

        const result = (officialForecast ? simulateLap : evaluateStrategyAction)(
            state,
            action,
            race.car,
            race.track
        );

        if (!result.valid) {

            errorMessage = t(reasonMessages[result.reason] ?? "lab.invalid");

            render();

            return;
        }

        errorMessage = "";

        path.push(officialForecast ? { ...result, action: { ...action } } : result);

        experiments.unshift({

            label: path.map(function (entry) {

                return t("mode." + entry.action.mode)
                    + (entry.action.pitStop ? " + " + t("preRace.pit") : "");

            }).join(" → "),

            forecast: officialForecast ? getSimulatedTime() :
                elapsed + getSimulatedTime() + result.remainingTime
        });

        experiments = experiments.slice(0, 3);

        render();
    }

    function bindControls() {
        if (training) {
            dialog.querySelector("#compare-actions").onclick = () => renderComparison(dialog, race, render, historicalAction);
        }

        for (const button of dialog.querySelectorAll(
            "[data-strategy-mode]"
        )) {

            button.addEventListener("click", function () {

                explore(button.dataset.strategyMode);
            });
        }

        dialog.querySelector("#strategy-back")
            .addEventListener("click", function () {

                path.pop();

                errorMessage = "";

                render();
            });

        dialog.querySelector("#strategy-reset")
            .addEventListener("click", function () {

                path = [];

                errorMessage = "";

                render();
            });

        dialog.querySelector("#strategy-close")
            .addEventListener("click", function () {

                dialog.close();
            });
    }

    dialog.addEventListener("close", function () {

        dialog.remove();
        onClose?.();

    }, { once: true });

    if (training) renderComparison(dialog, race, render, historicalAction);
    else render();
    dialog.showModal();
}
