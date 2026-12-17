import { createInitialState, gameState } from "../game/js/core/state.js";
import { createSaveManager, deserializeGame, serializeGame, SAVE_KEY } from "../game/js/core/save.js";
import { TRACKS } from "../game/js/data/tracks.js";
import { TRAINING_SETTINGS } from "../game/js/data/training.js";
import { en } from "../game/js/locales/en.js";
import { ru } from "../game/js/locales/ru.js";
import { calculateConfigurationGain, simulateLap } from "../game/js/optimization/model.js";
import { solveBellman, evaluateBellmanStates } from "../game/js/optimization/bellman.js";
import {
    twoLapExercise, checkTwoLapChoice, memoPaths, checkMemoPrediction
} from "../game/js/systems/trainingExperiments.js";
import { createTrainingSession, createTrainingRetry } from "../game/js/systems/training.js";
import { compareTrainingActions } from "../game/js/systems/strategy.js";
import {
    RACE_STATUS, RACE_TYPE, createRace, executeLap, completeLap, selectDrivingMode, togglePitStop
} from "../game/js/systems/race.js";
import { analyzeDecision, analyzeRace, getRaceOutlook } from "../game/js/systems/raceAnalysis.js";
import {
    startSeasonRace, suspendSeasonRace, resumeSeasonRace, completeSeasonRace
} from "../game/js/systems/season.js";
import { openRoundSetup, runSetupAction } from "../game/js/systems/setup.js";

let passed = 0;
let failed = 0;

function assert(ok, message = "Assertion failed") {
    if (!ok) throw new Error(message);
}

function close(actual, expected, tolerance = 1e-6) {
    assert(Math.abs(actual - expected) < tolerance, actual + " != " + expected);
}

function test(name, check) {
    Object.assign(gameState, createInitialState());
    const row = document.createElement("p");
    try {
        check();
        passed++;
        row.className = "passed";
        row.textContent = "PASS " + name;
    } catch (error) {
        failed++;
        row.className = "failed";
        row.textContent = "FAIL " + name + " — " + error.stack;
    }
    document.getElementById("results").appendChild(row);
}

function drive(race, mode) {
    assert(selectDrivingMode(race, mode));
    for (let lap = race.lap; lap <= race.track.laps; lap++) {
        if (!executeLap(race).valid) break;
        assert(completeLap(race));
    }
    return race;
}

// Independent traversal of the six actions, with no pruning by Bellman values.
function enumerate(race, checkOutlook) {
    const times = [];
    function visit(state, time) {
        const finished = state.lap > race.track.laps;
        let best = Infinity;
        if (finished) {
            times.push(time);
            best = time;
        } else {
            for (const mode of ["ATTACK", "BALANCED", "SAVE"]) {
                for (const pitStop of [false, true]) {
                    const lap = simulateLap(state, { mode, pitStop }, race.car, race.track);
                    if (lap.valid) best = Math.min(best, visit(lap.nextState, time + lap.lapTime));
                }
            }
        }
        checkOutlook?.(state, time, finished, best);
        return best;
    }
    visit(race.initialState, 0);
    const minimum = Math.min(...times);
    return {
        minimum,
        finishes: times.length,
        optima: times.filter(time => Math.abs(time - minimum) < 1e-8).length
    };
}

test("Independent five-lap session and exclusive time target", () => {
    const { race, goals } = createTrainingSession();
    assert(race.type === RACE_TYPE.TRAINING && race.status === RACE_STATUS.DECISION);
    assert(race.opponents.length === 0 && race.seasonRound === undefined);
    assert(!TRACKS.some(track => track.id === race.track.id));
    assert(race.track.laps === 5 && goals.finishLaps === 5 && goals.targetTimeExclusive === 420);
    assert(en[race.track.nameKey] === "Pre-season Testing" && ru[race.track.nameKey] === "Цена скорости");
});

test("Fixed track and base car regardless of championship development", () => {
    gameState.car.development.engine = 3;
    gameState.car.configuration.p = 0.9;
    const { track, car } = createTrainingSession().race;
    assert(track.baseLapTime === 86 && track.tyreWearFactor === 1.10);
    assert(track.highSpeedRatio === 0.55 && track.preferredSuspension === 0.45);
    assert(car.development.engine === 1 && car.development.aerodynamics === 1 && car.development.suspension === 1);
    assert(car.configuration.p === 0.5 && car.configuration.a === 0.5 && car.configuration.h === 0.5);
    assert([track, car, car.development, car.configuration].every(Object.isFrozen));
});

