
// Canvas setup

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Road settings

const ROAD_LEFT = 30;
const ROAD_WIDTH = 300;
const LANE_WIDTH = ROAD_WIDTH / 3;

// Game state

let isRunning = false;
let speed = 240;
let roadOffset = 0;
let lastTime = 0;

let enemies = [];
let score = 0;
let bestScore = Number(localStorage.getItem("overdriveBest")) || 0;
let spawnTimer = 0;

const MAX_SPEED = 650;

const enemyColors = [
    "#E4D9BD",
    "#7893B8",
    "#B3B7AE",
    "#D9A441"
];

// Interface elements

const overlay = document.getElementById("game-overlay");
const startButton = document.getElementById("start-button");
const leftButton = document.getElementById("left-button");
const rightButton = document.getElementById("right-button");

const scoreElement = document.getElementById("score");
const bestScoreElement = document.getElementById("best-score");

const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");

// Player settings

const player = {
    lane: 1,
    y: HEIGHT - 90,
    width: 40,
    height: 64,
    color: "#E6533F"
};

// Calculate the center of a lane

function getLaneX(lane) {
    return ROAD_LEFT + LANE_WIDTH * lane + LANE_WIDTH / 2;
}

// Draw the road


function drawRoad() {
    ctx.fillStyle = "#242629";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = "#34363A";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT);

    // Moving lane markings

    ctx.strokeStyle = "#92969D";
    ctx.lineWidth = 2;
    ctx.setLineDash([20, 20]);
    ctx.lineDashOffset = -roadOffset;

    for (let i = 1; i < 3; i++) {
        const x = ROAD_LEFT + LANE_WIDTH * i;

        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, HEIGHT);
        ctx.stroke();
    }

    ctx.setLineDash([]);

    // Moving road borders

    for (let y = -40; y < HEIGHT; y += 20) {
        ctx.fillStyle = y % 40 === 0
            ? "#E6533F"
            : "#F1EDE3";

        ctx.fillRect(
            ROAD_LEFT - 8,
            y + roadOffset,
            8,
            20
        );

        ctx.fillRect(
            ROAD_LEFT + ROAD_WIDTH,
            y + roadOffset,
            8,
            20
        );
    }
}


// Draw a racing car

function drawCar(x, y, color) {
    ctx.save();
    ctx.translate(x, y);

    // Wheels

    ctx.fillStyle = "#101113";

    ctx.fillRect(-20, -23, 10, 18);
    ctx.fillRect(10, -23, 10, 18);

    ctx.fillRect(-20, 12, 10, 20);
    ctx.fillRect(10, 12, 10, 20);

    // Car body

    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.moveTo(-5, -32);
    ctx.lineTo(5, -32);
    ctx.lineTo(9, -10);
    ctx.lineTo(14, 5);
    ctx.lineTo(10, 30);
    ctx.lineTo(-10, 30);
    ctx.lineTo(-14, 5);
    ctx.lineTo(-9, -10);
    ctx.closePath();
    ctx.fill();

    // Front and rear wings

    ctx.fillRect(-18, -30, 36, 6);
    ctx.fillRect(-19, 26, 38, 6);

    // Cockpit

    ctx.fillStyle = "#151618";

    ctx.beginPath();
    ctx.ellipse(0, 3, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// Player movement

function moveLeft() {
    if (!isRunning) {
        return;
    }

    if (player.lane > 0) {
        player.lane--;
    }
}

function moveRight() {
    if (!isRunning) {
        return;
    }

    if (player.lane < 2) {
        player.lane++;
    }
}

// Keyboard controls

document.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveLeft();
    }

    if (event.key === "ArrowRight") {
        event.preventDefault();
        moveRight();
    }
});

// Button controls

leftButton.addEventListener("click", moveLeft);
rightButton.addEventListener("click", moveRight);

// Collision detection

function checkCollision(enemy) {
    const sameLane = player.lane === enemy.lane;

    const distance = Math.abs(player.y - enemy.y);

    const collisionDistance =
        (player.height + enemy.height) / 2;

    return sameLane && distance < collisionDistance;
}


// Update the scoreboard

function updateScore() {
    scoreElement.textContent =
        String(score).padStart(3, "0");

    bestScoreElement.textContent =
        String(bestScore).padStart(3, "0");
}

// Finish the game

function gameOver() {
    isRunning = false;

    if (score > bestScore) {
        bestScore = score;

        localStorage.setItem(
            "overdriveBest",
            bestScore
        );
    }

    updateScore();

    overlayTitle.textContent = "RACE OVER.";

    overlayText.textContent =
        "You overtook " + score + " cars. Best: " + bestScore;

    startButton.textContent = "RACE AGAIN";

    overlay.classList.remove("hidden");
}

// Update game state


function update(deltaTime) {
    // Increase difficulty

    speed = Math.min(
        speed + 8 * deltaTime,
        MAX_SPEED
    );

    // Move the road

    roadOffset += speed * deltaTime;
    roadOffset %= 40;

    // Spawn opponents

    spawnTimer += deltaTime;

    const spawnInterval = Math.max(
        0.65,
        1.4 - (speed - 240) / 600
    );

    if (spawnTimer >= spawnInterval) {
        spawnEnemy();
        spawnTimer = 0;
    }

    // Move opponents

    for (const enemy of enemies) {
        enemy.y += speed * deltaTime;

        if (checkCollision(enemy)) {
            gameOver();
            return;
        }
    }

    // Count overtaken opponents

    for (let i = enemies.length - 1; i >= 0; i--) {
        if (enemies[i].y > HEIGHT + 40) {
            enemies.splice(i, 1);

            score++;
            updateScore();
        }
    }
}


// Game loop

function gameLoop(currentTime) {
    if (!isRunning) {
        return;
    }

    const deltaTime = Math.min(
        (currentTime - lastTime) / 1000,
        0.05
    );

    lastTime = currentTime;

    update(deltaTime);
    draw();

    if (isRunning) {
        requestAnimationFrame(gameLoop);
    }
}

// Start game


function startGame() {
    if (isRunning) {
        return;
    }

    player.lane = 1;

    enemies = [];
    score = 0;
    spawnTimer = 0;

    roadOffset = 0;
    speed = 240;

    updateScore();

    isRunning = true;

    overlay.classList.add("hidden");

    lastTime = performance.now();

    requestAnimationFrame(gameLoop);
}

// Create an opponent

function spawnEnemy() {
    const lane = Math.floor(Math.random() * 3);

    const colorIndex = Math.floor(
        Math.random() * enemyColors.length
    );

    const enemy = {
        lane: lane,
        y: -40,
        width: 40,
        height: 64,
        color: enemyColors[colorIndex]
    };

    enemies.push(enemy);
}

function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    drawRoad();

    for (const enemy of enemies) {
        drawCar(
            getLaneX(enemy.lane),
            enemy.y,
            enemy.color
        );
    }

    drawCar(
        getLaneX(player.lane),
        player.y,
        player.color
    );
}

startButton.addEventListener("click", startGame);

// Initial render

updateScore();
draw();
