import { confirmAction } from "./confirmDialog.js";
import { raceBackdrop } from "./raceArt.js";
import { teamIcon } from "./teamIcon.js";
import { audio } from "../core/audio.js";
import { simulateLap } from "../optimization/model.js";
import { raceColor } from "../rendering/raceColors.js";
import { escapeMarkup, artwork, teamArt } from "./teamShell.js";
import { RACE_TYPE } from "../systems/race.js";
import { gpEngineer } from "../systems/gpEngineer.js";
import { bindRaceAnalysis } from "./raceAnalysis.js";
import { renderEngineer } from "./engineer.js";
import { gameState } from "../core/state.js";
import { autosave } from "./saveNotice.js";
import { completeSeasonRace, getRoundResult, suspendSeasonRace } from "../systems/season.js";
import { renderAwards } from "./awards.js";
import { t, getLanguage } from "../core/i18n.js";
import { navigateTo } from "../core/router.js";
import {
    drawTrack,
    stopTrackAnimation,
    getRacePlaybackRate, setRacePlaybackRate,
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

export function formatTime(seconds) {
    const totalMilliseconds = Math.round(seconds * 1000);

    const minutes = Math.floor(totalMilliseconds / 60000);

    const remainingMilliseconds = totalMilliseconds % 60000;

    const remainingSeconds = remainingMilliseconds / 1000;

    return String(minutes).padStart(2, "0")
        + ":"
        + remainingSeconds.toLocaleString(getLanguage(), { minimumIntegerDigits: 2, minimumFractionDigits: 3 });
}

function renderLastLap(race) {
    if (race.actionHistory.length === 0) {
        return `
            <p class="muted">${t("race.empty")}</p>
        `;
    }

    const lastLap =
        race.actionHistory[race.actionHistory.length - 1];

    return `
        <div class="last-lap-data">
            <span>${t("race.lap")} ${lastLap.lap}</span>

            <strong>${formatTime(lastLap.lapTime)}</strong>

            <span>${t("mode." + lastLap.action.mode)}</span>

            <span>${t("race.fuel")} −${lastLap.fuelConsumption}</span>

            <span>${t("race.tyres")} −${lastLap.tyreWear}%</span>

            <span>
                ${lastLap.action.pitStop ? t("preRace.pit") : ""}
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
                ${t("mode." + mode)}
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
                ${t("race.lowFuel")}
            </p>
        `;
    }

    if (selected && selected.reason === "INSUFFICIENT_TYRES") {
        return `
            <p class="race-warning">
                ${t("race.lowTyres")}
            </p>
        `;
    }

    return "";
}

function renderStandings(race) {
    const standings = getRaceStandings(race);

    return `
        <div class="standings">

            <p class="eyebrow">
                ${race.status === RACE_STATUS.FINISHED
                    || race.status === RACE_STATUS.DNF
                    ? t("race.finalTable")
                    : t("race.liveTable")}
            </p>

            ${standings.map(function (entry) {
                let gapText = "—";

                if (entry.status === "DNF") {
                    gapText = t("season.dnf");
                } else if (entry.position === 1) {
                    gapText = t("race.leader");
                } else if (entry.gap !== null) {
                    gapText = "+" + entry.gap.toLocaleString(getLanguage(), { minimumFractionDigits: 3 });
                }

                return `
                    <div class="standing-row
                        ${entry.isPlayer ? "player-row" : ""}">

                        <span>P${entry.position}</span>

                        <span
                            class="team-marker"
                            style="background: ${raceColor(entry.id, gameState.team.color)}"
                        ></span>

                        <strong>${escapeMarkup(entry.name)}</strong>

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

    drawTrack(canvas, cars, gameState.team.color);
}

export function renderRace() {
    const race = gameState.race;

    if (!race || race.status === RACE_STATUS.SUSPENDED) {
        navigateTo("hq");
        return;
    }

    if (
        race.status === RACE_STATUS.FINISHED
        || race.status === RACE_STATUS.DNF
    ) {
        audio.transition("results");
        renderRaceEnd(race);
        return;
    }

    renderDrivingScreen(race, {
        engineer: race.seasonRound === 1 ? gpEngineer(race) : null,
        onExit() {
            if (gameState.race !== race) return;
            confirmAction("exitRace", () => {
                if (!suspendSeasonRace(race)) return;
                stopTrackAnimation();
                autosave();
                navigateTo("hq");
            });
        },
        onChange() {
            if (gameState.race !== race) return;
            if ([RACE_STATUS.FINISHED, RACE_STATUS.DNF].includes(race.status)) {
                if (completeSeasonRace(race)) {
                    const result = getRoundResult(race.seasonRound);
                    if ((result?.prize ?? 0) + (result?.funding ?? 0) > 0) audio.play("prize");
                    audio.transition("results");
                }
            }
            autosave();
            renderRace();
        }
    });
}

