/**
 * Match & Roll Engine
 * Click Sync Games - 10-Level Enclosed Tall-Wall Room with Horizontal Laser Doors,
 * Exit Chamber Beyond Lasers, Varied Obstacle Courses, Solid Bounce Physics & Strict Ring Entry
 */

const TOTAL_LEVELS = 10;
const YELLOW_HEX = '#f1c40f';
const BALL_RADIUS = 0.5;
const GRAVITY = 28;
const JUMP_FORCE = 11.5;

const WALL_HEIGHT = 24;      // Very tall indoor room walls
const DOOR_WIDTH = 4.6;
const DOOR_HEIGHT = 4.2;
const EXIT_ROOM_DEPTH = 9.0; // Enclosed exit chamber beyond the lasers

const COLORS = {
  red:    { name: 'Red',    hex: '#e74c3c' },
  blue:   { name: 'Blue',   hex: '#3498db' },
  green:  { name: 'Green',  hex: '#2ecc71' },
  purple: { name: 'Purple', hex: '#9b59b6' },
  orange: { name: 'Orange', hex: '#e67e22' },
  cyan:   { name: 'Cyan',   hex: '#1abc9c' }
};

// 1. Audio Synthesizer
let audioCtx = null;
let isMuted = false;

function initAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone(freqStart, freqEnd, duration, type = 'sine', volume = 0.14) {
  if (isMuted || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.linearRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playButtonSound() { playTone(640, 320, 0.05, 'sine', 0.12); }
function playJumpSound() { playTone(220, 540, 0.16, 'triangle', 0.16); }
function playColorMatchSound() {
  playTone(523, 784, 0.14, 'triangle', 0.18);
  setTimeout(() => playTone(784, 1046, 0.22, 'sine', 0.18), 90);
}
function playLaserClearSound() { playTone(920, 260, 0.22, 'sawtooth', 0.12); }
function playLaserBlockSound() { playTone(160, 95, 0.12, 'square', 0.14); }
function playBounceSound() { playTone(190, 120, 0.07, 'square', 0.1); }
function playLevelClearSound() {
  playTone(440, 660, 0.15, 'triangle', 0.18);
  setTimeout(() => playTone(660, 880, 0.18, 'triangle', 0.18), 120);
  setTimeout(() => playTone(880, 1320, 0.3, 'sine', 0.2), 240);
}

// 2. DOM Elements
const introScreen = document.getElementById('intro-screen');
const levelBanner = document.getElementById('level-banner');
const levelBannerText = document.getElementById('level-banner-text');
const viewportEl = document.getElementById('game-viewport');
const canvasMount = document.getElementById('canvas-mount');
const headerEl = document.querySelector('.game-header');

const hudLevelEl = document.getElementById('hud-level');
const hudBallColorEl = document.getElementById('hud-ball-color');
const hudLasersLeftEl = document.getElementById('hud-lasers-left');
const ballSwatchEl = document.getElementById('ball-swatch');
const statusTickerEl = document.getElementById('status-ticker');

const tutorialOverlay = document.getElementById('tutorial-overlay');
const tutorialStepBadge = document.getElementById('tutorial-step-badge');
const tutorialText = document.getElementById('tutorial-text');
const tutorialNextBtn = document.getElementById('tutorial-next-btn');
const tutorialSkipBtn = document.getElementById('tutorial-skip-btn');

const muteToggleBtn = document.getElementById('mute-toggle-btn');
const speakerOnIcon = document.getElementById('speaker-on-icon');
const speakerOffIcon = document.getElementById('speaker-off-icon');
const pauseBtn = document.getElementById('pause-btn');
const pauseModal = document.getElementById('pause-modal');
const resumeBtn = document.getElementById('resume-btn');
const restartLevelBtn = document.getElementById('restart-level-btn');
const rulesBtn = document.getElementById('rules-btn');
const rulesModal = document.getElementById('rules-modal');
const victoryModal = document.getElementById('victory-modal');
const playAgainBtn = document.getElementById('play-again-btn');

// 3. 10 Distinct Level Definitions (varied obstacle types, not all moving blocks!)
const LEVELS = [
  // Level 1: Simple static hurdle wall
  {
    roomW: 20, roomD: 28,
    laserColors: ['red', 'red', 'red', 'red'],
    rings: [{ color: 'red', x: 0, y: 1.5, z: -2, radius: 1.45 }],
    obstacles: [
      { kind: 'static', x: 0, y: 0.75, z: 4, w: 6.5, h: 1.5, d: 1.2 }
    ]
  },
  // Level 2: Static pillar slalom (forest of columns)
  {
    roomW: 22, roomD: 30,
    laserColors: ['blue', 'blue', 'blue', 'blue'],
    rings: [{ color: 'blue', x: -5.5, y: 1.5, z: -4, radius: 1.4 }],
    obstacles: [
      { kind: 'pillar', x: -3.5, y: 1.6, z: 6, w: 1.8, h: 3.2, d: 1.8 },
      { kind: 'pillar', x:  3.5, y: 1.6, z: 6, w: 1.8, h: 3.2, d: 1.8 },
      { kind: 'pillar', x:  0.0, y: 1.6, z: 1, w: 1.8, h: 3.2, d: 1.8 },
      { kind: 'pillar', x: -5.5, y: 1.6, z: 1, w: 1.8, h: 3.2, d: 1.8 },
      { kind: 'pillar', x:  5.5, y: 1.6, z: -3, w: 1.8, h: 3.2, d: 1.8 },
      { kind: 'pillar', x: -1.5, y: 1.6, z: -7, w: 1.8, h: 3.2, d: 1.8 }
    ]
  },
  // Level 3: Static zig-zag baffle maze walls
  {
    roomW: 22, roomD: 32,
    laserColors: ['green', 'green', 'green', 'green'],
    rings: [{ color: 'green', x: 6.5, y: 1.5, z: -5, radius: 1.4 }],
    obstacles: [
      { kind: 'wall', x: -3.5, y: 1.5, z: 7, w: 15, h: 3.0, d: 1.2 },
      { kind: 'wall', x:  3.5, y: 1.5, z: 0, w: 15, h: 3.0, d: 1.2 },
      { kind: 'wall', x: -3.5, y: 1.5, z: -8, w: 14, h: 3.0, d: 1.2 }
    ]
  },
  // Level 4: Jump hurdles course (static low barriers to hop over)
  {
    roomW: 24, roomD: 34,
    laserColors: ['purple', 'purple', 'purple', 'purple'],
    rings: [{ color: 'purple', x: -6, y: 1.6, z: -6, radius: 1.4 }],
    obstacles: [
      { kind: 'hurdle', x: 0, y: 0.45, z: 9, w: 22, h: 0.9, d: 0.9 },
      { kind: 'hurdle', x: 0, y: 0.55, z: 3, w: 22, h: 1.1, d: 0.9 },
      { kind: 'hurdle', x: 0, y: 0.6,  z: -3, w: 22, h: 1.2, d: 0.9 },
      { kind: 'hurdle', x: 0, y: 0.5,  z: -10, w: 22, h: 1.0, d: 0.9 }
    ]
  },
  // Level 5: Mixed static center box + sweeping horizontal pusher
  {
    roomW: 24, roomD: 36,
    laserColors: ['orange', 'orange', 'orange', 'orange'],
    rings: [{ color: 'orange', x: 7, y: 1.55, z: -6, radius: 1.4 }],
    obstacles: [
      { kind: 'static', x: 0, y: 1.25, z: 6, w: 6, h: 2.5, d: 4 },
      { kind: 'moveX',  x: 0, y: 0.75, z: -1, w: 4.5, h: 1.5, d: 1.1, speed: 2.4, range: 7.0 },
      { kind: 'pillar', x: -5, y: 1.6, z: -9, w: 2.2, h: 3.2, d: 2.2 },
      { kind: 'pillar', x:  5, y: 1.6, z: -9, w: 2.2, h: 3.2, d: 2.2 }
    ]
  },
  // Level 6 (2 alternating colors: [red, blue, red, blue]): Twin-lane static divider + alternating hurdles
  {
    roomW: 26, roomD: 36,
    laserColors: ['red', 'blue', 'red', 'blue'],
    rings: [
      { color: 'red',  x: -7.5, y: 1.5, z: -4, radius: 1.4 },
      { color: 'blue', x:  7.5, y: 1.5, z: -4, radius: 1.4 }
    ],
    obstacles: [
      { kind: 'wall',   x: 0, y: 1.5, z: 2, w: 1.2, h: 3.0, d: 18 }, // Center divider
      { kind: 'hurdle', x: -7.5, y: 0.55, z: 5, w: 10, h: 1.1, d: 1.0 },
      { kind: 'hurdle', x:  7.5, y: 0.55, z: 2, w: 10, h: 1.1, d: 1.0 },
      { kind: 'pillar', x: -4.5, y: 1.5, z: -10, w: 1.8, h: 3.0, d: 1.8 },
      { kind: 'pillar', x:  4.5, y: 1.5, z: -10, w: 1.8, h: 3.0, d: 1.8 }
    ]
  },
  // Level 7 (2 alternating colors): Vertical sliding gates (Z-axis movers) + static side blocks
  {
    roomW: 26, roomD: 38,
    laserColors: ['green', 'purple', 'green', 'purple'],
    rings: [
      { color: 'green',  x: -8, y: 1.5, z: -5, radius: 1.4 },
      { color: 'purple', x:  8, y: 1.5, z: -5, radius: 1.4 }
    ],
    obstacles: [
      { kind: 'moveZ',  x: -5, y: 0.9, z: 4, w: 2.2, h: 1.8, d: 2.2, speed: 2.2, range: 5.5 },
      { kind: 'moveZ',  x:  5, y: 0.9, z: 4, w: 2.2, h: 1.8, d: 2.2, speed: 2.5, range: 5.5 },
      { kind: 'static', x:  0, y: 1.2, z: 4, w: 3.0, h: 2.4, d: 6.0 },
      { kind: 'hurdle', x:  0, y: 0.5, z: -11, w: 18, h: 1.0, d: 1.0 }
    ]
  },
  // Level 8 (2 alternating colors): Checkerboard bumper pillars
  {
    roomW: 28, roomD: 38,
    laserColors: ['orange', 'cyan', 'orange', 'cyan'],
    rings: [
      { color: 'orange', x: -9, y: 1.5, z: -6, radius: 1.35 },
      { color: 'cyan',   x:  9, y: 1.5, z: -6, radius: 1.35 }
    ],
    obstacles: [
      { kind: 'pillar', x: -8, y: 1.6, z: 8, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x:  0, y: 1.6, z: 8, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x:  8, y: 1.6, z: 8, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x: -4, y: 1.6, z: 1, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x:  4, y: 1.6, z: 1, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x: -9, y: 1.6, z: 1, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'pillar', x:  9, y: 1.6, z: 1, w: 2.0, h: 3.2, d: 2.0 },
      { kind: 'wall',   x:  0, y: 1.4, z: -11, w: 12, h: 2.8, d: 1.2 }
    ]
  },
  // Level 9 (2 alternating colors): Dual X-sweepers + narrow static corridors
  {
    roomW: 28, roomD: 40,
    laserColors: ['blue', 'orange', 'blue', 'orange'],
    rings: [
      { color: 'blue',   x: -9.5, y: 1.55, z: -7, radius: 1.35 },
      { color: 'orange', x:  9.5, y: 1.55, z: -7, radius: 1.35 }
    ],
    obstacles: [
      { kind: 'wall',   x: -6, y: 1.6, z: 9, w: 10, h: 3.2, d: 1.2 },
      { kind: 'wall',   x:  6, y: 1.6, z: 9, w: 10, h: 3.2, d: 1.2 },
      { kind: 'moveX',  x:  0, y: 0.75, z: 2, w: 4.0, h: 1.5, d: 1.1, speed: 3.0, range: 8.5 },
      { kind: 'moveX',  x:  0, y: 0.75, z: -12, w: 4.2, h: 1.5, d: 1.1, speed: 3.4, range: 8.0 }
    ]
  },
  // Level 10: All 4 lasers different colors! 4 corner chambers + central obstacle hub
  {
    roomW: 30, roomD: 42,
    laserColors: ['red', 'blue', 'green', 'purple'],
    rings: [
      { color: 'red',    x: -10.5, y: 1.55, z:  4, radius: 1.35 },
      { color: 'blue',   x:  10.5, y: 1.55, z:  4, radius: 1.35 },
      { color: 'green',  x:  -9.5, y: 1.55, z: -8, radius: 1.35 },
      { color: 'purple', x:   9.5, y: 1.55, z: -8, radius: 1.35 }
    ],
    obstacles: [
      { kind: 'static', x: 0, y: 1.5, z: -2, w: 5.0, h: 3.0, d: 5.0 }, // Center monolith
      { kind: 'hurdle', x: -10.5, y: 0.5, z: 9, w: 7, h: 1.0, d: 0.9 },
      { kind: 'hurdle', x:  10.5, y: 0.5, z: 9, w: 7, h: 1.0, d: 0.9 },
      { kind: 'moveZ',  x: -5.5, y: 0.9, z: -2, w: 1.6, h: 1.8, d: 1.6, speed: 2.6, range: 5.5 },
      { kind: 'moveZ',  x:  5.5, y: 0.9, z: -2, w: 1.6, h: 1.8, d: 1.6, speed: 2.6, range: 5.5 },
      { kind: 'pillar', x: -4.5, y: 1.5, z: -13, w: 2.0, h: 3.0, d: 2.0 },
      { kind: 'pillar', x:  4.5, y: 1.5, z: -13, w: 2.0, h: 3.0, d: 2.0 }
    ]
  }
];

// 4. Walkthrough Tutorial Steps
const TUTORIAL_STEPS = [
  {
    badge: 'TUTORIAL 1 / 4',
    text: 'Welcome to Match & Roll! You start each level as a Yellow ball inside a tall, enclosed 4-walled room.',
    camPos: new THREE.Vector3(0, 10, 13),
    lookAt: new THREE.Vector3(0, 1, -2)
  },
  {
    badge: 'TUTORIAL 2 / 4',
    text: 'Use Arrow Keys / WASD to roll and Spacebar to jump. You must roll INSIDE a glowing colored ring to turn your ball that color.',
    camPos: new THREE.Vector3(6.5, 4.8, 5.5),
    lookAt: new THREE.Vector3(0, 1.5, -2)
  },
  {
    badge: 'TUTORIAL 3 / 4',
    text: 'Straight ahead is the exit doorway with 4 horizontal lasers leading into a room beyond. Touching the doorway with a matching color clears ALL laser rows of that color at once!',
    camPos: new THREE.Vector3(0, 4.2, -4),
    lookAt: new THREE.Vector3(0, 2.0, -14)
  },
  {
    badge: 'TUTORIAL 4 / 4',
    text: 'Levels 6–9 alternate 2 laser colors, and Level 10 has 4 different colors. Clear all 4 lasers and roll into the exit chamber to advance!',
    camPos: new THREE.Vector3(0, 9.5, 11),
    lookAt: new THREE.Vector3(0, 1.5, -10)
  }
];

// 5. Three.js Scene Setup
let scene, camera, renderer;
let levelGroup;
let ballMesh, ballMat;
let ringMeshes = [];
let laserMeshes = [];
let obstacleMeshes = [];

let currentLevelIdx = 0;
let ballColorKey = 'yellow';
let isPaused = false;
let isTransitioning = false;
let inTutorial = false;
let tutorialStepIdx = 0;
let gameStarted = false;
let levelCompleting = false;

const ballPos = new THREE.Vector3();
const ballVel = new THREE.Vector3();
let isGrounded = false;
let clock = new THREE.Clock();

const keys = { left: false, right: false, up: false, down: false, jump: false };

function initThree() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a140f);
  scene.fog = new THREE.Fog(0x0a140f, 36, 95);

  camera = new THREE.PerspectiveCamera(56, viewportEl.clientWidth / viewportEl.clientHeight, 0.1, 160);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  canvasMount.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0xe6fff0, 0x16241b, 1.0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
  dirLight.position.set(10, 22, 12);
  dirLight.castShadow = true;
  scene.add(dirLight);

  levelGroup = new THREE.Group();
  scene.add(levelGroup);

  ballMat = new THREE.MeshStandardMaterial({
    color: YELLOW_HEX,
    roughness: 0.28,
    metalness: 0.15
  });
  ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 32, 32), ballMat);
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  resizeViewport();
  window.addEventListener('resize', resizeViewport);
  window.addEventListener('orientationchange', () => setTimeout(resizeViewport, 150));
}

