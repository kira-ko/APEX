import { navigateTo } from "../core/router.js";

import {
    t,
    getLanguage,
    setLanguage
} from "../core/i18n.js";

export function renderMenu() {

    const app = document.getElementById("app");

    const language = getLanguage();

    app.innerHTML = `

        <section class="start-screen">

            <div class="language-switch">

                <button
                    data-language="ru"
                    class="${language === "ru" ? "selected" : ""}"
                    aria-pressed="${language === "ru"}"
                >
                    RU
                </button>

                <button
                    data-language="en"
                    class="${language === "en" ? "selected" : ""}"
                    aria-pressed="${language === "en"}"
                >
                    EN
                </button>

            </div>

            <p class="eyebrow">
                ${t("menu.subtitle")}
            </p>

            <h1>APEX</h1>

            <button id="start-button" class="primary-button">

                ${t("menu.start")}

            </button>

            <p class="muted">

                ${t("menu.build")}

            </p>

        </section>

    `;

    document.getElementById("start-button")
        .addEventListener("click", function () {

            navigateTo("hq");
        });

    for (const button of app.querySelectorAll("[data-language]")) {

        button.addEventListener("click", function () {

            setLanguage(button.dataset.language);

            renderMenu();
        });
    }
}