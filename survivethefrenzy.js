// --- DOM Elements ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const uiLives = document.getElementById('val-lives');
const uiLevel = document.getElementById('val-level');
const uiLevelLabel = document.getElementById('val-level-label');
const uiArea = document.getElementById('val-area');
const btnPause = document.getElementById('btn-pause');
const controlsFooter = document.getElementById('controls-footer');
const dirArrow = document.getElementById('dir-arrow');

const overlays = {
    guide: document.getElementById('overlay-ball-guide'),
    menu: document.getElementById('overlay-menu'),
    pause: document.getElementById('overlay-pause'),
    gameover: document.getElementById('overlay-gameover'),
    levelcomplete: document.getElementById('overlay-levelcomplete')
};

// --- Game Constants & Variables ---
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 500;
const GOAL_PERCENTAGE = 75;
const MAX_LEVELS = 15;
const WALL_THICKNESS = 6;
const BALL_RADIUS = 7;

// Grid for accurate enclosed-area tracking when single walls break
const CELL_SIZE = 5;
const GRID_COLS = CANVAS_WIDTH / CELL_SIZE; // 160
const GRID_ROWS = CANVAS_HEIGHT / CELL_SIZE; // 100
let cellState = new Uint8Array(GRID_COLS * GRID_ROWS); // 0 = open, 1 = wall, 2 = cleared

let gameState = 'INIT'; // INIT, INTRO, TUTORIAL, GUIDE, MENU, TRANSITION, PLAYING, PAUSED, GAMEOVER, LEVELCOMPLETE, VICTORY
let theme = 'color';
let difficulty = 'medium';

let lives = 3;
let level = 1;
let totalCells = GRID_COLS * GRID_ROWS;
let clearedCells = 0;

let balls = [];
let builtWalls = []; // Independent destructible yellow internal walls
let activeWall = null;
let buildDirection = 'H';

let ballSpeed = 4;
let wallSpeed = 5;

let lastTime = 0;
let reqAnimationId;
let hasSeenGametime = false;

// Tutorial Variables (~17 seconds total)
let tutTime = 0;
let tutPhase = 0;
let tutText = "";
let fakeCursor = { x: -100, y: -100, dir: 'H' };
let tutorialFlash = 0;

const diffConfig = {
    easy: { bSpeed: 2.5, wSpeed: 9 },
    medium: { bSpeed: 4.5, wSpeed: 6 },
    hard: { bSpeed: 6.5, wSpeed: 3 }
};

// Ball type definitions
const BALL_TYPES = {
    red:    { color: '#ff2222', damage: 0 },   // Regular ball (cannot destroy internal walls)
    yellow: { color: '#ffeb3b', damage: 10 },  // -10% wall life per hit
    green:  { color: '#00e676', damage: 20 }   // -20% wall life per hit
};

// --- Classes ---
class Wall {
    constructor(x, y, dir, x1, y1, x2, y2) {
        this.x = x;
        this.y = y;
        this.dir = dir;
        // Exact bounding box of the completed wall segment
        this.x1 = x1;
        this.y1 = y1;
        this.x2 = x2;
        this.y2 = y2;
        this.len1 = 0;
        this.len2 = 0;
        this.done1 = false;
        this.done2 = false;
        this.health = 100;
        this.hitFlash = 0;
    }

    update(dt) {
        let step = wallSpeed * (dt / 16.6);

        if (!this.done1) this.len1 += step;
        if (!this.done2) this.len2 += step;

        if (this.dir === 'H') {
            if (this.x - this.len1 <= this.x1) { this.len1 = this.x - this.x1; this.done1 = true; }
            if (this.x + this.len2 >= this.x2) { this.len2 = this.x2 - this.x; this.done2 = true; }
        } else {
            if (this.y - this.len1 <= this.y1) { this.len1 = this.y - this.y1; this.done1 = true; }
            if (this.y + this.len2 >= this.y2) { this.len2 = this.y2 - this.y; this.done2 = true; }
        }

        if (this.done1 && this.done2) {
            finishWall(this);
        }
    }

    draw(ctx) {
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--wall-building-color').trim();
        if (this.dir === 'H') {
            ctx.fillRect(this.x - this.len1, this.y - WALL_THICKNESS / 2, this.len1 + this.len2, WALL_THICKNESS);
        } else {
            ctx.fillRect(this.x - WALL_THICKNESS / 2, this.y - this.len1, WALL_THICKNESS, this.len1 + this.len2);
        }
    }
}