test("Initial state stays at 1 / 54 / 73 after a lap", () => {
    const { race } = createTrainingSession();
    assert(Object.isFrozen(race.initialState));
    assert(race.lap === 1 && race.fuel === 54 && race.tyres === 73);
    assert(executeLap(race).valid && completeLap(race));
    assert(race.lap === 2 && race.fuel === 44 && race.tyres === 60);
    assert(race.initialState.lap === 1 && race.initialState.fuel === 54 && race.initialState.tyres === 73);
    assert(race.actionHistory[0].stateBefore !== race.initialState);
});

test("Each session owns its race, history, car and track", () => {
    const a = createTrainingSession().race;
    const b = createTrainingSession().race;
    assert(a !== b && a.initialState !== b.initialState && a.selectedAction !== b.selectedAction);
    assert(a.track !== b.track && a.track !== TRAINING_SETTINGS.track);
    assert(a.car !== b.car && a.car.configuration !== b.car.configuration);
    assert(a.car.development !== b.car.development && a.opponents !== b.opponents);
    const before = JSON.stringify(b);
    drive(a, "ATTACK");
    assert(JSON.stringify(b) === before);
});

test("First-lap consumption and wear use the production model", () => {
    const { race } = createTrainingSession();
    for (const [mode, fuel, tyres] of [["ATTACK", 14, 20], ["BALANCED", 10, 13], ["SAVE", 6, 7]]) {
        const lap = simulateLap(race.initialState, { mode, pitStop: false }, race.car, race.track);
        assert(lap.valid && lap.fuelConsumption === fuel && lap.tyreWear === tyres);
    }
});

test("Pit costs 20 s and fits a full set without refuelling", () => {
    const { race } = createTrainingSession();
    const noPit = simulateLap(race.initialState, race.selectedAction, race.car, race.track);
    assert(togglePitStop(race));
    const pit = executeLap(race);
    assert(pit.valid && completeLap(race));
    close(pit.lapTime - noPit.lapTime, 20);
    assert(race.fuel === 44 && race.tyres === 87);
});

test("BALANCED finishes in 423.374159 s", () => {
    const race = drive(createTrainingSession().race, "BALANCED");
    assert(race.status === RACE_STATUS.FINISHED && race.actionHistory.length === 5);
    close(race.totalTime, 423.374159);
});

test("SAVE finishes in 445.874159 s", () => {
    const race = drive(createTrainingSession().race, "SAVE");
    assert(race.status === RACE_STATUS.FINISHED && race.actionHistory.length === 5);
    close(race.totalTime, 445.874159);
});

test("ATTACK retires on lap four without committing that lap", () => {
    const race = drive(createTrainingSession().race, "ATTACK");
    assert(race.status === RACE_STATUS.DNF && race.dnfReason === "INSUFFICIENT_FUEL");
    assert(race.lap === 4 && race.actionHistory.length === 3 && race.fuel === 12 && race.tyres === 13);
});

test("Enumeration finds 6134 finishes, three minima and the same optimum as Bellman", () => {
    const { race } = createTrainingSession();
    const all = enumerate(race);
    const solution = solveBellman(race.initialState, race.car, race.track);
    assert(all.finishes === 6134 && all.optima === 3);
    close(all.minimum, 417.874159);
    close(solution.minimumTime, all.minimum, 1e-8);
    for (const { action } of solution.strategy) {
        assert(selectDrivingMode(race, action.mode));
        if (action.pitStop) assert(togglePitStop(race));
        assert(executeLap(race).valid && completeLap(race));
    }
    assert(race.status === RACE_STATUS.FINISHED && race.fuel === 0 && race.tyres === 0);
    close(race.totalTime, all.minimum, 1e-8);
});

test("Existing debrief uses actual starting resources", () => {
    const race = drive(createTrainingSession().race, "BALANCED");
    close(analyzeRace(race).optimalTime, 417.874159);
});

test("No training entry, points or funding for either outcome", () => {
    const before = JSON.stringify(gameState);
    for (const mode of ["BALANCED", "ATTACK"]) {
        const race = drive(createTrainingSession().race, mode);
        assert(!completeSeasonRace(race));
        assert(JSON.stringify(gameState) === before);
    }
});

test("Training type blocks registration even with matching round and track IDs", () => {
    const race = drive(createTrainingSession().race, "BALANCED");
    const state = createInitialState();
    state.race = { ...race, seasonRound: 1, track: { ...race.track, id: TRACKS[0].id } };
    const before = JSON.stringify(state);
    assert(!completeSeasonRace(state.race, state) && JSON.stringify(state) === before);
});

