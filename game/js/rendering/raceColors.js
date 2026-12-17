import { OPPONENT_TEAMS } from "../data/teams.js";

const alternatives = ["#F5F5F5", "#FFDC67", "#5AE1BD", "#C578E7", "#78A9FF", "#FF688C", "#83944A", "#C27F54"];
const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2), 16));
const distance = (a,b) => Math.hypot(...rgb(a).map((v,i) => v - rgb(b)[i]));
const cache = new Map();

export function raceColor(id, playerColor) {
    if (id === "player") return playerColor;
    if (!cache.has(playerColor)) {
        const used = [playerColor];
        const assigned = new Map();
        for (const opponent of OPPONENT_TEAMS) {
            const contrast = color => Math.min(...used.map(other => distance(color, other)));
            const fallback = [...alternatives].sort((a,b) => contrast(b) - contrast(a))[0];
            const color = contrast(opponent.color) >= 70 ? opponent.color : fallback;
            used.push(color);
            assigned.set(opponent.id, color);
        }
        cache.set(playerColor, assigned);
    }
    return cache.get(playerColor).get(id) ?? "#9297A0";
}
