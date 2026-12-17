// Saves without the marker retain the preparation access they had in v1.
export function isPreparationLocked(state) {
    return state.tutorial.preparationAfterGP1 === true && state.season.results.length === 0;
}

export function shouldIntroduceSeason(state) {
    return state.season.results.length === 0 && !state.race
        && state.tutorial.gp1InvitationPending && !state.tutorial.gp1InvitationSeen
        && !state.tutorial.seasonIntroSeen;
}
