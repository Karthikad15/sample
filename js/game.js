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

  const finalScoreEl = document.getElementById("finalScore");
  const finalWaveEl = document.getElementById("finalWave");
  const bestScoreEl = document.getElementById("bestScore");

  const startBtn = document.getElementById("playBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");

  // Main Menu Sub-panels & Buttons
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

  // Glyph definitions
  const GLYPHS = [
    { id: "triangle", sides: 3, color: "#4de2d8", label: "Δ" },
    { id: "square", sides: 4, color: "#f4c55b", label: "□" },
    { id: "pentagon", sides: 5, color: "#ff7eb6", label: "⬠" },
    { id: "hexagon", sides: 6, color: "#9b8cff", label: "⬡" }
  ];

  // Lightweight Web Audio synthesizer (ambient music, water flow & pump effects)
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

  // Saved 5-level progression
  const LEVEL_WAVES = [1, 2, 5, 8, 10];
  const LEVEL_THEMES = [
    { skyTop: "#1c1829", skyMid: "#5b3626", skyBot: "#b86b3a", waterTop: "#1d7a85", waterBot: "#0d3944" }, // L1: Dawn Courtyard
    { skyTop: "#241926", skyMid: "#783f26", skyBot: "#d48844", waterTop: "#20949c", waterBot: "#0f4652" }, // L2: Sunlit Sanctum
    { skyTop: "#13172b", skyMid: "#2e2b52", skyBot: "#734638", waterTop: "#268b9e", waterBot: "#0c3547" }, // L3: Twilight Vault
    { skyTop: "#26121b", skyMid: "#6e2a29", skyBot: "#c26138", waterTop: "#1e857a", waterBot: "#0b3b38" }, // L4: Desert Sunset
    { skyTop: "#0e1222", skyMid: "#222947", skyBot: "#5c422c", waterTop: "#28a0a8", waterBot: "#0c3642" }  // L5: Starlit Aqueduct
  ];
  const savedProgress = (() => {
    try {
      return JSON.parse(localStorage.getItem("glyph_archimedes_progress") || "{}");
    } catch {
      return {};
    }
  })();

  // Game State
  const state = {
    mode: "start", // start | playing | paused | levelcomplete | gameover
    width: 0,
    height: 0,
    cx: 0,
    cy: 0,
    maxRadius: 300,
    aimAngle: 0,
    score: 0,
    bestScore: Number(localStorage.getItem("glyph_archimedes_best") || 0),
    highestUnlocked: Number(savedProgress.highestUnlocked || 1),
    completedLevels: Array.isArray(savedProgress.completedLevels) ? savedProgress.completedLevels : [],
    wave: 1,
    startWave: 1,
    speedMultiplier: 1.0,
    combo: 1,
    lives: 3,
    eureka: 0, // 0 to 100
    currentGlyph: 0,
    nextGlyph: 1,
    enemies: [],
    bolts: [],
    particles: [],
    spawnTimer: 0,
    spawnInterval: 1.5,
    waveProgress: 0,
    waveTarget: 10,
    shakeTime: 0,
    solarRayTime: 0,
    screwAngle: 0,
    screwSpeed: 0,
    screw2Angle: 0,
    screw2Speed: 0,
    leftFlow: 0,
    rightFlow: 0,
    leftBlocked: false,
    rightBlocked: false,
    tankFill: 0.2, // 0.15 to 0.95
    isTutorial: true,
    isLevel2: false,
    isLevel3: false,
    isLevel4: false,
    isFinalLevel: false,
    windDir: 1, // 1 = right, -1 = left
    windTimer: 6,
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
    state.maxRadius = Math.min(rect.width, rect.height) * 0.44;
  }

  function randomGlyphIndex() {
    const unlocked = Math.min(GLYPHS.length, 2 + Math.floor((state.wave + 1) / 2));
    return Math.floor(Math.random() * unlocked);
  }

  function resetGame() {
    state.score = 0;
    state.wave = state.startWave;
    state.isTutorial = state.startWave === 1;
    state.isLevel2 = state.startWave === 2;
    state.isLevel3 = state.startWave === 5;
    state.isLevel4 = state.startWave === 8;
    state.isFinalLevel = state.startWave === 10;
    state.windDir = 1;
    state.windTimer = 6;
    state.tankFill = state.isTutorial || state.isLevel2 || state.isLevel3 || state.isLevel4 || state.isFinalLevel ? 0.2 : 0.35;
    state.combo = 1;
    state.lives = 3;
    state.eureka = 0;
    state.enemies = [];
    state.bolts = [];
    state.particles = [];
    state.spawnTimer = 0.4;
    state.spawnInterval = Math.max(0.55, 1.55 - state.wave * 0.09);
    state.waveProgress = 0;
    state.waveTarget = 10 + state.wave * 3;
    state.shakeTime = 0;
    state.solarRayTime = 0;
    state.currentGlyph = randomGlyphIndex();
    state.nextGlyph = randomGlyphIndex();
    updateHUD();
  }

  function updateHUD() {
    const lvl = getCurrentLevelNumber();
    const waterPct = Math.max(0, Math.min(100, Math.round(((state.tankFill - 0.2) / 0.7) * 100)));
    scoreEl.textContent = state.score;
    waveEl.textContent = `${lvl}/5`;
    comboEl.textContent = state.mode === "levelcomplete" ? "✓ Done" : state.mode === "paused" ? "Paused" : "Pumping";
    livesEl.textContent = "♥".repeat(Math.max(0, state.lives)) || "—";
    eurekaFillEl.style.width = `${waterPct}%`;
    if (waterPctLabelEl) waterPctLabelEl.textContent = `${waterPct}%`;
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
  }

  function swapGlyph() {
    if (state.mode !== "playing") return;
    const temp = state.currentGlyph;
    state.currentGlyph = state.nextGlyph;
    state.nextGlyph = temp;
    audio.tone(520, 0.05, "triangle", 0.05);
  }

  function fireBolt() {
    if (state.mode !== "playing") return;
    const speed = 560;
    state.bolts.push({
      x: state.cx + Math.cos(state.aimAngle) * 28,
      y: state.cy + Math.sin(state.aimAngle) * 28,
      vx: Math.cos(state.aimAngle) * speed,
      vy: Math.sin(state.aimAngle) * speed,
      glyphIndex: state.currentGlyph,
      radius: 11
    });
    state.currentGlyph = state.nextGlyph;
    state.nextGlyph = randomGlyphIndex();
    audio.tone(660, 0.07, "sine", 0.06);
  }

  function triggerEureka() {
    if (state.mode !== "playing" || state.eureka < 100) return;
    state.eureka = 0;
    state.solarRayTime = 0.45;
    state.shakeTime = 0.3;
    audio.tone(880, 0.25, "sawtooth", 0.09);

    for (const enemy of state.enemies) {
      spawnBurst(enemy.x, enemy.y, GLYPHS[enemy.glyphIndex].color, 14);
      state.score += 25 * state.combo;
      state.waveProgress += 1;
    }
    state.enemies = [];
    checkWaveAdvance();
    updateHUD();
  }

  function spawnEnemy() {
    const theta = Math.PI * 5.2; // Outer end of the spiral
    state.enemies.push({
      theta,
      speed: (0.42 + state.wave * 0.045) * state.speedMultiplier,
      glyphIndex: randomGlyphIndex(),
      radius: 16,
      x: 0,
      y: 0,
      rot: 0
    });
  }

  function spiralPosition(theta) {
    const maxTheta = Math.PI * 5.2;
    const t = Math.max(0, theta) / maxTheta;
    const r = 36 + t * (state.maxRadius - 36);
    return {
      x: state.cx + Math.cos(theta) * r,
      y: state.cy + Math.sin(theta) * r
    };
  }

  function spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 70 + Math.random() * 170;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        size: 2.5 + Math.random() * 3
      });
    }
  }

  function checkWaveAdvance() {
    if (state.waveProgress >= state.waveTarget) {
      state.wave += 1;
      state.waveProgress = 0;
      state.waveTarget = 10 + state.wave * 3;
      state.spawnInterval = Math.max(0.55, 1.55 - state.wave * 0.09);
      audio.tone(740, 0.18, "triangle", 0.09);
    }
  }

  function endGame() {
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem("glyph_archimedes_best", String(state.bestScore));
    }
    finalScoreEl.textContent = state.score;
    finalWaveEl.textContent = state.wave;
    bestScoreEl.textContent = state.bestScore;
    setMode("gameover");
    audio.tone(180, 0.35, "sawtooth", 0.1);
  }

  function update(dt) {
    if (state.mode !== "playing") return;

    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.solarRayTime > 0) state.solarRayTime = Math.max(0, state.solarRayTime - dt);

    // Archimedes Screw 1 rotation (A/D, or ArrowLeft/ArrowRight when not in Level 3)
    let inputSpin1 = 0;
    if (state.keys["KeyD"] || state.keys["KeyW"] || (!state.isLevel3 && (state.keys["ArrowRight"] || state.keys["ArrowUp"]))) {
      inputSpin1 += 1;
    }
    if (state.keys["KeyA"] || state.keys["KeyS"] || (!state.isLevel3 && (state.keys["ArrowLeft"] || state.keys["ArrowDown"]))) {
      inputSpin1 -= 1;
    }
    if (inputSpin1 !== 0) {
      state.screwSpeed = inputSpin1 * 4.5;
    } else {
      state.screwSpeed *= Math.pow(0.08, dt);
      if (Math.abs(state.screwSpeed) < 0.02) state.screwSpeed = 0;
    }
    state.screwAngle += state.screwSpeed * dt;
    audio.pumpEffect(state.screwSpeed + state.screw2Speed);

    // Collision detection: check if moving sandstone gates block left/right pipes in Final Level
    state.leftBlocked = false;
    state.rightBlocked = false;
    if (state.isFinalLevel) {
      const t = state.lastTime * 0.001;
      const pillarW = Math.max(36, Math.min(64, state.width * 0.055));
      const pipeLeftX = state.width * 0.04 + pillarW + 10;
      const pipeRightX = state.width - state.width * 0.04 - pillarW - 10;
      const gateHalfW = 17;
      const leftGateCenter = pipeLeftX + Math.sin(t * 1.4) * 32;
      const rightGateCenter = pipeRightX + Math.sin(t * 1.4 + Math.PI) * 32;
      state.leftBlocked = Math.abs(leftGateCenter - pipeLeftX) < gateHalfW + 3;
      state.rightBlocked = Math.abs(rightGateCenter - pipeRightX) < gateHalfW + 3;
    }

    // Smooth, beginner-friendly water flow inertia for Left Pipe (stops if blocked)
    const targetLeftFlow = state.leftBlocked ? 0 : state.screwSpeed * 12;
    state.leftFlow += (targetLeftFlow - state.leftFlow) * Math.min(1, dt * 6);

    // Archimedes Screw 2 rotation in Level 3, 4 & Final Level (ArrowRight / ArrowUp / L)
    if (state.isLevel3 || state.isLevel4 || state.isFinalLevel) {
      let inputSpin2 = 0;
      if (state.keys["ArrowRight"] || state.keys["ArrowUp"] || state.keys["KeyL"]) inputSpin2 += 1;
      if (state.keys["ArrowLeft"] || state.keys["ArrowDown"] || state.keys["KeyJ"]) inputSpin2 -= 1;
      if (inputSpin2 !== 0) {
        state.screw2Speed = inputSpin2 * 4.5;
      } else {
        state.screw2Speed *= Math.pow(0.08, dt);
        if (Math.abs(state.screw2Speed) < 0.02) state.screw2Speed = 0;
      }
      state.screw2Angle += state.screw2Speed * dt;
    }

    // Smooth water flow inertia for Right Pipe (mirrors Left Pipe in Level 2, stops if blocked)
    const rawRightSpeed = state.isLevel3 || state.isLevel4 || state.isFinalLevel ? state.screw2Speed : state.screwSpeed;
    const targetRightFlow = state.rightBlocked ? 0 : rawRightSpeed * 12;
    state.rightFlow += (targetRightFlow - state.rightFlow) * Math.min(1, dt * 6);

    if (state.isLevel4 || state.isFinalLevel) {
      state.windTimer -= dt;
      if (state.windTimer <= 0) {
        state.windDir *= -1;
        state.windTimer = 6.5;
      }
      const leftContrib = state.leftBlocked ? 0 : Math.max(0, state.screwSpeed);
      const rightContrib = state.rightBlocked ? 0 : Math.max(0, state.screw2Speed);
      const combined = leftContrib + rightContrib;
      if (combined > 0.1) {
        const rate = state.isFinalLevel ? 0.018 : 0.022;
        state.tankFill = Math.min(0.95, state.tankFill + combined * rate * dt);
      } else {
        // Very gentle evaporation/wind drift when idle, never frustrating
        state.tankFill = Math.max(0.2, state.tankFill - 0.007 * dt);
      }
    } else if (state.isLevel3) {
      // Both pumps contribute to filling the final collection tank
      const leftContrib = state.leftBlocked ? 0 : Math.max(0, state.screwSpeed);
      const rightContrib = state.rightBlocked ? 0 : Math.max(0, state.screw2Speed);
      const combined = leftContrib + rightContrib;
      if (combined > 0.1) {
        state.tankFill = Math.min(0.95, state.tankFill + combined * 0.025 * dt);
      }
    } else if (state.screwSpeed > 0.1) {
      const fillRate = state.isTutorial || state.isLevel2 ? 0.04 : 0.015;
      state.tankFill = Math.min(0.95, state.tankFill + state.screwSpeed * fillRate * dt);
    } else if (state.screwSpeed < -0.1) {
      state.tankFill = Math.max(0.15, state.tankFill + state.screwSpeed * 0.01 * dt);
    }

    // Level 1, 2, 3, 4 & Final Level: water-pumping levels — fill the upper collection tank
    if (state.isTutorial || state.isLevel2 || state.isLevel3 || state.isLevel4 || state.isFinalLevel) {
      updateHUD();
      if (state.tankFill >= 0.9) {
        state.score += 100 * getCurrentLevelNumber();
        const currentLvl = getCurrentLevelNumber();
        markLevelCompleted(currentLvl);
        audio.tone(784, 0.22, "triangle", 0.09);
        if (currentLvl < 5) {
          // Automatically move to the next level
          const nextWave = LEVEL_WAVES[currentLvl];
          state.startWave = nextWave;
          state.speedMultiplier = 1 + currentLvl * 0.12;
          startGame();
        } else {
          spawnBurst(state.cx, state.cy - 40, "#f4c55b", 28);
          spawnBurst(state.cx, state.cy - 40, "#4de2d8", 20);
          setMode("levelcomplete");
          updateHUD();
        }
      }
      return;
    }

    // Spawn enemies
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy();
      state.spawnTimer = state.spawnInterval;
    }

    // Update enemies along Archimedean spiral
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      e.theta -= e.speed * dt;
      e.rot += dt * 1.4;
      const pos = spiralPosition(e.theta);
      e.x = pos.x;
      e.y = pos.y;

      if (e.theta <= 0.15) {
        state.enemies.splice(i, 1);
        state.lives -= 1;
        state.combo = 1;
        state.shakeTime = 0.25;
        spawnBurst(state.cx, state.cy, "#ff5e78", 18);
        audio.tone(150, 0.2, "square", 0.09);
        updateHUD();
        if (state.lives <= 0) {
          endGame();
          return;
        }
      }
    }

    // Update bolts & check collisions
    for (let i = state.bolts.length - 1; i >= 0; i--) {
      const b = state.bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x < -40 || b.x > state.width + 40 || b.y < -40 || b.y > state.height + 40) {
        state.bolts.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const e = state.enemies[j];
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= b.radius + e.radius) {
          hit = true;
          if (b.glyphIndex === e.glyphIndex) {
            // Match!
            spawnBurst(e.x, e.y, GLYPHS[e.glyphIndex].color, 14);
            state.enemies.splice(j, 1);
            state.score += 20 * state.combo;
            state.combo = Math.min(12, state.combo + 1);
            state.eureka = Math.min(100, state.eureka + 12);
            state.waveProgress += 1;
            audio.tone(440 + state.combo * 45, 0.09, "sine", 0.08);
            checkWaveAdvance();
          } else {
            // Mismatch: push back slightly & reset combo
            e.theta += 0.35;
            state.combo = 1;
            spawnBurst(b.x, b.y, "#ffffff", 6);
            audio.tone(220, 0.08, "triangle", 0.06);
          }
          updateHUD();
          break;
        }
      }
      if (hit) state.bolts.splice(i, 1);
    }

    // Update particles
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

  function drawPolygon(x, y, radius, sides, rotation, color, fillAlpha = 0.18) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = fillAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  function drawSpiral() {
    ctx.save();
    ctx.beginPath();
    const steps = 160;
    const maxTheta = Math.PI * 5.2;
    for (let i = 0; i <= steps; i++) {
      const theta = (maxTheta * i) / steps;
      const pos = spiralPosition(theta);
      if (i === 0) ctx.moveTo(pos.x, pos.y);
      else ctx.lineTo(pos.x, pos.y);
    }
    ctx.strokeStyle = "rgba(244, 197, 91, 0.18)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawEgyptianEnvironment(timeSec) {
    const w = state.width;
    const h = state.height;
    const theme = LEVEL_THEMES[getCurrentLevelNumber() - 1] || LEVEL_THEMES[0];

    // 1. Level-specific ancient temple sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.45, theme.skyMid);
    sky.addColorStop(0.82, theme.skyBot);
    sky.addColorStop(1, "#2a1911");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Distant temple & pyramid silhouettes
    ctx.fillStyle = "rgba(42, 23, 16, 0.55)";
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.78);
    ctx.lineTo(w * 0.2, h * 0.48);
    ctx.lineTo(w * 0.32, h * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.78);
    ctx.lineTo(w * 0.81, h * 0.44);
    ctx.lineTo(w * 0.94, h * 0.78);
    ctx.closePath();
    ctx.fill();

    // 3. Flanking sandstone temple pillars
    const pillarW = Math.max(36, Math.min(64, w * 0.055));
    const pillarPositions = [w * 0.04, w - w * 0.04 - pillarW];
    for (const px of pillarPositions) {
      const pGrad = ctx.createLinearGradient(px, 0, px + pillarW, 0);
      pGrad.addColorStop(0, "#3b2214");
      pGrad.addColorStop(0.45, "#b78149");
      pGrad.addColorStop(0.75, "#d8a567");
      pGrad.addColorStop(1, "#4a2b18");
      ctx.fillStyle = pGrad;
      ctx.fillRect(px, 0, pillarW, h * 0.86);

      // Pillar capital & base
      ctx.fillStyle = "#c99252";
      ctx.fillRect(px - 6, h * 0.06, pillarW + 12, 16);
      ctx.fillRect(px - 6, h * 0.82, pillarW + 12, 18);
    }

    // 4. Water Source at the bottom & Water Collection Tank at the top
    const canalTop = h * 0.86;
    const waterGrad = ctx.createLinearGradient(0, canalTop, 0, h);
    waterGrad.addColorStop(0, theme.waterTop);
    waterGrad.addColorStop(1, theme.waterBot);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, canalTop, w, h - canalTop);

    // Animated water ripples in bottom source
    ctx.strokeStyle = "rgba(130, 238, 232, 0.32)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const y = canalTop + 12 + i * 14;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const waveY = y + Math.sin(x * 0.03 + timeSec * 2 + i) * 2.2;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }

    // Top Water Collection Tank (larger in Final Level)
    const tankW = state.isFinalLevel ? Math.min(320, w * 0.4) : Math.min(220, w * 0.28);
    const tankH = state.isFinalLevel ? 44 : 34;
    const tankX = (w - tankW) / 2;
    const tankY = 14;

    ctx.fillStyle = "rgba(13, 57, 68, 0.85)";
    ctx.fillRect(tankX, tankY, tankW, tankH);

    // Water level inside top tank with gentle surface wave (driven by tankFill)
    ctx.save();
    ctx.beginPath();
    ctx.rect(tankX + 3, tankY + 4, tankW - 6, tankH - 7);
    ctx.clip();
    const waterTopY = tankY + tankH - (tankH - 8) * state.tankFill;
    const tankWaterGrad = ctx.createLinearGradient(0, tankY, 0, tankY + tankH);
    tankWaterGrad.addColorStop(0, "#4de2d8");
    tankWaterGrad.addColorStop(1, "#166875");
    ctx.fillStyle = tankWaterGrad;
    ctx.beginPath();
    ctx.moveTo(tankX, tankY + tankH);
    for (let x = tankX; x <= tankX + tankW; x += 12) {
      const wy = waterTopY + Math.sin(x * 0.06 + timeSec * 3) * 1.8;
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(tankX + tankW, tankY + tankH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Sandstone frame around top tank
    ctx.strokeStyle = "#e3b372";
    ctx.lineWidth = 3;
    ctx.strokeRect(tankX, tankY, tankW, tankH);

    // Smooth water pipes/channels from bottom source up to top collection tank
    const pipeLeftX = w * 0.04 + pillarW + 10;
    const pipeRightX = w - w * 0.04 - pillarW - 10;
    const pipeTopY = tankY + tankH / 2;
    const pipeBottomY = canalTop + 6;

    const drawWaterPipe = (px, targetX, flowVal = state.leftFlow, isBlocked = false) => {
      // Stone pipe casing
      ctx.strokeStyle = "rgba(74, 43, 24, 0.9)";
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(px, pipeBottomY);
      ctx.lineTo(px, pipeTopY);
      ctx.lineTo(targetX, pipeTopY);
      ctx.stroke();

      // Inner water stream (dims when blocked by an obstacle)
      ctx.strokeStyle = isBlocked ? "rgba(42, 95, 105, 0.4)" : "rgba(42, 168, 178, 0.75)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px, pipeBottomY);
      ctx.lineTo(px, pipeTopY);
      ctx.lineTo(targetX, pipeTopY);
      ctx.stroke();

      // Smooth flowing water highlights responding directly to pump rotation
      if (!isBlocked) {
        ctx.save();
        ctx.strokeStyle = flowVal > 2 ? "rgba(180, 250, 246, 0.95)" : "rgba(140, 225, 225, 0.45)";
        ctx.lineWidth = flowVal > 2 ? 3.5 : 2.2;
        ctx.setLineDash([14, 22]);
        ctx.lineDashOffset = timeSec * 14 + flowVal * 1.6;
        ctx.beginPath();
        ctx.moveTo(px, pipeBottomY);
        ctx.lineTo(px, pipeTopY);
        ctx.lineTo(targetX, pipeTopY);
        ctx.stroke();
        ctx.restore();
      }
    };

    drawWaterPipe(pipeLeftX, tankX, state.leftFlow, state.leftBlocked);
    drawWaterPipe(pipeRightX, tankX + tankW, state.rightFlow, state.rightBlocked);
    if (state.isLevel4 || state.isFinalLevel) {
      // Third central water channel connecting bottom source to top collection tank
      drawWaterPipe(state.cx, state.cx, (state.leftFlow + state.rightFlow) * 0.5);
    }

    // 4b. Rotating Archimedes Screw Pump(s)
    drawArchimedesScrew(pipeLeftX, pipeBottomY - 14, pipeLeftX, pipeTopY + 28, state.screwAngle, state.isLevel3 || state.isLevel4 || state.isFinalLevel ? "Hold D (▲)" : "A/D or Scroll: Rotate Screw");
    if (state.isLevel3 || state.isLevel4 || state.isFinalLevel) {
      drawArchimedesScrew(pipeRightX, pipeBottomY - 14, pipeRightX, pipeTopY + 28, state.screw2Angle, "Hold → / L (▲)");
    }

    // 4c. Simple Moving Obstacles (sliding sandstone gates) in Final Level
    if (state.isFinalLevel) {
      const gateW = 34;
      const gateH = 14;
      const leftGateX = pipeLeftX + Math.sin(timeSec * 1.4) * 32 - gateW / 2;
      const rightGateX = pipeRightX + Math.sin(timeSec * 1.4 + Math.PI) * 32 - gateW / 2;
      const gateY = h * 0.34;
      for (const gx of [leftGateX, rightGateX]) {
        ctx.fillStyle = "#8a5832";
        ctx.fillRect(gx, gateY, gateW, gateH);
        ctx.strokeStyle = "#f4c55b";
        ctx.lineWidth = 2;
        ctx.strokeRect(gx, gateY, gateW, gateH);
      }
    }

    // 4d. Gentle Desert Wind streaks in Level 4 & Final Level
    if (state.isLevel4 || state.isFinalLevel) {
      ctx.save();
      ctx.strokeStyle = "rgba(244, 197, 91, 0.22)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const y = h * (0.2 + i * 0.11);
        const offset = ((timeSec * 55 * state.windDir + i * 140) % (w + 160) + (w + 160)) % (w + 160) - 80;
        ctx.beginPath();
        ctx.moveTo(offset, y);
        ctx.lineTo(offset + 52 * state.windDir, y + Math.sin(timeSec * 2 + i) * 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Clear sandstone platforms framing the playable arena
    const platforms = [
      { x: w * 0.11, y: h * 0.78, pw: w * 0.22, ph: 18 },
      { x: w * 0.67, y: h * 0.78, pw: w * 0.22, ph: 18 },
      { x: w * 0.36, y: h * 0.84, pw: w * 0.28, ph: 16 }
    ];
    for (const plat of platforms) {
      ctx.fillStyle = "#8a5832";
      ctx.fillRect(plat.x, plat.y, plat.pw, plat.ph);
      ctx.fillStyle = "#e3b372";
      ctx.fillRect(plat.x, plat.y, plat.pw, 4);
      ctx.strokeStyle = "rgba(33, 19, 11, 0.6)";
      ctx.lineWidth = 1;
      ctx.strokeRect(plat.x, plat.y, plat.pw, plat.ph);
    }
  }

  function drawArchimedesScrew(x1, y1, x2, y2, screwAngle = state.screwAngle, hintText = "A/D or Scroll: Rotate Screw") {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const radius = 16;

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);

    // Translucent glass/stone cylinder housing
    ctx.fillStyle = "rgba(22, 42, 52, 0.72)";
    ctx.strokeStyle = "#e3b372";
    ctx.lineWidth = 2;
    ctx.fillRect(0, -radius, len, radius * 2);
    ctx.strokeRect(0, -radius, len, radius * 2);

    // Central bronze shaft
    ctx.strokeStyle = "#b48a34";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Helical screw blades + water pockets moving upward as screwAngle increases
    ctx.save();
    ctx.beginPath();
    ctx.rect(2, -radius + 2, len - 4, radius * 2 - 4);
    ctx.clip();

    const turns = 7;
    const step = 4;
    ctx.strokeStyle = "#f4c55b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= len; x += step) {
      const phase = (x / len) * Math.PI * 2 * turns - screwAngle;
      const y = Math.sin(phase) * (radius - 4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Water pockets trapped between screw coils
    for (let i = 0; i < turns; i++) {
      const norm = ((i / turns) + (screwAngle / (Math.PI * 2 * turns))) % 1;
      const wx = (norm < 0 ? norm + 1 : norm) * len;
      ctx.fillStyle = "rgba(77, 226, 216, 0.85)";
      ctx.beginPath();
      ctx.arc(wx, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    // Small control hint beside the screw
    ctx.save();
    ctx.fillStyle = "rgba(244, 197, 91, 0.85)";
    ctx.font = "600 11px Segoe UI, sans-serif";
    const textX = x1 < state.cx ? x1 + 24 : x1 - 110;
    ctx.fillText(hintText, textX, (y1 + y2) / 2);
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, state.width, state.height);

    drawEgyptianEnvironment(state.lastTime * 0.001);

    ctx.save();
    if (state.shakeTime > 0) {
      const mag = 6 * (state.shakeTime / 0.3);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Subtle astrolabe rings
    ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 1;
    for (let r = 80; r <= state.maxRadius; r += 80) {
      ctx.beginPath();
      ctx.arc(state.cx, state.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawSpiral();

    // Solar Ray flash
    if (state.solarRayTime > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(244, 197, 91, ${state.solarRayTime * 0.45})`;
      ctx.fillRect(0, 0, state.width, state.height);
      ctx.restore();
    }

    // Enemies
    for (const e of state.enemies) {
      const g = GLYPHS[e.glyphIndex];
      drawPolygon(e.x, e.y, e.radius, g.sides, e.rot, g.color, 0.22);
    }

    // Bolts
    for (const b of state.bolts) {
      const g = GLYPHS[b.glyphIndex];
      drawPolygon(b.x, b.y, b.radius, g.sides, 0, g.color, 0.45);
    }

    // Particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Central Astrolabe Core & Aiming Barrel
    const cur = GLYPHS[state.currentGlyph];
    const nxt = GLYPHS[state.nextGlyph];

    ctx.save();
    ctx.translate(state.cx, state.cy);
    ctx.rotate(state.aimAngle);
    ctx.strokeStyle = "rgba(244, 197, 91, 0.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();
    ctx.restore();

    // Core ring
    ctx.beginPath();
    ctx.arc(state.cx, state.cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(16, 23, 36, 0.92)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#f4c55b";
    ctx.stroke();

    // Loaded glyph inside core
    drawPolygon(state.cx, state.cy, 12, cur.sides, 0, cur.color, 0.4);

    // Next glyph preview badge
    drawPolygon(state.cx + 38, state.cy + 34, 8, nxt.sides, 0, nxt.color, 0.3);

    // Level 1, 2, 3, 4 & Final Level guidance
    if ((state.isTutorial || state.isLevel2 || state.isLevel3 || state.isLevel4 || state.isFinalLevel) && state.mode === "playing") {
      const pct = Math.round(((state.tankFill - 0.2) / 0.7) * 100);
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255, 242, 198, 0.95)";
      ctx.font = "700 15px Segoe UI, sans-serif";
      const title = state.isTutorial
        ? "LEVEL 1: ROTATE THE ARCHIMEDES SCREW TO FILL THE UPPER TANK"
        : state.isLevel2
          ? "LEVEL 2: PUMP WATER THROUGH BOTH CONNECTED PIPES INTO THE TANK"
          : state.isLevel3
            ? "LEVEL 3: ROTATE BOTH SCREW PUMPS TO FILL THE FINAL TANK"
            : state.isLevel4
              ? "LEVEL 4: THREE CHANNELS & GENTLE DESERT WIND"
              : "FINAL LEVEL: GRAND AQUEDUCT — FILL THE LARGE UPPER TANK";
      ctx.fillText(title, state.cx, 74);
      ctx.fillStyle = "#4de2d8";
      ctx.font = "600 13px Segoe UI, sans-serif";
      const windLabel = state.windDir > 0 ? "Wind: Gentle →" : "Wind: Gentle ←";
      const hint = state.isLevel4 || state.isFinalLevel
        ? `Left: D  •  Right: → / L  •  ${windLabel}  •  Tank: ${Math.max(0, Math.min(100, pct))}%`
        : state.isLevel3
          ? `Left Pump: D  •  Right Pump: → or L  •  Tank: ${Math.max(0, Math.min(100, pct))}%`
          : `Hold D / →, Scroll Up, or Hold ▲  •  Tank: ${Math.max(0, Math.min(100, pct))}%`;
      ctx.fillText(hint, state.cx, 96);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - (state.lastTime || timestamp)) / 1000);
    state.lastTime = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input Listeners
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    state.aimAngle = Math.atan2(my - state.cy, mx - state.cx);
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) fireBolt();
    else if (e.button === 2) swapGlyph();
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      if (state.mode === "playing") fireBolt();
    } else if (e.code === "KeyQ" || e.code === "KeyE") {
      swapGlyph();
    } else if (e.code === "KeyF") {
      triggerEureka();
    } else if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    } else if (e.code === "KeyM") {
      audio.setMuted(!audio.muted);
      muteBtn.textContent = audio.muted ? "🔇" : "🔊";
    }
  });

  function getCurrentLevelNumber() {
    if (state.isTutorial) return 1;
    if (state.isLevel2) return 2;
    if (state.isLevel3) return 3;
    if (state.isLevel4) return 4;
    if (state.isFinalLevel) return 5;
    return 1;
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

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (state.mode !== "playing") return;
      e.preventDefault();
      state.screwSpeed = Math.max(-6, Math.min(6, state.screwSpeed - Math.sign(e.deltaY) * 2.5));
    },
    { passive: false }
  );

  // Accessible hold-to-pump mouse/touch buttons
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

  startBtn.addEventListener("click", startGame);
  startLevelBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  pauseMenuBtn.addEventListener("click", openMainMenu);
  gameOverMenuBtn.addEventListener("click", openMainMenu);
  completeMenuBtn.addEventListener("click", openMainMenu);
  restartLevelBtn.addEventListener("click", startGame);
  nextLevelBtn.addEventListener("click", () => {
    if (state.isTutorial) {
      state.startWave = 2;
      state.speedMultiplier = 1.05;
    } else if (state.isLevel2) {
      state.startWave = 5;
      state.speedMultiplier = 1.3;
    } else if (state.isLevel3) {
      state.startWave = 8;
      state.speedMultiplier = 1.5;
    } else if (state.isLevel4) {
      state.startWave = 10;
      state.speedMultiplier = 1.6;
    } else {
      openMainMenu();
      return;
    }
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
      state.speedMultiplier = Number(card.dataset.speed || 1);
    });
  });

  refreshLevelCards();

  muteBtn.addEventListener("click", () => {
    audio.setMuted(!audio.muted);
    muteBtn.textContent = audio.muted ? "🔇" : "🔊";
  });

  window.addEventListener("resize", resize);

  resize();
  resetGame();
  requestAnimationFrame(loop);
})();
