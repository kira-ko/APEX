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
    const app = document.getElementById("app");
    const track = gameState.race ? null : getCurrentTrack();

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button id="hq-button">${t("season.hq")}</button>
                <button class="active">${t("season.garage")}</button>
                <button id="season-button">${t("season.season")}</button>
            </nav>

            <p class="eyebrow">${t("garage.title")}</p>
            <h1>${t("season.garage")}</h1>
            <h2>${t("season.budget")}: ${gameState.team.budget}</h2>
            ${renderUpgrade("engine", "garage.engine")}
            ${renderUpgrade("aerodynamics", "setup.aero")}
            ${renderUpgrade("suspension", "setup.suspension")}
            ${gameState.setupSession && track
                ? `<p class="muted">${t("garage.refresh")}</p>` : ""}

            <h2>${t("garage.configuration")}</h2>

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
