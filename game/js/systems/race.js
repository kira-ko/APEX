import { gameState } from "../core/state.js";

import {
    RACE_SETTINGS,
    DRIVING_MODES
} from "../data/settings.js";

import { simulateLap } from "../optimization/model.js";

import {
    prepareOpponentTimelines
} from "./opponents.js";

import {
    getProgressAtTime,
    getTimeAtProgress
} from "./timeline.js";

export const RACE_TYPE = Object.freeze({
    SEASON: "SEASON",
    TRAINING: "TRAINING"
});

export const RACE_STATUS = {
    PRE_RACE: "PRE_RACE",
    DECISION: "DECISION",
    SUSPENDED: "SUSPENDED",
    CALCULATING: "CALCULATING",
    ANIMATING: "ANIMATING",
    FINISHED: "FINISHED",
    DNF: "DNF"
};

export function createRace(track, car, {
    type = RACE_TYPE.SEASON,
    initialFuel = RACE_SETTINGS.initialFuel,
    initialTyres = RACE_SETTINGS.initialTyres,
    targetTimeExclusive = null,
    opponentProfiles = null,
    legacyOpponents = false
} = {}) {
    const initialState = Object.freeze({
        lap: 1,
        fuel: initialFuel,
        tyres: initialTyres
    });

    // Keep the historical inputs independent of the garage and the live GP.
    const opponents = type === RACE_TYPE.TRAINING ? [] : prepareOpponentTimelines(track, opponentProfiles, legacyOpponents);
    const opponentSnapshot = opponents.map(({ id, car, strategy }) => Object.freeze({
        id, strategy, car: Object.freeze({ configuration: Object.freeze({ ...car.configuration }),
            ...(car.development ? { development: Object.freeze({ ...car.development }) } : {}) })
    }));
    const conditions = Object.freeze({
        initialState,
        track: Object.freeze({ ...track }),
        car: Object.freeze({
            development: Object.freeze({ ...car.development }),
            configuration: Object.freeze({ ...car.configuration })
        }),
        goals: Object.freeze({ finishLaps: track.laps, targetTimeExclusive }),
        ...(type === RACE_TYPE.SEASON ? { opponentProfiles: Object.freeze(opponentSnapshot) } : {})
    });

    return {
        type,
        status: RACE_STATUS.PRE_RACE,
        initialState,
        conditions,
        track: type === RACE_TYPE.TRAINING ? conditions.track : { ...track },
        car: type === RACE_TYPE.TRAINING ? conditions.car : structuredClone(conditions.car),

        ...initialState,

        totalTime: 0,

        actionHistory: [],

        selectedAction: {
            mode: "BALANCED",
            pitStop: false
        },

        opponents,
        pendingResult: null,

        dnfReason: null,
        failedAttempt: null
    };
}

export function startRace(track) {
    gameState.race = createRace(
        track,
        gameState.car
    );

    gameState.race.status = RACE_STATUS.DECISION;

    return gameState.race;
}

export function selectDrivingMode(race, mode) {
    if (race.status !== RACE_STATUS.DECISION) {
        return false;
    }

    if (!Object.hasOwn(DRIVING_MODES, mode)) {
        return false;
    }

    race.selectedAction.mode = mode;

    return true;
}

export function togglePitStop(race) {
    if (race.status !== RACE_STATUS.DECISION) {
        return false;
    }

    race.selectedAction.pitStop =
        !race.selectedAction.pitStop;

    return true;
}

export function executeLap(race) {
    if (race.status !== RACE_STATUS.DECISION) {
        return {
            valid: false,
            reason: "RACE_NOT_READY"
        };
    }

    race.status = RACE_STATUS.CALCULATING;

    const stateBefore = Object.freeze({
        lap: race.lap,
        fuel: race.fuel,
        tyres: race.tyres
    });

    const action = Object.freeze({
        mode: race.selectedAction.mode,
        pitStop: race.selectedAction.pitStop
    });

    const result = simulateLap(
        stateBefore,
        action,
        race.car,
        race.track
    );

    if (!result.valid) {
        race.status = RACE_STATUS.DNF;
        race.dnfReason = result.reason;
        // An invalid attempt has no transition, lap time or committed lap.
        race.failedAttempt = Object.freeze({
            lap: stateBefore.lap,
            stateBefore,
            action,
            elapsedBefore: race.totalTime,
            reason: result.reason
        });

        return result;
    }

    race.pendingResult = {
        stateBefore: stateBefore,
        action: action,
        result: result
    };

    race.status = RACE_STATUS.ANIMATING;

    return result;
}

