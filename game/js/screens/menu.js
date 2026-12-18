import { attachAudioOptions } from "./audioOptions.js";
import { confirmAction } from "./confirmDialog.js";
import { asset, escapeMarkup, teamArt } from "./teamShell.js";
import { TEAM_COLORS, TEAM_NAME_LIMIT, validTeamName } from "../data/teamIdentity.js";
import { navigateTo } from "../core/router.js";
import { gameState } from "../core/state.js";
import { saves } from "../core/save.js";
import { learning } from "../core/learning.js";
import { TRAINING_SCENARIO } from "../systems/training.js";
import { showSaveNotice } from "./saveNotice.js";
import { RACE_STATUS } from "../systems/race.js";

import {
    t,
    getLanguage,
    setLanguage
} from "../core/i18n.js";

function menuControls() {
    return `<div class="menu-controls"><div class="language-switch">
        ${["ru", "en"].map(lang => `<button type="button" data-language="${lang}"
            class="${getLanguage() === lang ? "selected" : ""}" aria-pressed="${getLanguage() === lang}">${lang.toUpperCase()}</button>`).join("")}
    </div></div>`;
}

function bindMenuControls(app, render) {
    attachAudioOptions();
    for (const button of app.querySelectorAll("[data-language]")) {
        button.onclick = () => {
            const open = app.querySelector(".audio-standalone").open;
            setLanguage(button.dataset.language);
            render();
            app.querySelector(".audio-standalone").open = open;
            app.querySelector(`[data-language="${button.dataset.language}"]`).focus({ preventScroll: true });
        };
    }
}

export function renderMenu() {

    const app = document.getElementById("app");

    showSaveNotice();
    const debrief = gameState.race && gameState.race.status !== RACE_STATUS.SUSPENDED;
    const completed = gameState.season.completed && !debrief;

    app.innerHTML = `

        <section class="management-menu">
          <div class="management-art" aria-hidden="true">
            <img class="scene-environment" src="${asset("environments/garage.webp")}" alt="">
            <img class="menu-car" src="${teamArt("car")}" alt="">
          </div>
          <div class="management-panel">

            ${menuControls()}

            <p class="eyebrow">
                ${t("menu.subtitle")}
            </p>

            <h1 class="apex-mark">APEX<span>.</span></h1>

            <button id="start-button" class="primary-button">

                ${t(!saves.active ? "menu.start" : completed ? "save.finished" : "common.continue")}

            </button>

            <button id="training-button">${t("training.menu")}</button>
            ${saves.active ? `
                <div class="saved-team"><strong>${escapeMarkup(gameState.team.name)}</strong>
                <p>${t(completed ? "season.done" : "season.round")}${completed ? "" : " " + gameState.season.currentRound} ·
                    ${t("season.points")}: ${gameState.team.points} ·
                    ${t("season.budget")}: ${gameState.team.budget}</p></div>
                <button id="new-season">${t("save.new")}</button>
            ` : ""}
            ${saves.issue ? "" : `<p class="muted">${t("save.auto")}</p>`}
            <p class="muted">

                ${t("menu.build")}

            </p>

          </div>
        </section>

    `;

    document.getElementById("start-button").addEventListener("click", () => {
        if (!saves.active) return startNew();
        navigateTo(debrief ? "race" : completed ? "season" : "hq");
    });
    document.getElementById("new-season")?.addEventListener("click", startNew);
    document.getElementById("training-button").onclick = () => navigateTo("training");

    bindMenuControls(app, renderMenu);
}

export function startNew() {
    const overwrite = saves.active || ["corrupt", "version"].includes(saves.issue);
    if (overwrite) return confirmAction(saves.active ? "newSeason" : "replaceSave", showTeamCreation);
    showTeamCreation();
}

function showTeamCreation(name = "APEX Racing", color = TEAM_COLORS.orange) {
    const app = document.getElementById("app");
    app.innerHTML = `<section class="management-menu team-create">
        <div class="management-art" aria-label="${t("ui.teamPreview")}">
            <img class="scene-environment" src="${asset("environments/garage.webp")}" alt="">
            <img class="menu-car" id="preview-car" src="${teamArt("car", color)}" alt="">
            <img class="menu-driver" id="preview-driver" src="${teamArt("driver", color)}" alt="">
        </div>
        <div class="management-panel">
            ${menuControls()}
            <p class="eyebrow">APEX</p><h1>${t("ui.createTeam")}</h1>
            <form id="create-team">
                <label for="team-name">${t("ui.teamName")}</label>
                <input id="team-name" name="name" maxlength="${TEAM_NAME_LIMIT}" value="${escapeMarkup(name)}" required autocomplete="off">
                <fieldset class="team-palette"><legend>${t("ui.teamColor")}</legend>
                    ${Object.entries(TEAM_COLORS).map(([key,swatch]) => `<label style="--swatch:${swatch}">
                        <input type="radio" name="color" value="${swatch}" ${swatch === color ? "checked" : ""}>
                        <span class="team-swatch" aria-hidden="true"></span><span>${t("ui.color." + key)}</span>
                    </label>`).join("")}
                </fieldset>
                <p id="team-form-error" role="status"></p>
                <button id="guided" class="primary-button" value="guided">${t("guide.guided")}</button>
                <button id="direct" value="direct">${t("guide.direct")}</button>
            </form>
            <button type="button" id="back">${t("season.menu")}</button>
        </div></section>`;
    const form = app.querySelector("form");
    bindMenuControls(app, () => showTeamCreation(form.elements.name.value, form.elements.color.value));
    form.onchange = event => {
        if (event.target.name !== "color") return;
        app.querySelector("#preview-car").src = teamArt("car", form.elements.color.value);
        app.querySelector("#preview-driver").src = teamArt("driver", form.elements.color.value);
    };
    app.querySelector("#back").onclick = renderMenu;
    function begin(guided) {
        const name = form.elements.name.value.trim();
        if (!validTeamName(name)) {
            app.querySelector("#team-form-error").textContent = t("ui.invalidName");
            form.elements.name.focus();
            return;
        }
        if (!saves.newSeason(true, { name, color: form.elements.color.value })) return showSaveNotice();
        if (!guided) {
            learning.skip(TRAINING_SCENARIO);
            gameState.tutorial.skipSeasonGuide = true;
            saves.save();
        }
        navigateTo(guided ? "guidedHQ" : "hq");
    }
    form.onsubmit = event => {
        event.preventDefault();
        begin(event.submitter?.value !== "direct");
    };
}
