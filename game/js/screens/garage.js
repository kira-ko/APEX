import { audio } from "../core/audio.js";
import { asset, artwork, teamArt, teamShell, bindTeamTools } from "./teamShell.js";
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
        <article class="garage-upgrade team-card">
            <span class="upgrade-art">${artwork(component, "upgrade-image")}</span>
            <div>
                <strong>${t(label)} · ${t("garage.level")} ${level}/${maxLevel}</strong>
                <span class="level-segments" aria-hidden="true">${Array.from({ length: maxLevel }, (_, index) =>
                    `<i class="${index < level ? "filled" : ""}"></i>`).join("")}</span>
                <p>${t("garage." + component + "Effect")}</p>
            </div>
            <button data-upgrade="${component}" ${reason ? "disabled" : ""}>
                ${t("garage." + (reason ?? "upgrade"))}
                ${price ? `<span class="upgrade-price">${artwork("coin", "price-coin")}${price}</span>` : ""}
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

    app.innerHTML = teamShell("garage", `
        <div class="garage-display">
            <div class="team-scene garage-scene" aria-hidden="true">
                <img class="scene-environment" src="${asset("environments/garage.webp")}" alt="">
                <img class="scene-subject" src="${teamArt("car")}" alt="">
            </div>
            <section class="team-card garage-current">
                <p class="eyebrow">${t("season.garage")}</p>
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
        </div>
        <section class="garage-development">
            <h2 id="garage-development">${t("ui.development")}</h2>
            <button id="garage-guide">${t("guide.garageHelp")}</button>
            <div class="upgrade-grid">
                ${renderUpgrade("engine", "garage.engine")}
                ${renderUpgrade("aerodynamics", "setup.aero")}
                ${renderUpgrade("suspension", "setup.suspension")}
            </div>
            ${gameState.setupSession && track ? `<p class="muted">${t("garage.refresh")}</p>` : ""}
        </section>
    `);
    bindTeamTools(app, renderGarage);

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
                audio.play("upgrade");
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
