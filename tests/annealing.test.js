import {

    evaluateConfiguration,

    createAnnealingSession,

    acceptanceProbability,

    annealingStep

} from "../game/js/optimization/annealing.js";

import { createTutorialExperiment, inspectTutorialNeighbours, startTutorialSearch,
    continueTutorialSearch, temperatureExperiment } from "../game/js/systems/annealingTutorial.js";

import { setupEvent } from "../game/js/systems/setupRadio.js";
import { TRACKS } from "../game/js/data/tracks.js";

import {

    createSetupSession,

    runSetupAction,

    canRunSetupAction,

    finalizeSetup

} from "../game/js/systems/setup.js";

const results = document.getElementById("results");

const summary = document.getElementById("summary");

const track = TRACKS[0];

const car = {

    development: {
        engine: 1,
        aerodynamics: 1,
        suspension: 1
    },

    configuration: {
        p: 0.8,
        a: 0.2,
        h: 0.3
    }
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

        row.textContent =
            `FAIL / ${name}: ${error.message}`;

        console.error(name, error);
    }

    results.appendChild(row);
}

test("A01 — Bellman objective function", function () {

    const result = evaluateConfiguration(

        car.configuration,

        car,

        track
    );

    assert(

        approximatelyEqual(
            result,
            641.8799943426169
        ),

        "Incorrect objective value"
    );
});

test("A02 — Session initialization", function () {

    const session = createAnnealingSession(
        car,
        track,
        42
    );

    assert(
        session.temperature === 20,
        "Incorrect initial temperature"
    );

    assert(
        session.iteration === 0,
        "Incorrect initial iteration"
    );

    assert(
        session.currentTime === session.bestTime,
        "Initial solutions must match"
    );

    assert(
        session.history.length === 0,
        "History must be empty"
    );

    assert(
        session.evaluations === 1,
        "Expected one objective evaluation"
    );
});

test("A03 — Acceptance probability", function () {

    assert(

        acceptanceProbability(-5, 20) === 1,

        "Improving solution must be accepted"
    );

    assert(

        approximatelyEqual(

            acceptanceProbability(5, 20),

            0.7788007830714049
        ),

        "Incorrect acceptance probability"
    );

    assert(

        acceptanceProbability(5, 20)

        > acceptanceProbability(5, 1),

        "Higher temperature must increase probability"
    );
});

test("A04 — Cooling schedule", function () {

    const session = createAnnealingSession(
        car,
        track,
        42
    );

    annealingStep(session);

    assert(

        approximatelyEqual(
            session.temperature,
            19.2
        ),

        "Incorrect cooling"
    );

    assert(
        session.iteration === 1,
        "Incorrect iteration"
    );

    assert(
        session.history.length === 1,
        "History entry is missing"
    );
});

test("A05 — Accepting a worse solution", function () {

    const session = createAnnealingSession(
        car,
        track,
        42
    );

    const entry = annealingStep(session);

    assert(
        entry.delta > 0,
        "Expected a worse configuration"
    );

    assert(
        entry.accepted,
        "Worse configuration must be accepted"
    );

    assert(
        session.currentTime > session.bestTime,
        "Current and best solutions must differ"
    );

    assert(

        approximatelyEqual(
            session.bestTime,
            641.8799943426169
        ),

        "Best solution must not be lost"
    );

    console.log("Accepted worse solution:", entry);
});

test("A06 — Seed reproducibility", function () {

    const first = createAnnealingSession(
        car,
        track,
        42
    );

    const second = createAnnealingSession(
        car,
        track,
        42
    );

    for (let i = 0; i < 10; i++) {

        annealingStep(first);

        annealingStep(second);
    }

    assert(

        JSON.stringify(first.history)

        === JSON.stringify(second.history),

        "Identical seeds must produce identical experiments"
    );
});

test("A07 — Complete annealing experiment", function () {

    const session = createAnnealingSession(
        car,
        track,
        42
    );

    const initialBest = session.bestTime;

    let previousBest = session.bestTime;

    for (let i = 0; i < 100; i++) {

        const entry = annealingStep(session);

        for (const value of Object.values(entry.candidate)) {

            assert(
                value >= 0 && value <= 1,
                "Configuration outside valid range"
            );
        }

        assert(
            session.bestTime <= previousBest,
            "Best solution must not degrade"
        );

        previousBest = session.bestTime;
    }

    assert(
        session.bestTime < initialBest,
        "Expected configuration improvement"
    );

    assert(

        approximatelyEqual(
            session.bestTime,
            624.8615747899979
        ),

        "Unexpected best solution for seed 42"
    );

    assert(

        approximatelyEqual(
            session.temperature,
            20 * 0.96 ** 100
        ),

        "Incorrect final temperature"
    );

    console.log("Completed annealing session:", session);

    console.table(
        session.history.map(function (entry) {

            return {
                iteration: entry.iteration,
                temperature: entry.temperature.toFixed(2),
                candidateTime: entry.candidateTime?.toFixed(3),
                accepted: entry.accepted,
                newBest: entry.newBest,
                currentTime: entry.currentTime.toFixed(3),
                bestTime: entry.bestTime.toFixed(3)
            };
        })
    );

    console.log(
        "Best configuration:",
        session.bestConfiguration
    );

    console.log(
        "Objective evaluations:",
        session.evaluations
    );
});

