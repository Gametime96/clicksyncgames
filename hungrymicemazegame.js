// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const uiLevel = document.getElementById('val-level');
const uiFloor = document.getElementById('val-floor');
const uiTime = document.getElementById('val-time');
const uiLives = document.getElementById('val-lives');
const btnPause = document.getElementById('btn-pause');
const btnMute = document.getElementById('btn-mute');
const muteIcon = document.getElementById('mute-icon');
const muteLabel = document.getElementById('mute-label');
const elevatorHud = document.getElementById('elevator-hud');

const overlays = {
    overview: document.getElementById('overlay-overview'),
    difficulty: document.getElementById('overlay-difficulty'),
    transition: document.getElementById('overlay-level-transition'),
    pause: document.getElementById('overlay-pause'),
    timeup: document.getElementById('overlay-timeup'),
    levelcomplete: document.getElementById('overlay-levelcomplete'),
    gameover: document.getElementById('overlay-gameover'),
    victory: document.getElementById('overlay-victory')
};

// --- Constants ---
const MAX_LEVELS = 9;
const LEVEL_TIME = 60;
const CELL = 5.5;
const WALL_H = 11.0;
const FLOOR_H = 12.0;
const MOUSE_RADIUS = 0.72;
const CAM_MARGIN = 0.75;

const DIFF_CONFIG = {
    easy:   { label: 'Cheddar-EZ',            speed: 8.5 },
    medium: { label: 'Mozza-Medium',          speed: 10.5 },
    hard:   { label: 'Hard as Sharp Cheddar', speed: 13.0 }
};

// --- Game State ---
let gameState = 'INIT';
let difficulty = 'medium';
let level = 1;
let lives = 3;
let timeLeft = LEVEL_TIME;
let isMuted = false;
let currentFloor = 1;

const keys = { up: false, down: false, left: false, right: false };

// --- Three.js Scene ---
let scene, camera, renderer, levelGroup;
let mouseGroup, cheeseGroup, tailPivot;
let wallBoxes = [];
let rampZones = [];
let elevatorZone = null;
let lastTime = 0;
let stepTimer = 0;
let walkPhase = 0;
let mousePos = { x: 0, y: 0, z: 0, yaw: Math.PI };

// --- Web Audio ---
let audioCtx = null;
function ensureAudio() {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}
function playTone(f1, f2, dur, vol, type = 'sine') {
    if (isMuted) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + dur);
}
const sfxStep = () => playTone(180 + Math.random() * 70, 110, 0.04, 0.02, 'triangle');
const sfxCheese = () => {
    playTone(523, 659, 0.14, 0.08);
    setTimeout(() => playTone(659, 784, 0.18, 0.08), 120);
    setTimeout(() => playTone(784, 1046, 0.25, 0.09), 250);
};
const sfxTimeUp = () => playTone(280, 110, 0.35, 0.08, 'sawtooth');
const sfxElevator = () => playTone(220, 440, 0.22, 0.06, 'sine');

function toggleMute() {
    isMuted = !isMuted;
    btnMute.classList.toggle('muted', isMuted);
    muteIcon.textContent = isMuted ? '🔇' : '🔊';
    muteLabel.textContent = isMuted ? 'Muted (M)' : 'Sound (M)';
    if (!isMuted) playTone(440, 560, 0.08, 0.05);
}

// --- 3-Slide Overview ---
const SLIDES = [
    {
        badge: 'Slide 1 of 3',
        icon: '🐭 🏛️ 🧀',
        title: 'Explore the 3D Maze',
        desc: 'Use Arrow Keys, WASD, or the on-screen buttons to sprint through enclosed tall-walled corridors!'
    },
    {
        badge: 'Slide 2 of 3',
        icon: '⬅️ ➡️ 🪜 🛗',
        title: 'Guess Left or Right',
        desc: 'Level 1 is Left → Right → Left to the glowing cheese. Level 2 adds an enclosed bi-level staircase, and Level 9 adds a 3-floor elevator!'
    },
    {
        badge: 'Slide 3 of 3',
        icon: '⏱️ 60s ❤️ 🔊',
        title: 'Beat the 60-Second Clock',
        desc: 'You have 60 seconds per level and 3 lives total. At 10 seconds left, the timer enlarges! Press P to Pause or M to Mute.'
    }
];
let currentSlide = 0;

