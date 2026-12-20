/**
 * Maze Color Craze Engine
 * Click Sync Games - 10-Level 2D Vertical Pegboard with 5s Fading Switches,
 * Orange Internal Zig-Zags, 7 Random Color Landing Zones, 3s Freeze Power & 10s Tutorial
 */

const TOTAL_LEVELS = 10;
const ZONE_COUNT = 7;
const SWITCH_DURATION = 5.0;
const FREEZE_DURATION = 3.0;
const TUTORIAL_DURATION_MS = 10000;

const COLORS = [
  { name: 'Red',    hex: '#e74c3c' },
  { name: 'Blue',   hex: '#3498db' },
  { name: 'Green',  hex: '#2ecc71' },
  { name: 'Purple', hex: '#9b59b6' },
  { name: 'Orange', hex: '#e67e22' },
  { name: 'Cyan',   hex: '#1abc9c' },
  { name: 'Pink',   hex: '#e91e63' }
];

const TUTORIAL_STEPS = [
  { badge: 'STEP 1 / 4', text: 'Drop balls into matching colored zones.' },
  { badge: 'STEP 2 / 4', text: 'Tap between 2 pegs to place a switch.' },
  { badge: 'STEP 3 / 4', text: 'Switches fade in 5s. Use FREEZE (3s) to pause.' },
  { badge: 'STEP 4 / 4', text: 'Levels 8–10 add duplicate color pairs!' }
];

// 1. Audio Synthesizer (matches Match & Roll)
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
function playBounceSound() { playTone(380 + Math.random() * 140, 260, 0.04, 'triangle', 0.06); }
function playPlaceSwitchSound() { playTone(720, 480, 0.07, 'square', 0.08); }
function playFreezeSound() { playTone(880, 440, 0.2, 'sine', 0.14); }
function playMissSound() { playTone(180, 95, 0.18, 'sawtooth', 0.12); }
function playMatchSound() {
  playTone(523, 784, 0.12, 'triangle', 0.16);
  setTimeout(() => playTone(784, 1046, 0.2, 'sine', 0.16), 80);
}
function playLevelClearSound() {
  playTone(440, 660, 0.15, 'triangle', 0.18);
  setTimeout(() => playTone(660, 880, 0.18, 'triangle', 0.18), 120);
  setTimeout(() => playTone(880, 1320, 0.3, 'sine', 0.2), 240);
}

// 2. DOM Elements
const introScreen = document.getElementById('intro-screen');
const tutorialOverlay = document.getElementById('tutorial-overlay');
const tutorialStepBadge = document.getElementById('tutorial-step-badge');
const tutorialTimerEl = document.getElementById('tutorial-timer');
const tutorialTextEl = document.getElementById('tutorial-text');
const tutorialProgressBar = document.getElementById('tutorial-progress-bar');
const tutorialSkipBtn = document.getElementById('tutorial-skip-btn');
const tutSwitchNum = document.getElementById('tut-switch-num');

const levelBanner = document.getElementById('level-banner');
const levelBannerText = document.getElementById('level-banner-text');
const headerEl = document.querySelector('.game-header');
const viewportEl = document.getElementById('game-viewport');

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const hudLevelEl = document.getElementById('hud-level');
const hudBallColorEl = document.getElementById('hud-ball-color');
const hudBallsLeftEl = document.getElementById('hud-balls-left');
const ballSwatchEl = document.getElementById('ball-swatch');
const statusTickerEl = document.getElementById('status-ticker');

const switchRightBtn = document.getElementById('switch-right-btn');
const switchLeftBtn = document.getElementById('switch-left-btn');
const freezeBtn = document.getElementById('freeze-btn');
const freezeOverlay = document.getElementById('freeze-overlay');
const freezeTimerText = document.getElementById('freeze-timer-text');
const dropBallBtn = document.getElementById('drop-ball-btn');
const resetInlineBtn = document.getElementById('reset-inline-btn');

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

// 3. Board Geometry
const W = canvas.width;
const H = canvas.height;
const WALL_MARGIN = 34;
const PEG_RADIUS = 5;
const BALL_RADIUS = 13;
const ZONE_HEIGHT = 68;
const ZONE_TOP = H - ZONE_HEIGHT;
const ZONE_WIDTH = (W - WALL_MARGIN * 2) / ZONE_COUNT;
const GRAVITY = 560;

