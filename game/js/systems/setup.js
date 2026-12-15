import {

    createAnnealingSession,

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

export function canRunSetupAction(
    session,
    action
) {
    if (session.finalized) {
        return false;
    }

    if (!Object.hasOwn(SETUP_ACTIONS, action)) {
        return false;
    }

    const settings = SETUP_ACTIONS[action];

    if (session.resources < settings.cost) {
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

    if (session.finalized) {
        return false;
    }

    if (!Number.isFinite(session.bestTime)) {
        return false;
    }

    car.configuration = {

        ...session.bestConfiguration
    };

    session.finalized = true;

    return true;
}