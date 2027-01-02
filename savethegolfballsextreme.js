// --- Global Variables ---
let scene, camera, renderer, world, physicsMaterial;
let balls = [], walls = [], fallenWalls = [];
let floorParts = [];
let exclamationTexture;

// Audio State
let audioCtx = null;
let noiseBuffer = null;
let isMuted = false;
let lastBounceSoundTime = 0;

// Difficulty Profiles
const DIFFICULTY_SETTINGS = {
    easy: {
        gravityY: -10.4,
        linearDamping: 0.01,
        dropIntervalScale: 1.25,
        warningDuration: 2.5,
        dropImpulseScale: 0.72,
        tiltAccel: 3.4,
        tiltMaxVel: 0.85,
        glideDrag: 4.2,
        ballSpeedScale: 1.05
    },
    medium: {
        gravityY: -12.2,
        linearDamping: 0.008,
        dropIntervalScale: 1.0,
        warningDuration: 2.0,
        dropImpulseScale: 0.85,
        tiltAccel: 4.3,
        tiltMaxVel: 1.05,
        glideDrag: 4.6,
        ballSpeedScale: 1.22
    },
    difficult: {
        gravityY: -13.8,
        linearDamping: 0.005,
        dropIntervalScale: 0.78,
        warningDuration: 1.75,
        dropImpulseScale: 0.96,
        tiltAccel: 5.2,
        tiltMaxVel: 1.25,
        glideDrag: 5.0,
        ballSpeedScale: 1.38
    }
};
let currentDifficulty = 'medium';

// Game State
let gameState = 'start';
let currentRound = 0;
const roundTimes = [15, 10, 12, 14, 16, 18, 20, 22, 24, 26, 30];
const INITIAL_BALL_COUNT = 36;
let timeRemaining = 0;
let lastTimeUpdate = 0;
let physicsAccumulator = 0;
const FIXED_DT = 1 / 60;

let gameTime = 0;
let lastQueueTime = 0;

// Tutorial Demo Flags
let tutWarningQueued = false;
let tutBallsNudged = false;

// Sticky Gliding Platform Tilt State
let tiltX = 0;
let tiltZ = 0;
let tiltVelX = 0;
let tiltVelZ = 0;
const maxTilt = 0.42;
const heldDirections = { up: false, down: false, left: false, right: false };

// DOM
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time-display');
const roundEl = document.getElementById('round-display');
const roundLineEl = document.getElementById('round-line');
const tutorialBadgeEl = document.getElementById('tutorial-badge');
const uiEl = document.getElementById('ui');
const difficultyScreen = document.getElementById('difficulty-screen');
const statusScreen = document.getElementById('status-screen');
const statusTitle = document.getElementById('status-title');
const statusDesc = document.getElementById('status-desc');
const tutorialText = document.getElementById('tutorial-text');
const tutMsg = document.getElementById('tut-msg');
const controlsEl = document.getElementById('on-screen-controls');

// Buttons
const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const pauseBtn = document.getElementById('pause-btn');
const soundBtn = document.getElementById('sound-btn');
const nextRoundBtn = document.getElementById('next-round-btn');
const restartBtn = document.getElementById('restart-btn');
const difficultyBtns = document.querySelectorAll('.difficulty-btn');

function getDiffConfig() {
    return DIFFICULTY_SETTINGS[currentDifficulty] || DIFFICULTY_SETTINGS.medium;
}

function applyDifficultyPhysics() {
    if (!world) return;
    const cfg = getDiffConfig();
    world.gravity.set(0, cfg.gravityY, 0);
    balls.forEach(b => {
        b.body.linearDamping = cfg.linearDamping;
        b.body.angularDamping = 0.16;
    });
}

function syncControlsVisibility() {
    if (!controlsEl) return;
    const isOverlayOpen =
        gameState === 'start' ||
        gameState === 'difficulty' ||
        gameState === 'paused' ||
        gameState === 'gameover' ||
        gameState === 'transition';

    controlsEl.style.display = isOverlayOpen ? 'none' : 'flex';
}

function updateCameraFraming() {
    if (!camera) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / Math.max(height, 1);

    let distanceScale = 1;
    if (aspect < 0.75) {
        distanceScale = 1.95;
    } else if (aspect < 1.15) {
        distanceScale = 1.45;
    } else if (aspect < 1.45) {
        distanceScale = 1.15;
    }

    camera.position.set(0, 24 * distanceScale, 28 * distanceScale);
    camera.lookAt(0, 0, 0);
}

