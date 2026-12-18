import { teamIcon } from "./teamIcon.js";
import { confirmAction } from "./confirmDialog.js";
import { asset, engineerPortrait, teamAccent, teamArt } from "./teamShell.js";
import { guideDialog } from "./guideDialog.js";
import { audio } from "../core/audio.js";
import { learning } from "../core/learning.js";
import { setupEvent } from "../systems/setupRadio.js";
import { seconds } from "./trainingFormat.js";
import { ANNEALING_SETTINGS } from "../optimization/annealing.js";
import { getLanguage } from "../core/i18n.js";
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

export function renderConfiguration(
    title,
    configuration,
    time,
    formatTime = value => value.toFixed(2) + " s"
) {

    return `

        <div class="setup-configuration">

            <p class="eyebrow">${title}</p>

            <strong class="setup-time">
                ${formatTime(time)}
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

export function renderHistory(session, limit = 5) {

    if (session.history.length === 0) {

        return `
            <p class="muted">
                ${t("setup.noHistory")}
            </p>
        `;
    }

    return session.history

        .slice(-limit)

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

const radios = new WeakMap();

export function renderSetup() {

    const app = document.getElementById("app");

    const session = openRoundSetup();
    if (!session) {
        navigateTo(gameState.race ? "race" : "garage");
        return;
    }

    const improvement = session.initialTime - session.bestTime;
    const radio = radios.get(session) ?? { seen: new Set(), message: setupEvent(session) };
    radios.set(session, radio);
    const configuration = gameState.car.configuration;
    const formatConfig = Object.values(configuration).map(value => value.toLocaleString(getLanguage(), {
        minimumFractionDigits: 1, maximumFractionDigits: 1
    })).join(" / ");
    autosave();

    app.innerHTML = `

        <section class="page-screen setup-screen learning-setup" style="--setup-art:url('${asset("environments/garage.webp")}')">

            <header class="strategy-header">

                <div>

                    <p class="eyebrow">
                        ${t("setup.subtitle")}
                    </p>

                    <h1>${t("setup.title")}</h1>
                    <img class="setup-car-art" src="${teamArt("car")}" alt="">
                    <p>${t("season.round")} ${session.round} · ${session.track.name}</p>

                </div>

                <button id="garage-return">

                    ${t("setup.return")}

                </button>

            </header>


            <p id="official-settings">${t("setup.installedConfiguration")} · ${formatConfig}</p>
            <p id="official-potential">${t("setup.baseline")} · ${seconds(session.initialTime)} ·
                ${t("setup.best")} · ${seconds(session.bestTime)} ·
                ${t("setup.improvement")} · ${seconds(improvement)}</p>
            <p>${t("setup.potentialNote")}</p>
            <aside id="setup-radio" style="--team-color:${teamAccent()}" aria-live="polite">${engineerPortrait()}<div><strong>${t("engineer.title")} <span class="setup-radio-signal" aria-hidden="true">${teamIcon("signal")}</span></strong> ·
                ${t(radio.message ? "setup.radio." + radio.message : "setup.radio.standingBy")}
                ${session.finalized ? `<p>${t("setup.radio.result", { seconds: seconds(improvement) })}</p>` : ""}</div></aside>
            ${session.finalized ? `<button id="ready-hq">${t("season.return")}</button>` : ""}

            <div class="strategy-metrics" id="setup-resources">

                <div>

                    <span class="muted">
                        ${t("setup.resources")}
                    </span>

                    <strong>
                        ${session.resources} / ${SETUP_SETTINGS.initialResources}
                    </strong>
                    <progress value="${session.resources}" max="${SETUP_SETTINGS.initialResources}" aria-label="${t("setup.resources")}"></progress>

                </div>

                <div>

                    <span class="muted">
                        ${t("setup.temperature")}
                    </span>

                    <strong>
                        ${session.temperature.toFixed(2)}
                    </strong>
                    <progress value="${session.temperature}" max="${ANNEALING_SETTINGS.initialTemperature}" aria-label="${t("setup.temperature")}"></progress>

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
            <button id="open-annealing-tutorial">${t("anneal.title")}</button>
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

            ${session.history.length ? `<section class="strategy-section"><p class="eyebrow">${t("setup.recentTrials")}</p>
                <div class="setup-recent">${session.history.slice(-3).reverse().map(entry => `<p>
                    #${entry.iteration} · ${Object.values(entry.candidate).map(value => value.toFixed(1)).join(" / ")}
                    · ${entry.candidateTime === null ? "—" : seconds(entry.candidateTime)}
                    · ${t("setup.probability")} ${(entry.probability * 100).toLocaleString(getLanguage(), { maximumFractionDigits: 1 })}%
                    · ${t(entry.accepted ? "setup.accepted" : "setup.rejected")}</p>`).join("")}</div></section>` : ""}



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

            <details class="strategy-section">
                <summary>${t("setup.history")}</summary>
                <p>${t("setup.iterations")} · ${session.iteration} · ${t("setup.unique")} · ${session.evaluations} ·
                    ${t("setup.worseCount")} · ${session.history.filter(entry => entry.accepted && entry.delta > 0).length} ·
                    ${t("setup.used")} · ${SETUP_SETTINGS.initialResources - session.resources}</p>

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

                    ${renderHistory(session, session.history.length)}

                </div>

            </details>

        </section>

    `;

    bindSetupControls(session, radio);
    document.getElementById("ready-hq")?.addEventListener("click", () => navigateTo("hq"));
    function takeControl() {
        if (learning.hasSeen("annealing", "officialHandoff") || session.finalized) return;
        learning.markSeen("annealing", "officialHandoff");
        guideDialog(app, [["setupMachine", "#official-settings"], ["setupPotential", "#official-potential"],
            ["setupResources", "#setup-resources"], ["setupTools", ".setup-actions"], ["setupHandoff", "#setup-radio"]]);
    }
    if (!session.finalized && !learning.hasSeen("annealing", "officialChoice")) {
        learning.markSeen("annealing", "officialChoice");
        guideDialog(app, [["setupChoice", "#open-annealing-tutorial"]], {
            finishLabel: "anneal.title",
            onFinish: () => navigateTo("annealingTutorial"),
            onSkip: takeControl
        });
    } else takeControl();
}

function bindSetupControls(session, radio) {
    function report(event) {
        if (!event || (event !== "newBest" && radio.seen.has(event))) return;
        radio.seen.add(event);
        radio.message = event;
    }

    for (const button of document.querySelectorAll(
        "[data-setup-action]"
    )) {

        button.addEventListener("click", function () {

            const action = button.dataset.setupAction;
            const before = { iteration: session.iteration, resources: session.resources,
                bestTime: session.bestTime, temperature: session.temperature };
            if (runSetupAction(session, action)) {
                audio.play("experiment");
                report(setupEvent(session, before, action));
                renderSetup();
            }
        });
    }

    document.getElementById("setup-finalize")
        .addEventListener("click", function () {

            confirmAction("install", () => {
                if (!finalizeSetup(session, gameState.car)) return;
                audio.play("confirm");
                report(setupEvent(session));
                renderSetup();
            });
        });

    document.getElementById("open-annealing-tutorial").onclick = () => navigateTo("annealingTutorial");
    document.getElementById("garage-return")
        .addEventListener("click", function () {

            navigateTo("garage");
        });
}

