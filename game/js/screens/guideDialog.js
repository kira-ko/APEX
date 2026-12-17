import { engineerPortrait } from "./teamShell.js";
import { t } from "../core/i18n.js";
import { audio } from "../core/audio.js";
import { gameState } from "../core/state.js";

let activeGuide;
export function guideDialog(host, steps, { onSkip, onFinish, finishLabel, revealTarget = false } = {}) {
    activeGuide?.();
    const panel = document.createElement("aside");
    panel.className = "guide-dialog engineer-guide";
    panel.style.setProperty("--team-color", /^#[0-9a-f]{6}$/i.test(gameState.team.color) ? gameState.team.color : "#F47C35");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t("engineer.title"));
    let target;
    let index = 0;
    function close() {
        audio.closeRadio(panel);
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", position, true);
        if (activeGuide === close) activeGuide = null;
        target?.classList.remove("guide-highlight");
        panel.remove();
        if (target instanceof HTMLButtonElement) target.focus();
    }
    function position() {
        if (!matchMedia("(max-width: 760px)").matches || !target) { panel.classList.remove("guide-top"); return; }
        const rect = target.getBoundingClientRect();
        const height = window.visualViewport?.height ?? window.innerHeight;
        panel.classList.toggle("guide-top", rect.top < height && rect.bottom > height * 0.58);
    }
    function show() {
        target?.classList.remove("guide-highlight");
        const [key, selector, values] = steps[index];
        panel.classList.toggle("guide-spotlight", ["hqRole", "garageDevelopment"].includes(key));
        target = host.querySelector(selector);
        target?.classList.add("guide-highlight");
        if (revealTarget) target?.scrollIntoView({ block: "nearest" });
        panel.innerHTML = `<strong>${engineerPortrait()} ${t("engineer.title")} <span class="radio-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span></strong>
            <p>${t("guide." + key, values)}</p><button data-next>${t(index === steps.length - 1 && finishLabel ? finishLabel : "common.continue")}</button>
            <button data-close>${t("engineer.close")}</button>`;
        panel.querySelector("[data-next]").onclick = () => {
            if (++index < steps.length) return show();
            close();
            onFinish?.();
        };
        panel.querySelector("[data-close]").onclick = () => { close(); onSkip?.(); };
        panel.querySelector("button").focus({preventScroll:true});
        position();
    }
    panel.onkeydown = event => { if (event.key === "Escape") panel.querySelector("[data-close]").click(); };
    const teamContent = host.querySelector(".team-content, .weekend-race, .learning-setup");
    (teamContent ?? host).append(panel);
    audio.openRadio(panel, panel);
    activeGuide = close;
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    show();
    return panel;
}