function resizeViewport() {
  const headerH = headerEl ? headerEl.offsetHeight : 72;
  viewportEl.style.height = `calc(100dvh - ${headerH}px)`;
  const w = viewportEl.clientWidth;
  const h = viewportEl.clientHeight;
  if (camera && renderer) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
}

// 6. Build Tall Enclosed 4-Wall Room + Exit Chamber Beyond Lasers
function buildLevel(idx) {
  while (levelGroup.children.length > 0) {
    levelGroup.remove(levelGroup.children[0]);
  }
  ringMeshes = [];
  laserMeshes = [];
  obstacleMeshes = [];
  levelCompleting = false;

  const data = LEVELS[idx];
  const W = data.roomW;
  const D = data.roomD;
  const halfW = W / 2;
  const halfD = D / 2;

  // Main Floor
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x183d26, roughness: 0.8 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.6, D), floorMat);
  floor.position.set(0, -0.3, 0);
  floor.receiveShadow = true;
  levelGroup.add(floor);

  const grid = new THREE.GridHelper(Math.max(W, D), Math.round(Math.max(W, D) / 2), 0x2f7549, 0x1f5232);
  grid.position.y = 0.01;
  levelGroup.add(grid);

  // Very Tall Indoor Room Walls (you cannot see over the tops)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x112b1b, roughness: 0.8, side: THREE.DoubleSide });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2a6640, roughness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4ca66b, roughness: 0.45 });

  // Left Wall (-X)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, WALL_HEIGHT, D + 1.6), wallMat);
  leftWall.position.set(-halfW - 0.4, WALL_HEIGHT / 2, 0);
  levelGroup.add(leftWall);

  // Right Wall (+X)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, WALL_HEIGHT, D + 1.6), wallMat);
  rightWall.position.set(halfW + 0.4, WALL_HEIGHT / 2, 0);
  levelGroup.add(rightWall);

  // South Wall (Behind player, +Z) - tall enclosed wall
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, WALL_HEIGHT, 0.8), wallMat);
  southWall.position.set(0, WALL_HEIGHT / 2, halfD + 0.4);
  levelGroup.add(southWall);

  // North Wall (Opposite end, -Z) with centered doorway
  const sideNorthW = (W - DOOR_WIDTH) / 2;
  const northLeft = new THREE.Mesh(new THREE.BoxGeometry(sideNorthW, WALL_HEIGHT, 0.8), wallMat);
  northLeft.position.set(-(DOOR_WIDTH / 2 + sideNorthW / 2), WALL_HEIGHT / 2, -halfD - 0.4);
  levelGroup.add(northLeft);

  const northRight = new THREE.Mesh(new THREE.BoxGeometry(sideNorthW, WALL_HEIGHT, 0.8), wallMat);
  northRight.position.set(DOOR_WIDTH / 2 + sideNorthW / 2, WALL_HEIGHT / 2, -halfD - 0.4);
  levelGroup.add(northRight);

  const headerBeamH = WALL_HEIGHT - DOOR_HEIGHT;
  const northTop = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH, headerBeamH, 0.8), wallMat);
  northTop.position.set(0, DOOR_HEIGHT + headerBeamH / 2, -halfD - 0.4);
  levelGroup.add(northTop);

  // Subtle horizontal wainscot stripe around tall walls for indoor room feel
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, D), accentMat);
  stripeL.position.set(-halfW + 0.02, 4.2, 0);
  levelGroup.add(stripeL);
  const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, D), accentMat);
  stripeR.position.set(halfW - 0.02, 4.2, 0);
  levelGroup.add(stripeR);

  // Doorway frame trim
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.28, DOOR_HEIGHT, 1.0), trimMat);
  frameL.position.set(-DOOR_WIDTH / 2, DOOR_HEIGHT / 2, -halfD - 0.4);
  levelGroup.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.28, DOOR_HEIGHT, 1.0), trimMat);
  frameR.position.set(DOOR_WIDTH / 2, DOOR_HEIGHT / 2, -halfD - 0.4);
  levelGroup.add(frameR);
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(DOOR_WIDTH + 0.56, 0.28, 1.0), trimMat);
  frameT.position.set(0, DOOR_HEIGHT + 0.14, -halfD - 0.4);
  levelGroup.add(frameT);

  // Ceiling above the tall room
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.6, D + 1.6), wallMat);
  ceiling.position.set(0, WALL_HEIGHT + 0.3, 0);
  levelGroup.add(ceiling);

  // Small Enclosed Exit Chamber / Room Beyond the Lasers (no abyss!)
  const exitW = DOOR_WIDTH + 3.2;
  const exitFloorMat = new THREE.MeshStandardMaterial({ color: 0x26593a, roughness: 0.65 });
  const exitFloor = new THREE.Mesh(new THREE.BoxGeometry(exitW, 0.6, EXIT_ROOM_DEPTH), exitFloorMat);
  exitFloor.position.set(0, -0.3, -halfD - EXIT_ROOM_DEPTH / 2);
  levelGroup.add(exitFloor);

  const exitWallMat = new THREE.MeshStandardMaterial({ color: 0x163824, roughness: 0.7 });
  const exitBack = new THREE.Mesh(new THREE.BoxGeometry(exitW + 1.2, DOOR_HEIGHT + 4, 0.6), exitWallMat);
  exitBack.position.set(0, (DOOR_HEIGHT + 4) / 2, -halfD - EXIT_ROOM_DEPTH);
  levelGroup.add(exitBack);

  const exitSideL = new THREE.Mesh(new THREE.BoxGeometry(0.6, DOOR_HEIGHT + 4, EXIT_ROOM_DEPTH), exitWallMat);
  exitSideL.position.set(-exitW / 2 - 0.3, (DOOR_HEIGHT + 4) / 2, -halfD - EXIT_ROOM_DEPTH / 2);
  levelGroup.add(exitSideL);

  const exitSideR = new THREE.Mesh(new THREE.BoxGeometry(0.6, DOOR_HEIGHT + 4, EXIT_ROOM_DEPTH), exitWallMat);
  exitSideR.position.set(exitW / 2 + 0.3, (DOOR_HEIGHT + 4) / 2, -halfD - EXIT_ROOM_DEPTH / 2);
  levelGroup.add(exitSideR);

  const exitLight = new THREE.PointLight(0xffefc2, 0.9, 14);
  exitLight.position.set(0, 3.2, -halfD - EXIT_ROOM_DEPTH / 2);
  levelGroup.add(exitLight);

  // 4 Horizontal Laser Lines across the doorway [bottom -> top]
  const laserHeights = [0.65, 1.45, 2.25, 3.05];
  data.laserColors.forEach((cKey, i) => {
    const cHex = COLORS[cKey].hex;
    const mat = new THREE.MeshStandardMaterial({
      color: cHex,
      emissive: cHex,
      emissiveIntensity: 0.95,
      roughness: 0.2
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, DOOR_WIDTH, 16), mat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, laserHeights[i], -halfD - 0.15);
    levelGroup.add(beam);
    laserMeshes.push({ mesh: beam, colorKey: cKey, cleared: false });
  });

  // Colored Rings / Circles (ball must actually go INSIDE the ring to change color)
  data.rings.forEach((r) => {
    const cHex = COLORS[r.color].hex;
    const ringMat = new THREE.MeshStandardMaterial({
      color: cHex,
      emissive: cHex,
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r.radius, 0.2, 16, 42), ringMat);
    mesh.position.set(r.x, r.y, r.z);
    levelGroup.add(mesh);
    ringMeshes.push({ mesh, colorKey: r.color, radius: r.radius });
  });

  // Distinct Obstacles per level
  const kindColors = {
    static: 0x3f544a,
    pillar: 0x5c6f65,
    wall:   0x2e4539,
    hurdle: 0x7d6b38,
    moveX:  0x8c3b32,
    moveZ:  0x8c5a2b
  };

  data.obstacles.forEach((o, i) => {
    const obsMat = new THREE.MeshStandardMaterial({
      color: kindColors[o.kind] || 0x3f544a,
      roughness: 0.5
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), obsMat);
    mesh.position.set(o.x, o.y, o.z);
    mesh.castShadow = true;
    levelGroup.add(mesh);
    obstacleMeshes.push({
      mesh,
      kind: o.kind,
      w: o.w, h: o.h, d: o.d,
      baseX: o.x,
      baseZ: o.z,
      speed: o.speed || 0,
      range: o.range || 0,
      phase: i * 1.3
    });
  });

  // Reset Ball to Yellow near South Wall
  ballColorKey = 'yellow';
  ballPos.set(0, BALL_RADIUS, halfD - 3.2);
  ballVel.set(0, 0, 0);
  ballMesh.position.copy(ballPos);
  ballMat.color.set(YELLOW_HEX);

  // Update HUD
  hudLevelEl.textContent = `${idx + 1} / ${TOTAL_LEVELS}`;
  hudBallColorEl.textContent = 'Yellow';
  ballSwatchEl.style.background = YELLOW_HEX;
  updateLasersHud();
  statusTickerEl.textContent = 'Roll inside a colored ring to match the exit lasers!';
}

