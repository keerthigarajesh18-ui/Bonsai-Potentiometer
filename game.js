/**
 * AquaWorks — Water Treatment Facility (Phase 01)
 * Clean single-screen 2D HTML5 Canvas foundation:
 *  - Responsive HiDPI virtual-coordinate renderer (1280 × 720)
 *  - Clamped delta-time game loop via requestAnimationFrame
 *  - Clear 5-stage water treatment facility theme & animated flow system
 *  - Title screen, Start/Pause/Title state machine, and interactive stage inspection
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // Virtual Coordinate System & Palette
  // ---------------------------------------------------------------------------
  const WORLD = {
    WIDTH: 1280,
    HEIGHT: 720,
    GROUND_Y: 500,
    MAX_DT: 0.05,
    MAX_DPR: 2.5,
  };

  const PALETTE = {
    // Backdrop & Sky
    skyTop: "#122b40",
    skyMid: "#1e445e",
    skyHorizon: "#386f87",
    distantPlant: "#18374d",
    cloudTint: "rgba(182, 224, 240, 0.12)",

    // Architecture
    deckTop: "#2b3e4c",
    deckFront: "#1c2a35",
    slabEdge: "#142029",
    safetyYellow: "#f0b938",
    safetyDark: "#212a30",
    steelLight: "#98b1c0",
    steelMid: "#627b8c",
    steelDark: "#364a58",
    concreteLight: "#7e929f",
    concreteMid: "#5b6f7c",
    concreteDark: "#3b4c57",
    pipeSteel: "#4a6373",
    pipeHighlight: "#7e9fb3",
    pipeFlange: "#2c3d48",

    // Water stages (dirty → sparkling clean)
    waterRawTop: "#4f7a68",
    waterRawDeep: "#26473d",
    waterAeratedTop: "#2ab7ca",
    waterAeratedDeep: "#146e82",
    waterClarifiedTop: "#33c7e0",
    waterClarifiedDeep: "#13799b",
    waterFilteredTop: "#4be0f5",
    waterFilteredDeep: "#1590b8",
    waterPureTop: "#73f0ff",
    waterPureDeep: "#19a4cc",

    // Signals & Text
    textBright: "#edf8fc",
    textSoft: "#a6c5d4",
    textDim: "#6f92a6",
    okGreen: "#38d39f",
    warnAmber: "#f5b942",
    uvGlow: "#8c9eff",
    accentCyan: "#34d2eb",
  };

  // Facility stages arranged left-to-right across the virtual viewport
  const STAGES = [
    {
      id: "intake",
      code: "01",
      name: "Intake Well",
      shortLabel: "INTAKE",
      summary: "Screens debris from raw river water and pumps it into the plant.",
      x: 78,
      y: 332,
      w: 158,
      h: 168,
      metricLabel: "TURBIDITY",
      baseMetric: "18.4 NTU",
      status: "RECEIVING",
      waterColorTop: PALETTE.waterRawTop,
      waterColorDeep: PALETTE.waterRawDeep,
    },
    {
      id: "aeration",
      code: "02",
      name: "Aeration Basin",
      shortLabel: "AERATION",
      summary: "Diffuses fine air bubbles to oxygenate water and release dissolved gases.",
      x: 286,
      y: 316,
      w: 176,
      h: 184,
      metricLabel: "DISSOLVED O2",
      baseMetric: "8.2 mg/L",
      status: "OXYGENATING",
      waterColorTop: PALETTE.waterAeratedTop,
      waterColorDeep: PALETTE.waterAeratedDeep,
    },
    {
      id: "clarifier",
      code: "03",
      name: "Clarifier Tank",
      shortLabel: "CLARIFIER",
      summary: "Slowly rotates scraper rakes so heavy flocs settle as clear water overflows.",
      x: 514,
      y: 306,
      w: 204,
      h: 194,
      metricLabel: "SETTLING",
      baseMetric: "94% CLEAR",
      status: "SKIMMING",
      waterColorTop: PALETTE.waterClarifiedTop,
      waterColorDeep: PALETTE.waterClarifiedDeep,
    },
    {
      id: "filter",
      code: "04",
      name: "Sand & Carbon Filter",
      shortLabel: "FILTRATION",
      summary: "Percolates water through anthracite, silica sand, and gravel media beds.",
      x: 770,
      y: 316,
      w: 176,
      h: 184,
      metricLabel: "FLOW HEAD",
      baseMetric: "1.4 bar",
      status: "FILTERING",
      waterColorTop: PALETTE.waterFilteredTop,
      waterColorDeep: PALETTE.waterFilteredDeep,
    },
    {
      id: "clearwell",
      code: "05",
      name: "UV Clearwell",
      shortLabel: "UV CLEARWELL",
      summary: "Disinfects purified water with UV-C lamps before municipal distribution.",
      x: 998,
      y: 326,
      w: 178,
      h: 174,
      metricLabel: "PURITY",
      baseMetric: "99.8%",
      status: "DISINFECTING",
      waterColorTop: PALETTE.waterPureTop,
      waterColorDeep: PALETTE.waterPureDeep,
    },
  ];

  // Pipe segments linking the treatment sequence
  const PIPES = [
    { x1: 0, y1: 428, x2: 78, y2: 428, color: "#4d7866", label: "RAW" },
    { x1: 236, y1: 404, x2: 286, y2: 404, color: "#3d948d", label: "RAW+" },
    { x1: 462, y1: 392, x2: 514, y2: 392, color: "#2ab4cb", label: "AER" },
    { x1: 718, y1: 382, x2: 770, y2: 382, color: "#39cde6", label: "CLR" },
    { x1: 946, y1: 416, x2: 998, y2: 416, color: "#52e2f7", label: "FLT" },
    { x1: 1176, y1: 420, x2: 1280, y2: 420, color: "#79f2ff", label: "CITY" },
  ];

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    titleOverlay: document.getElementById("titleOverlay"),
    pauseOverlay: document.getElementById("pauseOverlay"),
    hudControls: document.getElementById("hudControls"),
    hudStatusDot: document.getElementById("hudStatusDot"),
    hudModePill: document.getElementById("hudModePill"),
    startBtn: document.getElementById("startBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
    titleBtn: document.getElementById("titleBtn"),
    resumeBtn: document.getElementById("resumeBtn"),
    pauseTitleBtn: document.getElementById("pauseTitleBtn"),
  };

  // ---------------------------------------------------------------------------
  // Viewport Transform State
  // ---------------------------------------------------------------------------
  const view = {
    cssWidth: 0,
    cssHeight: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  // ---------------------------------------------------------------------------
  // Simulation State
  // ---------------------------------------------------------------------------
  const state = {
    mode: "title", // 'title' | 'running' | 'paused'
    worldTime: 0, // Continuous visual time (keeps facility gently alive on title)
    shiftTime: 0, // Elapsed operating time during active session
    flowRamp: 0.45, // Smoothly ramps 0.45 -> 1.0 when plant starts
    hoveredStageId: null,
    selectedStageId: null,
    pointerWorldX: -999,
    pointerWorldY: -999,
    frameId: null,
    lastTimestamp: 0,
    metrics: {
      flowRate: 420,
      turbidity: 0.14,
      purity: 99.8,
      pressure: 3.4,
    },
    particles: {
      bubbles: [],
      debris: [],
      sparkles: [],
      clouds: [],
    },
  };

  // ---------------------------------------------------------------------------
  // Particle Initialization
  // ---------------------------------------------------------------------------
  function initParticles() {
    // Aeration rising air bubbles
    const aer = STAGES[1];
    state.particles.bubbles = [];
    for (let i = 0; i < 42; i++) {
      state.particles.bubbles.push({
        x: aer.x + 18 + Math.random() * (aer.w - 36),
        y: aer.y + 42 + Math.random() * (aer.h - 62),
        r: 1.8 + Math.random() * 3.8,
        speed: 32 + Math.random() * 44,
        wobble: Math.random() * Math.PI * 2,
        wobbleAmp: 2 + Math.random() * 4,
      });
    }

    // Intake suspended raw specks
    const intake = STAGES[0];
    state.particles.debris = [];
    for (let i = 0; i < 20; i++) {
      state.particles.debris.push({
        x: intake.x + 18 + Math.random() * (intake.w - 36),
        y: intake.y + 52 + Math.random() * (intake.h - 70),
        r: 1.6 + Math.random() * 2.8,
        speedX: 8 + Math.random() * 14,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    // Clearwell sparkling pure water glints
    const cw = STAGES[4];
    state.particles.sparkles = [];
    for (let i = 0; i < 18; i++) {
      state.particles.sparkles.push({
        x: cw.x + 20 + Math.random() * (cw.w - 40),
        y: cw.y + 48 + Math.random() * (cw.h - 72),
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 2.2,
        size: 2.2 + Math.random() * 2.8,
      });
    }

    // Soft distant industrial clouds
    state.particles.clouds = [
      { x: 110, y: 112, w: 170, h: 32, speed: 6 },
      { x: 470, y: 84, w: 220, h: 38, speed: 4.5 },
      { x: 920, y: 122, w: 190, h: 34, speed: 5.5 },
      { x: 1190, y: 92, w: 150, h: 28, speed: 3.8 },
    ];
  }

  // ---------------------------------------------------------------------------
  // Responsive Canvas Sizing & Coordinate Conversion
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    view.cssWidth = Math.max(1, rect.width);
    view.cssHeight = Math.max(1, rect.height);
    view.dpr = Math.min(window.devicePixelRatio || 1, WORLD.MAX_DPR);

    canvas.width = Math.round(view.cssWidth * view.dpr);
    canvas.height = Math.round(view.cssHeight * view.dpr);

    // Fit full 1280×720 virtual facility cleanly inside any viewport
    const scaleX = view.cssWidth / WORLD.WIDTH;
    const scaleY = view.cssHeight / WORLD.HEIGHT;
    view.scale = Math.min(scaleX, scaleY);
    view.offsetX = (view.cssWidth - WORLD.WIDTH * view.scale) * 0.5;
    view.offsetY = (view.cssHeight - WORLD.HEIGHT * view.scale) * 0.5;
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - view.offsetX) / view.scale;
    const y = (clientY - rect.top - view.offsetY) / view.scale;
    return { x, y };
  }

  function hitTestStage(wx, wy) {
    for (let i = 0; i < STAGES.length; i++) {
      const s = STAGES[i];
      if (wx >= s.x - 6 && wx <= s.x + s.w + 6 && wy >= s.y - 34 && wy <= s.y + s.h + 10) {
        return s.id;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // State Transitions & UI Sync
  // ---------------------------------------------------------------------------
  function setMode(nextMode) {
    state.mode = nextMode;

    if (nextMode === "title") {
      state.selectedStageId = null;
      state.hoveredStageId = null;
      canvas.classList.remove("is-interactive");
      ui.titleOverlay.classList.remove("is-hidden");
      ui.pauseOverlay.classList.add("is-hidden");
      ui.hudControls.classList.add("is-hidden");
      ui.pauseBtn.setAttribute("aria-pressed", "false");
      ui.pauseBtn.textContent = "Pause";
    } else if (nextMode === "running") {
      ui.titleOverlay.classList.add("is-hidden");
      ui.pauseOverlay.classList.add("is-hidden");
      ui.hudControls.classList.remove("is-hidden");
      ui.hudStatusDot.classList.remove("status-paused");
      ui.hudModePill.classList.remove("is-paused");
      ui.hudModePill.textContent = "RUNNING";
      ui.pauseBtn.setAttribute("aria-pressed", "false");
      ui.pauseBtn.textContent = "Pause";
    } else if (nextMode === "paused") {
      ui.titleOverlay.classList.add("is-hidden");
      ui.pauseOverlay.classList.remove("is-hidden");
      ui.hudControls.classList.remove("is-hidden");
      ui.hudStatusDot.classList.add("status-paused");
      ui.hudModePill.classList.add("is-paused");
      ui.hudModePill.textContent = "PAUSED";
      ui.pauseBtn.setAttribute("aria-pressed", "true");
      ui.pauseBtn.textContent = "Resume";
    }
  }

  function startGame() {
    state.shiftTime = 0;
    state.selectedStageId = "intake";
    setMode("running");
  }

  function togglePause() {
    if (state.mode === "running") {
      setMode("paused");
    } else if (state.mode === "paused") {
      setMode("running");
    }
  }

  // ---------------------------------------------------------------------------
  // Simulation Update
  // ---------------------------------------------------------------------------
  function update(dt) {
    if (state.mode === "paused") {
      return;
    }

    // Gentle ambient flow on title screen, full flow during active play
    const targetRamp = state.mode === "running" ? 1.0 : 0.48;
    state.flowRamp += (targetRamp - state.flowRamp) * Math.min(1, dt * 3.0);

    const animDt = dt * state.flowRamp;
    state.worldTime += animDt;

    if (state.mode === "running") {
      state.shiftTime += dt;
    }

    // Subtle living SCADA telemetry oscillation
    const t = state.worldTime;
    state.metrics.flowRate = 418 + Math.sin(t * 0.9) * 14 + Math.cos(t * 0.37) * 6;
    state.metrics.turbidity = 0.14 + Math.sin(t * 1.1 + 1.2) * 0.025;
    state.metrics.purity = 99.78 + Math.sin(t * 0.6) * 0.1;
    state.metrics.pressure = 3.4 + Math.sin(t * 1.4 + 0.5) * 0.12;

    // Update clouds
    for (let i = 0; i < state.particles.clouds.length; i++) {
      const c = state.particles.clouds[i];
      c.x += c.speed * animDt;
      if (c.x - c.w * 0.5 > WORLD.WIDTH + 80) {
        c.x = -c.w * 0.6;
      }
    }

    // Update aeration bubbles
    const aer = STAGES[1];
    const aerSurfaceY = aer.y + 38;
    const aerBottomY = aer.y + aer.h - 20;
    for (let i = 0; i < state.particles.bubbles.length; i++) {
      const b = state.particles.bubbles[i];
      b.y -= b.speed * animDt;
      b.wobble += dt * 3.2;
      if (b.y < aerSurfaceY) {
        b.y = aerBottomY;
        b.x = aer.x + 18 + Math.random() * (aer.w - 36);
      }
    }

    // Update raw intake debris
    const intake = STAGES[0];
    for (let i = 0; i < state.particles.debris.length; i++) {
      const p = state.particles.debris[i];
      p.x += p.speedX * animDt;
      p.bobPhase += dt * 2.1;
      if (p.x > intake.x + intake.w - 22) {
        p.x = intake.x + 16;
        p.y = intake.y + 52 + Math.random() * (intake.h - 70);
      }
    }

    // Update clearwell sparkles
    for (let i = 0; i < state.particles.sparkles.length; i++) {
      state.particles.sparkles[i].phase += state.particles.sparkles[i].speed * dt;
    }
  }

  // ---------------------------------------------------------------------------
  // Drawing Helpers
  // ---------------------------------------------------------------------------
  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function formatTimer(seconds) {
    const total = Math.floor(seconds);
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    return mm + ":" + ss;
  }

  // ---------------------------------------------------------------------------
  // Backdrop & Facility Architecture
  // ---------------------------------------------------------------------------
  function drawFullBleedBackdrop() {
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    const grad = ctx.createLinearGradient(0, 0, 0, view.cssHeight);
    grad.addColorStop(0, "#0b1824");
    grad.addColorStop(0.65, "#11283a");
    grad.addColorStop(1, "#09131c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.cssWidth, view.cssHeight);

    // Subtle engineering blueprint grid outside the main plant
    ctx.strokeStyle = "rgba(86, 178, 212, 0.05)";
    ctx.lineWidth = 1;
    const step = 44;
    ctx.beginPath();
    for (let x = 0; x < view.cssWidth; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, view.cssHeight);
    }
    for (let y = 0; y < view.cssHeight; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(view.cssWidth, y);
    }
    ctx.stroke();

    ctx.restore();
  }

  function drawSkyAndHorizon() {
    // Sky gradient covering virtual canvas
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.GROUND_Y);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.58, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.GROUND_Y);

    // Subtle atmospheric sun/glow behind the center clarifier
    const glow = ctx.createRadialGradient(640, 290, 20, 640, 290, 380);
    glow.addColorStop(0, "rgba(125, 220, 245, 0.18)");
    glow.addColorStop(1, "rgba(125, 220, 245, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(200, 0, 880, WORLD.GROUND_Y);

    // Drifting soft clouds
    ctx.fillStyle = PALETTE.cloudTint;
    for (let i = 0; i < state.particles.clouds.length; i++) {
      const c = state.particles.clouds[i];
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.25, c.y + 6, c.w * 0.28, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.28, c.y + 5, c.w * 0.26, c.h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant facility skyline silhouettes
    ctx.fillStyle = PALETTE.distantPlant;
    ctx.beginPath();
    ctx.moveTo(0, WORLD.GROUND_Y);
    ctx.lineTo(0, 300);
    ctx.lineTo(65, 300);
    ctx.lineTo(65, 250);
    ctx.lineTo(130, 250);
    ctx.lineTo(130, 286);
    ctx.lineTo(240, 286);
    ctx.lineTo(240, 232);
    ctx.lineTo(295, 232);
    ctx.lineTo(318, 260);
    ctx.lineTo(420, 260);
    ctx.lineTo(420, 274);
    ctx.lineTo(540, 274);
    ctx.lineTo(540, 240);
    ctx.lineTo(695, 240);
    ctx.lineTo(695, 270);
    ctx.lineTo(845, 270);
    ctx.lineTo(845, 226);
    ctx.lineTo(940, 226);
    ctx.lineTo(940, 262);
    ctx.lineTo(1065, 262);
    ctx.lineTo(1065, 200);
    ctx.lineTo(1165, 200);
    ctx.lineTo(1165, 268);
    ctx.lineTo(1280, 268);
    ctx.lineTo(1280, WORLD.GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Distant iconic municipal water tower silhouette (right background)
    ctx.save();
    ctx.fillStyle = "#163348";
    // Tower legs
    ctx.fillRect(1188, 212, 8, 92);
    ctx.fillRect(1234, 212, 8, 92);
    ctx.fillRect(1211, 220, 7, 84);
    // Cross braces
    ctx.strokeStyle = "#163348";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1192, 238);
    ctx.lineTo(1238, 280);
    ctx.moveTo(1238, 238);
    ctx.lineTo(1192, 280);
    ctx.stroke();
    // Tank bulb
    drawRoundedRect(1176, 154, 78, 62, 18);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1182, 156);
    ctx.quadraticCurveTo(1215, 134, 1248, 156);
    ctx.closePath();
    ctx.fill();
    // Highlight stripe on distant water tower
    ctx.fillStyle = "rgba(75, 224, 245, 0.28)";
    ctx.fillRect(1176, 178, 78, 8);
    ctx.restore();

    // Distant overhead gantry beam behind tanks
    ctx.strokeStyle = "rgba(130, 176, 198, 0.14)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(70, 265);
    ctx.lineTo(1210, 265);
    ctx.stroke();
  }

  function drawFacilityDeck() {
    // Concrete deck base
    ctx.fillStyle = PALETTE.deckTop;
    ctx.fillRect(0, WORLD.GROUND_Y, WORLD.WIDTH, 30);

    // Hazard safety edge strip
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, WORLD.GROUND_Y + 26, WORLD.WIDTH, 10);
    ctx.clip();
    ctx.fillStyle = PALETTE.safetyDark;
    ctx.fillRect(0, WORLD.GROUND_Y + 26, WORLD.WIDTH, 10);
    ctx.fillStyle = PALETTE.safetyYellow;
    for (let x = -20; x < WORLD.WIDTH + 40; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD.GROUND_Y + 36);
      ctx.lineTo(x + 12, WORLD.GROUND_Y + 26);
      ctx.lineTo(x + 28, WORLD.GROUND_Y + 26);
      ctx.lineTo(x + 16, WORLD.GROUND_Y + 36);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Sub-floor foundation wall
    const floorGrad = ctx.createLinearGradient(0, WORLD.GROUND_Y + 36, 0, WORLD.HEIGHT);
    floorGrad.addColorStop(0, PALETTE.deckFront);
    floorGrad.addColorStop(1, "#0d1720");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, WORLD.GROUND_Y + 36, WORLD.WIDTH, WORLD.HEIGHT - WORLD.GROUND_Y - 36);

    // Concrete vertical joints
    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 2;
    for (let x = 160; x < WORLD.WIDTH; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD.GROUND_Y + 36);
      ctx.lineTo(x, WORLD.HEIGHT);
      ctx.stroke();
    }

    // Subtle ground contact shadow beneath tanks
    ctx.fillStyle = "rgba(0, 8, 16, 0.36)";
    ctx.fillRect(62, WORLD.GROUND_Y, 1134, 10);

    // Catwalk handrail behind treatment sequence
    ctx.save();
    ctx.strokeStyle = "rgba(154, 186, 204, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, 294);
    ctx.lineTo(1234, 294);
    ctx.moveTo(46, 304);
    ctx.lineTo(1234, 304);
    for (let x = 46; x <= 1234; x += 48) {
      ctx.moveTo(x, 294);
      ctx.lineTo(x, WORLD.GROUND_Y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Piping & Animated Flow Pulses
  // ---------------------------------------------------------------------------
  function drawPipes() {
    const flowOffset = (state.worldTime * 46) % 24;

    for (let i = 0; i < PIPES.length; i++) {
      const p = PIPES[i];
      const pipeH = 22;
      const topY = p.y1 - pipeH * 0.5;
      const len = p.x2 - p.x1;

      // Outer pipe shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(p.x1, topY + pipeH, len, 5);

      // Metallic pipe housing
      ctx.fillStyle = PALETTE.pipeFlange;
      ctx.fillRect(p.x1, topY, len, pipeH);

      // Translucent water stream inside sight-glass pipe
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x1, topY + 4, len, pipeH - 8);

      // Animated moving flow chevrons inside pipe
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x1, topY + 4, len, pipeH - 8);
      ctx.clip();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let x = p.x1 - 24 + flowOffset; x < p.x2 + 24; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x - 4, p.y1 - 4);
        ctx.lineTo(x + 2, p.y1);
        ctx.lineTo(x - 4, p.y1 + 4);
        ctx.stroke();
      }
      ctx.restore();

      // Top glass specular stripe
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fillRect(p.x1, topY + 2, len, 2);

      // Bolted end flanges
      drawFlange(p.x1 + 3, p.y1, pipeH + 8);
      drawFlange(p.x2 - 3, p.y1, pipeH + 8);
    }

    // Small spinning booster pump impellers between key stages
    drawInlinePump(261, 404, 15, state.worldTime * 5.2);
    drawInlinePump(972, 416, 15, state.worldTime * 6.4);
  }

  function drawFlange(cx, cy, height) {
    ctx.fillStyle = PALETTE.steelMid;
    drawRoundedRect(cx - 4, cy - height * 0.5, 8, height, 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.steelDark;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawInlinePump(cx, cy, r, angle) {
    ctx.save();
    ctx.translate(cx, cy);

    // Outer casing
    ctx.fillStyle = PALETTE.steelDark;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner aqua chamber
    ctx.fillStyle = "#164e64";
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();

    // Spinning impeller blades
    ctx.rotate(angle);
    ctx.strokeStyle = "#88f2ff";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r - 4, 0);
      ctx.stroke();
    }

    // Center hub
    ctx.fillStyle = PALETTE.textBright;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Individual Treatment Stage Renderers
  // ---------------------------------------------------------------------------
  function drawTankShell(stage, isHighlighted) {
    const { x, y, w, h } = stage;

    // Selection/Hover ambient halo
    if (isHighlighted) {
      ctx.save();
      ctx.shadowColor = PALETTE.accentCyan;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = "rgba(52, 210, 235, 0.85)";
      ctx.lineWidth = 3;
      drawRoundedRect(x - 6, y - 6, w + 12, h + 12, 12);
      ctx.stroke();
      ctx.restore();
    }

    // Outer concrete/steel shell
    const wallGrad = ctx.createLinearGradient(x, y, x + w, y);
    wallGrad.addColorStop(0, PALETTE.concreteLight);
    wallGrad.addColorStop(0.12, PALETTE.concreteMid);
    wallGrad.addColorStop(0.88, PALETTE.concreteMid);
    wallGrad.addColorStop(1, PALETTE.concreteDark);

    ctx.fillStyle = wallGrad;
    drawRoundedRect(x, y, w, h, 8);
    ctx.fill();

    // Rim cap
    ctx.fillStyle = PALETTE.steelLight;
    drawRoundedRect(x - 4, y - 8, w + 8, 12, 4);
    ctx.fill();

    // Cutaway glass viewing interior
    const innerX = x + 10;
    const innerY = y + 14;
    const innerW = w - 20;
    const innerH = h - 24;
    ctx.fillStyle = "#0e2230";
    drawRoundedRect(innerX, innerY, innerW, innerH, 4);
    ctx.fill();

    return { innerX, innerY, innerW, innerH };
  }

  function drawWaterBody(ix, iy, iw, ih, waterTopOffset, topColor, deepColor, waveAmp, waveFreq) {
    const surfaceY = iy + waterTopOffset;
    const t = state.worldTime;

    ctx.save();
    drawRoundedRect(ix, iy, iw, ih, 4);
    ctx.clip();

    const waterGrad = ctx.createLinearGradient(0, surfaceY, 0, iy + ih);
    waterGrad.addColorStop(0, topColor);
    waterGrad.addColorStop(1, deepColor);
    ctx.fillStyle = waterGrad;

    ctx.beginPath();
    ctx.moveTo(ix, iy + ih);
    ctx.lineTo(ix, surfaceY);
    for (let dx = 0; dx <= iw; dx += 8) {
      const wy = surfaceY + Math.sin(dx * waveFreq + t * 2.8) * waveAmp;
      ctx.lineTo(ix + dx, wy);
    }
    ctx.lineTo(ix + iw, iy + ih);
    ctx.closePath();
    ctx.fill();

    // Crisp bright meniscus / surface sheen
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let dx = 0; dx <= iw; dx += 8) {
      const wy = surfaceY + Math.sin(dx * waveFreq + t * 2.8) * waveAmp;
      if (dx === 0) {
        ctx.moveTo(ix + dx, wy);
      } else {
        ctx.lineTo(ix + dx, wy);
      }
    }
    ctx.stroke();

    ctx.restore();
    return surfaceY;
  }

  function drawStageLabelPlate(stage, isHighlighted) {
    const cx = stage.x + stage.w * 0.5;
    const plateY = stage.id === "clarifier" ? stage.y - 46 : stage.y - 38;
    const plateW = Math.max(122, stage.w - 16);

    ctx.save();
    ctx.fillStyle = isHighlighted ? "rgba(18, 56, 78, 0.96)" : "rgba(12, 29, 43, 0.88)";
    ctx.strokeStyle = isHighlighted ? PALETTE.accentCyan : "rgba(116, 200, 224, 0.3)";
    ctx.lineWidth = isHighlighted ? 1.8 : 1;
    drawRoundedRect(cx - plateW * 0.5, plateY, plateW, 24, 6);
    ctx.fill();
    ctx.stroke();

    // Status LED dot
    ctx.fillStyle = PALETTE.okGreen;
    ctx.beginPath();
    ctx.arc(cx - plateW * 0.5 + 12, plateY + 12, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Stage number + name
    ctx.font = "700 11px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isHighlighted ? "#ffffff" : PALETTE.textBright;
    ctx.fillText(stage.code + "  " + stage.shortLabel, cx + 6, plateY + 12.5);
    ctx.restore();
  }

  function drawGlassHighlight(ix, iy, iw, ih) {
    ctx.save();
    drawRoundedRect(ix, iy, iw, ih, 4);
    ctx.clip();

    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.beginPath();
    ctx.moveTo(ix + iw * 0.06, iy);
    ctx.lineTo(ix + iw * 0.24, iy);
    ctx.lineTo(ix + iw * 0.08, iy + ih);
    ctx.lineTo(ix - iw * 0.1, iy + ih);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(170, 232, 250, 0.22)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1, 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawStageIntake(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(
      inner.innerX,
      inner.innerY,
      inner.innerW,
      inner.innerH,
      28,
      stage.waterColorTop,
      stage.waterColorDeep,
      3.0,
      0.06
    );

    // Coarse bar screen grating
    ctx.save();
    ctx.strokeStyle = "#8aa2b0";
    ctx.lineWidth = 3;
    const screenX = inner.innerX + 26;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(screenX + i * 7, inner.innerY + 8);
      ctx.lineTo(screenX + i * 7 - 8, inner.innerY + inner.innerH - 8);
      ctx.stroke();
    }

    // Floating suspended raw particles
    ctx.fillStyle = "rgba(182, 165, 118, 0.72)";
    for (let i = 0; i < state.particles.debris.length; i++) {
      const p = state.particles.debris[i];
      const py = p.y + Math.sin(p.bobPhase) * 3;
      ctx.beginPath();
      ctx.arc(p.x, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageAeration(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    const surfaceY = drawWaterBody(
      inner.innerX,
      inner.innerY,
      inner.innerW,
      inner.innerH,
      24,
      stage.waterColorTop,
      stage.waterColorDeep,
      3.6,
      0.075
    );

    ctx.save();
    // Bottom air diffuser manifold pipes
    ctx.fillStyle = "#2b4250";
    ctx.fillRect(inner.innerX + 12, inner.innerY + inner.innerH - 14, inner.innerW - 24, 8);
    for (let dx = 22; dx <= inner.innerW - 22; dx += 22) {
      ctx.fillStyle = "#5ee3f7";
      ctx.beginPath();
      ctx.arc(inner.innerX + dx, inner.innerY + inner.innerH - 14, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising aeration bubbles
    for (let i = 0; i < state.particles.bubbles.length; i++) {
      const b = state.particles.bubbles[i];
      const bx = b.x + Math.sin(b.wobble) * b.wobbleAmp;
      ctx.strokeStyle = "rgba(220, 252, 255, 0.72)";
      ctx.fillStyle = "rgba(200, 248, 255, 0.22)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Oxygenation surface foam bubbles
    ctx.fillStyle = "rgba(228, 252, 255, 0.48)";
    for (let x = inner.innerX + 12; x < inner.innerX + inner.innerW - 10; x += 16) {
      const ry = Math.sin(x * 0.2 + state.worldTime * 3.5) * 2;
      ctx.beginPath();
      ctx.ellipse(x, surfaceY + 2 + ry, 6.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageClarifier(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(
      inner.innerX,
      inner.innerY,
      inner.innerW,
      inner.innerH,
      20,
      stage.waterColorTop,
      stage.waterColorDeep,
      2.0,
      0.045
    );

    const cx = inner.innerX + inner.innerW * 0.5;
    const bottomY = inner.innerY + inner.innerH;

    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    // Settled silt/floc blanket near bottom
    const sludgeGrad = ctx.createLinearGradient(0, bottomY - 38, 0, bottomY);
    sludgeGrad.addColorStop(0, "rgba(42, 78, 72, 0)");
    sludgeGrad.addColorStop(0.55, "rgba(48, 72, 58, 0.55)");
    sludgeGrad.addColorStop(1, "rgba(38, 56, 44, 0.92)");
    ctx.fillStyle = sludgeGrad;
    ctx.fillRect(inner.innerX, bottomY - 38, inner.innerW, 38);

    // Central feed well cylinder
    ctx.fillStyle = "rgba(34, 62, 78, 0.85)";
    ctx.fillRect(cx - 18, inner.innerY + 12, 36, 72);
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 18, inner.innerY + 12, 36, 72);

    // Rotating scraper rake shaft & horizontal arms
    ctx.fillStyle = PALETTE.steelLight;
    ctx.fillRect(cx - 3, inner.innerY, 6, inner.innerH - 8);

    const rakeSweep = Math.sin(state.worldTime * 0.65) * 14;
    ctx.strokeStyle = "#b5cad6";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 72 + rakeSweep * 0.25, bottomY - 14);
    ctx.lineTo(cx + 72 + rakeSweep * 0.25, bottomY - 14);
    ctx.stroke();

    // Angled scraper paddles
    ctx.lineWidth = 2.5;
    for (let px = -62; px <= 62; px += 24) {
      const bx = cx + px + rakeSweep * 0.25;
      ctx.beginPath();
      ctx.moveTo(bx, bottomY - 14);
      ctx.lineTo(bx - 6, bottomY - 3);
      ctx.stroke();
    }

    // Overflow weir notches along top edges
    ctx.fillStyle = "rgba(180, 240, 255, 0.35)";
    ctx.fillRect(inner.innerX, inner.innerY + 16, inner.innerW, 3);
    ctx.restore();

    // Overhead bridge motor dome
    ctx.fillStyle = PALETTE.steelMid;
    drawRoundedRect(cx - 22, stage.y - 16, 44, 12, 4);
    ctx.fill();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageFilter(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(
      inner.innerX,
      inner.innerY,
      inner.innerW,
      inner.innerH,
      20,
      stage.waterColorTop,
      stage.waterColorDeep,
      1.8,
      0.05
    );

    const bottomY = inner.innerY + inner.innerH;
    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    // Layer 1: Anthracite / Activated Carbon Bed
    ctx.fillStyle = "#263640";
    ctx.fillRect(inner.innerX, bottomY - 96, inner.innerW, 32);
    ctx.fillStyle = "rgba(120, 155, 175, 0.26)";
    for (let x = inner.innerX + 8; x < inner.innerX + inner.innerW; x += 14) {
      ctx.fillRect(x, bottomY - 90 + ((x * 3) % 18), 3, 2);
    }

    // Layer 2: Fine Silica Sand Bed
    ctx.fillStyle = "#bfa87c";
    ctx.fillRect(inner.innerX, bottomY - 64, inner.innerW, 34);
    ctx.fillStyle = "rgba(255, 244, 210, 0.35)";
    for (let x = inner.innerX + 6; x < inner.innerX + inner.innerW; x += 11) {
      ctx.fillRect(x, bottomY - 58 + ((x * 5) % 20), 2, 2);
    }

    // Layer 3: Coarse Gravel Underdrain
    ctx.fillStyle = "#5c6870";
    ctx.fillRect(inner.innerX, bottomY - 30, inner.innerW, 30);
    ctx.fillStyle = "#85949e";
    for (let i = 0; i < 20; i++) {
      const gx = inner.innerX + 10 + ((i * 19) % (inner.innerW - 20));
      const gy = bottomY - 22 + ((i * 7) % 16);
      ctx.beginPath();
      ctx.arc(gx, gy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle downward percolating water streaks
    const dropOffset = (state.worldTime * 34) % 92;
    ctx.strokeStyle = "rgba(130, 242, 255, 0.5)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const sx = inner.innerX + 20 + i * 24;
      const sy = inner.innerY + 30 + ((dropOffset + i * 19) % 92);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 10);
      ctx.stroke();
    }

    // Clean layer micro-labels
    ctx.font = "700 9px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(235, 248, 252, 0.85)";
    ctx.fillText("CARBON", inner.innerX + inner.innerW - 6, bottomY - 78);
    ctx.fillStyle = "#2b2517";
    ctx.fillText("SAND", inner.innerX + inner.innerW - 6, bottomY - 45);
    ctx.fillStyle = "rgba(235, 248, 252, 0.9)";
    ctx.fillText("GRAVEL", inner.innerX + inner.innerW - 6, bottomY - 12);
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageClearwell(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(
      inner.innerX,
      inner.innerY,
      inner.innerW,
      inner.innerH,
      20,
      stage.waterColorTop,
      stage.waterColorDeep,
      1.6,
      0.042
    );

    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    // Glowing vertical UV-C sterilization lamps
    const lampPulse = 0.7 + Math.sin(state.worldTime * 3.8) * 0.22;
    for (let i = 0; i < 3; i++) {
      const lx = inner.innerX + 38 + i * 40;
      const ly = inner.innerY + 28;
      const lh = inner.innerH - 46;

      // Ambient UV glow aura
      const aura = ctx.createLinearGradient(lx - 18, 0, lx + 18, 0);
      aura.addColorStop(0, "rgba(140, 158, 255, 0)");
      aura.addColorStop(0.5, "rgba(170, 200, 255, " + (0.34 * lampPulse).toFixed(3) + ")");
      aura.addColorStop(1, "rgba(140, 158, 255, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(lx - 18, ly, 36, lh);

      // Lamp tube core
      ctx.fillStyle = "rgba(225, 240, 255, " + (0.78 + 0.18 * lampPulse).toFixed(3) + ")";
      drawRoundedRect(lx - 3.5, ly, 7, lh, 3.5);
      ctx.fill();
    }

    // Pure water sparkle glints
    for (let i = 0; i < state.particles.sparkles.length; i++) {
      const sp = state.particles.sparkles[i];
      const alpha = Math.max(0, Math.sin(sp.phase)) * 0.9;
      if (alpha > 0.08) {
        ctx.strokeStyle = "rgba(255, 255, 255, " + alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.6;
        const r = sp.size * (0.6 + alpha * 0.6);
        ctx.beginPath();
        ctx.moveTo(sp.x - r, sp.y);
        ctx.lineTo(sp.x + r, sp.y);
        ctx.moveTo(sp.x, sp.y - r);
        ctx.lineTo(sp.x, sp.y + r);
        ctx.stroke();
      }
    }
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawAllStages() {
    for (let i = 0; i < STAGES.length; i++) {
      const stage = STAGES[i];
      const isHighlighted =
        state.mode === "running" &&
        (state.hoveredStageId === stage.id || state.selectedStageId === stage.id);

      switch (stage.id) {
        case "intake":
          drawStageIntake(stage, isHighlighted);
          break;
        case "aeration":
          drawStageAeration(stage, isHighlighted);
          break;
        case "clarifier":
          drawStageClarifier(stage, isHighlighted);
          break;
        case "filter":
          drawStageFilter(stage, isHighlighted);
          break;
        case "clearwell":
          drawStageClearwell(stage, isHighlighted);
          break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Analog Control Deck Gauges & Stage Inspection Console (Lower Deck)
  // ---------------------------------------------------------------------------
  function drawGauge(cx, cy, radius, ratio, label, valueText, color) {
    ctx.save();
    ctx.translate(cx, cy);

    // Bezel
    ctx.fillStyle = "#10202e";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(118, 204, 228, 0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Arc track
    const startAngle = Math.PI * 0.78;
    const endAngle = Math.PI * 2.22;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, radius - 9, startAngle, endAngle);
    ctx.stroke();

    // Active arc value
    const clamped = Math.max(0, Math.min(1, ratio));
    const valAngle = startAngle + (endAngle - startAngle) * clamped;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 9, startAngle, valAngle);
    ctx.stroke();

    // Needle
    ctx.save();
    ctx.rotate(valAngle);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(radius - 13, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Readout
    ctx.font = "700 12px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "center";
    ctx.fillText(valueText, 0, radius * 0.45);

    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText(label, 0, radius + 14);
    ctx.restore();
  }

  function drawControlDeckPanel() {
    const panelY = 556;
    const panelH = 140;

    // Main lower console frame
    ctx.fillStyle = "rgba(10, 22, 33, 0.88)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.24)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(46, panelY, WORLD.WIDTH - 92, panelH, 14);
    ctx.fill();
    ctx.stroke();

    // Left: 3 analog plant telemetry gauges
    drawGauge(
      140,
      panelY + 60,
      40,
      (state.metrics.flowRate - 300) / 250,
      "FLOW (L/s)",
      Math.round(state.metrics.flowRate) + "",
      PALETTE.accentCyan
    );
    drawGauge(
      250,
      panelY + 60,
      40,
      state.metrics.pressure / 5,
      "PRESSURE",
      state.metrics.pressure.toFixed(1) + "b",
      PALETTE.okGreen
    );
    drawGauge(
      360,
      panelY + 60,
      40,
      (state.metrics.purity - 98) / 2,
      "PURITY",
      state.metrics.purity.toFixed(1) + "%",
      "#7befff"
    );

    // Divider
    ctx.strokeStyle = "rgba(110, 206, 232, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(432, panelY + 20);
    ctx.lineTo(432, panelY + panelH - 20);
    ctx.stroke();

    // Middle: Selected / Hovered Stage Inspection Info
    const focusId = state.hoveredStageId || state.selectedStageId || "intake";
    const stage = STAGES.find((s) => s.id === focusId) || STAGES[0];

    ctx.textAlign = "left";
    ctx.font = "700 11px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.accentCyan;
    ctx.fillText("STAGE " + stage.code + "  •  " + stage.status, 462, panelY + 34);

    ctx.font = "700 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(stage.name, 462, panelY + 64);

    ctx.font = "400 13.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#b4d2e0";
    ctx.fillText(stage.summary, 462, panelY + 92);

    ctx.font = "600 11px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText("CLICK ANY TREATMENT BASIN ABOVE TO INSPECT", 462, panelY + 118);

    // Divider
    ctx.strokeStyle = "rgba(110, 206, 232, 0.16)";
    ctx.beginPath();
    ctx.moveTo(1008, panelY + 20);
    ctx.lineTo(1008, panelY + panelH - 20);
    ctx.stroke();

    // Right: Shift Timer & Primary Stage Metric
    ctx.textAlign = "center";
    ctx.font = "600 10.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText(stage.metricLabel, 1122, panelY + 34);

    ctx.font = "700 22px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.okGreen;
    ctx.fillText(stage.baseMetric, 1122, panelY + 62);

    ctx.font = "600 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText("SHIFT TIME", 1122, panelY + 94);

    ctx.font = "700 17px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(formatTimer(state.shiftTime), 1122, panelY + 118);
  }

  function drawPipeEndMarkers() {
    ctx.save();
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(176, 224, 238, 0.72)";
    ctx.fillText("RAW INTAKE →", 12, 408);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(128, 244, 255, 0.85)";
    ctx.fillText("→ CITY SUPPLY", WORLD.WIDTH - 12, 400);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Main Render Frame
  // ---------------------------------------------------------------------------
  function render() {
    drawFullBleedBackdrop();

    ctx.save();
    ctx.setTransform(
      view.dpr * view.scale,
      0,
      0,
      view.dpr * view.scale,
      view.dpr * view.offsetX,
      view.dpr * view.offsetY
    );

    // Clip cleanly to virtual viewport bounds
    ctx.beginPath();
    ctx.rect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    ctx.clip();

    drawSkyAndHorizon();
    drawFacilityDeck();
    drawPipes();
    drawPipeEndMarkers();
    drawAllStages();
    drawControlDeckPanel();

    // Subtle facility frame border
    ctx.strokeStyle = "rgba(110, 210, 235, 0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, WORLD.WIDTH - 2, WORLD.HEIGHT - 2);

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Game Loop
  // ---------------------------------------------------------------------------
  function frame(timestamp) {
    if (!state.lastTimestamp) {
      state.lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - state.lastTimestamp) / 1000;
    state.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), WORLD.MAX_DT);

    update(dt);
    render();

    state.frameId = window.requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Input & Event Wiring
  // ---------------------------------------------------------------------------
  function bindEvents() {
    ui.startBtn.addEventListener("click", startGame);
    ui.pauseBtn.addEventListener("click", togglePause);
    ui.resumeBtn.addEventListener("click", () => setMode("running"));
    ui.titleBtn.addEventListener("click", () => setMode("title"));
    ui.pauseTitleBtn.addEventListener("click", () => setMode("title"));

    window.addEventListener("resize", resizeCanvas);
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      const ro = new ResizeObserver(resizeCanvas);
      ro.observe(canvas.parentElement);
    }

    canvas.addEventListener("pointermove", (e) => {
      if (state.mode !== "running") {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      state.pointerWorldX = pt.x;
      state.pointerWorldY = pt.y;
      const hit = hitTestStage(pt.x, pt.y);
      state.hoveredStageId = hit;
      canvas.classList.toggle("is-interactive", hit !== null);
    });

    canvas.addEventListener("pointerleave", () => {
      state.hoveredStageId = null;
      canvas.classList.remove("is-interactive");
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (state.mode !== "running") {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      const hit = hitTestStage(pt.x, pt.y);
      if (hit) {
        state.selectedStageId = hit;
      }
    });

    window.addEventListener("keydown", (e) => {
      const targetTag = e.target && e.target.tagName;
      if (targetTag === "BUTTON" && (e.code === "Enter" || e.code === "Space")) {
        return;
      }

      if (state.mode === "title") {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          startGame();
        }
      } else if (state.mode === "running") {
        if (e.code === "KeyP" || e.code === "Space") {
          e.preventDefault();
          setMode("paused");
        } else if (e.code === "Escape") {
          e.preventDefault();
          setMode("title");
        }
      } else if (state.mode === "paused") {
        if (e.code === "KeyP" || e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          setMode("running");
        } else if (e.code === "Escape") {
          e.preventDefault();
          setMode("title");
        }
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Bootstrap
  // ---------------------------------------------------------------------------
  function init() {
    initParticles();
    resizeCanvas();
    bindEvents();
    setMode("title");
    state.lastTimestamp = 0;
    state.frameId = window.requestAnimationFrame(frame);
  }

  init();
})();