// --- Natural Web Audio SFX ---
function ensureAudioContext() {
    if (isMuted) return null;
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        audioCtx = new AudioContextClass();

        const sampleRate = audioCtx.sampleRate;
        noiseBuffer = audioCtx.createBuffer(1, sampleRate * 1.2, sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

function playFilteredNoise(duration, filterType, startFreq, endFreq, volume = 0.08) {
    const ctx = ensureAudioContext();
    if (!ctx || !noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, Math.random() * 0.5, duration);
}

function playSoftThud(startFreq, endFreq, duration, volume = 0.09) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
}

function playWarningSound() {
    playSoftThud(340, 220, 0.12, 0.06);
    setTimeout(() => playSoftThud(390, 250, 0.13, 0.05), 110);
}

function playCollapseSound() {
    playSoftThud(115, 38, 0.42, 0.14);
    playFilteredNoise(0.55, 'lowpass', 950, 140, 0.11);
}

function playBallDropSound() {
    playFilteredNoise(0.32, 'bandpass', 650, 180, 0.045);
}

function playBounceSound(intensity = 1) {
    const nowMs = performance.now();
    if (nowMs - lastBounceSoundTime < 95) return;
    lastBounceSoundTime = nowMs;
    const clamped = Math.min(Math.max(intensity, 0.15), 1);
    playSoftThud(240 + clamped * 120, 120, 0.075, 0.04 * clamped);
}

function playWinSound() {
    const notes = [392.0, 493.88, 587.33];
    notes.forEach((freq, idx) => {
        setTimeout(() => {
            playSoftThud(freq, freq * 0.98, 0.34, 0.065);
            playFilteredNoise(0.08, 'bandpass', freq * 2.5, freq * 1.2, 0.015);
        }, idx * 140);
    });
}

function playGameOverSound() {
    playSoftThud(210, 110, 0.35, 0.08);
    setTimeout(() => playSoftThud(145, 58, 0.5, 0.08), 190);
}

function updateSoundButtonUI() {
    if (!soundBtn) return;
    if (isMuted) {
        soundBtn.textContent = 'Sound: OFF (M)';
        soundBtn.classList.add('muted');
    } else {
        soundBtn.textContent = 'Sound: ON (M)';
        soundBtn.classList.remove('muted');
    }
}

function toggleMute() {
    isMuted = !isMuted;
    if (!isMuted) {
        ensureAudioContext();
        playSoftThud(320, 240, 0.09, 0.05);
    }
    updateSoundButtonUI();
}

// --- Initialization ---
function init() {
    if (!window.THREE || !window.CANNON) return;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd3d3d3);
    scene.fog = new THREE.Fog(0xd3d3d3, 28, 95);

    const width = window.innerWidth;
    const height = window.innerHeight;

    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 160);
    updateCameraFraming();

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(12, 24, 12);
    dirLight.castShadow = true;
    scene.add(dirLight);

    createWarningTexture();
    initPhysics();
    updateSoundButtonUI();
    syncControlsVisibility();
}

function initPhysics() {
    if (world || !window.CANNON) return;
    world = new CANNON.World();
    world.gravity.set(0, getDiffConfig().gravityY, 0);
    world.broadphase = new CANNON.NaiveBroadphase();
    world.solver.iterations = 16;
    world.allowSleep = false;

    physicsMaterial = new CANNON.Material('standard');
    const contactMaterial = new CANNON.ContactMaterial(
        physicsMaterial, physicsMaterial, { friction: 0.25, restitution: 0.08 }
    );
    world.addContactMaterial(contactMaterial);
}

function createWarningTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 200px Arial';
    ctx.fillStyle = '#ffff00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#000000';
    ctx.strokeText('!', 128, 128);
    ctx.fillText('!', 128, 128);
    exclamationTexture = new THREE.CanvasTexture(canvas);
}

