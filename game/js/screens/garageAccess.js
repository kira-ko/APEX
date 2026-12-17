import { gameState } from "../core/state.js";
import { navigateTo } from "../core/router.js";
import { isPreparationLocked } from "../systems/progression.js";
import { guideDialog } from "./guideDialog.js";

export function bindGarageAccess(app) {
    app.querySelector("#garage-button").onclick = () => {
        if (!isPreparationLocked(gameState)) return navigateTo("garage");
        if (app.querySelector(".garage-access-dialog")) return;
        const previous = app.querySelector(".guide-dialog");
        const highlight = app.querySelector(".guide-highlight");
        if (previous) previous.hidden = true;
        highlight?.classList.remove("guide-highlight");
        function restore() {
            if (previous) {
                previous.hidden = false;
                previous.querySelector("[data-next]").focus({ preventScroll: true });
            }
            highlight?.classList.add("guide-highlight");
        }
        guideDialog(app, [["garageTooEarly", "#garage-button"]], { onFinish: restore, onSkip: restore });
        app.lastElementChild.classList.add("garage-access-dialog");
    };
}
