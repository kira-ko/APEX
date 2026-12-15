import {
    RACE_SETTINGS,
    DEVELOPMENT_SETTINGS,
    DRIVING_MODES
} from "../data/settings.js";

export function calculateConfigurationGain(configuration, track) {
    const { p, a, h } = configuration;

    const r = track.highSpeedRatio;
    const h0 = track.preferredSuspension;

    const baseGain =
        8 * r * p
        + 6 * (1 - r) * a
        - 3 * r * a
        - 4 * (h - h0) ** 2;

    const bonus1 = 4 * Math.exp(-(
        (p - 0.8) ** 2 / 0.035
        + (a - 0.2) ** 2 / 0.045
        + (h - 0.3) ** 2 / 0.05
    ));

    const bonus2 = 5 * Math.exp(-(
        (p - 0.55) ** 2 / 0.05
        + (a - 0.85) ** 2 / 0.035
        + (h - 0.65) ** 2 / 0.05
    ));

    return baseGain + bonus1 + bonus2;
}

export function calculateFuelConsumption(configuration, mode, development) {
    const baseConsumption = DRIVING_MODES[mode].fuelConsumption;

    const consumption =
        baseConsumption * (0.8 + 0.4 * configuration.p)
        * (1 - ((development?.engine ?? 1) - 1) * DEVELOPMENT_SETTINGS.engine.fuelReduction);

    return Math.ceil(consumption - 1e-9);
}

export function calculateTyreWear(configuration, track, mode, development) {
    const { a, h } = configuration;

    const baseWear = DRIVING_MODES[mode].tyreWear;

    const suspensionDifference =
        h - track.preferredSuspension;

    const wear =
        track.tyreWearFactor
        * baseWear
        * (1 + suspensionDifference ** 2)
        * (1.15 - 0.3 * a)
        * (1 - ((development?.suspension ?? 1) - 1) * DEVELOPMENT_SETTINGS.suspension.wearReduction);

    return Math.ceil(wear - 1e-9);
}

export function calculateTyrePenalty(tyres) {
    const threshold = RACE_SETTINGS.tyreWearThreshold;

    return RACE_SETTINGS.tyreWearPenalty
        * Math.max(0, threshold - tyres);
}

export function calculateLapTime(
    configuration,
    track,
    mode,
    tyres,
    pitStop,
    development
) {
    const configurationGain =
        calculateConfigurationGain(configuration, track);

    const modeModifier = DRIVING_MODES[mode].timeModifier;

    const tyrePenalty = calculateTyrePenalty(tyres);

    const pitPenalty = pitStop
        ? RACE_SETTINGS.pitStopTime
        : 0;

    const developmentGain =
        ((development?.engine ?? 1) - 1) * DEVELOPMENT_SETTINGS.engine.seconds
        + ((development?.aerodynamics ?? 1) - 1)
            * DEVELOPMENT_SETTINGS.aerodynamics.cornerSeconds * (1 - track.highSpeedRatio)
        + ((development?.suspension ?? 1) - 1) * DEVELOPMENT_SETTINGS.suspension.seconds;

    return track.baseLapTime
        - developmentGain
        - configurationGain
        + modeModifier
        + tyrePenalty
        + pitPenalty;
}

export function simulateLap(state, action, car, track) {
    const configuration = car.configuration;

    const mode = action.mode;
    const pitStop = action.pitStop;

    if (!Object.hasOwn(DRIVING_MODES, mode)
        || typeof pitStop !== "boolean") {
        return {
            valid: false,
            reason: "INVALID_ACTION"
        };
    }

    if (state.lap > track.laps) {
        return {
            valid: false,
            reason: "RACE_FINISHED"
        };
    }

    const startingTyres = pitStop
        ? RACE_SETTINGS.initialTyres
        : state.tyres;

    const fuelConsumption =
        calculateFuelConsumption(configuration, mode, car.development);

    const tyreWear =
        calculateTyreWear(configuration, track, mode, car.development);

    if (state.fuel < fuelConsumption) {
        return {
            valid: false,
            reason: "INSUFFICIENT_FUEL"
        };
    }

    if (startingTyres < tyreWear) {
        return {
            valid: false,
            reason: "INSUFFICIENT_TYRES"
        };
    }

    const lapTime = calculateLapTime(
        configuration,
        track,
        mode,
        startingTyres,
        pitStop,
        car.development
    );

    const nextState = {
        lap: state.lap + 1,
        fuel: state.fuel - fuelConsumption,
        tyres: startingTyres - tyreWear
    };

    return {
        valid: true,
        lapTime: lapTime,
        fuelConsumption: fuelConsumption,
        tyreWear: tyreWear,
        pitStop: pitStop,
        nextState: nextState
    };
}

