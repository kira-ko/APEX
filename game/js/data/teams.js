export const OPPONENT_TEAMS = [
    {
        id: "vortex",
        name: "VORTEX",
        color: "#ff4545",

        configuration: {
            p: 0.6,
            a: 0.85,
            h: 0.65
        },

        strategy: "AGGRESSIVE"
    },

    {
        id: "velocity",
        name: "VELOCITY",
        color: "#47baff",

        configuration: {
            p: 0.5,
            a: 0.9,
            h: 0.6
        },

        strategy: "BALANCED"
    },

    {
        id: "aurora",
        name: "AURORA",
        color: "#a780ff",

        configuration: {
            p: 0.55,
            a: 0.8,
            h: 0.65
        },

        strategy: "LATE_ATTACK"
    },

    {
        id: "forge",
        name: "FORGE",
        color: "#ff9b45",

        configuration: {
            p: 0.8,
            a: 0.2,
            h: 0.3
        },

        strategy: "EARLY_ATTACK"
    },

    {
        id: "nova",
        name: "NOVA",
        color: "#eeeeee",

        configuration: {
            p: 0.4,
            a: 0.65,
            h: 0.5
        },

        strategy: "CONSERVATIVE"
    }
];

// Profiles are keyed by track and model parameters so a restored legacy race
// continues with its original competitors rather than today's round profile.
export const OPPONENT_TRACK_PROFILES = Object.freeze({
    "circuit-02": {
        matches: { highSpeedRatio: 0.9, preferredSuspension: 0.3 },
        teams: {
            vortex: { configuration: { p: 0.8, a: 0.25, h: 0.35 }, development: { engine: 2, aerodynamics: 1, suspension: 2 } },
            aurora: { configuration: { p: 0.8, a: 0.1, h: 0.3 }, development: { engine: 2, aerodynamics: 1, suspension: 2 } }
        }
    }
});
export const LEGACY_V073_OPPONENTS = Object.freeze({
    vortex: { configuration: { p: 0.8, a: 0.2, h: 0.3 }, development: { engine: 2, aerodynamics: 1, suspension: 2 } },
    aurora: { configuration: { p: 0.8, a: 0.2, h: 0.3 }, development: { engine: 2, aerodynamics: 1, suspension: 2 } }
});