function createBoxPart(w, h, d, x, y, z, isWall, options = {}) {
    const baseHex = options.colorHex ?? 0xff0000;
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.8 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const shape = new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2));
    const body = new CANNON.Body({ mass: 0, material: physicsMaterial });
    body.addShape(shape);
    body.position.set(x, y, z);
    body.type = CANNON.Body.KINEMATIC;
    world.addBody(body);

    let sprite = null;
    if (isWall) {
        const spriteMat = new THREE.SpriteMaterial({ map: exclamationTexture, depthTest: false });
        sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(3.6, 3.6, 1);
        sprite.position.set(0, 1.6, 0);
        sprite.visible = false;
        sprite.renderOrder = 999;
        mesh.add(sprite);
    }

    const part = {
        mesh,
        body,
        sprite,
        basePos: new THREE.Vector3(x, y, z),
        dims: { w, h, d },
        baseHex,
        isInnerWall: Boolean(options.isInnerWall),
        warningQueued: false,
        warningStartTime: 0
    };
    if (isWall) walls.push(part);
    return part;
}

function buildLevel() {
    if (!world || !scene) return;

    floorParts.forEach(part => {
        scene.remove(part.mesh);
        world.removeBody(part.body);
    });
    [...walls, ...fallenWalls].forEach(w => {
        scene.remove(w.mesh);
        world.removeBody(w.body);
    });
    balls.forEach(b => {
        scene.remove(b.mesh);
        world.removeBody(b.body);
    });

    floorParts = [];
    walls = [];
    fallenWalls = [];
    balls = [];
    tiltX = 0;
    tiltZ = 0;
    tiltVelX = 0;
    tiltVelZ = 0;
    physicsAccumulator = 0;
    clearHeldDirections();

    applyDifficultyPhysics();

    const floorColor = 0x475569;
    floorParts.push(createBoxPart(15.2, 0.8, 5.15, 0, -0.4, -4.95, false, { colorHex: floorColor }));
    floorParts.push(createBoxPart(15.2, 0.8, 5.15, 0, -0.4, 4.95, false, { colorHex: floorColor }));
    floorParts.push(createBoxPart(5.15, 0.8, 5.4, -4.95, -0.4, 0, false, { colorHex: floorColor }));
    floorParts.push(createBoxPart(5.15, 0.8, 5.4, 4.95, -0.4, 0, false, { colorHex: floorColor }));

    createBoxPart(15, 2.0, 0.5, 0, 1.0, -7.25, true, { colorHex: 0xdc2626, isInnerWall: false });
    createBoxPart(15, 2.0, 0.5, 0, 1.0, 7.25, true, { colorHex: 0xdc2626, isInnerWall: false });
    createBoxPart(0.5, 2.0, 14.0, -7.25, 1.0, 0, true, { colorHex: 0xdc2626, isInnerWall: false });
    createBoxPart(0.5, 2.0, 14.0, 7.25, 1.0, 0, true, { colorHex: 0xdc2626, isInnerWall: false });

    createBoxPart(5.2, 1.8, 0.5, 0, 0.9, -2.6, true, { colorHex: 0xd9480f, isInnerWall: true });
    createBoxPart(5.2, 1.8, 0.5, 0, 0.9, 2.6, true, { colorHex: 0xd9480f, isInnerWall: true });
    createBoxPart(0.5, 1.8, 4.7, -2.6, 0.9, 0, true, { colorHex: 0xd9480f, isInnerWall: true });
    createBoxPart(0.5, 1.8, 4.7, 2.6, 0.9, 0, true, { colorHex: 0xd9480f, isInnerWall: true });

    const ballGeo = new THREE.SphereGeometry(0.38, 24, 24);
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xccff00, roughness: 0.65 });
    const cfg = getDiffConfig();

    const spawnCoords = [
        [-5.4, -5.2], [0, -5.2], [5.4, -5.2],
        [-5.4, 0], [5.4, 0],
        [-5.4, 5.2], [0, 5.2], [5.4, 5.2]
    ];

    for (let i = 0; i < INITIAL_BALL_COUNT; i++) {
        const [bx, bz] = spawnCoords[i % spawnCoords.length];
        const mesh = new THREE.Mesh(ballGeo, ballMat);
        mesh.castShadow = true;
        scene.add(mesh);

        const shape = new CANNON.Sphere(0.38);
        const body = new CANNON.Body({
            mass: 1,
            material: physicsMaterial,
            linearDamping: cfg.linearDamping,
            angularDamping: 0.16
        });
        body.addShape(shape);
        const layer = Math.floor(i / spawnCoords.length);
        body.position.set(
            bx + (Math.random() - 0.5) * 0.9,
            1.4 + layer * 0.95,
            bz + (Math.random() - 0.5) * 0.9
        );
        body.addEventListener('collide', (e) => {
            const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
            if (impact > 2.2) playBounceSound(impact / 12);
        });
        world.addBody(body);
        balls.push({ mesh, body, fellLogged: false });
    }
    if (scoreEl) scoreEl.innerText = INITIAL_BALL_COUNT;
}

