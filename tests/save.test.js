import { createInitialState, gameState } from "../game/js/core/state.js";
import { SAVE_KEY, createSaveManager, deserializeGame, serializeGame } from "../game/js/core/save.js";
import { startSeasonRace, suspendSeasonRace, resumeSeasonRace, completeSeasonRace } from "../game/js/systems/season.js";
import { executeLap, completeLap, togglePitStop, RACE_STATUS } from "../game/js/systems/race.js";
import { openRoundSetup, runSetupAction, finalizeSetup } from "../game/js/systems/setup.js";
import { buyUpgrade } from "../game/js/systems/garage.js";
import { analyzeRace } from "../game/js/systems/raceAnalysis.js";

let passed = 0;
let failed = 0;

function assert(ok, message = "Assertion failed") {
    if (!ok) throw new Error(message);
}

function test(name, check) {
    Object.assign(gameState, createInitialState());
    // Test storage must never touch a player's actual save.
    const data = new Map();
    const storage = {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value)
    };
    const row = document.createElement("p");
    try {
        check(createSaveManager(() => storage), data, storage);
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
    return gameState.race;
}

function drive(pit = true, count = 8) {
    const race = startSeasonRace();
    for (let i = 1; i <= count; i++) {
        if (pit && i === 5) togglePitStop(race);
        if (!executeLap(race).valid) break;
        assert(completeLap(race));
    }
    return race;
}