class Ball {
    constructor(x, y, dx, dy, type = 'red') {
        this.x = x;
        this.y = y;
        this.dx = dx;
        this.dy = dy;
        this.type = type;
        this.radius = BALL_RADIUS;
        this.hitCooldown = 0;
    }

    update(dt) {
        if (this.hitCooldown > 0) this.hitCooldown -= dt;

        let stepX = this.dx * ballSpeed * (dt / 16.6);
        let stepY = this.dy * ballSpeed * (dt / 16.6);

        this.x += stepX;
        this.y += stepY;

        // Bounce off indestructible white outer borders
        if (this.x - this.radius < 0) {
            this.x = this.radius;
            this.dx = Math.abs(this.dx);
        } else if (this.x + this.radius > CANVAS_WIDTH) {
            this.x = CANVAS_WIDTH - this.radius;
            this.dx = -Math.abs(this.dx);
        }

        if (this.y - this.radius < 0) {
            this.y = this.radius;
            this.dy = Math.abs(this.dy);
        } else if (this.y + this.radius > CANVAS_HEIGHT) {
            this.y = CANVAS_HEIGHT - this.radius;
            this.dy = -Math.abs(this.dy);
        }

        // Bounce off each individual internal yellow wall independently
        for (let i = builtWalls.length - 1; i >= 0; i--) {
            const w = builtWalls[i];
            const closestX = Math.max(w.x1, Math.min(this.x, w.x2));
            const closestY = Math.max(w.y1, Math.min(this.y, w.y2));
            const distX = this.x - closestX;
            const distY = this.y - closestY;
            const distSq = distX * distX + distY * distY;

            if (distSq < this.radius * this.radius) {
                if (w.dir === 'H') {
                    if (this.y < (w.y1 + w.y2) / 2) {
                        this.y = w.y1 - this.radius;
                        this.dy = -Math.abs(this.dy);
                    } else {
                        this.y = w.y2 + this.radius;
                        this.dy = Math.abs(this.dy);
                    }
                } else {
                    if (this.x < (w.x1 + w.x2) / 2) {
                        this.x = w.x1 - this.radius;
                        this.dx = -Math.abs(this.dx);
                    } else {
                        this.x = w.x2 + this.radius;
                        this.dx = Math.abs(this.dx);
                    }
                }

                // Apply damage ONLY to the specific wall that was hit
                if (gameState === 'PLAYING' && this.hitCooldown <= 0) {
                    const dmg = BALL_TYPES[this.type].damage;
                    if (dmg > 0) {
                        this.hitCooldown = 80;
                        w.health -= dmg;
                        w.hitFlash = 1.0;

                        if (w.health <= 0) {
                            breakOnlyThisWall(i);
                            break;
                        }
                    }
                }
            }
        }
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = BALL_TYPES[this.type].color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.stroke();
        ctx.closePath();
    }
}

// --- Remove ONLY the broken wall, keeping all other perpendicular walls intact ---
function breakOnlyThisWall(wallIndex) {
    builtWalls.splice(wallIndex, 1);
    recomputeRegions();
    updateUI();
}