test("Suspended season, setup resources and official save remain intact", () => {
    const data = new Map();
    let writes = 0;
    const manager = createSaveManager(() => ({
        getItem: key => data.get(key) ?? null,
        setItem(key, value) { writes++; data.set(key, value); }
    }));
    // Legacy GP1 with preparation in progress.
    data.set(SAVE_KEY, serializeGame(gameState));
    manager.load();
    assert(manager.active);
    const setup = openRoundSetup();
    assert(runSetupAction(setup, "EXPLORE"));
    const official = startSeasonRace();
    assert(executeLap(official).valid && completeLap(official));
    assert(selectDrivingMode(official, "SAVE") && togglePitStop(official));
    assert(suspendSeasonRace(official) && manager.save());
    const snapshot = JSON.stringify(gameState);
    const raw = data.get(SAVE_KEY);
    const savedWrites = writes;
    for (const mode of ["ATTACK", "SAVE"]) {
        const { race } = createTrainingSession();
        assert(race !== official && race.car !== official.car && race.track !== official.track);
        assert(race.car.configuration !== official.car.configuration && race.car.development !== official.car.development);
        assert(race.initialState !== official.initialState && race.actionHistory !== official.actionHistory);
        assert(!completeSeasonRace(drive(race, mode)));
        assert(gameState.race === official && gameState.setupSession === setup);
        assert(JSON.stringify(gameState) === snapshot && serializeGame(gameState) === raw);
        assert(data.get(SAVE_KEY) === raw && writes === savedWrites);
    }
    assert(resumeSeasonRace(official) && official.lap === 2);
    assert(official.selectedAction.mode === "SAVE" && official.selectedAction.pitStop);
});

test("Official serializer rejects an accidentally supplied training race", () => {
    const race = createTrainingSession().race;
    for (const stage of ["start", "pending", "finish"]) {
        if (stage === "pending") assert(executeLap(race).valid);
        if (stage === "finish") {
            assert(completeLap(race));
            drive(race, "BALANCED");
            assert(race.status === RACE_STATUS.FINISHED);
        }
        let rejected = false;
        try {
            serializeGame({ ...gameState, race });
        } catch {
            rejected = true;
        }
        assert(rejected, stage);
    }
});

test("Version 1 decisions restore an official 100 / 100 start", () => {
    const legacy = createInitialState();
    legacy.race = {
        round: 1, trackId: "circuit-01", status: "SUSPENDED",
        actions: [{ mode: "BALANCED", pitStop: false }],
        selectedAction: { mode: "SAVE", pitStop: true }
    };
    const restored = deserializeGame(JSON.stringify(legacy));
    const race = restored.race;
    assert(restored.saveVersion === 1 && race.type === RACE_TYPE.SEASON);
    assert(race.initialState.lap === 1 && race.initialState.fuel === 100 && race.initialState.tyres === 100);
    assert(race.opponents.length === 5 && race.lap === 2 && race.fuel === 90);
    assert(race.status === RACE_STATUS.SUSPENDED && race.selectedAction.pitStop);
    const { conditions, ...savedRace } = JSON.parse(serializeGame(restored)).race;
    assert(conditions.initialState.fuel === 100 && JSON.stringify(savedRace) === JSON.stringify(legacy.race));
});

function play(...modes) {
    const { race } = createTrainingSession();
    for (const mode of modes) {
        assert(selectDrivingMode(race, mode));
        if (executeLap(race).valid) assert(completeLap(race));
    }
    return race;
}

test("Live outlook hides future actions and excludes pending laps", () => {
    const race = play();
    const start = getRaceOutlook(race);
    assert(start.finishReachable && start.targetReachable && start.elapsedTime === 0);
    close(start.bestTotalTime, 417.874159);
    assert(!("strategy" in start) && analyzeRace(race) === null);
    assert(executeLap(race).valid && getRaceOutlook(race) === null);
    assert(analyzeDecision(race, 1) === null && completeLap(race));
    const decision = analyzeDecision(race, 1);
    assert(!("alternativeAction" in decision) && !("strategy" in decision.after));
    assert(analyzeDecision(race, 0) === null && analyzeDecision(race, 2) === null);
});

test("Two attacks lose the time target while a finish remains possible", () => {
    const race = play("ATTACK", "ATTACK");
    const second = analyzeDecision(race, 2);
    close(second.before.bestTotalTime, 419.974159);
    close(second.after.bestTotalTime, 426.274159);
    close(second.timeLoss, 6.3);
    assert(second.before.targetReachable && second.lostTarget && !second.lostFeasibility);
    const live = getRaceOutlook(race);
    close(live.elapsedTime, race.totalTime);
    close(live.bestTotalTime, race.totalTime + live.remainingTime);
    assert(live.finishReachable && !live.targetReachable && live.remainingTime < 420);
});

