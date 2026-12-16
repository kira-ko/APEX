import { RACE_SETTINGS } from "../data/settings.js";
import { RACE_STATUS, RACE_TYPE } from "./race.js";
import { analyzeDecision, analyzeRace, getRaceOutlook } from "./raceAnalysis.js";
import { createEngineer } from "./engineer.js";
import { TRAINING_SCENARIO } from "./training.js";

const topics = [
    "brief", "transition", "pit", "wear", "tradeoff", "targetLost", "finishLost",
    "fuel", "tyres", "earlierLoss", "finish", "targetMet"
];

function explain(race, event) {
    if (race.status === RACE_STATUS.DNF) {
        const { criticalDecision, failedDecision } = analyzeRace(race);
        const reason = failedDecision.reason;
        const id = reason === "INSUFFICIENT_FUEL" ? "fuel"
            : reason === "INSUFFICIENT_TYRES" ? "tyres" : null;
        if (!id) return null;
        if (criticalDecision) {
            return { id: "earlierLoss", detail: id + "Loss",
                values: { critical: criticalDecision.lap, failed: failedDecision.lap } };
        }
        return { id, detail: "attempt", values: { lap: failedDecision.lap } };
    }

    if (race.status === RACE_STATUS.FINISHED) {
        return { id: race.totalTime < race.conditions.goals.targetTimeExclusive ? "targetMet" : "finish",
            detail: "result", values: { seconds: race.totalTime } };
    }

    if (event === race.initialState) {
        return { id: "brief", detail: "resources", values: { fuel: event.fuel, tyres: event.tyres } };
    }

    const decision = analyzeDecision(race, event.lap);
    const { stateBefore, stateAfter, after } = decision;
    const resources = { detail: "resources", values: { fuel: stateAfter.fuel, tyres: stateAfter.tyres } };
    // A legal lap can exhaust all continuations. Never report a finite loss then.
    if (decision.lostFeasibility) return { id: "finishLost", ...resources };
    if (!after.finishReachable) return null;
    if (decision.lostTarget) {
        return { id: "targetLost", detail: "forecast", values: {
            seconds: after.bestTotalTime, target: race.conditions.goals.targetTimeExclusive
        } };
    }
    if (event.action.pitStop) {
        return { id: "pit", detail: "pitCost", values: { seconds: RACE_SETTINGS.pitStopTime } };
    }
    if (stateBefore.tyres >= RACE_SETTINGS.tyreWearThreshold
        && stateAfter.tyres < RACE_SETTINGS.tyreWearThreshold) {
        return { id: "wear", ...resources };
    }
    if (decision.timeLoss > 0.001) {
        return { id: "tradeoff", detail: "loss", values: { seconds: decision.timeLoss } };
    }
    return { id: "transition", ...resources };
}

export function createTrainingEngineer({ scenarioId, race }, progress) {
    if (scenarioId !== TRAINING_SCENARIO || race.type !== RACE_TYPE.TRAINING) return null;
    const engineer = createEngineer({
        scenarioId, topics,
        readEvent() {
            if (race.status === RACE_STATUS.DNF) return race.failedAttempt;
            if (![RACE_STATUS.DECISION, RACE_STATUS.FINISHED].includes(race.status)) return null;
            return race.actionHistory.at(-1) ?? race.initialState;
        },
        explain: event => explain(race, event)
    }, progress);
    let previousEvent;
    let forecast;
    engineer.forecast = () => {
        if (race.status !== RACE_STATUS.DECISION) return null;
        const event = race.actionHistory.at(-1) ?? race.initialState;
        if (previousEvent !== event) {
            previousEvent = event;
            const outlook = getRaceOutlook(race);
            forecast = { key: !outlook.finishReachable ? "liveBlocked"
                : outlook.targetReachable ? "liveReachable" : "liveMiss",
                values: { lap: race.lap, seconds: outlook.bestTotalTime } };
        }
        return forecast;
    };
    return engineer;
}
