import { solveBellman } from "../game/js/optimization/bellman.js";

import { simulateLap } from "../game/js/optimization/model.js";

import { TRACKS } from "../game/js/data/tracks.js";

import { DRIVING_MODES } from "../game/js/data/settings.js";

import {
    analyzeRace
} from "../game/js/systems/raceAnalysis.js";

import {
    createRace,
    selectDrivingMode,
    togglePitStop,
    executeLap,
    completeLap,
    RACE_STATUS
} from "../game/js/systems/race.js";

const results = document.getElementById("results");
const summary = document.getElementById("summary");

const track = TRACKS[0];

const initialState = {
    lap: 1,
    fuel: 100,
    tyres: 100
};

function createCar(p, a, h) {
    return {
        configuration: { p, a, h }
    };
}

const defaultCar = createCar(0.5, 0.5, 0.5);

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function approximatelyEqual(a, b) {
    return Math.abs(a - b) < 0.000001;
}

function test(name, testFunction) {
    const row = document.createElement("p");

    try {
        testFunction();

        passed++;
        row.className = "passed";
        row.textContent = `PASS / ${name}`;

    } catch (error) {
        failed++;
        row.className = "failed";
        row.textContent = `FAIL / ${name}: ${error.message}`;

        console.error(name, error);
    }

    results.appendChild(row);
}

test("B01 — Default car optimal strategy", function () {

    const result = solveBellman(
        initialState,
        defaultCar,
        track
    );

    assert(result.feasible, "Strategy must be feasible");

    assert(
        result.strategy.length === 8,
        "Expected eight laps"
    );

    assert(
        approximatelyEqual(
            result.minimumTime,
            660.3986548509107
        ),
        "Incorrect minimum time"
    );

    console.log("Default car:", result);

    console.table(result.strategy.map(function (entry) {
        return {
            lap: entry.lap,
            mode: entry.action.mode,
            pitStop: entry.action.pitStop,
            lapTime: entry.lapTime.toFixed(3),
            fuel: entry.stateAfter.fuel,
            tyres: entry.stateAfter.tyres
        };
    }));
});

test("B02 — Configuration A", function () {

    const car = createCar(0.8, 0.2, 0.3);

    const result = solveBellman(
        initialState,
        car,
        track
    );

    assert(result.feasible, "Strategy must be feasible");

    assert(
        approximatelyEqual(
            result.minimumTime,
            641.8799943426169
        ),
        "Incorrect minimum time"
    );

    console.log("Configuration A:", result);
});

test("B03 — Configuration B", function () {

    const car = createCar(0.5, 0.9, 0.6);

    const result = solveBellman(
        initialState,
        car,
        track
    );

    assert(result.feasible, "Strategy must be feasible");

    assert(
        approximatelyEqual(
            result.minimumTime,
            624.8615747899979
        ),
        "Incorrect minimum time"
    );

    console.log("Configuration B:", result);
});

test("B04 — Finished race", function () {

    const result = solveBellman(
        { lap: 9, fuel: 0, tyres: 0 },
        defaultCar,
        track
    );

    assert(result.feasible, "Race is already completed");
    assert(result.minimumTime === 0, "Expected zero time");
    assert(result.strategy.length === 0, "Strategy must be empty");
});

test("B05 — Impossible race completion", function () {

    const result = solveBellman(
        { lap: 8, fuel: 5, tyres: 100 },
        defaultCar,
        track
    );

    assert(!result.feasible, "No feasible strategy expected");

    assert(
        result.minimumTime === Infinity,
        "Expected infinite cost"
    );
});

test("B06 — Exact resources on final lap", function () {

    const result = solveBellman(
        { lap: 8, fuel: 6, tyres: 8 },
        defaultCar,
        track
    );

    assert(result.feasible, "Finishing must be possible");

    assert(
        result.strategy[0].action.mode === "SAVE",
        "Expected SAVE mode"
    );

    assert(result.finalState.fuel === 0, "Incorrect fuel");
    assert(result.finalState.tyres === 0, "Incorrect tyres");
});

test("B07 — Optimal strategy replay", function () {

    const solution = solveBellman(
        initialState,
        defaultCar,
        track
    );

    let state = { ...initialState };
    let totalTime = 0;

    for (const entry of solution.strategy) {

        const result = simulateLap(
            state,
            entry.action,
            defaultCar,
            track
        );

        assert(result.valid, "Optimal action must be valid");

        totalTime += result.lapTime;

        state = { ...result.nextState };
    }

    assert(state.lap === 9, "Race must be completed");

    assert(
        approximatelyEqual(
            totalTime,
            solution.minimumTime
        ),
        "Simulation time differs from Bellman result"
    );
});