// --- Flood-fill grid to accurately compute cleared vs active rooms ---
function recomputeRegions() {
    cellState.fill(0);

    // 1. Mark all remaining internal walls on the grid
    for (const w of builtWalls) {
        const cStart = Math.max(0, Math.floor(w.x1 / CELL_SIZE));
        const cEnd = Math.min(GRID_COLS - 1, Math.floor((w.x2 - 0.1) / CELL_SIZE));
        const rStart = Math.max(0, Math.floor(w.y1 / CELL_SIZE));
        const rEnd = Math.min(GRID_ROWS - 1, Math.floor((w.y2 - 0.1) / CELL_SIZE));

        for (let r = rStart; r <= rEnd; r++) {
            const rowOffset = r * GRID_COLS;
            for (let c = cStart; c <= cEnd; c++) {
                cellState[rowOffset + c] = 1; // wall
            }
        }
    }

    // 2. Flood-fill from every ball to mark all reachable (active) cells
    const visited = new Uint8Array(GRID_COLS * GRID_ROWS);
    const queue = new Int32Array(GRID_COLS * GRID_ROWS);

    for (const b of balls) {
        const bc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(b.x / CELL_SIZE)));
        const br = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(b.y / CELL_SIZE)));
        const startIdx = br * GRID_COLS + bc;
        if (cellState[startIdx] === 1 || visited[startIdx]) continue;

        let head = 0, tail = 0;
        queue[tail++] = startIdx;
        visited[startIdx] = 1;

        while (head < tail) {
            const curr = queue[head++];
            const cr = Math.floor(curr / GRID_COLS);
            const cc = curr % GRID_COLS;

            if (cc > 0) {
                const n = curr - 1;
                if (!visited[n] && cellState[n] === 0) { visited[n] = 1; queue[tail++] = n; }
            }
            if (cc < GRID_COLS - 1) {
                const n = curr + 1;
                if (!visited[n] && cellState[n] === 0) { visited[n] = 1; queue[tail++] = n; }
            }
            if (cr > 0) {
                const n = curr - GRID_COLS;
                if (!visited[n] && cellState[n] === 0) { visited[n] = 1; queue[tail++] = n; }
            }
            if (cr < GRID_ROWS - 1) {
                const n = curr + GRID_COLS;
                if (!visited[n] && cellState[n] === 0) { visited[n] = 1; queue[tail++] = n; }
            }
        }
    }

    // 3. Any open cell NOT reachable by a ball is cleared (filled)
    let cleared = 0;
    for (let i = 0; i < cellState.length; i++) {
        if (cellState[i] === 0 && !visited[i]) {
            cellState[i] = 2; // cleared
            cleared++;
        }
    }
    clearedCells = cleared;
}

// Find the exact wall span stopping at outer borders or existing internal walls
function computeWallSpan(x, y, dir) {
    if (dir === 'H') {
        let minX = 0;
        let maxX = CANVAS_WIDTH;
        for (const w of builtWalls) {
            if (w.dir === 'V' && y >= w.y1 && y <= w.y2) {
                const wallCenterX = (w.x1 + w.x2) / 2;
                if (wallCenterX < x && w.x2 > minX) minX = w.x2;
                if (wallCenterX > x && w.x1 < maxX) maxX = w.x1;
            }
        }
        return { x1: minX, y1: y - WALL_THICKNESS / 2, x2: maxX, y2: y + WALL_THICKNESS / 2 };
    } else {
        let minY = 0;
        let maxY = CANVAS_HEIGHT;
        for (const w of builtWalls) {
            if (w.dir === 'H' && x >= w.x1 && x <= w.x2) {
                const wallCenterY = (w.y1 + w.y2) / 2;
                if (wallCenterY < y && w.y2 > minY) minY = w.y2;
                if (wallCenterY > y && w.y1 < maxY) maxY = w.y1;
            }
        }
        return { x1: x - WALL_THICKNESS / 2, y1: minY, x2: x + WALL_THICKNESS / 2, y2: maxY };
    }
}

// --- Dynamic SVG Cursors ---
function updateCursor() {
    const svgH = `<svg width="48" height="48" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M 10 50 L 30 30 L 30 42 L 70 42 L 70 30 L 90 50 L 70 70 L 70 58 L 30 58 L 30 70 Z" fill="white" stroke="black" stroke-width="6" stroke-linejoin="round"/></svg>`;
    const svgV = `<svg width="48" height="48" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M 50 10 L 70 30 L 58 30 L 58 70 L 70 70 L 50 90 L 30 70 L 42 70 L 42 30 L 30 30 Z" fill="white" stroke="black" stroke-width="6" stroke-linejoin="round"/></svg>`;

    if (buildDirection === 'H') {
        canvas.style.cursor = `url('data:image/svg+xml;utf8,${encodeURIComponent(svgH)}') 24 24, auto`;
    } else {
        canvas.style.cursor = `url('data:image/svg+xml;utf8,${encodeURIComponent(svgV)}') 24 24, auto`;
    }
}