function renderSlide(idx) {
    currentSlide = idx;
    const s = SLIDES[idx];
    document.getElementById('slide-badge').textContent = s.badge;
    document.getElementById('slide-icon').textContent = s.icon;
    document.getElementById('slide-title').textContent = s.title;
    document.getElementById('slide-desc').textContent = s.desc;
    document.querySelectorAll('.slide-dots .dot').forEach((d, i) => d.classList.toggle('active', i === idx));
    document.getElementById('btn-slide-prev').classList.toggle('hidden', idx === 0);
    document.getElementById('btn-slide-next').textContent = idx === SLIDES.length - 1 ? 'Pick Difficulty' : 'Next';
}

// --- Three.js Setup ---
function initThree() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3e220f);
    scene.fog = new THREE.Fog(0x3e220f, 18, 52);

    camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 150);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xfff8e7, 0x8b6f4e, 0.95);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(16, 42, 20);
    dir.castShadow = true;
    scene.add(dir);

    levelGroup = new THREE.Group();
    scene.add(levelGroup);

    buildMouseMesh();
    buildCheeseMesh();

    window.addEventListener('resize', onResize);
}

function onResize() {
    if (!renderer || !container) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

// --- Higher-Definition 3D Mouse (Smooth back, no feet, shorter tail) ---
function buildMouseMesh() {
    mouseGroup = new THREE.Group();
    mouseGroup.rotation.order = 'YXZ';

    const furMat = new THREE.MeshStandardMaterial({ color: 0x7b838e, roughness: 0.78, metalness: 0.04 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xd5d9de, roughness: 0.88 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf2a1b3, roughness: 0.52 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.15 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const whiskerMat = new THREE.LineBasicMaterial({ color: 0x2b2d30, transparent: true, opacity: 0.85 });

    // Torso (smooth high-segment ellipsoid)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 22), furMat);
    body.scale.set(0.95, 0.72, 1.38);
    body.position.set(0, 0.44, 0);
    body.castShadow = true;
    mouseGroup.add(body);

    // Soft belly patch
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), bellyMat);
    belly.scale.set(0.84, 0.42, 1.24);
    belly.position.set(0, 0.25, 0.04);
    mouseGroup.add(belly);

    // Head & tapered snout
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), furMat);
    head.scale.set(0.9, 0.78, 1.15);
    head.position.set(0, 0.52, 0.76);
    head.castShadow = true;
    mouseGroup.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 20), furMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.0, 1.0, 0.85);
    snout.position.set(0, 0.46, 1.14);
    mouseGroup.add(snout);

    // Rounded ears with rim & soft pink interior
    const earGeo = new THREE.CylinderGeometry(0.25, 0.23, 0.08, 24);
    const earL = new THREE.Mesh(earGeo, furMat);
    earL.rotation.x = Math.PI / 2 - 0.15;
    earL.rotation.z = 0.25;
    earL.position.set(-0.34, 0.89, 0.62);
    earL.castShadow = true;

    const earR = earL.clone();
    earR.rotation.z = -0.25;
    earR.position.x = 0.34;
    mouseGroup.add(earL, earR);

    const innerGeo = new THREE.CylinderGeometry(0.16, 0.15, 0.09, 20);
    const inL = new THREE.Mesh(innerGeo, pinkMat);
    inL.rotation.copy(earL.rotation);
    inL.position.set(-0.34, 0.89, 0.635);

    const inR = inL.clone();
    inR.rotation.copy(earR.rotation);
    inR.position.x = 0.34;
    mouseGroup.add(inL, inR);

    // Sculpted pink nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), pinkMat);
    nose.scale.set(1.15, 0.85, 1.0);
    nose.position.set(0, 0.46, 1.38);
    mouseGroup.add(nose);

    // Glossy eyes with white highlight glints
    const eyeGeo = new THREE.SphereGeometry(0.075, 14, 12);
    const glintGeo = new THREE.SphereGeometry(0.022, 8, 8);

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.19, 0.66, 1.02);
    const glintL = new THREE.Mesh(glintGeo, glintMat);
    glintL.position.set(-0.22, 0.69, 1.07);

    const eyeR = eyeL.clone();
    eyeR.position.x = 0.19;
    const glintR = glintL.clone();
    glintR.position.x = 0.22;
    mouseGroup.add(eyeL, eyeR, glintL, glintR);

    // Fine whiskers (3 per side)
    const sides = [-1, 1];
    sides.forEach(s => {
        for (let i = -1; i <= 1; i++) {
            const pts = [
                new THREE.Vector3(s * 0.14, 0.44 + i * 0.025, 1.24),
                new THREE.Vector3(s * 0.56, 0.42 + i * 0.08, 1.28 - Math.abs(i) * 0.06)
            ];
            const wGeo = new THREE.BufferGeometry().setFromPoints(pts);
            mouseGroup.add(new THREE.Line(wGeo, whiskerMat));
        }
    });

    // Shorter, smooth curved tail attached at rear base pivot
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.27, -0.78);

    const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.03, -0.26),
        new THREE.Vector3(0, -0.05, -0.54),
        new THREE.Vector3(0, -0.04, -0.78)
    ]);
    const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.046, 12, false);
    const tailMesh = new THREE.Mesh(tailGeo, pinkMat);
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), pinkMat);
    tip.position.set(0, -0.04, -0.78);
    tailPivot.add(tip);

    mouseGroup.add(tailPivot);
    scene.add(mouseGroup);
}