// 4. Game State
let currentLevel = 1;
let isPaused = false;
let isTransitioning = false;
let gameStarted = false;
let inTutorial = false;
let tutorialInterval = null;
let selectedSwitchDir = 'down-right';
let freezeTimeLeft = 0;
let statusTimeout = null;

let pegs = [];
let zigZags = [];
let switches = [];
let zoneColors = [];
let ballQueue = [];
let activeBalls = [];
let scoredBalls = [];
let hoverEdge = null;
let lastTime = performance.now();

function resizeViewport() {
  const headerH = headerEl ? headerEl.offsetHeight : 51;
  viewportEl.style.height = `calc(100dvh - ${headerH}px)`;
}

function setStatusMessage(msg, autoClearMs = 2600) {
  if (statusTimeout) {
    clearTimeout(statusTimeout);
    statusTimeout = null;
  }
  if (!msg) {
    statusTickerEl.textContent = '';
    statusTickerEl.classList.add('hidden');
  } else {
    statusTickerEl.textContent = msg;
    statusTickerEl.classList.remove('hidden');
    if (autoClearMs > 0) {
      statusTimeout = setTimeout(() => {
        statusTickerEl.classList.add('hidden');
      }, autoClearMs);
    }
  }
}

function startTutorial() {
  inTutorial = true;
  tutorialOverlay.classList.remove('hidden');
  const start = Date.now();

  const tick = () => {
    const elapsed = Date.now() - start;
    const remaining = Math.max(0, TUTORIAL_DURATION_MS - elapsed);
    const pct = (remaining / TUTORIAL_DURATION_MS) * 100;
    const stepIdx = Math.min(TUTORIAL_STEPS.length - 1, Math.floor((elapsed / TUTORIAL_DURATION_MS) * TUTORIAL_STEPS.length));

    tutorialStepBadge.textContent = TUTORIAL_STEPS[stepIdx].badge;
    tutorialTextEl.textContent = TUTORIAL_STEPS[stepIdx].text;
    tutorialTimerEl.textContent = `${Math.ceil(remaining / 1000)}s`;
    tutorialProgressBar.style.width = `${pct}%`;

    // Animate the in-game-style countdown circle in the tutorial (5 -> 1 repeating)
    if (tutSwitchNum) {
      const cycleSec = 5 - (Math.floor(elapsed / 1000) % 5);
      tutSwitchNum.textContent = cycleSec.toString();
      tutSwitchNum.setAttribute('fill', cycleSec <= 2 ? '#e74c3c' : '#ffd866');
    }

    if (remaining <= 0) {
      finishTutorial();
    }
  };

  tick();
  tutorialInterval = setInterval(tick, 100);
}

function finishTutorial() {
  if (!inTutorial) return;
  inTutorial = false;
  if (tutorialInterval) {
    clearInterval(tutorialInterval);
    tutorialInterval = null;
  }
  tutorialOverlay.classList.add('hidden');
  gameStarted = true;
  showLevelBanner(1);
}

tutorialSkipBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  finishTutorial();
});

