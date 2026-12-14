import { simulateLap } from "../game/js/optimization/model.js";

import { TRACKS } from "../game/js/data/tracks.js";

const results = document.getElementById("results");
const summary = document.getElementById("summary");

const car = {
    configuration: {
        p: 0.5,
        a: 0.5,
        h: 0.5
    }
};

const track = TRACKS[0];

const initialState = {
    lap: 1,
    fuel: 100,
    tyres: 100
};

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

test("T01 — ATTACK mode", function () {
    const result = simulateLap(
        initialState,
        { mode: "ATTACK", pitStop: false },
        car,
        track
    );

    assert(result.valid, "Action must be valid");
    assert(result.fuelConsumption === 14, "Incorrect fuel consumption");
    assert(result.tyreWear === 22, "Incorrect tyre wear");
    assert(approximatelyEqual(result.lapTime, 78.17483185636384),
        "Incorrect lap time");

    assert(result.nextState.lap === 2, "Incorrect lap");
    assert(result.nextState.fuel === 86, "Incorrect fuel");
    assert(result.nextState.tyres === 78, "Incorrect tyres");
});

test("T02 — BALANCED mode", function () {
    const result = simulateLap(
        initialState,
        { mode: "BALANCED", pitStop: false },
        car,
        track
    );

    assert(result.valid, "Action must be valid");
    assert(result.fuelConsumption === 10, "Incorrect fuel consumption");
    assert(result.tyreWear === 14, "Incorrect tyre wear");
    assert(approximatelyEqual(result.lapTime, 83.17483185636384),
        "Incorrect lap time");
});

test("T03 — SAVE mode", function () {
    const result = simulateLap(
        initialState,
        { mode: "SAVE", pitStop: false },
        car,
        track
    );

    assert(result.valid, "Action must be valid");
    assert(result.fuelConsumption === 6, "Incorrect fuel consumption");
    assert(result.tyreWear === 8, "Incorrect tyre wear");
    assert(approximatelyEqual(result.lapTime, 89.17483185636384),
        "Incorrect lap time");
});

test("T04 — Tyre degradation penalty", function () {
    const state = {
        lap: 4,
        fuel: 60,
        tyres: 30
    };

    const result = simulateLap(
        state,
        { mode: "BALANCED", pitStop: false },
        car,
        track
    );

    assert(result.valid, "Action must be valid");

    assert(
        approximatelyEqual(result.lapTime, 86.17483185636384),
        "Incorrect tyre penalty"
    );
});

test("T05 — Pit stop", function () {
    const state = {
        lap: 4,
        fuel: 60,
        tyres: 30
    };

    const result = simulateLap(
        state,
        { mode: "BALANCED", pitStop: true },
        car,
        track
    );

    assert(result.valid, "Action must be valid");
    assert(result.nextState.tyres === 86, "Tyres must be replaced");
    assert(result.nextState.fuel === 50, "Pit stop must not add fuel");

    assert(
        approximatelyEqual(result.lapTime, 103.17483185636384),
        "Incorrect pit stop time"
    );
});

test("T06 — Insufficient fuel", function () {
    const state = {
        lap: 7,
        fuel: 5,
        tyres: 100
    };

    const result = simulateLap(
        state,
        { mode: "ATTACK", pitStop: false },
        car,
        track
    );

    assert(!result.valid, "Action must be invalid");

    assert(
        result.reason === "INSUFFICIENT_FUEL",
        "Incorrect rejection reason"
    );
});

test("T07 — Insufficient tyres", function () {
    const state = {
        lap: 5,
        fuel: 60,
        tyres: 5
    };

    const result = simulateLap(
        state,
        { mode: "ATTACK", pitStop: false },
        car,
        track
    );

    assert(!result.valid, "Action must be invalid");

    assert(
        result.reason === "INSUFFICIENT_TYRES",
        "Incorrect rejection reason"
    );
});

