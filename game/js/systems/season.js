import { gameState } from "../core/state.js";
import { TRACKS, LEGACY_CIRCUIT_02 } from "../data/tracks.js";
import { buildStandings, getAward } from "./championship.js";
import { RACE_STATUS, RACE_TYPE, getRaceStandings, startRace } from "./race.js";

export function isSeasonCompleted() {
    return gameState.season.completed;
}

export function getCurrentTrack() {
    return isSeasonCompleted()
        ? null
        : TRACKS[gameState.season.currentRound - 1] ?? null;
}

export function getRoundResult(round) {
    return gameState.season.results.find(result => result.round === round) ?? null;
}

export function getSeasonCalendar() {
    return TRACKS.map((track, index) => {
        const round = index + 1;
        const result = getRoundResult(round);
        const current = !isSeasonCompleted() && round === gameState.season.currentRound;

        return {
            round,
            track: result?.strategyHistory?.conditions?.track ?? (result && round === 2 ? LEGACY_CIRCUIT_02 : track),
            result,
            status: result ? "COMPLETED" : current ? "CURRENT" : "UPCOMING"
        };
    });
}

export function canStartSeasonRace() {
    return !gameState.race && !!getCurrentTrack()
        && !getRoundResult(gameState.season.currentRound);
}

export function startSeasonRace(expectedRound = gameState.season.currentRound) {
    if (expectedRound !== gameState.season.currentRound || !canStartSeasonRace()) {
        return null;
    }

    const race = startRace(getCurrentTrack());
    race.seasonRound = gameState.season.currentRound;
    return race;
}

function isCurrentRace(race, state = gameState) {
    const { completed, currentRound, results } = state.season;
    return race?.type === RACE_TYPE.SEASON && !completed && race === state.race
        && race.seasonRound === currentRound
        && race.track.id === TRACKS[currentRound - 1]?.id
        && results.length === currentRound - 1
        && !results.some(result => result.round === currentRound);
}

export function suspendSeasonRace(race) {
    if (!isCurrentRace(race) || race.status !== RACE_STATUS.DECISION || race.pendingResult) {
        return false;
    }
    race.status = RACE_STATUS.SUSPENDED;
    return true;
}

export function resumeSeasonRace(race) {
    if (!isCurrentRace(race) || race.status !== RACE_STATUS.SUSPENDED || race.pendingResult) {
        return false;
    }
    race.status = RACE_STATUS.DECISION;
    return true;
}

// Saving a committed final lap uses the same transition on an isolated copy.
export function completeSeasonRace(race, state = gameState) {
    if (!isCurrentRace(race, state)
        || (race.status !== RACE_STATUS.FINISHED && race.status !== RACE_STATUS.DNF)) {
        return false;
    }
    const { season, team } = state;
    const round = season.currentRound;
    // Keep only scalar results. The live race remains available for the debrief.
    const classification = getRaceStandings(race, team).map(
        ({ id, position, status, totalTime, completedLaps }) => ({
            id, position, status, totalTime, completedLaps,
            ...getAward(position, status)
        })
    );
    const player = classification.find(entry => entry.id === "player");
    const result = {
        round,
        trackId: race.track.id,
        status: race.status,
        position: race.status === RACE_STATUS.FINISHED ? player.position : null,
        totalTime: race.totalTime,
        completedLaps: race.actionHistory.length,
        dnfReason: race.dnfReason,
        points: player.points,
        prize: player.prize,
        funding: player.funding,
        classification,
        strategyHistory: {
            conditions: race.conditions,
            actions: race.actionHistory.map(entry => ({ ...entry.action })),
            failedAction: race.failedAttempt ? { ...race.failedAttempt.action } : null
        }
    };
    const results = [...season.results, result];
    const standings = buildStandings(team.name, results);
    const playerRow = standings.find(row => row.id === "player");

    season.results = results;
    season.standings = standings;
    team.points = playerRow.points;
    team.budget += result.prize + result.funding;
    // Only the installed configuration carries over to the next round.
    state.setupSession = null;

    if (round === TRACKS.length) {
        season.completed = true;
    } else {
        season.currentRound++;
    }
    return true;
}