test("Both goals agree with exhaustive search at all 7673 prefixes including finishes", () => {
    const race = play();
    let checked = 0;
    let unreachable = 0;
    let beatTarget = 0;
    enumerate(race, (state, totalTime, finished, best) => {
        const status = finished ? RACE_STATUS.FINISHED : RACE_STATUS.DECISION;
        const forecast = getRaceOutlook({ ...race, ...state, totalTime, status });
        assert(forecast.finishReachable === Number.isFinite(best));
        assert(forecast.targetReachable === (best < 420));
        if (Number.isFinite(best)) close(forecast.bestTotalTime, best, 1e-8);
        else {
            assert(forecast.bestTotalTime === Infinity);
            unreachable++;
        }
        if (finished && forecast.targetReachable) beatTarget++;
        checked++;
    });
    assert(checked === 7673 && unreachable === 64 && beatTarget === 10);
});

test("BALANCED loses the target on lap five and losses sum to the final gap", () => {
    const race = drive(play(), "BALANCED");
    const report = analyzeRace(race);
    assert(report.finished && !report.targetAchieved && report.targetLostDecision.lap === 5);
    assert(report.criticalDecision === null && report.failedDecision === null);
    close(report.decisions.reduce((sum, entry) => sum + entry.timeLoss, 0), 5.5);
    close(report.totalTimeLoss, 5.5);
    const finish = getRaceOutlook(race);
    assert(finish.finishReachable && !finish.targetReachable && finish.remainingTime === 0);
    close(finish.bestTotalTime, race.totalTime);
});

test("All three optimal orders achieve both goals with zero resources left", () => {
    for (const first of [["SAVE", "BALANCED", "BALANCED"], ["BALANCED", "SAVE", "BALANCED"],
        ["BALANCED", "BALANCED", "SAVE"]]) {
        const race = play(...first, "ATTACK", "ATTACK");
        const report = analyzeRace(race);
        assert(report.finished && report.targetAchieved && !report.targetLostDecision);
        assert(race.fuel === 0 && race.tyres === 0 && getRaceOutlook(race).targetReachable);
        for (const entry of report.decisions) close(entry.timeLoss, 0);
        close(report.actualTime, 417.874159);
    }
});

test("Exactly 420 seconds misses the exclusive target, even on a valid finish", () => {
    const { car, track } = play();
    const oneLap = { ...track, laps: 1, baseLapTime: 420 + calculateConfigurationGain(car.configuration, track) };
    const race = createRace(oneLap, car, { type: RACE_TYPE.TRAINING, targetTimeExclusive: 420 });
    race.status = RACE_STATUS.DECISION;
    assert(executeLap(race).valid && completeLap(race) && race.totalTime === 420);
    const report = analyzeRace(race);
    assert(report.initialOutlook.targetReachable && report.finished && !report.targetAchieved);
    assert(report.targetLostDecision.lap === 1 && !getRaceOutlook(race).targetReachable);
});

test("Direct fuel DNF has no earlier irreversible lap or fictitious transition", () => {
    const race = drive(play(), "ATTACK");
    race.selectedAction.mode = "SAVE";
    const report = analyzeRace(race);
    const failed = report.failedDecision;
    assert(report.criticalDecision === null && report.targetLostDecision.lap === 2);
    assert(!report.finished && !report.targetAchieved && report.totalTimeLoss === null);
    assert(report.decisions.length === 3 && failed.lap === 4 && failed.action.mode === "ATTACK");
    assert(!failed.valid && failed.reason === "INSUFFICIENT_FUEL" && failed.before.finishReachable);
    assert(failed.lapTime === null && failed.timeLoss === null && failed.stateAfter === null);
    assert(failed.after === null && failed.before.elapsedTime === race.totalTime);
    assert(!getRaceOutlook(race).finishReachable && !getRaceOutlook(race).targetReachable);
    assert(Object.isFrozen(race.failedAttempt) && Object.isFrozen(race.failedAttempt.action));
});

test("Loss of target, loss of finish and actual fuel DNF occur on laps 2, 4 and 5", () => {
    const race = play("ATTACK", "ATTACK", "ATTACK", "BALANCED");
    const outlook = getRaceOutlook(race);
    assert(!outlook.finishReachable && !outlook.targetReachable && outlook.bestTotalTime === Infinity);
    assert(selectDrivingMode(race, "SAVE") && !executeLap(race).valid);
    const report = analyzeRace(race);
    const critical = report.criticalDecision;
    assert(report.targetLostDecision.lap === 2 && critical.lap === 4 && report.failedDecision.lap === 5);
    assert(critical.valid && critical.stateAfter.fuel === 2 && critical.before.finishReachable);
    assert(!critical.after.finishReachable && critical.timeLoss === null && !critical.lostTarget);
    assert(!report.failedDecision.before.finishReachable && report.failedDecision.reason === "INSUFFICIENT_FUEL");
    const rescue = analyzeDecision(race, 4, { mode: "SAVE", pitStop: true });
    assert(rescue.valid && rescue.after.finishReachable && !rescue.after.targetReachable);
    close(rescue.after.bestTotalTime, 434.974159);
});