export function completeLap(race) {
    if (race.status !== RACE_STATUS.ANIMATING) {
        return false;
    }

    if (race.pendingResult === null) {
        return false;
    }

    const pending = race.pendingResult;
    const result = pending.result;

    race.lap = result.nextState.lap;
    race.fuel = result.nextState.fuel;
    race.tyres = result.nextState.tyres;

    race.actionHistory.push(Object.freeze({
        lap: pending.stateBefore.lap,
        elapsedBefore: race.totalTime,

        stateBefore: pending.stateBefore,

        action: pending.action,

        lapTime: result.lapTime,

        fuelConsumption: result.fuelConsumption,
        tyreWear: result.tyreWear,

        stateAfter: Object.freeze({ ...result.nextState })
    }));

    race.totalTime += result.lapTime;

    race.pendingResult = null;

    race.selectedAction.pitStop = false;

    if (race.lap > race.track.laps) {
        race.status = RACE_STATUS.FINISHED;
    } else {
        race.status = RACE_STATUS.DECISION;
    }

    return true;
}

export function getAvailableActions(race) {
    const actions = [];

    const state = {
        lap: race.lap,
        fuel: race.fuel,
        tyres: race.tyres
    };

    for (const mode of Object.keys(DRIVING_MODES)) {
        for (const pitStop of [false, true]) {
            const action = {
                mode: mode,
                pitStop: pitStop
            };

            const result = simulateLap(
                state,
                action,
                race.car,
                race.track
            );

            actions.push({
                mode: mode,
                pitStop: pitStop,
                valid: result.valid,
                reason: result.valid
                    ? null
                    : result.reason
            });
        }
    }

    return actions;
}

export function getRaceStandings(race, team = gameState.team) {
    const time = race.totalTime;

    const raceEnded =
        race.status === RACE_STATUS.FINISHED
        || race.status === RACE_STATUS.DNF;

    const participants = [
        {
            id: "player",
            name: team.name,
            color: team.color,

            progress: race.lap - 1,
            totalTime: race.totalTime,
            history: race.actionHistory,

            status: race.status,
            isPlayer: true
        }
    ];

    for (const opponent of race.opponents) {
        const hasEnded =
            time >= opponent.totalTime;

        participants.push({
            id: opponent.id,
            name: opponent.name,
            color: opponent.color,

            progress: raceEnded
                ? opponent.lap - 1
                : getProgressAtTime(
                    opponent.actionHistory,
                    time
                ),

            totalTime: opponent.totalTime,
            history: opponent.actionHistory,

            status: raceEnded || hasEnded
                ? opponent.status
                : "RACING",

            isPlayer: false
        });
    }

    participants.sort(function (a, b) {
        const aDNF = a.status === "DNF";
        const bDNF = b.status === "DNF";

        if (aDNF !== bDNF) {
            return aDNF ? 1 : -1;
        }

        if (a.progress !== b.progress) {
            return b.progress - a.progress;
        }

        if (
            a.status === "FINISHED"
            && b.status === "FINISHED"
        ) {
            return a.totalTime - b.totalTime
                || a.id.localeCompare(b.id);
        }

        return a.id.localeCompare(b.id);
    });

    const leader = participants[0];

    return participants.map(function (entry, index) {
        let gap = null;

        if (
            entry.status !== "DNF"
            && leader.status !== "DNF"
        ) {
            const leaderTime = getTimeAtProgress(
                leader.history,
                entry.progress
            );

            const entryTime = getTimeAtProgress(
                entry.history,
                entry.progress
            );

            if (
                leaderTime !== null
                && entryTime !== null
            ) {
                gap = Math.max(
                    0,
                    entryTime - leaderTime
                );
            }
        }

        return {
            ...entry,

            completedLaps: Math.floor(entry.progress),
            position: index + 1,
            gap: gap
        };
    });
}
