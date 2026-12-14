import { gameState } from "../core/state.js";
import { navigateTo } from "../core/router.js";

export function renderSeason() {
    const app = document.getElementById("app");

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button id="hq-button">HQ</button>
                <button id="garage-button">GARAGE</button>
                <button class="active">SEASON</button>
            </nav>

            <p class="eyebrow">CHAMPIONSHIP</p>

            <h1>Season 01</h1>

            <p>Current round: ${gameState.season.currentRound}</p>
            <p>Team points: ${gameState.team.points}</p>
            <p>Completed races: ${gameState.season.results.length}</p>

        </section>
    `;

    document.getElementById("hq-button")
        .addEventListener("click", function () {
            navigateTo("hq");
        });

    document.getElementById("garage-button")
        .addEventListener("click", function () {
            navigateTo("garage");
        });
}