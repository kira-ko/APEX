// Fresh player on every run, including when opened alongside an existing season.
const storage = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
} });
let frame;
window.requestAnimationFrame = callback => { frame = callback; return 1; };
window.cancelAnimationFrame = () => { frame = null; };
const find = selector => document.querySelector(selector);
const click = selector => find(selector).click();
const assert = (ok, message) => { if (!ok) throw Error(message); };
const radio = () => find("#engineer [role=status]")?.textContent ?? "";
try {
    await import("../game/js/main.js");
    const { t } = await import("../game/js/core/i18n.js");
    click('[data-language="ru"]');
    click("#start-button");
    click("#guided");
    assert(find("h1.guide-highlight"), "Team introduction");
    click("[data-next]");
    assert(find("#budget.guide-highlight"), "Points and budget");
    click("[data-next]");
    assert(find("#testing.guide-highlight"), "HQ testing route");
    click("#testing");
    click("#start-testing");
    click("[data-next]");
    assert(find(".mode-buttons.guide-highlight"), "Automatic mode introduction");
    click("[data-next]");
    assert(find("#pit-button.guide-highlight"), "Pit introduction");
    click("[data-close]");
    function drive(mode) {
        click('[data-mode="' + mode + '"]');
        click("#continue-button");
        assert(!radio(), "Comment during animation");
        frame(performance.now() + 5000);
    }
    drive("ATTACK");
    assert(radio().includes(t("engineer.tradeoff")), "Unexpected lap 2 message " + radio());
    click("[data-close]");
    assert(find(".guide-dialog").textContent.includes(t("guide.independent", {count:4})), "Skip to solo laps");
    click("[data-next]");
    assert(find("#engineer.guide-highlight"), "Radio panel highlighted");
    click("[data-close]");
    drive("BALANCED");
    assert(!find(".guide-dialog"), "Solo transition repeated");
    assert(!radio().includes(t("engineer.targetLost")), "False target loss");
    assert(find(".engineer-forecast").textContent ===
        t("engineer.liveReachable", { lap: 3, seconds: 419.974159 }), "Lap 3 forecast");
    drive("SAVE");
    drive("BALANCED");
    drive("ATTACK");
    assert(radio().includes(t("engineer.targetMet")) && find("h1").textContent === "06:59,974", "Finish");
    assert(!find(".review-details").open, "Compact debrief");
    click("#try-step");
    await new Promise(resolve => setTimeout(resolve, 0));
    const action = find(".last-lap-choice button:not(:disabled)");
    assert(action, "Feasible final lap");
    action.click();
    assert(find(".last-lap-choice output").textContent.includes("="), "Combine lap costs");
    click("#repeat-testing");
    click("#start-testing");
    drive("ATTACK");
    click("[data-next]");
    click("[data-next]");
    click('[name="prediction"][value="B"]');
    click("#check-prediction");
    assert(find("#lab-feedback [data-prediction]").dataset.prediction === "B", "Reported prediction");
    const closed = new Promise(resolve => find("dialog").addEventListener("close", resolve, {once:true}));
    click("#return-to-race");
    await closed;
    assert(find(".guide-dialog").textContent.includes(t("guide.independent", {count:4})), "Completed lab handoff");
    click("[data-close]");
    drive("ATTACK");
    assert(radio().includes(t("engineer.targetLost")), "Actual target loss");
    drive("BALANCED");
    drive("SAVE");
    drive("BALANCED");
    assert(radio().includes(t("engineer.finish")), "Missed time target");
    click("#repeat-testing");
    click("#start-testing");
    drive("ATTACK");
    for (const id of ["finish", "targetLost"]) {
        if (id === "targetLost") drive("BALANCED");
        const topic = [...document.querySelectorAll("#engineer details button")]
            .find(button => button.textContent === t("engineer.topic." + id));
        topic.click();
        assert(find("#engineer strong").textContent === t("engineer.history"), "Past topic presented as live: " + id);
    }
    find("#result").textContent = "PASS";
} catch (error) {
    find("#result").textContent = error.stack;
}