test("Tyre DNF can be investigated with the same mode and a pit at the failed lap", () => {
    const race = play("ATTACK", "ATTACK", "ATTACK", "SAVE", "SAVE");
    const snapshot = JSON.stringify(race);
    const report = analyzeRace(race);
    assert(!report.criticalDecision && report.failedDecision.reason === "INSUFFICIENT_TYRES");
    const pit = analyzeDecision(race, 5, { mode: "SAVE", pitStop: true });
    assert(pit.stateBefore.tyres === 6 && pit.stateBefore.fuel === 6);
    assert(pit.valid && pit.after.finishReachable && pit.after.remainingTime === 0);
    close(pit.after.bestTotalTime, 443.074159);
    assert(JSON.stringify(race) === snapshot);
});

test("A historical experiment uses the original prefix, including pit cost, without replay", () => {
    const race = play();
    assert(togglePitStop(race) && executeLap(race).valid && completeLap(race));
    const elapsed = race.totalTime;
    drive(race, "SAVE");
    const before = JSON.stringify(race);
    const trial = analyzeDecision(race, 2, { mode: "ATTACK", pitStop: false });
    assert(trial.stateBefore.tyres === 87 && trial.stateBefore.fuel === 44);
    assert(trial.before.elapsedTime === elapsed && trial.stateAfter.tyres === 67);
    close(trial.after.bestTotalTime, elapsed + trial.lapTime + trial.after.remainingTime);
    trial.stateBefore.fuel = 0;
    trial.action.mode = "SAVE";
    assert(JSON.stringify(race) === before);
    const invalid = analyzeDecision(race, 2, { mode: "UNKNOWN", pitStop: false });
    assert(!invalid.valid && invalid.reason === "INVALID_ACTION" && invalid.after === null);
});

test("GP historical conditions are immutable and have no testing target", () => {
    const race = drive(startSeasonRace(), "ATTACK");
    const { conditions, actionHistory } = race;
    assert([conditions, conditions.initialState, conditions.track, conditions.car, conditions.goals,
        conditions.car.development, conditions.car.configuration, actionHistory[0], actionHistory[0].action,
        actionHistory[0].stateBefore, actionHistory[0].stateAfter].every(Object.isFrozen));
    const report = analyzeRace(race);
    assert(report.targetAchieved === null && report.targetLostDecision === null);
    assert(report.initialOutlook.targetReachable === null && report.decisions[0].after.targetReachable === null);
    const historical = analyzeDecision(race, 1, { mode: "SAVE", pitStop: false });
    race.track.baseLapTime += 30;
    race.track.tyreWearFactor *= 2;
    race.car.configuration.p = 0.1;
    race.car.development.engine = 3;
    gameState.car.configuration.h = 0.9;
    assert(JSON.stringify(analyzeRace(race)) === JSON.stringify(report));
    const again = analyzeDecision(race, 1, { mode: "SAVE", pitStop: false });
    assert(JSON.stringify(again) === JSON.stringify(historical));
});

test("Version 1 DNF replay restores the failed attempt and historical analysis", () => {
    const race = drive(startSeasonRace(), "ATTACK");
    assert(completeSeasonRace(race));
    const raw = serializeGame(gameState);
    const restored = deserializeGame(raw);
    assert(restored.race.failedAttempt.reason === "INSUFFICIENT_TYRES");
    assert(JSON.stringify(analyzeRace(restored.race)) === JSON.stringify(analyzeRace(race)));
    assert(serializeGame(restored) === raw);
});

test("Historical analysis leaves a suspended GP and save untouched", () => {
    const gp = startSeasonRace();
    assert(executeLap(gp).valid && completeLap(gp) && togglePitStop(gp) && suspendSeasonRace(gp));
    const before = JSON.stringify(gameState);
    const raw = serializeGame(gameState);
    const race = drive(play(), "ATTACK");
    analyzeRace(race);
    analyzeDecision(race, 4, { mode: "SAVE", pitStop: true });
    getRaceOutlook(gp);
    assert(gameState.race === gp && JSON.stringify(gameState) === before && serializeGame(gameState) === raw);
    assert(resumeSeasonRace(gp) && gp.lap === 2 && gp.selectedAction.pitStop);
});

const attack = { mode: "ATTACK", pitStop: false };
const balanced = { mode: "BALANCED", pitStop: false };
const save = { mode: "SAVE", pitStop: false };

