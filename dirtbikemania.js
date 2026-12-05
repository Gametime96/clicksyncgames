/* =========================================================
   DIRT BIKE MANIA — High-Definition 3D WebGL Motocross Racer
   Curving Tracks, Bottom-Right 4-Arrow Pad, Balanced Pacing,
   and Unobstructed Overhead Chase Camera Inside 360° Loops
   ========================================================= */

// --- SPLASH SCREEN SEQUENCE ---
// 1.0s: "DIRT BIKE MANIA" fades in (CSS delay 1s)
// 2.0s: "clicksyncgameslogo.jpeg" fades in beneath it (CSS delay 2s)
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

// --- WEB AUDIO SYNTHESIZER (Realistic 4-Stroke Engine, Crashes, Boosts) ---
const soundFX = (() => {
    let audioCtx = null;
    let isMuted = false;
    let engineOsc1 = null;
    let engineOsc2 = null;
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

    function playTone(freq, endFreq, duration, type = 'sine', volume = 0.14, delay = 0) {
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
        filter.frequency.setValueAtTime(880, audioCtx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(120, audioCtx.currentTime + duration);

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
            if (!audioCtx || engineOsc1) return;

            const filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(340, audioCtx.currentTime);

            engineOsc1 = audioCtx.createOscillator();
            engineOsc2 = audioCtx.createOscillator();
            engineGain = audioCtx.createGain();

            engineOsc1.type = 'sawtooth';
            engineOsc2.type = 'triangle';
            engineOsc1.frequency.setValueAtTime(42, audioCtx.currentTime);
            engineOsc2.frequency.setValueAtTime(84, audioCtx.currentTime);

            engineGain.gain.setValueAtTime(0.025, audioCtx.currentTime);

            engineOsc1.connect(filter);
            engineOsc2.connect(filter);
            filter.connect(engineGain);
            engineGain.connect(audioCtx.destination);

            engineOsc1.start();
            engineOsc2.start();
        },
        updateEngine(speedRatio, active) {
            if (!audioCtx || !engineOsc1 || !engineGain) return;
            if (isMuted || !active) {
                engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
                return;
            }
            const baseFreq = 38 + speedRatio * 74;
            const targetVol = 0.022 + speedRatio * 0.035;
            engineOsc1.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.06);
            engineOsc2.frequency.setTargetAtTime(baseFreq * 2.02, audioCtx.currentTime, 0.06);
            engineGain.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.06);
        },
        stopEngine() {
            if (engineOsc1) {
                try { engineOsc1.stop(); } catch (e) {}
                try { engineOsc2.stop(); } catch (e) {}
                engineOsc1.disconnect();
                engineOsc2.disconnect();
                engineOsc1 = null;
                engineOsc2 = null;
                engineGain = null;
            }
        },
        uiClick() {
            playTone(520, 680, 0.06, 'sine', 0.08);
        },
        speedBoost() {
            playTone(240, 740, 0.25, 'sawtooth', 0.12);
            playTone(380, 960, 0.25, 'triangle', 0.09, 0.04);
        },
        spikeHit() {
            playNoiseBurst(0.28, 0.25);
            playTone(190, 58, 0.26, 'sawtooth', 0.17);
        },
        bikeBump() {
            playNoiseBurst(0.18, 0.2);
            playTone(145, 52, 0.18, 'square', 0.15);
        },
        loopComplete() {
            playTone(392, 587, 0.14, 'triangle', 0.11, 0);
            playTone(587, 880, 0.20, 'triangle', 0.13, 0.1);
        },
        levelUp() {
            playTone(440, 440, 0.1, 'triangle', 0.11, 0);
            playTone(554, 554, 0.1, 'triangle', 0.11, 0.09);
            playTone(659, 659, 0.12, 'triangle', 0.11, 0.18);
            playTone(880, 880, 0.22, 'triangle', 0.13, 0.27);
        },
        gameOver() {
            playNoiseBurst(0.45, 0.28);
            playTone(250, 48, 0.45, 'sawtooth', 0.19);
        },
        victory() {
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((n, idx) => {
                playTone(n, n, 0.18, 'triangle', 0.13, idx * 0.11);
            });
        }
    };
})();

document.getElementById('muteBtn').addEventListener('click', () => soundFX.toggleMute());

