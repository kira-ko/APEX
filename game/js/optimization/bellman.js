import { DRIVING_MODES } from "../data/settings.js";

import { simulateLap } from "./model.js";

const ACTIONS = Object.keys(DRIVING_MODES)
    .flatMap(function (mode) {
        return [false, true].map(function (pitStop) {
            return {
                mode: mode,
                pitStop: pitStop
            };
        });
    });

function createSolver(car, track) {
    const memo = new Map();

    function getKey(state) {
        return `${state.lap}:${state.fuel}:${state.tyres}`;
    }

    function solve(state) {

        // Terminal state

        if (state.lap > track.laps) {
            return 0;
        }

        // Check previously calculated states

        const key = getKey(state);

        if (memo.has(key)) {
            return memo.get(key).value;
        }

        let bestValue = Infinity;
        let bestAction = null;
        let bestResult = null;

        // Evaluate all possible actions

        for (const action of ACTIONS) {

            const result = simulateLap(
                state,
                action,
                car,
                track
            );

            if (!result.valid) {
                continue;
            }

            const futureValue = solve(result.nextState);

            const totalValue =
                result.lapTime + futureValue;

            if (totalValue < bestValue) {

                bestValue = totalValue;

                bestAction = { ...action };

                bestResult = result;
            }
        }

        // Save the optimal decision for this state

        memo.set(key, {
            value: bestValue,
            action: bestAction,
            result: bestResult
        });

        return bestValue;
    }

    return { solve, memo, getKey };
}

// Each batch owns its cache. Count actual new nonterminal states, including
// recursive calls, and distinguish a cached root from a terminal return.
export function evaluateBellmanStates(states, car, track) {
    const { solve, memo, getKey } = createSolver(car, track);
    return states.map(state => {
        const before = memo.size;
        const reused = memo.has(getKey(state));
        const minimumTime = solve(state);
        return { minimumTime, reused, newStates: memo.size - before };
    });
}

export function solveBellman(initialState, car, track) {
    const { solve, memo, getKey } = createSolver(car, track);
    const minimumTime = solve(initialState);

    // Check whether finishing is possible

    if (!Number.isFinite(minimumTime)) {
        return {
            feasible: false,
            minimumTime: Infinity,
            strategy: [],
            statesEvaluated: memo.size
        };
    }

    // Reconstruct the optimal strategy

    const strategy = [];

    let currentState = { ...initialState };

    while (currentState.lap <= track.laps) {

        const entry = memo.get(getKey(currentState));

        strategy.push({
            lap: currentState.lap,

            stateBefore: { ...currentState },

            action: { ...entry.action },

            lapTime: entry.result.lapTime,

            fuelConsumption: entry.result.fuelConsumption,

            tyreWear: entry.result.tyreWear,

            stateAfter: { ...entry.result.nextState }
        });

        currentState = {
            ...entry.result.nextState
        };
    }

    return {
        feasible: true,
        minimumTime: minimumTime,
        strategy: strategy,
        finalState: currentState,
        statesEvaluated: memo.size
    };
}