function buildCheeseMesh() {
    cheeseGroup = new THREE.Group();
    const cheeseMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.6,
        roughness: 0.28
    });
    const shape = new THREE.Shape();
    shape.moveTo(-0.9, -0.5);
    shape.lineTo(0.9, -0.5);
    shape.lineTo(0.9, 0.5);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05 });
    geo.center();
    cheeseGroup.add(new THREE.Mesh(geo, cheeseMat));

    const glow = new THREE.PointLight(0xfacc15, 2.0, 14);
    glow.position.set(0, 0.8, 0);
    cheeseGroup.add(glow);

    scene.add(cheeseGroup);
}

// --- Geometry Helpers ---
const wallMat = new THREE.MeshStandardMaterial({ color: 0x6b3c1c, roughness: 0.85 });
const floorMat = new THREE.MeshStandardMaterial({ color: 0xf5ebdc, roughness: 0.9 });
const rampMat = new THREE.MeshStandardMaterial({ color: 0xc29b70, roughness: 0.75 });

function addFloorPlane(cx, cz, w, d, y = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), floorMat);
    mesh.position.set(cx, y - 0.2, cz);
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
}

function addWallBox(cx, cz, w, d, y = 0, h = WALL_H, floor = 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    mesh.position.set(cx, y + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    levelGroup.add(mesh);
    wallBoxes.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        floor
    });
}

function buildGridFloor(grid, yOffset, floorNum) {
    const rows = grid.length;
    const cols = grid[0].length;
    const offX = -(cols * CELL) / 2;
    const offZ = -(rows * CELL) / 2;

    addFloorPlane(0, 0, cols * CELL, rows * CELL, yOffset);

    let start = null, cheese = null;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const ch = grid[r][c];
            const wx = offX + (c + 0.5) * CELL;
            const wz = offZ + (r + 0.5) * CELL;
            if (ch === '#') {
                addWallBox(wx, wz, CELL, CELL, yOffset, WALL_H, floorNum);
            } else if (ch === 'S') {
                start = { x: wx, z: wz, y: yOffset };
            } else if (ch === 'C') {
                cheese = { x: wx, z: wz, y: yOffset + 1.5 };
            }
        }
    }
    return { start, cheese };
}

