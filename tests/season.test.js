import { createInitialState, gameState } from "../game/js/core/state.js";
import { buildStandings, getAward } from "../game/js/systems/championship.js";
import { executeLap, completeLap, togglePitStop, RACE_STATUS } from "../game/js/systems/race.js";
import {
    getCurrentTrack, getRoundResult, getSeasonCalendar, isSeasonCompleted,
    canStartSeasonRace, startSeasonRace, completeSeasonRace,
    suspendSeasonRace, resumeSeasonRace
} from "../game/js/systems/season.js";

let passed = 0;
let failed = 0;

function assert(condition, message = "Assertion failed") {
    if (!condition) throw new Error(message);
}

function test(name, check) {
    Object.assign(gameState, createInitialState());
    const row = document.createElement("p");
    try {
        check();
        passed++;
        row.className = "passed";
        row.textContent = "PASS " + name;
    } catch (error) {
        failed++;
        row.className = "failed";
        row.textContent = "FAIL " + name + " — " + error.message;
    }
    document.getElementById("results").appendChild(row);
}

function drive(dnf = false) {
    const race = startSeasonRace();
    if (dnf) race.fuel = 0;
    for (let lap = 1; lap <= race.track.laps; lap++) {
        if (lap === 5) togglePitStop(race);
        if (!executeLap(race).valid) break;
        assert(completeLap(race));
    }
    assert(race.status === (dnf ? RACE_STATUS.DNF : RACE_STATUS.FINISHED), race.status);
    return race;
}

function finish(dnf = false) {
    const race = drive(dnf);
    assert(completeSeasonRace(race));
    assert(gameState.race === race, "Debrief lost");
    gameState.race = null;
    return race;
}

