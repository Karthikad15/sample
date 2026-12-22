(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // HUD & Overlay Elements
  const scoreEl = document.getElementById("scoreValue");
  const waveEl = document.getElementById("waveValue");
  const comboEl = document.getElementById("comboValue");
  const livesEl = document.getElementById("livesValue");
  const eurekaFillEl = document.getElementById("eurekaFill");
  const waterPctLabelEl = document.getElementById("waterPctLabel");

  const startOverlay = document.getElementById("startOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const levelCompleteOverlay = document.getElementById("levelCompleteOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const startBtn = document.getElementById("playBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");

  const menuHome = document.getElementById("menuHome");
  const menuInstructions = document.getElementById("menuInstructions");
  const menuLevels = document.getElementById("menuLevels");
  const menuExit = document.getElementById("menuExit");

  const levelsBtn = document.getElementById("levelsBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const exitBtn = document.getElementById("exitBtn");
  const backFromInstructionsBtn = document.getElementById("backFromInstructionsBtn");
  const backFromLevelsBtn = document.getElementById("backFromLevelsBtn");
  const startLevelBtn = document.getElementById("startLevelBtn");
  const returnToMenuBtn = document.getElementById("returnToMenuBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const levelCards = document.querySelectorAll(".level-card");
  const pumpUpBtn = document.getElementById("pumpUpBtn");
  const pumpDownBtn = document.getElementById("pumpDownBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const restartLevelBtn = document.getElementById("restartLevelBtn");
  const completeMenuBtn = document.getElementById("completeMenuBtn");

  // Web Audio synthesizer (ambient temple music & pump effects)
  const audio = {
    ctx: null,
    muted: false,
    musicTimer: null,
    pumpTick: 0,
    ensure() {
      if (!this.ctx && !this.muted) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    },
    startMusic() {
      if (this.musicTimer || this.muted) return;
      this.ensure();
      const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66];
      let step = 0;
      this.musicTimer = setInterval(() => {
        if (this.muted || state.mode !== "playing") return;
        this.tone(notes[step % notes.length], 0.9, "sine", 0.025);
        step += 1;
      }, 950);
    },
    setMuted(muted) {
      this.muted = muted;
      if (this.ctx) {
        if (muted) this.ctx.suspend().catch(() => {});
        else this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, duration = 0.09, type = "sine", gainVal = 0.08) {
      if (this.muted) return;
      this.ensure();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    pumpEffect(speed) {
      if (this.muted || Math.abs(speed) < 0.2) return;
      this.pumpTick += 1;
      if (this.pumpTick % 10 === 0) {
        this.tone(190 + Math.abs(speed) * 18, 0.045, "triangle", 0.03);
      }
    }
  };

  // 5-Level Progression & Distinct Ancient Temple Themes
  const LEVEL_WAVES = [1, 2, 5, 8, 10];
  const LEVEL_THEMES = [
    { skyTop: "#1c1829", skyMid: "#5b3626", skyBot: "#b86b3a", waterTop: "#1d9aa5", waterBot: "#0d434f" },
    { skyTop: "#241926", skyMid: "#783f26", skyBot: "#d48844", waterTop: "#20a8b0", waterBot: "#0f4e5c" },
    { skyTop: "#13172b", skyMid: "#2e2b52", skyBot: "#734638", waterTop: "#269eb3", waterBot: "#0c3c4f" },
    { skyTop: "#26121b", skyMid: "#6e2a29", skyBot: "#c26138", waterTop: "#1ea194", waterBot: "#0b423e" },
    { skyTop: "#0e1222", skyMid: "#222947", skyBot: "#5c422c", waterTop: "#28b0b8", waterBot: "#0c3e4c" }
  ];

  const savedProgress = (() => {
    try {
      return JSON.parse(localStorage.getItem("glyph_archimedes_progress") || "{}");
    } catch {
      return {};
    }
  })();

  const state = {
    mode: "start", // start | playing | paused | levelcomplete | gameover
    width: 0,
    height: 0,
    cx: 0,
    cy: 0,
    score: 0,
    level: 1,
    startWave: 1,
    highestUnlocked: Number(savedProgress.highestUnlocked || 1),
    completedLevels: Array.isArray(savedProgress.completedLevels) ? savedProgress.completedLevels : [],
    screwAngle: 0,
    screwSpeed: 0,
    screw2Angle: 0,
    screw2Speed: 0,
    leftFlow: 0,
    rightFlow: 0,
    leftBlocked: false,
    rightBlocked: false,
    tankFill: 0.0, // 0.0 to 1.0
    windDir: 1,
    windTimer: 6.5,
    particles: [],
    keys: {},
    lastTime: 0
  };

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.width = rect.width;
    state.height = rect.height;
    state.cx = rect.width / 2;
    state.cy = rect.height / 2;
  }

  function waveToLevel(wave) {
    const idx = LEVEL_WAVES.indexOf(Number(wave));
    return idx >= 0 ? idx + 1 : 1;
  }

  function resetGame() {
    state.level = waveToLevel(state.startWave);
    state.tankFill = 0.0;
    state.screwAngle = 0;
    state.screwSpeed = 0;
    state.screw2Angle = 0;
    state.screw2Speed = 0;
    state.leftFlow = 0;
    state.rightFlow = 0;
    state.leftBlocked = false;
    state.rightBlocked = false;
    state.windDir = 1;
    state.windTimer = 6.5;
    state.particles = [];
    updateHUD();
  }

  function updateHUD() {
    const pct = Math.max(0, Math.min(100, Math.round(state.tankFill * 100)));
    scoreEl.textContent = state.score;
    waveEl.textContent = `${state.level}/5`;
    comboEl.textContent = state.mode === "levelcomplete" ? "✓ Done" : state.mode === "paused" ? "Paused" : "Pumping";
    livesEl.textContent = "♥♥♥";
    eurekaFillEl.style.width = `${pct}%`;
    if (waterPctLabelEl) waterPctLabelEl.textContent = `${pct}%`;
  }

  function setMode(newMode) {
    state.mode = newMode;
    startOverlay.classList.toggle("visible", newMode === "start");
    pauseOverlay.classList.toggle("visible", newMode === "paused");
    levelCompleteOverlay.classList.toggle("visible", newMode === "levelcomplete");
    gameOverOverlay.classList.toggle("visible", newMode === "gameover");
  }

  function startGame() {
    audio.ensure();
    audio.startMusic();
    resetGame();
    setMode("playing");
  }

  function togglePause() {
    if (state.mode === "playing") setMode("paused");
    else if (state.mode === "paused") setMode("playing");
    updateHUD();
  }

  function spawnBurst(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 70 + Math.random() * 170;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8,
        color,
        size: 3 + Math.random() * 3
      });
    }
  }

  function markLevelCompleted(lvl) {
    if (!state.completedLevels.includes(lvl)) {
      state.completedLevels.push(lvl);
    }
    if (lvl < 5 && state.highestUnlocked < lvl + 1) {
      state.highestUnlocked = lvl + 1;
    }
    localStorage.setItem(
      "glyph_archimedes_progress",
      JSON.stringify({
        highestUnlocked: state.highestUnlocked,
        completedLevels: state.completedLevels
      })
    );
    refreshLevelCards();
  }

  function update(dt) {
    if (state.mode !== "playing") return;

    const lvl = state.level;
    const hasTwoPumps = lvl >= 3;

    // Pump 1 rotation (A/D, or ArrowLeft/ArrowRight in Levels 1-2)
    let spin1 = 0;
    if (state.keys["KeyD"] || state.keys["KeyW"] || (!hasTwoPumps && (state.keys["ArrowRight"] || state.keys["ArrowUp"]))) {
      spin1 += 1;
    }
    if (state.keys["KeyA"] || state.keys["KeyS"] || (!hasTwoPumps && (state.keys["ArrowLeft"] || state.keys["ArrowDown"]))) {
      spin1 -= 1;
    }
    state.screwSpeed = spin1 !== 0 ? spin1 * 4.8 : state.screwSpeed * Math.pow(0.08, dt);
    if (Math.abs(state.screwSpeed) < 0.02) state.screwSpeed = 0;
    state.screwAngle += state.screwSpeed * dt;

    // Pump 2 rotation (Levels 3-5: ArrowRight/ArrowUp/L)
    if (hasTwoPumps) {
      let spin2 = 0;
      if (state.keys["ArrowRight"] || state.keys["ArrowUp"] || state.keys["KeyL"]) spin2 += 1;
      if (state.keys["ArrowLeft"] || state.keys["ArrowDown"] || state.keys["KeyJ"]) spin2 -= 1;
      state.screw2Speed = spin2 !== 0 ? spin2 * 4.8 : state.screw2Speed * Math.pow(0.08, dt);
      if (Math.abs(state.screw2Speed) < 0.02) state.screw2Speed = 0;
      state.screw2Angle += state.screw2Speed * dt;
    }

    audio.pumpEffect(state.screwSpeed + state.screw2Speed);

    // Collision detection for Level 5 moving sandstone gates
    state.leftBlocked = false;
    state.rightBlocked = false;
    if (lvl === 5) {
      const t = state.lastTime * 0.001;
      const leftX = state.cx - Math.min(220, state.width * 0.24);
      const rightX = state.cx + Math.min(220, state.width * 0.24);
      const leftGateX = leftX + Math.sin(t * 1.4) * 40;
      const rightGateX = rightX + Math.sin(t * 1.4 + Math.PI) * 40;
      state.leftBlocked = Math.abs(leftGateX - leftX) < 20;
      state.rightBlocked = Math.abs(rightGateX - rightX) < 20;
    }

    // Smooth water flow inertia
    const targetLeft = state.leftBlocked ? 0 : state.screwSpeed * 14;
    state.leftFlow += (targetLeft - state.leftFlow) * Math.min(1, dt * 6);

    const rawRight = hasTwoPumps ? state.screw2Speed : state.screwSpeed;
    const targetRight = state.rightBlocked ? 0 : rawRight * 14;
    state.rightFlow += (targetRight - state.rightFlow) * Math.min(1, dt * 6);

    // Gentle desert wind in Levels 4-5
    if (lvl >= 4) {
      state.windTimer -= dt;
      if (state.windTimer <= 0) {
        state.windDir *= -1;
        state.windTimer = 6.5;
      }
    }

    // Fill upper collection tank based on active pump flow
    const leftContrib = state.leftBlocked ? 0 : Math.max(0, state.screwSpeed);
    const rightContrib = hasTwoPumps && !state.rightBlocked ? Math.max(0, state.screw2Speed) : 0;
    const totalContrib = leftContrib + rightContrib;

    if (totalContrib > 0.1) {
      const rate = lvl === 1 ? 0.065 : lvl === 2 ? 0.055 : lvl === 3 ? 0.032 : lvl === 4 ? 0.028 : 0.024;
      state.tankFill = Math.min(1.0, state.tankFill + totalContrib * rate * dt);
    } else if (lvl >= 4 && state.tankFill > 0) {
      state.tankFill = Math.max(0, state.tankFill - 0.008 * dt);
    }

    updateHUD();

    // Win condition: tank reaches 100%
    if (state.tankFill >= 1.0) {
      state.score += 100 * lvl;
      markLevelCompleted(lvl);
      audio.tone(784, 0.25, "triangle", 0.09);
      if (lvl < 5) {
        state.startWave = LEVEL_WAVES[lvl];
        startGame();
      } else {
        spawnBurst(state.cx, state.cy - 60, "#f4c55b", 28);
        spawnBurst(state.cx, state.cy - 60, "#4de2d8", 20);
        setMode("levelcomplete");
        updateHUD();
      }
    }

    // Update celebration particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function drawArchimedesScrew(x1, y1, x2, y2, screwAngle, labelText) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const radius = 22;

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);

    // Translucent sandstone/glass cylinder
    ctx.fillStyle = "rgba(18, 36, 46, 0.82)";
    ctx.strokeStyle = "#e3b372";
    ctx.lineWidth = 3;
    ctx.fillRect(0, -radius, len, radius * 2);
    ctx.strokeRect(0, -radius, len, radius * 2);

    // Central bronze shaft
    ctx.strokeStyle = "#b48a34";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Helical blades & rising water pockets
    ctx.save();
    ctx.beginPath();
    ctx.rect(3, -radius + 3, len - 6, radius * 2 - 6);
    ctx.clip();

    const turns = 6;
    ctx.strokeStyle = "#f4c55b";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 0; x <= len; x += 4) {
      const phase = (x / len) * Math.PI * 2 * turns - screwAngle;
      const y = Math.sin(phase) * (radius - 5);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    for (let i = 0; i < turns; i++) {
      const norm = ((i / turns) + (screwAngle / (Math.PI * 2 * turns))) % 1;
      const wx = (norm < 0 ? norm + 1 : norm) * len;
      ctx.fillStyle = "rgba(77, 226, 216, 0.9)";
      ctx.beginPath();
      ctx.arc(wx, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    // Clear label near screw
    ctx.save();
    ctx.fillStyle = "#f4c55b";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(labelText, (x1 + x2) / 2, Math.max(y1, y2) + 28);
    ctx.restore();
  }

  function drawPipe(points, flowVal, isBlocked) {
    const drawPath = () => {
      ctx.beginPath();
      points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
    };

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer sandstone pipe casing
    ctx.strokeStyle = "#4a2b18";
    ctx.lineWidth = 18;
    drawPath();
    ctx.stroke();

    // Inner water channel
    ctx.strokeStyle = isBlocked ? "rgba(35, 75, 85, 0.5)" : "rgba(32, 155, 168, 0.85)";
    ctx.lineWidth = 10;
    drawPath();
    ctx.stroke();

    // Animated flowing water highlights
    if (!isBlocked) {
      ctx.save();
      ctx.strokeStyle = flowVal > 2 ? "rgba(190, 252, 248, 0.95)" : "rgba(140, 225, 225, 0.45)";
      ctx.lineWidth = flowVal > 2 ? 4.5 : 2.5;
      ctx.setLineDash([16, 20]);
      ctx.lineDashOffset = state.lastTime * 0.02 + flowVal * 1.8;
      drawPath();
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw() {
    const w = state.width;
    const h = state.height;
    const lvl = state.level;
    const timeSec = state.lastTime * 0.001;
    const theme = LEVEL_THEMES[lvl - 1] || LEVEL_THEMES[0];

    ctx.clearRect(0, 0, w, h);

    // 1. Temple Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.5, theme.skyMid);
    sky.addColorStop(0.85, theme.skyBot);
    sky.addColorStop(1, "#2a1911");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Flanking Sandstone Pillars
    const pillarW = Math.max(38, Math.min(64, w * 0.055));
    for (const px of [w * 0.03, w - w * 0.03 - pillarW]) {
      const pGrad = ctx.createLinearGradient(px, 0, px + pillarW, 0);
      pGrad.addColorStop(0, "#3b2214");
      pGrad.addColorStop(0.5, "#d8a567");
      pGrad.addColorStop(1, "#4a2b18");
      ctx.fillStyle = pGrad;
      ctx.fillRect(px, 0, pillarW, h * 0.8);
    }

    // 3. Large Lower Water Reservoir
    const resTop = h * 0.78;
    const waterGrad = ctx.createLinearGradient(0, resTop, 0, h);
    waterGrad.addColorStop(0, theme.waterTop);
    waterGrad.addColorStop(1, theme.waterBot);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, resTop, w, h - resTop);

    ctx.strokeStyle = "rgba(180, 250, 246, 0.4)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 28) {
        const wy = resTop + 14 + i * 16 + Math.sin(x * 0.03 + timeSec * 2.2 + i) * 2.5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // 4. Large Upper Water Collection Tank (centered)
    const tankW = Math.min(320, w * 0.38);
    const tankH = 74;
    const tankX = state.cx - tankW / 2;
    const tankY = 58;

    ctx.fillStyle = "rgba(13, 52, 62, 0.88)";
    ctx.fillRect(tankX, tankY, tankW, tankH);

    if (state.tankFill > 0.01) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(tankX + 3, tankY + 3, tankW - 6, tankH - 6);
      ctx.clip();
      const fillH = (tankH - 6) * state.tankFill;
      const waterY = tankY + tankH - 3 - fillH;
      ctx.fillStyle = "#36d6cc";
      ctx.fillRect(tankX, waterY, tankW, fillH + 4);
      ctx.restore();
    }

    ctx.strokeStyle = "#e3b372";
    ctx.lineWidth = 4;
    ctx.strokeRect(tankX, tankY, tankW, tankH);

    ctx.fillStyle = "#fff2c6";
    ctx.font = "800 16px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`UPPER TANK: ${Math.round(state.tankFill * 100)}%`, state.cx, tankY + tankH / 2 + 6);

    // 5. Connected Pipes & Prominent Archimedes Screw Pumps
    const offset = Math.min(220, w * 0.24);
    const leftBaseX = state.cx - offset;
    const rightBaseX = state.cx + offset;
    const screwBottomY = resTop + 10;
    const screwTopY = h * 0.42;
    const pipeTopY = tankY + tankH / 2;

    // Left pipe + screw (all levels)
    drawPipe(
      [
        { x: leftBaseX + 55, y: screwTopY },
        { x: leftBaseX + 55, y: pipeTopY },
        { x: tankX, y: pipeTopY }
      ],
      state.leftFlow,
      state.leftBlocked
    );
    drawArchimedesScrew(leftBaseX - 35, screwBottomY, leftBaseX + 55, screwTopY, state.screwAngle, "Hold D (▲)");

    // Right pipe (Levels 2-5) & Right screw (Levels 3-5)
    if (lvl >= 2) {
      drawPipe(
        [
          { x: rightBaseX - 55, y: screwTopY },
          { x: rightBaseX - 55, y: pipeTopY },
          { x: tankX + tankW, y: pipeTopY }
        ],
        state.rightFlow,
        state.rightBlocked
      );
      if (lvl >= 3) {
        drawArchimedesScrew(rightBaseX + 35, screwBottomY, rightBaseX - 55, screwTopY, state.screw2Angle, "Hold → / L (▲)");
      }
    }

    // Center pipe (Levels 4-5)
    if (lvl >= 4) {
      drawPipe(
        [
          { x: state.cx, y: resTop + 6 },
          { x: state.cx, y: tankY + tankH }
        ],
        (state.leftFlow + state.rightFlow) * 0.5,
        false
      );
    }

    // Moving sandstone gates (Level 5)
    if (lvl === 5) {
      const gateW = 38;
      const gateH = 16;
      const gateY = h * 0.28;
      const leftGateX = leftBaseX + 55 + Math.sin(timeSec * 1.4) * 40 - gateW / 2;
      const rightGateX = rightBaseX - 55 + Math.sin(timeSec * 1.4 + Math.PI) * 40 - gateW / 2;
      for (const gx of [leftGateX, rightGateX]) {
        ctx.fillStyle = "#8a5832";
        ctx.fillRect(gx, gateY, gateW, gateH);
        ctx.strokeStyle = "#f4c55b";
        ctx.lineWidth = 2;
        ctx.strokeRect(gx, gateY, gateW, gateH);
      }
    }

    // Gentle desert wind streaks (Levels 4-5)
    if (lvl >= 4) {
      ctx.save();
      ctx.strokeStyle = "rgba(244, 197, 91, 0.25)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const y = h * (0.24 + i * 0.1);
        const wx = ((timeSec * 60 * state.windDir + i * 160) % (w + 160) + (w + 160)) % (w + 160) - 80;
        ctx.beginPath();
        ctx.moveTo(wx, y);
        ctx.lineTo(wx + 54 * state.windDir, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Level objective banner
    if (state.mode === "playing") {
      ctx.save();
      ctx.fillStyle = "rgba(255, 242, 198, 0.95)";
      ctx.font = "700 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const msg =
        lvl === 1 ? "LEVEL 1: Hold D or → to rotate the Archimedes Screw and fill the Upper Tank!" :
        lvl === 2 ? "LEVEL 2: Pump water through both connected pipes to reach 100%!" :
        lvl === 3 ? "LEVEL 3: Rotate BOTH screws (D and →) together!" :
        lvl === 4 ? `LEVEL 4: Three Pipes & Gentle Wind (${state.windDir > 0 ? "→" : "←"})` :
        "FINAL LEVEL: Time your pumps around the moving sandstone gates!";
      ctx.fillText(msg, state.cx, 30);
      ctx.restore();
    }

    // Celebration particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - (state.lastTime || timestamp)) / 1000);
    state.lastTime = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Controls
  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;
    if (e.code === "KeyP" || e.code === "Escape") togglePause();
    else if (e.code === "KeyM") {
      audio.setMuted(!audio.muted);
      muteBtn.textContent = audio.muted ? "🔇" : "🔊";
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  const bindPumpButton = (btn, keyCode) => {
    const startHold = (e) => {
      e.preventDefault();
      state.keys[keyCode] = true;
    };
    const endHold = () => {
      state.keys[keyCode] = false;
    };
    btn.addEventListener("mousedown", startHold);
    btn.addEventListener("mouseup", endHold);
    btn.addEventListener("mouseleave", endHold);
    btn.addEventListener("touchstart", startHold, { passive: false });
    btn.addEventListener("touchend", endHold);
  };
  bindPumpButton(pumpUpBtn, "KeyD");
  bindPumpButton(pumpDownBtn, "KeyA");

  function showMenuPanel(panel) {
    [menuHome, menuInstructions, menuLevels, menuExit].forEach((el) => {
      el.classList.toggle("hidden", el !== panel);
    });
    if (panel === menuLevels) refreshLevelCards();
  }

  function openMainMenu() {
    setMode("start");
    showMenuPanel(menuHome);
  }

  function refreshLevelCards() {
    levelCards.forEach((card, idx) => {
      const lvl = idx + 1;
      const unlocked = lvl <= state.highestUnlocked;
      const completed = state.completedLevels.includes(lvl);
      card.classList.toggle("locked", !unlocked);
      card.classList.toggle("completed", completed);
      card.disabled = !unlocked;
    });
  }

  startBtn.addEventListener("click", startGame);
  startLevelBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", startGame);
  restartLevelBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  pauseMenuBtn.addEventListener("click", openMainMenu);
  gameOverMenuBtn.addEventListener("click", openMainMenu);
  completeMenuBtn.addEventListener("click", openMainMenu);
  nextLevelBtn.addEventListener("click", () => {
    const nextIdx = state.level < 5 ? state.level : 0;
    state.startWave = LEVEL_WAVES[nextIdx];
    startGame();
  });

  levelsBtn.addEventListener("click", () => showMenuPanel(menuLevels));
  instructionsBtn.addEventListener("click", () => showMenuPanel(menuInstructions));
  exitBtn.addEventListener("click", () => showMenuPanel(menuExit));
  backFromInstructionsBtn.addEventListener("click", () => showMenuPanel(menuHome));
  backFromLevelsBtn.addEventListener("click", () => showMenuPanel(menuHome));
  returnToMenuBtn.addEventListener("click", () => showMenuPanel(menuHome));

  levelCards.forEach((card, idx) => {
    card.addEventListener("click", () => {
      const lvl = idx + 1;
      if (lvl > state.highestUnlocked) return;
      levelCards.forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      state.startWave = Number(card.dataset.wave || 1);
    });
  });

  muteBtn.addEventListener("click", () => {
    audio.setMuted(!audio.muted);
    muteBtn.textContent = audio.muted ? "🔇" : "🔊";
  });

  window.addEventListener("resize", resize);

  resize();
  refreshLevelCards();
  resetGame();
  requestAnimationFrame(loop);
})();
