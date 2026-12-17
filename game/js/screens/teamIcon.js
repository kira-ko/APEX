const paths = {
    fuel: "M5 21V4h10v17 M5 10h10 M3 21h14 M15 14h2l2 5h2V9l-3-3",
    tyre: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
    clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 6v6l4 2",
    hq: "M3 11 12 3l9 8v9H3z M9 20v-6h6v6",
    garage: "M3 20V8l9-5 9 5v12z M6 20v-8h12v8 M6 16h12",
    season: "M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2",
    coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 7v10",
    trophy: "M8 4h8v6a4 4 0 0 1-8 0z M8 6H4v2a4 4 0 0 0 4 4 M16 6h4v2a4 4 0 0 1-4 4 M12 14v5 M8 20h8",
    rank: "M4 20v-6h5v6 M9 20V7h6v13 M15 20v-9h5v9 M3 20h18",
    tools: "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M15 10v4 M10 16v4",
    engine: "M4 9h4l3-3h6v4h4v8h-9l-3-3H4z M1 10v5 M1 12h3 M12 3h5",
    aerodynamics: "M3 7h18l-3 5H6z M9 12v5 M15 12v5 M6 18h12",
    suspension: "M5 6h14 M5 18h14 M7 6l10 4-10 4 10 4",
    signal: "M5 19v-3 M10 19v-6 M15 19v-10 M20 19V5"
};
export function teamIcon(name) {
    return `<svg class="team-icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]}"/></svg>`;
}
