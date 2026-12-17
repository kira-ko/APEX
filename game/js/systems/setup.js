import { isPreparationLocked } from "./progression.js";
import { gameState } from "../core/state.js";
import { DEVELOPMENT_SETTINGS } from "../data/settings.js";
import { getCurrentTrack } from "./season.js";

import {

    createAnnealingSession,
    evaluateCached,

    annealingStep,

    ANNEALING_SETTINGS

} from "../optimization/annealing.js";

export const SETUP_SETTINGS = {

    initialResources: 100,

    reheatAmount: 6
};

export const SETUP_ACTIONS = {

    EXPLORE: {
        cost: 5,
        iterations: 5,
        maxStep: 3,
        coolingRate: 0.96
    },

    REFINE: {
        cost: 5,
        iterations: 5,
        maxStep: 1,
        coolingRate: 0.90
    },

    REHEAT: {
        cost: 8
    }
};

export function createSetupSession(
    car,
    track,
    seed = 42
) {

    const session = createAnnealingSession(
        car,
        track,
        seed
    );

    session.initialTime = session.currentTime;

    session.resources =
        SETUP_SETTINGS.initialResources;

    session.reheats = 0;
    session.finalized = false;

    return session;
}

function matchesDevelopment(session) {
    return Object.keys(DEVELOPMENT_SETTINGS).every(key =>
        session.car.development[key] === gameState.car.development[key]);
}

function matchesTrack(session, track) {
    return !!track && Object.keys(track).every(key => track[key] === session.track[key]);
}

function isActiveSession(session) {
    // Standalone simulations have no season round.
    if (session?.round === undefined) return !!session;
    return !isPreparationLocked(gameState) && session === gameState.setupSession && !gameState.race
        && session.round === gameState.season.currentRound
        && matchesTrack(session, getCurrentTrack())
        && matchesDevelopment(session);
}

export function openRoundSetup() {
    const track = getCurrentTrack();
    if (!track || gameState.race || isPreparationLocked(gameState)) return null;

    const round = gameState.season.currentRound;
    const session = gameState.setupSession;
    if (!session || session.round !== round) {
        const next = createSetupSession(gameState.car, track);
        next.round = round;
        gameState.setupSession = next;
    } else if (!matchesDevelopment(session) || !matchesTrack(session, track)) {
        gameState.setupSession = refreshSetupSession(session, gameState.car, track);
    }
    return gameState.setupSession;
}

// Old evaluations and acceptance probabilities belong to the previous model.
export function refreshSetupSession(session, car, track = session.track) {
    const next = createSetupSession(car, track, session.seed);
    next.round = session.round;
    next.resources = session.resources;
    next.finalized = session.finalized;
    next.temperature = session.temperature;
    next.reheats = session.reheats;
    next.rngState = session.rngState;

    if (!session.finalized) {
        for (const candidate of [session.bestConfiguration, session.currentConfiguration]) {
            const time = evaluateCached(next, candidate);
            if (time !== null && time < next.bestTime) {
                next.bestTime = time;
                next.bestConfiguration = { ...candidate };
            }
        }
        const currentTime = evaluateCached(next, session.currentConfiguration);
        if (currentTime !== null) {
            next.currentConfiguration = { ...session.currentConfiguration };
            next.currentTime = currentTime;
        }
    }
    return next;
}

export function canRunSetupAction(
    session,
    action
) {
    if (!isActiveSession(session) || session.finalized) {
        return false;
    }

    if (!Object.hasOwn(SETUP_ACTIONS, action)) {
        return false;
    }

    const settings = SETUP_ACTIONS[action];

    if (!Number.isSafeInteger(session.resources) || session.resources < settings.cost) {
        return false;
    }

    if (
        action === "REHEAT"
        && session.temperature
            >= ANNEALING_SETTINGS.initialTemperature
    ) {

        return false;
    }

    return true;
}

export function runSetupAction(
    session,
    action
) {

    if (!canRunSetupAction(session, action)) {
        return false;
    }

    const settings = SETUP_ACTIONS[action];

    session.resources -= settings.cost;

    if (action === "REHEAT") {

        session.temperature = Math.min(

            ANNEALING_SETTINGS.initialTemperature,

            session.temperature
                + SETUP_SETTINGS.reheatAmount
        );

        session.reheats++;

        return true;
    }

    for (
        let i = 0;
        i < settings.iterations;
        i++
    ) {

        annealingStep(session, {

            maxStep: settings.maxStep,

            coolingRate: settings.coolingRate
        });
    }

    return true;
}

export function finalizeSetup(session, car) {

    if (!isActiveSession(session) || session.finalized) {
        return false;
    }
    if ((session.round !== undefined) !== (car === gameState.car)) return false;

    if (!Number.isFinite(session.bestTime)) {
        return false;
    }

    car.configuration = {

        ...session.bestConfiguration
    };

    session.finalized = true;

    return true;
}
