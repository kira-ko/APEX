import { confirmAction } from "./confirmDialog.js";
import { raceBackdrop } from "./raceArt.js";
import { gameState } from "../core/state.js";
import { audio } from "../core/audio.js";
import { autosave } from "./saveNotice.js";
import { guideDialog } from "./guideDialog.js";
import { t } from "../core/i18n.js";
import { learning } from "../core/learning.js";
import { navigateTo } from "../core/router.js";
import { RACE_STATUS } from "../systems/race.js";
import { createTrainingSession } from "../systems/training.js";
import { createTrainingEngineer } from "../systems/trainingEngineer.js";
import { renderEngineer } from "./engineer.js";
import { renderTrainingDebrief } from "./trainingDebrief.js";
import { formatTime, renderDrivingScreen } from "./race.js";

// Only the first-season route supplies a continuation. A menu visit always
// returns to the menu, even if a championship race is waiting in the background.
export function renderTraining(enterSeason, previous = null) {
    const app = document.getElementById("app");
    const { race: initialRace, goals, scenarioId } = createTrainingSession();
    let race = initialRace;
    // A guided season replays explanations while the profile keeps its accumulated history.
    const shown = new Set();
    const progress = enterSeason ? {
        get: learning.get,
        hasSeen: (_, topic) => shown.has(topic),
        markSeen: (id, topic) => {
            shown.add(topic);
            return learning.markSeen(id, topic);
        }
    } : learning;
    let engineer = createTrainingEngineer({ scenarioId, race }, progress);
    const offered = new Set();
    function offer(key, steps, options) {
        if (offered.has(key)) return;
        offered.add(key);
        guideDialog(app, steps, options);
    }
    const leave = enterSeason ?? (() => navigateTo("menu"));
    const destination = t(enterSeason ? "training.toHQ" : "season.menu");
    const goal = t("training.goal", { laps: goals.finishLaps, seconds: goals.targetTimeExclusive });

    app.innerHTML = `
        <section class="page-screen pre-race testing weekend-briefing" ${raceBackdrop(race.track)}>
            <p class="eyebrow">${t("training.menu")}</p>
            <h1>${t("training.title")}</h1>
            <p>${t("training.intro")}</p>
            <div class="pre-race-grid">
                <section>
                    <h2>${t("training.goals")}</h2>
                    <p>${goal}</p>
                    <dl>
                        <div><dt>${t("preRace.time")}</dt><dd>${race.track.baseLapTime} ${t("preRace.seconds")}</dd></div>
                        <div><dt>${t("preRace.speed")}</dt><dd>${Math.round(race.track.highSpeedRatio * 100)}%</dd></div>
                        <div><dt>${t("preRace.wear")}</dt><dd>×${race.track.tyreWearFactor}</dd></div>
                    </dl>
                </section>
                <section>
                    <h2>${t("preRace.resources")}</h2>
                    <dl>
                        <div><dt>${t("race.fuel")}</dt><dd>${race.fuel}</dd></div>
                        <div><dt>${t("race.tyres")}</dt><dd>${race.tyres}%</dd></div>
                    </dl>
                </section>
            </div>
            <p class="muted">${t("training.notice")}</p>
            <button class="primary-button" id="start-testing">${t("training.start")}</button>
            <button id="leave-testing">${enterSeason ? t("training.skip") : destination}</button>
        </section>`;

    app.querySelector("#leave-testing").onclick = () => {
        if (enterSeason) learning.skip(scenarioId);
        leave();
    };
    app.querySelector("#start-testing").onclick = () => {
        learning.start(scenarioId);
        audio.play("start");
        audio.transition("race");
        refresh();
    };

    function onExit() {
        confirmAction("exitTraining", () => {
            if (enterSeason) learning.skip(scenarioId);
            leave();
        });
    }

    function independent() {
        if (offered.has("independent") || race.status !== RACE_STATUS.DECISION || !app.querySelector("#engineer")) return;
        app.querySelector(".guide-dialog")?.remove();
        app.querySelector(".guide-highlight")?.classList.remove("guide-highlight");
        offer("independent", [
            ["independent", "#continue-button", { count: race.track.laps - race.lap + 1 }],
            ["radio", "#engineer"]
        ]);
    }

    function refresh() {
        const finished = race.status === RACE_STATUS.FINISHED;
        if (!finished && race.status !== RACE_STATUS.DNF) {
            renderDrivingScreen(race, { engineer, onExit, onChange: refresh, onLabClose: independent });
            if (race.status === RACE_STATUS.DECISION) {
                if (race.lap === 1) offer("start", [["resources",".race-telemetry"], ["modes",".mode-buttons"], ["pit","#pit-button"]]);
                if (race.lap === 2 && !offered.has("independent")) offer("lab", [["forecast",".engineer-forecast"], ["compare","#strategy-button"]], {
                    onSkip: independent, finishLabel: "race.lab", onFinish: () => app.querySelector("#strategy-button").click()
                });
                if (race.lap > 2 && offered.has("lab")) independent();
                if (race.lap === race.track.laps) app.querySelector("#engineer").insertAdjacentHTML("beforeend", `<small>${t("guide.last")}</small>`);
            }
            return;
        }
        const firstFinish = finished && !learning.hasSeen(scenarioId, "firstFinish");
        if (firstFinish) learning.markSeen(scenarioId, "firstFinish");
        const result = finished
            ? (race.totalTime < goals.targetTimeExclusive ? "training.fast" : "training.finish")
            : (race.dnfReason === "INSUFFICIENT_FUEL" ? "training.noFuel" : "training.noTyres");
        app.innerHTML = `
            <section class="page-screen pre-race testing weekend-result" ${raceBackdrop()}>
                <p class="eyebrow">${t("training.menu")}</p>
                <p class="result-outcome">${t(result)}</p>
                <h1 class="result-clock">${finished ? formatTime(race.totalTime) : t("training.dnf")}</h1>
                <p>${t("season.laps")} · ${race.actionHistory.length} / ${goals.finishLaps}</p>
                <aside id="engineer"></aside>
                <p>${t(finished ? previous?.finished && previous.time > race.totalTime ? "guide.improved" : race.totalTime < goals.targetTimeExclusive ? "guide.both" : firstFinish ? "guide.firstFinish" : "guide.finish" : "guide.dnf")}</p>
                <button id="try-step">${t("guide.tryStep")}</button>
                <section id="training-review"></section>
                ${enterSeason ? `<p><strong>${t("engineer.title")}</strong> · ${t(!finished ? "guide.testingDnfNext" : race.totalTime < goals.targetTimeExclusive ? "guide.testingFastNext" : "guide.testingFinishNext")}</p>` : ""}
                <button class="primary-button" id="leave-testing">${destination}</button>
                <button id="repeat-testing">${t("training.repeat")}</button>
            </section>`;
        renderEngineer(app.querySelector("#engineer"), engineer);
        renderTrainingDebrief(app.querySelector("#training-review"), race, previous, retry => {
            previous = { finished, time: race.totalTime };
            race = retry.race;
            engineer = createTrainingEngineer(retry, progress);
            refresh();
            window.scrollTo(0, 0);
        });
        window.scrollTo(0, 0);
        app.querySelector("#try-step").onclick = () => {
            const panel = app.querySelector("#exercise-step");
            panel.open = true;
            panel.scrollIntoView({ block: "start" });
            panel.querySelector("summary").focus();
        };
        app.querySelector("#repeat-testing").onclick = () => renderTraining(enterSeason, { finished, time: race.totalTime });
        app.querySelector("#leave-testing").onclick = () => {
            // Acknowledge the result explicitly, regardless of sporting success.
            learning.complete(scenarioId);
            if (enterSeason && !gameState.tutorial.skipSeasonGuide && gameState.season.results.length === 0 && !gameState.race
                && !gameState.tutorial.gp1InvitationSeen) {
                gameState.tutorial.gp1InvitationPending = true;
                autosave();
            }
            leave();
        };
    }
}
