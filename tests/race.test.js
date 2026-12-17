import { raceColor } from "../game/js/rendering/raceColors.js";
import { TEAM_COLORS } from "../game/js/data/teamIdentity.js";
import { OPPONENT_TEAMS } from "../game/js/data/teams.js";
import {
    createRace,
    selectDrivingMode,
    togglePitStop,
    executeLap,
    completeLap,
    getAvailableActions,
    RACE_STATUS
} from "../game/js/systems/race.js";

import { TRACKS } from "../game/js/data/tracks.js";

const results = document.getElementById("results");
const summary = document.getElementById("summary");

let passed = 0;
let failed = 0;

const car = {
    development: {
        engine: 1,
        aerodynamics: 1,
        suspension: 1
    },

    configuration: {
        p: 0.5,
        a: 0.5,
        h: 0.5
    }
};

function newTestRace() {
    const race = createRace(TRACKS[0], car);

    race.status = RACE_STATUS.DECISION;

    return race;
}

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function test(name, testFunction) {
    const row = document.createElement("p");

    try {
        testFunction();

        passed++;
        row.className = "passed";
        row.textContent = `PASS / ${name}`;

    } catch (error) {
        failed++;
        row.className = "failed";
        row.textContent = `FAIL / ${name}: ${error.message}`;

        console.error(name, error);
    }

    results.appendChild(row);
}

test("R01 — Race initialization", function () {
    const race = newTestRace();

    assert(race.lap === 1, "Incorrect starting lap");
    assert(race.fuel === 100, "Incorrect starting fuel");
    assert(race.tyres === 100, "Incorrect starting tyres");
    assert(race.totalTime === 0, "Incorrect starting time");
    assert(race.actionHistory.length === 0, "History must be empty");
});

test("R02 — Driving mode selection", function () {
    const race = newTestRace();

    selectDrivingMode(race, "ATTACK");

    assert(
        race.selectedAction.mode === "ATTACK",
        "Mode was not changed"
    );

    assert(race.fuel === 100, "Selection must not consume fuel");
});

test("R03 — Pit stop selection", function () {
    const race = newTestRace();

    togglePitStop(race);

    assert(race.selectedAction.pitStop, "Pit stop must be selected");

    togglePitStop(race);

    assert(!race.selectedAction.pitStop, "Pit stop must be cancelled");
});

test("R04 — Lap execution", function () {
    const race = newTestRace();

    selectDrivingMode(race, "ATTACK");

    const result = executeLap(race);

    assert(result.valid, "Lap must be valid");

    assert(
        race.status === RACE_STATUS.ANIMATING,
        "Incorrect race status"
    );

    assert(race.fuel === 100, "Resources changed before completion");
    assert(race.pendingResult !== null, "Missing pending result");

    completeLap(race);

    assert(race.lap === 2, "Incorrect next lap");
    assert(race.fuel === 86, "Incorrect fuel");
    assert(race.tyres === 78, "Incorrect tyres");
    assert(race.actionHistory.length === 1, "Incorrect history");
});

test("R05 — Double execution prevention", function () {
    const race = newTestRace();

    const first = executeLap(race);
    const second = executeLap(race);

    assert(first.valid, "First action must be valid");
    assert(!second.valid, "Second action must be rejected");

    completeLap(race);

    assert(race.lap === 2, "Only one lap must be completed");
    assert(race.actionHistory.length === 1, "Duplicate history");
});

test("R06 — Double completion prevention", function () {
    const race = newTestRace();

    executeLap(race);

    const first = completeLap(race);
    const second = completeLap(race);

    assert(first, "First completion must succeed");
    assert(!second, "Second completion must be rejected");

    assert(race.lap === 2, "Lap was completed twice");
    assert(race.fuel === 90, "Fuel was consumed twice");
});

test("R07 — Pit stop completion", function () {
    const race = newTestRace();

    race.tyres = 20;

    togglePitStop(race);

    executeLap(race);
    completeLap(race);

    assert(race.tyres === 86, "Incorrect tyre replacement");

    assert(
        !race.selectedAction.pitStop,
        "Pit stop selection must reset"
    );
});