test("Initial state", () => {
    assert(gameState.season.currentRound === 1 && !isSeasonCompleted());
    assert(!gameState.season.results.length && canStartSeasonRace());
});
test("Prototype calendar", () => assert(getSeasonCalendar().length === 2));
test("First circuit", () => assert(getCurrentTrack().id === "circuit-01"));
test("Initial statuses", () => {
    assert(getSeasonCalendar().map(entry => entry.status).join() === "CURRENT,UPCOMING");
});
test("Official start and double start", () => {
    const race = startSeasonRace();
    assert(race.seasonRound === 1 && race.track.id === "circuit-01");
    assert(!startSeasonRace() && gameState.race === race);
});
test("Reject unfinished race", () => {
    const race = startSeasonRace();
    assert(!completeSeasonRace(race));
    executeLap(race);
    assert(!completeSeasonRace(race) && !getRoundResult(1));
});
test("Finish snapshot", () => {
    const race = finish();
    const result = getRoundResult(1);
    assert(result.completedLaps === 8 && result.totalTime === race.totalTime);
    assert(result.position > 0 && result.status === "FINISHED");
});
test("Advance once", () => {
    finish();
    assert(gameState.season.currentRound === 2 && !isSeasonCompleted());
    assert(getSeasonCalendar().map(entry => entry.status).join() === "COMPLETED,CURRENT");
});
test("Start second circuit", () => {
    finish();
    const race = startSeasonRace();
    assert(race.track.id === "circuit-02" && race.track.baseLapTime === 92);
});
test("Duplicate result", () => {
    const race = drive();
    assert(completeSeasonRace(race));
    const before = JSON.stringify(gameState.season);
    assert(!completeSeasonRace(race) && JSON.stringify(gameState.season) === before);
});
test("DNF advances", () => {
    finish(true);
    assert(getCurrentTrack().id === "circuit-02" && getRoundResult(1).position === null);
});
test("DNF reason", () => {
    finish(true);
    assert(getRoundResult(1).dnfReason === "INSUFFICIENT_FUEL");
});
test("Six classified participants even after DNF", () => {
    finish(true);
    const entries = getRoundResult(1).classification;
    assert(new Set(entries.map(entry => entry.id)).size === 6);
    assert(entries.find(entry => entry.id === "player").status === "DNF");
});
test("Finish both rounds", () => {
    finish();
    finish();
    assert(isSeasonCompleted() && gameState.season.currentRound === 2);
    assert(getSeasonCalendar().every(entry => entry.status === "COMPLETED"));
});
test("Final DNF", () => {
    finish();
    finish(true);
    assert(isSeasonCompleted() && getRoundResult(2).status === "DNF");
});
test("No track after final", () => {
    finish();
    finish();
    assert(getCurrentTrack() === null);
});
test("No third race", () => {
    finish();
    finish();
    assert(!canStartSeasonRace() && !startSeasonRace() && !gameState.race);
});
test("Reject stale race, wrong track and unofficial race", () => {
    const old = finish();
    const race = drive();
    assert(!completeSeasonRace(old));
    race.track.id = old.track.id;
    assert(!completeSeasonRace(race));
    race.track.id = "circuit-02";
    delete race.seasonRound;
    assert(!completeSeasonRace(race) && !getRoundResult(2));
});
test("History independent of live race", () => {
    const race = finish();
    const snapshot = JSON.stringify(getRoundResult(1));
    race.totalTime = 0;
    race.opponents[0].totalTime = 0;
    race.actionHistory.length = 0;
    assert(JSON.stringify(getRoundResult(1)) === snapshot);
});
test("Carry points and money through a finish and DNF", () => {
    const budget = gameState.team.budget;
    finish();
    const first = getRoundResult(1);
    finish(true);
    assert(gameState.team.points === first.points && first.points > 0);
    assert(gameState.team.budget === budget + first.prize + 500);
});
test("Six teams before the first race", () => {
    const rows = gameState.season.standings;
    assert(rows.length === 6 && rows.every(row => row.points === 0));
});
test("Awards for all six positions", () => {
    const prizes = [5000, 4000, 3000, 2000, 1500, 1000];
    [10, 8, 6, 4, 2, 1].forEach((points, index) => {
        const award = getAward(index + 1, "FINISHED");
        assert(award.points === points && award.prize === prizes[index] && !award.funding);
    });
});
test("A retirement is never a scoring finish", () => {
    const award = getAward(1, "DNF");
    assert(award.points === 0 && award.prize === 0 && award.funding === 500);
    finish(true);
    const player = gameState.season.standings.find(row => row.id === "player");
    assert(player.points === 0 && player.finishes.every(count => count === 0));
    assert(gameState.season.standings.some(row => row.points === 10));
});
test("All team totals after two rounds", () => {
    finish();
    finish();
    const { standings, results } = gameState.season;
    for (const [index, row] of standings.entries()) {
        const entries = results.map(result => result.classification.find(e => e.id === row.id));
        const expected = entries.reduce((sum, e) =>
            sum + (e.status === "DNF" ? 0 : [10, 8, 6, 4, 2, 1][e.position - 1]), 0);
        assert(row.points === expected);
        if (index) assert(standings[index - 1].points >= row.points);
        if (row.id === "player") assert(row.points === gameState.team.points);
    }
});
test("Replaying a terminal event cannot pay twice", () => {
    for (const dnf of [false, true]) {
        const race = drive(dnf);
        assert(completeSeasonRace(race));
        const before = JSON.stringify(gameState);
        assert(!completeSeasonRace(race) && JSON.stringify(gameState) === before);
        gameState.race = null;
    }
});
test("No payout for nonterminal or unofficial races", () => {
    const before = JSON.stringify(gameState.team);
    const race = startSeasonRace();
    assert(!completeSeasonRace(race));
    delete race.seasonRound;
    race.fuel = 0;
    executeLap(race);
    assert(!completeSeasonRace(race) && JSON.stringify(gameState.team) === before);
});

function rankedRounds(...orders) {
    const results = orders.map(order => ({
        classification: order.map((id, i) => ({
            id, position: i + 1, status: "FINISHED", ...getAward(i + 1, "FINISHED")
        }))
    }));
    return buildStandings(gameState.team.name, results);
}