// The owning screen handles persistence, classification and navigation.
export function renderDrivingScreen(race, { engineer, onExit, onChange, onLabClose }) {
    const app = document.getElementById("app");

    const training = race.type === RACE_TYPE.TRAINING;
    const isDecision =
        race.status === RACE_STATUS.DECISION;

    const preview = isDecision ? simulateLap(race, race.selectedAction, race.car, race.track) : null;
    const position = training ? null : getRaceStandings(race).find(row => row.isPlayer).position;

    app.innerHTML = `
        <section class="race-screen weekend-race" ${raceBackdrop(race.track)}>

            <header class="race-header">
                <p class="eyebrow">${t("race.control")}</p>
                <span>${training ? t(race.track.nameKey) : race.track.name}</span>
                <fieldset class="race-speed"><legend>${t("race.speed")}</legend>
                    ${[1,2].map(rate => `<button data-race-speed="${rate}" aria-pressed="${getRacePlaybackRate() === rate}">${rate}×</button>`).join("")}
                </fieldset>
                <button id="exit-race" ${isDecision ? "" : "disabled"}>
                    ${t(training ? "training.exit" : "preRace.exit")}
                </button>
            </header>

            <div class="race-heading">
                <h1>
                    ${t("race.lap")} ${String(race.lap).padStart(2, "0")}
                    / ${String(race.track.laps).padStart(2, "0")}
                </h1>

                <p class="race-phase ${isDecision ? "paused" : "running"}">
                    ${isDecision
                        ? t("race.paused")
                        : t("race.live")}
                </p>
            </div>

            <div class="race-telemetry">

                <div class="telemetry-item">
                    <span class="muted resource-label">${artwork("fuel", "resource-art")} ${t("race.fuel")}</span>

                    <strong>${race.fuel}</strong>

                    <progress
                        value="${race.fuel}"
                        max="100"
                    ></progress>
                </div>

                <div class="telemetry-item">
                    <span class="muted resource-label">${artwork("tyre", "resource-art")} ${t("race.tyres")}</span>

                    <strong>${race.tyres}%</strong>

                    <progress
                        value="${race.tyres}"
                        max="100"
                    ></progress>
                </div>

                <div class="telemetry-item">
                    <span class="muted">${teamIcon("clock")} ${t("race.time")}</span>

                    <strong>
                        ${formatTime(race.totalTime)}
                    </strong>
                </div>

            </div>

            ${position ? `<div class="race-position">${teamIcon("rank")} ${t("race.positionNow")} <strong>P${position}</strong></div>` : ""}
            <div class="race-visual">

                <div class="track-container">

                    <span class="pit-live">${t("race.pitLive")}</span>
                    <canvas
                        id="race-canvas" role="img" aria-label="${t("race.track")}"
                        width="680"
                        height="440"
                    ></canvas>

                </div>

                ${training ? "" : renderStandings(race)}

            </div>

            <div class="race-controls">

                <p class="eyebrow">${t("race.mode")}</p>

                <div class="mode-buttons">
                    ${renderDrivingModes(race)}
                </div>

                <p class="eyebrow">${t("preRace.pit")}</p>

                <button
                    id="pit-button"
                    class="${race.selectedAction.pitStop ? "selected" : ""}"
                    ${!isDecision ? "disabled" : ""}
                >
                    ${race.selectedAction.pitStop ? t("race.on") : t("race.off")}
                </button>

                ${renderActionWarning(race)}
                ${preview?.valid ? `<p class="race-preview">${t("guide.preview", {
                    fuel: preview.fuelConsumption, tyres: preview.tyreWear, time: formatTime(preview.lapTime)
                })}</p>` : ""}

                <div>
                    <button
                        id="strategy-button"
                        ${!isDecision ? "disabled" : ""}
                    >
                        ${t("race.lab")}${training ? " · " + t("lab.invite") : ""}
                    </button>

                    <button
                        id="continue-button"
                        class="primary-button"
                        ${!isDecision ? "disabled" : ""}
                    >
                        ${isDecision ? t("race.next") : t("race.racing")}
                    </button>
                </div>

            </div>
            ${engineer ? '<div class="race-radio-slot"><aside id="engineer"></aside></div>' : ""}

            <div class="last-lap">
                <p class="eyebrow">${t("race.last")}</p>

                ${renderLastLap(race)}
            </div>

        </section>
    `;

    if (engineer) renderEngineer(document.getElementById("engineer"), engineer);
    bindRaceControls(race, onExit, onChange, onLabClose);

    renderTrackPreview(race);
}

