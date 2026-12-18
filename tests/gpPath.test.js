// Browser-only fixture. Shadow storage on this document before loading the game.
const data = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
} });
let frame;
window.requestAnimationFrame = callback => { frame = callback; return 1; };
window.cancelAnimationFrame = () => { frame = null; };

const find = selector => document.querySelector(selector);
const assert = (ok, message) => { if (!ok) throw new Error(message); };
function click(selector) {
    const button = find(selector);
    assert(button && !button.disabled, selector);
    button.click();
    document.querySelector('[data-confirm-accept]')?.click();
}
function lap() {
    click("#continue-button");
    if (frame) {
        assert(find("#exit-race").disabled, "Exit during animation");
        let callback = frame;
        frame = null;
        if (find("#pit-button.selected")) {
            click('[data-race-speed="1"]');
            callback(performance.now() + 100);
            assert(find(".track-container.pit-active") && frame, "Real pit stop animation");
            click('[data-race-speed="2"]');
            assert(find('[data-race-speed="2"]').getAttribute("aria-pressed") === "true", "Live speed toggle");
            callback = frame;
            frame = null;
        }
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
        assert(find("#garage-button").dataset.locked === "true" && cfg() === starter, "New season");
    }
    const { solveBellman } = await import("../game/js/optimization/bellman.js");
    function gp() { click("#race-button"); click("#confirm-start"); }
    function optimalPlan() {
        const { initialState, car, track } = gameState.race.conditions;
        return solveBellman(initialState, car, track).strategy.map(({action}) =>
            action.pitStop ? action.mode[0].toLowerCase() : action.mode[0]).join("");
    }
    function drive(plan) {
        for (const x of plan) {
            click('[data-mode="' + {A:"ATTACK",B:"BALANCED",S:"SAVE"}[x.toUpperCase()] + '"]');
            if (x === x.toLowerCase()) click("#pit-button");
            lap();
        }
    }

    click('[data-setting="musicEnabled"]');
    click('[data-setting="effectsEnabled"]');
    const audioSettings = data.get("apex.audio");
    assert(audioSettings && !JSON.parse(audioSettings).musicEnabled && !JSON.parse(audioSettings).effectsEnabled, "Independent audio settings");
    click("#start-button");
    const identity = find("#create-team");
    identity.elements.name.value = "Apex <Blue>";
    click('[name="color"][value="#639FE8"]');
    assert(find("#preview-car").src.includes("car-base-blue.webp") &&
        find("#preview-driver").src.includes("driver-neutral-blue.webp"), "Team previews");
    click("#guided");
    assert(data.get("apex.audio") === audioSettings, "New season changed audio settings");
    assert(gameState.team.name === "Apex <Blue>" && gameState.team.color === "#639FE8", "New identity");
    assert(find(".team-identity strong").textContent === "Apex <Blue>" && find(".scene-subject").src.includes("blue.webp"), "Escaped team label and livery");
    click("#testing");
    click("#start-testing");
    assert(document.querySelector(".audio-standalone"), "Audio controls during race");
    click("#strategy-button");
    click('[name="prediction"][value="B"]');
    click("#check-prediction");
    assert(find("#lab-feedback").textContent.includes(t("lab.correct")), "Bellman hypothesis before GP1");
    click("#return-to-race");
    drive("ABSBA");
    assert(find("#app").textContent.includes(t("guide.testingFastNext")), "Testing result points to HQ");
    click("#leave-testing");
    assert(find("#season-button.guide-highlight"), "Invitation to see season");
    click("#garage-button");
    assert(find(".garage-access-dialog").textContent.includes(t("guide.garageTooEarly")), "Garage lock radio");
    click(".garage-access-dialog [data-close]");
    assert(find("#season-button.guide-highlight"), "Season invitation restored");
    click("#season-button");
    assert(find("#season-calendar.guide-highlight"), "Calendar introduction");
    assert(find('[data-status="CURRENT"]') && find('[data-status="UPCOMING"] canvas'), "Current and future cards");
    reload();
    assert(find("#season-button.guide-highlight"), "Pending season invitation after reload");
    assert(gameState.team.name === "Apex <Blue>" && gameState.team.color === "#639FE8", "Identity reload");
    assert(find(".team-identity img").src.includes("driver-portrait-blue.webp"), "Persisted helmet portrait");
    click("#season-button");
    click("[data-next]");
    assert(find(".championship.guide-highlight"), "Championship points");
    click("[data-next]");
    click("[data-next]");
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
    click('[data-upgrade="engine"]');
    click('[data-upgrade="suspension"]');
    click("#garage-guide");
    click("[data-next]");
    click("[data-next]");
    assert(find(".guide-dialog").textContent.includes("Circuit 02"), "Actual next track");
    click("[data-next]");
    assert(find("#open-annealing-tutorial.guide-highlight"), "First setup offers tutorial");
    click("[data-close]");
    assert(find("#official-settings.guide-highlight"), "Official machine handoff");
    click("[data-close]");
    click('[data-setup-action="EXPLORE"]');
    const resources = gameState.setupSession.resources;
    const labSnapshot = JSON.stringify(gameState);
    const labSave = data.get("apex.save");
    click("#open-annealing-tutorial");
    assert(find(".guide-highlight") && find("#anneal-experiment").innerText.includes("662.281"), "Tutorial start");
    click("[data-close]");
    const comparison = find("#anneal-compare");
    comparison.elements.candidate.value = "3";
    comparison.elements.prediction.value = "better";
    click("#anneal-compare button");
    assert(find("#anneal-observation").innerText.includes("658.742"), "Aero prediction");
    click("#next-local");
    click("[data-neighbour]");
    assert(find("#neighbour-results").children.length === 1, "Inspect a neighbour");
    click("#all-neighbours");
    assert(find("#neighbour-results").children.length === 6, "All immediate neighbours");
    find("#local-hypothesis").elements.answer.value = "no";
    click("#local-hypothesis button");
    click("#first-anneal");
    assert(find("#anneal-experiment").innerText.includes("708.673") &&
        find("#anneal-experiment").innerText.includes("697.640"), "Current and best");
    for (let i = 0; i < 6; i++) click("#continue-anneal");
    assert(find("#anneal-experiment").innerText.includes("693.028"), "Escaped local minimum");
    click("#repeat-anneal");
    assert(find("#anneal-compare") && !find("#continue-anneal"), "Tutorial restart");
    assert(JSON.stringify(gameState) === labSnapshot && data.get("apex.save") === labSave, "Tutorial isolation");
    click("#leave-anneal");
    assert(JSON.stringify(gameState) === labSnapshot, "Official session resume");
    assert(!find(".guide-dialog"), "Official handoff repeated");
    click("#open-annealing-tutorial");
    click("#temperature-anneal");
    assert(!find(".thermal-branch"), "Temperature result leaked before hypothesis");
    function predict(key, answer) {
        click('[data-thermal="' + key + '"]');
        const form = find("#thermal-prediction");
        if (key === "independent") {
            form.elements.odds.value = "warm";
            form.elements.current.value = "changes";
            form.elements.best.value = "keeps";
        } else form.elements.outcome.value = answer;
        click("#thermal-prediction button");
        assert(find("#thermal-result strong").textContent === t("lab.correct"), "Temperature prediction feedback");
    }
    predict("contrast", "warm");
    assert(find("#thermal-result").textContent.includes("15.901%") &&
        find("#thermal-result").textContent.includes("39.876%"), "Temperature contrast");
    predict("control", "neither");
    predict("independent");
    click('[data-thermal-action="EXPLORE"]');
    assert(find("#thermal-controls [role=status]").textContent.includes("20.000 → 16.307"), "Observed cooling");
    click('[data-thermal-action="REHEAT"]');
    assert(find("#thermal-controls [role=status]").textContent.includes("16.307 → 20.000"), "Observed reheat");
    assert(JSON.stringify(gameState) === labSnapshot && data.get("apex.save") === labSave, "Temperature lab isolation");
    click("#leave-anneal");
    reload();
    click("#garage-button");
    assert(gameState.setupSession.resources === resources, "Setup reload");
    click("#setup-button");
    for (const action of ['REHEAT','EXPLORE','REFINE','EXPLORE','REFINE','REFINE','EXPLORE','REHEAT','EXPLORE','REFINE','REHEAT','REFINE','REFINE','EXPLORE','REHEAT','EXPLORE'])
        click('[data-setup-action="' + action + '"]');
    click("#setup-finalize");
    assert(find("#setup-radio").textContent.includes(t("setup.radio.installed")) && find("#ready-hq"), "Installation radio");
    const installed = cfg();
    assert(installed !== starter, "Setup changed the car");
    click("#garage-return");
    reload();
    assert(gameState.car.development.engine === 2 && gameState.car.development.suspension === 2 && gameState.setupSession.finalized && cfg() === installed, "Installed car reload");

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
    assert(find("#race-button.guide-highlight"), "GP2 invitation after installation");
    gp();
    assert(gameState.race.seasonRound === 2, "Prepared GP2");
    drive(optimalPlan());
    assert(gameState.season.results[1].position === 1 && gameState.team.points === 18, "Championship winning score");
    click("#hq-button");
    assert(find("#championship-radio").textContent.includes(t("results.radio.won")), "Champion radio");
    const finalSave = data.get("apex.save");
    reload();
    assert(gameState.team.points === 18 && data.get("apex.save") === finalSave, "Final reload awarded twice");
    assert(find("#championship-radio").textContent.includes(t("results.radio.won")), "Restored champion radio");

    start(false);
    assert(learning.hasSeen("garage","intro") && learning.get("preseason").status === "COMPLETED", "Persistent education");
    gp();
    drive("AAAbBBBB");
    click("#hq-button");
    click("#garage-button");
    assert(!find(".guide-dialog") && gameState.car.development.engine === 1, "Optional purchase");
    click("#hq-button");
    gp();
    assert(gameState.race.seasonRound === 2 && cfg() === starter && !gameState.setupSession, "GP2 without purchases or setup");
    drive(optimalPlan());
    click("#hq-button");
    assert(find("#championship-radio").textContent.includes(t("results.radio.podium")), "Podium without title");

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
    click("#setup-button");
    const russianSave = data.get("apex.save");
    click("#open-annealing-tutorial");
    assert(find("#anneal-experiment").innerText.includes("662,281") &&
        find("#app").innerText.includes(t("anneal.title")), "Russian tutorial");
    click("#temperature-anneal");
    find("#thermal-prediction").elements.outcome.value = "warm";
    click("#thermal-prediction button");
    assert(find("#thermal-result").textContent.includes("15,901%") &&
        find("#thermal-result").textContent.includes(t("anneal.probabilityMeaning")), "Russian temperature comparison");
    click("#leave-anneal");
    assert(data.get("apex.save") === russianSave, "Skipping tutorial changed save");
    click("#garage-return");
    click("#hq-button");
    gp();
    assert(gameState.race.seasonRound === 2, "GP2 following DNF");
    while (find("#continue-button")) drive("A");
    assert(gameState.season.results[1].status === "DNF" && gameState.season.completed, "GP2 DNF");
    click("#hq-button");
    assert(find("#championship-radio").textContent.includes(t("results.radio.finished")), "Non-podium radio");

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
        assert(find("#season-button.guide-highlight"), "Season invitation after training outcome");
        click("[data-close]");
        assert(find("#race-button.guide-highlight"), "Skipping season introduction offers GP1");
    }
    find("#result").textContent = "PASS";
} catch (error) {
    find("#result").textContent = error.stack;
}