// --- Boot Sequence & Settings ---
function applySettings() {
    theme = document.getElementById('theme-select').value;
    difficulty = document.getElementById('diff-select').value;

    if (theme === 'bw') {
        document.body.classList.add('theme-bw');
    } else {
        document.body.classList.remove('theme-bw');
    }

    ballSpeed = diffConfig[difficulty].bSpeed;
    wallSpeed = diffConfig[difficulty].wSpeed;
    updateCursor();
}

window.onload = function () {
    applySettings();
    hideAllOverlays();

    gameState = 'INTRO';
    const introScreen = document.getElementById('overlay-intro');
    const introText = document.getElementById('intro-text');
    const introLogoWrap = document.getElementById('intro-logo-wrap');

    setTimeout(() => {
        introText.style.opacity = '1';
    }, 500);

    setTimeout(() => {
        if (introLogoWrap) introLogoWrap.style.opacity = '1';
    }, 1500);

    setTimeout(() => {
        introText.style.opacity = '0';
        if (introLogoWrap) introLogoWrap.style.opacity = '0';
        introScreen.style.opacity = '0';
    }, 4500);

    setTimeout(() => {
        introScreen.style.display = 'none';
        runVisualTutorial();
    }, 5500);
};

// --- Helper for Wrapped Canvas Text ---
function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    const lines = [];

    for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
            lines.push(line.trim());
            line = words[n] + ' ';
        } else {
            line = testLine;
        }
    }
    lines.push(line.trim());

    for (let i = 0; i < lines.length; i++) {
        const lineY = y + (i * lineHeight);
        ctx.strokeText(lines[i], x, lineY, maxWidth);
        ctx.fillText(lines[i], x, lineY, maxWidth);
    }
}

// --- Live Visual Tutorial Logic (~17 seconds) ---
function runVisualTutorial() {
    gameState = 'TUTORIAL';
    tutTime = 0;
    tutPhase = 0;
    tutorialFlash = 0;

    builtWalls = [];
    activeWall = null;
    clearedCells = 0;
    cellState.fill(0);

    balls = [new Ball(200, 250, 1, 0.8, 'red')];

    updateUI();
    lastTime = performance.now();
    if (!reqAnimationId) reqAnimationId = requestAnimationFrame(gameLoop);
}

function tutorialUpdate(dt) {
    tutTime += dt;
    balls.forEach(b => b.update(dt));
    if (activeWall) {
        activeWall.update(dt);
        checkWallCollision();
    }

    if (tutTime < 3500) {
        tutPhase = 0;
        tutText = "Goal: Trap the bouncing balls!";
    } else if (tutTime >= 3500 && tutTime < 5500) {
        if (tutPhase === 0) {
            tutPhase = 1;
            fakeCursor = { x: 400, y: 100, dir: 'H' };
            balls = [new Ball(600, 250, -1, 1, 'yellow')];
        }
        tutText = "Tap the board to build yellow walls.";
        fakeCursor.y += (250 - fakeCursor.y) * 0.08;
    } else if (tutTime >= 5500 && tutTime < 8500) {
        if (tutPhase === 1) {
            tutPhase = 2;
            const span = computeWallSpan(400, 250, 'H');
            activeWall = new Wall(400, 250, 'H', span.x1, span.y1, span.x2, span.y2);
        }
        tutText = "Trap them to clear 75% of the board.";
    } else if (tutTime >= 8500 && tutTime < 10500) {
        if (tutPhase === 2) {
            tutPhase = 3;
            builtWalls = [];
            activeWall = null;
            cellState.fill(0);
            clearedCells = 0;
            balls = [new Ball(150, 250, 1, 0, 'green')];
            fakeCursor = { x: 400, y: 400, dir: 'V' };
        }
        tutText = "Danger: Balls break walls while building!";
        fakeCursor.y += (250 - fakeCursor.y) * 0.08;
    } else if (tutTime >= 10500 && tutTime < 13500) {
        if (tutPhase === 3) {
            tutPhase = 4;
            const span = computeWallSpan(400, 250, 'V');
            activeWall = new Wall(400, 250, 'V', span.x1, span.y1, span.x2, span.y2);
        }
        tutText = "Yellow & Green balls break yellow walls!";
    } else if (tutTime >= 13500 && tutTime < 17000) {
        tutText = "Use button or right-click to switch directions. Good luck!";
        fakeCursor.x = -100;
    } else if (tutTime >= 17000) {
        endTutorial();
    }
}

