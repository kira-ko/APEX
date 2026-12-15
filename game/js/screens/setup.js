import { gameState } from "../core/state.js";
import { autosave } from "./saveNotice.js";

import { navigateTo } from "../core/router.js";

import { t } from "../core/i18n.js";

import {

    openRoundSetup,
    SETUP_SETTINGS,

    canRunSetupAction,

    runSetupAction,

    finalizeSetup,

    SETUP_ACTIONS

} from "../systems/setup.js";

function renderConfiguration(
    title,
    configuration,
    time
) {

    return `

        <div class="setup-configuration">

            <p class="eyebrow">${title}</p>

            <strong class="setup-time">
                ${time.toFixed(2)} s
            </strong>

            <div class="setup-parameter">

                <span>${t("setup.power")}</span>

                <progress
                    value="${configuration.p}"
                    max="1"
                ></progress>

                <span>
                    ${Math.round(configuration.p * 100)}%
                </span>

            </div>

            <div class="setup-parameter">

                <span>${t("setup.aero")}</span>

                <progress
                    value="${configuration.a}"
                    max="1"
                ></progress>

                <span>
                    ${Math.round(configuration.a * 100)}%
                </span>

            </div>

            <div class="setup-parameter">

                <span>${t("setup.suspension")}</span>

                <progress
                    value="${configuration.h}"
                    max="1"
                ></progress>

                <span>
                    ${Math.round(configuration.h * 100)}%
                </span>

            </div>

        </div>

    `;
}

function renderHistory(session) {

    if (session.history.length === 0) {

        return `
            <p class="muted">
                ${t("setup.noHistory")}
            </p>
        `;
    }

    return session.history

        .slice(-5)

        .reverse()

        .map(function (entry) {

            const configuration = entry.candidate;

            return `

                <div class="setup-history-row">

                    <span>
                        #${entry.iteration}
                    </span>

                    <span>
                        ${configuration.p.toFixed(1)} /
                        ${configuration.a.toFixed(1)} /
                        ${configuration.h.toFixed(1)}
                    </span>

                    <span>
                        ${entry.candidateTime !== null
                            ? entry.candidateTime.toFixed(2) + " s"
                            : "—"}
                    </span>

                    <span>
                        ${(entry.probability * 100).toFixed(1)}%
                    </span>

                    <strong class="${entry.accepted
                        ? "setup-accepted"
                        : "muted"}">

                        ${t(entry.accepted
                            ? "setup.accepted"
                            : "setup.rejected")}

                    </strong>

                </div>

            `;

        }).join("");
}

export function renderSetup() {

    const app = document.getElementById("app");

    const session = openRoundSetup();
    if (!session) {
        navigateTo(gameState.race ? "race" : "garage");
        return;
    }

    const improvement =
        session.initialTime - session.bestTime;
    autosave();

    app.innerHTML = `

        <section class="page-screen setup-screen">

            <header class="strategy-header">

                <div>

                    <p class="eyebrow">
                        ${t("setup.subtitle")}
                    </p>

                    <h1>${t("setup.title")}</h1>
                    <p>${t("season.round")} ${session.round} · ${session.track.name}</p>

                </div>

                <button id="garage-return">

                    ${t("setup.return")}

                </button>

            </header>


            <div class="strategy-metrics">

                <div>

                    <span class="muted">
                        ${t("setup.resources")}
                    </span>

                    <strong>
                        ${session.resources} / ${SETUP_SETTINGS.initialResources}
                    </strong>

                </div>

                <div>

                    <span class="muted">
                        ${t("setup.temperature")}
                    </span>

                    <strong>
                        ${session.temperature.toFixed(2)}
                    </strong>

                </div>

                <div>

                    <span class="muted">
                        ${t("setup.iterations")}
                    </span>

                    <strong>
                        ${session.iteration}
                    </strong>

                </div>

            </div>


            <p class="muted">${t("setup.roundQuota")}</p>
            ${!session.finalized && !canRunSetupAction(session, "EXPLORE")
                && !canRunSetupAction(session, "REFINE") && !canRunSetupAction(session, "REHEAT")
                ? `<p>${t("setup.noResources")}</p>` : ""}

            <div class="setup-comparison">

                ${renderConfiguration(

                    t("setup.current"),

                    session.currentConfiguration,

                    session.currentTime
                )}

                ${renderConfiguration(

                    t("setup.best"),

                    session.bestConfiguration,

                    session.bestTime
                )}

            </div>


            <p class="setup-improvement">

                ${t("setup.improvement")}:

                ${improvement.toFixed(2)} s

            </p>


            <div class="setup-actions">

                ${["EXPLORE", "REFINE", "REHEAT"]
                    .map(function (action) {

                        const key = action.toLowerCase();

                        return `

                            <div>

                                <button

                                    data-setup-action="${action}"

                                    ${canRunSetupAction(session, action)
                                        ? ""
                                        : "disabled"}

                                >

                                    ${t("setup." + key)}

                                    (${SETUP_ACTIONS[action].cost})

                                </button>

                                <p class="muted">

                                    ${t(
                                        "setup."
                                        + key
                                        + "Description"
                                    )}

                                </p>

                            </div>

                        `;

                    }).join("")}

            </div>

            <div class="setup-finalize">

                <button

                    id="setup-finalize"

                    class="primary-button"

                    ${session.finalized ? "disabled" : ""}

                >

                    ${t(session.finalized
                        ? "setup.finalized"
                        : "setup.finalize")}

                </button>

            </div>

            <div class="strategy-section">

                <p class="eyebrow">
                    ${t("setup.history")}
                </p>

                <div class="setup-history">

                    <div class="setup-history-row muted">

                        <span>#</span>

                        <span>
                            ${t("setup.candidate")}
                        </span>

                        <span>${t("setup.time")}</span>

                        <span>
                            ${t("setup.probability")}
                        </span>

                        <span></span>

                    </div>

                    ${renderHistory(session)}

                </div>

            </div>

        </section>

    `;

    bindSetupControls(session);
}

function bindSetupControls(session) {

    for (const button of document.querySelectorAll(
        "[data-setup-action]"
    )) {

        button.addEventListener("click", function () {

            runSetupAction(

                session,

                button.dataset.setupAction
            );

            renderSetup();
        });
    }

    document.getElementById("setup-finalize")
        .addEventListener("click", function () {

            const confirmed = window.confirm(
                t("setup.confirmFinalize")
            );

            if (!confirmed) {
                return;
            }

            const success = finalizeSetup(

                session,

                gameState.car
            );

            if (success) {

                renderSetup();
            }
        });

    document.getElementById("garage-return")
        .addEventListener("click", function () {

            navigateTo("garage");
        });
}