// --- Instant Sticky Glide Input Logic ---
function clearSimulatedArrows() {
    document.querySelectorAll('.arrow-btn.simulated-active').forEach(btn => {
        btn.classList.remove('simulated-active');
    });
}

function clearHeldDirections() {
    heldDirections.up = false;
    heldDirections.down = false;
    heldDirections.left = false;
    heldDirections.right = false;
    clearSimulatedArrows();
}

function applyImmediateKick(dirKey) {
    const cfg = getDiffConfig();
    const kick = cfg.tiltMaxVel * 0.35;
    if (dirKey === 'up') tiltVelX = Math.max(-cfg.tiltMaxVel, tiltVelX - kick);
    if (dirKey === 'down') tiltVelX = Math.min(cfg.tiltMaxVel, tiltVelX + kick);
    if (dirKey === 'left') tiltVelZ = Math.max(-cfg.tiltMaxVel, tiltVelZ - kick);
    if (dirKey === 'right') tiltVelZ = Math.min(cfg.tiltMaxVel, tiltVelZ + kick);
}

function setupInputs() {
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (key === 'p') togglePause();
        if (key === 'm') toggleMute();
        if (gameState !== 'playing') return;
        const map = {
            ArrowUp: 'up',
            ArrowDown: 'down',
            ArrowLeft: 'left',
            ArrowRight: 'right'
        };
        const dirKey = map[e.key];
        if (!dirKey) return;
        if (!heldDirections[dirKey]) {
            heldDirections[dirKey] = true;
            applyImmediateKick(dirKey);
        }
    });

    window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowUp') heldDirections.up = false;
        if (e.key === 'ArrowDown') heldDirections.down = false;
        if (e.key === 'ArrowLeft') heldDirections.left = false;
        if (e.key === 'ArrowRight') heldDirections.right = false;
    });

    const bindDir = (id, dirKey) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        const down = (e) => {
            e.preventDefault();
            if (gameState !== 'playing') return;
            heldDirections[dirKey] = true;
            btn.classList.add('simulated-active');
            applyImmediateKick(dirKey);
        };
        const up = () => {
            heldDirections[dirKey] = false;
            btn.classList.remove('simulated-active');
        };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('lostpointercapture', up);
    };

    bindDir('btn-up', 'up');
    bindDir('btn-down', 'down');
    bindDir('btn-left', 'left');
    bindDir('btn-right', 'right');

    window.addEventListener('pointerup', clearHeldDirections);
    window.addEventListener('pointercancel', clearHeldDirections);
    window.addEventListener('blur', clearHeldDirections);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearHeldDirections();
    });

    window.addEventListener('resize', () => {
        if (!camera || !renderer) return;
        const width = window.innerWidth;
        const height = window.innerHeight;
        camera.aspect = width / height;
        updateCameraFraming();
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
        syncControlsVisibility();
    });
}

// --- Game Flow Control ---
function startRound(roundNum) {
    clearHeldDirections();
    currentRound = roundNum;
    timeRemaining = roundTimes[roundNum];
    gameTime = 0;
    lastQueueTime = 0;
    tutWarningQueued = false;
    tutBallsNudged = false;

    if (timeEl) timeEl.innerText = timeRemaining;
    buildLevel();

    if (roundNum === 0) {
        if (roundLineEl) roundLineEl.style.display = 'none';
        if (roundEl) roundEl.innerText = '';
        if (tutorialBadgeEl) tutorialBadgeEl.style.display = 'block';
        gameState = 'tutorial';
        if (tutorialText) tutorialText.style.display = 'block';
    } else {
        if (roundLineEl) roundLineEl.style.display = '';
        if (roundEl) roundEl.innerText = roundNum;
        if (tutorialBadgeEl) tutorialBadgeEl.style.display = 'none';
        gameState = 'playing';
        if (tutorialText) tutorialText.style.display = 'none';
    }
    syncControlsVisibility();
}

