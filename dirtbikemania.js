/* =========================================================
   DIRT BIKE MANIA — High-Definition 3D Perspective Arcade Racer
   ========================================================= */

// --- SPLASH SCREEN SEQUENCE ---
// 1.0s: "DIRT BIKE MANIA" fades in (via CSS delay 1s)
// 2.0s: "clicksyncgameslogo.jpeg" fades in beneath it (via CSS delay 2s)
// 4.0s (+2s later): Splash fades out to reveal Instructions
window.addEventListener('DOMContentLoaded', () => {
    const splash = document.getElementById('splashScreen');
    setTimeout(() => {
        splash.classList.add('splash-hide');
        setTimeout(() => {
            splash.style.display = 'none';
        }, 450);
    }, 4000);
});

// --- PAGINATED INSTRUCTIONS ---
let currentTutorialPage = 1;
const totalTutorialPages = 3;
const tutorialPages = document.querySelectorAll('.tutorial-page');
const prevPageBtn = document.getElementById('prevPageBtn');
const nextPageBtn = document.getElementById('nextPageBtn');
const pageIndicator = document.getElementById('pageIndicator');

function updateTutorialPage(newPage) {
    currentTutorialPage = Math.max(1, Math.min(totalTutorialPages, newPage));
    tutorialPages.forEach(page => {
        page.classList.toggle('active', Number(page.dataset.page) === currentTutorialPage);
    });
    pageIndicator.textContent = `Page ${currentTutorialPage} of ${totalTutorialPages}`;
    prevPageBtn.disabled = currentTutorialPage === 1;
    nextPageBtn.disabled = currentTutorialPage === totalTutorialPages;
    soundFX.uiClick();
}

prevPageBtn.addEventListener('click', () => updateTutorialPage(currentTutorialPage - 1));
nextPageBtn.addEventListener('click', () => updateTutorialPage(currentTutorialPage + 1));

// --- DIFFICULTY SELECTION ---
let selectedDifficulty = 'easy';
document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedDifficulty = btn.dataset.diff;
        soundFX.uiClick();
    });
});

// --- WEB AUDIO SYNTHESIZER (Dirt Bike Engines, Crashes, Boosts) ---
const soundFX = (() => {
    let audioCtx = null;
    let isMuted = false;
    let engineOsc = null;
    let engineGain = null;

    function ensureCtx() {
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) audioCtx = new AudioContext();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    function playTone(freq, endFreq, duration, type = 'sine', volume = 0.15, delay = 0) {
        if (isMuted) return;
        ensureCtx();
        if (!audioCtx) return;

        const now = audioCtx.currentTime + delay;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== freq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }

        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start(now);
        osc.stop(now + duration);
    }

    function playNoiseBurst(duration, volume = 0.22) {
        if (isMuted) return;
        ensureCtx();
        if (!audioCtx) return;

        const bufferSize = Math.floor(audioCtx.sampleRate * duration);
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(950, audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(140, audioCtx.currentTime + duration);

        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(volume, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);

        noise.start();
    }

    return {
        toggleMute() {
            isMuted = !isMuted;
            const muteBtn = document.getElementById('muteBtn');
            if (isMuted) {
                muteBtn.classList.add('is-muted');
                if (engineGain && audioCtx) {
                    engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
                }
            } else {
                muteBtn.classList.remove('is-muted');
                ensureCtx();
                this.uiClick();
            }
        },
        startEngine() {
            if (isMuted) return;
            ensureCtx();
            if (!audioCtx || engineOsc) return;
            engineOsc = audioCtx.createOscillator();
            engineGain = audioCtx.createGain();
            engineOsc.type = 'sawtooth';
            engineOsc.frequency.setValueAtTime(55, audioCtx.currentTime);
            engineGain.gain.setValueAtTime(0.03, audioCtx.currentTime);
            engineOsc.connect(engineGain);
            engineGain.connect(audioCtx.destination);
            engineOsc.start();
        },
        updateEngine(speedRatio, active) {
            if (!audioCtx || !engineOsc || !engineGain) return;
            if (isMuted || !active) {
                engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
                return;
            }
            const targetFreq = 48 + speedRatio * 95;
            const targetVol = 0.025 + speedRatio * 0.035;
            engineOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.06);
            engineGain.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.06);
        },
        stopEngine() {
            if (engineOsc) {
                try { engineOsc.stop(); } catch (e) {}
                engineOsc.disconnect();
                engineOsc = null;
                engineGain = null;
            }
        },
        uiClick() {
            playTone(520, 680, 0.06, 'sine', 0.08);
        },
        speedBoost() {
            playTone(260, 880, 0.25, 'sawtooth', 0.14);
            playTone(440, 1180, 0.25, 'triangle', 0.1, 0.04);
        },
        spikeHit() {
            playNoiseBurst(0.28, 0.25);
            playTone(210, 65, 0.26, 'sawtooth', 0.18);
        },
        bikeBump() {
            playNoiseBurst(0.18, 0.2);
            playTone(150, 55, 0.18, 'square', 0.16);
        },
        loopComplete() {
            playTone(440, 660, 0.12, 'triangle', 0.12, 0);
            playTone(660, 990, 0.18, 'triangle', 0.14, 0.1);
        },
        levelUp() {
            playTone(440, 440, 0.1, 'triangle', 0.12, 0);
            playTone(554, 554, 0.1, 'triangle', 0.12, 0.09);
            playTone(659, 659, 0.12, 'triangle', 0.12, 0.18);
            playTone(880, 880, 0.22, 'triangle', 0.14, 0.27);
        },
        gameOver() {
            playNoiseBurst(0.45, 0.28);
            playTone(280, 55, 0.45, 'sawtooth', 0.2);
        },
        victory() {
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((n, idx) => {
                playTone(n, n, 0.18, 'triangle', 0.14, idx * 0.11);
            });
        }
    };
})();

