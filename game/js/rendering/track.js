import { RACE_SETTINGS } from "../data/settings.js";
import { raceColor } from "./raceColors.js";
import {
    getCarsAtTime
} from "../systems/timeline.js";

const TRACK_POINTS = [
    { x: 180, y: 80 },
    { x: 420, y: 80 },
    { x: 550, y: 100 },
    { x: 620, y: 170 },
    { x: 600, y: 240 },
    { x: 490, y: 280 },
    { x: 440, y: 350 },
    { x: 300, y: 370 },
    { x: 220, y: 320 },
    { x: 100, y: 330 },
    { x: 60, y: 250 },
    { x: 100, y: 150 }
];

function createSmoothTrack(points) {
    const smoothPoints = [];

    const segments = 20;

    for (let i = 0; i < points.length; i++) {
        const p0 = points[
            (i - 1 + points.length) % points.length
        ];

        const p1 = points[i];

        const p2 = points[
            (i + 1) % points.length
        ];

        const p3 = points[
            (i + 2) % points.length
        ];

        for (let j = 0; j < segments; j++) {
            const t = j / segments;

            const t2 = t * t;
            const t3 = t2 * t;

            const x = 0.5 * (
                2 * p1.x
                + (-p0.x + p2.x) * t
                + (2 * p0.x - 5 * p1.x
                    + 4 * p2.x - p3.x) * t2
                + (-p0.x + 3 * p1.x
                    - 3 * p2.x + p3.x) * t3
            );

            const y = 0.5 * (
                2 * p1.y
                + (-p0.y + p2.y) * t
                + (2 * p0.y - 5 * p1.y
                    + 4 * p2.y - p3.y) * t2
                + (-p0.y + 3 * p1.y
                    - 3 * p2.y + p3.y) * t3
            );

            smoothPoints.push({ x, y });
        }
    }

    return smoothPoints;
}

const smoothTrack = createSmoothTrack(TRACK_POINTS);

const trackSegments = [];

let totalTrackLength = 0;

for (let i = 0; i < smoothTrack.length; i++) {
    const start = smoothTrack[i];

    const end = smoothTrack[
        (i + 1) % smoothTrack.length
    ];

    const length = Math.hypot(
        end.x - start.x,
        end.y - start.y
    );

    trackSegments.push({
        start: start,
        end: end,
        length: length,
        distance: totalTrackLength
    });

    totalTrackLength += length;
}

export function getTrackPosition(progress) {
    const normalizedProgress =
        ((progress % 1) + 1) % 1;

    const targetDistance =
        normalizedProgress * totalTrackLength;

    for (const segment of trackSegments) {
        const endDistance =
            segment.distance + segment.length;

        if (targetDistance < endDistance) {
            const localProgress =
                (targetDistance - segment.distance)
                / segment.length;

            return {
                x: segment.start.x
                    + (segment.end.x - segment.start.x)
                    * localProgress,

                y: segment.start.y
                    + (segment.end.y - segment.start.y)
                    * localProgress
            };
        }
    }

    return smoothTrack[0];
}

function drawTrackPath(context) {
    context.beginPath();

    context.moveTo(
        smoothTrack[0].x,
        smoothTrack[0].y
    );

    for (const point of smoothTrack) {
        context.lineTo(point.x, point.y);
    }

    context.closePath();
}

export function drawTrack(canvas, cars, playerColor) {
    const context = canvas.getContext("2d");

    context.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    context.save();

    const scale = Math.min(
        canvas.width / 680,
        canvas.height / 440
    );

    context.translate(
        (canvas.width - 680 * scale) / 2,
        (canvas.height - 440 * scale) / 2
    );

    context.scale(scale, scale);

    context.lineJoin = "round";
    context.lineCap = "round";

    // Track border

    drawTrackPath(context);

    context.lineWidth = 34;
    context.strokeStyle = "#505050";
    context.stroke();

    // Track surface

    drawTrackPath(context);

    context.lineWidth = 28;
    context.strokeStyle = "#242424";
    context.stroke();

    // Centre line

    drawTrackPath(context);

    context.setLineDash([5, 12]);
    context.lineWidth = 1;
    context.strokeStyle = "#444444";
    context.stroke();

    context.setLineDash([]);

    drawStartLine(context);

    const laneOffsets = [0, -10, 10, -5, 5, 13];

    cars.forEach(function (car, index) {
        drawCar(context, {
            ...car,
            color: playerColor ? raceColor(car.id, playerColor) : car.color,
            laneOffset: car.pit ? 31 : laneOffsets[index] || 0
        });
    });

    context.restore();
}

