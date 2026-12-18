import { t } from "../core/i18n.js";

export function confirmAction(action, onConfirm) {
    if (document.querySelector("#apex-confirm")) return;
    const opener = document.activeElement;
    const screen = document.querySelector("#app")?.firstElementChild;
    const dialog = document.createElement("dialog");
    dialog.id = "apex-confirm";
    dialog.className = "apex-confirm";
    dialog.setAttribute("aria-labelledby", "apex-confirm-title");
    dialog.setAttribute("aria-describedby", "apex-confirm-body");
    dialog.innerHTML = `<h2 id="apex-confirm-title">${t("confirm." + action + "Title")}</h2>
        <p id="apex-confirm-body">${t("confirm." + action + "Body")}</p>
        <div class="confirm-actions">
            <button type="button" data-confirm-cancel autofocus>${t("confirm.cancel")}</button>
            <button type="button" class="primary-button" data-confirm-accept>${t("confirm." + action + "Action")}</button>
        </div>`;
    let settled = false;
    function finish(accepted) {
        if (settled) return;
        settled = true;
        dialog.close();
        dialog.remove();
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        if (accepted && screen?.isConnected) onConfirm();
    }
    dialog.querySelector("[data-confirm-cancel]").onclick = () => finish(false);
    dialog.querySelector("[data-confirm-accept]").onclick = () => finish(true);
    dialog.addEventListener("cancel", event => {
        event.preventDefault();
        finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
}