test("B08 — Mid-race reoptimization", function () {

    const solution = solveBellman(
        initialState,
        defaultCar,
        track
    );

    const firstLap = solution.strategy[0];

    const remaining = solveBellman(
        firstLap.stateAfter,
        defaultCar,
        track
    );

    assert(remaining.feasible, "Remaining race must be feasible");

    assert(
        remaining.strategy.length === 7,
        "Expected seven remaining laps"
    );

    assert(
        approximatelyEqual(
            firstLap.lapTime + remaining.minimumTime,
            solution.minimumTime
        ),
        "Bellman optimality principle violated"
    );
});

const testActions = Object.keys(DRIVING_MODES)
    .flatMap(function (mode) {
        return [false, true].map(function (pitStop) {
            return {
                mode: mode,
                pitStop: pitStop
            };
        });
    });

function solveBruteForce(initialState, car, track) {

    let validStrategies = 0;
    let transitionsEvaluated = 0;

    function search(state) {

        if (state.lap > track.laps) {
            validStrategies++;
            return 0;
        }

        let bestTime = Infinity;

        for (const action of testActions) {

            transitionsEvaluated++;

            const result = simulateLap(
                state,
                action,
                car,
                track
            );

            if (!result.valid) {
                continue;
            }

            const totalTime =
                result.lapTime + search(result.nextState);

            bestTime = Math.min(
                bestTime,
                totalTime
            );
        }

        return bestTime;
    }

    const minimumTime = search(initialState);

    return {
        minimumTime: minimumTime,
        validStrategies: validStrategies,
        transitionsEvaluated: transitionsEvaluated
    };
}

function compareAlgorithms(car, expectedStrategies) {

    const bellmanStart = performance.now();

    const bellman = solveBellman(
        initialState,
        car,
        track
    );

    const bellmanDuration =
        performance.now() - bellmanStart;


    const bruteForceStart = performance.now();

    const bruteForce = solveBruteForce(
        initialState,
        car,
        track
    );

    const bruteForceDuration =
        performance.now() - bruteForceStart;


    assert(
        approximatelyEqual(
            bellman.minimumTime,
            bruteForce.minimumTime
        ),
        "Bellman and brute force results differ"
    );

    assert(
        bruteForce.validStrategies === expectedStrategies,
        "Incorrect number of valid strategies"
    );

    const bellmanTransitions =
        bellman.statesEvaluated * testActions.length;

    assert(
        bellmanTransitions < bruteForce.transitionsEvaluated,
        "Bellman must require fewer transitions"
    );

    console.table([
        {
            algorithm: "Bellman",
            minimumTime: bellman.minimumTime.toFixed(6),
            transitions: bellmanTransitions,
            durationMs: bellmanDuration.toFixed(3)
        },

        {
            algorithm: "Brute Force",
            minimumTime: bruteForce.minimumTime.toFixed(6),
            transitions: bruteForce.transitionsEvaluated,
            durationMs: bruteForceDuration.toFixed(3)
        }
    ]);

    console.log("Valid strategies:", bruteForce.validStrategies);

    console.log("Bellman states:", bellman.statesEvaluated);

    console.log(
        "Transition reduction:",
        (
            bruteForce.transitionsEvaluated
            / bellmanTransitions
        ).toFixed(2) + "x"
    );
}

test("B09 — Brute force comparison / Default car", function () {

    compareAlgorithms(
        defaultCar,
        1625702
    );
});

test("B10 — Brute force comparison / Configuration A", function () {

    compareAlgorithms(
        createCar(0.8, 0.2, 0.3),
        1205034
    );
});

test("B11 — Brute force comparison / Configuration B", function () {

    compareAlgorithms(
        createCar(0.5, 0.9, 0.6),
        1652094
    );
});

function solveGreedy(initialState, car, track) {

    let state = { ...initialState };
    let totalTime = 0;

    const strategy = [];

    while (state.lap <= track.laps) {

        let bestAction = null;
        let bestResult = null;

        for (const action of testActions) {

            const result = simulateLap(
                state,
                action,
                car,
                track
            );

            if (!result.valid) {
                continue;
            }

            if (
                bestResult === null
                || result.lapTime < bestResult.lapTime
            ) {
                bestAction = { ...action };
                bestResult = result;
            }
        }

        if (bestResult === null) {

            return {
                feasible: false,
                totalTime: totalTime,
                completedLaps: strategy.length,
                strategy: strategy,
                finalState: state
            };
        }

        strategy.push({
            lap: state.lap,
            action: bestAction,
            lapTime: bestResult.lapTime,
            stateAfter: { ...bestResult.nextState }
        });

        totalTime += bestResult.lapTime;

        state = {
            ...bestResult.nextState
        };
    }

    return {
        feasible: true,
        totalTime: totalTime,
        completedLaps: strategy.length,
        strategy: strategy,
        finalState: state
    };
}