// --- 6 HIGH-DEFINITION REALISTIC LEVEL THEMES WITH CURVING PATHS ---
// Pacing slowed by 2x so each race takes twice as long and curves require active steering
const LEVEL_THEMES = {
    1: {
        name: 'Dust Bowl Motocross',
        skyTop: 0x3b82f6,
        fogColor: 0xcbd5e1,
        groundColor: 0x854d0e,
        roadColor: '#7c3f11',
        roadAccent: '#5c2d0c',
        railColor: 0xd1d5db,
        railPost: 0xb91c1c,
        loopColor: 0xd97706,
        ambientIntensity: 0.65,
        sunColor: 0xfffbeb,
        sunIntensity: 1.15,
        scenery: 'canyon',
        trackLength: 1650,
        curveAmp1: 24,
        curveFreq1: 0.0052,
        curveAmp2: 11,
        curveFreq2: 0.0115
    },
    2: {
        name: 'Midnight Harbor Highway',
        skyTop: 0x0f172a,
        fogColor: 0x1e293b,
        groundColor: 0x1e293b,
        roadColor: '#334155',
        roadAccent: '#475569',
        railColor: 0x94a3b8,
        railPost: 0xf59e0b,
        loopColor: 0x64748b,
        ambientIntensity: 0.55,
        sunColor: 0xe2e8f0,
        sunIntensity: 0.85,
        scenery: 'harbor',
        trackLength: 1800,
        curveAmp1: 28,
        curveFreq1: 0.0058,
        curveAmp2: 13,
        curveFreq2: 0.0125
    },
    3: {
        name: 'Downtown New York City',
        skyTop: 0x2563eb,
        fogColor: 0x93c5fd,
        groundColor: 0x374151,
        roadColor: '#1f2937',
        roadAccent: '#374151',
        railColor: 0xd1d5db,
        railPost: 0xd97706,
        loopColor: 0xeab308,
        ambientIntensity: 0.65,
        sunColor: 0xffffff,
        sunIntensity: 1.15,
        scenery: 'nyc',
        trackLength: 1950,
        curveAmp1: 30,
        curveFreq1: 0.0062,
        curveAmp2: 15,
        curveFreq2: 0.0132
    },
    4: {
        name: 'Red Rock Desert Ridge',
        skyTop: 0xd97706,
        fogColor: 0xfde68a,
        groundColor: 0x7c2d12,
        roadColor: '#9a3412',
        roadAccent: '#7c2d12',
        railColor: 0xe5e7eb,
        railPost: 0x1d4ed8,
        loopColor: 0xb45309,
        ambientIntensity: 0.68,
        sunColor: 0xffedd5,
        sunIntensity: 1.2,
        scenery: 'mesa',
        trackLength: 2100,
        curveAmp1: 34,
        curveFreq1: 0.0065,
        curveAmp2: 16,
        curveFreq2: 0.0140
    },
    5: {
        name: 'Pacific Redwood Trail',
        skyTop: 0x047857,
        fogColor: 0xa7f3d0,
        groundColor: 0x14532d,
        roadColor: '#5c3419',
        roadAccent: '#422410',
        railColor: 0xa8a29e,
        railPost: 0x78350f,
        loopColor: 0x92400e,
        ambientIntensity: 0.62,
        sunColor: 0xecfdf5,
        sunIntensity: 1.05,
        scenery: 'forest',
        trackLength: 2250,
        curveAmp1: 36,
        curveFreq1: 0.0068,
        curveAmp2: 18,
        curveFreq2: 0.0145
    },
    6: {
        name: 'Grand Championship Stadium',
        skyTop: 0x1d4ed8,
        fogColor: 0xdbeafe,
        groundColor: 0x4d7c0f,
        roadColor: '#78350f',
        roadAccent: '#59260b',
        railColor: 0xf8fafc,
        railPost: 0xdc2626,
        loopColor: 0xf59e0b,
        ambientIntensity: 0.7,
        sunColor: 0xffffff,
        sunIntensity: 1.25,
        scenery: 'stadium',
        trackLength: 2450,
        curveAmp1: 38,
        curveFreq1: 0.0072,
        curveAmp2: 20,
        curveFreq2: 0.0152
    }
};

// --- PROCEDURAL HIGH-DEFINITION TEXTURE GENERATOR ---
function createRoadTexture(baseHex, accentHex, isAsphalt) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');

    g.fillStyle = baseHex;
    g.fillRect(0, 0, 512, 512);

    // High-definition gravel / asphalt aggregate grain
    for (let i = 0; i < 9000; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 1 + Math.random() * 2.2;
        g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
        g.fillRect(x, y, r, r);
    }

    // Tire ruts & longitudinal wear tracks
    g.fillStyle = accentHex;
    g.globalAlpha = 0.35;
    [95, 195, 315, 415].forEach(rx => {
        g.fillRect(rx - 14, 0, 28, 512);
    });
    g.globalAlpha = 1.0;

    // Lane divider markings
    g.fillStyle = isAsphalt ? 'rgba(250, 204, 21, 0.75)' : 'rgba(255, 255, 255, 0.28)';
    [128, 256, 384].forEach((lx, idx) => {
        for (let y = 16; y < 512; y += 64) {
            g.fillRect(lx - (idx === 1 ? 4 : 2), y, idx === 1 ? 8 : 4, 34);
        }
    });

    // Edge shoulder rumble strips
    for (let y = 0; y < 512; y += 32) {
        g.fillStyle = (y / 32) % 2 === 0 ? '#dc2626' : '#f8fafc';
        g.fillRect(0, y, 14, 32);
        g.fillRect(498, y, 14, 32);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
}

function createCheckeredTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    const cols = 16;
    const rows = 4;
    const cw = c.width / cols;
    const ch = c.height / rows;
    for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
            g.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#0f172a';
            g.fillRect(col * cw, r * ch, cw, ch);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
}

function createSpeedStripTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0284c7';
    g.fillRect(0, 0, 128, 256);

    g.strokeStyle = '#facc15';
    g.lineWidth = 14;
    g.lineCap = 'round';
    for (let y = 48; y <= 220; y += 56) {
        g.beginPath();
        g.moveTo(24, y + 24);
        g.lineTo(64, y - 14);
        g.lineTo(104, y + 24);
        g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
}

// --- THREE.JS 3D SCENE SETUP ---
const webglMount = document.getElementById('webglMount');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 900);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
webglMount.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
sunLight.position.set(45, 95, 50);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 320;
const dShadow = 65;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
scene.add(sunLight);
scene.add(sunLight.target);

function syncRendererSize() {
    const rect = webglMount.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
    renderer.setSize(rect.width, rect.height, false);
}

if (window.ResizeObserver) {
    new ResizeObserver(() => syncRendererSize()).observe(webglMount);
} else {
    window.addEventListener('resize', syncRendererSize);
}
syncRendererSize();

// World group cleared & rebuilt on each level
let levelGroup = new THREE.Group();
scene.add(levelGroup);

const TRACK_HALF_W = 9.0; // Total road width = 18 world units (-9 to +9 relative to road center)

// --- CONTINUOUS S-CURVE ROAD CENTER FUNCTION ---
// Keeps start/finish straight and flattens gently at 360° loops so loops align cleanly
function getRoadCenterX(z, levelNum = state.level) {
    const theme = LEVEL_THEMES[levelNum];
    if (!theme) return 0;
    const dist = -z;
    if (dist <= 25) return 0;

    // Smoothly ramp curve amplitude in after the start line and out near finish line
    const startRamp = Math.min(1, (dist - 25) / 90);
    const endRamp = Math.min(1, Math.max(0, (theme.trackLength - dist) / 90));
    const envelope = startRamp * endRamp;

    const primary = Math.sin(dist * theme.curveFreq1) * theme.curveAmp1;
    const secondary = Math.sin(dist * theme.curveFreq2 + 0.8) * theme.curveAmp2;
    return (primary + secondary) * envelope;
}