function bindRaceControls(race, onExit, onChange, onLabClose) {
    const canvas = document.getElementById("race-canvas");
    const ready = () => canvas.isConnected && race.status === RACE_STATUS.DECISION;

    for (const button of document.querySelectorAll("[data-race-speed]")) {
        button.onclick = () => {
            setRacePlaybackRate(Number(button.dataset.raceSpeed));
            for (const item of document.querySelectorAll("[data-race-speed]")) {
                item.setAttribute("aria-pressed", Number(item.dataset.raceSpeed) === getRacePlaybackRate());
            }
        };
    }
    document.getElementById("exit-race").onclick = () => {
        if (ready()) onExit();
    };
    for (const button of document.querySelectorAll("[data-mode]")) {
        button.onclick = () => {
            if (ready() && selectDrivingMode(race, button.dataset.mode)) onChange();
        };
    }
    document.getElementById("pit-button").onclick = () => {
        if (ready() && togglePitStop(race)) onChange();
    };
    document.getElementById("strategy-button").onclick = () => {
        if (ready()) openStrategyLab(race, null, () => { if (ready()) onLabClose?.(); });
    };
    document.getElementById("continue-button").onclick = () => {
        if (!ready()) return;
        const result = executeLap(race);
        if (result.valid && race.pendingResult.action.pitStop) audio.play("pit");
        if (!result.valid && race.type === RACE_TYPE.TRAINING) audio.transition("results");
        onChange();
        if (!result.valid) return;

        const animation = document.getElementById("race-canvas");
        audio.play("pass");
        animateRaceLap(animation, race, gameState.team, () => {
            if (animation.isConnected && completeLap(race)) {
                if (race.type === RACE_TYPE.TRAINING && race.status === RACE_STATUS.FINISHED) {
                    audio.transition("results");
                }
                onChange();
            }
        });
    };
}

function renderRaceEnd(race) {
    const app = document.getElementById("app");

    const isFinished =
        race.status === RACE_STATUS.FINISHED;

    const standings = getRaceStandings(race);

    const playerResult = standings.find(function (entry) {
        return entry.isPlayer;
    });

    const reason = t(race.dnfReason === "INSUFFICIENT_FUEL" ? "training.noFuel"
        : race.dnfReason === "INSUFFICIENT_TYRES" ? "training.noTyres" : "race.failed");

    app.innerHTML = `
        <section class="start-screen weekend-result" ${raceBackdrop()}>

            <div class="result-summary">
            <p class="eyebrow">${t("race.result")}</p>

            <h1>${isFinished ? "P" + playerResult.position : t("season.dnf")}</h1>
            ${renderAwards(getRoundResult(race.seasonRound))}
            ${isFinished ? `<img class="result-driver" src="${teamArt("portrait")}" alt="">` : ""}

            <p>
                ${isFinished
                    ? t("race.complete")
                    : reason}
            </p>

            <p>
                ${t("results.laps")} ·
                ${race.actionHistory.length}
                / ${race.track.laps}
            </p>

            ${isFinished ? `<p>${t("race.time")} · ${formatTime(race.totalTime)}</p>` : ""}

            <button id="hq-button" class="primary-button">
                ${t(gameState.season.completed ? "results.view" : "season.return")}
            </button>
            </div>

            ${renderStandings(race)}
            ${renderRaceAnalysis(race)}

        </section>
    `;

    bindRaceAnalysis(app, race);
    document.getElementById("hq-button")
        .addEventListener("click", function () {
            if (gameState.race !== race) return;
            gameState.race = null;
            autosave();
            navigateTo(gameState.season.completed ? "season" : "hq");
        });
}