test("B12 — Greedy strategy vs Bellman", function () {

    const car = createCar(0.8, 0.2, 0.3);

    const greedy = solveGreedy(
        initialState,
        car,
        track
    );

    const bellman = solveBellman(
        initialState,
        car,
        track
    );

    assert(
        !greedy.feasible,
        "Greedy strategy must fail in this scenario"
    );

    assert(
        greedy.completedLaps === 6,
        "Expected six completed laps"
    );

    assert(
        greedy.finalState.fuel === 4,
        "Incorrect remaining fuel"
    );

    assert(
        bellman.feasible,
        "Bellman must find a feasible strategy"
    );

    console.log("Greedy result:", greedy);
    console.log("Bellman result:", bellman);

    console.table(greedy.strategy.map(function (entry) {
        return {
            lap: entry.lap,
            mode: entry.action.mode,
            pitStop: entry.action.pitStop,
            fuel: entry.stateAfter.fuel,
            tyres: entry.stateAfter.tyres
        };
    }));
});

test("B13 — Optimal race analysis", function () {

    const race = createRace(track, defaultCar);

    race.status = RACE_STATUS.DECISION;

    const optimal = solveBellman(
        initialState,
        defaultCar,
        track
    );

    for (const entry of optimal.strategy) {

        selectDrivingMode(race, entry.action.mode);

        if (entry.action.pitStop) {
            togglePitStop(race);
        }

        executeLap(race);
        completeLap(race);
    }

    const analysis = analyzeRace(race);

    assert(analysis.finished, "Race must be finished");

    assert(
        approximatelyEqual(analysis.totalTimeLoss, 0),
        "Optimal strategy must have no time loss"
    );

    assert(
        analysis.keyDecisions.length === 0,
        "Optimal strategy must have no costly decisions"
    );
});

test("B14 — Suboptimal race analysis", function () {

    const race = createRace(track, defaultCar);

    race.status = RACE_STATUS.DECISION;

    const strategy = [
        "ATTACK",
        "BALANCED",
        "BALANCED",
        "BALANCED",
        "BALANCED",
        "BALANCED",
        "BALANCED",
        "ATTACK"
    ];

    strategy.forEach(function (mode, index) {

        selectDrivingMode(race, mode);

        if (index === 4) {
            togglePitStop(race);
        }

        executeLap(race);
        completeLap(race);
    });

    const analysis = analyzeRace(race);

    assert(analysis.finished, "Race must be finished");

    assert(
        approximatelyEqual(analysis.totalTimeLoss, 15),
        "Expected 15 seconds of strategic loss"
    );

    const decisionsLoss = analysis.decisions.reduce(
        function (total, entry) {

            return total + (entry.timeLoss || 0);

        },
        0
    );

    assert(
        approximatelyEqual(
            decisionsLoss,
            analysis.totalTimeLoss
        ),
        "Individual losses must match total loss"
    );
});

test("B15 — DNF analysis", function () {

    const race = createRace(track, defaultCar);

    race.status = RACE_STATUS.DECISION;

    selectDrivingMode(race, "ATTACK");

    for (let i = 0; i < 4; i++) {

        executeLap(race);
        completeLap(race);
    }

    executeLap(race);

    const analysis = analyzeRace(race);

    assert(!analysis.finished, "Race must not be finished");

    assert(
        analysis.totalTimeLoss === null,
        "DNF must not have a final time loss"
    );

    assert(
        analysis.feasible,
        "A feasible initial strategy must exist"
    );
});

test("B16 — Irreversible strategy decision", function () {

    const race = createRace(track, defaultCar);

    race.status = RACE_STATUS.DECISION;

    selectDrivingMode(race, "ATTACK");

    for (let i = 0; i < 7; i++) {

        if (i === 4) {
            togglePitStop(race);
        }

        executeLap(race);
        completeLap(race);
    }

    executeLap(race);

    const analysis = analyzeRace(race);

    assert(!analysis.finished, "Expected DNF");

    assert(
        analysis.criticalDecision !== null,
        "Expected a critical decision"
    );

    assert(
        analysis.criticalDecision.lap === 7,
        "Expected loss of feasibility on lap seven"
    );
});

summary.textContent =
    `RESULT / ${passed} passed, ${failed} failed`;

summary.className = failed === 0
    ? "passed"
    : "failed";

console.log("Bellman test results:", {
    passed: passed,
    failed: failed
});

