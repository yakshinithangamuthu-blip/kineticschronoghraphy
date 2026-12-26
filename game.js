(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const levelEl = document.getElementById("levelValue");
  const scoreEl = document.getElementById("scoreValue");
  const activationsEl = document.getElementById("activationsValue");
  const comboEl = document.getElementById("comboValue");
  const bestEl = document.getElementById("bestValue");
  const beatDotEl = document.getElementById("beatDot");
  const energyFillEl = document.getElementById("energyFill");
  const momentumFillEl = document.getElementById("momentumFill");
  const progressFillEl = document.getElementById("progressFill");
  const progressTextEl = document.getElementById("progressText");
  const statusTextEl = document.getElementById("statusText");
  const pauseBtn = document.getElementById("pauseBtn");
  const soundToggleBtn = document.getElementById("soundToggle");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const finalStats = document.getElementById("finalStats");
  const finalScoreEl = document.getElementById("finalScore");
  const finalComboEl = document.getElementById("finalCombo");
  const startBtn = document.getElementById("startBtn");
  const tutorialBtn = document.getElementById("tutorialBtn");
  const mainMenuActions = document.getElementById("mainMenuActions");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const restartBtn = document.getElementById("restartBtn");
  const levelSelectPanel = document.getElementById("levelSelectPanel");
  const settingsPanel = document.getElementById("settingsPanel");
  const backFromLevels = document.getElementById("backFromLevels");
  const backFromSettings = document.getElementById("backFromSettings");
  const menuSoundBtn = document.getElementById("menuSoundBtn");
  const instructionsList = document.querySelector(".instructions-list");

  const CX = canvas.width / 2;
  const CY = canvas.height / 2 - 6;
  const DIAL_RADIUS = 172;
  const TAU = Math.PI * 2;
  const BEST_KEY = "kinetic_chronograph_best";

  let soundEnabled = true;
  let audioCtx = null;
  let musicOsc = null;
  let musicGain = null;

  const windMotes = Array.from({ length: 28 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    len: 18 + Math.random() * 44,
    speed: 45 + Math.random() * 75,
    alpha: 0.08 + Math.random() * 0.16,
  }));

  const gears = [
    { x: 112, y: 128, r: 54, teeth: 14, speed: 0.45, color: "#c9972c", stroke: "#f3d27a" },
    { x: 182, y: 176, r: 34, teeth: 9, speed: -0.7, color: "#9a5b3c", stroke: "#e59872" },
    { x: 648, y: 124, r: 48, teeth: 12, speed: -0.5, color: "#3b4963", stroke: "#7dd3fc" },
    { x: 584, y: 182, r: 30, teeth: 8, speed: 0.8, color: "#c9972c", stroke: "#f3d27a" },
    { x: 108, y: 404, r: 44, teeth: 11, speed: 0.55, color: "#334155", stroke: "#64748b" },
    { x: 652, y: 404, r: 44, teeth: 11, speed: -0.55, color: "#9a5b3c", stroke: "#e59872" },
  ];

  const turbines = [
    { x: 96, y: 270, r: 52, blades: 5, speed: 1.1 },
    { x: 664, y: 270, r: 52, blades: 5, speed: -1.1 },
  ];

  const windObstacles = [
    { x: 180, y: 472, r: 14, vx: 95, cooldown: 0 },
    { x: 580, y: 472, r: 14, vx: -115, cooldown: 0 },
  ];

  const gustZones = [
    { x: 140, w: 96, vx: 55 },
    { x: 520, w: 84, vx: -48 },
  ];

  const keys = {
    left: false,
    right: false,
    up: false,
  };

  const player = {
    x: CX,
    y: 496,
    vx: 0,
    vy: 0,
    speed: 240,
    facing: 1,
    onGround: true,
    walkCycle: 0,
    strikeAnim: 0,
  };

  const state = {
    running: false,
    paused: false,
    tutorial: false,
    levelComplete: false,
    time: 0,
    level: 1,
    activations: 0,
    beatTimer: 0,
    beatCount: 0,
    score: 0,
    combo: 1,
    maxCombo: 1,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    energy: 100,
    momentum: 45, // 0..100 crank momentum
    momentumFlash: 0, // >0 rising, <0 falling
    crankAngle: 0,
    conveyorDir: 1,
    angle: -Math.PI / 2,
    secondaryAngle: Math.PI / 2,
    lapSplit: false,
    direction: 1,
    speed: 2.05, // radians per second
    targetAngle: 0,
    targetSpan: 0.56,
    activeRelayIndex: 0,
    relays: [
      { label: "R1", angle: -Math.PI / 2, interval: 1, active: true, charged: false, pulse: 0 },
      { label: "R2", angle: 0, interval: 2, active: false, charged: false, pulse: 0 },
      { label: "R3", angle: Math.PI / 2, interval: 3, active: false, charged: false, pulse: 0 },
      { label: "R4", angle: Math.PI, interval: 4, active: false, charged: false, pulse: 0 },
    ],
    trail: [],
    particles: [],
    ripples: [],
    floatingTexts: [],
    shake: 0,
    lastTime: 0,
  };

  bestEl.textContent = state.best;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.08) {
    const ac = ensureAudio();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    gain.gain.setValueAtTime(gainVal, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  }

  function startMusic() {
    const ac = ensureAudio();
    if (!ac || musicOsc) return;
    musicOsc = ac.createOscillator();
    musicGain = ac.createGain();
    musicOsc.type = "sine";
    musicOsc.frequency.setValueAtTime(55, ac.currentTime); // Low A1 ambient drone
    musicGain.gain.setValueAtTime(0.035, ac.currentTime);
    musicOsc.connect(musicGain);
    musicGain.connect(ac.destination);
    musicOsc.start();
  }

  function stopMusic() {
    if (musicOsc) {
      try {
        musicOsc.stop();
        musicOsc.disconnect();
      } catch (_) {}
      musicOsc = null;
      musicGain = null;
    }
  }

  function playMechanicalTick() {
    playTone(1200, 0.025, "square", 0.02);
  }

  function playConveyorShift() {
    playTone(140, 0.14, "sawtooth", 0.06);
    setTimeout(() => playTone(210, 0.12, "triangle", 0.05), 60);
  }

  function normalizeAngle(a) {
    let res = a % TAU;
    if (res < 0) res += TAU;
    return res;
  }

  function angleDiff(a, b) {
    let d = normalizeAngle(a) - normalizeAngle(b);
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  function spawnTarget() {
    // Advance to next relay point around the dial
    state.activeRelayIndex = (state.activeRelayIndex + 1) % state.relays.length;
    const relay = state.relays[state.activeRelayIndex];
    state.targetAngle = normalizeAngle(relay.angle);
    state.targetSpan = Math.max(0.28, 0.56 - Math.min(state.score, 40) * 0.006);
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const spd = 60 + Math.random() * 190;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function addFloatingText(text, x, y, color) {
    state.floatingTexts.push({
      text,
      x,
      y,
      color,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  function updateHud() {
    const chargedCount = state.relays.filter((r) => r.charged).length;
    const levelProgress = ((state.activations % state.relays.length) / state.relays.length) * 100;

    levelEl.textContent = state.level;
    scoreEl.textContent = state.score;
    activationsEl.textContent = state.activations;
    comboEl.textContent = `x${state.combo}`;
    bestEl.textContent = state.best;

    energyFillEl.style.width = `${Math.max(0, Math.min(100, state.energy))}%`;
    momentumFillEl.style.width = `${Math.max(0, Math.min(100, state.momentum))}%`;
    momentumFillEl.classList.toggle("rising", state.momentumFlash > 0.05);
    momentumFillEl.classList.toggle("falling", state.momentumFlash < -0.05 || state.momentum < 25);
    progressFillEl.style.width = `${levelProgress}%`;
    progressTextEl.textContent = `${Math.round(levelProgress)}%`;

    if (state.energy < 30) {
      energyFillEl.style.background = "linear-gradient(90deg, #f43f5e, #fb7185)";
    } else {
      energyFillEl.style.background = "linear-gradient(90deg, #38bdf8, #34d399)";
    }

    if (state.running) {
      statusTextEl.textContent = `${chargedCount}/${state.relays.length} · ${chargedCount === state.relays.length ? "SYNCED" : "ACTIVE"}`;
    }
  }

  function configureLevelRelays(level) {
    const count = level >= 3 ? 6 : Math.min(6, level);
    const allRelays = [
      { label: "R1", angle: -Math.PI / 2, interval: 1, active: true, charged: false, pulse: 0, errorFlash: 0 },
      { label: "R2", angle: -Math.PI / 6, interval: 2, active: false, charged: false, pulse: 0, errorFlash: 0 },
      { label: "R3", angle: Math.PI / 6, interval: 3, active: false, charged: false, pulse: 0, errorFlash: 0 },
      { label: "R4", angle: Math.PI / 2, interval: 4, active: false, charged: false, pulse: 0, errorFlash: 0 },
      { label: "R5", angle: (Math.PI * 5) / 6, interval: 2, active: false, charged: false, pulse: 0, errorFlash: 0 },
      { label: "R6", angle: -(Math.PI * 5) / 6, interval: 3, active: false, charged: false, pulse: 0, errorFlash: 0 },
    ];
    state.relays = allRelays.slice(0, count);
    state.activeRelayIndex = 0;
  }

  function startTutorial() {
    state.tutorial = true;
    state.relays = [
      { label: "R1", angle: -Math.PI / 2, interval: 1, active: true, charged: false, pulse: 0 },
      { label: "R2", angle: -Math.PI / 2 + (TAU / 3), interval: 1, active: true, charged: false, pulse: 0 },
      { label: "R3", angle: -Math.PI / 2 + (TAU * 2) / 3, interval: 1, active: true, charged: false, pulse: 0 },
    ];
    startGame(true);
    state.speed = 1.35;
    statusTextEl.textContent = "TUTORIAL · 0/3";
  }

  function startGame(isTutorial = false) {
    ensureAudio();
    state.tutorial = isTutorial;
    state.levelComplete = false;
    if (!isTutorial) {
      configureLevelRelays(1);
    }
    state.running = true;
    state.level = 1;
    state.activations = 0;
    state.beatTimer = 0;
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.energy = 100;
    state.momentum = 50;
    state.angle = -Math.PI / 2;
    state.secondaryAngle = Math.PI / 2;
    state.direction = 1;
    state.speed = 2.05;
    state.activeRelayIndex = 0;
    for (const r of state.relays) {
      r.charged = false;
      r.pulse = 0;
    }
    state.trail = [];
    state.particles = [];
    state.ripples = [];
    state.floatingTexts = [];
    state.shake = 0;
    spawnTarget();
    updateHud();

    statusTextEl.textContent = "CALIBRATING";
    overlay.classList.add("hidden");
    finalStats.classList.add("hidden");
    startMusic();
    playTone(520, 0.12, "triangle", 0.08);
  }

  function endGame(reason = "Stability depleted. Recalibrate to beat your record.") {
    state.running = false;
    stopMusic();
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    updateHud();

    statusTextEl.textContent = "STALLED";
    overlayTitle.textContent = "CHRONOGRAPH HALTED";
    overlaySubtitle.textContent = reason;
    finalScoreEl.textContent = state.score;
    finalComboEl.textContent = `x${state.maxCombo}`;
    finalStats.classList.remove("hidden");
    startBtn.textContent = "RECALIBRATE";
    restartBtn.classList.remove("hidden");
    overlay.classList.remove("hidden");
    playTone(170, 0.3, "sawtooth", 0.09);
  }

  function windCrank() {
    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
    }

    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      state.beatCount += 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
      if (state.running) playMechanicalTick();

      for (const r of state.relays) {
        r.active = (state.beatCount % r.interval) === 0;
        if (r.active) r.pulse = 0.6;
      }
    }

    if (!state.tutorial && state.running) {
      const levelScale = 1 + (state.level - 1) * 0.25;
      for (const gz of gustZones) {
        gz.x += gz.vx * levelScale * dt;
        if (gz.x < -gz.w) gz.x = canvas.width + gz.w;
        if (gz.x > canvas.width + gz.w) gz.x = -gz.w;

        // If gust zone sweeps over the central chronograph, gradually reduce momentum
        if (Math.abs(gz.x - CX) < gz.w * 0.5 + 36) {
          state.momentum = Math.max(0, state.momentum - (6.5 * levelScale) * dt);
          state.momentumFlash = -0.25;
        }
      }

      for (const ob of windObstacles) {
        ob.x += ob.vx * state.conveyorDir * levelScale * dt;
        if (ob.x < 70) {
          ob.x = 70;
          ob.vx = Math.abs(ob.vx);
        } else if (ob.x > canvas.width - 70) {
          ob.x = canvas.width - 70;
          ob.vx = -Math.abs(ob.vx);
        }
        if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);

        const dx = player.x - ob.x;
        const dy = (player.y - 18) - ob.y;
        if (ob.cooldown <= 0 && Math.hypot(dx, dy) < ob.r + 12) {
          ob.cooldown = 0.85;
          state.energy = Math.max(0, state.energy - 8);
          state.momentum = Math.max(10, state.momentum - 8);
          state.momentumFlash = -0.4;
          state.shake = 5;
          addFloatingText("GUST HIT!", player.x, player.y - 48, "#f43f5e");
          playTone(160, 0.12, "sawtooth", 0.06);
        }
      }
    }

    if (!state.running) return;
    state.momentum = Math.min(100, state.momentum + 14);
    state.energy = Math.min(100, state.energy + 2);
    player.strikeAnim = 0.16;
    playTone(420 + state.momentum * 2, 0.06, "triangle", 0.05);
    addFloatingText("CRANK +", CX, CY - 54, "#e2b857");
  }

  function toggleLapSplit() {
    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      state.beatCount += 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
      if (state.running) playMechanicalTick();

      for (const r of state.relays) {
        r.active = (state.beatCount % r.interval) === 0;
        if (r.active) r.pulse = 0.6;
      }
    }

    if (!state.tutorial && state.running) {
      const levelScale = 1 + (state.level - 1) * 0.25;
      for (const gz of gustZones) {
        gz.x += gz.vx * levelScale * dt;
        if (gz.x < -gz.w) gz.x = canvas.width + gz.w;
        if (gz.x > canvas.width + gz.w) gz.x = -gz.w;

        // If gust zone sweeps over the central chronograph, gradually reduce momentum
        if (Math.abs(gz.x - CX) < gz.w * 0.5 + 36) {
          state.momentum = Math.max(0, state.momentum - (6.5 * levelScale) * dt);
          state.momentumFlash = -0.25;
        }
      }

      for (const ob of windObstacles) {
        ob.x += ob.vx * state.conveyorDir * levelScale * dt;
        if (ob.x < 70) {
          ob.x = 70;
          ob.vx = Math.abs(ob.vx);
        } else if (ob.x > canvas.width - 70) {
          ob.x = canvas.width - 70;
          ob.vx = -Math.abs(ob.vx);
        }
        if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);

        const dx = player.x - ob.x;
        const dy = (player.y - 18) - ob.y;
        if (ob.cooldown <= 0 && Math.hypot(dx, dy) < ob.r + 12) {
          ob.cooldown = 0.85;
          state.energy = Math.max(0, state.energy - 8);
          state.momentum = Math.max(10, state.momentum - 8);
          state.momentumFlash = -0.4;
          state.shake = 5;
          addFloatingText("GUST HIT!", player.x, player.y - 48, "#f43f5e");
          playTone(160, 0.12, "sawtooth", 0.06);
        }
      }
    }

    if (!state.running) return;
    state.lapSplit = !state.lapSplit;
    playTone(state.lapSplit ? 680 : 440, 0.09, "triangle", 0.06);
    addFloatingText(state.lapSplit ? "LAP SPLIT" : "LAP MERGED", CX, CY - 70, "#e2b857");
  }

  function handleStrike(hand = "primary") {
    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      state.beatCount += 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
      if (state.running) playMechanicalTick();

      for (const r of state.relays) {
        r.active = (state.beatCount % r.interval) === 0;
        if (r.active) r.pulse = 0.6;
      }
    }

    if (!state.tutorial && state.running) {
      const levelScale = 1 + (state.level - 1) * 0.25;
      for (const gz of gustZones) {
        gz.x += gz.vx * levelScale * dt;
        if (gz.x < -gz.w) gz.x = canvas.width + gz.w;
        if (gz.x > canvas.width + gz.w) gz.x = -gz.w;

        // If gust zone sweeps over the central chronograph, gradually reduce momentum
        if (Math.abs(gz.x - CX) < gz.w * 0.5 + 36) {
          state.momentum = Math.max(0, state.momentum - (6.5 * levelScale) * dt);
          state.momentumFlash = -0.25;
        }
      }

      for (const ob of windObstacles) {
        ob.x += ob.vx * state.conveyorDir * levelScale * dt;
        if (ob.x < 70) {
          ob.x = 70;
          ob.vx = Math.abs(ob.vx);
        } else if (ob.x > canvas.width - 70) {
          ob.x = canvas.width - 70;
          ob.vx = -Math.abs(ob.vx);
        }
        if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);

        const dx = player.x - ob.x;
        const dy = (player.y - 18) - ob.y;
        if (ob.cooldown <= 0 && Math.hypot(dx, dy) < ob.r + 12) {
          ob.cooldown = 0.85;
          state.energy = Math.max(0, state.energy - 8);
          state.momentum = Math.max(10, state.momentum - 8);
          state.momentumFlash = -0.4;
          state.shake = 5;
          addFloatingText("GUST HIT!", player.x, player.y - 48, "#f43f5e");
          playTone(160, 0.12, "sawtooth", 0.06);
        }
      }
    }

    if (!state.running) return;
    if (hand === "lap" && !state.lapSplit) return;
    player.strikeAnim = 0.28;

    const activeAngle = hand === "lap" ? state.secondaryAngle : state.angle;
    const radius = hand === "lap" ? DIAL_RADIUS * 0.62 : DIAL_RADIUS;
    const diff = Math.abs(angleDiff(activeAngle, state.targetAngle));
    const halfSpan = state.targetSpan / 2;
    const tipX = CX + Math.cos(activeAngle) * radius;
    const tipY = CY + Math.sin(activeAngle) * radius;

    if (diff <= halfSpan) {
      const activeRelay = state.relays[state.activeRelayIndex];
      const onMasterBeat = activeRelay.active || state.beatTimer < 0.25 || state.beatTimer > 0.75;

      if (!onMasterBeat) {
        state.combo = 1;
        state.energy -= 12;
        state.momentum = Math.max(10, state.momentum - 10);
        state.momentumFlash = -0.45;
        state.shake = 6;
        activeRelay.errorFlash = 0.6;
        state.ripples.push({ x: tipX, y: tipY, radius: 8, maxRadius: 52, life: 0.4, color: "#f43f5e" });
        spawnParticles(tipX, tipY, "#f43f5e", 14);
        addFloatingText("OFF-BEAT!", tipX, tipY - 18, "#f43f5e");
        statusTextEl.textContent = "DESYNCED";
        playTone(190, 0.14, "sawtooth", 0.06);
        updateHud();
        return;
      }

      const isPerfect = diff <= halfSpan * 0.32;
      const points = isPerfect ? 2 * state.combo : 1 * state.combo;
      state.score += points;
      state.activations += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.energy = Math.min(100, state.energy + (isPerfect ? 12 : 7));
      state.momentum = Math.min(100, state.momentum + (isPerfect ? 16 : 10));
      state.momentumFlash = 0.4;
      state.direction *= -1;
      if (state.activations % 3 === 0) {
        state.conveyorDir *= -1;
        playConveyorShift();
        addFloatingText("CONVEYORS REVERSED!", CX, 468, "#38bdf8");
      } else if (state.activations % 3 === 2) {
        addFloatingText("REVERSAL IMMINENT!", CX, 468, "#f59e0b");
      }
      state.speed = Math.min(4.7, 2.05 + state.score * 0.032);

      activeRelay.charged = true;
      activeRelay.pulse = 1;

      if (state.relays.every((r) => r.charged)) {
        if (state.tutorial) {
          state.running = false;
          overlayTitle.textContent = "TUTORIAL COMPLETE";
          overlaySubtitle.textContent = "All 3 relay mechanisms synchronized! Ready for full calibration.";
          finalStats.classList.add("hidden");
          startBtn.textContent = "START CALIBRATION";
          overlay.classList.remove("hidden");
          playTone(880, 0.2, "triangle", 0.08);
          return;
        }
        if (state.level >= 3) {
          state.running = false;
          state.levelComplete = false;
          if (state.score > state.best) {
            state.best = state.score;
            localStorage.setItem(BEST_KEY, String(state.best));
          }
          updateHud();
          overlayTitle.textContent = "CHRONOGRAPH MASTERED";
          overlaySubtitle.textContent = "Final Challenge complete! All 6 relays synchronized with the Master Beat.";
          finalScoreEl.textContent = state.score;
          finalComboEl.textContent = `x${state.maxCombo}`;
          finalStats.classList.remove("hidden");
          startBtn.textContent = "PLAY AGAIN";
          overlay.classList.remove("hidden");
          playTone(1040, 0.25, "triangle", 0.09);
          return;
        }
        state.level += 1;
        state.running = false;
        state.levelComplete = true;
        const nextRelays = state.level >= 3 ? 6 : state.level;
        overlayTitle.textContent = `LEVEL ${state.level - 1} COMPLETE`;
        overlaySubtitle.textContent = state.level >= 3
          ? "FINAL CHALLENGE: Synchronize all 6 relays with the Master Beat!"
          : `Performance synchronized. Advance to Level ${state.level} with ${nextRelays} relays.`;
        finalScoreEl.textContent = state.score;
        finalComboEl.textContent = `x${state.maxCombo}`;
        finalStats.classList.remove("hidden");
        startBtn.textContent = `CONTINUE TO LEVEL ${state.level}`;
        overlay.classList.remove("hidden");
        playTone(880, 0.2, "triangle", 0.08);
        return;
      }

      state.ripples.push({
        x: tipX,
        y: tipY,
        radius: 8,
        maxRadius: isPerfect ? 72 : 48,
        life: 0.45,
        color: isPerfect ? "#e2b857" : "#38bdf8",
      });

      spawnParticles(tipX, tipY, isPerfect ? "#e2b857" : "#38bdf8", isPerfect ? 20 : 12);
      addFloatingText(isPerfect ? `PERFECT +${points}` : `+${points}`, tipX, tipY - 18, isPerfect ? "#e2b857" : "#38bdf8");
      statusTextEl.textContent = isPerfect ? "PERFECT LOCK" : "SYNCHRONIZED";

      playTone(isPerfect ? 780 : 620, 0.1, "sine", 0.08);
      if (isPerfect) {
        setTimeout(() => playTone(1040, 0.11, "triangle", 0.06), 45);
      }

      spawnTarget();
    } else {
      state.combo = 1;
      state.energy -= 18;
      state.momentum = Math.max(10, state.momentum - 14);
      state.momentumFlash = -0.5;
      state.shake = 8;
      spawnParticles(tipX, tipY, "#f43f5e", 10);
      addFloatingText("MISS", tipX, tipY - 18, "#f43f5e");
      statusTextEl.textContent = "SLIPPED";
      playTone(210, 0.16, "square", 0.07);

      if (state.energy <= 0) {
        state.energy = 0;
        endGame();
        return;
      }
    }

    updateHud();
  }

  function updatePlayer(dt) {
    const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (moveDir !== 0) {
      player.facing = moveDir;
      player.vx = moveDir * player.speed;
      player.walkCycle += dt * 11;
      if (state.running) {
        state.momentum = Math.min(100, state.momentum + 4.5 * dt);
      }
    } else {
      player.vx *= Math.pow(0.001, dt);
      if (Math.abs(player.vx) < 4) player.vx = 0;
    }

    if (keys.up && player.onGround) {
      player.vy = -380;
      player.onGround = false;
      playTone(340, 0.08, "sine", 0.05);
    }

    player.vy += 980 * dt; // gravity
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep player on the conveyor belt platform
    const minX = 68;
    const maxX = canvas.width - 68;
    if (player.x < minX) player.x = minX;
    if (player.x > maxX) player.x = maxX;

    if (player.y >= 496) {
      player.y = 496;
      player.vy = 0;
      player.onGround = true;
    }

    if (player.strikeAnim > 0) {
      player.strikeAnim = Math.max(0, player.strikeAnim - dt);
    }
  }

  function update(dt) {
    state.time += dt;
    updatePlayer(dt);
    const windBoost = state.running ? 1 + Math.min(state.combo - 1, 10) * 0.06 : 1;

    for (const m of windMotes) {
      m.x += m.speed * windBoost * dt;
      if (m.x - m.len > canvas.width) {
        m.x = -m.len;
        m.y = Math.random() * canvas.height;
      }
    }

    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
    }

    state.beatTimer += dt * (1.2 + state.momentum / 120);
    if (state.beatTimer >= 1) {
      state.beatTimer -= 1;
      state.beatCount += 1;
      beatDotEl.classList.add("pulse");
      setTimeout(() => beatDotEl.classList.remove("pulse"), 110);
      if (state.running) playMechanicalTick();

      for (const r of state.relays) {
        r.active = (state.beatCount % r.interval) === 0;
        if (r.active) r.pulse = 0.6;
      }
    }

    if (!state.tutorial && state.running) {
      const levelScale = 1 + (state.level - 1) * 0.25;
      for (const gz of gustZones) {
        gz.x += gz.vx * levelScale * dt;
        if (gz.x < -gz.w) gz.x = canvas.width + gz.w;
        if (gz.x > canvas.width + gz.w) gz.x = -gz.w;

        // If gust zone sweeps over the central chronograph, gradually reduce momentum
        if (Math.abs(gz.x - CX) < gz.w * 0.5 + 36) {
          state.momentum = Math.max(0, state.momentum - (6.5 * levelScale) * dt);
          state.momentumFlash = -0.25;
        }
      }

      for (const ob of windObstacles) {
        ob.x += ob.vx * state.conveyorDir * levelScale * dt;
        if (ob.x < 70) {
          ob.x = 70;
          ob.vx = Math.abs(ob.vx);
        } else if (ob.x > canvas.width - 70) {
          ob.x = canvas.width - 70;
          ob.vx = -Math.abs(ob.vx);
        }
        if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);

        const dx = player.x - ob.x;
        const dy = (player.y - 18) - ob.y;
        if (ob.cooldown <= 0 && Math.hypot(dx, dy) < ob.r + 12) {
          ob.cooldown = 0.85;
          state.energy = Math.max(0, state.energy - 8);
          state.momentum = Math.max(10, state.momentum - 8);
          state.momentumFlash = -0.4;
          state.shake = 5;
          addFloatingText("GUST HIT!", player.x, player.y - 48, "#f43f5e");
          playTone(160, 0.12, "sawtooth", 0.06);
        }
      }
    }

    if (!state.running) return;

    const momentumFactor = 0.65 + (state.momentum / 100) * 0.7;
    state.angle = normalizeAngle(state.angle + state.direction * state.speed * momentumFactor * dt);
    state.secondaryAngle = normalizeAngle(state.secondaryAngle - state.direction * state.speed * 0.5 * momentumFactor * dt);
    state.momentum = Math.max(0, state.momentum - (5.5 + (state.level - 1) * 1.2) * dt);
    if (state.momentum <= 0) {
      state.momentum = 0;
      endGame("Momentum system stalled completely. Keep cranking to maintain rotation.");
      return;
    }
    state.crankAngle += (0.8 + (state.momentum / 100) * 2.5) * dt;
    if (state.momentumFlash > 0) state.momentumFlash = Math.max(0, state.momentumFlash - dt);
    if (state.momentumFlash < 0) state.momentumFlash = Math.min(0, state.momentumFlash + dt);
    if (!state.tutorial) {
      state.energy -= (4.5 + Math.min(state.score * 0.08, 6)) * dt;
    }

    for (const r of state.relays) {
      if (r.pulse > 0) r.pulse = Math.max(0, r.pulse - dt * 2);
      if (r.errorFlash > 0) r.errorFlash = Math.max(0, r.errorFlash - dt * 1.8);
    }

    if (state.energy <= 0) {
      state.energy = 0;
      endGame();
      return;
    }

    state.trail.push(state.angle);
    if (state.trail.length > 18) state.trail.shift();

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const r = state.ripples[i];
      r.life -= dt;
      r.radius += (r.maxRadius - r.radius) * 8 * dt;
      if (r.life <= 0) state.ripples.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const f = state.floatingTexts[i];
      f.y -= 36 * dt;
      f.life -= dt;
      if (f.life <= 0) state.floatingTexts.splice(i, 1);
    }

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - 28 * dt);
    }

    updateHud();
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#0b1120");
    grad.addColorStop(0.55, "#101a2e");
    grad.addColorStop(1, "#0a0e18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Distant futuristic industrial skyline silhouettes
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    const towers = [
      [20, 320, 56, 240],
      [88, 355, 42, 205],
      [142, 295, 64, 265],
      [554, 305, 58, 255],
      [624, 345, 48, 215],
      [684, 285, 56, 275],
    ];
    for (const [x, y, w, h] of towers) {
      ctx.fillRect(x, y, w, h);
    }

    // Subtle glowing horizon conduit
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 466);
    ctx.lineTo(canvas.width, 466);
    ctx.stroke();
  }

  function drawWindStreams() {
    ctx.save();
    for (const m of windMotes) {
      const grad = ctx.createLinearGradient(m.x - m.len, m.y, m.x, m.y);
      grad.addColorStop(0, "rgba(56, 189, 248, 0)");
      grad.addColorStop(1, `rgba(125, 211, 252, ${m.alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(m.x - m.len, m.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGear(g, angle) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(angle);

    const outerR = g.r;
    const innerR = g.r * 0.82;
    const step = TAU / g.teeth;

    ctx.beginPath();
    for (let i = 0; i < g.teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fillStyle = g.color;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = g.stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Spokes
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * innerR * 0.8, Math.sin(a) * innerR * 0.8);
    }
    ctx.stroke();

    // Hub
    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.22, 0, TAU);
    ctx.fillStyle = g.stroke;
    ctx.globalAlpha = 0.65;
    ctx.fill();
    ctx.restore();
  }

  function drawKineticSculpture(t, angle) {
    ctx.save();
    ctx.translate(t.x, t.y);

    // Outer kinetic ring
    ctx.beginPath();
    ctx.arc(0, 0, t.r, 0, TAU);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate(angle);
    for (let i = 0; i < t.blades; i++) {
      const a = (i / t.blades) * TAU;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.quadraticCurveTo(t.r * 0.55, -14, t.r * 0.92, 0);
      ctx.quadraticCurveTo(t.r * 0.55, 8, 8, 0);
      ctx.fillStyle = "rgba(226, 184, 87, 0.22)";
      ctx.strokeStyle = "rgba(226, 184, 87, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
    ctx.restore();
  }

  function drawConveyorBelt(x, y, width, height, speed) {
    ctx.save();
    const r = height / 2;

    // Belt body
    const reversalWarning = state.running && (state.activations % 3 === 2);
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, r);
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = reversalWarning ? "#f59e0b" : "#334155";
    ctx.lineWidth = reversalWarning ? 2.5 : 2;
    ctx.fill();
    ctx.stroke();

    // Moving belt cleats & glowing energy capsules
    const cleatSpacing = 28;
    const offset = (state.time * speed) % cleatSpacing;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, width - 4, height - 4, r - 2);
    ctx.clip();

    ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = 2;
    for (let cx = x - cleatSpacing + offset; cx < x + width + cleatSpacing; cx += cleatSpacing) {
      ctx.beginPath();
      ctx.moveTo(cx, y + 3);
      ctx.lineTo(cx + 6, y + height - 3);
      ctx.stroke();
    }

    // Glowing kinetic cores riding the belt
    const coreSpacing = 120;
    const coreOffset = (state.time * speed) % coreSpacing;
    for (let cx = x - coreSpacing + coreOffset; cx < x + width + coreSpacing; cx += coreSpacing) {
      ctx.beginPath();
      ctx.arc(cx, y + r, 4, 0, TAU);
      ctx.fillStyle = "#38bdf8";
      ctx.fill();
    }
    ctx.restore();

    // End rollers
    for (const rx of [x + r, x + width - r]) {
      ctx.beginPath();
      ctx.arc(rx, y + r, r - 3, 0, TAU);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#e2b857";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDial() {
    // Outer metallic bezel
    const bezelGrad = ctx.createRadialGradient(CX, CY, DIAL_RADIUS - 10, CX, CY, DIAL_RADIUS + 28);
    bezelGrad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    bezelGrad.addColorStop(0.85, "rgba(30, 41, 59, 0.9)");
    bezelGrad.addColorStop(1, "rgba(226, 184, 87, 0.28)");

    ctx.beginPath();
    ctx.arc(CX, CY, DIAL_RADIUS + 26, 0, TAU);
    ctx.fillStyle = bezelGrad;
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main track
    ctx.beginPath();
    ctx.arc(CX, CY, DIAL_RADIUS, 0, TAU);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 10;
    ctx.stroke();

    // 60 tick marks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const isMajor = i % 5 === 0;
      const r1 = DIAL_RADIUS - (isMajor ? 22 : 15);
      const r2 = DIAL_RADIUS - 9;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1);
      ctx.lineTo(CX + Math.cos(a) * r2, CY + Math.sin(a) * r2);
      ctx.strokeStyle = isMajor ? "#94a3b8" : "#334155";
      ctx.lineWidth = isMajor ? 2 : 1;
      ctx.stroke();
    }

    // Chronograph sub-dials (left: wind speed, right: escapement)
    for (const sx of [CX - 66, CX + 66]) {
      ctx.beginPath();
      ctx.arc(sx, CY + 24, 28, 0, TAU);
      ctx.fillStyle = "rgba(9, 13, 22, 0.85)";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();

      const subAngle = state.time * (sx < CX ? 2.4 : -3.2);
      ctx.beginPath();
      ctx.moveTo(sx, CY + 24);
      ctx.lineTo(sx + Math.cos(subAngle) * 20, CY + 24 + Math.sin(subAngle) * 20);
      ctx.strokeStyle = sx < CX ? "#38bdf8" : "#e2b857";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Inner oscillating balance wheel
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(Math.sin(state.time * 4.5) * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, TAU);
    ctx.strokeStyle = "rgba(226, 184, 87, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTargetArc() {
    const start = state.targetAngle - state.targetSpan / 2;
    const end = state.targetAngle + state.targetSpan / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, DIAL_RADIUS, start, end);
    ctx.strokeStyle = "#e2b857";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.shadowColor = "#e2b857";
    ctx.shadowBlur = 16;
    ctx.stroke();

    // Center perfect pip
    const px = CX + Math.cos(state.targetAngle) * DIAL_RADIUS;
    const py = CY + Math.sin(state.targetAngle) * DIAL_RADIUS;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, TAU);
    ctx.fillStyle = "#fff7d6";
    ctx.fill();
    ctx.restore();
  }

  function drawRelaysAndCrank() {
    // Draw relay points R1..R4 around the dial
    for (let i = 0; i < state.relays.length; i++) {
      const r = state.relays[i];
      const isArmed = state.running && i === state.activeRelayIndex;
      const rx = CX + Math.cos(r.angle) * DIAL_RADIUS;
      const ry = CY + Math.sin(r.angle) * DIAL_RADIUS;

      ctx.save();
      ctx.beginPath();
      ctx.arc(rx, ry, isArmed ? 13 : (r.active ? 12 : 10), 0, TAU);
      const isError = r.errorFlash > 0;
      ctx.fillStyle = isError
        ? "rgba(244, 63, 94, 0.35)"
        : (r.charged ? "rgba(52, 211, 153, 0.32)" : (isArmed ? "rgba(226, 184, 87, 0.28)" : (r.active ? "rgba(56, 189, 248, 0.22)" : "rgba(15, 23, 42, 0.9)")));
      ctx.strokeStyle = isError ? "#f43f5e" : (r.charged ? "#34d399" : (isArmed ? "#e2b857" : (r.active ? "#38bdf8" : "#475569")));
      ctx.lineWidth = isError || isArmed || r.active || r.charged ? 2.5 : 1.5;
      ctx.fill();
      ctx.stroke();

      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isArmed ? "#fff7d6" : "#94a3b8";
      ctx.fillText(r.label, rx, ry);
      ctx.restore();
    }

    // Inner momentum-crank gauge ring
    const momAngle = -Math.PI / 2 + (state.momentum / 100) * TAU;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, 52, -Math.PI / 2, momAngle);
    const momColor = state.momentumFlash > 0.05 ? "#34d399" : (state.momentumFlash < -0.05 || state.momentum < 25 ? "#f43f5e" : "#e2b857");
    ctx.strokeStyle = momColor;
    ctx.lineWidth = state.momentumFlash !== 0 ? 5.5 : 4;
    ctx.lineCap = "round";
    if (state.momentumFlash !== 0) {
      ctx.shadowColor = momColor;
      ctx.shadowBlur = 12;
    }
    ctx.stroke();

    // Rotating crank arm & handle
    const handleX = CX + Math.cos(state.crankAngle) * 28;
    const handleY = CY + Math.sin(state.crankAngle) * 28;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(handleX, handleY);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(handleX, handleY, 5, 0, TAU);
    ctx.fillStyle = momColor;
    ctx.fill();
    ctx.restore();
  }

  function drawHand() {
    // Secondary geared hand (0.5x counter-rotating)
    const secX = CX + Math.cos(state.secondaryAngle) * (DIAL_RADIUS * 0.62);
    const secY = CY + Math.sin(state.secondaryAngle) * (DIAL_RADIUS * 0.62);
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(secX, secY);
    ctx.strokeStyle = "rgba(226, 184, 87, 0.7)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(secX, secY, 5, 0, TAU);
    ctx.fillStyle = "#e2b857";
    ctx.fill();

    // Motion trail
    for (let i = 0; i < state.trail.length; i++) {
      const a = state.trail[i];
      const alpha = (i + 1) / state.trail.length * 0.25;
      const x = CX + Math.cos(a) * DIAL_RADIUS;
      const y = CY + Math.sin(a) * DIAL_RADIUS;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, TAU);
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
      ctx.fill();
    }

    const tipX = CX + Math.cos(state.angle) * DIAL_RADIUS;
    const tipY = CY + Math.sin(state.angle) * DIAL_RADIUS;

    // Sweep hand
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Orbiter tip
    ctx.save();
    ctx.beginPath();
    ctx.arc(tipX, tipY, 9, 0, TAU);
    ctx.fillStyle = "#38bdf8";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.restore();

    // Center pivot
    ctx.beginPath();
    ctx.arc(CX, CY, 10, 0, TAU);
    ctx.fillStyle = "#e2b857";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(CX, CY, 4, 0, TAU);
    ctx.fillStyle = "#080a0f";
    ctx.fill();
  }

  function drawPlayer() {
    const isMoving = Math.abs(player.vx) > 12;
    const idleBob = isMoving ? Math.abs(Math.sin(player.walkCycle)) * -3 : Math.sin(state.time * 3.2) * 2;
    const lean = isMoving ? player.facing * 0.12 : 0;

    ctx.save();
    ctx.translate(player.x, player.y + idleBob);
    ctx.rotate(lean);

    // Subtle energy tether to central chronograph when striking
    if (player.strikeAnim > 0) {
      ctx.save();
      ctx.rotate(-lean);
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(CX - player.x, CY - (player.y + idleBob));
      ctx.strokeStyle = `rgba(56, 189, 248, ${player.strikeAnim * 2.5})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Wind-blown scarf
    const scarfWave = Math.sin(state.time * 7 + (isMoving ? 2 : 0)) * 4;
    ctx.beginPath();
    ctx.moveTo(-player.facing * 4, -26);
    ctx.quadraticCurveTo(-player.facing * 16, -24 + scarfWave, -player.facing * 24, -18 - scarfWave * 0.5);
    ctx.strokeStyle = "#e2b857";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.stroke();

    // Legs (animated stride when moving, planted when idle)
    const legSwing = isMoving ? Math.sin(player.walkCycle) * 7 : 0;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-4 - legSwing, 0);
    ctx.moveTo(4, -12);
    ctx.lineTo(4 + legSwing, 0);
    ctx.stroke();

    // Torso
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -30, 18, 20, 5);
    ctx.fill();
    ctx.stroke();

    // Chest kinetic core
    ctx.beginPath();
    ctx.arc(0, -21, 3.5, 0, TAU);
    ctx.fillStyle = player.strikeAnim > 0 ? "#e2b857" : "#38bdf8";
    ctx.fill();

    // Head & glowing visor
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#e2b857";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -38, 8, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(player.facing > 0 ? 1 : -6, -40, 5, 3);

    // Chrono-wrench / arm
    const armAngle = player.strikeAnim > 0 ? -0.9 : (isMoving ? Math.cos(player.walkCycle) * 0.35 : 0.15);
    ctx.save();
    ctx.translate(player.facing * 6, -24);
    ctx.rotate(player.facing * armAngle);
    ctx.strokeStyle = "#e2b857";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(player.facing * 12, 4);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (state.shake > 0) {
      const dx = (Math.random() - 0.5) * state.shake;
      const dy = (Math.random() - 0.5) * state.shake;
      ctx.translate(dx, dy);
    }

    drawBackground();
    drawWindStreams();

    if (!state.tutorial) {
      for (const gz of gustZones) {
        const grad = ctx.createLinearGradient(gz.x - gz.w / 2, 0, gz.x + gz.w / 2, 0);
        grad.addColorStop(0, "rgba(56, 189, 248, 0)");
        grad.addColorStop(0.5, "rgba(56, 189, 248, 0.12)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(gz.x - gz.w / 2, 0, gz.w, canvas.height);

        // Visual wind streaks inside the gust zone
        ctx.strokeStyle = "rgba(125, 211, 252, 0.28)";
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const sy = ((state.time * 120 + i * 90) % canvas.height);
          ctx.beginPath();
          ctx.moveTo(gz.x - gz.w * 0.3, sy);
          ctx.lineTo(gz.x + gz.w * 0.3, sy - 18);
          ctx.stroke();
        }
      }
    }

    const activeGears = state.tutorial ? gears.slice(0, 2) : gears;
    for (const g of activeGears) {
      drawGear(g, state.time * g.speed);
    }
    if (!state.tutorial) {
      for (const t of turbines) {
        drawKineticSculpture(t, state.time * t.speed);
      }
    }

    drawConveyorBelt(54, 496, 652, 24, 52 * state.conveyorDir);
    if (!state.tutorial) {
      drawConveyorBelt(64, 154, 140, 14, 38 * state.conveyorDir);
      drawConveyorBelt(556, 154, 140, 14, -38 * state.conveyorDir);
      drawConveyorBelt(36, 360, 130, 14, 42 * state.conveyorDir);
      drawConveyorBelt(594, 360, 130, 14, -42 * state.conveyorDir);

      // Moving wind obstacles on the lower conveyor
      for (const gz of gustZones) {
        gz.x += gz.vx * dt;
        if (gz.x < -gz.w) gz.x = canvas.width + gz.w;
        if (gz.x > canvas.width + gz.w) gz.x = -gz.w;

        // If gust zone sweeps over the central chronograph, gradually reduce momentum
        if (Math.abs(gz.x - CX) < gz.w * 0.5 + 36) {
          state.momentum = Math.max(12, state.momentum - 6.5 * dt);
          state.momentumFlash = -0.25;
        }
      }

      for (const ob of windObstacles) {
        ctx.save();
        ctx.translate(ob.x, ob.y);
        ctx.rotate(state.time * 6 * Math.sign(ob.vx));
        ctx.beginPath();
        ctx.arc(0, 0, ob.r, 0, TAU);
        ctx.fillStyle = "rgba(244, 63, 94, 0.2)";
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * ob.r, Math.sin(a) * ob.r);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    drawDial();
    drawRelaysAndCrank();
    drawPlayer();
    if (state.running) {
      drawTargetArc();
    }
    drawHand();

    // Ripples
    for (const r of state.ripples) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, TAU);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life / 0.45);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Particles
    for (const p of state.particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Floating feedback text
    ctx.font = "700 14px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const f of state.floatingTexts) {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  function loop(timestamp) {
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - state.lastTime) / 1000);
    state.lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function continueNextLevel() {
    state.levelComplete = false;
    state.running = true;
    state.energy = 100;
    state.momentum = Math.max(55, state.momentum);
    state.beatTimer = 0;
    state.beatCount = 0;
    state.shake = 0;
    player.strikeAnim = 0;
    configureLevelRelays(state.level);
    spawnTarget();
    updateHud();
    overlay.classList.add("hidden");
    finalStats.classList.add("hidden");
    startMusic();
    playTone(580, 0.12, "triangle", 0.08);
  }

  function togglePause() {
    if (!state.running && !state.paused) return;
    state.paused = !state.paused;
    if (state.paused) {
      state.running = false;
      stopMusic();
      overlayTitle.textContent = "PAUSED";
      overlaySubtitle.textContent = "Chronograph mechanism suspended.";
      finalStats.classList.add("hidden");
      startBtn.textContent = "RESUME";
      restartBtn.classList.remove("hidden");
      overlay.classList.remove("hidden");
      statusTextEl.textContent = "PAUSED";
    } else {
      state.running = true;
      overlay.classList.add("hidden");
      startMusic();
      updateHud();
    }
  }

  startBtn.addEventListener("click", () => {
    if (state.paused) {
      togglePause();
    } else if (state.levelComplete) {
      continueNextLevel();
    } else {
      startGame(false);
    }
  });
  pauseBtn.addEventListener("click", togglePause);
  tutorialBtn.addEventListener("click", startTutorial);

  levelSelectBtn.addEventListener("click", () => {
    mainMenuActions.classList.add("hidden");
    levelSelectPanel.classList.remove("hidden");
  });

  backFromLevels.addEventListener("click", () => {
    levelSelectPanel.classList.add("hidden");
    mainMenuActions.classList.remove("hidden");
  });

  document.querySelectorAll(".level-pick").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lvl = Number(btn.dataset.level || 1);
      levelSelectPanel.classList.add("hidden");
      mainMenuActions.classList.remove("hidden");
      startGame(false);
      state.level = lvl;
      configureLevelRelays(lvl);
      spawnTarget();
      updateHud();
    });
  });

  instructionsBtn.addEventListener("click", () => {
    instructionsList.classList.toggle("hidden");
  });

  settingsBtn.addEventListener("click", () => {
    mainMenuActions.classList.add("hidden");
    settingsPanel.classList.remove("hidden");
  });

  backFromSettings.addEventListener("click", () => {
    settingsPanel.classList.add("hidden");
    mainMenuActions.classList.remove("hidden");
  });

  menuSoundBtn.addEventListener("click", () => {
    soundToggleBtn.click();
    menuSoundBtn.textContent = soundEnabled ? "AUDIO / SFX: ON" : "AUDIO / SFX: OFF";
  });

  restartBtn.addEventListener("click", () => {
    state.running = false;
    state.levelComplete = false;
    stopMusic();
    overlayTitle.textContent = "KINETIC CHRONOGRAPH";
    overlaySubtitle.textContent = "Strike the glowing arc as the kinetic hand sweeps through it.";
    finalStats.classList.add("hidden");
    startBtn.textContent = "PLAY GAME";
    restartBtn.classList.add("hidden");
  });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state.running) {
      handleStrike();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
      return;
    }
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = true;

    if (e.code === "KeyQ") {
      toggleLapSplit();
    }

    if (e.code === "KeyF" || e.code === "Enter") {
      handleStrike("lap");
    }

    if (e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
      windCrank();
    }

    if (e.code === "Space") {
      e.preventDefault();
      if (state.running) {
        handleStrike("primary");
      } else if (state.levelComplete) {
        continueNextLevel();
      } else {
        startGame(false);
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
  });

  soundToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggleBtn.textContent = soundEnabled ? "SFX: ON" : "SFX: OFF";
    if (!soundEnabled) {
      stopMusic();
    } else if (state.running) {
      startMusic();
    }
  });

  requestAnimationFrame(loop);
})();
