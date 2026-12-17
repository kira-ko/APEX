import { RACE_SETTINGS } from "../data/settings.js";
import { isRestoredRace } from "../core/save.js";
import { createEngineer } from "./engineer.js";
import { analyzeDecision } from "./raceAnalysis.js";
import { getAvailableActions, RACE_STATUS } from "./race.js";

const radios = new WeakMap();

export function gpEngineer(race) {
    if (radios.has(race)) return radios.get(race);
    const topics = ["gpResources", "gpPotential", "gpLoss", "gpWear", "gpRisk", "finishLost", "gpLast", "pit"];
    const seen = new Set();
    let lastInput;
    let event;
    const radio = createEngineer({
        scenarioId: "gp",
        topics,
        readEvent() {
            if (race.status !== RACE_STATUS.DECISION) return null;
            const key = [race.lap, race.selectedAction.mode, race.selectedAction.pitStop].join("/");
            if (key !== lastInput) {
                lastInput = key;
                event = {};
            }
            return event;
        },
        explain() {
            const entry = race.actionHistory.at(-1);
            const decision = entry && analyzeDecision(race, entry.lap);
            if (decision?.after.finishReachable === false) return { id: "finishLost" };
            const selected = getAvailableActions(race).find(action =>
                action.mode === race.selectedAction.mode && action.pitStop === race.selectedAction.pitStop);
            if (selected && !selected.valid) return { id: "gpRisk" };
            if (race.lap === race.track.laps) return { id: "gpLast" };
            if (!entry) return { id: "gpResources", detail: "resources", values: { fuel: race.fuel, tyres: race.tyres } };
            if (decision.stateBefore.tyres >= RACE_SETTINGS.tyreWearThreshold && race.tyres < RACE_SETTINGS.tyreWearThreshold) return { id: "gpWear" };
            if (decision.timeLoss > 0.001) return { id: "gpLoss", detail: "loss", values: { seconds: decision.timeLoss } };
            if (entry.action.pitStop) return { id: "pit", detail: "pitCost", values: { seconds: RACE_SETTINGS.pitStopTime } };
            if (decision.timeLoss !== null && decision.timeLoss <= 0.001) return { id: "gpPotential" };
            return null;
        }
    }, {
        get: () => ({ seen: [...seen] }),
        hasSeen: (_, id) => seen.has(id),
        markSeen: (_, id) => { seen.add(id); return true; }
    });
    if (isRestoredRace(race)) {
        const shown = radio.shown;
        let first = true;
        radio.shown = message => {
            const result = shown(message);
            if (first) { first = false; return false; }
            return result;
        };
    }
    radios.set(race, radio);
    return radio;
}