test("R08 — DNF due to insufficient fuel", function () {
    const race = newTestRace();

    race.fuel = 5;

    selectDrivingMode(race, "ATTACK");

    const result = executeLap(race);

    assert(!result.valid, "Action must be invalid");
    assert(race.status === RACE_STATUS.DNF, "Race must end with DNF");

    assert(
        race.dnfReason === "INSUFFICIENT_FUEL",
        "Incorrect DNF reason"
    );
});

test("R09 — Available actions", function () {
    const race = newTestRace();

    race.fuel = 10;

    const actions = getAvailableActions(race);

    const validActions = actions.filter(function (action) {
        return action.valid;
    });

    assert(actions.length === 6, "Expected six possible actions");

    assert(
        validActions.length === 4,
        "Expected four available actions"
    );
});

test("R10 — Complete eight-lap race", function () {
    const race = newTestRace();

    const strategy = [
        { mode: "ATTACK", pitStop: false },
        { mode: "BALANCED", pitStop: false },
        { mode: "BALANCED", pitStop: false },
        { mode: "BALANCED", pitStop: false },

        { mode: "BALANCED", pitStop: true },

        { mode: "BALANCED", pitStop: false },
        { mode: "BALANCED", pitStop: false },
        { mode: "ATTACK", pitStop: false }
    ];

    for (const action of strategy) {
        selectDrivingMode(race, action.mode);

        if (action.pitStop) {
            togglePitStop(race);
        }

        const result = executeLap(race);

        assert(result.valid, "Strategy must be valid");

        completeLap(race);
    }

    assert(
        race.status === RACE_STATUS.FINISHED,
        "Race must be finished"
    );

    assert(race.lap === 9, "Incorrect final lap");
    assert(race.fuel === 12, "Incorrect remaining fuel");
    assert(race.tyres === 36, "Incorrect remaining tyres");

    assert(
        race.actionHistory.length === 8,
        "Expected eight completed laps"
    );

    assert(
        Math.abs(race.totalTime - 675.3986548509107) < 0.000001,
        "Incorrect total race time"
    );

    console.log("Completed race:", race);

    console.table(race.actionHistory.map(function (entry) {
        return {
            lap: entry.lap,
            mode: entry.action.mode,
            pitStop: entry.action.pitStop,
            lapTime: entry.lapTime.toFixed(3),
            fuel: entry.stateAfter.fuel,
            tyres: entry.stateAfter.tyres
        };
    }));
});

test("R11 — Aggressive strategy cannot finish", function () {
    const race = newTestRace();

    selectDrivingMode(race, "ATTACK");

    for (let lap = 1; lap <= race.track.laps; lap++) {
        const action = getAvailableActions(race).find(
            function (action) {
                return action.mode === "ATTACK"
                    && action.valid;
            }
        );

        if (!action) {
            executeLap(race);
            break;
        }

        if (action.pitStop) {
            togglePitStop(race);
        }

        executeLap(race);
        completeLap(race);
    }

    assert(
        race.status === RACE_STATUS.DNF,
        "Continuous attack must result in DNF"
    );

    assert(
        race.dnfReason === "INSUFFICIENT_FUEL",
        "Expected fuel shortage"
    );
});

test("R12 — Actions locked during animation", function () {
    const race = newTestRace();

    executeLap(race);

    const modeChanged = selectDrivingMode(race, "ATTACK");
    const pitChanged = togglePitStop(race);

    assert(!modeChanged, "Mode must be locked");
    assert(!pitChanged, "Pit stop must be locked");

    completeLap(race);

    assert(
        race.status === RACE_STATUS.DECISION,
        "Race must return to decision phase"
    );

    assert(
        selectDrivingMode(race, "ATTACK"),
        "Mode selection must be available again"
    );
});

test("Every player livery has distinct and stable visual rival colors", () => {
    for (const player of [...Object.values(TEAM_COLORS), "#d7ff3f"]) {
        const ids = ["player", ...OPPONENT_TEAMS.map(team => team.id)];
        const colors = ids.map(id => raceColor(id, player).toLowerCase());
        assert(new Set(colors).size === ids.length && colors[0] === player.toLowerCase(), "Color collision");
        assert(ids.toReversed().map(id => raceColor(id, player).toLowerCase()).reverse().join() === colors.join(), "Unstable race colors");
    }
});
summary.textContent =
    `RESULT / ${passed} passed, ${failed} failed`;

summary.className = failed === 0 ? "passed" : "failed";

console.log("Race test results:", {
    passed: passed,
    failed: failed
});