function openDifficultySelect() {
    clearHeldDirections();
    gameState = 'difficulty';
    if (tutorialBadgeEl) tutorialBadgeEl.style.display = 'none';
    if (tutorialText) tutorialText.style.display = 'none';
    if (statusScreen) statusScreen.style.display = 'none';
    if (difficultyScreen) difficultyScreen.style.display = 'flex';
    syncControlsVisibility();
    playWinSound();
}

function queueWallDrop(specificWall = null) {
    const availableWalls = walls.filter(w => !w.warningQueued);
    if (availableWalls.length === 0) return null;
    if (gameState === 'playing' && currentRound === 1) return null;

    const wall = specificWall || availableWalls[Math.floor(Math.random() * availableWalls.length)];
    wall.warningQueued = true;
    wall.warningStartTime = gameTime;
    wall.sprite.visible = true;
    playWarningSound();
    return wall;
}

function executePhysicalDrop(wall) {
    const idx = walls.indexOf(wall);
    if (idx === -1) return;
    walls.splice(idx, 1);

    const pos = wall.body.position.clone();
    const quat = wall.body.quaternion.clone();

    world.removeBody(wall.body);
    const { w, h, d } = wall.dims;
    const newBody = new CANNON.Body({ mass: 5, material: physicsMaterial });
    newBody.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
    newBody.position.copy(pos);
    newBody.quaternion.copy(quat);

    const dirSign = wall.isInnerWall ? -1 : 1;
    const localOutward = new CANNON.Vec3(0, 0, 0);
    if (w > d) {
        localOutward.set(0, 0, (wall.basePos.z > 0 ? 1 : -1) * dirSign);
    } else {
        localOutward.set((wall.basePos.x > 0 ? 1 : -1) * dirSign, 0, 0);
    }

    const cfg = getDiffConfig();
    const baseForce = wall.isInnerWall ? 12 : 16;
    const localForce = localOutward.scale(baseForce * cfg.dropImpulseScale);
    const topCenterLocal = new CANNON.Vec3(0, h / 2, 0);

    world.addBody(newBody);
    newBody.applyLocalImpulse(localForce, topCenterLocal);

    wall.body = newBody;
    wall.sprite.visible = false;
    wall.mesh.material.color.setHex(wall.baseHex);
    fallenWalls.push(wall);
    playCollapseSound();
}

function processTutorial() {
    clearSimulatedArrows();

    if (timeRemaining > 11) {
        if (tutMsg) tutMsg.innerText = 'Watch the outer & hollow inner walls!';
    } else if (timeRemaining > 6) {
        if (tutMsg) tutMsg.innerText = 'Warning! Outer wall collapsing & balls falling!';
        if (!tutWarningQueued) {
            const outerWall = walls.find(w => !w.isInnerWall && w.basePos.z > 0);
            if (outerWall) queueWallDrop(outerWall);
            tutWarningQueued = true;
        }
        if (!tutBallsNudged && timeRemaining < 9.5) {
            const candidates = balls.filter(b => b.body.position.z > 4.2);
            for (let i = 0; i < Math.min(2, candidates.length); i++) {
                candidates[i].body.velocity.set(0, -1, 3.2);
            }
            tutBallsNudged = true;
        }
        tiltX = Math.min(maxTilt * 0.7, tiltX + 0.015);
        const btnDown = document.getElementById('btn-down');
        if (btnDown) btnDown.classList.add('simulated-active');
    } else {
        if (tutMsg) tutMsg.innerText = 'Glides smoothly & holds until steered again!';
        tiltZ = Math.max(-maxTilt * 0.7, tiltZ - 0.015);
        const btnLeft = document.getElementById('btn-left');
        if (btnLeft) btnLeft.classList.add('simulated-active');
    }
}

function checkWinLoss(activeBalls) {
    clearHeldDirections();
    if (activeBalls === 0) {
        gameState = 'gameover';
        statusTitle.innerText = 'GAME OVER';
        statusTitle.style.color = 'red';
        statusDesc.innerText = `You lost all balls on Round ${currentRound}.`;
        resumeBtn.style.display = 'none';
        nextRoundBtn.style.display = 'none';
        restartBtn.style.display = 'inline-block';
        statusScreen.style.display = 'flex';
        syncControlsVisibility();
        playGameOverSound();
    } else if (timeRemaining <= 0) {
        gameState = 'transition';
        if (currentRound === 10) {
            statusTitle.innerText = 'YOU WIN!';
            statusTitle.style.color = '#a4cc00';
            statusDesc.innerText = 'You survived all 10 Extreme rounds. Incredible job!';
            resumeBtn.style.display = 'none';
            nextRoundBtn.style.display = 'none';
            restartBtn.style.display = 'inline-block';
        } else {
            statusTitle.innerText = `Round ${currentRound} Passed!`;
            statusTitle.style.color = 'white';
            statusDesc.innerText = `${activeBalls} balls saved. Ready for the next round?`;
            resumeBtn.style.display = 'none';
            restartBtn.style.display = 'none';
            nextRoundBtn.style.display = 'inline-block';
        }
        statusScreen.style.display = 'flex';
        syncControlsVisibility();
        playWinSound();
    }
}

