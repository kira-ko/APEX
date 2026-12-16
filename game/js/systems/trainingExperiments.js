import { DRIVING_MODES } from "../data/settings.js";
import { evaluateBellmanStates, solveBellman } from "../optimization/bellman.js";
import { simulateLap } from "../optimization/model.js";
import { RACE_STATUS, RACE_TYPE } from "./race.js";
import { evaluateStrategyAction } from "./strategy.js";

// Only the players' hypothetical opening actions are prescribed. Derive
// every resource, elapsed time and continuation from the race snapshot.
const attack = { mode: "ATTACK", pitStop: false };
const balanced = { mode: "BALANCED", pitStop: false };
const openings = [
    [balanced, balanced, balanced],
    [attack, attack, balanced],
    [attack, attack, attack]
];
const alternate = [
    [balanced, attack, attack],
    [attack, attack, { ...balanced, pitStop: true }]
];

function simulateOpening(race, actions) {
    if (race.type !== RACE_TYPE.TRAINING || !actions
        || ![RACE_STATUS.FINISHED, RACE_STATUS.DNF].includes(race.status)) return null;
    const { initialState, car, track } = race.conditions;
    let state = initialState;
    let elapsed = 0;
    for (const action of actions) {
        const lap = simulateLap(state, action, car, track);
        if (!lap.valid) return null;
        state = lap.nextState;
        elapsed += lap.lapTime;
    }
    if (state.lap !== track.laps - 1) return null;
    return { actions: actions.map(action => ({ ...action })), state, elapsed };
}

export function twoLapExercise(race, index = 0) {
    if (!Number.isInteger(index)) return null;
    const opening = simulateOpening(race, openings[index]);
    if (!opening) return null;
    const { car, track } = race.conditions;
    const options = Object.keys(DRIVING_MODES).flatMap(mode => [false, true].map(pitStop => {
        const action = { mode, pitStop };
        const step = evaluateStrategyAction(opening.state, action, car, track);
        const total = step.continuationFeasible ? step.lapTime + step.remainingTime : Infinity;
        return { action, ...step, total };
    }));
    const { minimumTime } = solveBellman(opening.state, car, track);
    return { ...opening, options, minimumTime };
}

export function memoPaths(race, index = 0) {
    if (!Number.isInteger(index)) return null;
    const a = simulateOpening(race, openings[1]);
    const b = simulateOpening(race, alternate[index]);
    return a && b ? [a, b] : null;
}

export function checkTwoLapChoice(exercise, index, input = "") {
    const option = Number.isInteger(index) && exercise.options[index];
    if (!option) return null;
    const text = input.trim().replace(",", ".");
    let sumCorrect = null;
    if (Number.isFinite(option.total) && text) {
        if (!/^\d+(\.\d{1,3})?$/.test(text)) return null;
        // Adding two rounded terms can differ from the rounded total by 1 ms.
        const displayed = Math.round(option.lapTime * 1000) + Math.round(option.remainingTime * 1000);
        const answer = Math.round(Number(text) * 1000);
        sumCorrect = answer === displayed || answer === Math.round(option.total * 1000);
    }
    return {
        optimal: Math.abs(option.total - exercise.minimumTime) < 1e-8,
        loss: Number.isFinite(option.total) ? Math.max(0, option.total - exercise.minimumTime) : null,
        sumCorrect
    };
}

export function checkMemoPrediction(race, index, prediction) {
    if (typeof prediction !== "boolean") return null;
    const paths = memoPaths(race, index);
    if (!paths) return null;
    const { car, track } = race.conditions;
    const results = evaluateBellmanStates(paths.map(path => path.state), car, track);
    return {
        correct: prediction === results[1].reused,
        paths: paths.map((path, i) => ({
            ...path, ...results[i], bestTotalTime: path.elapsed + results[i].minimumTime
        }))
    };
}
