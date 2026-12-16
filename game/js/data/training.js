// Pre-season testing is independent of the official calendar and player car.
export const TRAINING_SETTINGS = Object.freeze({
    track: Object.freeze({
        id: "pre-season-testing",
        nameKey: "training.title",
        laps: 5,
        baseLapTime: 86,
        highSpeedRatio: 0.55,
        preferredSuspension: 0.45,
        tyreWearFactor: 1.10
    }),
    car: Object.freeze({
        development: Object.freeze({ engine: 1, aerodynamics: 1, suspension: 1 }),
        configuration: Object.freeze({ p: 0.5, a: 0.5, h: 0.5 })
    }),
    initialFuel: 54,
    initialTyres: 73,
    targetTimeExclusive: 420
});