test("Empty browser storage", (manager, data) => {
    manager.load();
    assert(!manager.active && !manager.issue && !data.size);
    assert(manager.newSeason() && data.has(SAVE_KEY));
});
test("New season needs confirmation and keeps unrelated keys", (manager, data) => {
    data.set("apex.language", "ru");
    data.set("other", "untouched");
    manager.newSeason();
    startSeasonRace();
    manager.save();
    const before = data.get(SAVE_KEY);
    assert(!manager.newSeason() && data.get(SAVE_KEY) === before && gameState.race);
    assert(manager.newSeason(true) && !gameState.race && !deserializeGame(data.get(SAVE_KEY)).race);
    assert(data.get("apex.language") === "ru" && data.get("other") === "untouched");
});
test("Restore a previous browser session", (manager, data, storage) => {
    manager.newSeason();
    drive(true, 3);
    assert(manager.save());
    Object.assign(gameState, createInitialState());
    const next = createSaveManager(() => storage);
    next.load();
    assert(next.active && gameState.race.lap === 4 && gameState.race.status === RACE_STATUS.SUSPENDED);
});
for (const [label, raw, expected] of [
    ["Broken JSON", "{", "corrupt"],
    ["Missing fields", '{"saveVersion":1}', "corrupt"],
    ["Wrong version", '{"saveVersion":99}', "version"]
]) {
    test(label, (manager, data) => {
        data.set(SAVE_KEY, raw);
        manager.load();
        assert(!manager.active && manager.issue === expected && !manager.save());
        assert(!manager.newSeason() && data.get(SAVE_KEY) === raw);
        assert(manager.newSeason(true) && !manager.issue);
    });
}
test("Storage access denied", () => {
    const manager = createSaveManager(() => { throw new Error("blocked"); });
    manager.load();
    assert(manager.issue === "unavailable" && manager.newSeason(true));
    assert(!manager.save() && manager.active);
});
test("Failed write preserves last save and can retry", (manager, data, storage) => {
    manager.newSeason();
    const old = data.get(SAVE_KEY);
    const write = storage.setItem;
    storage.setItem = () => { throw new Error("quota"); };
    startSeasonRace();
    assert(!manager.save() && manager.issue === "failed" && data.get(SAVE_KEY) === old);
    storage.setItem = write;
    assert(manager.save() && !manager.issue && deserializeGame(data.get(SAVE_KEY)).race);
});
test("Reject Infinity before it becomes null", (manager, data) => {
    manager.newSeason();
    const before = data.get(SAVE_KEY);
    openRoundSetup().bestTime = Infinity;
    assert(!manager.save() && data.get(SAVE_KEY) === before);
});
test("Setup cache, history and deterministic next candidate", () => {
    const session = openRoundSetup();
    runSetupAction(session, "EXPLORE");
    session.cache["0:0:0"] = null;
    session.evaluations = Object.keys(session.cache).length;
    const saved = serializeGame(gameState);
    runSetupAction(session, "REFINE");
    Object.assign(gameState, deserializeGame(saved));
    assert(gameState.setupSession.cache["0:0:0"] === null);
    assert(runSetupAction(openRoundSetup(), "REFINE"));
    assert(JSON.stringify(session) === JSON.stringify(gameState.setupSession));
});
test("Installed setup stays locked", () => {
    const session = openRoundSetup();
    runSetupAction(session, "EXPLORE");
    finalizeSetup(session, gameState.car);
    reload();
    assert(openRoundSetup().finalized && !runSetupAction(gameState.setupSession, "EXPLORE"));
    assert(gameState.setupSession.resources === 95);
});
test("Selected action and lap telemetry survive suspension", () => {
    const race = drive(true, 3);
    race.selectedAction.mode = "SAVE";
    togglePitStop(race);
    suspendSeasonRace(race);
    const restored = reload();
    assert(JSON.stringify(restored) === JSON.stringify(race));
    assert(resumeSeasonRace(restored) && executeLap(restored).valid && completeLap(restored));
    assert(restored.actionHistory.length === 4);
});
test("Committed animation restores at next decision", () => {
    const race = startSeasonRace();
    executeLap(race);
    const saved = serializeGame(gameState);
    assert(race.status === RACE_STATUS.ANIMATING && !race.actionHistory.length);
    assert(completeLap(race) && suspendSeasonRace(race));
    assert(JSON.stringify(deserializeGame(saved).race) === JSON.stringify(race));
});
test("Final animation and normal finish produce identical saves", () => {
    const race = drive(true, 7);
    executeLap(race);
    const saved = serializeGame(gameState);
    assert(!gameState.season.results.length && gameState.team.budget === 10000);
    assert(completeLap(race) && completeSeasonRace(race));
    assert(saved === serializeGame(gameState));
    const restored = reload();
    assert(!completeSeasonRace(restored) && analyzeRace(restored).finished);
    assert(serializeGame(gameState) === saved);
});
test("DNF restores debrief without duplicate funding", () => {
    const race = drive(false);
    assert(race.status === RACE_STATUS.DNF && completeSeasonRace(race));
    assert(!completeSeasonRace(reload()) && !completeSeasonRace(reload()));
    assert(gameState.team.budget === 10500 && gameState.season.currentRound === 2);
});
test("GP2 purchase, refreshed lab and final standings survive reload", () => {
    assert(completeSeasonRace(drive()));
    gameState.race = null;
    runSetupAction(openRoundSetup(), "REFINE");
    assert(buyUpgrade("engine"));
    reload();
    assert(gameState.car.development.engine === 2 && openRoundSetup().resources === 95);
    assert(completeSeasonRace(drive()));
    assert(!completeSeasonRace(reload()));
    gameState.race = null;
    reload();
    assert(gameState.season.completed && !startSeasonRace() && gameState.season.results.length === 2);
});
for (const [label, change] of [
    ["Negative budget", data => data.team.budget = -1],
    ["Mismatched round", data => data.season.currentRound = 2],
    ["Invalid action", data => data.race.actions[0].mode = "INVALID"],
    ["Inconsistent points", data => data.team.points = 100],
    ["Invalid setup resources", data => data.setupSession.resources = -1],
    ["Stale setup cache", data => data.setupSession.cache["5:5:5"] = 1]
]) {
    test(label, (manager, storage) => {
        openRoundSetup();
        drive(true, 1);
        const data = JSON.parse(serializeGame(gameState));
        change(data);
        storage.set(SAVE_KEY, JSON.stringify(data));
        const before = JSON.stringify(gameState);
        manager.load();
        assert(manager.issue === "corrupt" && before === JSON.stringify(gameState));
    });
}

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