// --- Enclosed Level Builders ---
function buildLevel(lvl) {
    while (levelGroup.children.length > 0) levelGroup.remove(levelGroup.children[0]);
    wallBoxes = [];
    rampZones = [];
    elevatorZone = null;
    elevatorHud.classList.add('hidden');
    currentFloor = 1;

    let spawn = { x: 0, y: 0, z: 0 };
    let goal = { x: 0, y: 1.5, z: -12 };

    if (lvl === 1) {
        const l1 = [
            "#############",
            "#C..#...#...#",
            "#...#.#.#.#.#",
            "#.###.#.#.#.#",
            "#.....#...#.#",
            "###.#######.#",
            "#...#.......#",
            "#.###.#####.#",
            "#.....#.....#",
            "#####.#######",
            "#.....S.....#",
            "#############"
        ];
        const res = buildGridFloor(l1, 0, 1);
        spawn = res.start;
        goal = res.cheese;
    } else if (lvl === 2) {
        const f1W = 36, f1D = 26;
        addFloorPlane(0, 0, f1W, f1D, 0);
        addWallBox(0, f1D / 2, f1W + 2, 2, 0, WALL_H, 1);
        addWallBox(-f1W / 2, 0, 2, f1D + 2, 0, WALL_H, 1);
        addWallBox(-6, -f1D / 2, f1W - 12, 2, 0, WALL_H, 1);
        addWallBox(f1W / 2, 0, 2, f1D + 2, 0, WALL_H, 1);
        addWallBox(-4, 2, 16, 2, 0, WALL_H, 1);

        const rampW = 6.5, rampL = 14;
        const rx = f1W / 2 - 4.25;
        const rz = -f1D / 2 - rampL / 2;
        const rampThickness = 0.5;
        const slopeAngle = Math.atan2(FLOOR_H, rampL);
        const rampMesh = new THREE.Mesh(
            new THREE.BoxGeometry(rampW, rampThickness, Math.hypot(rampL, FLOOR_H)),
            rampMat
        );
        rampMesh.rotation.x = slopeAngle;
        // Shift down by half thickness perpendicular to the slope so TOP face runs from y=0 to y=FLOOR_H
        rampMesh.position.set(
            rx,
            FLOOR_H / 2 - (rampThickness / 2) * Math.cos(slopeAngle),
            rz
        );
        levelGroup.add(rampMesh);

        addWallBox(rx - rampW / 2 - 1, rz, 2, rampL + 2, 0, FLOOR_H + WALL_H, 1);
        addWallBox(rx + rampW / 2 + 1, rz, 2, rampL + 2, 0, FLOOR_H + WALL_H, 1);
        addWallBox(rx - rampW / 2 - 1, rz, 2, rampL + 2, 0, FLOOR_H + WALL_H, 2);
        addWallBox(rx + rampW / 2 + 1, rz, 2, rampL + 2, 0, FLOOR_H + WALL_H, 2);

        rampZones.push({
            minX: rx - rampW / 2, maxX: rx + rampW / 2,
            minZ: rz - rampL / 2, maxZ: rz + rampL / 2,
            zStart: rz + rampL / 2, zEnd: rz - rampL / 2,
            yStart: 0, yEnd: FLOOR_H,
            slopeAngle
        });

        const f2W = 30, f2D = 20;
        const f2Cx = 2, f2Cz = -f1D / 2 - rampL - f2D / 2;
        addFloorPlane(f2Cx, f2Cz, f2W, f2D, FLOOR_H);
        addWallBox(f2Cx, f2Cz - f2D / 2, f2W + 2, 2, FLOOR_H, WALL_H, 2);
        addWallBox(f2Cx - f2W / 2, f2Cz, 2, f2D + 2, FLOOR_H, WALL_H, 2);
        addWallBox(f2Cx + f2W / 2, f2Cz, 2, f2D + 2, FLOOR_H, WALL_H, 2);
        addWallBox(f2Cx - 4.2, f2Cz + f2D / 2, f2W - 8.4, 2, FLOOR_H, WALL_H, 2);

        spawn = { x: -8, y: 0, z: 8 };
        goal = { x: -6, y: FLOOR_H + 1.5, z: f2Cz - 2 };
    } else if (lvl === MAX_LEVELS) {
        const rW = 28, rD = 20;
        for (let fl = 1; fl <= 3; fl++) {
            const y = (fl - 1) * FLOOR_H;
            addFloorPlane(0, 0, rW, rD, y);
            addWallBox(0, -rD / 2, rW + 2, 2, y, WALL_H, fl);
            addWallBox(0, rD / 2, rW + 2, 2, y, WALL_H, fl);
            addWallBox(-rW / 2, 0, 2, rD + 2, y, WALL_H, fl);
            addWallBox(rW / 2, 0, 2, rD + 2, y, WALL_H, fl);
        }

        const ex = 6, ez = 0;
        const elevMesh = new THREE.Mesh(
            new THREE.BoxGeometry(6, 0.5, 6),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 })
        );
        elevMesh.position.set(ex, 0.05, ez);
        levelGroup.add(elevMesh);

        elevatorZone = {
            x: ex, z: ez, radius: 3.4,
            currentY: 0, targetY: 0,
            floor: 1, mesh: elevMesh
        };

        spawn = { x: -7, y: 0, z: 2 };
        goal = { x: -7, y: FLOOR_H * 2 + 1.5, z: -2 };
    } else {
        const patterns = [
            [
                "#############",
                "#C..#...#...#",
                "###.#.#.#.#.#",
                "#...#.#.#.#.#",
                "#.###.#.#.#.#",
                "#.#...#...#.#",
                "#.#.#######.#",
                "#.#.....#...#",
                "#.#####.#.###",
                "#...#...#...#",
                "###.#.#####.#",
                "#...#S......#",
                "#############"
            ],
            [
                "###############",
                "#C..#...#...#.#",
                "#.###.#.#.#.#.#",
                "#.#...#...#...#",
                "#.#.#####.###.#",
                "#.#.....#.....#",
                "#.#####.#####.#",
                "#.....#.#...#.#",
                "#####.#.#.#.#.#",
                "#.....#...#S..#",
                "###############"
            ]
        ];
        const res = buildGridFloor(patterns[lvl % patterns.length], 0, 1);
        spawn = res.start;
        goal = res.cheese;
    }

    mousePos.x = spawn.x;
    mousePos.y = spawn.y;
    mousePos.z = spawn.z;
    mousePos.yaw = Math.PI;
    mouseGroup.position.set(mousePos.x, mousePos.y, mousePos.z);
    mouseGroup.rotation.set(0, mousePos.yaw, 0);
    cheeseGroup.position.set(goal.x, goal.y, goal.z);

    timeLeft = LEVEL_TIME;
    updateUI();
}

