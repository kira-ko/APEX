import { asset } from "./teamShell.js";

export function circuitArt(track) {
    return asset("tracks/" + (track?.id === "circuit-02" ? "circuit-02" : "circuit-01") + ".webp");
}

export const postRaceArt = asset("environments/post-race.webp");

export function raceBackdrop(track) {
    return `style="--race-art:url('${track ? circuitArt(track) : postRaceArt}')"`;
}
