// Isolate all progress, including the language preference, from the player.
const storage = new Map();
Object.defineProperty(window, "localStorage", { value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
} });
let frame;
window.requestAnimationFrame = callback => { frame = callback; return 1; };
window.cancelAnimationFrame = () => { frame = null; };
const find = selector => document.querySelector(selector);
function assert(ok, message) {
    if (!ok) throw new Error(message);
}
function click(selector) {
    const node = find(selector);
    assert(node && !node.disabled, selector);
    node.click();
}
function lap(mode) {
    click('[data-mode="' + mode + '"]');
    click("#continue-button");
    if (frame) {
        const animate = frame;
        frame = null;
        animate(performance.now() + 5000);
    }
}
function expand(id) {
    return new Promise(resolve => {
        find(id).addEventListener("toggle", resolve, { once: true });
        click(id + " > summary");
    });
}
let passed = 0;
function pass(name) {
    const row = document.createElement("p");
    row.textContent = "PASS " + name;
    find("#results").append(row);
    passed++;
}

try {
    const { en } = await import("../game/js/locales/en.js");
    const { ru } = await import("../game/js/locales/ru.js");
    const { t, getLanguage, initLanguage, setLanguage } = await import("../game/js/core/i18n.js");
    const fields = text => (text.match(/\{\w+\}/g) ?? []).sort().join();
    const keys = new Set([...Object.keys(en), ...Object.keys(ru)]);
    for (const key of keys) {
        assert(en[key]?.trim() && ru[key]?.trim(), "Missing translation " + key);
        assert(fields(en[key]) === fields(ru[key]), "Parameters " + key);
        assert(!/[а-яё]/i.test(en[key]), "Russian in English " + key);
    }
    pass(keys.size + " dictionary keys and matching parameters");

    await import("../game/js/main.js");
    assert(!setLanguage("xx") && getLanguage() === "en" && !storage.size, "Unsupported language");
    pass("Invalid language does not overwrite preference");

    const { gameState } = await import("../game/js/core/state.js");
    for (const [lang, dict, decimal] of [["ru", ru, ","], ["en", en, "."]]) {
        function screen(...expected) {
            const view = find("dialog[open]") ?? find("#app");
            const text = view.innerText;
            assert(view.scrollWidth <= view.clientWidth + 1, "Overflow " + innerWidth + " " + expected[0]);
            assert(!/\{\w+\}|\b[a-zA-Z]+\.[a-zA-Z]+|undefined|NaN|Infinity/.test(text), text);
            if (lang === "en") assert(!/[а-яё]/i.test(text), text);
            for (const key of expected) assert(text.includes(dict[key]), key + " · " + text);
        }
        click('[data-language="' + lang + '"]');
        initLanguage();
        assert(getLanguage() === lang && document.documentElement.lang === lang
            && storage.get("apex.language") === lang, "Preference");
        for (const key of keys) {
            const values = Object.fromEntries([...dict[key].matchAll(/\{(\w+)\}/g)].map(m => [m[1], 42]));
            assert(!fields(t(key, values)), "Unresolved " + key);
        }
        const first = lang === "ru";
        let raw = storage.get("apex.save");
        click(first ? "#start-button" : "#training-button");
        if (first) {
            click("#guided");
            click("#testing");
            raw = storage.get("apex.save");
        }
        screen("training.title", "training.notice");
        assert(find("#app").innerText.includes("420"), "Missing time target");
        click("#start-testing");
        if (!first) {
            assert(!find("#engineer [role=status]") && find(".engineer-forecast"), "Repeated explanation or missing forecast");
            click("#engineer summary");
            click("#engineer details button");
        }
        screen("engineer.brief", "race.lab", "mode.ATTACK");
        pass(lang + " briefing, language and engineer history");

        click("#strategy-button");
        screen("lab.intro", "lab.predict");
        click('[name="prediction"][value="B"]');
        click("#check-prediction");
        click("#lab-feedback details > summary");
        click("#lab-feedback .lab-explanation summary");
        screen("lab.correct", "lab.theory", "lab.reversal");
        assert(find(".comparison").innerText.includes("417" + decimal + "874"), "Forecast");
        click("#return-to-race");
        pass(lang + " hypothesis, equation and milliseconds");

        for (let i = 0; i < 4; i++) lap("ATTACK");
        click(".review-details summary");
        screen("training.dnf", "training.noFuel", "review.direct");
        click("#retry-decision");
        click("#pit-button");
        lap("SAVE");
        lap("SAVE");
        click(".review-details summary");
        screen("training.finish", "review.title", "review.previous");
        assert(find("h1").textContent === "07:14" + decimal + "974", "Race clock");
        click('[data-review-lap="4"]');
        click("#review-lab");
        screen("review.original", "preRace.pit");
        click("#strategy-close");
        pass(lang + " DNF, retry, finish and historical experiment");

        await expand("#exercise-step");
        click('[name="choice"][value="2"]');
        find('[name="estimate"]').value = "168" + decimal + "850";
        click("#exercise-step button[type=submit]");
        await expand("#exercise-memo");
        click('[data-reuse="yes"]');
        screen("exercise.optimal", "exercise.arithmetic", "exercise.same");
        assert(storage.get("apex.save") === raw, "Training changed season");
        click("#leave-testing");
        pass(lang + " optional exercises and isolation");
        if (first) {
            screen("season.team");
            assert(gameState.team.points === 0 && gameState.season.results.length === 0, "New season");
        } else {
            click("#start-button");
        }
        click("#race-button");
        click("#confirm-start");
        screen("race.liveTable", "race.leader");
        for (let i = 0; i < 8 && find("#continue-button"); i++) lap("ATTACK");
        assert(!find("#continue-button"), "Unexpected GP length");
        click(".analysis-details summary");
        click(".race-analysis details:last-child summary");
        screen("race.result", "race.finalTable", "race.debrief", "race.method", "season.dnf", "mode.ATTACK");
        const officialSave = storage.get("apex.save");
        const officialState = JSON.stringify(gameState);
        click(".strategy-section summary");
        click("[data-gp-lap]");
        assert(find("#strategy-lab").open, "Historical Strategy Lab");
        click("#strategy-close");
        assert(storage.get("apex.save") === officialSave && JSON.stringify(gameState) === officialState, "Archive mutated official race");
        click("#hq-button");
        if (first) click("#menu-button");
        pass(lang + " official standings and debrief");
    }
    find("#app").replaceChildren();
    find("#summary").textContent = "RESULT / " + passed + " passed, 0 failed";
} catch (error) {
    find("#summary").textContent = "FAIL " + error.stack;
}
