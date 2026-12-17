import { solveBellman } from "./bellman.js";

import { RACE_SETTINGS } from "../data/settings.js";

export const ANNEALING_SETTINGS = {

    initialTemperature: 20,

    coolingRate: 0.96,

    gridSize: 10,

    wideStep: 3,

    localStep: 1,

    exploreThreshold: 5
};

const CONFIGURATION_KEYS = ["p", "a", "h"];

function nextRandom(session) {

    session.rngState = (

        Math.imul(1664525, session.rngState)

        + 1013904223

    ) >>> 0;

    return session.rngState / 4294967296;
}

function configurationToGrid(configuration) {

    return CONFIGURATION_KEYS.map(function (key) {

        const value = configuration[key];

        if (
            !Number.isFinite(value)
            || value < 0
            || value > 1
        ) {
            throw new RangeError("Invalid configuration");
        }

        const gridValue =
            Math.round(value * ANNEALING_SETTINGS.gridSize);

        if (
            Math.abs(
                gridValue / ANNEALING_SETTINGS.gridSize - value
            ) > 0.000001
        ) {
            throw new RangeError("Configuration is outside the grid");
        }

        return gridValue;
    });
}

function gridToConfiguration(grid) {

    return {
        p: grid[0] / ANNEALING_SETTINGS.gridSize,
        a: grid[1] / ANNEALING_SETTINGS.gridSize,
        h: grid[2] / ANNEALING_SETTINGS.gridSize
    };
}

export function evaluateConfiguration(
    configuration,
    car,
    track
) {

    const testCar = {

        ...car,

        configuration: {
            ...configuration
        }
    };

    const result = solveBellman(

        {
            lap: 1,
            fuel: RACE_SETTINGS.initialFuel,
            tyres: RACE_SETTINGS.initialTyres
        },

        testCar,

        track
    );

    return result.feasible
        ? result.minimumTime
        : null;
}

export function evaluateCached(session, configuration) {

    const key = configurationToGrid(
        configuration
    ).join(":");

    if (Object.hasOwn(session.cache, key)) {
        return session.cache[key];
    }

    const value = evaluateConfiguration(
        configuration,
        session.car,
        session.track
    );

    session.cache[key] = value;

    session.evaluations++;

    return value;
}

export function createAnnealingSession(
    car,
    track,
    seed = 42
) {

    const configuration = gridToConfiguration(
        configurationToGrid(car.configuration)
    );

    const session = {

        car: {
            ...car,

            development: {
                ...car.development
            },

            configuration: {
                ...configuration
            }
        },

        track: { ...track },

        seed: seed >>> 0,

        rngState: seed >>> 0,

        iteration: 0,

        temperature:
            ANNEALING_SETTINGS.initialTemperature,

        currentConfiguration: {
            ...configuration
        },

        currentTime: null,

        bestConfiguration: {
            ...configuration
        },

        bestTime: null,

        evaluations: 0,

        cache: {},

        history: []
    };

    const initialTime = evaluateCached(
        session,
        configuration
    );

    if (initialTime === null) {

        throw new Error(
            "Initial configuration must be feasible"
        );
    }

    session.currentTime = initialTime;

    session.bestTime = initialTime;

    return session;
}

export function listNeighbours(configuration, maxStep) {

    const grid = configurationToGrid(
        configuration
    );

    const neighbours = [];

    for (let axis = 0; axis < grid.length; axis++) {

        for (
            let shift = -maxStep;
            shift <= maxStep;
            shift++
        ) {

            if (shift === 0) {
                continue;
            }

            const value = grid[axis] + shift;

            if (
                value < 0
                || value > ANNEALING_SETTINGS.gridSize
            ) {
                continue;
            }

            const candidateGrid = [...grid];

            candidateGrid[axis] = value;

            neighbours.push(candidateGrid);
        }
    }

    return neighbours.map(gridToConfiguration);
}

function generateNeighbour(session, maxStep) {
    const neighbours = listNeighbours(session.currentConfiguration, maxStep);
    return neighbours[Math.floor(nextRandom(session) * neighbours.length)];
}

export function acceptanceProbability(
    delta,
    temperature
) {

    if (
        !Number.isFinite(temperature)
        || temperature <= 0
    ) {
        throw new RangeError("Invalid temperature");
    }

    if (delta <= 0) {
        return 1;
    }

    return Math.exp(
        -delta / temperature
    );
}

export function annealingStep(session, options = {}) {

    const temperatureBefore =
        session.temperature;

    const currentTimeBefore =
        session.currentTime;

    const configurationBefore = {
        ...session.currentConfiguration
    };

    const maxStep = options.maxStep
    ?? (
        temperatureBefore
        > ANNEALING_SETTINGS.exploreThreshold

        ? ANNEALING_SETTINGS.wideStep

        : ANNEALING_SETTINGS.localStep
    );

    const coolingRate = options.coolingRate
        ?? ANNEALING_SETTINGS.coolingRate;

    if (
        !Number.isInteger(maxStep)
        || maxStep < 1
        || maxStep > ANNEALING_SETTINGS.gridSize
    ) {
        throw new RangeError("Invalid search step");
    }

    if (
        !Number.isFinite(coolingRate)
        || coolingRate <= 0
        || coolingRate >= 1
    ) {
        throw new RangeError("Invalid cooling rate");
    }

    // Generate a new candidate

    const candidate = generateNeighbour(
        session,
        maxStep
    );


    // Evaluate the candidate using Bellman

    const candidateTime = evaluateCached(
        session,
        candidate
    );

    let delta = null;

    let probability = 0;

    let randomDraw = null;

    let accepted = false;


    // Decide whether to accept the candidate

    if (candidateTime !== null) {

        delta =
            candidateTime - currentTimeBefore;

        probability = acceptanceProbability(
            delta,
            temperatureBefore
        );

        if (delta <= 0) {

            accepted = true;

        } else {

            randomDraw = nextRandom(session);

            accepted = randomDraw < probability;
        }
    }


    // Update the current solution

    if (accepted) {

        session.currentConfiguration = {
            ...candidate
        };

        session.currentTime = candidateTime;
    }


    // Update the best solution

    const newBest =
        session.currentTime < session.bestTime;

    if (newBest) {

        session.bestConfiguration = {
            ...session.currentConfiguration
        };

        session.bestTime = session.currentTime;
    }


    // Cool down

    session.temperature *= coolingRate;

    session.iteration++;


    // Save experiment history

    const entry = {

        iteration: session.iteration,

        temperature: temperatureBefore,

        temperatureAfter: session.temperature,

        configurationBefore: configurationBefore,

        currentTimeBefore: currentTimeBefore,

        candidate: { ...candidate },

        candidateTime: candidateTime,

        delta: delta,

        probability: probability,

        randomDraw: randomDraw,

        accepted: accepted,

        newBest: newBest,

        currentTime: session.currentTime,

        bestTime: session.bestTime
    };

    session.history.push(entry);

    return entry;
}