test("A comparison requires a training decision, two distinct actions and a prediction", () => {
    const race = play();
    assert(!compareTrainingActions(race, attack, balanced));
    assert(!compareTrainingActions(race, attack, balanced, "unknown"));
    assert(!compareTrainingActions(race, attack, { ...attack }, "tie"));
    assert(!compareTrainingActions(race, attack, { mode: "SAVE" }, "A"));
    assert(!compareTrainingActions(startSeasonRace(), attack, balanced, "A"));
    assert(executeLap(race).valid && !compareTrainingActions(race, attack, balanced, "A"));
});

test("Faster first lap can lose 2.1 s overall without disclosing future actions", () => {
    const race = play();
    const report = compareTrainingActions(race, attack, balanced, "A");
    const [a, b] = report.branches;
    assert(!report.correct && report.outcome === "B" && a.lapTime < b.lapTime);
    close(a.bestTotalTime, 419.974159);
    close(b.bestTotalTime, 417.874159);
    close(report.gap, 2.1);
    assert(a.nextState.fuel === 40 && b.nextState.fuel === 44);
    assert(!JSON.stringify(report).includes("strategy"));
});

test("Different first laps can have equal optimal totals", () => {
    const report = compareTrainingActions(play(), save, balanced, "tie");
    assert(report.correct && report.outcome === "tie");
    close(report.gap, 0);
    assert(report.branches[0].lapTime > report.branches[1].lapTime);
});

test("Time target includes previous laps and alternatives never commit an action", () => {
    const race = play("ATTACK");
    assert(togglePitStop(race));
    const before = JSON.stringify(race);
    const report = compareTrainingActions(race, balanced, attack, "A");
    const [a, b] = report.branches;
    assert(report.correct && a.targetReachable && !b.targetReachable && b.finishReachable);
    close(b.bestTotalTime, 426.274159);
    close(b.bestTotalTime, race.totalTime + b.lapTime + b.remainingTime);
    assert(report.elapsed === race.totalTime && report.state.lap === 2);
    assert(JSON.stringify(race) === before);
});

test("Rejected action, legal dead end and feasible pit stop are distinct", () => {
    const race = play("ATTACK", "ATTACK", "ATTACK");
    const report = compareTrainingActions(race, attack, balanced, "neither");
    const [a, b] = report.branches;
    assert(report.correct && report.gap === null && !a.valid && a.reason === "INSUFFICIENT_FUEL");
    assert(b.valid && !b.finishReachable && b.fromHere === Infinity);
    const other = compareTrainingActions(race, balanced, { ...save, pitStop: true }, "B");
    assert(other.correct && other.gap === null && other.branches[1].finishReachable);
});

test("On the last lap, tyre replacement enables a finish with zero future time", () => {
    const race = play("ATTACK", "ATTACK", "ATTACK", "SAVE");
    const report = compareTrainingActions(race, save, { ...save, pitStop: true }, "B");
    const [a, b] = report.branches;
    assert(report.correct && a.reason === "INSUFFICIENT_TYRES");
    assert(b.remainingTime === 0 && b.fromHere === b.lapTime && !b.targetReachable);
    close(b.bestTotalTime, 443.074159);
});

test("All 15 opening pairs agree with exhaustive continuation times", () => {
    const race = play();
    const actions = [attack, balanced, save].flatMap(a => [a, { ...a, pitStop: true }]);
    const minima = actions.map(action => {
        const lap = simulateLap(race.initialState, action, race.car, race.track);
        return lap.lapTime + enumerate({ ...race, initialState: lap.nextState }).minimum;
    });
    for (let i = 0; i < actions.length; i++) {
        for (let j = i + 1; j < actions.length; j++) {
            const report = compareTrainingActions(race, actions[i], actions[j], "A");
            close(report.branches[0].bestTotalTime, minima[i], 1e-8);
            close(report.branches[1].bestTotalTime, minima[j], 1e-8);
        }
    }
});

test("Retries reject official, live, pending and unrecorded decisions", () => {
    const gp = drive(startSeasonRace(), "ATTACK");
    assert(gp.status === RACE_STATUS.DNF && createTrainingRetry(gp, 1) === null);
    const race = play("ATTACK");
    assert(!createTrainingRetry(race, 1));
    assert(executeLap(race).valid && !createTrainingRetry(race, 1) && completeLap(race));
    drive(race, "ATTACK");
    for (const lap of [0, -1, 1.5, "1", 5, NaN]) assert(!createTrainingRetry(race, lap));
});

