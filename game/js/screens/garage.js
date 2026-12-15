import { gameState } from "../core/state.js";
import { navigateTo } from "../core/router.js";
import { t } from "../core/i18n.js";

export function renderGarage() {
    const app = document.getElementById("app");

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button id="hq-button">HQ</button>
                <button class="active">GARAGE</button>
                <button id="season-button">SEASON</button>
            </nav>

            <p class="eyebrow">CAR DEVELOPMENT</p>

            <h1>Garage</h1>

            <h2>Development</h2>

            <p>Engine: LVL ${gameState.car.development.engine}</p>
            <p>Aerodynamics: LVL ${gameState.car.development.aerodynamics}</p>
            <p>Suspension: LVL ${gameState.car.development.suspension}</p>

            <h2>Configuration</h2>

            <p>Power: ${gameState.car.configuration.p * 100}%</p>
            <p>Aerodynamics: ${gameState.car.configuration.a * 100}%</p>
            <p>Suspension: ${gameState.car.configuration.h * 100}%</p>

            <button
                id="setup-button"
                class="primary-button"
            >
                ${t("setup.title")} →
            </button>

        </section>
    `;

    document.getElementById("hq-button")
        .addEventListener("click", function () {
            navigateTo("hq");
        });

    document.getElementById("season-button")
        .addEventListener("click", function () {
            navigateTo("season");
        });

    document.getElementById("setup-button")
    .addEventListener("click", function () {

        navigateTo("setup");
    });
}