// --- 3D HIGH-DEFINITION DIRT BIKE & RIDER BUILDER ---
function createDirtBikeMesh(suitHex, bikeHex, isPlayer) {
    const root = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
    const frameMat = new THREE.MeshStandardMaterial({ color: bikeHex, roughness: 0.35, metalness: 0.45 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.9 });
    const suitMat = new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.55, metalness: 0.1 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 });

    // Rear & Front Tires
    const wheelGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.32, 20);
    wheelGeo.rotateZ(Math.PI / 2);

    const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
    rearWheel.position.set(0, 0.62, 1.15);
    rearWheel.castShadow = true;
    root.add(rearWheel);

    const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    frontWheel.position.set(0, 0.62, -1.25);
    frontWheel.castShadow = true;
    root.add(frontWheel);

    // Metallic Rims
    const rimGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.34, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const rearRim = new THREE.Mesh(rimGeo, rimMat);
    rearRim.position.copy(rearWheel.position);
    root.add(rearRim);
    const frontRim = new THREE.Mesh(rimGeo, rimMat);
    frontRim.position.copy(frontWheel.position);
    root.add(frontRim);

    // Chassis / Engine Block
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 1.15), chromeMat);
    engine.position.set(0, 0.85, 0);
    engine.castShadow = true;
    root.add(engine);

    // Fairing & Fuel Tank
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 1.65), frameMat);
    body.position.set(0, 1.22, -0.08);
    body.rotation.x = 0.08;
    body.castShadow = true;
    root.add(body);

    // Rear Fender
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.85), frameMat);
    rearFender.position.set(0, 1.32, 1.05);
    rearFender.rotation.x = -0.25;
    root.add(rearFender);

    // Dual Chrome Exhaust Pipes
    const pipeGeo = new THREE.CylinderGeometry(0.07, 0.08, 1.05, 10);
    pipeGeo.rotateX(Math.PI / 2 - 0.18);
    [-0.26, 0.26].forEach(px => {
        const pipe = new THREE.Mesh(pipeGeo, chromeMat);
        pipe.position.set(px, 1.02, 0.72);
        root.add(pipe);
    });

    // Front Suspension Forks
    [-0.2, 0.2].forEach(fx => {
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 10), chromeMat);
        fork.position.set(fx, 1.12, -1.02);
        fork.rotation.x = -0.35;
        root.add(fork);
    });

    // Handlebars
    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 10), chromeMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 1.62, -0.78);
    root.add(bars);

    // Articulated Motocross Rider
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.78, 0.38), suitMat);
    torso.position.set(0, 1.78, 0.12);
    torso.rotation.x = 0.32;
    torso.castShadow = true;
    root.add(torso);

    // Rider Arms gripping handlebars
    [-0.36, 0.36].forEach(ax => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.76, 10), suitMat);
        arm.position.set(ax, 1.76, -0.34);
        arm.rotation.x = 1.15;
        root.add(arm);
    });

    // Rider Legs
    [-0.28, 0.28].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.78, 10), suitMat);
        leg.position.set(lx, 1.18, 0.15);
        leg.rotation.x = -0.25;
        root.add(leg);
    });

    // Motocross Helmet & Tinted Visor
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 18), helmetMat);
    head.position.set(0, 2.32, -0.06);
    head.castShadow = true;
    root.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.22), visorMat);
    visor.position.set(0, 2.32, -0.25);
    root.add(visor);

    // Boost Flame Cone (hidden unless speed strip active)
    const flameGeo = new THREE.ConeGeometry(0.28, 1.35, 14);
    flameGeo.rotateX(Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    const boostFlame = new THREE.Mesh(flameGeo, flameMat);
    boostFlame.position.set(0, 1.0, 1.85);
    boostFlame.visible = false;
    root.add(boostFlame);

    // Subtle Player Beacon Marker above helmet so you always spot yourself clearly
    if (isPlayer) {
        const marker = new THREE.Mesh(
            new THREE.ConeGeometry(0.22, 0.38, 4),
            new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        marker.rotation.x = Math.PI;
        marker.position.set(0, 2.95, -0.06);
        root.add(marker);
    }

    return {
        mesh: root,
        rearWheel,
        frontWheel,
        tireMat,
        boostFlame
    };
}

// --- TRUE 3D VERTICAL 360° LOOP-DE-LOOP BUILDER ---
// Built with transparent/open upper visibility and elevated chase camera clearance
// so the rider never disappears behind the structure!
function build3DVerticalLoop(centerX, centerZ, radius, loopColorHex) {
    const loopGroup = new THREE.Group();
    const width = TRACK_HALF_W * 1.85;
    const segments = 56;
    const helixShift = 1.6;

    const deckMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.4,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide
    });
    const trimMat = new THREE.MeshStandardMaterial({
        color: loopColorHex,
        roughness: 0.3,
        metalness: 0.6
    });
    const steelMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.4,
        metalness: 0.75
    });

    for (let i = 0; i < segments; i++) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const a0 = t0 * Math.PI * 2;
        const a1 = t1 * Math.PI * 2;

        const y0 = radius * (1 - Math.cos(a0));
        const z0 = centerZ - radius * Math.sin(a0);
        const x0 = centerX + (t0 - 0.5) * helixShift;

        const y1 = radius * (1 - Math.cos(a1));
        const z1 = centerZ - radius * Math.sin(a1);
        const x1 = centerX + (t1 - 0.5) * helixShift;

        const midX = (x0 + x1) * 0.5;
        const midY = (y0 + y1) * 0.5;
        const midZ = (z0 + z1) * 0.5;
        const segLen = Math.hypot(y1 - y0, z1 - z0) + 0.08;
        const midAngle = (a0 + a1) * 0.5;

        const segMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, segLen), deckMat);
        segMesh.position.set(midX, midY, midZ);
        segMesh.rotation.x = midAngle;
        segMesh.receiveShadow = true;
        loopGroup.add(segMesh);

        // Side guard rails on the 360 loop
        [-width * 0.5, width * 0.5].forEach(sideX => {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.75, segLen), trimMat);
            rail.position.set(midX + sideX, midY, midZ);
            rail.rotation.x = midAngle;
            loopGroup.add(rail);
        });
    }

    // Structural A-frame steel support towers set outside the track edges so sightlines stay clear
    [-width * 0.58, width * 0.58].forEach(sx => {
        const legFront = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, radius * 2.02, 10), steelMat);
        legFront.position.set(centerX + sx, radius, centerZ - radius * 0.55);
        legFront.rotation.x = -0.25;
        loopGroup.add(legFront);

        const legBack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, radius * 2.02, 10), steelMat);
        legBack.position.set(centerX + sx, radius, centerZ + radius * 0.55);
        legBack.rotation.x = 0.25;
        loopGroup.add(legBack);
    });

    levelGroup.add(loopGroup);
}

