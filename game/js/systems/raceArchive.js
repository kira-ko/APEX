import { createRace, executeLap, completeLap, RACE_STATUS } from "./race.js";

export function restoreRaceArchive(result) {
    const history = result.strategyHistory;
    if (!history) return null;
    const { car, track, initialState } = history.conditions;
    const race = createRace(track, car, { initialFuel: initialState.fuel, initialTyres: initialState.tyres,
        opponentProfiles: history.conditions.opponentProfiles ?? null,
        legacyOpponents: !history.conditions.opponentProfiles });
    race.seasonRound = result.round;
    race.status = RACE_STATUS.DECISION;
    for (const action of history.actions) {
        race.selectedAction = { ...action };
        if (!executeLap(race).valid || !completeLap(race)) return null;
    }
    if (history.failedAction) {
        race.selectedAction = { ...history.failedAction };
        if (executeLap(race).valid) return null;
    }
    if (race.status !== result.status || Math.abs(race.totalTime - result.totalTime) > 1e-8) return null;
    race.opponents = result.classification.filter(row => row.id !== "player").map(row => ({
        ...row, lap: row.completedLaps + 1, actionHistory: []
    }));
    return race;
}
