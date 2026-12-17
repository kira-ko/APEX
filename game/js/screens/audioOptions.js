import { audio } from "../core/audio.js";
import { t } from "../core/i18n.js";

export function attachAudioOptions() {
    const app = document.getElementById("app");
    document.querySelector(".audio-standalone")?.remove();
    if (!app || app.querySelector(".team-tools")) return;
    const panel = document.createElement("details");
    panel.className = "audio-standalone";
    panel.innerHTML = `<summary>${t("audio.title")}</summary><fieldset>
        <label><input data-setting="enabled" type="checkbox" ${audio.settings.enabled ? "checked" : ""}> ${t("audio.enabled")}</label>
        <label><input data-setting="musicEnabled" type="checkbox" ${audio.settings.musicEnabled ? "checked" : ""}> ${t("audio.musicEnabled")}</label>
        <label>${t("audio.music")} <input data-setting="music" type="range" min="0" max="1" step="0.005" value="${audio.settings.music}"></label>
        <label><input data-setting="effectsEnabled" type="checkbox" ${audio.settings.effectsEnabled ? "checked" : ""}> ${t("audio.effectsEnabled")}</label>
        <label>${t("audio.effects")} <input data-setting="effects" type="range" min="0" max="1" step="0.05" value="${audio.settings.effects}"></label>
        <p data-audio-warning hidden>${t("audio.unavailable")}</p></fieldset>`;
    panel.oninput = event => {
        const input = event.target;
        if (input.dataset.setting) audio.update({ [input.dataset.setting]: input.type === "checkbox" ? input.checked : Number(input.value) });
    };
    app.before(panel);
    const refresh = () => {
        panel.querySelector("[data-audio-warning]").hidden = audio.volumeControlAvailable;
        panel.querySelectorAll('input[type="range"]').forEach(input => input.disabled = !audio.volumeControlAvailable);
    };
    document.addEventListener("apex-audio-unavailable", refresh, { once: true });
    refresh();
}