function updateLasersHud() {
  const remaining = laserMeshes.filter((l) => !l.cleared).length;
  hudLasersLeftEl.textContent = remaining;
}

function showLevelBanner(idx, callback) {
  isTransitioning = true;
  levelBannerText.textContent = `Level ${idx + 1} of ${TOTAL_LEVELS}`;
  levelBanner.classList.remove('hidden', 'animate-banner');
  void levelBanner.offsetWidth;
  levelBanner.classList.add('animate-banner');

  setTimeout(() => {
    levelBanner.classList.add('hidden');
    levelBanner.classList.remove('animate-banner');
    isTransitioning = false;
    if (callback) callback();
  }, 2000);
}

function loadLevel(idx) {
  currentLevelIdx = idx;
  buildLevel(idx);
  showLevelBanner(idx);
}

// 7. Walkthrough Tutorial Logic
function startTutorial() {
  inTutorial = true;
  tutorialStepIdx = 0;
  tutorialOverlay.classList.remove('hidden');
  renderTutorialStep();
}

function renderTutorialStep() {
  const step = TUTORIAL_STEPS[tutorialStepIdx];
  tutorialStepBadge.textContent = step.badge;
  tutorialText.textContent = step.text;
  tutorialNextBtn.textContent = (tutorialStepIdx === TUTORIAL_STEPS.length - 1) ? 'START LEVEL 1' : 'NEXT';
}

