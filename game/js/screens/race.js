import { gameState } from "../core/state.js";
import { autosave } from "./saveNotice.js";
import { completeSeasonRace, getRoundResult, suspendSeasonRace } from "../systems/season.js";
import { renderAwards } from "./awards.js";
import { t } from "../core/i18n.js";
import { navigateTo } from "../core/router.js";
import {
    drawTrack,
    stopTrackAnimation,
    animateRaceLap
} from "../rendering/track.js";

import {
    getCarsAtTime
} from "../systems/timeline.js";

import {
    RACE_STATUS,
    selectDrivingMode,
    togglePitStop,
    executeLap,
    completeLap,
    getAvailableActions,
    getRaceStandings
} from "../systems/race.js";

import { openStrategyLab } from "./strategy.js";

import {
    renderRaceAnalysis
} from "./raceAnalysis.js";

function formatTime(seconds) {
    const totalMilliseconds = Math.round(seconds * 1000);

    const minutes = Math.floor(totalMilliseconds / 60000);

    const remainingMilliseconds = totalMilliseconds % 60000;

    const remainingSeconds = remainingMilliseconds / 1000;

    return String(minutes).padStart(2, "0")
        + ":"
        + remainingSeconds.toFixed(3).padStart(6, "0");
}

function renderLastLap(race) {
    if (race.actionHistory.length === 0) {
        return `
            <p class="muted">No completed laps</p>
        `;
    }

    const lastLap =
        race.actionHistory[race.actionHistory.length - 1];

    return `
        <div class="last-lap-data">
            <span>LAP ${lastLap.lap}</span>

            <strong>${formatTime(lastLap.lapTime)}</strong>

            <span>${lastLap.action.mode}</span>

            <span>FUEL −${lastLap.fuelConsumption}</span>

            <span>TYRES −${lastLap.tyreWear}%</span>

            <span>
                ${lastLap.action.pitStop ? "PIT STOP" : ""}
            </span>
        </div>
    `;
}

function renderDrivingModes(race) {
    const modes = ["ATTACK", "BALANCED", "SAVE"];

    return modes.map(function (mode) {
        const isSelected =
            race.selectedAction.mode === mode;

        return `
            <button
                class="mode-button ${isSelected ? "selected" : ""}"
                data-mode="${mode}"
                ${race.status !== RACE_STATUS.DECISION ? "disabled" : ""}
            >
                ${mode}
            </button>
        `;
    }).join("");
}

function renderActionWarning(race) {
    if (race.status !== RACE_STATUS.DECISION) {
        return "";
    }

    const availableActions = getAvailableActions(race);

    const selected = availableActions.find(function (action) {
        return action.mode === race.selectedAction.mode
            && action.pitStop === race.selectedAction.pitStop;
    });

    if (selected && selected.valid) {
        return "";
    }

    if (selected && selected.reason === "INSUFFICIENT_FUEL") {
        return `
            <p class="race-warning">
                Insufficient fuel for this driving mode.
            </p>
        `;
    }

    if (selected && selected.reason === "INSUFFICIENT_TYRES") {
        return `
            <p class="race-warning">
                Tyres cannot withstand this lap.
            </p>
        `;
    }

    return "";
}

function renderStandings(race) {
    const standings = getRaceStandings(race);

    return `
        <div class="standings">

            </p><p class="eyebrow">
                ${race.status === RACE_STATUS.FINISHED
                    || race.status === RACE_STATUS.DNF
                    ? "FINAL STANDINGS"
                    : "LIVE STANDINGS"}
            </p>

            ${standings.map(function (entry) {
                let gapText = "—";

                if (entry.status === "DNF") {
                    gapText = "DNF";
                } else if (entry.position === 1) {
                    gapText = "LEADER";
                } else if (entry.gap !== null) {
                    gapText = "+" + entry.gap.toFixed(3);
                }

                return `
                    <div class="standing-row
                        ${entry.isPlayer ? "player-row" : ""}">

                        <span>P${entry.position}</span>

                        <span
                            class="team-marker"
                            style="background: ${entry.color}"
                        ></span>

                        <strong>${entry.name}</strong>

                        <span class="standing-gap">
                            ${gapText}
                        </span>

                    </div>
                `;
            }).join("")}

        </div>
    `;
}

function renderTrackPreview(race) {
    const canvas =
        document.getElementById("race-canvas");

    const cars = getCarsAtTime(
        race,
        gameState.team,
        race.totalTime
    );

    drawTrack(canvas, cars);
}