test("A08 — Setup actions and resources", function () {

    const session = createSetupSession(
        car,
        track,
        42
    );

    assert(
        !canRunSetupAction(session, "REHEAT"),
        "Temperature is already at maximum"
    );

    runSetupAction(session, "EXPLORE");

    assert(
        session.resources === 95,
        "Incorrect exploration cost"
    );

    assert(
        session.iteration === 5,
        "Incorrect iteration count"
    );

    runSetupAction(session, "REFINE");

    assert(
        session.resources === 90,
        "Incorrect refinement cost"
    );

    assert(
        session.iteration === 10,
        "Incorrect iteration count"
    );

    const temperatureBefore = session.temperature;

    runSetupAction(session, "REHEAT");

    assert(
        session.resources === 82,
        "Incorrect reheat cost"
    );

    assert(
        session.iteration === 10,
        "Reheat must not execute iterations"
    );

    assert(

        approximatelyEqual(

            session.temperature,

            Math.min(20, temperatureBefore + 6)
        ),

        "Incorrect reheating"
    );
});

test("A09 — Finalize best configuration", function () {

    const testCar = {

        development: {
            ...car.development
        },

        configuration: {
            p: 0.5,
            a: 0.5,
            h: 0.5
        }
    };

    const before = JSON.stringify(
        testCar.configuration
    );

    const session = createSetupSession(
        testCar,
        track,
        42
    );

    runSetupAction(session, "EXPLORE");

    assert(

        JSON.stringify(testCar.configuration) === before,

        "Testing must not modify the real car"
    );

    assert(
        finalizeSetup(session, testCar),
        "Finalization must succeed"
    );

    assert(

        JSON.stringify(testCar.configuration)

        === JSON.stringify(session.bestConfiguration),

        "Best configuration must be installed"
    );

    assert(

        approximatelyEqual(

            evaluateConfiguration(
                testCar.configuration,
                testCar,
                track
            ),

            session.bestTime
        ),

        "Installed configuration has incorrect objective value"
    );

    assert(
        !runSetupAction(session, "EXPLORE"),
        "Finalized session must be locked"
    );

    assert(
        !finalizeSetup(session, testCar),
        "Repeated finalization must be rejected"
    );
});

test("Tutorial evaluates neighbouring configurations with Bellman", () => {
    const session = createTutorialExperiment();
    const options = inspectTutorialNeighbours(session);
    assert(Math.abs(session.initialTime - 662.2810164512116) < 1e-8);
    assert(Math.abs(options.find(e => e.configuration.a === 0.9).time - 658.7415508506696) < 1e-8);
    assert(Math.abs(options.find(e => e.configuration.p === 0.7).time - 680.569941659919) < 1e-8);
});

test("Tutorial accepts a worse step, retains its best and escapes", () => {
    const session = createTutorialExperiment(true);
    assert(inspectTutorialNeighbours(session).every(entry => entry.time > session.initialTime));
    const first = startTutorialSearch(session);
    assert(first.accepted && Math.abs(first.delta - 11.03273057500303) < 1e-8);
    assert(Math.abs(first.probability - 0.5760063876082081) < 1e-8);
    assert(first.currentTime > first.bestTime && first.bestTime === session.initialTime);
    for (let i = 0; i < 6; i++) assert(continueTutorialSearch(session));
    assert(session.iteration === 30 && session.resources === 70);
    assert(Math.abs(session.bestTime - 693.0283707226013) < 1e-8);
    const reference = createTutorialExperiment(true);
    for (let i = 0; i < 6; i++) runSetupAction(reference, "EXPLORE");
    assert(JSON.stringify(reference.history) === JSON.stringify(session.history));
});

test("Same proposal and draw reject cold and accept after reheating", () => {
    const cold = createTutorialExperiment(true);
    cold.temperature = 6;
    const warm = structuredClone(cold);
    assert(runSetupAction(warm, "REHEAT"));
    const a = startTutorialSearch(cold);
    const b = startTutorialSearch(warm);
    assert(a.delta === b.delta && a.randomDraw === b.randomDraw && !a.accepted && b.accepted);
    assert(JSON.stringify(a.candidate) === JSON.stringify(b.candidate));
});

test("Temperature comparisons and independent candidate use shared randomness", () => {
    for (const [kind, accepted] of [["contrast", true], ["control", false], ["independent", true]]) {
        const [cold, warm] = temperatureExperiment(kind);
        assert(JSON.stringify(cold.candidate) === JSON.stringify(warm.candidate));
        assert(cold.randomDraw === warm.randomDraw && warm.probability > cold.probability);
        assert(!cold.accepted && warm.accepted === accepted);
        assert(cold.bestTime === warm.bestTime);
    }
});
test("Radio distinguishes first improvement and an exhausted run without improvement", () => {
    const session = createTutorialExperiment(false, 42);
    const before = { ...session };
    runSetupAction(session, "REFINE");
    runSetupAction(session, "REFINE");
    assert(setupEvent(session, before, "REFINE") === "firstBest");
    const exhausted = createTutorialExperiment(false, 42);
    for (let i = 0; i < 12; i++) runSetupAction(exhausted, "EXPLORE");
    for (let i = 0; i < 8; i++) runSetupAction(exhausted, "REFINE");
    assert(setupEvent(exhausted) === "noImprovement");
});
summary.textContent =
    `RESULT / ${passed} passed, ${failed} failed`;

summary.className =
    failed === 0 ? "passed" : "failed";

console.log("Annealing test results:", {
    passed: passed,
    failed: failed
});

