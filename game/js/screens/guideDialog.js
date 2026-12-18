import { engineerPortrait, teamAccent } from "./teamShell.js";
import { t } from "../core/i18n.js";
import { audio } from "../core/audio.js";

let activeGuide;
export function guideDialog(host, steps, { onSkip, onFinish, finishLabel, revealTarget = false } = {}) {
    activeGuide?.();
    const panel = document.createElement("aside");
    panel.className = "guide-dialog engineer-guide";
    panel.style.setProperty("--team-color", teamAccent());
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t("engineer.title"));
    let target;
    let index = 0;
    let closing = false;
    function clearHighlight() {
        target?.classList.remove("guide-highlight");
        target?.style.removeProperty("--guide-accent");
    }
    function close() {
        if (closing) return;
        closing = true;
        audio.closeRadio(panel);
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", position, true);
        window.visualViewport?.removeEventListener("resize", position);
        window.visualViewport?.removeEventListener("scroll", position);
        if (activeGuide === close) activeGuide = null;
        clearHighlight();
        panel.remove();
        if (target instanceof HTMLButtonElement) target.focus({ preventScroll: true });
    }
    const compact = matchMedia("(max-width: 760px), (orientation: landscape) and (max-height: 500px)");
    function visibleBounds() {
        const viewport = window.visualViewport;
        const offset = viewport?.offsetTop ?? 0;
        const style = getComputedStyle(panel);
        const insetTop = parseFloat(style.getPropertyValue("--guide-safe-top")) || 0;
        const insetBottom = parseFloat(style.getPropertyValue("--guide-safe-bottom")) || 0;
        let top = offset + Math.max(8, insetTop);
        let bottom = offset + (viewport?.height ?? window.innerHeight) - Math.max(8, insetBottom);
        const shell = host.querySelector(".team-shell");
        const bar = shell?.querySelector(".team-bar")?.getBoundingClientRect();
        const nav = shell?.querySelector(".team-nav")?.getBoundingClientRect();
        if (bar && bar.top <= top && bar.bottom > top) top = bar.bottom + 8;
        if (nav && nav.bottom >= bottom && nav.top < bottom) bottom = nav.top - 8;
        return { top, bottom };
    }
    function position() {
        if (!panel.isConnected) { close(); return; }
        if (!compact.matches) { panel.classList.remove("guide-positioned"); return; }
        const { top, bottom } = visibleBounds();
        const action = target?.matches("button, a, input") ? target : target?.querySelector("button:not(:disabled), a, input") ?? target;
        const rect = action?.getBoundingClientRect();
        const overlaps = rect && rect.bottom > top && rect.top < bottom;
        const above = overlaps ? Math.max(0, rect.top - top - 8) : 0;
        const below = overlaps ? Math.max(0, bottom - rect.bottom - 8) : bottom - top;
        const placeAbove = above > below;
        const space = Math.max(0, placeAbove ? above : below);
        const height = Math.min(panel.scrollHeight + 2, space, (bottom - top) * .55);
        panel.classList.add("guide-positioned");
        panel.style.setProperty("--guide-height", Math.max(0, height) + "px");
        panel.style.setProperty("--guide-top", (placeAbove ? top : bottom - height) + "px");
    }
    function show() {
        clearHighlight();
        const [key, selector, values] = steps[index];
        panel.classList.toggle("guide-spotlight", ["hqRole", "garageDevelopment"].includes(key));
        target = host.querySelector(selector);
        target?.classList.add("guide-highlight");
        target?.style.setProperty("--guide-accent", teamAccent());
        if (target && (revealTarget || compact.matches)) {
            const rect = target.getBoundingClientRect();
            const { top, bottom } = visibleBounds();
            if (revealTarget || rect.top < top || rect.bottom > bottom) target.scrollIntoView({ block: compact.matches ? "center" : "nearest" });
        }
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
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    show();
    return panel;
}