// --- INPUT STATE & ON-SCREEN 4-ARROW PAD BINDINGS ---
const keys = {
    up: false,
    down: false,
    left: false,
    right: false
};

const arrowBtnMap = {
    up: document.getElementById('btnKeyUp'),
    down: document.getElementById('btnKeyDown'),
    left: document.getElementById('btnKeyLeft'),
    right: document.getElementById('btnKeyRight')
};

function setControlState(dir, isDown) {
    keys[dir] = isDown;
    if (arrowBtnMap[dir]) {
        arrowBtnMap[dir].classList.toggle('pressed', isDown);
    }
}

window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') setControlState('up', true);
    if (k === 'arrowdown' || k === 's') setControlState('down', true);
    if (k === 'arrowleft' || k === 'a') setControlState('left', true);
    if (k === 'arrowright' || k === 'd') setControlState('right', true);

    if (!state.isRunning) return;
    if (k === 'p') togglePause();
    if (k === 'm') soundFX.toggleMute();
});

window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') setControlState('up', false);
    if (k === 'arrowdown' || k === 's') setControlState('down', false);
    if (k === 'arrowleft' || k === 'a') setControlState('left', false);
    if (k === 'arrowright' || k === 'd') setControlState('right', false);
});

function bindArrowButton(btnEl, keyProp) {
    if (!btnEl) return;
    const press = (e) => {
        e.preventDefault();
        setControlState(keyProp, true);
    };
    const release = (e) => {
        e.preventDefault();
        setControlState(keyProp, false);
    };
    btnEl.addEventListener('pointerdown', press);
    btnEl.addEventListener('pointerup', release);
    btnEl.addEventListener('pointerleave', release);
    btnEl.addEventListener('pointercancel', release);
}

bindArrowButton(arrowBtnMap.up, 'up');
bindArrowButton(arrowBtnMap.down, 'down');
bindArrowButton(arrowBtnMap.left, 'left');
bindArrowButton(arrowBtnMap.right, 'right');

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
const uiSpeed = document.getElementById('uiSpeed');
const speedHud = document.getElementById('speedHud');
const lifeBarBox = document.getElementById('lifeBarBox');
const lifeBarFill = document.getElementById('lifeBarFill');
const lifeBarText = document.getElementById('lifeBarText');
const returnLink = document.getElementById('returnLink');
const headerControls = document.getElementById('headerControls');
const arrowPadControls = document.getElementById('arrowPadControls');

function clearLevelScene() {
    while (levelGroup.children.length > 0) {
        levelGroup.remove(levelGroup.children[0]);
    }
}

// --- BUILD CURVING 3D ROAD RIBBON & GUARDRAILS ---
function buildCurvingRoadAndRails(theme, totalLen, levelNum) {
    const isAsphalt = (levelNum === 2 || levelNum === 3);
    const roadTex = createRoadTexture(theme.roadColor, theme.roadAccent, isAsphalt);

    const zStart = 80;
    const zEnd = -totalLen - 170;
    const stepZ = 6;
    const numSteps = Math.ceil((zStart - zEnd) / stepZ);

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= numSteps; i++) {
        const z = zStart - i * stepZ;
        const cx = getRoadCenterX(z, levelNum);
        const vCoord = (zStart - z) / 24;

        positions.push(cx - TRACK_HALF_W, 0.01, z);
        uvs.push(0, vCoord);

        positions.push(cx + TRACK_HALF_W, 0.01, z);
        uvs.push(1, vCoord);

        if (i < numSteps) {
            const row1 = i * 2;
            const row2 = (i + 1) * 2;
            indices.push(row1, row1 + 1, row2);
            indices.push(row1 + 1, row2 + 1, row2);
        }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: isAsphalt ? 0.65 : 0.88
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    levelGroup.add(roadMesh);

    // Guardrail posts & continuous segmented guardrails following the curves
    const railMat = new THREE.MeshStandardMaterial({ color: theme.railColor, roughness: 0.4, metalness: 0.6 });
    const postMat = new THREE.MeshStandardMaterial({ color: theme.railPost, roughness: 0.5 });
    const postGeo = new THREE.BoxGeometry(0.24, 0.95, 0.24);

    const railStep = 12;
    for (let z = 40; z > -totalLen - 90; z -= railStep) {
        const zNext = z - railStep;
        const cx1 = getRoadCenterX(z, levelNum);
        const cx2 = getRoadCenterX(zNext, levelNum);

        [-TRACK_HALF_W - 0.35, TRACK_HALF_W + 0.35].forEach(offset => {
            const x1 = cx1 + offset;
            const x2 = cx2 + offset;

            const post = new THREE.Mesh(postGeo, postMat);
            post.position.set(x1, 0.47, z);
            levelGroup.add(post);

            const segLen = Math.hypot(x2 - x1, zNext - z) + 0.15;
            const yaw = Math.atan2(x2 - x1, zNext - z);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.4, segLen), railMat);
            rail.position.set((x1 + x2) * 0.5, 0.72, (z + zNext) * 0.5);
            rail.rotation.y = yaw;
            levelGroup.add(rail);
        });
    }
}