test("A win and third beat two seconds on equal points", () => {
    const rows = rankedRounds(["vortex", "player", "nova"], ["nova", "player", "vortex"]);
    assert(rows[0].points === 16 && rows[2].points === 16);
    assert(rows[2].id === "player" && rows[2].rank === 3);
});
test("Second places decide when wins match", () => {
    const rows = rankedRounds(
        ["nova", "vortex", "player", "forge"],
        ["nova", "forge", "player", "vortex"]
    );
    assert(rows[1].points === 12 && rows[3].points === 12);
    assert(rows[3].id === "player" && rows[3].rank === 4);
});
test("Exact ties share rank and skip next place", () => {
    const rows = rankedRounds(["player", "nova", "forge"], ["nova", "player", "forge"]);
    assert(rows[0].rank === 1 && rows[1].rank === 1 && rows[2].rank === 3);
});
test("Two DNFs still allow completion with base funding", () => {
    finish(true);
    finish(true);
    assert(isSeasonCompleted() && gameState.team.budget === 11000 && !gameState.team.points);
});

test("A stale start confirmation cannot launch the next round", () => {
    finish();
    assert(!startSeasonRace(1) && !gameState.race);
    assert(startSeasonRace(2).track.id === "circuit-02");
});
test("Exit before lap one can only resume the same race", () => {
    const race = startSeasonRace();
    assert(suspendSeasonRace(race) && race.status === RACE_STATUS.SUSPENDED);
    assert(!canStartSeasonRace() && !startSeasonRace() && !completeSeasonRace(race));
    assert(!executeLap(race).valid && !togglePitStop(race));
    assert(resumeSeasonRace(race) && gameState.race === race && race.lap === 1);
});
test("Suspension preserves every decision, resource and opponent", () => {
    const race = startSeasonRace();
    assert(executeLap(race).valid && completeLap(race));
    race.selectedAction.mode = "SAVE";
    togglePitStop(race);
    const before = JSON.stringify(gameState);
    assert(suspendSeasonRace(race) && resumeSeasonRace(race));
    assert(JSON.stringify(gameState) === before);
});
test("Suspension rejected during animation", () => {
    const race = startSeasonRace();
    executeLap(race);
    assert(!suspendSeasonRace(race) && !resumeSeasonRace(race));
    assert(completeLap(race) && !completeLap(race) && race.lap === 2);
});
test("No duplicate exit or resume", () => {
    const race = startSeasonRace();
    assert(!resumeSeasonRace(race));
    assert(suspendSeasonRace(race) && !suspendSeasonRace(race));
    assert(resumeSeasonRace(race) && !resumeSeasonRace(race));
});
test("Stale and terminal races cannot be suspended", () => {
    const race = drive();
    assert(!suspendSeasonRace(race) && completeSeasonRace(race));
    gameState.race = null;
    const second = startSeasonRace();
    assert(!suspendSeasonRace(race) && suspendSeasonRace(second));
    assert(!resumeSeasonRace({ ...second }) && resumeSeasonRace(second));
});
test("Repeated exits preserve finish and single payout", () => {
    const race = startSeasonRace();
    for (let lap = 1; lap <= 8; lap++) {
        if (lap === 5) togglePitStop(race);
        assert(suspendSeasonRace(race) && resumeSeasonRace(race));
        assert(executeLap(race).valid && completeLap(race));
    }
    assert(completeSeasonRace(race) && !completeSeasonRace(race));
    assert(gameState.team.budget === 10000 + getRoundResult(1).prize);
    assert(gameState.season.results.length === 1 && race.actionHistory.length === 8);
});
test("A DNF after resuming is final", () => {
    const race = startSeasonRace();
    assert(suspendSeasonRace(race) && resumeSeasonRace(race));
    race.fuel = 0;
    executeLap(race);
    assert(!suspendSeasonRace(race) && completeSeasonRace(race));
    assert(!resumeSeasonRace(race) && gameState.team.budget === 10500);
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
