import { LEGACY_CIRCUIT_02 } from "../data/tracks.js";
import { annealingStep, listNeighbours, evaluateCached } from "../optimization/annealing.js";
import { createSetupSession, runSetupAction, SETUP_ACTIONS } from "./setup.js";

export function createTutorialExperiment(local = false, seed = 1) {
    const configuration = local ? { p: 0.8, a: 0.2, h: 0.3 } : { p: 0.6, a: 0.8, h: 0.6 };
    const car = { configuration, development: { engine: 2, aerodynamics: 1, suspension: 1 } };
    return createSetupSession(car, LEGACY_CIRCUIT_02, seed);
}

export function inspectTutorialNeighbours(session) {
    const origin = session.car.configuration;
    return listNeighbours(origin, 1).map(configuration => ({
        configuration,
        time: evaluateCached(session, configuration)
    }));
}

export function startTutorialSearch(session) {
    const action = SETUP_ACTIONS.EXPLORE;
    if (session.iteration || session.resources < action.cost) return null;
    session.resources -= action.cost;
    return annealingStep(session, action);
}

export function continueTutorialSearch(session) {
    const action = SETUP_ACTIONS.EXPLORE;
    if (!session.iteration) return false;
    if (session.iteration < action.iterations) {
        while (session.iteration < action.iterations) annealingStep(session, action);
        return true;
    }
    return runSetupAction(session, "EXPLORE");
}

export function temperatureExperiment(kind) {
    const control = kind === "control";
    const cold = createTutorialExperiment(!control, control ? 42 : kind === "independent" ? 2026 : 1);
    if (control) {
        for (let i = 0; i < 8; i++) runSetupAction(cold, "EXPLORE");
    } else cold.temperature = 6;
    const warm = structuredClone(cold);
    runSetupAction(warm, "REHEAT");
    return [cold, warm].map(session => ({
        ...annealingStep(session, SETUP_ACTIONS.EXPLORE),
        currentConfiguration: session.currentConfiguration,
        bestConfiguration: session.bestConfiguration
    }));
}