// --- BUILD 3D TRACK, ENVIRONMENT, LOOPS, HAZARDS & 4 BIKES ---
function buildLevelTrack(levelNum) {
    clearLevelScene();

    const theme = LEVEL_THEMES[levelNum];
    const totalLen = theme.trackLength;

    scene.background = new THREE.Color(theme.skyTop);
    scene.fog = new THREE.Fog(theme.fogColor, 95, 420);
    ambientLight.intensity = theme.ambientIntensity;
    sunLight.color.setHex(theme.sunColor);
    sunLight.intensity = theme.sunIntensity;

    state.hazards = [];
    state.loops = [];
    state.smokeParticles = [];

    // Ground terrain plane
    const groundGeo = new THREE.PlaneGeometry(1100, totalLen + 650);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: theme.groundColor, roughness: 0.92 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.05, -totalLen * 0.5 + 100);
    ground.receiveShadow = true;
    levelGroup.add(ground);

    // Sweeping Curving Road & Guardrails
    buildCurvingRoadAndRails(theme, totalLen, levelNum);

    // Scenery Props positioned safely outside the curving road
    buildSceneryProps(theme, totalLen, levelNum);

    // Start Line (z = 0) & Finish Line (z = -totalLen)
    const checkTex = createCheckeredTexture();
    const lineGeo = new THREE.PlaneGeometry(TRACK_HALF_W * 2, 3.2);
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = new THREE.MeshBasicMaterial({ map: checkTex });

    const startLine = new THREE.Mesh(lineGeo, lineMat);
    startLine.position.set(getRoadCenterX(0, levelNum), 0.03, 0);
    levelGroup.add(startLine);

    const finishCX = getRoadCenterX(-totalLen, levelNum);
    const finishLine = new THREE.Mesh(lineGeo, lineMat);
    finishLine.position.set(finishCX, 0.03, -totalLen);
    levelGroup.add(finishLine);

    // Overhead Finish Archway Banner
    const archMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 });
    [-TRACK_HALF_W - 0.5, TRACK_HALF_W + 0.5].forEach(ax => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), archMat);
        pillar.position.set(finishCX + ax, 4.5, -totalLen);
        levelGroup.add(pillar);
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.8, 1.8, 0.6), new THREE.MeshBasicMaterial({ map: checkTex }));
    banner.position.set(finishCX, 8.2, -totalLen);
    levelGroup.add(banner);

    // Pacing slowed by 2x (each race takes twice as long)
    // Player baseMaxSpeed = 1.32 (~57 MPH, ~74 MPH on boost)
    const aiProfiles = {
        easy: [
            { name: 'AI-1', suit: 0xef4444, bike: 0xf8fafc, baseMax: 0.98, skill: 0.42 },
            { name: 'AI-2', suit: 0xf97316, bike: 0x1e293b, baseMax: 1.03, skill: 0.48 },
            { name: 'AI-3', suit: 0x8b5cf6, bike: 0xf1f5f9, baseMax: 1.06, skill: 0.54 }
        ],
        medium: [
            { name: 'AI-1', suit: 0xef4444, bike: 0xf8fafc, baseMax: 1.16, skill: 0.66 },
            { name: 'AI-2', suit: 0xf97316, bike: 0x1e293b, baseMax: 1.20, skill: 0.72 },
            { name: 'AI-3', suit: 0x8b5cf6, bike: 0xf1f5f9, baseMax: 1.23, skill: 0.78 }
        ],
        impossible: [
            { name: 'AI-1', suit: 0xef4444, bike: 0xf8fafc, baseMax: 1.30, skill: 0.90 },
            { name: 'AI-2', suit: 0xf97316, bike: 0x1e293b, baseMax: 1.33, skill: 0.94 },
            { name: 'AI-3', suit: 0x8b5cf6, bike: 0xf1f5f9, baseMax: 1.35, skill: 0.97 }
        ]
    };

    const chosenAI = aiProfiles[selectedDifficulty];

    // Line up all 4 dirt bikes neatly behind the start line (z = +5.5)
    // laneOffset is lateral offset relative to the curving road center!
    const playerModel = createDirtBikeMesh(0x2563eb, 0x38bdf8, true);
    levelGroup.add(playerModel.mesh);

    state.bikes = [
        {
            isPlayer: true,
            label: 'YOU',
            laneOffset: -2.2,
            x: -2.2,
            y: 0,
            z: 5.5,
            speed: 0,
            baseMaxSpeed: 1.32,
            life: 100,
            boostTimer: 0,
            flatTimer: 0,
            bumpCooldown: 0,
            inLoop: null,
            loopAngle: 0,
            loopStartX: 0,
            finished: false,
            model: playerModel
        },
        ...chosenAI.map((ai, idx) => {
            const startLane = [-6.2, 2.2, 6.2][idx];
            const aiModel = createDirtBikeMesh(ai.suit, ai.bike, false);
            levelGroup.add(aiModel.mesh);
            return {
                isPlayer: false,
                label: ai.name,
                laneOffset: startLane,
                x: startLane,
                y: 0,
                z: 5.5,
                speed: 0,
                baseMaxSpeed: ai.baseMax + (levelNum - 1) * 0.012,
                skill: ai.skill,
                targetLaneOffset: startLane,
                aiDecisionTimer: 0,
                life: 100,
                boostTimer: 0,
                flatTimer: 0,
                bumpCooldown: 0,
                inLoop: null,
                loopAngle: 0,
                loopStartX: 0,
                finished: false,
                model: aiModel
            };
        })
    ];

    // Place True 3D 360-Degree Vertical Loops aligned directly on the curving road
    const loopFractions = levelNum >= 4 ? [0.32, 0.56, 0.78] : [0.36, 0.72];
    const loopRadius = 15.5;

    loopFractions.forEach(frac => {
        const lz = -Math.round(totalLen * frac);
        const lcx = getRoadCenterX(lz, levelNum);
        state.loops.push({
            centerX: lcx,
            z: lz,
            radius: loopRadius,
            helixShift: 1.6
        });
        build3DVerticalLoop(lcx, lz, loopRadius, theme.loopColor);

        // Place a cyan "^" speed strip right before each 360 loop along the road curve
        const approachZ = lz + 42;
        const laneOff = (Math.random() < 0.5 ? -3.2 : 3.2);
        spawnSpeedStripMesh(laneOff, approachZ, levelNum);
    });

    // Scatter Spike Strips every ~10 seconds of travel (~560 world units at half-speed pacing)
    const spikeSpacing = 560;
    let cursorZ = -180;
    let laneToggle = 0;

    while (cursorZ > -totalLen + 140) {
        const nearLoop = state.loops.some(lp => Math.abs(cursorZ - lp.z) < 75);
        if (!nearLoop) {
            const spikeLane = laneToggle % 2 === 0 ? -4.2 : 4.2;
            spawnSpikeStripMesh(spikeLane, cursorZ, levelNum);

            if (laneToggle % 2 === 1) {
                spawnSpeedStripMesh(-spikeLane * 0.85, cursorZ - 55, levelNum);
            }
            laneToggle++;
        }
        cursorZ -= spikeSpacing;
    }

    syncBikeMeshes();
}