function buildBoard() {
  pegs = [];
  zigZags = [];

  const rows = 9;
  const startY = 82;
  const rowGap = 54;
  const innerW = W - WALL_MARGIN * 2;
  const colsEven = 7;
  const colGap = innerW / (colsEven + 1);

  for (let r = 0; r < rows; r++) {
    const isOffset = r % 2 === 1;
    const cols = isOffset ? colsEven - 1 : colsEven;
    const offsetX = isOffset ? colGap * 0.5 : 0;
    for (let c = 0; c < cols; c++) {
      pegs.push({
        row: r,
        col: c,
        x: WALL_MARGIN + colGap * (c + 1) + offsetX,
        y: startY + r * rowGap
      });
    }
  }

  // Orange internal zig-zags on far left & far right edges
  const triDepth = 28;
  for (let r = 0; r < rows - 1; r++) {
    const yTop = startY + r * rowGap - 18;
    const yMid = yTop + rowGap * 0.5;
    const yBot = yTop + rowGap;

    zigZags.push({ x1: WALL_MARGIN, y1: yTop, x2: WALL_MARGIN + triDepth, y2: yMid });
    zigZags.push({ x1: WALL_MARGIN + triDepth, y1: yMid, x2: WALL_MARGIN, y2: yBot });

    zigZags.push({ x1: W - WALL_MARGIN, y1: yTop, x2: W - WALL_MARGIN - triDepth, y2: yMid });
    zigZags.push({ x1: W - WALL_MARGIN - triDepth, y1: yMid, x2: W - WALL_MARGIN, y2: yBot });
  }
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function showLevelBanner(lvl) {
  isTransitioning = true;
  levelBannerText.textContent = `Level ${lvl} of ${TOTAL_LEVELS}`;
  levelBanner.classList.remove('hidden', 'animate-banner');
  void levelBanner.offsetWidth;
  levelBanner.classList.add('animate-banner');

  setTimeout(() => {
    levelBanner.classList.add('hidden');
    levelBanner.classList.remove('animate-banner');
    isTransitioning = false;
  }, 2000);
}

function setupLevel(lvl, withBanner = true) {
  currentLevel = lvl;
  switches = [];
  activeBalls = [];
  scoredBalls = [];
  freezeTimeLeft = 0;
  freezeOverlay.classList.add('hidden');
  freezeBtn.disabled = false;

  const uniqueCount = Math.min(lvl, ZONE_COUNT);
  const chosen = COLORS.slice(0, uniqueCount);

  // Randomly assign landing zones
  const slots = new Array(ZONE_COUNT).fill(null);
  const indices = shuffle([0, 1, 2, 3, 4, 5, 6]);
  for (let i = 0; i < uniqueCount; i++) {
    slots[indices[i]] = chosen[i];
  }
  zoneColors = slots;

  // Build ball queue (Lv1=1 Red ... Lv7=7 colors; Lv8-10 add duplicate pairs)
  ballQueue = chosen.map((c) => ({ ...c }));
  if (lvl >= 8) {
    const pairCount = lvl - 7;
    const pairs = shuffle(chosen).slice(0, pairCount);
    pairs.forEach((p) => ballQueue.push({ ...p }));
  }

  updateHud();
  setStatusMessage(lvl >= 8 ? `Level ${lvl}: Pair duplicate colors!` : '');

  if (withBanner) showLevelBanner(lvl);
}

function updateHud() {
  hudLevelEl.textContent = `${currentLevel} / ${TOTAL_LEVELS}`;
  hudBallsLeftEl.textContent = ballQueue.length + activeBalls.length;

  if (ballQueue.length > 0) {
    hudBallColorEl.textContent = ballQueue[0].name;
    ballSwatchEl.style.background = ballQueue[0].hex;
    dropBallBtn.disabled = false;
  } else {
    hudBallColorEl.textContent = 'None';
    ballSwatchEl.style.background = '#475569';
    dropBallBtn.disabled = true;
  }
}

function dropNextBall() {
  if (!gameStarted || isPaused || isTransitioning || inTutorial || ballQueue.length === 0) return;
  initAudioContext();
  const color = ballQueue.shift();
  activeBalls.push({
    x: W / 2 + (Math.random() - 0.5) * 60,
    y: 26,
    vx: (Math.random() - 0.5) * 28,
    vy: 0,
    color
  });
  playTone(500, 340, 0.08, 'triangle', 0.14);
  updateHud();
}

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height)
  };
}

function findNearestSwitchPair(mx, my) {
  let best = null;
  let bestDist = 56; // Slightly larger forgiving radius for mobile touch

  for (let i = 0; i < pegs.length; i++) {
    const a = pegs[i];
    for (let j = 0; j < pegs.length; j++) {
      const b = pegs[j];
      if (b.row !== a.row + 1) continue;
      const dx = b.x - a.x;
      if (selectedSwitchDir === 'down-right' && (dx <= 5 || dx > 65)) continue;
      if (selectedSwitchDir === 'down-left' && (dx >= -5 || dx < -65)) continue;

      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const d = Math.hypot(mx - midX, my - midY);
      if (d < bestDist) {
        bestDist = d;
        best = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
      }
    }
  }
  return best;
}

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const pt = getCanvasCoords(e);
  hoverEdge = findNearestSwitchPair(pt.x, pt.y);
});

canvas.addEventListener('pointerleave', () => {
  hoverEdge = null;
});

