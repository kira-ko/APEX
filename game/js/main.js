import { gameState } from "./core/state.js";

import {
    registerScreen,
    navigateTo
} from "./core/router.js";

import { renderMenu } from "./screens/menu.js";
import { renderHQ } from "./screens/hq.js";
import { renderGarage } from "./screens/garage.js";
import { renderSeason } from "./screens/season.js";

registerScreen("menu", renderMenu);
registerScreen("hq", renderHQ);
registerScreen("garage", renderGarage);
registerScreen("season", renderSeason);

navigateTo("menu");

console.log("APEX initialized");
console.log("Initial game state:", gameState);