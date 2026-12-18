import { validTeamName, validTeamColor } from "../data/teamIdentity.js";
import { createInitialState, gameState } from "./state.js";
import { DEVELOPMENT_SETTINGS, DRIVING_MODES } from "../data/settings.js";
import { TRACKS, LEGACY_CIRCUIT_02 } from "../data/tracks.js";
import { OPPONENT_TEAMS } from "../data/teams.js";
import { buildStandings, getAward } from "../systems/championship.js";
import { createRace, executeLap, completeLap, RACE_STATUS, RACE_TYPE } from "../systems/race.js";
import { completeSeasonRace } from "../systems/season.js";
import { SETUP_SETTINGS, refreshSetupSession } from "../systems/setup.js";
import { ANNEALING_SETTINGS } from "../optimization/annealing.js";

export const SAVE_KEY = "apex.save";
const restoredRaces = new WeakSet();
export const isRestoredRace = race => restoredRaces.has(race);

function check(condition) {
    if (!condition) throw new Error("Invalid APEX save");
}

function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

function finiteNumbers(key, value) {
    if (typeof value === "number") check(Number.isFinite(value));
    return value;
}

function checkConfiguration(config) {
    for (const key of ["p", "a", "h"]) {
        const value = config[key];
        check(Number.isFinite(value) && value >= 0 && value <= 1
            && Number.isInteger(value * ANNEALING_SETTINGS.gridSize));
    }
}

// Commit a pending lap only on the copy. The live animation still owns its callback.
export function serializeGame(state) {
    // Reject a misplaced training race before projecting a pending lap or writing apex.save.
    if (state.race) check(state.race.type === RACE_TYPE.SEASON);
    if (state.race?.status === RACE_STATUS.ANIMATING) {
        state = structuredClone(state);
        check(completeLap(state.race));
        if (state.race.status === RACE_STATUS.FINISHED) check(completeSeasonRace(state.race, state));
    }
    const { race, saveVersion, car, season, team, setupSession, tutorial } = state;
    if (race) check(!race.pendingResult && [
        RACE_STATUS.DECISION, RACE_STATUS.SUSPENDED, RACE_STATUS.FINISHED, RACE_STATUS.DNF
    ].includes(race.status));

    // Rebuild opponents and telemetry from decisions, never from animation frames.
    return JSON.stringify({
        saveVersion, car, season, team, setupSession, tutorial,
        race: race && {
            round: race.seasonRound,
            trackId: race.track.id,
            conditions: race.conditions,
            status: race.status === RACE_STATUS.DECISION ? RACE_STATUS.SUSPENDED : race.status,
            actions: race.actionHistory.map(entry => entry.action),
            selectedAction: race.selectedAction
        }
    }, finiteNumbers);
}

