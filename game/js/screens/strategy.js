import { RACE_STATUS } from "../systems/race.js";

import {
    evaluateStrategyAction
} from "../systems/strategy.js";

function formatSeconds(value) {

    if (!Number.isFinite(value)) {
        return "—";
    }

    return value.toFixed(2) + " s";
}

const reasonMessages = {
    INSUFFICIENT_FUEL: "Not enough fuel for this lap.",
    INSUFFICIENT_TYRES: "Tyres cannot withstand this lap.",
    RACE_FINISHED: "The simulated race is complete.",
    INVALID_ACTION: "Invalid action."
};

export function openStrategyLab(race) {

    if (race.status !== RACE_STATUS.DECISION) {
        return;
    }

    if (document.getElementById("strategy-lab")) {
        return;
    }

    const initialState = {
        lap: race.lap,
        fuel: race.fuel,
        tyres: race.tyres
    };

    let path = [];
    let experiments = [];
    let errorMessage = "";

    const dialog = document.createElement("dialog");

    dialog.id = "strategy-lab";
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
                    Select an action to explore its consequences.
                </p>
            `;
        }

        const last = path[path.length - 1];

        if (!last.continuationFeasible) {

            return `
                <p class="race-warning">
                    No feasible way to finish the race
                    from this state.
                </p>
            `;
        }

        const forecast =
            getSimulatedTime() + last.remainingTime;

        return `
            <div class="strategy-metrics">

                <div>
                    <span class="muted">SIMULATED TIME</span>
                    <strong>
                        ${formatSeconds(getSimulatedTime())}
                    </strong>
                </div>

                <div>
                    <span class="muted">BEST REMAINING TIME</span>
                    <strong>
                        ${formatSeconds(last.remainingTime)}
                    </strong>
                </div>

                <div>
                    <span class="muted">PROJECTED MINIMUM</span>
                    <strong>
                        ${formatSeconds(forecast)}
                    </strong>
                </div>

            </div>
        `;
    }
        function renderPath() {

        if (path.length === 0) {
            return `<p class="muted">No simulated laps</p>`;
        }

        return path.map(function (entry, index) {

            return `
                <div class="strategy-history-row">

                    <span>
                        LAP ${entry.nextState.lap - 1}
                    </span>

                    <strong>
                        ${entry.action.mode}
                    </strong>

                    <span>
                        ${entry.action.pitStop ? "PIT" : "—"}
                    </span>

                    <span>
                        ${formatSeconds(entry.lapTime)}
                    </span>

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

                <p class="eyebrow">RECENT EXPERIMENTS</p>

                ${experiments.map(function (entry) {
                    return `
                        <div class="strategy-experiment">
                            <span>${entry.label}</span>

                            <strong>
                                ${Number.isFinite(entry.forecast)
                                    ? formatSeconds(entry.forecast)
                                    : "DNF"}
                            </strong>
                        </div>
                    `;
                }).join("")}

            </div>
        `;
    }
        function render() {

        const state = getCurrentState();

        const isFinished = state.lap > race.track.laps;

        dialog.innerHTML = `

            <header class="strategy-header">

                <div>
                    <p class="eyebrow">RACE STRATEGY</p>
                    <h2>Strategy Lab</h2>
                </div>

                <button id="strategy-close">
                    CLOSE
                </button>

            </header>

            <p class="muted">
                Explore possible decisions without affecting
                your actual race.
            </p>

            <div class="strategy-metrics">

                <div>
                    <span class="muted">LAP</span>
                    <strong>
                        ${isFinished
                            ? "FINISH"
                            : state.lap + " / " + race.track.laps}
                    </strong>
                </div>

                <div>
                    <span class="muted">FUEL</span>
                    <strong>${state.fuel}</strong>
                </div>

                <div>
                    <span class="muted">TYRES</span>
                    <strong>${state.tyres}%</strong>
                </div>

            </div>

            <div class="strategy-section">

                <p class="eyebrow">EXPLORE NEXT ACTION</p>

                <label class="strategy-pit">
                    <input
                        type="checkbox"
                        id="strategy-pit"
                        ${isFinished ? "disabled" : ""}
                    >
                    Pit stop (+20 s)
                </label>

                <div class="mode-buttons">

                    ${["ATTACK", "BALANCED", "SAVE"]
                        .map(function (mode) {
                            return `
                                <button
                                    data-strategy-mode="${mode}"
                                    ${isFinished ? "disabled" : ""}
                                >
                                    ${mode}
                                </button>
                            `;
                        }).join("")}

                </div>

                ${errorMessage
                    ? `<p class="race-warning">${errorMessage}</p>`
                    : ""}

            </div>

            <div class="strategy-section">

                <p class="eyebrow">RACE FORECAST</p>

                ${renderForecast()}

            </div>

            <div class="strategy-section">

                <p class="eyebrow">SIMULATED PATH</p>

                ${renderPath()}

                <div class="strategy-navigation">

                    <button
                        id="strategy-back"
                        ${path.length === 0 ? "disabled" : ""}
                    >
                        ← BACK
                    </button>

                    <button
                        id="strategy-reset"
                        ${path.length === 0 ? "disabled" : ""}
                    >
                        RESET PATH
                    </button>

                </div>

            </div>

            ${renderExperiments()}
        `;

        bindControls();
    }

        function explore(mode) {

        const state = getCurrentState();

        const action = {
            mode: mode,

            pitStop: document
                .getElementById("strategy-pit")
                .checked
        };

        const result = evaluateStrategyAction(
            state,
            action,
            race.car,
            race.track
        );

        if (!result.valid) {

            errorMessage =
                reasonMessages[result.reason]
                || "Action is not available.";

            render();

            return;
        }

        errorMessage = "";

        path.push(result);

        experiments.unshift({

            label: path.map(function (entry) {

                return entry.action.mode
                    + (entry.action.pitStop ? " + PIT" : "");

            }).join(" → "),

            forecast:
                getSimulatedTime() + result.remainingTime
        });

        experiments = experiments.slice(0, 3);

        render();
    }

    function bindControls() {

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

    }, { once: true });

    render();

    dialog.showModal();
}