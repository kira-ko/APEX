// Browser-only fixture. Shadow storage on this document before loading the game.
const data = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
} });
window.confirm = () => true;
let frame;
window.requestAnimationFrame = callback => { frame = callback; return 1; };
window.cancelAnimationFrame = () => { frame = null; };

const find = selector => document.querySelector(selector);
const assert = (ok, message) => { if (!ok) throw new Error(message); };
function click(selector) {
    const button = find(selector);
    assert(button && !button.disabled, selector);
    button.click();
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
try {
    await import("../game/js/main.js");
    const { gameState } = await import("../game/js/core/state.js");
    const { saves } = await import("../game/js/core/save.js");
    const { navigateTo } = await import("../game/js/core/router.js");
    const { learning } = await import("../game/js/core/learning.js");
    const { t } = await import("../game/js/core/i18n.js");
    const cfg = () => JSON.stringify(gameState.car.configuration);
    const starter = '{"p":0.6,"a":0.8,"h":0.6}';
    function reload() { saves.load(); navigateTo("menu"); click("#start-button"); }
    function start(guided) {
        navigateTo("menu");
        click(find("#new-season") ? "#new-season" : "#start-button");
        click(guided ? "#guided" : "#direct");
        assert(find("#garage-button").disabled && cfg() === starter, "New season");
    }
    function gp() { click("#race-button"); click("#confirm-start"); }
    function drive(plan) {
        for (const x of plan) {
            click('[data-mode="' + {A:"ATTACK",B:"BALANCED",S:"SAVE"}[x.toUpperCase()] + '"]');
            if (x === x.toLowerCase()) click("#pit-button");
            lap();
        }
    }

    start(true);
    click("#testing");
    click("#start-testing");
    drive("ABSBA");
    assert(find("#app").textContent.includes(t("guide.testingFastNext")), "Testing result points to HQ");
    click("#leave-testing");
    assert(find("#race-button.guide-highlight") && find(".guide-dialog").textContent.includes(t("guide.gp1Next")), "Invitation to GP1");
    reload();
    assert(find("#race-button.guide-highlight"), "Pending GP1 invitation after reload");
    click("[data-close]");
    reload();
    assert(!find(".guide-dialog"), "GP1 invitation repeated");
    assert(learning.get("preseason").status === "COMPLETED", "Training progress");
    gp();
    drive("A");
    click("#exit-race");
    reload();
    click("#resume-button");
    assert(gameState.race.lap === 2, "Suspended GP1");
    drive("AAbBBBB");
    assert(gameState.season.results[0].position === 2, "GP1 result");
    reload();
    assert(find("#hq-button") && gameState.season.results.length === 1, "Result reload");
    click("#hq-button");
    assert(find("#garage-button.guide-highlight") && find(".guide-dialog").textContent.includes(t("guide.garageOpen")), "Garage announcement");
    click("#garage-button");
    assert(find(".guide-dialog") && learning.hasSeen("garage","intro"), "First garage visit");
    reload();
    assert(!find(".guide-dialog"), "Announcement repeated");
    click("#garage-button");
    assert(!find(".guide-dialog"), "Garage intro repeated");
    click("#garage-guide");
    click("[data-next]");
    click("[data-next]");
    assert(find(".guide-dialog").textContent.includes("Circuit 02"), "Actual next track");
    click("[data-next]");
    click('[data-setup-action="EXPLORE"]');
    const resources = gameState.setupSession.resources;
    reload();
    click("#garage-button");
    assert(gameState.setupSession.resources === resources, "Setup reload");
    click("#setup-button");
    for (let i = 1; i < 20; i++) {
        click('[data-setup-action="' + (i < 12 ? "EXPLORE" : "REFINE") + '"]');
    }
    click("#setup-finalize");
    const installed = cfg();
    assert(installed !== starter, "Setup changed the car");
    click("#garage-return");
    click('[data-upgrade="engine"]');
    reload();
    assert(gameState.car.development.engine === 2 && gameState.setupSession.finalized && cfg() === installed, "Installed car reload");

    click("#season-button");
    const historicalSave = data.get("apex.save");
    const archive = [...document.querySelectorAll("details")].find(el => el.querySelector("summary")?.textContent.includes(t("race.debrief")));
    const toggled = new Promise(resolve => archive.addEventListener("toggle", resolve, {once:true}));
    archive.open = true;
    await toggled;
    assert(archive.textContent.includes("632.181"), "Historical GP1 optimum");
    click(".strategy-section summary");
    click("[data-gp-lap]");
    click('[data-strategy-mode="SAVE"]');
    click("#strategy-close");
    assert(data.get("apex.save") === historicalSave && cfg() === installed, "Historical isolation");
    click("#hq-button");
    gp();
    assert(gameState.race.seasonRound === 2, "Prepared GP2");

    start(false);
    assert(learning.hasSeen("garage","intro") && learning.get("preseason").status === "COMPLETED", "Persistent education");
    gp();
    drive("AAAbBBBB");
    click("#hq-button");
    click("#garage-button");
    assert(!find(".guide-dialog") && gameState.car.development.engine === 1, "Optional purchase");
    click("#hq-button");
    gp();
    assert(gameState.race.seasonRound === 2 && cfg() === starter, "GP2 without purchases");

    navigateTo("menu");
    click('[data-language="ru"]');
    start(false);
    gp();
    drive("AAAAA");
    assert(gameState.season.results[0].status === "DNF" && find(".race-analysis"), "DNF analysis");
    click("#hq-button");
    assert(find("#garage-button.guide-highlight") && gameState.team.budget === 10500, "DNF unlock");
    click("#garage-button");
    assert(find("#setup-button"), "Setup Lab following DNF");
    click("#garage-guide");
    assert(find(".guide-dialog").textContent.includes(t("guide.garageDevelopment")), "Russian garage introduction");
    click("[data-close]");
    click("#hq-button");
    gp();
    assert(gameState.race.seasonRound === 2, "GP2 following DNF");

    start(true);
    assert(find(".guide-dialog") && learning.hasSeen("garage","intro"), "Guided repeat");
    click("#testing");
    click("#leave-testing");
    assert(!find(".guide-dialog"), "Skipped testing shows completed invitation");
    click("#menu-button");
    const officialSave = data.get("apex.save");
    click("#training-button");
    click("#start-testing");
    drive("BBBBB");
    assert(!find("#app").textContent.includes(t("guide.testingFinishNext")), "Menu training shows season invitation");
    click("#leave-testing");
    assert(find("#start-button") && data.get("apex.save") === officialSave, "Menu training affected season");
    for (const [plan, key] of [["BBBBB", "testingFinishNext"], ["AAAA", "testingDnfNext"]]) {
        start(true);
        click("#testing");
        click("#start-testing");
        drive(plan);
        assert(find("#app").textContent.includes(t("guide." + key)), "Outcome-specific next step");
        assert(find("#repeat-testing") && find("#try-step"), "Optional training actions");
        click("#leave-testing");
        assert(find("#race-button.guide-highlight"), "GP1 invitation after training outcome");
    }
    find("#result").textContent = "PASS";
} catch (error) {
    find("#result").textContent = error.stack;
}