function restoreRace(saved, state) {
    const track = TRACKS[saved.round - 1];
    check(Number.isInteger(saved.round) && track && track.id === saved.trackId);
    check(Array.isArray(saved.actions) && saved.actions.length <= track.laps);
    const historical = saved.conditions;
    if (historical) {
        check(historical.track.id === track.id && historical.track.laps === track.laps);
        checkConfiguration(historical.car.configuration);
        for (const [key, settings] of Object.entries(DEVELOPMENT_SETTINGS)) {
            const level = historical.car.development[key];
            check(Number.isInteger(level) && level >= 1 && level <= settings.prices.length + 1);
        }
        check(historical.initialState.lap === 1);
        for (const key of ["fuel", "tyres"]) {
            const value = historical.initialState[key];
            check(Number.isInteger(value) && value >= 0 && value <= 100);
        }
        if (historical.opponentProfiles !== undefined) {
            check(Array.isArray(historical.opponentProfiles) && historical.opponentProfiles.length === OPPONENT_TEAMS.length);
            const ids = new Set(OPPONENT_TEAMS.map(team => team.id));
            for (const profile of historical.opponentProfiles) {
                check(ids.delete(profile.id) && ["AGGRESSIVE", "BALANCED", "EARLY_ATTACK", "LATE_ATTACK", "CONSERVATIVE"].includes(profile.strategy));
                for (const key of ["p", "a", "h"]) check(Number.isFinite(profile.car.configuration[key]) && profile.car.configuration[key] >= 0 && profile.car.configuration[key] <= 1);
                if (profile.car.development) for (const [key, settings] of Object.entries(DEVELOPMENT_SETTINGS)) {
                    const level = profile.car.development[key]; check(Number.isInteger(level) && level >= 1 && level <= settings.prices.length + 1);
                }
            }
            check(ids.size === 0);
        }
    }
    // Version-1 races saved before snapshots predate the revised Circuit 02.
    const restoredTrack = historical?.track ?? (saved.round === 2 ? LEGACY_CIRCUIT_02 : track);
    const race = createRace(restoredTrack, historical?.car ?? state.car, {
        initialFuel: historical?.initialState.fuel,
        initialTyres: historical?.initialState.tyres,
        opponentProfiles: historical?.opponentProfiles ?? null,
        legacyOpponents: !historical?.opponentProfiles
    });
    restoredRaces.add(race);
    race.seasonRound = saved.round;
    race.status = RACE_STATUS.DECISION;
    for (const action of saved.actions) {
        race.selectedAction = { ...action };
        check(executeLap(race).valid && completeLap(race));
    }
    const { mode, pitStop } = saved.selectedAction;
    check(typeof mode === "string" && Object.hasOwn(DRIVING_MODES, mode) && typeof pitStop === "boolean");
    race.selectedAction = { mode, pitStop };
    if (saved.status === RACE_STATUS.DNF) check(!executeLap(race).valid);
    const { results, completed, currentRound } = state.season;
    if (saved.status === RACE_STATUS.SUSPENDED) {
        check(!completed && saved.round === currentRound && race.status === RACE_STATUS.DECISION);
        race.status = RACE_STATUS.SUSPENDED;
    } else {
        const result = results.at(-1);
        check(result && saved.round === result.round && result.status === saved.status
            && result.completedLaps === race.actionHistory.length
            && Math.abs(result.totalTime - race.totalTime) < 1e-8
            && result.dnfReason === race.dnfReason && !state.setupSession);
    }
    check(race.status === saved.status);
    return race;
}

function validateSetup(session, state) {
    const { currentRound, completed } = state.season;
    check(!completed && session.round === currentRound && (same(session.track, TRACKS[currentRound - 1])
        || (currentRound === 2 && same(session.track, LEGACY_CIRCUIT_02))));
    check(same(session.car.development, state.car.development) && typeof session.finalized === "boolean");
    checkConfiguration(session.car.configuration);
    checkConfiguration(session.currentConfiguration);
    checkConfiguration(session.bestConfiguration);
    check(same(state.car.configuration, session.finalized ? session.bestConfiguration : session.car.configuration));
    check(Number.isInteger(session.resources) && session.resources >= 0
        && session.resources <= SETUP_SETTINGS.initialResources);
    check(Number.isInteger(session.rngState) && session.rngState >= 0 && session.rngState <= 0xffffffff);
    check(Number.isInteger(session.seed) && Number.isInteger(session.reheats) && session.reheats >= 0);
    check(Number.isFinite(session.temperature) && session.temperature > 0
        && session.temperature <= ANNEALING_SETTINGS.initialTemperature);
    for (const time of [session.initialTime, session.currentTime, session.bestTime]) {
        check(Number.isFinite(time) && time > 0);
    }
    check(Array.isArray(session.history) && session.history.length === session.iteration);
    for (const entry of session.history) {
        checkConfiguration(entry.candidate);
        check(Number.isInteger(entry.iteration) && Number.isFinite(entry.probability)
            && (entry.candidateTime === null || Number.isFinite(entry.candidateTime)));
    }
    check(session.cache && session.cache.constructor === Object
        && session.evaluations === Object.keys(session.cache).length);
    for (const [key, time] of Object.entries(session.cache)) {
        check(/^(?:10|[0-9]):(?:10|[0-9]):(?:10|[0-9])$/.test(key));
        check(time === null || (Number.isFinite(time) && time > 0));
    }
    for (const [config, time] of [
        [session.car.configuration, session.initialTime],
        [session.currentConfiguration, session.currentTime],
        [session.bestConfiguration, session.bestTime]
    ]) {
        const key = ["p", "a", "h"].map(k => config[k] * ANNEALING_SETTINGS.gridSize).join(":");
        check(session.cache[key] === time && session.bestTime <= time);
    }
}

