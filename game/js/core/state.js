export function createInitialState() {
    return {
        saveVersion: 1,

        team: {
            name: "APEX Racing",
            color: "#d7ff3f",
            budget: 10000,
            points: 0
        },

        car: {
            development: {
                engine: 1,
                aerodynamics: 1,
                suspension: 1
            },

            configuration: {
                p: 0.5,
                a: 0.5,
                h: 0.5
            }
        },

        season: {
            currentRound: 1,
            results: [],
            standings: []
        },

        race: null,

        setupSession: null,

        tutorial: {}
    };
}

export const gameState = createInitialState();