function buildSceneryProps(theme, totalLen, levelNum) {
    if (theme.scenery === 'nyc') {
        const bldgMat1 = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
        const bldgMat2 = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
        for (let z = 20; z > -totalLen - 120; z -= 42) {
            const cx = getRoadCenterX(z, levelNum);
            [-26, 26].forEach((bx, idx) => {
                const h = 24 + ((Math.abs(z) * 13 + idx * 17) % 38);
                const b = new THREE.Mesh(new THREE.BoxGeometry(16, h, 24), idx === 0 ? bldgMat1 : bldgMat2);
                b.position.set(cx + bx, h * 0.5, z);
                levelGroup.add(b);
            });
        }
    } else if (theme.scenery === 'forest') {
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.85 });
        for (let z = 20; z > -totalLen - 100; z -= 26) {
            const cx = getRoadCenterX(z, levelNum);
            [-17, 17].forEach((tx, idx) => {
                const off = ((Math.abs(z) + idx * 9) % 10);
                const treeX = cx + tx + (tx < 0 ? -off : off);
                const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 6, 8), trunkMat);
                trunk.position.set(treeX, 3, z);
                levelGroup.add(trunk);

                const crown = new THREE.Mesh(new THREE.ConeGeometry(4.2, 13, 8), leafMat);
                crown.position.set(treeX, 11, z);
                levelGroup.add(crown);
            });
        }
    } else if (theme.scenery === 'harbor') {
        // Gentle, non-flashing warm amber highway streetlights for Midnight Harbor Highway
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
        const lampMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
        for (let z = 10; z > -totalLen - 80; z -= 55) {
            const cx = getRoadCenterX(z, levelNum);
            [-11.2, 11.2].forEach(lx => {
                const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 9, 8), poleMat);
                pole.position.set(cx + lx, 4.5, z);
                levelGroup.add(pole);

                const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.16), poleMat);
                arm.position.set(cx + lx + (lx < 0 ? 1.1 : -1.1), 8.9, z);
                levelGroup.add(arm);

                const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.35), lampMat);
                bulb.position.set(cx + lx + (lx < 0 ? 2.0 : -2.0), 8.8, z);
                levelGroup.add(bulb);
            });
        }
    } else {
        // Canyon / Mesa / Stadium hills
        const rockMat = new THREE.MeshStandardMaterial({
            color: theme.scenery === 'mesa' ? 0x9a3412 : 0x78350f,
            roughness: 0.92
        });
        for (let z = 10; z > -totalLen - 120; z -= 65) {
            const cx = getRoadCenterX(z, levelNum);
            [-32, 32].forEach((mx, idx) => {
                const h = 14 + ((Math.abs(z) + idx * 19) % 22);
                const mesa = new THREE.Mesh(new THREE.CylinderGeometry(8, 16, h, 7), rockMat);
                mesa.position.set(cx + mx, h * 0.5, z);
                levelGroup.add(mesa);
            });
        }
    }
}

function spawnSpeedStripMesh(laneOffset, z, levelNum) {
    const stripW = 3.4;
    const stripLen = 14;
    const worldX = getRoadCenterX(z, levelNum) + laneOffset;
    const slopeAngle = Math.atan2(
        getRoadCenterX(z - 4, levelNum) - getRoadCenterX(z + 4, levelNum),
        -8
    );

    const tex = createSpeedStripTexture();
    const geo = new THREE.PlaneGeometry(stripW, stripLen);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(worldX, 0.04, z);
    mesh.rotation.y = slopeAngle;
    levelGroup.add(mesh);

    state.hazards.push({
        type: 'speed',
        laneOffset,
        x: worldX,
        z,
        halfW: stripW * 0.5,
        halfLen: stripLen * 0.5
    });
}