function tutorialDraw() {
    draw();

    ctx.save();
    ctx.font = 'bold 140px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillText("TUTORIAL", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 20, CANVAS_WIDTH - 60);
    ctx.restore();

    ctx.save();
    ctx.font = 'bold 30px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'black';
    ctx.fillStyle = 'white';
    drawWrappedText(ctx, tutText, CANVAS_WIDTH / 2, 24, CANVAS_WIDTH - 60, 38);
    ctx.restore();

    if (fakeCursor.x > 0) {
        const pathH = new Path2D("M 10 50 L 30 30 L 30 42 L 70 42 L 70 30 L 90 50 L 70 70 L 70 58 L 30 58 L 30 70 Z");
        const pathV = new Path2D("M 50 10 L 70 30 L 58 30 L 58 70 L 70 70 L 50 90 L 30 70 L 42 70 L 42 30 L 30 30 Z");
        ctx.save();
        ctx.translate(fakeCursor.x - 24, fakeCursor.y - 24);
        ctx.scale(0.48, 0.48);
        ctx.fillStyle = 'white';
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'black';
        ctx.fill(fakeCursor.dir === 'H' ? pathH : pathV);
        ctx.stroke(fakeCursor.dir === 'H' ? pathH : pathV);
        ctx.restore();
    }

    if (tutorialFlash > 0) {
        ctx.fillStyle = `rgba(255, 50, 50, ${tutorialFlash})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        tutorialFlash -= 0.02;
    }
}

function endTutorial() {
    gameState = 'GUIDE';
    cancelAnimationFrame(reqAnimationId);
    reqAnimationId = null;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    showOverlay('guide');
}

// --- Cinematic Sequences ---
function showGametimeTransition(callback) {
    const overlay = document.getElementById('overlay-gametime');
    const txt = document.getElementById('gametime-text');
    overlay.classList.remove('hidden');

    setTimeout(() => {
        overlay.style.opacity = '1';
        txt.style.opacity = '1';
    }, 50);

    setTimeout(() => {
        overlay.style.opacity = '0';
        txt.style.opacity = '0';
    }, 2000);

    setTimeout(() => {
        overlay.classList.add('hidden');
        callback();
    }, 2500);
}

function showLevelTransition(levelNum) {
    gameState = 'TRANSITION';
    hideAllOverlays();
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const overlay = document.getElementById('overlay-level-transition');
    const p1 = document.getElementById('trans-part1');
    const p2 = document.getElementById('trans-part2');

    p1.style.opacity = '0';
    p2.style.opacity = '0';
    overlay.classList.remove('hidden');
    overlay.style.opacity = '1';

    setTimeout(() => {
        p1.style.opacity = '1';

        setTimeout(() => {
            if (levelNum === 15) {
                p2.innerText = "Level 15 ... The Final Level";
            } else {
                p2.innerText = `Level ${levelNum} of Level 15`;
            }
            p2.style.opacity = '1';

            setTimeout(() => {
                overlay.style.opacity = '0';

                setTimeout(() => {
                    overlay.classList.add('hidden');
                    startLevel();
                }, 500);
            }, 2000);
        }, 500);
    }, 1000);
}

function showVictorySequence() {
    gameState = 'VICTORY';
    hideAllOverlays();

    const overlay = document.getElementById('overlay-victory-seq');
    const txt = document.getElementById('victory-text');

    overlay.classList.remove('hidden');
    overlay.style.opacity = '1';
    txt.style.opacity = '0';

    setTimeout(() => {
        txt.style.opacity = '1';

        setTimeout(() => {
            txt.style.opacity = '0';
            overlay.style.opacity = '0';

            setTimeout(() => {
                overlay.classList.add('hidden');
                gameState = 'MENU';
                showOverlay('menu');
            }, 1000);
        }, 2000);
    }, 500);
}

// --- Regular Game Logic ---
function getBallTypeForIndex(index, totalBalls) {
    if (totalBalls === 1) return 'yellow';
    if (totalBalls === 2) return index === 0 ? 'red' : 'yellow';
    if (index % 3 === 0) return 'red';
    if (index % 3 === 1) return 'yellow';
    return 'green';
}

function startLevel() {
    builtWalls = [];
    activeWall = null;
    balls = [];
    cellState.fill(0);
    clearedCells = 0;

    for (let i = 0; i < level; i++) {
        let bx = 50 + Math.random() * (CANVAS_WIDTH - 100);
        let by = 50 + Math.random() * (CANVAS_HEIGHT - 100);
        let angle = Math.random() * Math.PI * 2;
        let dx = Math.cos(angle);
        let dy = Math.sin(angle);
        let bType = getBallTypeForIndex(i, level);
        balls.push(new Ball(bx, by, dx, dy, bType));
    }

    updateUI();
    hideAllOverlays();
    gameState = 'PLAYING';
    lastTime = performance.now();

    if (!reqAnimationId) {
        reqAnimationId = requestAnimationFrame(gameLoop);
    }
}

function finishWall(wall) {
    builtWalls.push(wall);
    activeWall = null;

    recomputeRegions();
    checkLevelProgress();
}

function loseLife() {
    if (gameState === 'TUTORIAL') return;

    activeWall = null;
    lives--;
    updateUI();
    if (lives <= 0) {
        gameState = 'GAMEOVER';
        showOverlay('gameover');
    }
}

function checkLevelProgress() {
    if (gameState === 'TUTORIAL') return;

    let pct = (clearedCells / totalCells) * 100;
    updateUI();
    if (pct >= GOAL_PERCENTAGE) {
        gameState = 'LEVELCOMPLETE';
        if (level >= MAX_LEVELS) {
            setTimeout(() => { showVictorySequence(); }, 800);
        } else {
            showOverlay('levelcomplete');
        }
    }
}

function checkWallCollision() {
    if (!activeWall) return;

    for (let b of balls) {
        let hit = false;
        if (activeWall.dir === 'H') {
            let leftEdge = activeWall.x - activeWall.len1;
            let rightEdge = activeWall.x + activeWall.len2;
            if (b.y + b.radius > activeWall.y - WALL_THICKNESS / 2 && b.y - b.radius < activeWall.y + WALL_THICKNESS / 2) {
                if (b.x > leftEdge - b.radius && b.x < rightEdge + b.radius) { hit = true; }
            }
        } else {
            let topEdge = activeWall.y - activeWall.len1;
            let bottomEdge = activeWall.y + activeWall.len2;
            if (b.x + b.radius > activeWall.x - WALL_THICKNESS / 2 && b.x - b.radius < activeWall.x + WALL_THICKNESS / 2) {
                if (b.y > topEdge - b.radius && b.y < bottomEdge + b.radius) { hit = true; }
            }
        }

        if (hit) {
            if (gameState === 'TUTORIAL') {
                activeWall = null;
                tutorialFlash = 0.6;
            } else {
                loseLife();
            }
            break;
        }
    }
}

function gameLoop(timestamp) {
    let dt = Math.min(timestamp - lastTime, 50);
    lastTime = timestamp;

    if (gameState === 'PLAYING') {
        update(dt);
        draw();
    } else if (gameState === 'TUTORIAL') {
        tutorialUpdate(dt);
        if (gameState === 'TUTORIAL') {
            tutorialDraw();
        }
    } else if (gameState === 'PAUSED') {
        draw();
    }

    if (reqAnimationId) {
        reqAnimationId = requestAnimationFrame(gameLoop);
    }
}

function update(dt) {
    balls.forEach(b => b.update(dt));
    if (activeWall) {
        activeWall.update(dt);
        checkWallCollision();
    }
    builtWalls.forEach(w => {
        if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - 0.08);
    });
}

function draw() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw cleared (filled) regions
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--filled-color').trim();
    for (let r = 0; r < GRID_ROWS; r++) {
        const rowOffset = r * GRID_COLS;
        for (let c = 0; c < GRID_COLS; c++) {
            if (cellState[rowOffset + c] === 2) {
                ctx.fillRect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
            }
        }
    }

    // Draw each independent yellow internal wall with health fade & cracks
    builtWalls.forEach(w => {
        const lifeRatio = Math.max(0.2, w.health / 100);
        ctx.save();
        ctx.globalAlpha = lifeRatio;
        ctx.fillStyle = w.hitFlash > 0 ? '#ffffff' : getComputedStyle(document.body).getPropertyValue('--wall-color').trim();

        const width = w.x2 - w.x1;
        const height = w.y2 - w.y1;
        ctx.fillRect(w.x1, w.y1, width, height);

        if (w.health < 100) {
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 1.5;
            const cracks = Math.floor((100 - w.health) / 20) + 1;
            if (w.dir === 'H') {
                const midY = (w.y1 + w.y2) / 2;
                for (let c = 1; c <= cracks; c++) {
                    const cx = w.x1 + (width * (c / (cracks + 1)));
                    ctx.beginPath();
                    ctx.moveTo(cx - 4, w.y1);
                    ctx.lineTo(cx + 2, midY);
                    ctx.lineTo(cx - 3, w.y2);
                    ctx.stroke();
                }
            } else {
                const midX = (w.x1 + w.x2) / 2;
                for (let c = 1; c <= cracks; c++) {
                    const cy = w.y1 + (height * (c / (cracks + 1)));
                    ctx.beginPath();
                    ctx.moveTo(w.x1, cy - 4);
                    ctx.lineTo(midX, cy + 2);
                    ctx.lineTo(w.x2, cy - 3);
                    ctx.stroke();
                }
            }
        }
        ctx.restore();
    });

    if (activeWall) activeWall.draw(ctx);

    balls.forEach(b => b.draw(ctx));
}

// --- UI Helpers ---
function updateUI() {
    if (gameState === 'TUTORIAL') {
        uiLevelLabel.style.display = 'none';
        uiLevel.innerText = 'Tutorial';
        uiLives.innerText = '-';
        uiArea.innerText = '0';
    } else {
        uiLevelLabel.style.display = 'inline';
        uiLevel.innerText = level;
        uiLives.innerText = lives;
        uiArea.innerText = Math.floor((clearedCells / totalCells) * 100);
    }
}

function toggleDirection() {
    buildDirection = buildDirection === 'H' ? 'V' : 'H';
    updateCursor();

    if (buildDirection === 'H') {
        dirArrow.style.transform = 'rotate(0deg)';
    } else {
        dirArrow.style.transform = 'rotate(90deg)';
    }
}

function showOverlay(id) {
    hideAllOverlays();
    if (overlays[id]) overlays[id].classList.remove('hidden');
}

function hideAllOverlays() {
    Object.values(overlays).forEach(o => {
        if (o) o.classList.add('hidden');
    });
}

function togglePause() {
    if (gameState === 'PLAYING') {
        gameState = 'PAUSED';
        showOverlay('pause');
    } else if (gameState === 'PAUSED') {
        gameState = 'PLAYING';
        hideAllOverlays();
        lastTime = performance.now();
    }
}

// --- Event Listeners ---
document.getElementById('btn-guide-continue').addEventListener('click', () => {
    gameState = 'MENU';
    showOverlay('menu');
});

document.getElementById('btn-start').addEventListener('click', () => {
    applySettings();
    hideAllOverlays();

    lives = 3;
    level = 1;

    if (!hasSeenGametime) {
        hasSeenGametime = true;
        showGametimeTransition(() => {
            showLevelTransition(level);
        });
    } else {
        showLevelTransition(level);
    }
});

document.getElementById('btn-restart').addEventListener('click', () => {
    gameState = 'MENU';
    showOverlay('menu');
});

document.getElementById('btn-nextlevel').addEventListener('click', () => {
    level++;
    showLevelTransition(level);
});

btnPause.addEventListener('click', togglePause);
document.getElementById('btn-resume').addEventListener('click', togglePause);

window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'p') {
        togglePause();
    }
});

controlsFooter.addEventListener('click', toggleDirection);

canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    toggleDirection();
});

canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || gameState !== 'PLAYING' || activeWall) return;

    let rect = canvas.getBoundingClientRect();
    let scaleX = canvas.width / rect.width;
    let scaleY = canvas.height / rect.height;
    let x = (e.clientX - rect.left) * scaleX;
    let y = (e.clientY - rect.top) * scaleY;

    // Ignore clicks inside already-cleared regions or directly on a wall
    const gc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / CELL_SIZE)));
    const gr = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / CELL_SIZE)));
    if (cellState[gr * GRID_COLS + gc] !== 0) return;

    const span = computeWallSpan(x, y, buildDirection);
    activeWall = new Wall(x, y, buildDirection, span.x1, span.y1, span.x2, span.y2);
});