function togglePause() {
    if (gameState === 'playing') {
        clearHeldDirections();
        gameState = 'paused';
        statusTitle.innerText = 'PAUSED';
        statusTitle.style.color = 'white';
        statusDesc.innerText = "Press 'P' or click Resume to continue.";
        resumeBtn.style.display = 'inline-block';
        nextRoundBtn.style.display = 'none';
        restartBtn.style.display = 'none';
        statusScreen.style.display = 'flex';
        pauseBtn.innerText = 'Resume (P)';
        syncControlsVisibility();
    } else if (gameState === 'paused') {
        clearHeldDirections();
        gameState = 'playing';
        statusScreen.style.display = 'none';
        pauseBtn.innerText = 'Pause (P)';
        lastTimeUpdate = performance.now();
        syncControlsVisibility();
    }
}

function updateGlidingTilt(cfg, dt) {
    if (gameState === 'tutorial') {
        processTutorial();
        return;
    }

    const inputX = (heldDirections.down ? 1 : 0) - (heldDirections.up ? 1 : 0);
    const inputZ = (heldDirections.right ? 1 : 0) - (heldDirections.left ? 1 : 0);

    if (inputX !== 0) {
        tiltVelX += inputX * cfg.tiltAccel * dt;
    } else {
        tiltVelX *= Math.exp(-cfg.glideDrag * dt);
        if (Math.abs(tiltVelX) < 0.002) tiltVelX = 0;
    }

    if (inputZ !== 0) {
        tiltVelZ += inputZ * cfg.tiltAccel * dt;
    } else {
        tiltVelZ *= Math.exp(-cfg.glideDrag * dt);
        if (Math.abs(tiltVelZ) < 0.002) tiltVelZ = 0;
    }

    tiltVelX = Math.max(-cfg.tiltMaxVel, Math.min(cfg.tiltMaxVel, tiltVelX));
    tiltVelZ = Math.max(-cfg.tiltMaxVel, Math.min(cfg.tiltMaxVel, tiltVelZ));

    tiltX += tiltVelX * dt;
    tiltZ += tiltVelZ * dt;

    if (tiltX > maxTilt) {
        tiltX = maxTilt;
        if (tiltVelX > 0) tiltVelX = 0;
    } else if (tiltX < -maxTilt) {
        tiltX = -maxTilt;
        if (tiltVelX < 0) tiltVelX = 0;
    }

    if (tiltZ > maxTilt) {
        tiltZ = maxTilt;
        if (tiltVelZ > 0) tiltVelZ = 0;
    } else if (tiltZ < -maxTilt) {
        tiltZ = -maxTilt;
        if (tiltVelZ < 0) tiltVelZ = 0;
    }
}

function stepPhysicsSubstep(cfg) {
    gameTime += FIXED_DT;

    if (gameState === 'playing') {
        let baseInterval = Math.max(6.2 - (currentRound * 0.45), 2.0);
        if (currentRound === 2) baseInterval = 7.5;
        const dropInterval = baseInterval * cfg.dropIntervalScale;

        if (currentRound > 1 && gameTime - lastQueueTime >= dropInterval) {
            queueWallDrop();
            lastQueueTime = gameTime;
        }
    }

    for (let i = walls.length - 1; i >= 0; i--) {
        const w = walls[i];
        if (w.warningQueued) {
            const elapsed = gameTime - w.warningStartTime;
            if (elapsed >= cfg.warningDuration) {
                executePhysicalDrop(w);
            } else {
                const phase = Math.floor(elapsed / (cfg.warningDuration / 6));
                w.mesh.material.color.setHex(phase % 2 === 0 ? 0xffffff : w.baseHex);
            }
        }
    }

    const euler = new THREE.Euler(tiltX, 0, tiltZ);
    const quat = new THREE.Quaternion().setFromEuler(euler);

    [...floorParts, ...walls].forEach(part => {
        if (!part) return;
        const pos = part.basePos.clone();
        pos.applyQuaternion(quat);
        part.body.position.copy(pos);
        part.body.quaternion.copy(quat);
    });

    const maxSpeed = 13.5 * cfg.ballSpeedScale;
    balls.forEach(b => {
        if (b.body.position.y > -5) {
            b.body.velocity.x *= 1 + (cfg.ballSpeedScale - 1) * 0.12;
            b.body.velocity.z *= 1 + (cfg.ballSpeedScale - 1) * 0.12;
            const speed = b.body.velocity.length();
            if (speed > maxSpeed) {
                b.body.velocity.scale(maxSpeed / speed, b.body.velocity);
            }
        }
    });

    world.step(FIXED_DT);
}