// --- Boot Sequence ---
window.onload = function () {
    initThree();
    hideAllOverlays();
    gameState = 'INIT';

    const intro = document.getElementById('overlay-intro');
    const title = document.getElementById('intro-text');
    const logo = document.getElementById('intro-logo-wrap');

    setTimeout(() => { title.style.opacity = '1'; }, 400);
    setTimeout(() => { logo.style.opacity = '1'; }, 1200);
    setTimeout(() => {
        title.style.opacity = '0';
        logo.style.opacity = '0';
        intro.style.opacity = '0';
    }, 3400);
    setTimeout(() => {
        intro.style.display = 'none';
        gameState = 'OVERVIEW';
        renderSlide(0);
        showOverlay('overview');
    }, 4200);

    lastTime = performance.now();
    requestAnimationFrame(animate);
};

function showLevelTransition(lvl) {
    gameState = 'TRANSITION';
    hideAllOverlays();
    const ov = overlays.transition;
    const p1 = document.getElementById('trans-part1');
    const p2 = document.getElementById('trans-part2');

    p1.style.opacity = '0';
    p2.style.opacity = '0';
    p2.textContent = lvl === MAX_LEVELS
        ? 'Level 9 ... 3-Level Elevator!'
        : (lvl === 2 ? 'Level 2 ... Bi-Level Staircase!' : `Level ${lvl} of ${MAX_LEVELS}`);
    ov.classList.remove('hidden');

    setTimeout(() => { p1.style.opacity = '1'; }, 150);
    setTimeout(() => { p2.style.opacity = '1'; }, 550);
    setTimeout(() => {
        ov.classList.add('hidden');
        buildLevel(lvl);
        gameState = 'PLAYING';
        lastTime = performance.now();
    }, 1900);
}

// --- Wall Check ---
function isPointBlocked(x, z, floor, margin = CAM_MARGIN) {
    for (const w of wallBoxes) {
        if (w.floor !== floor) continue;
        if (
            x + margin > w.minX && x - margin < w.maxX &&
            z + margin > w.minZ && z - margin < w.maxZ
        ) {
            return true;
        }
    }
    return false;
}

