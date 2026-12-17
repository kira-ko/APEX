import { t } from "../core/i18n.js";

export function guideDialog(host, steps, { onSkip, onFinish, finishLabel, revealTarget = false } = {}) {
    const panel = document.createElement("aside");
    panel.className = "guide-dialog";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t("engineer.title"));
    let target;
    let index = 0;
    function close() {
        target?.classList.remove("guide-highlight");
        panel.remove();
        if (target instanceof HTMLButtonElement) target.focus();
    }
    function show() {
        target?.classList.remove("guide-highlight");
        const [key, selector, values] = steps[index];
        target = host.querySelector(selector);
        target?.classList.add("guide-highlight");
        if (revealTarget) target?.scrollIntoView({ block: "nearest" });
        panel.innerHTML = `<strong><span aria-hidden="true">◉</span> ${t("engineer.title")}</strong>
            <p>${t("guide." + key, values)}</p><button data-next>${t(index === steps.length - 1 && finishLabel ? finishLabel : "common.continue")}</button>
            <button data-close>${t("engineer.close")}</button>`;
        panel.querySelector("[data-next]").onclick = () => {
            if (++index < steps.length) return show();
            close();
            onFinish?.();
        };
        panel.querySelector("[data-close]").onclick = () => { close(); onSkip?.(); };
        panel.querySelector("button").focus({preventScroll:true});
    }
    panel.onkeydown = event => { if (event.key === "Escape") panel.querySelector("[data-close]").click(); };
    host.append(panel);
    show();
}
