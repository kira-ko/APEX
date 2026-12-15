import { gameState } from "../core/state.js";
import { navigateTo } from "../core/router.js";
import { TRACKS } from "../data/tracks.js";
import { startRace } from "../systems/race.js";

export function renderHQ() {
    const app = document.getElementById("app");

    app.innerHTML = `
        <section class="page-screen">

            <nav class="navigation">
                <button class="active">HQ</button>
                <button id="garage-button">GARAGE</button>
                <button id="season-button">SEASON</button>
            </nav>

            <p class="eyebrow">TEAM HEADQUARTERS</p>

            <h1>${gameState.team.name}</h1>

            <p>Budget: ${gameState.team.budget}</p>
            <p>Points: ${gameState.team.points}</p>
            <p>Round: ${gameState.season.currentRound}</p>

            <button id="race-button" class="primary-button">
                START RACE →
            </button>

            <button id="menu-button">MAIN MENU</button>

        </section>
    `;

    document.getElementById("garage-button")
        .addEventListener("click", function () {
            navigateTo("garage");
        });

    document.getElementById("season-button")
        .addEventListener("click", function () {
            navigateTo("season");
        });

    document.getElementById("menu-button")
        .addEventListener("click", function () {
            navigateTo("menu");
        });

    document.getElementById("race-button")
    .addEventListener("click", function () {
        startRace(TRACKS[0]);

        navigateTo("race");
    });
}