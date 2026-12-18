// Browser-only fixture. Shadow storage on this document before loading the game.
const data = new Map();
const writes = [];
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { writes.push(key); data.set(key, value); }
} });
let confirmExit = true;
let frame;
window.requestAnimationFrame = callback => { frame = callback; return 1; };
window.cancelAnimationFrame = () => { frame = null; };

const find = selector => document.querySelector(selector);
const assert = (ok, message) => { if (!ok) throw new Error(message); };
function click(selector) {
    const button = find(selector);
    assert(button && !button.disabled, selector);
    button.click();
    document.querySelector(confirmExit ? '[data-confirm-accept]' : '[data-confirm-cancel]')?.click();
}
function expand(selector) {
    return new Promise(resolve => {
        find(selector).addEventListener("toggle", resolve, { once: true });
        click(selector + " > summary");
    });
}
function lap() {
    click("#continue-button");
    if (frame) {
        assert(find("#exit-race").disabled, "Exit during animation");
        const callback = frame;
        frame = null;
        callback(performance.now() + 5000);
    }
}
let passed = 0;
function check(name, run) {
    run();
    const row = document.createElement("p");
    row.textContent = "PASS " + name;
    find("#results").append(row);
    passed++;
}

try {
    await import("../game/js/main.js");
    const { gameState } = await import("../game/js/core/state.js");
    const { t } = await import("../game/js/core/i18n.js");
    const status = () => JSON.parse(data.get("apex.learning")).scenarios.preseason.status;
    check("Menu preview and back leave both profiles untouched", () => {
        click("#training-button");
        click("#leave-testing");
        assert(find("#start-button") && !writes.length, "Unexpected write");
    });
    check("First season offers skippable testing in Russian", () => {
        click('[data-language="ru"]');
        click("#start-button");
        assert(find("#guided") && !data.has("apex.save"), "Season choice");
        click("#direct");
        assert(find("#race-button") && status() === "SKIPPED", "Skip to HQ");
    });
    check("A new season respects a previous skip", () => {
        click("#menu-button");
        click("#new-season");
        click("#direct");
        assert(find("#race-button") && find("#garage-button").dataset.locked === "true", "GP1 garage lock");
    });
    check("Suspend an official GP with selected mode and pit", () => {
        click("#race-button");
        click("#confirm-start");
        assert(find(".standings") && find("#engineer"), "GP layout");
        click("#strategy-button");
        assert(find("#strategy-pit") && !find("#check-prediction"), "GP Strategy Lab changed");
        click("#strategy-close");
        lap();
        click('[data-mode="SAVE"]');
        click("#pit-button");
        click("#exit-race");
        click("#menu-button");
        assert(gameState.race.status === "SUSPENDED", "GP not suspended");
    });
    const official = JSON.stringify(gameState);
    const raw = data.get("apex.save");
    writes.length = 0;
    check("Solo run, engineer and prediction before calculation", () => {
        click("#training-button");
        click("#start-testing");
        assert(!find(".standings") && find("#engineer p"), "Testing layout");
        assert(!find(".telemetry-item strong").textContent.includes("100"), "Training fuel");
        click("#strategy-button");
        assert(find("#check-prediction").disabled && !find(".lab-result"), "Early results");
        click('[name="prediction"][value="A"]');
        click('[data-branch="A"] [data-strategy-mode="BALANCED"]');
        assert(!find('[name="prediction"]:checked') && !find(".comparison .race-warning").hidden, "Duplicate choices");
        click('[data-branch="A"] [data-strategy-mode="ATTACK"]');
        click('[name="prediction"][value="A"]');
        click("#check-prediction");
        assert(find("#lab-feedback strong").textContent.includes(t("lab.wrong")), "Incorrect prediction");
        assert(find('[data-result="B"]').textContent.includes("417,874"), "RU total");
        assert(find("#lab-feedback [data-prediction]").dataset.prediction === find('[name="prediction"]:checked').value, "Prediction changed after calculation");
        assert(!find("#lab-feedback details").open, "Formula hidden by default");
    });
    check("Retry, tie, pit control and free exploration", () => {
        click("#compare-again");
        assert(!find(".lab-result") && find("#check-prediction").disabled, "Reset");
        click('[data-branch="A"] [data-strategy-mode="SAVE"]');
        click('[name="prediction"][value="tie"]');
        click("#check-prediction");
        assert(find("#lab-feedback strong").textContent.includes(t("lab.correct")), "Tie");
        click("#compare-again");
        click('[data-branch="A"] input');
        click('[name="prediction"][value="B"]');
        click("#check-prediction");
        assert(find("#lab-feedback").textContent.includes(t("lab.mixed")), "Mixed causes");
        click("#explore-path");
        click('[data-strategy-mode="ATTACK"]');
        click("#compare-actions");
        assert(find("#check-prediction").disabled, "Fresh hypothesis");
        click("#strategy-close");
    });
    check("Unchanged race after experiments and cancelled exit", () => {
        assert(find(".telemetry-item strong").textContent === "54" && find('[data-mode="BALANCED"].selected'), "Mutation");
        confirmExit = false;
        click("#exit-race");
        assert(find("#race-canvas") && status() === "STARTED", "Cancelled exit");
        confirmExit = true;
        click("#exit-race");
        assert(find("#start-button") && status() === "STARTED", "Early return");
    });
    check("DNF and restart do not mark learning complete", () => {
        click('[data-language="en"]');
        click("#training-button");
        click("#start-testing");
        click('[data-mode="ATTACK"]');
        for (let i = 0; i < 4; i++) lap();
        assert(find("h1").textContent === "DNF" && !find(".race-awards"), "DNF");
        assert(find('[data-review-lap="4"][aria-pressed="true"]'), "Failed attempt not selected");
        assert(!find(".review-plan").open && find(".review-plan tbody").rows.length === 5, "Plan");
    });
    const beforeExercises = writes.length;
    await expand("#exercise-step");
    check("Independent minimum, hidden sums and a wrong decision with correct addition", () => {
        assert(find("#exercise-step button[type=submit]").disabled, "Prediction gate");
        assert(find("#exercise-step th[hidden]") && !find(".exercise-best"), "Early reveal");
        click('[name="choice"][value="0"]');
        find('[name="estimate"]').value = "170,950";
        click("#exercise-step button[type=submit]");
        const result = find('#exercise-step [role="status"]').textContent;
        assert(result.includes(t("exercise.arithmetic")) && result.includes("2.100"), "Separate feedback");
        assert(find('.exercise-best [value="2"]'), "Bellman minimum");
        click("#exercise-step [data-again]");
        click('[name="choice"][value="2"]');
        click("#exercise-step button[type=submit]");
        assert(find("#exercise-step").textContent.includes(t("exercise.optimal")), "Retry");
    });
    check("New state clears previous feedback and handles impossible continuations", () => {
        click("#exercise-step [data-change]");
        assert(!find(".exercise-best") && !find('[name="choice"]:checked'), "Stale choice");
        click('[name="choice"][value="0"]');
        click("#exercise-step button[type=submit]");
        assert(find("#exercise-step").textContent.includes(t("lab.blocked")), "Dead end");
    });
    await expand("#exercise-memo");
    check("Reuse and non-reuse require a prediction and leave the attempt untouched", () => {
        assert(!find(".memo-reading").textContent, "Early memory reveal");
        click('[data-reuse="yes"]');
        assert(find("#exercise-memo").textContent.includes(t("exercise.cache")), "Cache hit");
        click("#exercise-memo [data-change]");
        assert(!find(".memo-reading").textContent, "Stale calculation");
        click('[data-reuse="no"]');
        assert(find("#exercise-memo").textContent.includes(t("lab.correct")), "Different state");
        assert(!find("#exercise-memo").textContent.includes(t("exercise.cache")), "Unexpected reuse");
        assert(find("h1").textContent === "DNF" && writes.length === beforeExercises, "Experiment mutation");
    });
    check("Investigate the failed action in isolation and return to the debrief", () => {
        const before = find("#training-review").innerHTML;
        click("#review-lab");
        assert(find(".lab-state").textContent.includes("236.624"), "Wrong elapsed time");
        assert(find('[data-branch="A"] [data-strategy-mode="ATTACK"][aria-pressed="true"]'), "Historical mode");
        click('[name="prediction"][value="neither"]');
        click("#check-prediction");
        assert(find("#lab-feedback strong").textContent.includes(t("lab.correct")), "Historical comparison");
        click("#return-to-race");
        assert(find("#training-review").innerHTML === before, "Review changed");
    });
    check("Direct DNF retry, critical decision and later fuel failure", () => {
        click("#retry-decision");
        assert(find(".telemetry-item strong").textContent === "12" && find('[data-mode="ATTACK"].selected'), "Restore lap four");
        click('[data-mode="BALANCED"]');
        lap();
        click('[data-mode="SAVE"]');
        lap();
        assert(find('[data-review-lap="4"][aria-pressed="true"]'), "Critical lap should be selected");
        assert(document.querySelectorAll("#training-review li").length === 3, "Three distinct events");
        click('[data-review-lap="5"]');
        assert(find("#review-decision .race-warning"), "Missing earlier loss");
        click('[data-review-lap="4"]');
        click("#retry-decision");
        click('[data-mode="SAVE"]');
        click("#pit-button");
        lap();
        lap();
        assert(find("h1").textContent === "07:14.974" && status() === "STARTED", "Recovery");
        click("#repeat-testing");
        click("#start-testing");
        assert(status() === "STARTED" && find(".telemetry-item strong").textContent === "54", "Restart");
    });
    check("A finish can be improved from any earlier decision", () => {
        for (let i = 0; i < 5; i++) lap();
        assert(find("h1").textContent === "07:03.374" && status() === "STARTED", "Finish");
        click('[data-review-lap="3"]');
        click("#retry-decision");
        assert(find(".telemetry-item strong").textContent === "34", "Wrong restart fuel");
        click('[data-mode="SAVE"]');
        lap();
        click('[data-mode="ATTACK"]');
        lap();
        lap();
        assert(find("h1").textContent === "06:57.874" && find("#training-review").textContent.includes("423.374"), "Improvement");
        assert(find("#training-review").textContent.includes(t("review.best")), "Optimal time");
    });
    check("Only explicit acknowledgement completes training", () => {
        click("#leave-testing");
        assert(find("#start-button") && status() === "COMPLETED", "Acknowledgement");
    });
    check("No official save writes and exact GP resume", () => {
        assert(!writes.includes("apex.save") && data.get("apex.save") === raw, "Save changed");
        assert(JSON.stringify(gameState) === official, "GP changed");
        click("#start-button");
        click("#resume-button");
        assert(gameState.race.lap === 2 && gameState.race.selectedAction.pitStop
            && find('[data-mode="SAVE"].selected'), "Wrong decision");
    });
    check("Official GP can still finish and register exactly once", () => {
        for (let i = 0; i < 7; i++) lap();
        assert(gameState.season.results.length === 1 && gameState.race.status === "FINISHED", "GP result");
        assert(!find("#retry-decision") && !find("#training-review") && !find("#training-experiments"), "Training controls leaked into GP");
        click("#hq-button");
        assert(gameState.season.currentRound === 2 && gameState.race === null, "Next GP");
    });
    find("#app").replaceChildren();
    find("#summary").textContent = `RESULT / ${passed} passed, 0 failed`;
} catch (error) {
    find("#summary").textContent = "FAIL " + error.stack;
}