function validateSeason(state, initial) {
    const { team, car, season } = state;
    const { results } = season;
    check(Array.isArray(results) && results.length <= TRACKS.length);
    check(season.completed === (results.length === TRACKS.length)
        && season.currentRound === Math.min(results.length + 1, TRACKS.length));
    check(validTeamName(team.name) && validTeamColor(team.color));
    checkConfiguration(car.configuration);
    let budget = initial.team.budget;
    for (const [part, settings] of Object.entries(DEVELOPMENT_SETTINGS)) {
        const level = car.development[part];
        check(Number.isInteger(level) && level >= 1 && level <= settings.prices.length + 1);
        for (const price of settings.prices.slice(0, level - 1)) budget -= price;
    }
    const ids = initial.season.standings.map(row => row.id);
    results.forEach((result, index) => {
        const track = TRACKS[index];
        check(result.round === index + 1 && result.trackId === track.id);
        const remaining = new Set(ids);
        check(Array.isArray(result.classification));
        result.classification.forEach((entry, i) => {
            check(remaining.delete(entry.id) && entry.position === i + 1);
            check(Number.isFinite(entry.totalTime) && entry.totalTime >= 0
                && Number.isInteger(entry.completedLaps) && entry.completedLaps >= 0
                && entry.completedLaps <= track.laps);
            const award = getAward(entry.position, entry.status);
            for (const key of Object.keys(award)) check(entry[key] === award[key]);
            if (entry.id === "player") {
                for (const key of ["status", "completedLaps", "totalTime", "points", "prize", "funding"]) {
                    check(result[key] === entry[key]);
                }
                check(result.position === (entry.status === RACE_STATUS.DNF ? null : entry.position));
            }
        });
        check(remaining.size === 0);
        budget += result.prize + result.funding;
    });
    const rows = buildStandings(team.name, results);
    check(same(rows, season.standings) && team.points === rows.find(row => row.id === "player").points);
    check(budget >= 0 && team.budget === budget);
}

export function deserializeGame(text) {
    const data = JSON.parse(text, finiteNumbers);
    const initial = createInitialState();
    check(Number.isInteger(data.saveVersion));
    if (data.saveVersion !== initial.saveVersion) throw new RangeError("Unsupported save version");
    const { saveVersion, team, car, season, setupSession, tutorial } = data;
    check(tutorial && tutorial.constructor === Object);
    const state = { saveVersion, team, car, season, setupSession, tutorial, race: null };
    validateSeason(state, initial);
    if (setupSession !== null) {
        validateSetup(setupSession, state);
        if (state.season.currentRound === 2 && same(setupSession.track, LEGACY_CIRCUIT_02) && !data.race) {
            state.setupSession = refreshSetupSession(setupSession, state.car, TRACKS[1]);
        }
    }
    if (data.race !== null) state.race = restoreRace(data.race, state);
    return state;
}

export function createSaveManager(storage) {
    let active = false;
    let issue = null;
    let blocked = false;

    function load() {
        let raw;
        try {
            raw = storage().getItem(SAVE_KEY);
        } catch {
            blocked = true;
            issue = "unavailable";
            return;
        }
        if (raw === null) return;
        try {
            const restored = deserializeGame(raw);
            Object.assign(gameState, restored);
            active = true;
        } catch (error) {
            issue = error instanceof RangeError ? "version" : "corrupt";
        }
    }

    function save() {
        if (!active || blocked) return false;
        try {
            storage().setItem(SAVE_KEY, serializeGame(gameState));
            issue = null;
            return true;
        } catch {
            issue = "failed";
            return false;
        }
    }

    function newSeason(confirmed = false, identity) {
        if ((active || issue) && !confirmed) return false;
        const state = createInitialState();
        if (identity) {
            if (!validTeamName(identity.name) || !validTeamColor(identity.color)) return false;
            state.team.name = identity.name;
            state.team.color = identity.color;
            state.season.standings = buildStandings(identity.name, []);
        }
        state.car.configuration = { p: 0.6, a: 0.8, h: 0.6 };
        state.tutorial.preparationAfterGP1 = true;
        Object.assign(gameState, state);
        active = true;
        save();
        return true;
    }

    return { load, save, newSeason, get active() { return active; }, get issue() { return issue; } };
}

export const saves = createSaveManager(() => localStorage);
