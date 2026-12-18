export const TRACKS = [
    {
        id: "circuit-01",
        name: "Circuit 01",

        laps: 8,
        baseLapTime: 86,
        highSpeedRatio: 0.55,
        preferredSuspension: 0.45,
        tyreWearFactor: 1.2
    },

    {
        id: "circuit-02",
        name: "Circuit 02",

        laps: 8,
        baseLapTime: 92,
        highSpeedRatio: 0.9,
        preferredSuspension: 0.3,
        tyreWearFactor: 1.4
    }
];

// Frozen conditions for existing tutorial experiments and version-1 saves.
export const LEGACY_CIRCUIT_02 = Object.freeze({ ...TRACKS[1], highSpeedRatio: 0.3, preferredSuspension: 0.75 });
