import {

    evaluateConfiguration,

    createAnnealingSession,

    annealingStep

} from "../game/js/optimization/annealing.js";

import { TRACKS } from "../game/js/data/tracks.js";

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

const results = document.getElementById("results");

const status = document.getElementById("status");

const runButton = document.getElementById("run-button");

function print(message) {

    results.textContent += message + "\n";
}

function yieldToBrowser() {

    return new Promise(function (resolve) {

        setTimeout(resolve, 0);
    });
}

async function evaluateGrid() {

    const landscape = new Map();

    let bestTime = Infinity;

    let bestConfiguration = null;

    let evaluated = 0;

    let feasibleCount = 0;

    for (let p = 0; p <= 10; p++) {

        for (let a = 0; a <= 10; a++) {

            for (let h = 0; h <= 10; h++) {

                const configuration = {

                    p: p / 10,

                    a: a / 10,

                    h: h / 10
                };

                const time = evaluateConfiguration(
                    configuration,
                    car,
                    track
                );

                landscape.set(
                    `${p}:${a}:${h}`,
                    time
                );

                evaluated++;

                if (time !== null) {

                    feasibleCount++;

                    if (time < bestTime) {

                        bestTime = time;

                        bestConfiguration = {
                            ...configuration
                        };
                    }
                }

                if (evaluated % 20 === 0) {

                    status.textContent =
                        `Grid search: ${evaluated} / 1331`;

                    await yieldToBrowser();
                }
            }
        }
    }

    return {
        landscape: landscape,
        evaluated: evaluated,
        feasibleCount: feasibleCount,
        bestTime: bestTime,
        bestConfiguration: bestConfiguration
    };
}

function findLocalMinima(landscape) {

    const minima = [];

    const epsilon = 0.000001;

    for (const [key, time] of landscape) {

        if (time === null) {
            continue;
        }

        const coordinates = key
            .split(":")
            .map(Number);

        let isMinimum = true;

        for (let axis = 0; axis < 3; axis++) {

            for (const direction of [-1, 1]) {

                const neighbour = [...coordinates];

                neighbour[axis] += direction;

                if (
                    neighbour[axis] < 0
                    || neighbour[axis] > 10
                ) {
                    continue;
                }

                const neighbourTime = landscape.get(
                    neighbour.join(":")
                );

                if (
                    neighbourTime !== null
                    && neighbourTime <= time + epsilon
                ) {

                    isMinimum = false;
                }
            }
        }

        if (isMinimum) {

            minima.push({

                p: coordinates[0] / 10,

                a: coordinates[1] / 10,

                h: coordinates[2] / 10,

                time: time
            });
        }
    }

    return minima.sort(function (a, b) {

        return a.time - b.time;
    });
}

async function runAnnealingExperiments(
    globalBestTime
) {

    const runs = [];

    const epsilon = 0.000001;

    let improved = 0;

    let reachedGlobalBest = 0;

    let totalEvaluations = 0;

    let totalBestTime = 0;

    for (let seed = 1; seed <= 100; seed++) {

        const session = createAnnealingSession(
            car,
            track,
            seed
        );

        const initialBest = session.bestTime;

        for (let i = 0; i < 100; i++) {

            annealingStep(session);
        }

        if (
            session.bestTime < initialBest - epsilon
        ) {

            improved++;
        }

        if (
            Math.abs(
                session.bestTime - globalBestTime
            ) < epsilon
        ) {

            reachedGlobalBest++;
        }

        totalEvaluations += session.evaluations;

        totalBestTime += session.bestTime;

        runs.push({

            seed: seed,

            bestTime: session.bestTime,

            evaluations: session.evaluations,

            p: session.bestConfiguration.p,

            a: session.bestConfiguration.a,

            h: session.bestConfiguration.h
        });

        status.textContent =
            `Annealing experiments: ${seed} / 100`;

        await yieldToBrowser();
    }

    console.table(runs);

    return {

        runs: runs,

        improved: improved,

        reachedGlobalBest: reachedGlobalBest,

        averageEvaluations: totalEvaluations / 100,

        averageBestTime: totalBestTime / 100
    };
}

runButton.addEventListener("click", async function () {

    runButton.disabled = true;

    results.textContent = "";

    try {

        const start = performance.now();

        status.textContent = "Evaluating grid...";

        const grid = await evaluateGrid();

        const minima = findLocalMinima(
            grid.landscape
        );

        print("GRID SEARCH");

        print(
            "Configurations: " + grid.evaluated
        );

        print(
            "Feasible configurations: "
            + grid.feasibleCount
        );

        print(
            "Global grid minimum: "
            + grid.bestTime.toFixed(5) + " s"
        );

        print(
            "Best configuration: "
            + JSON.stringify(grid.bestConfiguration)
        );

        print(
            "Strict local minima: " + minima.length
        );

        print("");

        for (const entry of minima) {

            print(

                `(${entry.p}, ${entry.a}, ${entry.h})`

                + " → "

                + entry.time.toFixed(5) + " s"
            );
        }

        print("");

        console.table(minima);

        const experiment =
            await runAnnealingExperiments(
                grid.bestTime
            );

        print("SIMULATED ANNEALING");

        print("Runs: 100");

        print("Iterations per run: 100");

        print(
            "Improved initial solution: "
            + experiment.improved + " / 100"
        );

        print(
            "Reached global grid minimum: "
            + experiment.reachedGlobalBest + " / 100"
        );

        print(
            "Average objective evaluations: "
            + experiment.averageEvaluations.toFixed(2)
        );

        print(
            "Average best time: "
            + experiment.averageBestTime.toFixed(5)
            + " s"
        );

        print(
            "Evaluation reduction: "
            + (
                grid.evaluated
                / experiment.averageEvaluations
            ).toFixed(2)
            + "x"
        );

        print("");

        print(
            "Benchmark duration: "
            + ((performance.now() - start) / 1000)
                .toFixed(2)
            + " s"
        );

        status.textContent = "BENCHMARK COMPLETE";

    } catch (error) {

        status.textContent =
            "BENCHMARK FAILED: " + error.message;

        console.error(error);

    } finally {

        runButton.disabled = false;
    }
});