import { learning } from "../core/learning.js";
import { guideDialog } from "./guideDialog.js";
import { isPreparationLocked } from "../systems/progression.js";
import { gameState } from "../core/state.js";
import { autosave } from "./saveNotice.js";
import { navigateTo } from "../core/router.js";
import { t } from "../core/i18n.js";
import { getUpgrade, buyUpgrade } from "../systems/garage.js";
import { getCurrentTrack } from "../systems/season.js";

function renderUpgrade(component, label) {
    const { level, maxLevel, price, reason } = getUpgrade(component);
    return `
        <article class="garage-upgrade">
            <div>
                <strong>${t(label)} · ${t("garage.level")} ${level}/${maxLevel}</strong>
                <p>${t("garage." + component + "Effect")}</p>
            </div>
            <button data-upgrade="${component}" ${reason ? "disabled" : ""}>
                ${t("garage." + (reason ?? "upgrade"))}
                ${price ? " · " + price : ""}
            </button>
        </article>
    `;
}

export function renderGarage() {
    if (isPreparationLocked(gameState)) return navigateTo("hq");
    const app = document.getElementById("app");
    const track = gameState.race ? null : getCurrentTrack();

    const introduced = learning.hasSeen("garage", "intro");
    const afterGP1 = gameState.season.results.length > 0;
    if (gameState.season.currentRound === 2 && afterGP1 && !gameState.tutorial.garageVisited) {
        gameState.tutorial.garageVisited = true;
        autosave();
    }

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button id="hq-button">${t("season.hq")}</button>
                <button class="active">${t("season.garage")}</button>
                <button id="season-button">${t("season.season")}</button>
            </nav>

            <p class="eyebrow">${t("garage.title")}</p>
            <h1>${t("season.garage")}</h1>
            <button id="garage-guide">${t("guide.garageHelp")}</button>
            <h2 id="garage-development">${t("season.budget")}: ${gameState.team.budget}</h2>
            ${renderUpgrade("engine", "garage.engine")}
            ${renderUpgrade("aerodynamics", "setup.aero")}
            ${renderUpgrade("suspension", "setup.suspension")}
            ${gameState.setupSession && track
                ? `<p class="muted">${t("garage.refresh")}</p>` : ""}

            <h2 id="garage-configuration">${t("garage.configuration")}</h2>

            <p>${t("setup.power")}: ${Math.round(gameState.car.configuration.p * 100)}%</p>
            <p>${t("setup.aero")}: ${Math.round(gameState.car.configuration.a * 100)}%</p>
            <p>${t("setup.suspension")}: ${Math.round(gameState.car.configuration.h * 100)}%</p>

            ${track ? `<button
                id="setup-button"
                class="primary-button"
            >
                ${t("setup.title")} · ${track.name} →
            </button>` : ""}

        </section>
    `;

    function introduce() {
        if (app.querySelector(".guide-dialog")) return;
        learning.markSeen("garage", "intro");
        const steps = [
            ["garageDevelopment", "#garage-development"],
            ["garageConfiguration", "#garage-configuration"]
        ];
        if (track) steps.push(["garageTrack", "#setup-button", {
            track: track.name, speed: track.highSpeedRatio * 100,
            suspension: track.preferredSuspension * 100
        }]);
        guideDialog(app, steps, track ? {
            finishLabel: "setup.title",
            onFinish: () => navigateTo("setup")
        } : {});
    }

    app.querySelector("#garage-guide").onclick = introduce;
    if (afterGP1 && track && !introduced) introduce();

    for (const button of app.querySelectorAll("[data-upgrade]")) {
        button.addEventListener("click", () => {
            if (buyUpgrade(button.dataset.upgrade)) {
                autosave();
                renderGarage();
            }
        });
    }

    document.getElementById("hq-button")
        .addEventListener("click", function () {
            navigateTo("hq");
        });

    document.getElementById("season-button")
        .addEventListener("click", function () {
            navigateTo("season");
        });

    document.getElementById("setup-button")?.addEventListener("click", function () {
        navigateTo("setup");
    });
}
