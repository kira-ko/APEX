export const TEAM_COLORS = Object.freeze({
    orange: "#F47C35", blue: "#639FE8", red: "#E64B50",
    teal: "#29B68D", violet: "#9875DF", yellow: "#E8C84A"
});
export const TEAM_NAME_LIMIT = 32;
export const validTeamName = name => typeof name === "string" && name === name.trim()
    && name.length > 0 && name.length <= TEAM_NAME_LIMIT
    && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name);
export const validTeamColor = color => typeof color === "string" &&
    (color.toUpperCase() === "#D7FF3F" || Object.values(TEAM_COLORS).includes(color.toUpperCase()));
export const teamPaletteKey = color => Object.keys(TEAM_COLORS)
    .find(key => TEAM_COLORS[key] === color?.toUpperCase()) ?? "orange";