document.getElementById('muteBtn').addEventListener('click', () => soundFX.toggleMute());

// --- CANVAS & HIGH-DPI RETINA RESOLUTION ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const canvasContainer = document.getElementById('canvasContainer');

function syncCanvasResolution() {
    const rect = canvasContainer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const newW = Math.round(rect.width * dpr);
    const newH = Math.round(rect.height * dpr);
    if (canvas.width !== newW || canvas.height !== newH) {
        canvas.width = newW;
        canvas.height = newH;
    }
}

if (window.ResizeObserver) {
    new ResizeObserver(() => syncCanvasResolution()).observe(canvasContainer);
} else {
    window.addEventListener('resize', syncCanvasResolution);
}
syncCanvasResolution();

// --- LEVEL THEMES (6 Distinct Tracks) ---
const LEVEL_THEMES = {
    1: {
        name: 'Dust Bowl Motocross',
        skyTop: '#3b82f6',
        skyBottom: '#bae6fd',
        groundBase: '#a16207',
        trackMain: '#b45309',
        trackStripe: '#92400e',
        railColor: '#e5e7eb',
        railPost: '#dc2626',
        scenery: 'canyon',
        trackLength: 11500
    },
    2: {
        name: 'Cyber Neon Grid',
        skyTop: '#03030c',
        skyBottom: '#13072e',
        groundBase: '#090919',
        trackMain: '#11112b',
        trackStripe: '#00f3ff',
        railColor: '#ff00ea',
        railPost: '#00f3ff',
        scenery: 'neon',
        trackLength: 12500
    },
    3: {
        name: 'Downtown New York City',
        skyTop: '#1e3a8a',
        skyBottom: '#93c5fd',
        groundBase: '#374151',
        trackMain: '#1f2937',
        trackStripe: '#facc15',
        railColor: '#d1d5db',
        railPost: '#f59e0b',
        scenery: 'nyc',
        trackLength: 13500
    },
    4: {
        name: 'Red Clay Canyon Ridge',
        skyTop: '#ea580c',
        skyBottom: '#fed7aa',
        groundBase: '#7c2d12',
        trackMain: '#9a3412',
        trackStripe: '#7c2d12',
        railColor: '#f3f4f6',
        railPost: '#1d4ed8',
        scenery: 'mesa',
        trackLength: 14500
    },
    5: {
        name: 'Deep Pine Woods Trail',
        skyTop: '#065f46',
        skyBottom: '#a7f3d0',
        groundBase: '#14532d',
        trackMain: '#78350f',
        trackStripe: '#451a03',
        railColor: '#a8a29e',
        railPost: '#78350f',
        scenery: 'forest',
        trackLength: 15500
    },
    6: {
        name: 'Championship Dirt Arena',
        skyTop: '#1d4ed8',
        skyBottom: '#dbeafe',
        groundBase: '#854d0e',
        trackMain: '#a16207',
        trackStripe: '#713f12',
        railColor: '#ffffff',
        railPost: '#ef4444',
        scenery: 'stadium',
        trackLength: 16800
    }
};

// --- INPUT STATE ---
const keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = true;
    if (k === 'arrowdown' || k === 's') keys.down = true;
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;

    if (!state.isRunning) return;
    if (k === 'p') togglePause();
    if (k === 'm') soundFX.toggleMute();
});

window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
});