export function renderRace() {
    const app = document.getElementById("app");

    const race = gameState.race;

    if (!race || race.status === RACE_STATUS.SUSPENDED) {
        navigateTo("hq");
        return;
    }

    if (
        race.status === RACE_STATUS.FINISHED
        || race.status === RACE_STATUS.DNF
    ) {
        renderRaceEnd(race);
        return;
    }

    const isDecision =
        race.status === RACE_STATUS.DECISION;

    app.innerHTML = `
        <section class="race-screen">

            <header class="race-header">
                <p class="eyebrow">APEX / RACE CONTROL</p>
                <span>${race.track.name}</span>
                <button id="exit-race" ${isDecision ? "" : "disabled"}>
                    ${t("preRace.exit")}
                </button>
            </header>

            <div class="race-heading">
                <h1>
                    LAP ${String(race.lap).padStart(2, "0")}
                    / ${String(race.track.laps).padStart(2, "0")}
                </h1>

                <p class="race-phase ${isDecision ? "paused" : "running"}">
                    ${isDecision
                        ? "PAUSED / STRATEGY DECISION"
                        : "LIVE / RACE IN PROGRESS"}
                </p>
            </div>

            <div class="race-telemetry">

                <div class="telemetry-item">
                    <span class="muted">FUEL</span>

                    <strong>${race.fuel}</strong>

                    <progress
                        value="${race.fuel}"
                        max="100"
                    ></progress>
                </div>

                <div class="telemetry-item">
                    <span class="muted">TYRES</span>

                    <strong>${race.tyres}%</strong>

                    <progress
                        value="${race.tyres}"
                        max="100"
                    ></progress>
                </div>

                <div class="telemetry-item">
                    <span class="muted">TOTAL TIME</span>

                    <strong>
                        ${formatTime(race.totalTime)}
                    </strong>
                </div>

            </div>

            <div class="race-visual">

                <div class="track-container">

                    <canvas
                        id="race-canvas"
                        width="680"
                        height="440"
                    ></canvas>

                </div>

                ${renderStandings(race)}

            </div>

            <div class="race-controls">

                <p class="eyebrow">DRIVING MODE</p>

                <div class="mode-buttons">
                    ${renderDrivingModes(race)}
                </div>

                <p class="eyebrow">PIT STOP</p>

                <button
                    id="pit-button"
                    class="${race.selectedAction.pitStop ? "selected" : ""}"
                    ${!isDecision ? "disabled" : ""}
                >
                    ${race.selectedAction.pitStop ? "ON" : "OFF"}
                </button>

                ${renderActionWarning(race)}

                <div>
                    <button
                        id="strategy-button"
                        ${!isDecision ? "disabled" : ""}
                    >
                        STRATEGY LAB
                    </button>

                    <button
                        id="continue-button"
                        class="primary-button"
                        ${!isDecision ? "disabled" : ""}
                    >
                        ${isDecision ? "CONTINUE →" : "RACING..."}
                    </button>
                </div>

            </div>

            <div class="last-lap">
                <p class="eyebrow">LAST LAP</p>

                ${renderLastLap(race)}
            </div>

        </section>
    `;

    bindRaceControls(race);

    renderTrackPreview(race);
}

function bindRaceControls(race) {
    document.getElementById("exit-race").addEventListener("click", () => {
        if (race !== gameState.race || race.status !== RACE_STATUS.DECISION) return;
        if (window.confirm(t("preRace.question")) && suspendSeasonRace(race)) {
            stopTrackAnimation();
            autosave();
            navigateTo("hq");
        }
    });

    const modeButtons =
        document.querySelectorAll("[data-mode]");

    for (const button of modeButtons) {
        button.addEventListener("click", function () {
            if (selectDrivingMode(race, button.dataset.mode)) autosave();

            renderRace();
        });
    }

    document.getElementById("pit-button")
        .addEventListener("click", function () {
            if (togglePitStop(race)) autosave();

            renderRace();
        });

    document.getElementById("continue-button")
        .addEventListener("click", function () {
            playLap(race);
        });

    document.getElementById("strategy-button")
        .addEventListener("click", function () {

            openStrategyLab(race);
        });
}

function playLap(race) {
    if (gameState.race !== race || race.status !== RACE_STATUS.DECISION) return;
    const result = executeLap(race);

    if (!result.valid) {
        completeSeasonRace(race);
        autosave();
        renderRace();
        return;
    }

    autosave();
    renderRace();

    const canvas =
        document.getElementById("race-canvas");

    animateRaceLap(
        canvas,
        race,
        gameState.team,

        function () {
            if (gameState.race !== race || race.status !== RACE_STATUS.ANIMATING) {
                return;
            }

            completeLap(race);
            if (race.status === RACE_STATUS.FINISHED) {
                completeSeasonRace(race);
            }

            autosave();
            renderRace();
        }
    );
}

function renderRaceEnd(race) {
    const app = document.getElementById("app");

    const isFinished =
        race.status === RACE_STATUS.FINISHED;

    const standings = getRaceStandings(race);

    const playerResult = standings.find(function (entry) {
        return entry.isPlayer;
    });

    const reasonMessages = {
        INSUFFICIENT_FUEL: "Insufficient fuel",
        INSUFFICIENT_TYRES: "Insufficient tyres",
        INVALID_ACTION: "Invalid action"
    };

    const reason = reasonMessages[race.dnfReason]
        || "Race could not be completed";

    app.innerHTML = `
        <section class="start-screen">

            <p class="eyebrow">RACE RESULT</p>

            <h1>${isFinished ? "P" + playerResult.position : "DNF"}</h1>
            ${renderAwards(getRoundResult(race.seasonRound))}
            
            <p>
                ${isFinished
                    ? "Race completed"
                    : reason}
            </p>

            <p>
                Completed laps:
                ${race.actionHistory.length}
                / ${race.track.laps}
            </p>

            <p>Total time: ${formatTime(race.totalTime)}</p>

            <p>Remaining fuel: ${race.fuel}</p>

            <p>Remaining tyres: ${race.tyres}%</p>

            ${renderStandings(race)}

            ${renderRaceAnalysis(race)}

            <button id="hq-button" class="primary-button">
                ${t(gameState.season.completed ? "results.view" : "season.return")}
            </button>

        </section>
    `;

    document.getElementById("hq-button")
        .addEventListener("click", function () {
            if (gameState.race !== race) return;
            gameState.race = null;
            autosave();
            navigateTo(gameState.season.completed ? "season" : "hq");
        });
}

