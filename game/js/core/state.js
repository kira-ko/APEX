import { buildStandings } from "../systems/championship.js";

export function createInitialState() {
    const teamName = "APEX Racing";
    return {
        saveVersion: 1,

        team: {
            name: teamName,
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
            completed: false,
            results: [],
            standings: buildStandings(teamName, [])
        },

        race: null,

        setupSession: null,

        tutorial: {}
    };
}

export const gameState = createInitialState();
