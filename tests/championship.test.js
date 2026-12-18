import { createInitialState, gameState } from "../game/js/core/state.js";
import { createSaveManager, deserializeGame, serializeGame } from "../game/js/core/save.js";
import { renderSeasonResults } from "../game/js/screens/seasonResults.js";
import { t } from "../game/js/core/i18n.js";
import { getSeasonSummary, buildStandings, getAward } from "../game/js/systems/championship.js";
import { startSeasonRace, completeSeasonRace, resumeSeasonRace } from "../game/js/systems/season.js";
import { openRoundSetup, runSetupAction, finalizeSetup } from "../game/js/systems/setup.js";
import { buyUpgrade } from "../game/js/systems/garage.js";
import { completeLap, executeLap } from "../game/js/systems/race.js";
import { solveBellman } from "../game/js/optimization/bellman.js";
import { analyzeRace } from "../game/js/systems/raceAnalysis.js";

let passed = 0;
let failed = 0;

function assert(ok, message = "Assertion failed") {
    if (!ok) throw new Error(message);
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
        row.textContent = "FAIL " + name + " — " + error.stack;
    }
    document.getElementById("results").appendChild(row);
}

function reload() {
    Object.assign(gameState, deserializeGame(serializeGame(gameState)));
}

function drive(pit = true) {
    const race = startSeasonRace();
    for (let lap = 1; lap <= race.track.laps; lap++) {
        race.selectedAction.pitStop = pit && lap === 5;
        if (!executeLap(race).valid) break;
        assert(completeLap(race));
    }
    assert(completeSeasonRace(race));
    gameState.race = null;
}

// Use the solver only as a reproducible test driver.
function optimizedRound(exploreCount) {
    const session = openRoundSetup();
    for (let i = 0; i < 20; i++) {
        assert(runSetupAction(session, i < exploreCount ? "EXPLORE" : "REFINE"));
    }
    assert(finalizeSetup(session, gameState.car));
    reload();
    let race = startSeasonRace();
    const solution = solveBellman({ lap: 1, fuel: race.fuel, tyres: race.tyres }, race.car, race.track);
    for (const step of solution.strategy) {
        race.selectedAction = { ...step.action };
        assert(executeLap(race).valid);
        if (step.lap === 3) {
            reload();
            race = gameState.race;
            assert(resumeSeasonRace(race));
        } else {
            assert(completeLap(race));
        }
    }
    assert(completeSeasonRace(race));
    reload();
    assert(!completeSeasonRace(gameState.race));
    assert(analyzeRace(gameState.race).totalTimeLoss < 1e-8);
    gameState.race = null;
}

test("Final radio uses sporting rank and distinguishes a shared title", () => {
    const { season, team } = gameState;
    const wins = [{ id: "player", position: 1 }, { id: "vortex", position: 3 }];
    const other = [{ id: "vortex", position: 1 }, { id: "player", position: 3 }];
    season.completed = true;
    season.results = [wins, other].map(entries => ({
        classification: entries.map(entry => ({ ...entry, status: "FINISHED", points: getAward(entry.position, "FINISHED").points }))
    }));
    season.standings = buildStandings(team.name, season.results);
    const summary = getSeasonSummary(gameState);
    assert(summary.rank === 1 && summary.tied && summary.champions.length === 2);
    assert(renderSeasonResults(summary, [], "").includes(t("results.radio.shared")));
});
test("Summary is unavailable before final classification", () => {
    assert(getSeasonSummary(gameState) === null);
    drive();
    assert(getSeasonSummary(gameState) === null);
});
test("Shared title with setup, upgrades, in-flight reload and debrief", () => {
    optimizedRound(1);
    assert(buyUpgrade("engine") && buyUpgrade("aerodynamics"));
    optimizedRound(1);
    const summary = getSeasonSummary(gameState);
    assert(summary.rank === 1 && summary.tied && summary.champions.includes(gameState.team.name));
    assert(summary.points === 16 && summary.wins === 1 && summary.podiums === 2);
    assert(summary.prize === 8000 && summary.spent === 11500 && gameState.team.budget === 6500);
});
test("Winning the last race does not override season points", () => {
    optimizedRound(8);
    assert(buyUpgrade("engine") && buyUpgrade("aerodynamics"));
    optimizedRound(8);
    const summary = getSeasonSummary(gameState);
    assert(summary.rank === 3 && summary.bestFinish === 1 && summary.wins === 1);
    assert(summary.points === 12 && summary.champions.length === 1);
});
test("Two DNFs, shared opponent title and no best finish", () => {
    drive(false);
    drive(false);
    const summary = getSeasonSummary(gameState);
    assert(summary.bestFinish === null && summary.dnfs === 2 && !summary.points);
    assert(summary.champions.length === 2 && summary.rank === 6);
    assert(summary.funding === 1000 && summary.prize === 0 && gameState.team.budget === 11000);
});
test("Shared title includes the player", () => {
    const results = [["player", "nova"], ["nova", "player"]].map(order => ({
        classification: order.map((id, i) => ({
            id, position: i + 1, status: "FINISHED", ...getAward(i + 1, "FINISHED")
        })),
        status: "FINISHED", prize: 0, funding: 0
    }));
    const standings = buildStandings(gameState.team.name, results);
    const summary = getSeasonSummary({ season: { completed: true, results, standings }, car: gameState.car });
    assert(summary.rank === 1 && summary.tied && summary.champions.length === 2);
    assert(summary.champions.includes(gameState.team.name));
});
test("Finish and DNF preserve the valid best result", () => {
    drive();
    drive(false);
    const summary = getSeasonSummary(gameState);
    assert(summary.bestFinish === 5 && summary.dnfs === 1 && summary.points === 2);
    assert(summary.prize === 1500 && summary.funding === 500);
});
test("Reopening results is read-only and no third GP exists", () => {
    drive();
    drive();
    const saved = serializeGame(gameState);
    const before = getSeasonSummary(gameState);
    reload();
    assert(JSON.stringify(before) === JSON.stringify(getSeasonSummary(gameState)));
    assert(!startSeasonRace() && !openRoundSetup() && !buyUpgrade("engine"));
    assert(serializeGame(gameState) === saved);
});
test("Cancel retry or reset the full season after confirmation", () => {
    const data = new Map();
    const manager = createSaveManager(() => ({
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value)
    }));
    manager.newSeason();
    drive();
    assert(buyUpgrade("engine"));
    drive();
    assert(manager.save() && !manager.newSeason() && gameState.season.completed);
    assert(manager.newSeason(true));
    manager.load();
    const expected = createInitialState();
    expected.car.configuration = { p: 0.6, a: 0.8, h: 0.6 };
    expected.tutorial.preparationAfterGP1 = true;
    assert(serializeGame(gameState) === serializeGame(expected));
    assert(startSeasonRace().seasonRound === 1);
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
