// Each price buys the next level. Level 1 has no modifiers.
export const DEVELOPMENT_SETTINGS = {
    engine: { prices: [6000, 8500], seconds: 0.5, fuelReduction: 0.04 },
    aerodynamics: { prices: [5500, 8000], cornerSeconds: 1 },
    suspension: { prices: [5000, 7500], seconds: 0.25, wearReduction: 0.06 }
};

// Prototype awards indexed by finishing position minus one.
export const CHAMPIONSHIP_SETTINGS = {
    awards: [
        { points: 10, prize: 5000 },
        { points: 8, prize: 4000 },
        { points: 6, prize: 3000 },
        { points: 4, prize: 2000 },
        { points: 2, prize: 1500 },
        { points: 1, prize: 1000 }
    ],
    dnfFunding: 500
};

export const RACE_SETTINGS = {
    initialFuel: 100,
    initialTyres: 100,
    pitStopTime: 20,

    tyreWearThreshold: 40,
    tyreWearPenalty: 0.3
};

export const DRIVING_MODES = {
    ATTACK: {
        timeModifier: -5,
        fuelConsumption: 14,
        tyreWear: 18
    },

    BALANCED: {
        timeModifier: 0,
        fuelConsumption: 10,
        tyreWear: 11
    },

    SAVE: {
        timeModifier: 6,
        fuelConsumption: 6,
        tyreWear: 6
    }
};