function drawStartLine(context) {
    const position = getTrackPosition(0);

    const next = getTrackPosition(0.005);

    const angle = Math.atan2(
        next.y - position.y,
        next.x - position.x
    );

    context.save();

    context.translate(position.x, position.y);
    context.rotate(angle);

    context.fillStyle = "#eeeeee";

    context.fillRect(-2, -14, 4, 28);

    context.restore();
}

function drawCar(context, car) {
    const position =
        getTrackPosition(car.progress);

    const nextPosition =
        getTrackPosition(car.progress + 0.001);

    const angle = Math.atan2(
        nextPosition.y - position.y,
        nextPosition.x - position.x
    );

    const laneOffset = car.laneOffset || 0;

    const x = position.x
        - Math.sin(angle) * laneOffset;

    const y = position.y
        + Math.cos(angle) * laneOffset;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    const length = car.isPlayer ? 13 : 10;
    context.fillStyle = car.color;
    context.strokeStyle = car.isPlayer ? "#F4F4F0" : "#141517";
    context.lineWidth = car.isPlayer ? 2 : 1.5;
    context.beginPath();
    context.moveTo(length, 0);
    context.lineTo(length - 5, -4);
    context.lineTo(-length, -6);
    context.lineTo(-length, 6);
    context.lineTo(length - 5, 4);
    context.closePath();
    context.fill();
    context.stroke();
    if (car.isPlayer) {
        context.fillStyle = "#141517";
        context.fillRect(-6, -2, 6, 4);
    }
    context.restore();
}

let playbackRate = 1;
export const getRacePlaybackRate = () => playbackRate;
export function setRacePlaybackRate(rate) {
    if (rate === 1 || rate === 2) playbackRate = rate;
}

let animationFrameId = null;

export function stopTrackAnimation() {
    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);

        animationFrameId = null;
    }
}

export function animateRaceLap(
    canvas,
    race,
    team,
    onComplete
) {
    stopTrackAnimation();

    if (race.pendingResult === null) {
        return;
    }

    const startRaceTime = race.totalTime;

    const endRaceTime =
        startRaceTime
        + race.pendingResult.result.lapTime;

    const duration = 4000;

    let previousTimestamp = performance.now();
    let elapsed = 0;
    const pending = race.pendingResult;
    const pitTime = pending.action.pitStop ? RACE_SETTINGS.pitStopTime : 0;

    function animate(timestamp) {
        if (!canvas.isConnected || race.pendingResult !== pending) {
            animationFrameId = null;
            return;
        }
        elapsed += Math.max(0, timestamp - previousTimestamp) * playbackRate;
        previousTimestamp = timestamp;

        const animationProgress = Math.min(
            1,
            Math.max(0, elapsed / duration)
        );

        const currentRaceTime =
            startRaceTime
            + (endRaceTime - startRaceTime)
            * animationProgress;

        const cars = getCarsAtTime(
            race,
            team,
            currentRaceTime
        );

        const localTime = currentRaceTime - startRaceTime;
        const inPit = pitTime > 0 && localTime < pitTime;
        canvas.parentElement.classList.toggle("pit-active", inPit);
        if (pitTime) {
            cars[0].pit = inPit;
            const drivingTime = pending.result.lapTime - pitTime;
            cars[0].progress = race.lap - 1 + Math.max(0, localTime - pitTime) / drivingTime;
        }
        drawTrack(canvas, cars, team.color);

        if (animationProgress < 1) {
            animationFrameId =
                requestAnimationFrame(animate);
        } else {
            animationFrameId = null;

            onComplete();
        }
    }

    animationFrameId =
        requestAnimationFrame(animate);
}