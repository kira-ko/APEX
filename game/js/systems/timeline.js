export function getProgressAtTime(history, time) {
    let elapsedTime = 0;

    for (const entry of history) {
        const lapEndTime =
            elapsedTime + entry.lapTime;

        if (time < lapEndTime) {
            const localProgress = Math.max(
                0,
                (time - elapsedTime) / entry.lapTime
            );

            return entry.lap - 1 + localProgress;
        }

        elapsedTime = lapEndTime;
    }

    return history.length;
}

export function getTimeAtProgress(history, progress) {
    if (progress <= 0) {
        return 0;
    }

    let elapsedTime = 0;

    for (const entry of history) {
        const lapStart = entry.lap - 1;
        const lapEnd = entry.lap;

        if (progress <= lapEnd) {
            const localProgress =
                progress - lapStart;

            return elapsedTime
                + entry.lapTime * localProgress;
        }

        elapsedTime += entry.lapTime;
    }

    return null;
}

export function getCarsAtTime(race, team, time) {
    const playerHistory = [
        ...race.actionHistory
    ];

    if (race.pendingResult !== null) {
        playerHistory.push({
            lap: race.lap,
            lapTime: race.pendingResult.result.lapTime
        });
    }

    const cars = [
        {
            id: "player",
            name: team.name,
            color: team.color,
            isPlayer: true,

            progress: getProgressAtTime(
                playerHistory,
                time
            )
        }
    ];

    for (const opponent of race.opponents) {
        cars.push({
            id: opponent.id,
            name: opponent.name,
            color: opponent.color,
            isPlayer: false,

            progress: getProgressAtTime(
                opponent.actionHistory,
                time
            )
        });
    }

    return cars;
}

