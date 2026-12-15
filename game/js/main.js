import { gameState } from "./core/state.js";
import { renderRace } from "./screens/race.js";

import {
    registerScreen,
    navigateTo
} from "./core/router.js";

import { renderMenu } from "./screens/menu.js";
import { renderHQ } from "./screens/hq.js";
import { renderGarage } from "./screens/garage.js";
import { renderSeason } from "./screens/season.js";

import { initLanguage } from "./core/i18n.js";

import { renderSetup } from "./screens/setup.js";

registerScreen("menu", renderMenu);
registerScreen("hq", renderHQ);
registerScreen("garage", renderGarage);
registerScreen("season", renderSeason);

registerScreen("race", renderRace);

registerScreen("setup", renderSetup);

initLanguage();
navigateTo("menu");

console.log("APEX initialized");
console.log("Initial game state:", gameState);