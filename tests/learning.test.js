import { createLearningProgress, LEARNING_KEY } from "../game/js/core/learning.js";
import { createSaveManager, SAVE_KEY } from "../game/js/core/save.js";
import { gameState, createInitialState } from "../game/js/core/state.js";
import { TRAINING_SCENARIO as id, createTrainingSession } from "../game/js/systems/training.js";
import { executeLap, completeLap, selectDrivingMode, togglePitStop } from "../game/js/systems/race.js";
import { startSeasonRace, suspendSeasonRace, resumeSeasonRace } from "../game/js/systems/season.js";

let passed = 0;
let failed = 0;

function assert(ok) {
    if (!ok) throw new Error("Assertion failed");
}

function test(name, check) {
    Object.assign(gameState, createInitialState());
    const data = new Map();
    const writes = [];
    const storage = () => ({
        getItem: key => data.get(key) ?? null,
        setItem(key, value) { writes.push(key); data.set(key, value); }
    });
    const load = () => createLearningProgress(storage);
    const row = document.createElement("p");
    try {
        check(load(), { load, data, writes, storage });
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

test("A fresh profile and creating a practice session do not write anything", (p, { writes }) => {
    assert(createTrainingSession().scenarioId === id);
    assert(p.get(id).status === "NEW" && !p.hasSeen(id, "state"));
    assert(p.issue === null && !writes.length);
});

test("Skip persists without credit and a later attempt can complete", (p, { load }) => {
    assert(!p.complete(id) && p.skip(id));
    const next = load();
    assert(next.get(id).status === "SKIPPED" && !next.complete(id));
    assert(next.start(id) && next.complete(id));
    assert(load().get(id).status === "COMPLETED");
});

test("Repeating a completed scenario never removes credit", (p, { writes }) => {
    assert(p.start(id) && p.complete(id));
    assert(!p.start(id) && !p.skip(id) && !p.complete(id));
    assert(p.get(id).status === "COMPLETED" && writes.length === 2);
});

test("Seen explanation IDs survive reload, repeat opens and skipped attempts", (p, { load, writes }) => {
    assert(p.start(id) && p.markSeen(id, "state") && p.skip(id));
    const next = load();
    assert(next.hasSeen(id, "state") && !next.markSeen(id, "state") && writes.length === 3);
    assert(next.start(id) && next.hasSeen(id, "state"));
    const copy = next.get(id);
    copy.seen.length = 0;
    copy.status = "COMPLETED";
    assert(next.hasSeen(id, "state") && next.get(id).status === "STARTED");
});

test("Scenarios can share an explanation ID without sharing credit", (p, { load }) => {
    assert(p.start(id) && p.markSeen(id, "objective") && p.complete(id));
    assert(!p.hasSeen("lab", "objective") && p.start("lab"));
    const next = load();
    assert(next.get("lab").status === "STARTED" && next.get(id).status === "COMPLETED");
    assert(next.get("joint").status === "NEW");
});

test("Finishing or retiring is independent of educational completion", (p, { data, load }) => {
    p.start(id);
    for (const mode of ["ATTACK", "BALANCED"]) {
        const { race } = createTrainingSession();
        selectDrivingMode(race, mode);
        for (let i = 0; i < 5; i++) {
            if (!executeLap(race).valid) break;
            assert(completeLap(race));
        }
        assert(race.status === (mode === "ATTACK" ? "DNF" : "FINISHED"));
        assert(load().get(id).status === "STARTED");
    }
    const saved = JSON.parse(data.get(LEARNING_KEY));
    assert(JSON.stringify(saved.scenarios[id]) === JSON.stringify({ status: "STARTED", seen: [] }));
    assert(!data.has(SAVE_KEY));
});

test("Progress preserves a suspended GP and survives a new season", (p, { load, storage, data, writes }) => {
    const saves = createSaveManager(storage);
    assert(saves.newSeason());
    const gp = startSeasonRace();
    assert(executeLap(gp).valid && completeLap(gp) && togglePitStop(gp));
    assert(suspendSeasonRace(gp) && saves.save());
    const before = JSON.stringify(gameState);
    const raw = data.get(SAVE_KEY);
    writes.length = 0;
    assert(p.start(id) && p.markSeen(id, "transition") && p.complete(id));
    assert(writes.length === 3 && writes.every(key => key === LEARNING_KEY));
    assert(data.get(SAVE_KEY) === raw && JSON.stringify(gameState) === before);
    assert(resumeSeasonRace(gp) && gp.lap === 2 && gp.selectedAction.pitStop);
    assert(saves.newSeason(true));
    const next = load();
    assert(next.get(id).status === "COMPLETED" && next.hasSeen(id, "transition"));
});

test("Invalid IDs cannot create records", (p, { writes }) => {
    assert(!p.start("") && !p.skip(null) && !p.markSeen(id, " ") && !p.markSeen(id, {}));
    assert(!writes.length);
});

test("Corrupt or newer data is preserved while learning continues in memory", (_, { data, load, writes }) => {
    for (const [raw, issue] of [
        ["{", "corrupt"],
        ['{"version":1,"scenarios":{"lab":{"status":"FAKE","seen":[]}}}', "corrupt"],
        ['{"version":1,"scenarios":{"lab":{"status":"NEW","seen":[5]}}}', "corrupt"],
        ['{"version":2}', "version"]
    ]) {
        data.set(LEARNING_KEY, raw);
        const p = load();
        assert(p.issue === issue && p.start(id) && p.markSeen(id, "action") && p.hasSeen(id, "action"));
        assert(data.get(LEARNING_KEY) === raw && !writes.length);
    }
});

test("Unavailable storage keeps progress in memory", () => {
    const p = createLearningProgress(() => { throw new Error("blocked"); });
    assert(p.start(id) && p.complete(id) && p.issue === "unavailable");
    assert(p.get(id).status === "COMPLETED");
});

test("A later successful write includes previously unsaved changes", (_, { storage, load }) => {
    let blocked = true;
    const p = createLearningProgress(() => blocked
        ? { ...storage(), setItem() { throw new Error("quota"); } }
        : storage());
    assert(p.start(id) && p.issue === "failed");
    blocked = false;
    assert(p.markSeen(id, "action") && p.issue === null);
    assert(load().get(id).status === "STARTED" && load().hasSeen(id, "action"));
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";
