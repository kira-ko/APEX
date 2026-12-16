import { simulateLap } from "../optimization/model.js";

import { solveBellman } from "../optimization/bellman.js";
import { DRIVING_MODES } from "../data/settings.js";
import { RACE_STATUS, RACE_TYPE } from "./race.js";

export const PREDICTIONS = Object.freeze(["A", "B", "tie", "neither"]);

// Evaluate the two proposed first actions only. The suffix stays private to Bellman.
export function compareTrainingActions(race, a, b, prediction) {
    if (race.type !== RACE_TYPE.TRAINING || race.status !== RACE_STATUS.DECISION
        || !PREDICTIONS.includes(prediction)
        || ![a, b].every(action => action && Object.hasOwn(DRIVING_MODES, action.mode)
            && typeof action.pitStop === "boolean")
        || (a.mode === b.mode && a.pitStop === b.pitStop)) return null;

    const { car, track, goals } = race.conditions;
    const state = { lap: race.lap, fuel: race.fuel, tyres: race.tyres };
    const elapsed = race.totalTime;
    const branches = [a, b].map(action => {
        const result = evaluateStrategyAction(state, action, car, track);
        const finishReachable = result.valid && result.continuationFeasible;
        const fromHere = finishReachable ? result.lapTime + result.remainingTime : Infinity;
        const bestTotalTime = elapsed + fromHere;
        return {
            ...result, action: { ...action }, finishReachable, fromHere, bestTotalTime,
            targetReachable: bestTotalTime < goals.targetTimeExclusive
        };
    });

    const [left, right] = branches;
    let outcome;
    if (!left.finishReachable && !right.finishReachable) outcome = "neither";
    else if (Math.abs(left.fromHere - right.fromHere) < 1e-8) outcome = "tie";
    else outcome = left.fromHere < right.fromHere ? "A" : "B";

    return {
        state, elapsed, branches, prediction, outcome, correct: prediction === outcome,
        gap: left.finishReachable && right.finishReachable
            ? Math.abs(left.fromHere - right.fromHere) : null
    };
}

export function evaluateStrategyAction(
    state,
    action,
    car,
    track
) {

    const result = simulateLap(
        state,
        action,
        car,
        track
    );

    if (!result.valid) {
        return {
            valid: false,
            reason: result.reason
        };
    }

    const continuation = solveBellman(
        result.nextState,
        car,
        track
    );

    return {
        valid: true,

        action: { ...action },

        nextState: { ...result.nextState },

        lapTime: result.lapTime,

        fuelConsumption: result.fuelConsumption,

        tyreWear: result.tyreWear,

        continuationFeasible: continuation.feasible,

        remainingTime: continuation.minimumTime
    };
}