test("Every finish decision restores the exact state and independent recorded prefix", () => {
    const race = play("BALANCED");
    assert(togglePitStop(race) && executeLap(race).valid && completeLap(race));
    drive(race, "SAVE");
    const before = JSON.stringify(race);
    for (const step of race.actionHistory) {
        const copy = createTrainingRetry(race, step.lap).race;
        assert(copy.lap === step.lap && copy.totalTime === step.elapsedBefore);
        assert(copy.fuel === step.stateBefore.fuel && copy.tyres === step.stateBefore.tyres);
        assert(copy.selectedAction.mode === step.action.mode && copy.selectedAction.pitStop === step.action.pitStop);
        assert(copy.selectedAction !== step.action && copy.conditions !== race.conditions);
        assert(copy.actionHistory.length === step.lap - 1 && copy.status === RACE_STATUS.DECISION);
        assert(copy.actionHistory.every((entry, i) => entry !== race.actionHistory[i]));
        assert(JSON.stringify(copy.actionHistory) === JSON.stringify(race.actionHistory.slice(0, step.lap - 1)));
        assert(executeLap(copy).valid && completeLap(copy));
    }
    assert(JSON.stringify(race) === before);
});

test("Retry from a finish can improve the full race and retry again", () => {
    const first = drive(play(), "BALANCED");
    const retry = createTrainingRetry(first, 3).race;
    assert(selectDrivingMode(retry, "SAVE") && executeLap(retry).valid && completeLap(retry));
    drive(retry, "ATTACK");
    const report = analyzeRace(retry);
    assert(report.targetAchieved && report.decisions.length === 5);
    close(report.actualTime, 417.874159);
    close(report.totalTimeLoss, 0);
    close(first.totalTime - retry.totalTime, 5.5);
    const again = createTrainingRetry(retry, 1).race;
    assert(again.fuel === 54 && again.tyres === 73 && !again.actionHistory.length && !again.totalTime);
});

test("Retry at the rejected action clears DNF and permits recovery with a pit", () => {
    const dnf = play("ATTACK", "ATTACK", "ATTACK", "SAVE", "SAVE");
    const retry = createTrainingRetry(dnf, 5).race;
    assert(retry.totalTime === dnf.totalTime && retry.actionHistory.length === 4);
    assert(!retry.failedAttempt && !retry.pendingResult && !retry.dnfReason && retry.selectedAction.mode === "SAVE");
    assert(togglePitStop(retry) && executeLap(retry).valid && completeLap(retry));
    close(retry.totalTime, 443.074159);
    assert(retry.status === RACE_STATUS.FINISHED && dnf.status === RACE_STATUS.DNF);
});

test("Critical lap can recover a finish while the later DNF state remains infeasible", () => {
    const dnf = play("ATTACK", "ATTACK", "ATTACK", "BALANCED", "SAVE");
    assert(!getRaceOutlook(createTrainingRetry(dnf, 5).race).finishReachable);
    const retry = createTrainingRetry(dnf, 4).race;
    assert(getRaceOutlook(retry).finishReachable && !getRaceOutlook(retry).targetReachable);
    assert(togglePitStop(retry));
    drive(retry, "SAVE");
    close(retry.totalTime, 434.974159);
    assert(retry.actionHistory.length === 5 && !analyzeRace(retry).criticalDecision);
});

test("Historical retry uses frozen conditions and preserves a suspended GP", () => {
    const gp = startSeasonRace();
    assert(suspendSeasonRace(gp));
    const saved = serializeGame(gameState);
    const { car, track } = play();
    const source = createRace({ ...track, baseLapTime: 90, laps: 3 }, car, {
        type: RACE_TYPE.TRAINING, initialFuel: 42, initialTyres: 80, targetTimeExclusive: 290
    });
    source.status = RACE_STATUS.DECISION;
    drive(source, "BALANCED");
    source.track = { ...track };
    source.car = { ...car, configuration: { p: 1, a: 1, h: 1 } };
    const copy = createTrainingRetry(source, 2);
    assert(copy.race.track.laps === 3 && copy.race.track.baseLapTime === 90);
    assert(copy.race.car.configuration.p === 0.5 && copy.goals.targetTimeExclusive === 290);
    assert(copy.race.initialState.fuel === 42 && copy.race.initialState.tyres === 80);
    drive(copy.race, "BALANCED");
    close(copy.race.totalTime, source.totalTime);
    assert(!completeSeasonRace(copy.race) && gameState.race === gp && serializeGame(gameState) === saved);
});

test("Experiments require a completed training attempt and valid inputs", () => {
    const gp = drive(startSeasonRace(), "ATTACK");
    for (const race of [gp, play("SAVE")]) {
        assert(!twoLapExercise(race) && !memoPaths(race) && !checkMemoPrediction(race, 0, true));
    }
    const race = drive(play(), "BALANCED");
    assert(!twoLapExercise(race, 3) && !memoPaths(race, -1) && !checkMemoPrediction(race, 0));
});

