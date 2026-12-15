import { solveBellman } from "../optimization/bellman.js";

import { RACE_SETTINGS } from "../data/settings.js";

import { RACE_STATUS } from "./race.js";

export function analyzeRace(race) {

    const isFinished =
        race.status === RACE_STATUS.FINISHED;

    const isDNF =
        race.status === RACE_STATUS.DNF;

    if (!isFinished && !isDNF) {
        return null;
    }

    const initialState = {
        lap: 1,
        fuel: RACE_SETTINGS.initialFuel,
        tyres: RACE_SETTINGS.initialTyres
    };

    const optimal = solveBellman(
        initialState,
        race.car,
        race.track
    );

    const decisions = [];

    for (const entry of race.actionHistory) {

        const before = solveBellman(
            entry.stateBefore,
            race.car,
            race.track
        );

        const after = solveBellman(
            entry.stateAfter,
            race.car,
            race.track
        );

        let timeLoss = null;

        if (before.feasible && after.feasible) {

            timeLoss = Math.max(
                0,
                entry.lapTime
                + after.minimumTime
                - before.minimumTime
            );
        }

        const lostFeasibility =
            before.feasible && !after.feasible;

        decisions.push({

            lap: entry.lap,

            action: { ...entry.action },

            lapTime: entry.lapTime,

            timeLoss: timeLoss,

            lostFeasibility: lostFeasibility,

            alternativeAction: before.strategy.length > 0
                ? { ...before.strategy[0].action }
                : null
        });
    }

    const keyDecisions = decisions

        .filter(function (entry) {
            return entry.timeLoss !== null
                && entry.timeLoss > 0.001;
        })

        .sort(function (a, b) {
            return b.timeLoss - a.timeLoss;
        })

        .slice(0, 2);

    const criticalDecision = decisions.find(
        function (entry) {
            return entry.lostFeasibility;
        }
    ) || null;

    let totalTimeLoss = null;

    if (isFinished && optimal.feasible) {

        totalTimeLoss = Math.max(
            0,
            race.totalTime - optimal.minimumTime
        );
    }

    return {
        finished: isFinished,

        feasible: optimal.feasible,

        actualTime: race.totalTime,

        optimalTime: optimal.minimumTime,

        totalTimeLoss: totalTimeLoss,

        optimalStrategy: optimal.strategy,

        decisions: decisions,

        keyDecisions: keyDecisions,

        criticalDecision: criticalDecision
    };
}

