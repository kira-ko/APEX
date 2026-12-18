import { teamPaletteKey } from "../data/teamIdentity.js";
import { teamIcon } from "./teamIcon.js";
import { gameState } from "../core/state.js";
import { getSeasonCalendar } from "../systems/season.js";
import { isPreparationLocked } from "../systems/progression.js";
import { t, getLanguage, setLanguage } from "../core/i18n.js";
import { navigateTo } from "../core/router.js";
import { audio } from "../core/audio.js";

export function teamAccent() {
    return /^#[0-9a-f]{6}$/i.test(gameState.team.color) ? gameState.team.color : "#D7FF3F";
}

export const asset = path => new URL("../../assets/" + path, import.meta.url).href;
export const artwork = (name, className = "art-icon") =>
    `<img class="${className}" src="${asset("icons/" + name + ".webp")}" alt="" aria-hidden="true">`;
export const escapeMarkup = text => String(text).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);

export function teamShell(active, content, { menuId = "menu-button" } = {}) {
    const { team, season } = gameState;
    const total = getSeasonCalendar().length;
    const player = season.standings.find(row => row.id === "player");
    const color = teamAccent();
    const metric = (id, key, value, icon) => `<div id="${id}">${icon === "coin" ? artwork("coin", "metric-coin") : teamIcon(icon)}<div><dt>${t(key)}</dt><dd>${value}</dd></div></div>`;
    return `<section class="page-screen team-shell team-${active}" style="--team-color:${color}">
        <nav class="team-nav" aria-label="APEX">
            <span class="team-wordmark" aria-hidden="true">APEX<span>.</span></span>
            ${["hq", "garage", "season"].map(key =>
                `<button id="${key}-button" ${key === active ? 'aria-current="page"' : ""}
                    ${key === "garage" && isPreparationLocked(gameState) ? 'data-locked="true"' : ""}>
                    <span class="nav-line-icon">${teamIcon(key)}</span>${artwork(key === "season" ? "trophy" : key, "nav-art")}${t("season." + key)}</button>`).join("")}
        </nav>
        <header class="team-bar">
            <div class="team-identity"><img src="${teamArt("portrait")}" alt=""><strong>${escapeMarkup(team.name)}</strong></div>
            <dl class="team-stats">
                ${metric("team-round","season.round", season.currentRound + "/" + total, "season")}
                ${metric("budget","season.budget", team.budget.toLocaleString(getLanguage()), "coin")}
                ${metric("team-points","season.points",team.points, "trophy")}
                ${metric("team-rank","season.rank",season.results.length ? "P" + player.rank : "—", "rank")}
            </dl>
            <details class="team-tools"><summary>${teamIcon("tools")}${t("ui.tools")}</summary><div>
                <div class="team-languages">${["ru","en"].map(lang => `<button data-team-language="${lang}" aria-pressed="${getLanguage() === lang}">${lang.toUpperCase()}</button>`).join("")}</div>
                <fieldset class="audio-options"><legend>${t("audio.title")}</legend>
                    <label><input id="audio-enabled" type="checkbox" ${audio.settings.enabled ? "checked" : ""}> ${t("audio.enabled")}</label>
                    <label><input id="audio-music-enabled" type="checkbox" ${audio.settings.musicEnabled ? "checked" : ""}> ${t("audio.musicEnabled")}</label>
                    <label>${t("audio.music")} <input id="audio-music" type="range" min="0" max="1" step="0.005" value="${audio.settings.music}" ${audio.volumeControlAvailable ? "" : "disabled"}></label>
                    <label><input id="audio-effects-enabled" type="checkbox" ${audio.settings.effectsEnabled ? "checked" : ""}> ${t("audio.effectsEnabled")}</label>
                    <label>${t("audio.effects")} <input id="audio-effects" type="range" min="0" max="1" step="0.05" value="${audio.settings.effects}" ${audio.volumeControlAvailable ? "" : "disabled"}></label>
                    <p data-audio-warning ${audio.volumeControlAvailable ? "hidden" : ""}>${t("audio.unavailable")}</p>
                </fieldset>
                <details><summary>${t("ui.help")}</summary><p>${t("ui.teamHelp")}</p></details>
                <button id="${menuId}">${t("season.menu")}</button>
            </div></details>
        </header>
        <div class="team-content">${content}</div>
    </section>`;
}

export function bindTeamTools(app, refresh, menuId = "menu-button") {
    document.addEventListener("apex-audio-unavailable", () => {
        app.querySelectorAll('#audio-music, #audio-effects').forEach(input => input.disabled = true);
        const warning = app.querySelector('[data-audio-warning]'); if (warning) warning.hidden = false;
    }, { once: true });
    app.querySelector("#audio-enabled").onchange = event => audio.update({ enabled: event.target.checked });
    app.querySelector("#audio-music-enabled").onchange = event => audio.update({ musicEnabled: event.target.checked });
    app.querySelector("#audio-effects-enabled").onchange = event => audio.update({ effectsEnabled: event.target.checked });
    app.querySelector("#audio-music").oninput = event => audio.update({ music: Number(event.target.value) });
    app.querySelector("#audio-effects").oninput = event => audio.update({ effects: Number(event.target.value) });
    app.querySelector("#" + menuId)?.addEventListener("click", () => navigateTo("menu"));
    for (const button of app.querySelectorAll("[data-team-language]")) {
        button.onclick = () => { setLanguage(button.dataset.teamLanguage); refresh(); };
    }
}

export function teamArt(type, color = gameState.team.color) {
    const key = teamPaletteKey(color);
    const stem = type === "car" ? "vehicles/car-base" : type === "portrait" ? "characters/driver-portrait" : "characters/driver-neutral";
    return asset(stem + (key === "orange" ? "" : "-" + key) + ".webp");
}

export function engineerPortrait() {
    const key = teamPaletteKey(gameState.team.color);
    return `<img class="engineer-portrait" src="${asset("characters/engineer-neutral" + (key === "orange" ? "" : "-" + key) + ".webp")}" alt="">`;
}