function finishTutorial() {
  inTutorial = false;
  tutorialOverlay.classList.add('hidden');
  gameStarted = true;
  showLevelBanner(0);
}

tutorialNextBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  if (tutorialStepIdx < TUTORIAL_STEPS.length - 1) {
    tutorialStepIdx++;
    renderTutorialStep();
  } else {
    finishTutorial();
  }
});

tutorialSkipBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  finishTutorial();
});

// 8. Solid Sphere vs. AABB Collision Resolver (Prevents getting engulfed in boxes & bounces cleanly)
function resolveSphereBoxCollision(ob) {
  const minX = ob.mesh.position.x - ob.w / 2;
  const maxX = ob.mesh.position.x + ob.w / 2;
  const minY = ob.mesh.position.y - ob.h / 2;
  const maxY = ob.mesh.position.y + ob.h / 2;
  const minZ = ob.mesh.position.z - ob.d / 2;
  const maxZ = ob.mesh.position.z + ob.d / 2;

  const closestX = Math.max(minX, Math.min(ballPos.x, maxX));
  const closestY = Math.max(minY, Math.min(ballPos.y, maxY));
  const closestZ = Math.max(minZ, Math.min(ballPos.z, maxZ));

  let dx = ballPos.x - closestX;
  let dy = ballPos.y - closestY;
  let dz = ballPos.z - closestZ;
  let distSq = dx * dx + dy * dy + dz * dz;

  if (distSq >= BALL_RADIUS * BALL_RADIUS) return;

  // If center somehow got inside the box, push out along minimum penetration axis
  if (distSq < 0.00001) {
    const penLeft = Math.abs(ballPos.x - minX);
    const penRight = Math.abs(maxX - ballPos.x);
    const penBack = Math.abs(ballPos.z - minZ);
    const penFront = Math.abs(maxZ - ballPos.z);
    const penTop = Math.abs(maxY - ballPos.y);
    const minPen = Math.min(penLeft, penRight, penBack, penFront, penTop);

    if (minPen === penTop) {
      ballPos.y = maxY + BALL_RADIUS;
      ballVel.y = Math.max(0, ballVel.y);
      isGrounded = true;
    } else if (minPen === penLeft) {
      ballPos.x = minX - BALL_RADIUS;
      ballVel.x = -Math.max(4.5, Math.abs(ballVel.x) * 0.7);
    } else if (minPen === penRight) {
      ballPos.x = maxX + BALL_RADIUS;
      ballVel.x = Math.max(4.5, Math.abs(ballVel.x) * 0.7);
    } else if (minPen === penBack) {
      ballPos.z = minZ - BALL_RADIUS;
      ballVel.z = -Math.max(4.5, Math.abs(ballVel.z) * 0.7);
    } else {
      ballPos.z = maxZ + BALL_RADIUS;
      ballVel.z = Math.max(4.5, Math.abs(ballVel.z) * 0.7);
    }
    playBounceSound();
    return;
  }

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  const overlap = BALL_RADIUS - dist;

  // Push ball out completely
  ballPos.x += nx * overlap;
  ballPos.y += ny * overlap;
  ballPos.z += nz * overlap;

  // Landing on top of a box/hurdle
  if (ny > 0.65 && ballVel.y <= 0) {
    ballVel.y = 0;
    isGrounded = true;
    return;
  }

  // Reflect velocity off the hit face with a crisp little bounce
  const vn = ballVel.x * nx + ballVel.y * ny + ballVel.z * nz;
  if (vn < 0) {
    const restitution = 0.65;
    ballVel.x -= (1 + restitution) * vn * nx;
    ballVel.y -= (1 + restitution) * vn * ny;
    ballVel.z -= (1 + restitution) * vn * nz;

    // Guarantee a subtle bounce-off feel horizontally
    if (Math.abs(ny) < 0.5) {
      const kick = 3.2;
      if (Math.abs(nx) >= Math.abs(nz)) {
        ballVel.x = Math.sign(nx) * Math.max(Math.abs(ballVel.x), kick);
      } else {
        ballVel.z = Math.sign(nz) * Math.max(Math.abs(ballVel.z), kick);
      }
      playBounceSound();
    }
  }
}

