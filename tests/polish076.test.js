const memory = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value)
} });
const find = selector => document.querySelector(selector);
const assert = (value, message) => { if (!value) throw Error(message); };
const click = selector => { const node = find(selector); assert(node && !node.disabled, selector); node.click(); };
const accept = () => click("[data-confirm-accept]");
const cancel = () => click("[data-confirm-cancel]");
async function reachable(element) {
    element.scrollIntoView({ block: "center" });
    await new Promise(resolve => setTimeout(resolve, 0));
    window.dispatchEvent(new Event("scroll"));
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return left >= 0 && right <= innerWidth + 1 && top >= 0 && bottom <= innerHeight + 1 && element.contains(hit);
}
try {
    await import("../game/js/main.js");
    const { audio } = await import("../game/js/core/audio.js");
    const { saves } = await import("../game/js/core/save.js");
    const { setLanguage, t } = await import("../game/js/core/i18n.js");
    const { navigateTo } = await import("../game/js/core/router.js");
    const { gameState } = await import("../game/js/core/state.js");
    const { guideDialog } = await import("../game/js/screens/guideDialog.js");
    const { startSeasonRace, completeSeasonRace } = await import("../game/js/systems/season.js");
    const { executeLap, completeLap } = await import("../game/js/systems/race.js");
    const { TEAM_COLORS } = await import("../game/js/data/teamIdentity.js");
    const lang = new URLSearchParams(location.search).get("lang") ?? "ru";
    async function checkMenu() {
        const sound = find(".menu-controls summary");
        assert(sound.textContent === t("audio.title"), "localized Sound");
        for (const open of [false, true]) {
            sound.parentElement.open = open;
            for (const selector of ["[data-language=ru]", "[data-language=en]", ".menu-controls summary",
                ...(open ? [".menu-controls input[type=range]", "[data-setting=musicEnabled]", "[data-setting=effectsEnabled]"] : [])]) {
                assert(await reachable(find(selector)), "Menu covered: " + selector);
            }
        }
    }
    setLanguage(lang);
    navigateTo("menu");
    await await await await checkMenu();
    memory.set("apex.save", "{");
    saves.load();
    navigateTo("menu");
    click("#start-button");
    assert(find("#apex-confirm-title").textContent === t("confirm.replaceSaveTitle"), "replace title");
    cancel();
    assert(memory.get("apex.save") === "{", "corrupt save changed on cancel");
    click("#start-button"); accept(); checkMenu();
    find("#team-name").value = "Draft Apex";
    click("[data-language=" + (lang === "ru" ? "en" : "ru") + "]");
    assert(find("#team-name").value === "Draft Apex", "team name draft disappeared");
    click("[data-language=" + lang + "]");
    click("#direct");
    navigateTo("menu"); checkMenu();
    audio.update({ music: 0.615, musicEnabled: false });
    const audioSettings = memory.get("apex.audio");
    const saved = memory.get("apex.save");
    find("#new-season").focus();
    click("#new-season");
    assert(document.activeElement.matches("[data-confirm-cancel]"), "cancel should have initial focus");
    find("#apex-confirm").dispatchEvent(new Event("cancel", { cancelable: true }));
    assert(document.activeElement.id === "new-season" && memory.get("apex.save") === saved, "escape focus or save");
    click("#new-season");
    const confirm = find("[data-confirm-accept]");
    confirm.click(); confirm.click();
    assert(find("#create-team") && memory.get("apex.save") === saved, "overwrite only at submit");
    click("#back");
    navigateTo("hq");
    const scene = find(".hq-scene");
    const size = scene.getBoundingClientRect();
    for (const color of Object.values(TEAM_COLORS)) {
        gameState.team.color = color;
        const panel = guideDialog(find("#app"), [["hqRole", "#race-button"], ["garageDevelopment", "#race-button"]]);
        const button = find("#race-button");
        assert(Math.abs(scene.getBoundingClientRect().height - size.height) < 1, "HQ scene resized");
        assert(getComputedStyle(panel).borderInlineStartColor === getComputedStyle(panel.querySelector(".radio-wave")).color, "accent inconsistency");
        assert(await reachable(panel.querySelector("[data-close]")), "guide close covered");
        if (innerWidth <= 760 || innerHeight <= 500) assert(await reachable(button), "guided action covered: " + JSON.stringify({ button: button.getBoundingClientRect(), guide: panel.getBoundingClientRect() }));
        click(".guide-dialog [data-close]");
        assert(Math.abs(scene.getBoundingClientRect().height - size.height) < 1, "HQ scene resized after closing");
    }
    navigateTo("training"); click("#start-testing");
    click("#exit-race"); cancel(); assert(find("#race-canvas"), "training cancel");
    click("#exit-race"); accept(); assert(!find("#race-canvas"), "training exit");
    startSeasonRace(); navigateTo("race");
    click("#exit-race"); cancel(); assert(gameState.race.status === "DECISION", "race cancel");
    click("#exit-race"); accept(); saves.load();
    assert(gameState.race.status === "SUSPENDED", "race suspension restore");
    function retire(race) {
        race.status = "DECISION";
        race.selectedAction = { mode: "ATTACK", pitStop: false };
        while (executeLap(race).valid) completeLap(race);
        assert(completeSeasonRace(race), "register race result");
        gameState.race = null;
    }
    retire(gameState.race);
    navigateTo("garage");
    const garageGuide = find(".guide-dialog") ?? guideDialog(find("#app"), [["garageDevelopment", "#garage-development"]]);
    assert(await reachable(garageGuide.querySelector("[data-close]")), "garage guide close covered");
    click(".guide-dialog [data-close]");
    navigateTo("setup");
    for (let i = 0; i < 2; i++) find(".guide-dialog [data-close]")?.click();
    click("#setup-finalize"); cancel(); assert(!gameState.setupSession.finalized, "installation cancel");
    click("#setup-finalize"); accept(); assert(gameState.setupSession.finalized, "installation confirm");
    retire(startSeasonRace());
    navigateTo("menu"); checkMenu();
    assert(memory.get("apex.audio") === audioSettings && !audio.settings.musicEnabled, "confirmation changed audio preferences");
    window.checkGuideAfterResize = async () => {
        if (!find(".orientation-guide")) {
            navigateTo("hq");
            guideDialog(find("#app"), [["hqRole", "#results-button"]]).classList.add("orientation-guide");
        }
        const panel = find(".orientation-guide");
        const close = panel.querySelector("[data-close]");
        assert(await reachable(close), "guide controls after orientation change");
    };
    find("#summary").textContent = "PASS";
} catch (error) {
    find("#summary").textContent = "FAIL " + error.stack;
}
