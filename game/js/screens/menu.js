import { navigateTo } from "../core/router.js";

export function renderMenu() {
    const app = document.getElementById("app");

    app.innerHTML = `
        <section class="start-screen">
            <p class="eyebrow">RACING TEAM MANAGER</p>

            <h1>APEX</h1>

            <button id="start-button" class="primary-button">
                START SEASON
            </button>

            <p class="muted">Development build / v0.1</p>
        </section>
    `;

    document.getElementById("start-button")
        .addEventListener("click", function () {
            navigateTo("hq");
        });
}