// --- Animation Loop ---
function animate(time) {
    requestAnimationFrame(animate);

    if (world && (gameState === 'playing' || gameState === 'tutorial')) {
        if (lastTimeUpdate === 0) lastTimeUpdate = time;
        const dt = Math.min((time - lastTimeUpdate) / 1000, 0.05);
        lastTimeUpdate = time;

        timeRemaining -= dt;
        if (timeRemaining < 0) timeRemaining = 0;
        if (timeEl) timeEl.innerText = Math.ceil(timeRemaining);

        const cfg = getDiffConfig();
        updateGlidingTilt(cfg, dt);

        physicsAccumulator += dt;
        while (physicsAccumulator >= FIXED_DT) {
            stepPhysicsSubstep(cfg);
            physicsAccumulator -= FIXED_DT;
        }

        [...floorParts, ...walls].forEach(part => {
            if (!part) return;
            part.mesh.position.copy(part.body.position);
            part.mesh.quaternion.copy(part.body.quaternion);
        });

        for (let i = fallenWalls.length - 1; i >= 0; i--) {
            const fw = fallenWalls[i];
            fw.mesh.position.copy(fw.body.position);
            fw.mesh.quaternion.copy(fw.body.quaternion);
            if (fw.body.position.y < -30) {
                world.removeBody(fw.body);
                scene.remove(fw.mesh);
                fallenWalls.splice(i, 1);
            }
        }

        let activeBalls = 0;
        for (let i = balls.length - 1; i >= 0; i--) {
            const ball = balls[i];
            ball.mesh.position.copy(ball.body.position);
            ball.mesh.quaternion.copy(ball.body.quaternion);
            if (ball.body.position.y > -5) {
                activeBalls++;
            } else {
                if (!ball.fellLogged) {
                    ball.fellLogged = true;
                    playBallDropSound();
                }
                if (ball.body.position.y < -30) {
                    world.removeBody(ball.body);
                    scene.remove(ball.mesh);
                    balls.splice(i, 1);
                }
            }
        }
        if (scoreEl) scoreEl.innerText = activeBalls;

        if (gameState === 'playing') {
            checkWinLoss(activeBalls);
        } else if (gameState === 'tutorial' && timeRemaining <= 0) {
            openDifficultySelect();
        }
    } else {
        lastTimeUpdate = time;
    }

    if (renderer && scene && camera) {
        renderer.render(scene, camera);
    }
}

// --- Event Listeners ---
if (startBtn) {
    startBtn.addEventListener('click', () => {
        ensureAudioContext();
        const startScreen = document.getElementById('start-screen');
        if (startScreen) startScreen.style.display = 'none';
        if (uiEl) uiEl.style.display = 'flex';
        startRound(0);
    });
}

difficultyBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        currentDifficulty = btn.getAttribute('data-difficulty') || 'medium';
        if (difficultyScreen) difficultyScreen.style.display = 'none';
        startRound(1);
    });
});

if (soundBtn) soundBtn.addEventListener('click', toggleMute);
if (resumeBtn) resumeBtn.addEventListener('click', togglePause);
if (pauseBtn) pauseBtn.addEventListener('click', togglePause);
if (nextRoundBtn) {
    nextRoundBtn.addEventListener('click', () => {
        if (statusScreen) statusScreen.style.display = 'none';
        startRound(currentRound + 1);
    });
}
if (restartBtn) {
    restartBtn.addEventListener('click', () => {
        openDifficultySelect();
    });
}

setupInputs();
init();
requestAnimationFrame(animate);
