import { SETUP_ACTIONS } from "./setup.js";

export function setupEvent(session, before, action) {
    if (session.finalized) return "installed";
    if (session.resources < SETUP_ACTIONS.EXPLORE.cost) {
        return session.bestTime < session.initialTime ? "exhausted" : "noImprovement";
    }
    if (!before) return null;
    if (session.bestTime < before.bestTime) {
        if (before.bestTime - session.bestTime >= 2) return "promising";
        return before.bestTime === session.initialTime ? "firstBest" : "newBest";
    }
    if (action === "REHEAT") return "reheated";
    if (session.resources <= 15 && before.resources > 15) return "low";
    let lastBest = 0;
    for (let i = session.history.length - 1; i >= 0; i--) {
        if (session.history[i].newBest) { lastBest = session.history[i].iteration; break; }
    }
    const stagnant = session.iteration - lastBest;
    if (session.temperature < 5 && stagnant >= 10) return "coldStagnation";
    if (stagnant >= 15 && before.iteration - lastBest < 15) return "stagnation";
    if (session.temperature < 5 && before.temperature >= 5) return "cooled";
    if (session.history.slice(before.iteration).some(entry => entry.accepted && entry.delta > 0)) return "acceptedWorse";
    return null;
}