canvas.addEventListener('pointerdown', (e) => {
  if (!gameStarted || isPaused || isTransitioning || inTutorial) return;
  e.preventDefault();
  initAudioContext();
  const pt = getCanvasCoords(e);
  const pair = findNearestSwitchPair(pt.x, pt.y);
  if (pair) {
    switches.push({
      x1: pair.x1,
      y1: pair.y1,
      x2: pair.x2,
      y2: pair.y2,
      life: SWITCH_DURATION,
      maxLife: SWITCH_DURATION
    });
    playPlaceSwitchSound();
  }
});

function collideBallSegment(ball, x1, y1, x2, y2, restitution = 0.62) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return;

  let t = ((ball.x - x1) * vx + (ball.y - y1) * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;

  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const dist = Math.hypot(dx, dy);

  if (dist < BALL_RADIUS && dist > 0.0001) {
    const nx = dx / dist;
    const ny = dy / dist;
    ball.x += nx * (BALL_RADIUS - dist);
    ball.y += ny * (BALL_RADIUS - dist);

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + restitution) * vn * nx;
      ball.vy -= (1 + restitution) * vn * ny;
      playBounceSound();
    }
  }
}

function update(dt) {
  if (!gameStarted || isPaused || isTransitioning || inTutorial) return;

  if (freezeTimeLeft > 0) {
    freezeTimeLeft = Math.max(0, freezeTimeLeft - dt);
    freezeTimerText.textContent = freezeTimeLeft.toFixed(1);
    if (freezeTimeLeft === 0) {
      freezeOverlay.classList.add('hidden');
      freezeBtn.disabled = false;
    }
    return;
  }

  for (let i = switches.length - 1; i >= 0; i--) {
    switches[i].life -= dt;
    if (switches[i].life <= 0) switches.splice(i, 1);
  }

  for (let i = activeBalls.length - 1; i >= 0; i--) {
    const b = activeBalls[i];
    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x - BALL_RADIUS < WALL_MARGIN) {
      b.x = WALL_MARGIN + BALL_RADIUS;
      b.vx = Math.abs(b.vx) * 0.65;
    }
    if (b.x + BALL_RADIUS > W - WALL_MARGIN) {
      b.x = W - WALL_MARGIN - BALL_RADIUS;
      b.vx = -Math.abs(b.vx) * 0.65;
    }

    for (const z of zigZags) {
      collideBallSegment(b, z.x1, z.y1, z.x2, z.y2, 0.7);
    }

    for (const sw of switches) {
      collideBallSegment(b, sw.x1, sw.y1, sw.x2, sw.y2, 0.45);
    }

    for (const p of pegs) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_RADIUS + PEG_RADIUS;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        b.x = p.x + nx * minDist;
        b.y = p.y + ny * minDist;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 1.65 * vn * nx;
          b.vy -= 1.65 * vn * ny;
          if (Math.abs(b.vx) < 8) b.vx += Math.random() < 0.5 ? -18 : 18;
          playBounceSound();
        }
      }
    }

    if (b.y + BALL_RADIUS >= ZONE_TOP + 22) {
      const zoneIdx = Math.max(0, Math.min(ZONE_COUNT - 1, Math.floor((b.x - WALL_MARGIN) / ZONE_WIDTH)));
      const zone = zoneColors[zoneIdx];

      if (zone && zone.name === b.color.name) {
        playMatchSound();
        scoredBalls.push({
          x: WALL_MARGIN + (zoneIdx + 0.5) * ZONE_WIDTH,
          y: H - BALL_RADIUS - 8,
          color: b.color
        });
        activeBalls.splice(i, 1);
        setStatusMessage(`${b.color.name} matched!`);

        if (ballQueue.length === 0 && activeBalls.length === 0) {
          playLevelClearSound();
          if (currentLevel < TOTAL_LEVELS) {
            setTimeout(() => setupLevel(currentLevel + 1), 850);
          } else {
            isPaused = true;
            victoryModal.classList.remove('hidden');
          }
        }
      } else {
        playMissSound();
        ballQueue.unshift(b.color);
        activeBalls.splice(i, 1);
        setStatusMessage(`${b.color.name} missed — try again!`);
      }
      updateHud();
    }
  }
}