function animate(ts) {
    requestAnimationFrame(animate);
    const dt = Math.min((ts - lastTime) / 1000, 0.05);
    lastTime = ts;

    if (cheeseGroup) {
        cheeseGroup.rotation.y += dt * 1.9;
        cheeseGroup.position.y += Math.sin(ts * 0.004) * 0.008;
    }

    if (gameState === 'PLAYING') {
        updateGame(dt);
    }

    // Trailing camera pulled back enough to keep the full tail in frame
    if (mouseGroup) {
        const maxBack = 4.6;
        const camUp = 3.25;
        let safeBack = maxBack;

        for (let d = maxBack; d >= 1.4; d -= 0.25) {
            const testX = mousePos.x - Math.sin(mousePos.yaw) * d;
            const testZ = mousePos.z - Math.cos(mousePos.yaw) * d;
            if (!isPointBlocked(testX, testZ, currentFloor, CAM_MARGIN)) {
                safeBack = d;
                break;
            }
            safeBack = 1.4;
        }

        const desiredX = mousePos.x - Math.sin(mousePos.yaw) * safeBack;
        const desiredZ = mousePos.z - Math.cos(mousePos.yaw) * safeBack;
        const desiredY = mousePos.y + camUp;

        camera.position.x += (desiredX - camera.position.x) * 0.18;
        camera.position.z += (desiredZ - camera.position.z) * 0.18;
        camera.position.y += (desiredY - camera.position.y) * 0.18;

        const lookX = mousePos.x + Math.sin(mousePos.yaw) * 2.0;
        const lookZ = mousePos.z + Math.cos(mousePos.yaw) * 2.0;
        camera.lookAt(lookX, mousePos.y + 0.7, lookZ);
    }

    renderer.render(scene, camera);
}

function updateGame(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
        timeLeft = 0;
        lives--;
        sfxTimeUp();
        updateUI();
        if (lives <= 0) {
            gameState = 'GAMEOVER';
            showOverlay('gameover');
        } else {
            gameState = 'TIMEUP';
            showOverlay('timeup');
        }
        return;
    }

    const speed = DIFF_CONFIG[difficulty].speed;
    let moveForward = 0;
    if (keys.up) moveForward += 1;
    if (keys.down) moveForward -= 1;

    if (keys.left) mousePos.yaw += dt * 2.9;
    if (keys.right) mousePos.yaw -= dt * 2.9;

    if (moveForward !== 0) {
        const nx = mousePos.x + Math.sin(mousePos.yaw) * speed * moveForward * dt;
        const nz = mousePos.z + Math.cos(mousePos.yaw) * speed * moveForward * dt;

        if (!isPointBlocked(nx, mousePos.z, currentFloor, MOUSE_RADIUS)) mousePos.x = nx;
        if (!isPointBlocked(mousePos.x, nz, currentFloor, MOUSE_RADIUS)) mousePos.z = nz;

        walkPhase += dt * 11;

        if (tailPivot) {
            tailPivot.rotation.y = Math.sin(walkPhase * 0.5) * 0.08;
        }

        stepTimer += dt;
        if (stepTimer >= 0.22) {
            stepTimer = 0;
            sfxStep();
        }
    } else {
        if (tailPivot) {
            tailPivot.rotation.y *= 0.88;
        }
    }

    // Ramp height & smooth pitch so the mouse stays cleanly ON TOP of the slide
    let targetPitch = 0;
    for (const r of rampZones) {
        if (mousePos.x >= r.minX && mousePos.x <= r.maxX && mousePos.z >= r.minZ && mousePos.z <= r.maxZ) {
            const t = Math.max(0, Math.min(1, (r.zStart - mousePos.z) / (r.zStart - r.zEnd)));
            mousePos.y = r.yStart + t * (r.yEnd - r.yStart) + 0.15;
            currentFloor = t > 0.5 ? 2 : 1;
            const facingNorth = Math.cos(mousePos.yaw) < 0 ? 1 : -1;
            targetPitch = -r.slopeAngle * facingNorth;
        }
    }

    if (elevatorZone) {
        const dist = Math.hypot(mousePos.x - elevatorZone.x, mousePos.z - elevatorZone.z);
        const onElev = dist < elevatorZone.radius;
        elevatorHud.classList.toggle('hidden', !onElev);

        elevatorZone.currentY += (elevatorZone.targetY - elevatorZone.currentY) * Math.min(1, dt * 4);
        elevatorZone.mesh.position.y = elevatorZone.currentY + 0.05;
        if (onElev) {
            mousePos.y = elevatorZone.currentY + 0.2;
            currentFloor = elevatorZone.floor;
        }
    }

    mouseGroup.position.set(mousePos.x, mousePos.y, mousePos.z);
    mouseGroup.rotation.y = mousePos.yaw;
    mouseGroup.rotation.x += (targetPitch - mouseGroup.rotation.x) * Math.min(1, dt * 10);

    const distCheese = Math.hypot(
        mousePos.x - cheeseGroup.position.x,
        mousePos.z - cheeseGroup.position.z
    );
    const sameHeight = Math.abs(mousePos.y - (cheeseGroup.position.y - 1.5)) < 3.5;

    if (distCheese < 2.2 && sameHeight) {
        sfxCheese();
        if (level >= MAX_LEVELS) {
            gameState = 'VICTORY';
            showOverlay('victory');
        } else {
            gameState = 'LEVELCOMPLETE';
            document.getElementById('complete-desc').textContent =
                `You cleared Level ${level} with ${Math.ceil(timeLeft)}s to spare!`;
            showOverlay('levelcomplete');
        }
    }

    updateUI();
}

