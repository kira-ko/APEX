import { TRAINING_SETTINGS } from "../data/training.js";
import { createRace, executeLap, completeLap, RACE_STATUS, RACE_TYPE } from "./race.js";

// Stable across languages, track changes and repeated attempts.
export const TRAINING_SCENARIO = "preseason";

// The caller owns this session. It never replaces a live or suspended season race.
export function createTrainingSession() {
    const { track, car, initialFuel, initialTyres, targetTimeExclusive } = TRAINING_SETTINGS;
    return startTesting(track, car, initialFuel, initialTyres, targetTimeExclusive);
}

function startTesting(track, car, initialFuel, initialTyres, targetTimeExclusive) {
    const race = createRace(track, car, {
        type: RACE_TYPE.TRAINING,
        initialFuel,
        initialTyres,
        targetTimeExclusive
    });

    race.status = RACE_STATUS.DECISION;

    return { scenarioId: TRAINING_SCENARIO, race, goals: race.conditions.goals };
}

// Rebuild the prefix through the same transitions as a live lap. The chosen
// action is selected, not executed. The original attempt stays intact.
export function createTrainingRetry(source, lap) {
    if (source?.type !== RACE_TYPE.TRAINING || !Number.isInteger(lap) || lap < 1
        || ![RACE_STATUS.FINISHED, RACE_STATUS.DNF].includes(source.status)) return null;
    const entry = source.actionHistory[lap - 1] ?? source.failedAttempt;
    if (entry?.lap !== lap) return null;

    const { initialState, car, track, goals } = source.conditions;
    const session = startTesting(track, car, initialState.fuel, initialState.tyres, goals.targetTimeExclusive);
    const { race } = session;
    for (const step of source.actionHistory.slice(0, lap - 1)) {
        race.selectedAction = { ...step.action };
        if (!executeLap(race).valid || !completeLap(race)) return null;
    }
    if (race.lap !== lap || race.fuel !== entry.stateBefore.fuel
        || race.tyres !== entry.stateBefore.tyres || race.totalTime !== entry.elapsedBefore) return null;
    race.selectedAction = { ...entry.action };
    return session;
}
