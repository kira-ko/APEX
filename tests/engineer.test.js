import { createLearningProgress } from "../game/js/core/learning.js";
import { initLanguage } from "../game/js/core/i18n.js";
import { gameState } from "../game/js/core/state.js";
import { createTrainingSession, TRAINING_SCENARIO } from "../game/js/systems/training.js";
import { createEngineer } from "../game/js/systems/engineer.js";
import { createTrainingEngineer } from "../game/js/systems/trainingEngineer.js";
import { renderEngineer } from "../game/js/screens/engineer.js";
import { executeLap, completeLap, selectDrivingMode, togglePitStop, RACE_TYPE } from "../game/js/systems/race.js";
import { ru } from "../game/js/locales/ru.js";
import { en } from "../game/js/locales/en.js";

let passed = 0;
let failed = 0;

function assert(ok) {
    if (!ok) throw new Error("Assertion failed");
}

function setup() {
    let raw = null;
    const load = () => createLearningProgress(() => ({
        getItem: () => raw,
        setItem: (_, value) => { raw = value; }
    }));
    const progress = load();
    const session = createTrainingSession();
    const { race } = session;
    const radio = createTrainingEngineer(session, progress);
    function lap(mode, pit = false) {
        assert(selectDrivingMode(race, mode));
        if (pit) assert(togglePitStop(race));
        if (executeLap(race).valid) assert(completeLap(race));
        return radio.current();
    }
    return { session, race, radio, progress, load, lap };
}

function test(name, check) {
    const row = document.createElement("p");
    try {
        check(setup());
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

test("Only a displayed message counts and rerenders keep it stable", ({ radio, progress }) => {
    const brief = radio.current();
    assert(brief.id === "brief" && brief.values.fuel === 54 && brief.values.tyres === 73);
    assert(!progress.hasSeen(TRAINING_SCENARIO, "brief"));
    assert(radio.shown(brief) && radio.current() === brief && !radio.shown(brief));
    radio.dismiss();
    assert(!radio.current() && radio.reopen("brief") && radio.current() === brief);
});

test("Reopening history restores the active message on close", ({ radio, lap }) => {
    radio.shown(radio.current());
    const next = lap("BALANCED");
    assert(next.id === "transition" && next.values.tyres === 60);
    assert(radio.shown(next) && !radio.reopen("fuel") && radio.reopen("brief"));
    assert(radio.current().id === "brief");
    radio.dismiss();
    assert(radio.current() === next && !lap("BALANCED"));
});

test("Another session can review a lesson without replaying old telemetry", ({ radio, load }) => {
    radio.shown(radio.current());
    const next = createTrainingEngineer(createTrainingSession(), load());
    assert(!next.current() && next.reopen("brief"));
    assert(next.current().id === "brief" && !next.current().values);
});

test("No pending lap commentary or stale progress writes", ({ radio, race }) => {
    const stale = radio.current();
    assert(executeLap(race).valid && !radio.available() && !radio.current());
    assert(completeLap(race) && !radio.shown(stale) && !radio.history().length);
});

test("Time tradeoff and target loss use the actual continuation", ({ lap }) => {
    const first = lap("ATTACK");
    assert(first.id === "tradeoff" && Math.abs(first.values.seconds - 2.1) < 1e-8);
    const second = lap("ATTACK");
    assert(second.id === "targetLost" && Math.abs(second.values.seconds - 426.274159) < 1e-6);
    assert(second.values.target === 420 && !("strategy" in second));
});

test("Wear and pit depend on conditions", ({ lap }) => {
    lap("BALANCED");
    lap("BALANCED");
    assert(lap("BALANCED").id === "wear");
    assert(lap("SAVE", true).id === "targetLost");
});

test("Pit cost is distinct from the total strategy loss", ({ lap }) => {
    lap("SAVE");
    lap("SAVE");
    const pit = lap("BALANCED", true);
    assert(pit.id === "pit" && pit.values.seconds === 20);
});

test("Earlier loss of feasibility takes precedence over the DNF lap", ({ lap }) => {
    for (let i = 0; i < 3; i++) lap("ATTACK");
    assert(lap("BALANCED").id === "finishLost");
    const dnf = lap("SAVE");
    assert(dnf.id === "earlierLoss" && dnf.values.critical === 4 && dnf.values.failed === 5);
});

test("Direct fuel and tyre failures are distinct", ({ lap }) => {
    for (let i = 0; i < 3; i++) lap("ATTACK");
    assert(lap("ATTACK").id === "fuel");
    const other = setup();
    for (const mode of ["ATTACK", "ATTACK", "ATTACK", "SAVE"]) other.lap(mode);
    assert(other.lap("SAVE").id === "tyres");
});

test("Finish and time target are independent of learning credit", ({ lap, progress, radio }) => {
    for (let i = 0; i < 4; i++) lap("BALANCED");
    assert(lap("BALANCED").id === "finish");
    radio.shown(radio.current());
    assert(progress.get(TRAINING_SCENARIO).status === "NEW");
    const other = setup();
    for (const mode of ["SAVE", "BALANCED", "BALANCED", "ATTACK"]) other.lap(mode);
    assert(other.lap("ATTACK").id === "targetMet");
});

test("Other scenarios share presentation without sharing history", ({ progress, radio }) => {
    const other = createEngineer({ scenarioId: "lab", topics: ["brief"],
        readEvent: () => "ready", explain: () => ({ id: "brief" }) }, progress);
    other.shown(other.current());
    assert(other.history().length === 1 && !radio.history().length && radio.current());
});

test("Training engineer cannot attach to a GP or mutate race data", ({ session, race, radio, progress }) => {
    const before = JSON.stringify([gameState, race]);
    assert(!createTrainingEngineer({ ...session, race: { ...race, type: RACE_TYPE.SEASON } }, progress));
    radio.shown(radio.current());
    radio.dismiss();
    radio.reopen("brief");
    assert(JSON.stringify([gameState, race]) === before);
});

test("RU and EN have matching topics, messages and placeholders", () => {
    const keys = new Set([...Object.keys(ru), ...Object.keys(en)]);
    for (const key of keys) {
        if (!key.startsWith("engineer.")) continue;
        assert(ru[key] && en[key]);
        const fields = text => (text.match(/\{\w+\}/g) ?? []).sort().join();
        assert(fields(ru[key]) === fields(en[key]));
        if (key.startsWith("engineer.topic.")) assert(en[key.replace(".topic.", ".")]);
    }
});

const summary = document.getElementById("summary");
summary.textContent = `RESULT / ${passed} passed, ${failed} failed`;
summary.className = failed ? "failed" : "passed";

// Isolated interactive fixture. Reload to reset the attempt and its memory profile.
if (document.body) {
    initLanguage();
    const { radio, lap, race } = setup();
    const host = document.getElementById("radio");
    const controls = document.getElementById("controls");
    renderEngineer(host, radio);
    for (const mode of ["ATTACK", "BALANCED", "SAVE"]) {
        for (const pit of [false, true]) {
            const button = document.createElement("button");
            button.textContent = mode + (pit ? " + PIT" : "");
            button.onclick = () => {
                lap(mode, pit);
                renderEngineer(host, radio);
                if (race.status !== "DECISION") controls.replaceChildren();
            };
            controls.append(button);
        }
    }
}