function bindTouchControl(btnId, keyProp) {
    const el = document.getElementById(btnId);
    if (!el) return;
    const press = (e) => {
        e.preventDefault();
        keys[keyProp] = true;
        el.classList.add('pressed');
    };
    const release = (e) => {
        e.preventDefault();
        keys[keyProp] = false;
        el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
}

bindTouchControl('btnSteerLeft', 'left');
bindTouchControl('btnSteerRight', 'right');
bindTouchControl('btnGas', 'up');
bindTouchControl('btnBrake', 'down');

// --- GAME STATE ---
const state = {
    isRunning: false,
    isTransitioning: false,
    isPaused: false,
    level: 1,
    frames: 0,
    bikes: [],
    hazards: [],
    loops: [],
    smokeParticles: []
};

let animationId = null;

// --- UI REFERENCES ---
const headerBar = document.getElementById('header');
const uiLevel = document.getElementById('uiLevel');
const uiPos = document.getElementById('uiPos');
const uiDist = document.getElementById('uiDist');
const lifeBarBox = document.getElementById('lifeBarBox');
const lifeBarFill = document.getElementById('lifeBarFill');
const lifeBarText = document.getElementById('lifeBarText');
const returnLink = document.getElementById('returnLink');
const headerControls = document.getElementById('headerControls');
const mobileControls = document.getElementById('mobileControls');

// --- TRACK & ENTITY GENERATION ---
function buildLevelTrack(levelNum) {
    const theme = LEVEL_THEMES[levelNum];
    const totalLen = theme.trackLength;

    state.hazards = [];
    state.loops = [];
    state.smokeParticles = [];

    // 4 Dirt Bikes: Player (Blue) + 3 AI Competitors (Red, Orange, Purple)
    // All 4 line up neatly behind the start checkered line (z = -55)
    const aiProfiles = {
        easy: [
            { name: 'AI-1', suit: '#ef4444', bike: '#ffffff', baseMax: 16.5, skill: 0.35 },
            { name: 'AI-2', suit: '#f97316', bike: '#111827', baseMax: 17.2, skill: 0.42 },
            { name: 'AI-3', suit: '#a855f7', bike: '#f3f4f6', baseMax: 17.8, skill: 0.48 }
        ],
        medium: [
            { name: 'AI-1', suit: '#ef4444', bike: '#ffffff', baseMax: 19.8, skill: 0.68 },
            { name: 'AI-2', suit: '#f97316', bike: '#111827', baseMax: 20.5, skill: 0.74 },
            { name: 'AI-3', suit: '#a855f7', bike: '#f3f4f6', baseMax: 21.1, skill: 0.80 }
        ],
        impossible: [
            { name: 'AI-1', suit: '#ef4444', bike: '#ffffff', baseMax: 23.2, skill: 0.94 },
            { name: 'AI-2', suit: '#f97316', bike: '#111827', baseMax: 23.8, skill: 0.97 },
            { name: 'AI-3', suit: '#a855f7', bike: '#f3f4f6', baseMax: 24.4, skill: 0.99 }
        ]
    };

    const chosenAI = aiProfiles[selectedDifficulty];

    state.bikes = [
        {
            isPlayer: true,
            label: 'YOU',
            suitColor: '#2563eb',
            bikeColor: '#38bdf8',
            x: -0.22,
            z: -55,
            speed: 0,
            baseMaxSpeed: 22.0,
            life: 100,
            boostTimer: 0,
            flatTimer: 0,
            bumpCooldown: 0,
            inLoop: null,
            loopAngle: 0,
            wheelPhase: 0,
            finished: false,
            finishTime: 0
        },
        ...chosenAI.map((ai, idx) => {
            const startX = [-0.68, 0.24, 0.68][idx];
            return {
                isPlayer: false,
                label: ai.name,
                suitColor: ai.suit,
                bikeColor: ai.bike,
                x: startX,
                z: -55,
                speed: 0,
                baseMaxSpeed: ai.baseMax + (levelNum - 1) * 0.35,
                skill: ai.skill,
                targetX: startX,
                aiDecisionTimer: 0,
                life: 100,
                boostTimer: 0,
                flatTimer: 0,
                bumpCooldown: 0,
                inLoop: null,
                loopAngle: 0,
                wheelPhase: 0,
                finished: false,
                finishTime: 0
            };
        })
    ];

    // Place 360-degree vertical loops along the track
    const loopPositions = [
        Math.round(totalLen * 0.34),
        Math.round(totalLen * 0.72)
    ];
    if (levelNum >= 4) {
        loopPositions.push(Math.round(totalLen * 0.53));
    }

    loopPositions.forEach(lz => {
        state.loops.push({
            z: lz,
            length: 420,
            radius: 145
        });

        // Speed strip before each 360 loop to help build momentum
        state.hazards.push({
            type: 'speed',
            x: (Math.random() < 0.5 ? -0.35 : 0.35),
            z: lz - 520,
            width: 0.36,
            length: 150
        });
    });

    // Scatter spike strips every ~10 seconds of travel (~4600 units apart) covering ~half a lane
    let cursorZ = 1400;
    let laneToggle = 0;
    while (cursorZ < totalLen - 1100) {
        const nearLoop = state.loops.some(lp => Math.abs(cursorZ - lp.z) < 650);
        if (!nearLoop) {
            const spikeX = laneToggle % 2 === 0 ? -0.44 : 0.44;
            state.hazards.push({
                type: 'spike',
                x: spikeX,
                z: cursorZ,
                width: 0.48,
                length: 65
            });

            if (laneToggle % 2 === 1) {
                state.hazards.push({
                    type: 'speed',
                    x: -spikeX * 0.85,
                    z: cursorZ + 450,
                    width: 0.34,
                    length: 145
                });
            }
            laneToggle++;
        }
        cursorZ += 4600;
    }
}

// --- HUD & LIFE BAR UPDATES ---
function updateLifeBarUI(life) {
    const clamped = Math.max(0, Math.min(100, Math.round(life)));
    lifeBarFill.style.width = `${clamped}%`;

    if (clamped <= 10) {
        lifeBarText.textContent = `${clamped}%!`;
        lifeBarBox.classList.add('critical-life');
    } else {
        lifeBarText.textContent = `${clamped}%`;
        lifeBarBox.classList.remove('critical-life');
    }
}

function getOrdinal(n) {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return `${n}th`;
}

function updateHUD() {
    const player = state.bikes[0];
    if (!player) return;

    const theme = LEVEL_THEMES[state.level];
    const progress = Math.max(0, Math.min(100, Math.floor((player.z / theme.trackLength) * 100)));
    uiLevel.textContent = state.level;
    uiDist.textContent = progress;

    const sorted = [...state.bikes].sort((a, b) => b.z - a.z);
    const rank = sorted.findIndex(b => b.isPlayer) + 1;
    uiPos.textContent = getOrdinal(rank);

    updateLifeBarUI(player.life);
}

// --- GAME FLOW ---
function togglePause() {
    if (!state.isRunning || state.isTransitioning) return;
    state.isPaused = !state.isPaused;
    soundFX.uiClick();
    document.getElementById('pauseScreen').style.display = state.isPaused ? 'flex' : 'none';
    if (state.isPaused) {
        soundFX.updateEngine(0, false);
    }
}

function startGame() {
    soundFX.uiClick();
    soundFX.startEngine();

    document.getElementById('startScreen').style.display = 'none';
    document.getElementById('gameOverScreen').style.display = 'none';
    document.getElementById('victoryScreen').style.display = 'none';
    document.getElementById('pauseScreen').style.display = 'none';

    headerBar.classList.add('in-game');
    returnLink.classList.add('visible');
    headerControls.classList.add('visible');

    const isTouchOrMobile = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    mobileControls.style.display = isTouchOrMobile ? 'flex' : 'none';

    syncCanvasResolution();

    if (animationId) cancelAnimationFrame(animationId);

    state.isRunning = true;
    state.isPaused = false;
    state.level = 1;
    state.frames = 0;

    buildLevelTrack(state.level);
    updateHUD();
    showTransition(state.level);

    gameLoop();
}

function showTransition(level) {
    state.isTransitioning = true;
    soundFX.updateEngine(0, false);

    const screen = document.getElementById('levelTransitionScreen');
    const contentBox = document.getElementById('transitionContent');
    const theme = LEVEL_THEMES[level];

    let html = `<h2 class="fade-in-first" style="color: #d1d5db; letter-spacing: 3px; font-size: clamp(20px, 4.5vw, 30px); margin: 0;">Now entering</h2>`;
    html += `<h1 class="fade-in-second" style="color: var(--neon-yellow); text-shadow: 0 0 20px var(--neon-yellow); font-size: clamp(40px, 9.5vw, 64px); margin: 0;">Level ${level}</h1>`;
    html += `<p class="fade-in-second" style="color: var(--neon-cyan); font-size: clamp(16px, 3.8vw, 24px); margin: 6px 0 0 0;">${theme.name}</p>`;

    if (level === 6) {
        html += `<h2 class="fade-in-second" style="color: #ff6b81; font-size: clamp(18px, 4vw, 28px); margin: 6px 0 0 0;">Final Level &mdash; Full Throttle!</h2>`;
    }

    contentBox.innerHTML = html;
    screen.style.display = 'flex';

    setTimeout(() => {
        screen.style.display = 'none';
        state.isTransitioning = false;
    }, 2600);
}

function applyDamage(bike, amount) {
    if (bike.life <= 0) return;
    bike.life = Math.max(0, bike.life - amount);

    if (bike.isPlayer) {
        updateLifeBarUI(bike.life);
        if (bike.life <= 0) {
            state.isRunning = false;
            soundFX.stopEngine();
            soundFX.gameOver();
            document.getElementById('survivalText').innerText = `Reached Level: ${state.level} (${LEVEL_THEMES[state.level].name})`;
            document.getElementById('gameOverScreen').style.display = 'flex';
        }
    }
}

function spawnExhaustSmoke(bike) {
    if (bike.life >= 50) return;
    const isHeavy = bike.life <= 10;
    const count = isHeavy ? 2 : (state.frames % 3 === 0 ? 1 : 0);
    for (let i = 0; i < count; i++) {
        state.smokeParticles.push({
            x: bike.x + (Math.random() - 0.5) * 0.05,
            z: bike.z - 12,
            yOffset: 18,
            vy: 0.7 + Math.random() * 0.8,
            size: isHeavy ? (10 + Math.random() * 8) : (5 + Math.random() * 4),
            alpha: isHeavy ? 0.78 : 0.42,
            dark: isHeavy
        });
    }
}

// --- SIMULATION UPDATE ---
function updatePhysics() {
    const theme = LEVEL_THEMES[state.level];
    const totalLen = theme.trackLength;

    state.bikes.forEach((bike) => {
        if (bike.boostTimer > 0) bike.boostTimer--;
        if (bike.flatTimer > 0) bike.flatTimer--;
        if (bike.bumpCooldown > 0) bike.bumpCooldown--;

        let speedMultiplier = 1.0;
        if (bike.boostTimer > 0) speedMultiplier *= 1.30;
        if (bike.flatTimer > 0) speedMultiplier *= 0.70;

        const effectiveMax = bike.baseMaxSpeed * speedMultiplier;

        if (bike.isPlayer) {
            if (keys.up) {
                bike.speed += 0.38;
            } else if (keys.down) {
                bike.speed -= 0.55;
            } else {
                bike.speed *= 0.985;
            }
            bike.speed = Math.max(0, Math.min(effectiveMax, bike.speed));

            const steerRate = 0.024 * (0.45 + 0.55 * (bike.speed / 22));
            if (keys.left) bike.x -= steerRate;
            if (keys.right) bike.x += steerRate;
            bike.x = Math.max(-0.84, Math.min(0.84, bike.x));

            soundFX.updateEngine(bike.speed / 26, true);
        } else {
            bike.aiDecisionTimer--;
            if (bike.aiDecisionTimer <= 0) {
                bike.aiDecisionTimer = 25 + Math.floor(Math.random() * 35);

                const aheadSpike = state.hazards.find(h =>
                    h.type === 'spike' && h.z > bike.z && h.z - bike.z < 650 && Math.abs(h.x - bike.x) < h.width * 0.7
                );
                const aheadSpeed = state.hazards.find(h =>
                    h.type === 'speed' && h.z > bike.z && h.z - bike.z < 750
                );

                if (aheadSpike && Math.random() < bike.skill) {
                    bike.targetX = aheadSpike.x > 0 ? -0.45 : 0.45;
                } else if (aheadSpeed && Math.random() < bike.skill) {
                    bike.targetX = aheadSpeed.x;
                } else {
                    bike.targetX = Math.max(-0.78, Math.min(0.78, bike.x + (Math.random() - 0.5) * 0.4));
                }
            }

            const dx = bike.targetX - bike.x;
            bike.x += Math.sign(dx) * Math.min(Math.abs(dx), 0.016);
            bike.x = Math.max(-0.84, Math.min(0.84, bike.x));

            const targetCruise = effectiveMax * (0.86 + 0.14 * bike.skill);
            if (bike.speed < targetCruise) {
                bike.speed += 0.30;
            } else {
                bike.speed *= 0.98;
            }
        }

        // Check 360-degree vertical loop engagement
        if (!bike.inLoop) {
            const loop = state.loops.find(lp => Math.abs(bike.z - lp.z) < 35);
            if (loop) {
                bike.inLoop = loop;
                bike.loopAngle = 0;
            }
        }

        if (bike.inLoop) {
            const minLoopSpeed = 16.5;
            if (bike.speed >= minLoopSpeed || !bike.isPlayer) {
                const angularStep = (Math.max(bike.speed, 17.5) / bike.inLoop.length) * Math.PI * 2;
                bike.loopAngle += angularStep;
                bike.z += bike.speed * 0.45;
                if (bike.loopAngle >= Math.PI * 2) {
                    bike.inLoop = null;
                    bike.loopAngle = 0;
                    if (bike.isPlayer) soundFX.loopComplete();
                }
            } else {
                bike.loopAngle = Math.min(Math.PI * 0.65, bike.loopAngle + 0.06);
                bike.speed = Math.max(4, bike.speed - 0.35);
                if (bike.speed <= 4.5) {
                    bike.z = bike.inLoop.z - 80;
                    bike.inLoop = null;
                    bike.loopAngle = 0;
                }
            }
        } else {
            bike.z += bike.speed;
        }

        bike.wheelPhase += bike.speed * 0.05;

        // Hazard detection (Spike Strips & Speed Strips)
        if (!bike.inLoop) {
            state.hazards.forEach(h => {
                if (Math.abs(bike.z - h.z) < h.length * 0.55 && Math.abs(bike.x - h.x) < h.width * 0.55) {
                    if (h.type === 'speed' && bike.boostTimer <= 140) {
                        bike.boostTimer = 180; // 3 seconds (+30% speed)
                        if (bike.isPlayer) soundFX.speedBoost();
                    } else if (h.type === 'spike' && bike.flatTimer <= 180) {
                        bike.flatTimer = 240; // 4 seconds (-30% speed, deflated tires)
                        applyDamage(bike, 5);
                        if (bike.isPlayer) soundFX.spikeHit();
                    }
                }
            });
        }

        spawnExhaustSmoke(bike);

        if (!bike.finished && bike.z >= totalLen) {
            bike.finished = true;
            bike.finishTime = state.frames;
        }
    });

    // Bike-to-bike collisions (5% damage + lateral bounce)
    for (let i = 0; i < state.bikes.length; i++) {
        for (let j = i + 1; j < state.bikes.length; j++) {
            const a = state.bikes[i];
            const b = state.bikes[j];
            if (a.inLoop || b.inLoop) continue;

            const dz = Math.abs(a.z - b.z);
            const dx = Math.abs(a.x - b.x);
            if (dz < 36 && dx < 0.16) {
                const pushDir = a.x <= b.x ? -1 : 1;
                a.x = Math.max(-0.84, Math.min(0.84, a.x + pushDir * 0.08));
                b.x = Math.max(-0.84, Math.min(0.84, b.x - pushDir * 0.08));

                if (a.bumpCooldown === 0) {
                    a.bumpCooldown = 45;
                    applyDamage(a, 5);
                    if (a.isPlayer) soundFX.bikeBump();
                }
                if (b.bumpCooldown === 0) {
                    b.bumpCooldown = 45;
                    applyDamage(b, 5);
                    if (b.isPlayer) soundFX.bikeBump();
                }
            }
        }
    }

    // Update smoke particles
    for (let i = state.smokeParticles.length - 1; i >= 0; i--) {
        const p = state.smokeParticles[i];
        p.yOffset += p.vy;
        p.size += 0.25;
        p.alpha -= 0.015;
        if (p.alpha <= 0) state.smokeParticles.splice(i, 1);
    }

    // Advance level when player crosses the checkered finish line
    const player = state.bikes[0];
    if (player && player.finished && state.isRunning) {
        state.level++;
        if (state.level > 6) {
            state.isRunning = false;
            soundFX.stopEngine();
            soundFX.victory();
            document.getElementById('finalScoreText').innerText = `Completed on ${selectedDifficulty.toUpperCase()} Difficulty!`;
            document.getElementById('victoryScreen').style.display = 'flex';
        } else {
            soundFX.levelUp();
            buildLevelTrack(state.level);
            updateHUD();
            showTransition(state.level);
        }
    }
}

// --- HIGH-DEFINITION 3D PERSPECTIVE RENDERER ---
function projectTrackPoint(trackX, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX) {
    const viewDist = 1400;
    const clampedZ = Math.max(-140, Math.min(viewDist, relZ));
    const depth = (clampedZ + 160) / (viewDist + 160);
    const persp = Math.pow(Math.max(0.01, 1 - depth), 1.45);

    const screenY = horizonY + persp * (roadBottomY - horizonY);
    const halfWidth = roadTopHalfW + persp * (roadBottomHalfW - roadTopHalfW);
    const screenX = centerX + trackX * halfWidth;

    return { x: screenX, y: screenY, scale: persp, halfWidth };
}

function drawScenery(w, h, horizonY, theme, camZ) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 2);

    if (theme.scenery === 'neon') {
        ctx.save();
        const sunGrad = ctx.createLinearGradient(0, horizonY - 120, 0, horizonY);
        sunGrad.addColorStop(0, '#ff00ea');
        sunGrad.addColorStop(1, '#fffb00');
        ctx.fillStyle = sunGrad;
        ctx.beginPath();
        ctx.arc(w * 0.5, horizonY - 25, Math.min(w, h) * 0.14, Math.PI, 0);
        ctx.fill();

        ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
            const y = horizonY - i * 16;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
        ctx.restore();
    } else if (theme.scenery === 'nyc') {
        const buildings = [
            { x: 0.04, w: 0.08, h: 0.42 },
            { x: 0.13, w: 0.07, h: 0.55 },
            { x: 0.21, w: 0.09, h: 0.36 },
            { x: 0.31, w: 0.06, h: 0.64 },
            { x: 0.62, w: 0.08, h: 0.58 },
            { x: 0.71, w: 0.09, h: 0.44 },
            { x: 0.81, w: 0.07, h: 0.62 },
            { x: 0.89, w: 0.08, h: 0.39 }
        ];
        buildings.forEach((b, idx) => {
            const bx = b.x * w;
            const bw = b.w * w;
            const bh = b.h * horizonY;
            const by = horizonY - bh;
            ctx.fillStyle = idx % 2 === 0 ? '#1e293b' : '#0f172a';
            ctx.fillRect(bx, by, bw, bh);

            ctx.fillStyle = '#fde047';
            for (let wy = by + 10; wy < horizonY - 12; wy += 14) {
                for (let wx = bx + 6; wx < bx + bw - 8; wx += 11) {
                    if (((wx + wy + idx) % 3) !== 0) {
                        ctx.fillRect(wx, wy, 5, 7);
                    }
                }
            }
        });
    } else if (theme.scenery === 'forest') {
        ctx.fillStyle = '#064e3b';
        for (let tx = 0; tx < w; tx += 36) {
            const treeH = 38 + ((tx * 17) % 34);
            ctx.beginPath();
            ctx.moveTo(tx, horizonY);
            ctx.lineTo(tx + 18, horizonY - treeH);
            ctx.lineTo(tx + 36, horizonY);
            ctx.closePath();
            ctx.fill();
        }
    } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.beginPath();
        ctx.moveTo(0, horizonY);
        for (let x = 0; x <= w; x += 40) {
            const hill = Math.sin(x * 0.008 + camZ * 0.0002) * 22 + 26;
            ctx.lineTo(x, horizonY - hill);
        }
        ctx.lineTo(w, horizonY);
        ctx.closePath();
        ctx.fill();
    }
}