test("All six choices in three two-lap examples agree with exhaustive search", () => {
    const race = drive(play(), "BALANCED");
    for (const index of [0, 1, 2]) {
        const exercise = twoLapExercise(race, index);
        assert(exercise.state.lap === 4 && exercise.options.length === 6);
        close(exercise.minimumTime, enumerate({ ...race, initialState: exercise.state }).minimum);
        for (const option of exercise.options) {
            const step = simulateLap(exercise.state, option.action, race.car, race.track);
            assert(step.valid === option.valid);
            if (!step.valid) {
                assert(option.total === Infinity && option.reason === step.reason);
                continue;
            }
            const last = enumerate({ ...race, initialState: step.nextState }).minimum;
            if (!Number.isFinite(last)) assert(option.total === Infinity);
            else close(option.total, step.lapTime + last);
        }
    }
});

test("The fastest lap can lose 2.1 s and arithmetic is assessed independently", () => {
    const task = twoLapExercise(drive(play(), "ATTACK"));
    assert(task.state.fuel === 24 && task.state.tyres === 34);
    const fast = checkTwoLapChoice(task, 0, "170,950");
    assert(!fast.optimal && fast.sumCorrect);
    close(fast.loss, 2.1);
    const best = checkTwoLapChoice(task, 2, "1");
    assert(best.optimal && !best.sumCorrect && best.loss === 0);
    assert(checkTwoLapChoice(task, 2, "168.850").sumCorrect);
    assert(checkTwoLapChoice(task, 2).sumCorrect === null);
    assert(!checkTwoLapChoice(task, 6) && !checkTwoLapChoice(task, 2, "NaN"));
});

test("Legal dead ends and rejected laps have no finite regret", () => {
    const race = drive(play(), "ATTACK");
    const task = twoLapExercise(race, 2);
    assert(!task.options[0].valid && task.options[2].valid && !task.options[2].continuationFeasible);
    for (const index of [0, 2]) {
        const answer = checkTwoLapChoice(task, index);
        assert(answer.loss === null && !answer.optimal && answer.sumCorrect === null);
    }
    assert(checkTwoLapChoice(task, 5).optimal);
});

test("Matching states reuse Bellman values but keep different elapsed times", () => {
    const race = drive(play(), "SAVE");
    const report = checkMemoPrediction(race, 0, true);
    const [a, b] = report.paths;
    assert(report.correct && !a.reused && b.reused && a.newStates === 7 && b.newStates === 0);
    assert(a.state.lap === 4 && a.state.fuel === 16 && a.state.tyres === 20);
    assert(JSON.stringify(a.state) === JSON.stringify(b.state));
    close(a.minimumTime, 186.449664);
    close(a.minimumTime, b.minimumTime);
    close(a.elapsed - b.elapsed, 2.1);
    close(a.bestTotalTime - b.bestTotalTime, 2.1);
    assert(!checkMemoPrediction(race, 0, false).correct);
});

test("A tyre change prevents root reuse even at the same lap and fuel", () => {
    const race = drive(play(), "ATTACK");
    const report = checkMemoPrediction(race, 1, false);
    const [a, b] = report.paths;
    assert(report.correct && !b.reused && b.newStates === 4);
    assert(a.state.fuel === b.state.fuel && a.state.tyres !== b.state.tyres);
    const independent = solveBellman(b.state, race.car, race.track);
    close(b.minimumTime, independent.minimumTime);
    assert(b.newStates < independent.statesEvaluated);
});

test("Every batch starts fresh and terminal states require no cache entry", () => {
    const { car, track } = play();
    const state = { lap: 5, fuel: 0, tyres: 30 };
    const end = { ...state, lap: 6 };
    const [a, b, c, d] = evaluateBellmanStates([state, state, end, end], car, track);
    assert(a.minimumTime === Infinity && !a.reused && b.reused && b.minimumTime === Infinity);
    assert(c.minimumTime === 0 && !d.reused && d.newStates === 0);
    assert(!evaluateBellmanStates([state], car, track)[0].reused);
});

test("Experiments preserve the result, historical snapshot, suspended GP and official bytes", () => {
    const gp = startSeasonRace();
    assert(suspendSeasonRace(gp));
    const saveBefore = serializeGame(gameState);
    const race = drive(play(), "ATTACK");
    const before = JSON.stringify(race);
    const task = twoLapExercise(race);
    checkTwoLapChoice(task, 1);
    checkMemoPrediction(race, 0, true);
    checkMemoPrediction(race, 1, true);
    assert(JSON.stringify(race) === before && gameState.race === gp && serializeGame(gameState) === saveBefore);
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
