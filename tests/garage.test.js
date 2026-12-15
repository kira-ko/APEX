import { createInitialState, gameState } from "../game/js/core/state.js";
import { TRACKS } from "../game/js/data/tracks.js";
import { DEVELOPMENT_SETTINGS } from "../game/js/data/settings.js";
import { buyUpgrade, getUpgrade } from "../game/js/systems/garage.js";
import { startSeasonRace, completeSeasonRace } from "../game/js/systems/season.js";
import { executeLap, completeLap } from "../game/js/systems/race.js";
import { analyzeRace } from "../game/js/systems/raceAnalysis.js";
import { openRoundSetup, runSetupAction, finalizeSetup } from "../game/js/systems/setup.js";
import { simulateLap } from "../game/js/optimization/model.js";
import { solveBellman } from "../game/js/optimization/bellman.js";
import { evaluateConfiguration } from "../game/js/optimization/annealing.js";

const start = { lap: 1, fuel: 100, tyres: 100 };
const action = { mode: "BALANCED", pitStop: false };
let passed = 0;
let failed = 0;

function assert(ok, message = "Assertion failed") {
    if (!ok) throw new Error(message);
}

function close(a, b) {
    assert(Math.abs(a - b) < 1e-8, a + " != " + b);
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

function retire() {
    const race = startSeasonRace();
    race.fuel = 0;
    executeLap(race);
    assert(completeSeasonRace(race));
    gameState.race = null;
}

test("Base car until GP1 ends", () => {
    assert(getUpgrade("engine").reason === "locked" && !buyUpgrade("engine"));
    assert(gameState.team.budget === 10000);
});
test("Exact budget after DNF and independent configuration", () => {
    retire();
    const config = JSON.stringify(gameState.car.configuration);
    assert(buyUpgrade("aerodynamics") && buyUpgrade("suspension"));
    assert(gameState.team.budget === 0 && !buyUpgrade("engine"));
    assert(JSON.stringify(gameState.car.configuration) === config);
});
test("Insufficient funds leave state unchanged", () => {
    retire();
    gameState.team.budget = 5999;
    const before = JSON.stringify(gameState);
    assert(!buyUpgrade("engine") && JSON.stringify(gameState) === before);
});
test("Reject invalid budgets", () => {
    retire();
    for (const budget of [-1, NaN, Infinity, 7000.5]) {
        gameState.team.budget = budget;
        assert(!buyUpgrade("engine") && gameState.car.development.engine === 1);
    }
});
test("Reject unknown components and invalid levels", () => {
    retire();
    assert(!buyUpgrade("toString") && !buyUpgrade("wheels"));
    for (const level of [0, -1, 1.5, 4, NaN]) {
        gameState.car.development.engine = level;
        assert(!buyUpgrade("engine") && gameState.team.budget === 10500);
    }
});
for (const [component, settings] of Object.entries(DEVELOPMENT_SETTINGS)) {
    test(component + " prices and level cap", () => {
        retire();
        gameState.team.budget = 50000;
        let balance = gameState.team.budget;
        for (const price of settings.prices) {
            assert(buyUpgrade(component));
            balance -= price;
            assert(gameState.team.budget === balance);
        }
        assert(!buyUpgrade(component) && gameState.team.budget === balance);
        assert(getUpgrade(component).reason === "max");
    });
}
test("Race lock and snapshot", () => {
    retire();
    assert(buyUpgrade("suspension"));
    const race = startSeasonRace();
    assert(!buyUpgrade("aerodynamics"));
    gameState.car.development.suspension = 3;
    assert(race.car.development.suspension === 2);
});
test("Season end locks purchases", () => {
    retire();
    retire();
    assert(!buyUpgrade("engine") && gameState.team.budget === 11000);
});
test("Level one and absent development are equivalent", () => {
    const car = gameState.car;
    for (const track of TRACKS) {
        const base = simulateLap(start, action, { configuration: car.configuration }, track);
        assert(JSON.stringify(base) === JSON.stringify(simulateLap(start, action, car, track)));
    }
});
test("Engine efficiency before integer rounding", () => {
    const car = gameState.car;
    car.configuration.p = 0.6;
    const before = simulateLap(start, action, car, TRACKS[0]);
    car.development.engine = 2;
    const after = simulateLap(start, action, car, TRACKS[0]);
    close(before.lapTime - after.lapTime, 0.5);
    assert(before.fuelConsumption === 11 && after.fuelConsumption === 10);
});
test("Aero benefit depends on track", () => {
    for (const track of TRACKS) {
        const car = createInitialState().car;
        const before = simulateLap(start, action, car, track);
        car.development.aerodynamics = 2;
        const after = simulateLap(start, action, car, track);
        close(before.lapTime - after.lapTime, 1 - track.highSpeedRatio);
    }
});
test("Suspension reduces wear", () => {
    const car = gameState.car;
    const before = simulateLap(start, action, car, TRACKS[0]);
    car.development.suspension = 2;
    const after = simulateLap(start, action, car, TRACKS[0]);
    assert(before.tyreWear === 14 && after.tyreWear === 13);
    close(before.lapTime - after.lapTime, 0.25);
});
test("Pending setup refreshed without resource reset", () => {
    retire();
    const old = openRoundSetup();
    assert(runSetupAction(old, "EXPLORE"));
    assert(buyUpgrade("engine"));
    const next = gameState.setupSession;
    assert(next.cache !== old.cache && next.resources === 95 && !next.history.length);
    assert(next.temperature === old.temperature && next.rngState === old.rngState);
    for (const key of ["best", "current"]) {
        close(next[key + "Time"], evaluateConfiguration(next[key + "Configuration"], gameState.car, TRACKS[1]));
    }
    assert(runSetupAction(next, "REFINE") && next.resources === 90);
});
test("Installed setup stays locked and is revalued", () => {
    retire();
    const old = openRoundSetup();
    runSetupAction(old, "EXPLORE");
    assert(finalizeSetup(old, gameState.car));
    assert(buyUpgrade("aerodynamics"));
    const next = gameState.setupSession;
    assert(next.finalized && !runSetupAction(next, "EXPLORE") && next.resources === 95);
    close(next.bestTime, evaluateConfiguration(gameState.car.configuration, gameState.car, TRACKS[1]));
    assert(next.bestTime < old.bestTime);
});
test("Bellman, annealing, GP2 and debrief agree", () => {
    retire();
    assert(buyUpgrade("suspension") && buyUpgrade("aerodynamics"));
    const race = startSeasonRace();
    const solution = solveBellman(start, race.car, race.track);
    close(solution.minimumTime, evaluateConfiguration(race.car.configuration, race.car, race.track));
    for (const step of solution.strategy) {
        race.selectedAction = { ...step.action };
        assert(executeLap(race).valid && completeLap(race));
    }
    close(race.totalTime, solution.minimumTime);
    close(analyzeRace(race).totalTimeLoss, 0);
    assert(completeSeasonRace(race));
    assert(gameState.team.budget === gameState.season.results[1].prize);
});

test("Repeated visits keep resources, history and random state", () => {
    const session = openRoundSetup();
    assert(session.round === 1 && session.track.id === TRACKS[0].id);
    assert(runSetupAction(session, "EXPLORE") && runSetupAction(session, "REHEAT"));
    const snapshot = JSON.stringify(session);
    assert(openRoundSetup() === session && session.resources === 87);
    assert(JSON.stringify(session) === snapshot && gameState.team.budget === 10000);
});
test("Installed configuration starts GP2 with a fresh objective and allowance", () => {
    const first = openRoundSetup();
    runSetupAction(first, "EXPLORE");
    runSetupAction(first, "REFINE");
    assert(finalizeSetup(first, gameState.car));
    assert(openRoundSetup().finalized && !runSetupAction(first, "EXPLORE"));
    retire();
    const next = openRoundSetup();
    assert(next.round === 2 && next.track.id === TRACKS[1].id);
    assert(next.resources === 100 && !next.finalized && !next.history.length);
    assert(next.cache !== first.cache && next.evaluations === 1);
    assert(JSON.stringify(next.currentConfiguration) === JSON.stringify(first.bestConfiguration));
    close(next.initialTime, solveBellman(start, gameState.car, TRACKS[1]).minimumTime);
    assert(runSetupAction(next, "REFINE"));
});
test("Uninstalled work expires and stale controls cannot affect GP2", () => {
    const first = openRoundSetup();
    const original = JSON.stringify(gameState.car.configuration);
    runSetupAction(first, "EXPLORE");
    retire();
    const second = openRoundSetup();
    assert(!runSetupAction(first, "EXPLORE") && !finalizeSetup(first, gameState.car));
    assert(JSON.stringify(second.currentConfiguration) === original && second.resources === 100);
});
test("No installation or tests during a race", () => {
    const first = openRoundSetup();
    startSeasonRace();
    assert(!openRoundSetup() && !runSetupAction(first, "REFINE"));
    assert(!finalizeSetup(first, gameState.car));
});
test("No lab after the final round", () => {
    retire();
    const session = openRoundSetup();
    retire();
    assert(!openRoundSetup() && !gameState.setupSession);
    assert(!finalizeSetup(session, gameState.car));
});
test("Old setup invalid after an upgrade", () => {
    retire();
    const old = openRoundSetup();
    runSetupAction(old, "REFINE");
    assert(buyUpgrade("engine"));
    assert(!finalizeSetup(old, gameState.car) && !runSetupAction(old, "REHEAT"));
    const next = openRoundSetup();
    assert(next.round === 2 && next.resources === 95);
    close(next.initialTime, solveBellman(start, gameState.car, TRACKS[1]).minimumTime);
});
test("Exhausted quota cannot refill or prevent installation", () => {
    const session = openRoundSetup();
    for (let i = 0; i < 20; i++) assert(runSetupAction(session, "REFINE"));
    assert(openRoundSetup().resources === 0 && !runSetupAction(session, "EXPLORE"));
    assert(finalizeSetup(session, gameState.car));
});
test("Track mismatch discards stale estimates without refund", () => {
    const session = openRoundSetup();
    runSetupAction(session, "EXPLORE");
    session.track.baseLapTime++;
    assert(!finalizeSetup(session, gameState.car));
    const next = openRoundSetup();
    assert(next !== session && next.resources === 95 && next.cache !== session.cache);
    close(next.initialTime, solveBellman(start, gameState.car, TRACKS[0]).minimumTime);
});
test("Installed GP2 setup reaches the race unchanged", () => {
    retire();
    assert(buyUpgrade("suspension"));
    const session = openRoundSetup();
    runSetupAction(session, "EXPLORE");
    assert(finalizeSetup(session, gameState.car));
    const race = startSeasonRace();
    assert(JSON.stringify(race.car.configuration) === JSON.stringify(session.bestConfiguration));
    close(session.bestTime, solveBellman(start, race.car, race.track).minimumTime);
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
