import { gameState } from "./core/state.js";
import { audio } from "./core/audio.js";
document.addEventListener("pointerdown", () => audio.unlock(), { once: true });
document.addEventListener("keydown", () => audio.unlock(), { once: true });
document.addEventListener("click", event => {
    if (event.target.closest("button, summary, input[type=radio], input[type=checkbox]")) audio.uiClick();
});
document.addEventListener("visibilitychange", () => audio.visibility(document.hidden));
import { saves } from "./core/save.js";
import { renderRace } from "./screens/race.js";
import { renderPreRace } from "./screens/preRace.js";

import {
    registerScreen,
    navigateTo
} from "./core/router.js";

import { renderMenu } from "./screens/menu.js";
import { renderTraining } from "./screens/training.js";
import { renderHQ } from "./screens/hq.js";
import { renderGarage } from "./screens/garage.js";
import { renderSeason } from "./screens/season.js";

import { initLanguage } from "./core/i18n.js";

import { renderAnnealingTutorial } from "./screens/annealingTutorial.js";
import { renderSetup } from "./screens/setup.js";

registerScreen("menu", renderMenu);
registerScreen("preseason", () => renderTraining(() => navigateTo("hq")));
registerScreen("training", () => renderTraining());
registerScreen("guidedHQ", () => renderHQ(true));
registerScreen("hq", renderHQ);
registerScreen("garage", renderGarage);
registerScreen("season", renderSeason);

registerScreen("race", renderRace);
registerScreen("preRace", renderPreRace);

registerScreen("setup", renderSetup);
registerScreen("annealingTutorial", renderAnnealingTutorial);

initLanguage();
saves.load();
navigateTo("menu");

console.log("APEX initialized");
console.log("Initial game state:", gameState);
