import { teamIcon } from "./teamIcon.js";
import { engineerPortrait } from "./teamShell.js";
import { t } from "../core/i18n.js";
import { audio } from "../core/audio.js";
import { gameState } from "../core/state.js";

function formatMessage({ id, detail, values }) {
    const explanation = t("engineer." + id);
    if (!detail) return explanation;
    const facts = t("engineer." + detail, values);
    return facts + " " + explanation;
}

// Reuse the same engineer instance across renders of a single session.
export function renderEngineer(host, engineer) {
    host.replaceChildren();
    if (!engineer.available()) return;
    const message = engineer.current();
    const forecast = engineer.forecast?.();
    if (forecast) {
        const line = document.createElement("p");
        line.className = "engineer-forecast";
        line.textContent = t("engineer." + forecast.key, forecast.values);
        if (host.previousElementSibling?.matches(".engineer-forecast")) host.previousElementSibling.remove();
        host.before(line);
    }
    if (message) {
        const fresh = host.isConnected && !engineer.reviewing() && engineer.shown(message);
        const color = /^#[0-9a-f]{6}$/i.test(gameState.team.color) ? gameState.team.color : "#F47C35";
        host.style.setProperty("--team-color", color);
        host.classList.toggle("radio-new", !!fresh);
        const heading = document.createElement("strong");
        heading.className = "eyebrow engineer-radio";
        heading.textContent = t(engineer.reviewing() ? "engineer.history" : "radio.title");
        heading.insertAdjacentHTML("afterbegin", engineerPortrait());
        heading.insertAdjacentHTML("beforeend", teamIcon("signal") + '<span class="radio-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>');
        const text = document.createElement("p");
        text.setAttribute("role", "status");
        text.textContent = formatMessage(message);
        const close = document.createElement("button");
        close.type = "button";
        close.textContent = t("engineer.close");
        close.onclick = () => {
            if (!engineer.reviewing()) audio.closeRadio(engineer);
            engineer.dismiss();
            renderEngineer(host, engineer);
        };
        host.append(heading, text, close);
        if (fresh) audio.openRadio(engineer, host);
        else audio.bindRadio(engineer, host);
    }

    const history = engineer.history();
    if (!history.length) return;
    const list = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = t("engineer.history");
    list.append(summary);
    for (const id of history) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = t("engineer.topic." + id);
        button.onclick = () => {
            if (engineer.reopen(id)) renderEngineer(host, engineer);
        };
        list.append(button);
    }
    host.append(list);
}
