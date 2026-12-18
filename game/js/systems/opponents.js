import { OPPONENT_TEAMS, OPPONENT_TRACK_PROFILES, LEGACY_V073_OPPONENTS } from "../data/teams.js";

import {
    RACE_SETTINGS
} from "../data/settings.js";

import { simulateLap, calculateFuelConsumption } from "../optimization/model.js";

export function createOpponents(track = null, snapshots = null, legacy = false) {
    const profile = track && OPPONENT_TRACK_PROFILES[track.id];
    const matches = profile && Object.entries(profile.matches).every(([key, value]) => track[key] === value);
    const profiles = matches ? (legacy ? LEGACY_V073_OPPONENTS : profile.teams) : {};
    return OPPONENT_TEAMS.map(function (team) {
        const snapshot = snapshots?.find(item => item.id === team.id);
        const selected = snapshot?.car ?? profiles[team.id];
        return {
            id: team.id,
            name: team.name,
            color: team.color,

            car: {
                configuration: { ...(selected?.configuration ?? team.configuration) },
                ...(selected?.development ? { development: { ...selected.development } } : {})
            },

            strategy: snapshot?.strategy ?? team.strategy,

            lap: 1,

            fuel: RACE_SETTINGS.initialFuel,
            tyres: RACE_SETTINGS.initialTyres,

            totalTime: 0,

            status: "RACING",

            actionHistory: []
        };
    });
}

function getPreferredModes(opponent, track) {
    const isFirstHalf =
        opponent.lap <= track.laps / 2;

    switch (opponent.strategy) {
        case "AGGRESSIVE":
            return ["ATTACK", "BALANCED", "SAVE"];

        case "BALANCED":
            return ["BALANCED", "ATTACK", "SAVE"];

        case "EARLY_ATTACK":
            if (isFirstHalf) {
                return ["ATTACK", "BALANCED", "SAVE"];
            }

            return ["BALANCED", "SAVE", "ATTACK"];

        case "LATE_ATTACK":
            if (isFirstHalf) {
                return ["BALANCED", "SAVE", "ATTACK"];
            }

            return ["ATTACK", "BALANCED", "SAVE"];

        case "CONSERVATIVE":
            if (isFirstHalf) {
                return ["SAVE", "BALANCED", "ATTACK"];
            }

            return ["BALANCED", "ATTACK", "SAVE"];

        default:
            return ["BALANCED", "SAVE", "ATTACK"];
    }
}

function chooseOpponentAction(opponent, track) {
    const state = {
        lap: opponent.lap,
        fuel: opponent.fuel,
        tyres: opponent.tyres
    };

    const remainingLaps =
        track.laps - opponent.lap;

    const preferredModes =
        getPreferredModes(opponent, track);

    const configuration =
        opponent.car.configuration;

    const minimumFuelPerLap = calculateFuelConsumption(configuration, "SAVE", opponent.car.development);

    const minimumRemainingFuel =
        remainingLaps * minimumFuelPerLap;

    for (const mode of preferredModes) {
        for (const pitStop of [false, true]) {
            const action = {
                mode: mode,
                pitStop: pitStop
            };

            const result = simulateLap(
                state,
                action,
                opponent.car,
                track
            );

            if (!result.valid) {
                continue;
            }

            if (
                result.nextState.fuel
                < minimumRemainingFuel
            ) {
                continue;
            }

            return {
                action: action,
                result: result
            };
        }
    }

    return null;
}

export function advanceOpponent(opponent, track) {
    if (opponent.status !== "RACING") {
        return;
    }

    const decision =
        chooseOpponentAction(opponent, track);

    if (decision === null) {
        opponent.status = "DNF";
        return;
    }

    const action = decision.action;
    const result = decision.result;

    opponent.actionHistory.push({
        lap: opponent.lap,

        action: action,

        lapTime: result.lapTime,

        stateAfter: { ...result.nextState }
    });

    opponent.lap = result.nextState.lap;
    opponent.fuel = result.nextState.fuel;
    opponent.tyres = result.nextState.tyres;

    opponent.totalTime += result.lapTime;

    if (opponent.lap > track.laps) {
        opponent.status = "FINISHED";
    }
}

export function advanceOpponents(opponents, track) {
    for (const opponent of opponents) {
        advanceOpponent(opponent, track);
    }
}

export function finishOpponents(opponents, track) {
    for (const opponent of opponents) {
        while (opponent.status === "RACING") {
            advanceOpponent(opponent, track);
        }
    }
}

export function prepareOpponentTimelines(track, snapshots = null, legacy = false) {
    const opponents = createOpponents(track, snapshots, legacy);

    finishOpponents(opponents, track);

    return opponents;
}