function drawDirtBike(bike, screenX, screenY, scale) {
    const s = Math.max(0.28, scale * 1.18);
    ctx.save();
    ctx.translate(screenX, screenY);

    if (bike.inLoop) {
        const loopR = 125 * s;
        const offsetY = -loopR * (1 - Math.cos(bike.loopAngle));
        const offsetX = Math.sin(bike.loopAngle) * loopR * 0.35;
        ctx.translate(offsetX, offsetY);
        ctx.rotate(-bike.loopAngle);
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 6 * s, 26 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (bike.boostTimer > 0) {
        ctx.fillStyle = 'rgba(0, 243, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(-10 * s, -8 * s);
        ctx.lineTo(0, (24 + Math.sin(state.frames * 0.8) * 8) * s);
        ctx.lineTo(10 * s, -8 * s);
        ctx.closePath();
        ctx.fill();
    }

    const tireScaleY = bike.flatTimer > 0 ? 0.62 : 1.0;
    const tireWidth = (bike.flatTimer > 0 ? 15 : 12) * s;
    const tireHeight = 28 * s * tireScaleY;

    ctx.fillStyle = '#111827';
    ctx.strokeStyle = bike.flatTimer > 0 ? '#ef4444' : '#374151';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-tireWidth / 2, -tireHeight + 4 * s, tireWidth, tireHeight, 4 * s);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 2 * s;
    const treadY = -tireHeight + 6 * s + ((bike.wheelPhase % 1) * (tireHeight - 8 * s));
    ctx.beginPath();
    ctx.moveTo(-tireWidth * 0.35, treadY);
    ctx.lineTo(tireWidth * 0.35, treadY);
    ctx.stroke();

    ctx.fillStyle = bike.bikeColor;
    ctx.beginPath();
    ctx.moveTo(-11 * s, -22 * s);
    ctx.lineTo(11 * s, -22 * s);
    ctx.lineTo(7 * s, -38 * s);
    ctx.lineTo(-7 * s, -38 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(-13 * s, -28 * s, 4 * s, 9 * s);
    ctx.fillRect(9 * s, -28 * s, 4 * s, 9 * s);

    ctx.fillStyle = bike.suitColor;
    ctx.beginPath();
    ctx.roundRect(-14 * s, -58 * s, 28 * s, 26 * s, 7 * s);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-12 * s, -48 * s, 24 * s, 5 * s);

    ctx.strokeStyle = bike.suitColor;
    ctx.lineWidth = 6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13 * s, -52 * s);
    ctx.lineTo(-22 * s, -38 * s);
    ctx.moveTo(13 * s, -52 * s);
    ctx.lineTo(22 * s, -38 * s);
    ctx.stroke();

    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(-24 * s, -39 * s);
    ctx.lineTo(24 * s, -39 * s);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -68 * s, 11 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bike.suitColor;
    ctx.fillRect(-3 * s, -79 * s, 6 * s, 20 * s);

    ctx.font = `900 ${Math.max(10, Math.round(12 * s))}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = bike.isPlayer ? '#fffb00' : '#ffffff';
    ctx.fillText(bike.label, 0, -86 * s);

    ctx.restore();
}

function drawGame() {
    const w = canvas.width;
    const h = canvas.height;
    const theme = LEVEL_THEMES[state.level];
    const player = state.bikes[0];
    const camZ = player ? player.z - 220 : -260;

    const horizonY = h * 0.34;
    const roadBottomY = h;
    const centerX = w * 0.5;
    const roadTopHalfW = w * 0.14;
    const roadBottomHalfW = w * 0.46;

    drawScenery(w, h, horizonY, theme, camZ);

    ctx.fillStyle = theme.groundBase;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    const numSlices = 48;
    const viewDist = 1400;
    for (let i = numSlices - 1; i >= 0; i--) {
        const z1 = (i / numSlices) * viewDist - 140;
        const z2 = ((i + 1) / numSlices) * viewDist - 140;

        const p1 = projectTrackPoint(0, z1, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
        const p2 = projectTrackPoint(0, z2, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);

        const worldStripIndex = Math.floor((camZ + z1) / 90);
        const isAlt = Math.abs(worldStripIndex) % 2 === 0;

        ctx.fillStyle = isAlt ? theme.trackMain : theme.trackStripe;
        ctx.beginPath();
        ctx.moveTo(centerX - p1.halfWidth, p1.y);
        ctx.lineTo(centerX + p1.halfWidth, p1.y);
        ctx.lineTo(centerX + p2.halfWidth, p2.y);
        ctx.lineTo(centerX - p2.halfWidth, p2.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = theme.scenery === 'neon' ? 'rgba(0, 243, 255, 0.32)' : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = Math.max(1, 2 * p1.scale);
        [-0.5, 0, 0.5].forEach(laneX => {
            ctx.beginPath();
            ctx.moveTo(centerX + laneX * p1.halfWidth, p1.y);
            ctx.lineTo(centerX + laneX * p2.halfWidth, p2.y);
            ctx.stroke();
        });

        const railThick = Math.max(2, 7 * p1.scale);
        ctx.fillStyle = isAlt ? theme.railColor : theme.railPost;
        ctx.fillRect(centerX - p1.halfWidth - railThick * 1.4, p1.y - railThick * 1.6, railThick * 1.4, railThick * 1.8);
        ctx.fillRect(centerX + p1.halfWidth, p1.y - railThick * 1.6, railThick * 1.4, railThick * 1.8);
    }

    [0, theme.trackLength].forEach(lineZ => {
        const relZ = lineZ - camZ;
        if (relZ > -140 && relZ < viewDist) {
            const p = projectTrackPoint(0, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
            const bandH = Math.max(6, 22 * p.scale);
            const cols = 12;
            const cellW = (p.halfWidth * 2) / cols;
            for (let r = 0; r < 2; r++) {
                for (let c = 0; c < cols; c++) {
                    ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111827';
                    ctx.fillRect(
                        centerX - p.halfWidth + c * cellW,
                        p.y - bandH + r * (bandH / 2),
                        cellW + 0.5,
                        bandH / 2 + 0.5
                    );
                }
            }
        }
    });

    state.hazards.forEach(h => {
        const relZ = h.z - camZ;
        if (relZ < -120 || relZ > viewDist) return;

        const p = projectTrackPoint(h.x, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
        const stripW = h.width * p.halfWidth;
        const stripH = Math.max(8, (h.length * 0.35) * p.scale);

        ctx.save();
        if (h.type === 'spike') {
            ctx.fillStyle = '#1f2937';
            ctx.fillRect(p.x - stripW / 2, p.y - stripH * 0.4, stripW, stripH * 0.5);

            const numSpikes = 9;
            const step = stripW / numSpikes;
            for (let s = 0; s < numSpikes; s++) {
                const sx = p.x - stripW / 2 + s * step;
                ctx.fillStyle = s % 2 === 0 ? '#f3f4f6' : '#ff1e42';
                ctx.beginPath();
                ctx.moveTo(sx, p.y);
                ctx.lineTo(sx + step * 0.5, p.y - stripH * 1.1);
                ctx.lineTo(sx + step, p.y);
                ctx.closePath();
                ctx.fill();
            }
        } else if (h.type === 'speed') {
            ctx.fillStyle = 'rgba(0, 243, 255, 0.28)';
            ctx.strokeStyle = '#00f3ff';
            ctx.lineWidth = Math.max(1.5, 3 * p.scale);
            ctx.fillRect(p.x - stripW / 2, p.y - stripH, stripW, stripH);
            ctx.strokeRect(p.x - stripW / 2, p.y - stripH, stripW, stripH);

            ctx.strokeStyle = '#fffb00';
            ctx.lineWidth = Math.max(2, 4 * p.scale);
            for (let c = 0; c < 3; c++) {
                const cy = p.y - stripH * (0.22 + c * 0.28);
                ctx.beginPath();
                ctx.moveTo(p.x - stripW * 0.28, cy + stripH * 0.12);
                ctx.lineTo(p.x, cy - stripH * 0.12);
                ctx.lineTo(p.x + stripW * 0.28, cy + stripH * 0.12);
                ctx.stroke();
            }
        }
        ctx.restore();
    });

    state.loops.forEach(lp => {
        const relZ = lp.z - camZ;
        if (relZ < -140 || relZ > viewDist) return;

        const p = projectTrackPoint(0, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
        const loopRadius = Math.min(p.halfWidth * 0.85, 195 * p.scale);

        ctx.save();
        ctx.strokeStyle = theme.scenery === 'neon' ? '#00f3ff' : '#f59e0b';
        ctx.lineWidth = Math.max(6, 18 * p.scale);
        ctx.beginPath();
        ctx.arc(centerX, p.y - loopRadius, loopRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#111827';
        ctx.lineWidth = Math.max(3, 10 * p.scale);
        ctx.setLineDash([12 * p.scale, 10 * p.scale]);
        ctx.beginPath();
        ctx.arc(centerX, p.y - loopRadius, loopRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });

    const sortedBikes = [...state.bikes].sort((a, b) => b.z - a.z);
    sortedBikes.forEach(bike => {
        const relZ = bike.z - camZ;
        if (relZ < -150 || relZ > viewDist) return;
        const p = projectTrackPoint(bike.x, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
        drawDirtBike(bike, p.x, p.y, p.scale);
    });

    state.smokeParticles.forEach(sp => {
        const relZ = sp.z - camZ;
        if (relZ < -140 || relZ > viewDist) return;
        const p = projectTrackPoint(sp.x, relZ, camZ, horizonY, roadBottomY, roadTopHalfW, roadBottomHalfW, centerX);
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.alpha);
        ctx.fillStyle = sp.dark ? '#1f2937' : '#d1d5db';
        ctx.beginPath();
        ctx.arc(p.x, p.y - sp.yOffset * p.scale, sp.size * p.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

function gameLoop() {
    if (!state.isRunning) return;

    if (!state.isTransitioning && !state.isPaused) {
        state.frames++;
        updatePhysics();
        if (state.frames % 4 === 0) updateHUD();
    }

    drawGame();
    animationId = requestAnimationFrame(gameLoop);
}

// --- BUTTON BINDS ---
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);
document.getElementById('playAgainBtn').addEventListener('click', startGame);
document.getElementById('pauseBtn').addEventListener('click', togglePause);
document.getElementById('continueBtn').addEventListener('click', togglePause);
