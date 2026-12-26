(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const comboEl = document.getElementById("comboValue");
  const bestEl = document.getElementById("bestValue");
  const energyFillEl = document.getElementById("energyFill");
  const statusTextEl = document.getElementById("statusText");
  const soundToggleBtn = document.getElementById("soundToggle");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const finalStats = document.getElementById("finalStats");
  const finalScoreEl = document.getElementById("finalScore");
  const finalComboEl = document.getElementById("finalCombo");
  const startBtn = document.getElementById("startBtn");

  const CX = canvas.width / 2;
  const CY = canvas.height / 2;
  const DIAL_RADIUS = 190;
  const TAU = Math.PI * 2;
  const BEST_KEY = "kinetic_chronograph_best";

  let soundEnabled = true;
  let audioCtx = null;

  const state = {
    running: false,
    score: 0,
    combo: 1,
    maxCombo: 1,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    energy: 100,
    angle: -Math.PI / 2,
    direction: 1,
    speed: 2.05, // radians per second
    targetAngle: 0,
    targetSpan: 0.56,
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
    // Place next target at least 75 degrees away from current hand angle
    const offset = (Math.PI * 0.45) + Math.random() * (Math.PI * 1.1);
    state.targetAngle = normalizeAngle(state.angle + state.direction * offset);
    state.targetSpan = Math.max(0.24, 0.56 - Math.min(state.score, 40) * 0.007);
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
    scoreEl.textContent = state.score;
    comboEl.textContent = `x${state.combo}`;
    bestEl.textContent = state.best;
    energyFillEl.style.width = `${Math.max(0, Math.min(100, state.energy))}%`;

    if (state.energy < 30) {
      energyFillEl.style.background = "linear-gradient(90deg, #f43f5e, #fb7185)";
    } else {
      energyFillEl.style.background = "linear-gradient(90deg, #38bdf8, #34d399)";
    }
  }

  function startGame() {
    ensureAudio();
    state.running = true;
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.energy = 100;
    state.angle = -Math.PI / 2;
    state.direction = 1;
    state.speed = 2.05;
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
    playTone(520, 0.12, "triangle", 0.08);
  }

  function endGame() {
    state.running = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    updateHud();

    statusTextEl.textContent = "DESYNCHRONIZED";
    overlayTitle.textContent = "CHRONOGRAPH HALTED";
    overlaySubtitle.textContent = "Stability depleted. Recalibrate to beat your record.";
    finalScoreEl.textContent = state.score;
    finalComboEl.textContent = `x${state.maxCombo}`;
    finalStats.classList.remove("hidden");
    startBtn.textContent = "RECALIBRATE";
    overlay.classList.remove("hidden");
    playTone(170, 0.3, "sawtooth", 0.09);
  }

  function handleStrike() {
    if (!state.running) return;

    const diff = Math.abs(angleDiff(state.angle, state.targetAngle));
    const halfSpan = state.targetSpan / 2;
    const tipX = CX + Math.cos(state.angle) * DIAL_RADIUS;
    const tipY = CY + Math.sin(state.angle) * DIAL_RADIUS;

    if (diff <= halfSpan) {
      const isPerfect = diff <= halfSpan * 0.32;
      const points = isPerfect ? 2 * state.combo : 1 * state.combo;
      state.score += points;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.energy = Math.min(100, state.energy + (isPerfect ? 12 : 7));
      state.direction *= -1;
      state.speed = Math.min(4.7, 2.05 + state.score * 0.032);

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

  function update(dt) {
    if (!state.running) return;

    state.angle = normalizeAngle(state.angle + state.direction * state.speed * dt);
    state.energy -= (4.5 + Math.min(state.score * 0.08, 6)) * dt;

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

  function drawDial() {
    // Outer bezel
    ctx.beginPath();
    ctx.arc(CX, CY, DIAL_RADIUS + 26, 0, TAU);
    ctx.strokeStyle = "#1d2434";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main track
    ctx.beginPath();
    ctx.arc(CX, CY, DIAL_RADIUS, 0, TAU);
    ctx.strokeStyle = "#242c40";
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
      ctx.strokeStyle = isMajor ? "#566382" : "#2b354d";
      ctx.lineWidth = isMajor ? 2 : 1;
      ctx.stroke();
    }

    // Inner decorative gear ring
    ctx.beginPath();
    ctx.arc(CX, CY, 62, 0, TAU);
    ctx.strokeStyle = "#202738";
    ctx.lineWidth = 1.5;
    ctx.stroke();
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

  function drawHand() {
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

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (state.shake > 0) {
      const dx = (Math.random() - 0.5) * state.shake;
      const dy = (Math.random() - 0.5) * state.shake;
      ctx.translate(dx, dy);
    }

    drawDial();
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

  startBtn.addEventListener("click", startGame);

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (state.running) {
      handleStrike();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (state.running) {
        handleStrike();
      } else {
        startGame();
      }
    }
  });

  soundToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggleBtn.textContent = soundEnabled ? "SFX: ON" : "SFX: OFF";
  });

  requestAnimationFrame(loop);
})();