// --- UI Helpers ---
function updateUI() {
    uiLevel.textContent = level;
    uiFloor.textContent = currentFloor;
    uiLives.textContent = lives;

    const t = Math.ceil(timeLeft);
    uiTime.textContent = t;

    if (t <= 10 && t >= 1 && gameState === 'PLAYING') {
        const scale = 1 + (11 - t) * 0.1;
        uiTime.classList.add('urgent');
        uiTime.style.transform = `scale(${scale.toFixed(2)})`;
    } else {
        uiTime.classList.remove('urgent');
        uiTime.style.transform = 'scale(1)';
    }
}

function showOverlay(name) {
    hideAllOverlays();
    if (overlays[name]) overlays[name].classList.remove('hidden');
}

function hideAllOverlays() {
    Object.values(overlays).forEach(o => { if (o) o.classList.add('hidden'); });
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
document.getElementById('btn-slide-next').addEventListener('click', () => {
    ensureAudio();
    if (currentSlide < SLIDES.length - 1) renderSlide(currentSlide + 1);
    else { gameState = 'DIFFICULTY'; showOverlay('difficulty'); }
});
document.getElementById('btn-slide-prev').addEventListener('click', () => {
    if (currentSlide > 0) renderSlide(currentSlide - 1);
});
document.querySelectorAll('.slide-dots .dot').forEach(dot => {
    dot.addEventListener('click', () => renderSlide(parseInt(dot.getAttribute('data-slide'), 10)));
});
document.querySelectorAll('.cheese-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        ensureAudio();
        difficulty = btn.getAttribute('data-diff');
        level = 1;
        lives = 3;
        showLevelTransition(level);
    });
});
document.querySelectorAll('.elev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        if (!elevatorZone) return;
        const fl = parseInt(btn.getAttribute('data-floor'), 10);
        elevatorZone.floor = fl;
        elevatorZone.targetY = (fl - 1) * FLOOR_H;
        sfxElevator();
    });
});

btnPause.addEventListener('click', togglePause);
document.getElementById('btn-resume').addEventListener('click', togglePause);
btnMute.addEventListener('click', toggleMute);
document.getElementById('btn-retry-level').addEventListener('click', () => showLevelTransition(level));
document.getElementById('btn-nextlevel').addEventListener('click', () => { level++; showLevelTransition(level); });
document.getElementById('btn-restart').addEventListener('click', () => { gameState = 'DIFFICULTY'; showOverlay('difficulty'); });
document.getElementById('btn-victory-menu').addEventListener('click', () => { gameState = 'DIFFICULTY'; showOverlay('difficulty'); });

window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'p') togglePause();
    if (k === 'm') toggleMute();
    if (k === 'arrowup' || k === 'w') keys.up = true;
    if (k === 'arrowdown' || k === 's') keys.down = true;
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
});
window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
});

function bindTouchBtn(id, prop) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[prop] = true; ensureAudio(); });
    el.addEventListener('pointerup', () => { keys[prop] = false; });
    el.addEventListener('pointerleave', () => { keys[prop] = false; });
}
bindTouchBtn('btn-up', 'up');
bindTouchBtn('btn-down', 'down');
bindTouchBtn('btn-left', 'left');
bindTouchBtn('btn-right', 'right');
