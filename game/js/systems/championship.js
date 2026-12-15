import { CHAMPIONSHIP_SETTINGS, DEVELOPMENT_SETTINGS } from "../data/settings.js";
import { OPPONENT_TEAMS } from "../data/teams.js";

export function getAward(position, status) {
    if (status === "DNF") {
        return { points: 0, prize: 0, funding: CHAMPIONSHIP_SETTINGS.dnfFunding };
    }

    const award = CHAMPIONSHIP_SETTINGS.awards[position - 1];
    if (status !== "FINISHED" || !award) {
        throw new Error("Invalid championship result");
    }
    return { ...award, funding: 0 };
}

function compareResults(a, b) {
    if (a.points !== b.points) return b.points - a.points;
    for (let i = 0; i < a.finishes.length; i++) {
        const difference = b.finishes[i] - a.finishes[i];
        if (difference) return difference;
    }
    return 0;
}

export function buildStandings(playerName, results) {
    const teams = [{ id: "player", name: playerName }, ...OPPONENT_TEAMS];
    const rows = teams.map(({ id, name }) => ({
        id, name, points: 0, finishes: Array(teams.length).fill(0)
    }));
    const byId = new Map(rows.map(row => [row.id, row]));

    for (const result of results) {
        for (const entry of result.classification) {
            const row = byId.get(entry.id);
            row.points += entry.points;
            if (entry.status === "FINISHED") row.finishes[entry.position - 1]++;
        }
    }

    // Stable roster order for exact ties, with a shared sporting rank.
    rows.sort(compareResults);
    rows.forEach((row, index) => {
        const previous = rows[index - 1];
        row.rank = previous && compareResults(previous, row) === 0
            ? previous.rank : index + 1;
    });
    return rows;
}

// Derived only from the completed season. Viewing results never pays awards.
export function getSeasonSummary({ season, car }) {
    if (!season.completed) return null;
    const { standings, results } = season;
    const player = standings.find(row => row.id === "player");
    const champions = standings.filter(row => row.rank === 1).map(row => row.name);
    const best = player.finishes.findIndex(count => count > 0);
    const spent = Object.entries(DEVELOPMENT_SETTINGS).reduce((total, [key, settings]) =>
        total + settings.prices.slice(0, car.development[key] - 1)
            .reduce((sum, price) => sum + price, 0), 0);

    return {
        champions,
        rank: player.rank,
        tied: standings.some(row => row !== player && row.rank === player.rank),
        points: player.points,
        wins: player.finishes[0],
        podiums: player.finishes.slice(0, 3).reduce((sum, count) => sum + count, 0),
        bestFinish: best === -1 ? null : best + 1,
        dnfs: results.filter(result => result.status === "DNF").length,
        prize: results.reduce((sum, result) => sum + result.prize, 0),
        funding: results.reduce((sum, result) => sum + result.funding, 0),
        spent
    };
}