// 9. Physics & Game Loop
function updatePhysics(dt, elapsed) {
  ringMeshes.forEach((r) => {
    r.mesh.rotation.z += dt * 1.4;
  });

  if (inTutorial) {
    const step = TUTORIAL_STEPS[tutorialStepIdx];
    camera.position.lerp(step.camPos, Math.min(1, dt * 4));
    camera.lookAt(step.lookAt);
    return;
  }

  if (!gameStarted || isPaused || isTransitioning) return;

  const data = LEVELS[currentLevelIdx];
  const halfW = data.roomW / 2;
  const halfD = data.roomD / 2;

  // Move dynamic obstacles (moveX or moveZ only)
  obstacleMeshes.forEach((ob) => {
    if (ob.kind === 'moveX') {
      ob.mesh.position.x = ob.baseX + Math.sin(elapsed * ob.speed + ob.phase) * ob.range;
    } else if (ob.kind === 'moveZ') {
      ob.mesh.position.z = ob.baseZ + Math.sin(elapsed * ob.speed + ob.phase) * ob.range;
    }
  });

  // Player controls
  const accel = isGrounded ? 26 : 14;
  const maxSpeed = 9.5;
  if (keys.left) ballVel.x -= accel * dt;
  if (keys.right) ballVel.x += accel * dt;
  if (keys.up) ballVel.z -= accel * dt;
  if (keys.down) ballVel.z += accel * dt;

  const damp = isGrounded ? 0.87 : 0.96;
  ballVel.x *= Math.pow(damp, dt * 60);
  ballVel.z *= Math.pow(damp, dt * 60);

  const horizSpeed = Math.hypot(ballVel.x, ballVel.z);
  if (horizSpeed > maxSpeed) {
    const scale = maxSpeed / horizSpeed;
    ballVel.x *= scale;
    ballVel.z *= scale;
  }

  if (keys.jump && isGrounded) {
    ballVel.y = JUMP_FORCE;
    isGrounded = false;
    playJumpSound();
  }

  ballVel.y -= GRAVITY * dt;

  ballPos.x += ballVel.x * dt;
  ballPos.y += ballVel.y * dt;
  ballPos.z += ballVel.z * dt;

  // Floor collision
  if (ballPos.y <= BALL_RADIUS) {
    ballPos.y = BALL_RADIUS;
    ballVel.y = 0;
    isGrounded = true;
  } else {
    isGrounded = false;
  }

  // Solid box collisions
  obstacleMeshes.forEach((ob) => resolveSphereBoxCollision(ob));

  // Room Wall Boundaries (Left, Right, South)
  if (ballPos.x < -halfW + BALL_RADIUS) { ballPos.x = -halfW + BALL_RADIUS; ballVel.x = Math.abs(ballVel.x) * 0.4; }
  if (ballPos.x >  halfW - BALL_RADIUS) { ballPos.x =  halfW - BALL_RADIUS; ballVel.x = -Math.abs(ballVel.x) * 0.4; }
  if (ballPos.z >  halfD - BALL_RADIUS) { ballPos.z =  halfD - BALL_RADIUS; ballVel.z = -Math.abs(ballVel.z) * 0.4; }

  // North Wall + Doorway / 4 Horizontal Lasers
  const inDoorwayX = Math.abs(ballPos.x) < (DOOR_WIDTH / 2 - BALL_RADIUS * 0.35);
  const remainingLasers = laserMeshes.filter((l) => !l.cleared);

  if (ballPos.z < -halfD + BALL_RADIUS) {
    if (!inDoorwayX && ballPos.z > -halfD - 0.6) {
      // Solid North Wall beside doorway
      ballPos.z = -halfD + BALL_RADIUS;
      ballVel.z = Math.abs(ballVel.z) * 0.45;
    } else if (inDoorwayX && remainingLasers.length > 0) {
      // Touching the laser doorway clears ALL rows matching the ball's current color!
      let clearedCount = 0;
      laserMeshes.forEach((l) => {
        if (!l.cleared && l.colorKey === ballColorKey) {
          l.cleared = true;
          l.mesh.visible = false;
          clearedCount++;
        }
      });

      const leftAfter = laserMeshes.filter((x) => !x.cleared).length;

      if (clearedCount > 0) {
        playLaserClearSound();
        updateLasersHud();
        statusTickerEl.textContent = leftAfter > 0
          ? `Cleared ${clearedCount} matching laser(s)! Go grab the next color.`
          : 'All 4 lasers cleared! Roll into the exit room!';
        if (leftAfter > 0) {
          ballPos.z = -halfD + BALL_RADIUS;
          ballVel.z = 4.2; // Gentle bounce back into room to go get next color
        }
      } else {
        ballPos.z = -halfD + BALL_RADIUS;
        ballVel.z = 4.5;
        playLaserBlockSound();
        statusTickerEl.textContent = 'Wrong color for the remaining lasers! Match another ring.';
      }
    } else if (!levelCompleting && ballPos.z < -halfD - 2.6) {
      // Ball rolled nicely into the exit chamber beyond the lasers!
      levelCompleting = true;
      playLevelClearSound();
      if (currentLevelIdx + 1 < TOTAL_LEVELS) {
        loadLevel(currentLevelIdx + 1);
      } else {
        isPaused = true;
        victoryModal.classList.remove('hidden');
      }
    }
  }

  // Keep ball contained inside the small exit chamber if it enters
  if (ballPos.z < -halfD - 0.6) {
    const exitHalfW = (DOOR_WIDTH + 3.2) / 2;
    if (ballPos.x < -exitHalfW + BALL_RADIUS) ballPos.x = -exitHalfW + BALL_RADIUS;
    if (ballPos.x >  exitHalfW - BALL_RADIUS) ballPos.x =  exitHalfW - BALL_RADIUS;
    if (ballPos.z < -halfD - EXIT_ROOM_DEPTH + BALL_RADIUS) {
      ballPos.z = -halfD - EXIT_ROOM_DEPTH + BALL_RADIUS;
    }
  }

  // STRICT Ring Color Change: ball must actually pass INSIDE the ring opening
  ringMeshes.forEach((r) => {
    const dx = ballPos.x - r.mesh.position.x;
    const dy = ballPos.y - r.mesh.position.y;
    const dz = Math.abs(ballPos.z - r.mesh.position.z);
    const radialDist = Math.hypot(dx, dy);

    if (dz <= 0.6 && radialDist <= r.radius - 0.12 && ballColorKey !== r.colorKey) {
      ballColorKey = r.colorKey;
      const c = COLORS[r.colorKey];
      ballMat.color.set(c.hex);
      hudBallColorEl.textContent = c.name;
      ballSwatchEl.style.background = c.hex;
      statusTickerEl.textContent = `Ball is now ${c.name}! Clear all ${c.name} lasers.`;
      playColorMatchSound();
    }
  });

  // Update Ball mesh & rolling rotation
  ballMesh.position.copy(ballPos);
  ballMesh.rotation.x += ballVel.z * dt * 1.4;
  ballMesh.rotation.z -= ballVel.x * dt * 1.4;

  // Angled chase camera kept inside the tall room
  const desiredCamX = Math.max(-halfW + 1.5, Math.min(halfW - 1.5, ballPos.x * 0.78));
  const desiredCamZ = Math.min(halfD - 1.2, ballPos.z + 9.2);
  const desiredCamY = Math.min(WALL_HEIGHT - 2, ballPos.y + 6.8);
  camera.position.lerp(new THREE.Vector3(desiredCamX, desiredCamY, desiredCamZ), Math.min(1, dt * 6));
  camera.lookAt(ballPos.x * 0.5, ballPos.y + 0.8, ballPos.z - 5);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();
  updatePhysics(dt, elapsed);
  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// 10. Controls
function setKey(key, pressed) {
  if (key in keys) keys[key] = pressed;
}

window.addEventListener('keydown', (e) => {
  initAudioContext();
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') setKey('left', true);
  if (code === 'ArrowRight' || code === 'KeyD') setKey('right', true);
  if (code === 'ArrowUp' || code === 'KeyW') setKey('up', true);
  if (code === 'ArrowDown' || code === 'KeyS') setKey('down', true);
  if (code === 'Space') { e.preventDefault(); setKey('jump', true); }
  if (code === 'KeyP') togglePause();
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') setKey('left', false);
  if (code === 'ArrowRight' || code === 'KeyD') setKey('right', false);
  if (code === 'ArrowUp' || code === 'KeyW') setKey('up', false);
  if (code === 'ArrowDown' || code === 'KeyS') setKey('down', false);
  if (code === 'Space') setKey('jump', false);
});

function bindTouchBtn(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  const down = (e) => { e.preventDefault(); initAudioContext(); setKey(key, true); el.classList.add('pressed'); };
  const up = (e) => { e.preventDefault(); setKey(key, false); el.classList.remove('pressed'); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}

bindTouchBtn('btn-up', 'up');
bindTouchBtn('btn-down', 'down');
bindTouchBtn('btn-left', 'left');
bindTouchBtn('btn-right', 'right');
bindTouchBtn('btn-jump', 'jump');

muteToggleBtn.addEventListener('click', () => {
  initAudioContext();
  isMuted = !isMuted;
  speakerOnIcon.classList.toggle('hidden', isMuted);
  speakerOffIcon.classList.toggle('hidden', !isMuted);
  if (!isMuted) playButtonSound();
});

function togglePause() {
  if (!gameStarted || isTransitioning || inTutorial) return;
  initAudioContext();
  playButtonSound();
  isPaused = !isPaused;
  pauseModal.classList.toggle('hidden', !isPaused);
}

pauseBtn.addEventListener('click', togglePause);
resumeBtn.addEventListener('click', togglePause);

restartLevelBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  isPaused = false;
  pauseModal.classList.add('hidden');
  buildLevel(currentLevelIdx);
});

rulesBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  rulesModal.classList.remove('hidden');
});

document.querySelectorAll('.dialog-close').forEach((btn) => {
  btn.addEventListener('click', () => {
    initAudioContext();
    playButtonSound();
    document.getElementById(btn.getAttribute('data-close')).classList.add('hidden');
  });
});

playAgainBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  isPaused = false;
  victoryModal.classList.add('hidden');
  loadLevel(0);
});

// 11. Startup: Title fades in -> 2s -> Logo fades in -> 2s -> Fade out -> Visual Tutorial -> Level 1 of 10
window.addEventListener('DOMContentLoaded', () => {
  initThree();
  buildLevel(0);
  animate();

  setTimeout(() => {
    if (introScreen) {
      introScreen.style.opacity = '0';
      setTimeout(() => {
        introScreen.remove();
        startTutorial();
      }, 600);
    }
  }, 4000);
});