function spawnSpikeStripMesh(laneOffset, z, levelNum) {
    // Covers half a lane (~2.6 world units wide)
    const stripW = 2.6;
    const stripLen = 2.2;
    const worldX = getRoadCenterX(z, levelNum) + laneOffset;
    const slopeAngle = Math.atan2(
        getRoadCenterX(z - 4, levelNum) - getRoadCenterX(z + 4, levelNum),
        -8
    );

    const group = new THREE.Group();
    group.position.set(worldX, 0.03, z);
    group.rotation.y = slopeAngle;

    const base = new THREE.Mesh(
        new THREE.BoxGeometry(stripW, 0.14, stripLen),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    group.add(base);

    const spikeGeo = new THREE.ConeGeometry(0.14, 0.52, 6);
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.85, roughness: 0.2 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.5, roughness: 0.3 });

    const cols = 7;
    for (let i = 0; i < cols; i++) {
        const sx = -stripW * 0.42 + (i / (cols - 1)) * (stripW * 0.84);
        [-0.45, 0.45].forEach(sz => {
            const spike = new THREE.Mesh(spikeGeo, i % 2 === 0 ? silverMat : redMat);
            spike.position.set(sx, 0.3, sz);
            group.add(spike);
        });
    }

    levelGroup.add(group);

    state.hazards.push({
        type: 'spike',
        laneOffset,
        x: worldX,
        z,
        halfW: stripW * 0.52,
        halfLen: stripLen * 0.65
    });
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
    const distanceTraveled = Math.max(0, -player.z);
    const progress = Math.max(0, Math.min(100, Math.floor((distanceTraveled / theme.trackLength) * 100)));
    uiLevel.textContent = state.level;
    uiDist.textContent = progress;
    uiSpeed.textContent = Math.round(player.speed * 43);

    // Lower z = further ahead down the track
    const sorted = [...state.bikes].sort((a, b) => a.z - b.z);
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
    speedHud.style.display = 'block';
    arrowPadControls.style.display = 'flex';

    syncRendererSize();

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

    let html = `<h2 class="fade-in-first" style="color: #cbd5e1; letter-spacing: 3px; font-size: clamp(20px, 4.5vw, 30px); margin: 0;">Now entering</h2>`;
    html += `<h1 class="fade-in-second" style="color: var(--accent-gold); font-size: clamp(40px, 9.5vw, 64px); margin: 0;">Level ${level}</h1>`;
    html += `<p class="fade-in-second" style="color: var(--accent-cyan); font-size: clamp(16px, 3.8vw, 24px); margin: 6px 0 0 0;">${theme.name}</p>`;

    if (level === 6) {
        html += `<h2 class="fade-in-second" style="color: #f87171; font-size: clamp(18px, 4vw, 28px); margin: 6px 0 0 0;">Final Level &mdash; Full Throttle!</h2>`;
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
        const size = isHeavy ? (0.34 + Math.random() * 0.25) : (0.18 + Math.random() * 0.12);
        const mat = new THREE.MeshBasicMaterial({
            color: isHeavy ? 0x1f2937 : 0xcbd5e1,
            transparent: true,
            opacity: isHeavy ? 0.8 : 0.45
        });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 8), mat);
        puff.position.set(
            bike.x + (Math.random() - 0.5) * 0.35,
            bike.y + 1.05,
            bike.z + 1.4
        );
        levelGroup.add(puff);
        state.smokeParticles.push({
            mesh: puff,
            vy: 0.05 + Math.random() * 0.04,
            life: 1.0
        });
    }
}

