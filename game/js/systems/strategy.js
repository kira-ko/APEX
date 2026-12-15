import { simulateLap } from "../optimization/model.js";

import { solveBellman } from "../optimization/bellman.js";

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

