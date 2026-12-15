import { gameState } from "../core/state.js";
import { DEVELOPMENT_SETTINGS } from "../data/settings.js";
import { refreshSetupSession } from "./setup.js";

export function getUpgrade(component) {
    if (!Object.hasOwn(DEVELOPMENT_SETTINGS, component)) return null;
    const { prices } = DEVELOPMENT_SETTINGS[component];
    const level = gameState.car.development[component];
    const maxLevel = prices.length + 1;
    const price = prices[level - 1];
    const { team, season, race } = gameState;

    let reason = null;
    if (!Number.isInteger(level) || level < 1 || level > maxLevel) reason = "invalid";
    else if (season.completed) reason = "closed";
    else if (race) reason = "racing";
    else if (!season.results.length) reason = "locked";
    else if (level === maxLevel) reason = "max";
    else if (!Number.isSafeInteger(team.budget) || team.budget < price) reason = "funds";

    return { level, maxLevel, price, reason };
}

export function buyUpgrade(component) {
    const upgrade = getUpgrade(component);
    if (!upgrade || upgrade.reason) return false;

    const car = gameState.car;
    const development = { ...car.development, [component]: upgrade.level + 1 };
    const session = gameState.setupSession;
    const nextSession = session && refreshSetupSession(session, { ...car, development });

    gameState.team.budget -= upgrade.price;
    car.development = development;
    gameState.setupSession = nextSession;
    return true;
}
