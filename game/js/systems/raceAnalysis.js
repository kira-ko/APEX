import { RACE_SETTINGS } from "../data/settings.js";
import { solveBellman } from "../optimization/bellman.js";
import { getRaceStandings, RACE_STATUS } from "./race.js";
import { evaluateStrategyAction } from "./strategy.js";

// Version 1 saves rebuild conditions by replaying the GP. Older in-memory
// histories may only have the first recorded state and the race's own car.
function conditionsOf(race) {
    return race.conditions ?? {
        initialState: race.initialState ?? race.actionHistory[0]?.stateBefore ?? {
            lap: 1,
            fuel: RACE_SETTINGS.initialFuel,
            tyres: RACE_SETTINGS.initialTyres
        },
        car: race.car,
        track: race.track,
        goals: { finishLaps: race.track.laps, targetTimeExclusive: null }
    };
}

function outlook(conditions, elapsedTime, remainingTime) {
    const target = conditions.goals.targetTimeExclusive;
    const bestTotalTime = elapsedTime + remainingTime;
    return {
        elapsedTime,
        remainingTime,
        bestTotalTime,
        finishReachable: Number.isFinite(remainingTime),
        targetReachable: target === null ? null : bestTotalTime < target
    };
}

// No strategy or recommended action is exposed during a live race.
export function getRaceOutlook(race) {
    if (race.status === RACE_STATUS.ANIMATING || race.status === RACE_STATUS.CALCULATING) {
        return null;
    }
    const conditions = conditionsOf(race);
    const { lap, fuel, tyres } = race;
    const remaining = race.status === RACE_STATUS.DNF
        ? Infinity
        : solveBellman({ lap, fuel, tyres }, conditions.car, conditions.track).minimumTime;
    return outlook(conditions, race.totalTime, remaining);
}

function describeDecision(conditions, entry, elapsed, beforeTime, afterTime) {
    const before = outlook(conditions, elapsed, beforeTime);
    // A rejected attempt has no successor. A legal lap may still lead to infinity.
    const after = entry.stateAfter
        ? outlook(conditions, elapsed + entry.lapTime, afterTime)
        : null;
    const timeLoss = before.finishReachable && after?.finishReachable
        ? Math.max(0, entry.lapTime + afterTime - beforeTime)
        : null;

    return {
        lap: entry.lap,
        action: { ...entry.action },
        valid: after !== null,
        reason: entry.reason ?? null,
        stateBefore: { ...entry.stateBefore },
        stateAfter: after ? { ...entry.stateAfter } : null,
        lapTime: entry.lapTime ?? null,
        before,
        after,
        timeLoss,
        lostFeasibility: before.finishReachable && after?.finishReachable === false,
        lostTarget: before.targetReachable === true && after?.targetReachable === false
    };
}

// Inspect a recorded lap or the DNF attempt, optionally trying a different
// action at that exact point. No replay or mutation of the running race.
export function analyzeDecision(race, lap, action) {
    const entry = race.actionHistory.find(item => item.lap === lap)
        ?? (race.failedAttempt?.lap === lap ? race.failedAttempt : null);
    if (!entry) return null;

    const conditions = conditionsOf(race);
    const { car, track } = conditions;
    const elapsed = entry.elapsedBefore ?? race.actionHistory
        .filter(item => item.lap < lap)
        .reduce((sum, item) => sum + item.lapTime, 0);
    const before = solveBellman(entry.stateBefore, car, track);

    if (action === undefined) {
        const after = entry.stateAfter && solveBellman(entry.stateAfter, car, track);
        return describeDecision(conditions, entry, elapsed, before.minimumTime, after?.minimumTime);
    }

    const result = evaluateStrategyAction(entry.stateBefore, action, car, track);
    return describeDecision(conditions, {
        lap, action, stateBefore: entry.stateBefore,
        stateAfter: result.nextState, lapTime: result.lapTime, reason: result.reason
    }, elapsed, before.minimumTime, result.remainingTime);
}

export function analyzeRace(race) {
    const finished = race.status === RACE_STATUS.FINISHED;
    if (!finished && race.status !== RACE_STATUS.DNF) return null;

    const conditions = conditionsOf(race);
    const { initialState, car, track, goals } = conditions;
    const optimal = solveBellman(initialState, car, track);
    const decisions = [];
    let elapsed = 0;
    let before = optimal;

    for (const entry of race.actionHistory) {
        const after = solveBellman(entry.stateAfter, car, track);
        decisions.push({
            ...describeDecision(conditions, entry, elapsed, before.minimumTime, after.minimumTime),
            alternativeAction: before.strategy.length ? { ...before.strategy[0].action } : null
        });
        elapsed += entry.lapTime;
        before = after;
    }

    const keyDecisions = decisions
        .filter(entry => entry.timeLoss > 0.001)
        .sort((a, b) => b.timeLoss - a.timeLoss)
        .slice(0, 2);

    return {
        finished,
        bestPosition: optimal.feasible && race.opponents?.length
            ? getRaceStandings({ ...race, status: RACE_STATUS.FINISHED,
                lap: conditions.track.laps + 1, totalTime: optimal.minimumTime }).find(row => row.isPlayer).position
            : null,
        feasible: optimal.feasible,
        actualTime: race.totalTime,
        optimalTime: optimal.minimumTime,
        totalTimeLoss: finished && optimal.feasible
            ? Math.max(0, race.totalTime - optimal.minimumTime)
            : null,
        optimalStrategy: optimal.strategy,
        initialOutlook: outlook(conditions, 0, optimal.minimumTime),
        targetAchieved: goals.targetTimeExclusive === null
            ? null
            : finished && race.totalTime < goals.targetTimeExclusive,
        decisions,
        keyDecisions,
        criticalDecision: decisions.find(entry => entry.lostFeasibility) ?? null,
        targetLostDecision: decisions.find(entry => entry.lostTarget) ?? null,
        failedDecision: race.failedAttempt ? analyzeDecision(race, race.failedAttempt.lap) : null
    };
}