test("T08 — Pit stop recovery", function () {
    const state = {
        lap: 5,
        fuel: 60,
        tyres: 5
    };

    const result = simulateLap(
        state,
        { mode: "ATTACK", pitStop: true },
        car,
        track
    );

    assert(result.valid, "Pit stop must restore tyres");
    assert(result.nextState.tyres === 78, "Incorrect tyre condition");
    assert(result.nextState.fuel === 46, "Incorrect fuel");
});

test("T09 — Exact resources on final lap", function () {
    const state = {
        lap: 8,
        fuel: 6,
        tyres: 8
    };

    const result = simulateLap(
        state,
        { mode: "SAVE", pitStop: false },
        car,
        track
    );

    assert(result.valid, "Exact resources must be sufficient");
    assert(result.nextState.fuel === 0, "Incorrect fuel");
    assert(result.nextState.tyres === 0, "Incorrect tyres");
    assert(result.nextState.lap === 9, "Race must be completed");
});

test("T10 — Race already finished", function () {
    const state = {
        lap: 9,
        fuel: 100,
        tyres: 100
    };

    const result = simulateLap(
        state,
        { mode: "BALANCED", pitStop: false },
        car,
        track
    );

    assert(!result.valid, "Extra lap must be rejected");

    assert(
        result.reason === "RACE_FINISHED",
        "Incorrect rejection reason"
    );
});

test("T11 — Invalid driving mode", function () {
    const result = simulateLap(
        initialState,
        { mode: "TURBO", pitStop: false },
        car,
        track
    );

    assert(!result.valid, "Unknown mode must be rejected");

    assert(
        result.reason === "INVALID_ACTION",
        "Incorrect rejection reason"
    );
});

test("T12 — State immutability", function () {
    const state = {
        lap: 1,
        fuel: 100,
        tyres: 100
    };

    const before = JSON.stringify(state);

    simulateLap(
        state,
        { mode: "ATTACK", pitStop: false },
        car,
        track
    );

    assert(
        JSON.stringify(state) === before,
        "Original state was modified"
    );
});

test("T13 — Deterministic simulation", function () {
    const action = {
        mode: "ATTACK",
        pitStop: false
    };

    const first = simulateLap(initialState, action, car, track);

    const second = simulateLap(initialState, action, car, track);

    assert(
        JSON.stringify(first) === JSON.stringify(second),
        "Identical inputs must produce identical results"
    );
});

test("T14 — Car configuration affects performance", function () {
    const carA = {
        configuration: {
            p: 0.8,
            a: 0.2,
            h: 0.3
        }
    };

    const carB = {
        configuration: {
            p: 0.5,
            a: 0.9,
            h: 0.6
        }
    };

    const action = {
        mode: "ATTACK",
        pitStop: false
    };

    const resultA = simulateLap(initialState, action, carA, track);
    const resultB = simulateLap(initialState, action, carB, track);

    assert(resultA.valid && resultB.valid, "Both actions must be valid");

    assert(
        resultA.fuelConsumption !== resultB.fuelConsumption,
        "Configuration must affect fuel consumption"
    );

    assert(
        resultA.tyreWear !== resultB.tyreWear,
        "Configuration must affect tyre wear"
    );

    assert(
        !approximatelyEqual(resultA.lapTime, resultB.lapTime),
        "Configuration must affect lap time"
    );
});

test("T15 — Track affects performance", function () {
    const action = {
        mode: "ATTACK",
        pitStop: false
    };

    const resultA = simulateLap(initialState, action, car, TRACKS[0]);
    const resultB = simulateLap(initialState, action, car, TRACKS[1]);

    assert(resultA.valid && resultB.valid, "Both actions must be valid");

    assert(
        !approximatelyEqual(resultA.lapTime, resultB.lapTime),
        "Track must affect lap time"
    );

    assert(
        resultA.tyreWear !== resultB.tyreWear,
        "Track must affect tyre wear"
    );
});

summary.textContent =
    `RESULT / ${passed} passed, ${failed} failed`;

summary.className = failed === 0 ? "passed" : "failed";

console.log("Model test results:", {
    passed: passed,
    failed: failed
});