function render() {
  ctx.clearRect(0, 0, W, H);

  // Plain 2D white board
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Side orange rails
  ctx.fillStyle = '#f39c12';
  ctx.fillRect(0, 0, WALL_MARGIN, H);
  ctx.fillRect(W - WALL_MARGIN, 0, WALL_MARGIN, H);

  // Orange internal zig-zags
  ctx.fillStyle = '#f39c12';
  for (let i = 0; i < zigZags.length; i += 2) {
    const z1 = zigZags[i];
    const z2 = zigZags[i + 1];
    ctx.beginPath();
    ctx.moveTo(z1.x1, z1.y1);
    ctx.lineTo(z1.x2, z1.y2);
    ctx.lineTo(z2.x2, z2.y2);
    ctx.closePath();
    ctx.fill();
  }

  // 7 Landing Zones
  for (let i = 0; i < ZONE_COUNT; i++) {
    const x = WALL_MARGIN + i * ZONE_WIDTH;
    const zc = zoneColors[i];

    ctx.fillStyle = zc ? zc.hex : '#e2e8f0';
    ctx.fillRect(x, ZONE_TOP, ZONE_WIDTH, ZONE_HEIGHT);

    if (zc) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(zc.name.toUpperCase(), x + ZONE_WIDTH / 2, ZONE_TOP + 22);
    }

    if (i > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 2, ZONE_TOP - 10, 4, ZONE_HEIGHT + 10);
    }
  }

  // Bottom border
  ctx.fillStyle = '#f39c12';
  ctx.fillRect(0, H - 8, W, 8);

  // Hover switch preview (desktop)
  if (hoverEdge) {
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 152, 219, 0.72)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(hoverEdge.x1, hoverEdge.y1);
    ctx.lineTo(hoverEdge.x2, hoverEdge.y2);
    ctx.stroke();
    ctx.restore();
  }

  // Installed 5s switches with literal countdown clock
  for (const sw of switches) {
    const alpha = Math.max(0.15, sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sw.x1, sw.y1);
    ctx.lineTo(sw.x2, sw.y2);
    ctx.stroke();

    const midX = (sw.x1 + sw.x2) / 2;
    const midY = (sw.y1 + sw.y2) / 2;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b140f';
    ctx.beginPath();
    ctx.arc(midX, midY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sw.life < 2 ? '#e74c3c' : '#ffd866';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.ceil(sw.life).toString(), midX, midY);
    ctx.restore();
  }

  // Pegs
  for (const p of pegs) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PEG_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(p.x - 1.5, p.y - 1.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scored balls
  for (const sb of scoredBalls) {
    ctx.fillStyle = sb.color.hex;
    ctx.beginPath();
    ctx.arc(sb.x, sb.y, BALL_RADIUS - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Active balls
  for (const b of activeBalls) {
    ctx.fillStyle = b.color.hex;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render();
}

// 5. Controls & Wiring
switchRightBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  selectedSwitchDir = 'down-right';
  switchRightBtn.classList.add('active');
  switchLeftBtn.classList.remove('active');
});

switchLeftBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  selectedSwitchDir = 'down-left';
  switchLeftBtn.classList.add('active');
  switchRightBtn.classList.remove('active');
});

freezeBtn.addEventListener('click', () => {
  if (!gameStarted || isPaused || isTransitioning || inTutorial || freezeTimeLeft > 0) return;
  initAudioContext();
  playFreezeSound();
  freezeTimeLeft = FREEZE_DURATION;
  freezeTimerText.textContent = FREEZE_DURATION.toFixed(1);
  freezeOverlay.classList.remove('hidden');
  freezeBtn.disabled = true;
});

dropBallBtn.addEventListener('click', dropNextBall);
resetInlineBtn.addEventListener('click', () => {
  initAudioContext();
  playButtonSound();
  setupLevel(currentLevel, false);
});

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
  setupLevel(currentLevel, false);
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
  setupLevel(1);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'Space') {
    e.preventDefault();
    dropNextBall();
  }
});

window.addEventListener('resize', resizeViewport);
window.addEventListener('orientationchange', () => setTimeout(resizeViewport, 150));

// 6. Startup: Title fades in -> 2s -> Logo fades in -> 2s -> Fade out -> 10s Tutorial -> Level 1 of 10
window.addEventListener('DOMContentLoaded', () => {
  resizeViewport();
  buildBoard();
  setupLevel(1, false);
  requestAnimationFrame(animate);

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
