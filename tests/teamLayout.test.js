const data = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
} });

await import("../game/js/main.js");
const { gameState } = await import("../game/js/core/state.js");
const { saves } = await import("../game/js/core/save.js");
const { setLanguage } = await import("../game/js/core/i18n.js");
const { teamArt } = await import("../game/js/screens/teamShell.js");
const { TEAM_COLORS } = await import("../game/js/data/teamIdentity.js");
const { navigateTo } = await import("../game/js/core/router.js");
const { startSeasonRace, completeSeasonRace } = await import("../game/js/systems/season.js");
const { executeLap, completeLap } = await import("../game/js/systems/race.js");

window.prepareTeamLayout = async (screen, language = "ru", stress = false) => {
    document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    setLanguage(language);
    saves.newSeason(true);
    if (["garage", "garage-guide", "setup", "tutorial", "temperature"].includes(screen)) {
        const race = startSeasonRace();
        race.selectedAction = { mode: "ATTACK", pitStop: false };
        while (executeLap(race).valid) completeLap(race);
        completeSeasonRace(race);
        gameState.race = null;
    }
    if (stress) {
        gameState.team.name = "APEXInternationalЧемпионатКомандБезПробелов";
        gameState.team.budget = Number.MAX_SAFE_INTEGER;
    }
    if (screen === "helmets") {
        document.querySelector("#app").innerHTML = `<section class="page-screen" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem">
            ${Object.entries(TEAM_COLORS).map(([key,color]) => `<figure style="margin:0;text-align:center"><img style="width:100%;max-width:225px" src="${teamArt("portrait", color)}" alt=""><figcaption>${key}</figcaption></figure>`).join("")}</section>`;
        return;
    }
    if (["setup", "tutorial", "temperature"].includes(screen)) {
        navigateTo("setup");
        document.querySelector(".guide-dialog [data-close]")?.click();
        document.querySelector(".guide-dialog [data-close]")?.click();
        if (screen !== "setup") {
            document.querySelector("#open-annealing-tutorial").click();
            document.querySelector(".guide-dialog [data-close]")?.click();
            if (screen === "temperature") document.querySelector("#temperature-anneal").click();
        }
        return;
    }
    if (screen === "strategy") {
        navigateTo("training");
        document.querySelector("#start-testing").click();
        document.querySelector(".guide-dialog [data-close]")?.click();
        document.querySelector("#strategy-button").click();
        return;
    }
    if (screen === "briefing") return navigateTo("preRace");
    if (screen === "champion") {
        const { solveBellman } = await import("../game/js/optimization/bellman.js");
        const { buyUpgrade } = await import("../game/js/systems/garage.js");
        for (let i = 0; i < 2; i++) {
            if (i) buyUpgrade("engine");
            const race = startSeasonRace();
            const { initialState, car, track } = race.conditions;
            for (const step of solveBellman(initialState, car, track).strategy) {
                race.selectedAction = step.action;
                executeLap(race);
                completeLap(race);
            }
            completeSeasonRace(race);
            gameState.race = null;
        }
        navigateTo("season");
        return;
    }
    if (screen === "training-race") {
        navigateTo("training");
        document.querySelector("#start-testing").click();
        document.querySelector(".guide-dialog [data-close]")?.click();
        return;
    }
    if (screen === "pit") {
        startSeasonRace();
        navigateTo("race");
        let frame;
        const request = window.requestAnimationFrame;
        window.requestAnimationFrame = callback => { frame = callback; return 1; };
        document.querySelector("#pit-button").click();
        document.querySelector("#continue-button").click();
        frame(performance.now() + 100);
        window.requestAnimationFrame = request;
        return;
    }
    if (screen === "race" || screen === "result") {
        const race = startSeasonRace();
        if (screen === "result") {
            for (const [i,mode] of ["ATTACK","ATTACK","ATTACK","BALANCED","BALANCED","BALANCED","BALANCED","BALANCED"].entries()) {
                race.selectedAction = { mode, pitStop: i === 3 };
                if (executeLap(race).valid) completeLap(race);
            }
            completeSeasonRace(race);
        }
        navigateTo("race");
        return;
    }
    if (screen === "welcome") {
        navigateTo("menu");
        document.querySelector("#new-season").click();
        document.querySelector("[data-confirm-accept]").click();
        document.querySelector('[name="color"][value="#639FE8"]').click();
        return;
    }
    if (screen === "garage-guide") {
        navigateTo("garage");
        return;
    }
    if (screen === "guided") {
        navigateTo("guidedHQ");
        return;
    }
    navigateTo(screen === "locked" ? "hq" : screen);
    document.querySelector(".guide-dialog [data-close]")?.click();
    if (screen === "locked") document.querySelector("#garage-button").click();
};

window.checkTeamLayout = () => {
    const errors = [];
    const viewport = window.visualViewport;
    const selectors = [
        ".team-identity img", ".team-identity strong", ".team-stats > div", ".team-tools > summary",
        ".team-nav button", ".hq-event button", "#garage-configuration", "#setup-button",
        "#garage-development", "[data-upgrade]", ".guide-dialog:not([hidden]) button",
        "#team-name", ".team-palette label", "#guided", "#direct", "#start-button", "#training-button",
        ".season-round-card summary", ".championship table", "#confirm-start", "#exit-race", "[data-race-speed]",
        ".race-telemetry .telemetry-item", ".mode-buttons button", "#pit-button", "#strategy-button", "#continue-button", "#hq-button"
    ];
    const label = element => element.id || element.dataset.upgrade || element.textContent.trim();
    const fits = (rect, low, high, a, b) => rect[a] >= low - 1 && rect[b] <= high + 1;
    for (const element of document.querySelectorAll(selectors.join(","))) {
        element.scrollIntoView({ block: "center", behavior: "instant" });
        const r = element.getBoundingClientRect();
        const x = viewport.offsetLeft, y = viewport.offsetTop;
        if (!fits(r, x, x + viewport.width, "left", "right") ||
            !fits(r, y, y + viewport.height, "top", "bottom")) errors.push("Clipped: " + label(element));
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!element.contains(hit)) errors.push("Covered: " + label(element));
        if (element.scrollWidth > element.clientWidth + 1 && element.clientWidth) errors.push("Text overflow: " + label(element));
    }
    window.scrollTo(0, 0);
    return errors;
};

prepareTeamLayout("garage");
const errors = checkTeamLayout();
document.querySelector("#result").textContent = errors.length ? errors.join("\n") : "PASS";