// --- 3D PHYSICS WITH S-CURVE STEERING & TRUE 360° LOOPS ---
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
                bike.speed += 0.025;
            } else if (keys.down) {
                bike.speed -= 0.042;
            } else {
                bike.speed *= 0.986;
            }
            bike.speed = Math.max(0, Math.min(effectiveMax, bike.speed));

            // Player steers in world X, so curves require active left/right steering!
            const steerSpeed = 0.145 * (0.45 + 0.55 * (bike.speed / 1.32));
            if (keys.left) bike.x -= steerSpeed;
            if (keys.right) bike.x += steerSpeed;

            // Clamp within the curving road guardrails (scrape slows bike if riding the wall)
            if (!bike.inLoop) {
                const roadCX = getRoadCenterX(bike.z);
                const minX = roadCX - TRACK_HALF_W + 1.1;
                const maxX = roadCX + TRACK_HALF_W - 1.1;
                if (bike.x < minX) {
                    bike.x = minX;
                    bike.speed *= 0.975;
                } else if (bike.x > maxX) {
                    bike.x = maxX;
                    bike.speed *= 0.975;
                }
                bike.laneOffset = bike.x - roadCX;
            }

            soundFX.updateEngine(bike.speed / 1.7, true);
        } else {
            bike.aiDecisionTimer--;
            if (bike.aiDecisionTimer <= 0) {
                bike.aiDecisionTimer = 26 + Math.floor(Math.random() * 34);

                const aheadSpike = state.hazards.find(h =>
                    h.type === 'spike' && h.z < bike.z && bike.z - h.z < 85 && Math.abs(h.laneOffset - bike.laneOffset) < h.halfW + 1.2
                );
                const aheadSpeed = state.hazards.find(h =>
                    h.type === 'speed' && h.z < bike.z && bike.z - h.z < 95
                );

                if (aheadSpike && Math.random() < bike.skill) {
                    bike.targetLaneOffset = aheadSpike.laneOffset > 0 ? -4.2 : 4.2;
                } else if (aheadSpeed && Math.random() < bike.skill) {
                    bike.targetLaneOffset = aheadSpeed.laneOffset;
                } else {
                    bike.targetLaneOffset = Math.max(-TRACK_HALF_W + 1.5, Math.min(TRACK_HALF_W - 1.5, bike.laneOffset + (Math.random() - 0.5) * 3.2));
                }
            }

            const dLane = bike.targetLaneOffset - bike.laneOffset;
            bike.laneOffset += Math.sign(dLane) * Math.min(Math.abs(dLane), 0.085);
            bike.laneOffset = Math.max(-TRACK_HALF_W + 1.1, Math.min(TRACK_HALF_W - 1.1, bike.laneOffset));

            if (!bike.inLoop) {
                bike.x = getRoadCenterX(bike.z) + bike.laneOffset;
            }

            const targetCruise = effectiveMax * (0.88 + 0.12 * bike.skill);
            if (bike.speed < targetCruise) {
                bike.speed += 0.022;
            } else {
                bike.speed *= 0.985;
            }
        }

        // Check entry into a literal 3D 360-degree vertical loop
        if (!bike.inLoop) {
            const loop = state.loops.find(lp => Math.abs(bike.z - lp.z) < 2.2);
            if (loop) {
                bike.inLoop = loop;
                bike.loopAngle = 0;
                bike.loopStartX = bike.x;
            }
        }

        if (bike.inLoop) {
            const lp = bike.inLoop;
            const minLoopSpeed = 0.85; // Smoothly cleared at half-speed cruise pace
            if (bike.speed >= minLoopSpeed || !bike.isPlayer) {
                const arcSpeed = Math.max(bike.speed, 1.05);
                const angularStep = arcSpeed / lp.radius;
                bike.loopAngle += angularStep;

                const t = Math.min(1, bike.loopAngle / (Math.PI * 2));
                bike.y = lp.radius * (1 - Math.cos(bike.loopAngle));
                bike.z = lp.z - lp.radius * Math.sin(bike.loopAngle);
                bike.x = bike.loopStartX + (t - 0.5) * lp.helixShift;

                if (bike.loopAngle >= Math.PI * 2) {
                    bike.inLoop = null;
                    bike.loopAngle = 0;
                    bike.y = 0;
                    bike.z = lp.z - 2.6;
                    if (bike.isPlayer) soundFX.loopComplete();
                }
            } else {
                // Too slow on the vertical wall: slide back down to entry
                bike.loopAngle = Math.max(0, bike.loopAngle - 0.04);
                bike.y = lp.radius * (1 - Math.cos(bike.loopAngle));
                bike.z = lp.z - lp.radius * Math.sin(bike.loopAngle);
                if (bike.loopAngle <= 0.02) {
                    bike.inLoop = null;
                    bike.loopAngle = 0;
                    bike.y = 0;
                    bike.z = lp.z + 3.0;
                }
            }
        } else {
            bike.y = 0;
            bike.z -= bike.speed;
        }

        // Hazard detection (Speed Strips & Spike Strips)
        if (!bike.inLoop) {
            state.hazards.forEach(h => {
                if (Math.abs(bike.z - h.z) < h.halfLen && Math.abs(bike.x - h.x) < h.halfW) {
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

        if (!bike.finished && bike.z <= -totalLen) {
            bike.finished = true;
        }
    });

    // Bike-to-bike collisions (5% damage + clean lateral separation)
    for (let i = 0; i < state.bikes.length; i++) {
        for (let j = i + 1; j < state.bikes.length; j++) {
            const a = state.bikes[i];
            const b = state.bikes[j];
            if (a.inLoop || b.inLoop) continue;

            const dz = Math.abs(a.z - b.z);
            const dx = Math.abs(a.x - b.x);
            if (dz < 2.6 && dx < 1.35) {
                const pushDir = a.x <= b.x ? -1 : 1;
                a.x += pushDir * 0.75;
                b.x -= pushDir * 0.75;
                a.laneOffset += pushDir * 0.75;
                b.laneOffset -= pushDir * 0.75;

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

    // Update 3D smoke particles
    for (let i = state.smokeParticles.length - 1; i >= 0; i--) {
        const p = state.smokeParticles[i];
        p.mesh.position.y += p.vy;
        p.mesh.scale.multiplyScalar(1.03);
        p.life -= 0.025;
        p.mesh.material.opacity = Math.max(0, p.life * 0.75);
        if (p.life <= 0) {
            levelGroup.remove(p.mesh);
            state.smokeParticles.splice(i, 1);
        }
    }

    syncBikeMeshes();

    // Advance level when player crosses the finish line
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

function syncBikeMeshes() {
    state.bikes.forEach(bike => {
        const m = bike.model.mesh;
        m.position.set(bike.x, bike.y, bike.z);

        // Rotate bike pitch 360 degrees as it climbs & inverts around the vertical loop
        if (bike.inLoop) {
            m.rotation.x = bike.loopAngle;
            m.rotation.z = 0;
        } else {
            m.rotation.x = 0;
            const lean = bike.isPlayer
                ? (keys.left ? 0.24 : (keys.right ? -0.24 : 0))
                : 0;
            m.rotation.z += (lean - m.rotation.z) * 0.2;
        }

        // Spin wheels & flatten tires when punctured by spike strips
        bike.model.rearWheel.rotation.x -= bike.speed * 0.45;
        bike.model.frontWheel.rotation.x -= bike.speed * 0.45;
        const tireScaleY = bike.flatTimer > 0 ? 0.65 : 1.0;
        bike.model.rearWheel.scale.set(1, tireScaleY, tireScaleY);
        bike.model.frontWheel.scale.set(1, tireScaleY, tireScaleY);
        bike.model.tireMat.color.setHex(bike.flatTimer > 0 ? 0x7f1d1d : 0x111827);

        // Show speed boost exhaust flame
        bike.model.boostFlame.visible = bike.boostTimer > 0;
        if (bike.boostTimer > 0) {
            bike.model.boostFlame.scale.z = 0.85 + Math.sin(state.frames * 0.9) * 0.3;
        }
    });

    // Unobstructed Upward/Behind Chase Camera
    // Always keeps the player bike & rider in clear view—even inside 360° loops!
    const player = state.bikes[0];
    if (player) {
        camera.up.lerp(new THREE.Vector3(0, 1, 0), 0.25);

        if (player.inLoop) {
            // Elevated behind-and-above chase view tracking the bike's height & loop progression
            const desiredPos = new THREE.Vector3(
                player.x,
                player.y + 6.2,
                player.z + 13.5
            );
            camera.position.lerp(desiredPos, 0.28);
            camera.lookAt(player.x, player.y + 1.4, player.z - 6.0);
        } else {
            const lookAheadX = getRoadCenterX(player.z - 18) * 0.35 + player.x * 0.65;
            const desiredPos = new THREE.Vector3(
                player.x,
                5.4,
                player.z + 10.5
            );
            camera.position.lerp(desiredPos, 0.25);
            camera.lookAt(lookAheadX, 1.8, player.z - 18);
        }

        sunLight.position.set(player.x + 35, 85, player.z + 30);
        sunLight.target.position.set(player.x, 0, player.z - 20);
        sunLight.target.updateMatrixWorld();
    }
}

function gameLoop() {
    if (!state.isRunning) return;

    if (!state.isTransitioning && !state.isPaused) {
        state.frames++;
        updatePhysics();
        if (state.frames % 3 === 0) updateHUD();
    }

    renderer.render(scene, camera);
    animationId = requestAnimationFrame(gameLoop);
}

// --- BUTTON BINDS ---
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);
document.getElementById('playAgainBtn').addEventListener('click', startGame);
document.getElementById('pauseBtn').addEventListener('click', togglePause);
document.getElementById('continueBtn').addEventListener('click', togglePause);
