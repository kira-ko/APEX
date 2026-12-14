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