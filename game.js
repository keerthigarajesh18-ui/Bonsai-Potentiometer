/**
 * AquaWorks — Water Treatment Facility (Phase 02)
 * Organized game states, clearly named simulation variables, and reusable
 * update/draw functions built cleanly on top of the Phase 01 canvas engine.
 *
 * Game States:
 *  - GAME_STATES.TITLE
 *  - GAME_STATES.PLAYING
 *  - GAME_STATES.PAUSED
 *  - GAME_STATES.LEVEL_COMPLETE
 *  - GAME_STATES.WIN
 *  - GAME_STATES.LOSE
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Game States & Virtual Canvas Configuration
  // ---------------------------------------------------------------------------
  const GAME_STATES = {
    TITLE: "title",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    WIN: "win",
    LOSE: "lose",
  };

  const WORLD = {
    WIDTH: 1280,
    HEIGHT: 720,
    GROUND_Y: 500,
    MAX_DT: 0.05,
    MAX_DPR: 2.5,
  };

  const PALETTE = {
    skyTop: "#122b40",
    skyMid: "#1e445e",
    skyHorizon: "#386f87",
    distantPlant: "#18374d",
    cloudTint: "rgba(182, 224, 240, 0.12)",

    deckTop: "#2b3e4c",
    deckFront: "#1c2a35",
    safetyYellow: "#f0b938",
    safetyDark: "#212a30",
    steelLight: "#98b1c0",
    steelMid: "#627b8c",
    steelDark: "#364a58",
    concreteLight: "#7e929f",
    concreteMid: "#5b6f7c",
    concreteDark: "#3b4c57",
    pipeFlange: "#2c3d48",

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

    textBright: "#edf8fc",
    textSoft: "#a6c5d4",
    textDim: "#6f92a6",
    okGreen: "#38d39f",
    warnAmber: "#f5b942",
    alertRed: "#f26464",
    accentCyan: "#34d2eb",
    goldWin: "#ffd166",
  };

  // ---------------------------------------------------------------------------
  // 2. Clearly Named Level Settings
  // ---------------------------------------------------------------------------
  const LEVEL_SETTINGS = [
    {
      levelNumber: 1,
      name: "Morning Intake",
      description: "Steady river flow with standard treatment demand.",
      durationSeconds: 45,
      targetWaterDelivered: 1200,
      targetPurity: 97.5,
      startingWaterLevel: 68,
      minSafeWaterLevel: 20,
      maxSafeWaterLevel: 98,
      intakeFlowRate: 42,
      chemicalBudget: 100,
      chemicalBurnRate: 1.55,
      stageEfficiencyDecay: 0.25,
      scoreMultiplier: 1.0,
    },
    {
      levelNumber: 2,
      name: "Peak Demand",
      description: "Higher municipal draw and tighter chemical reserves.",
      durationSeconds: 50,
      targetWaterDelivered: 1800,
      targetPurity: 98.2,
      startingWaterLevel: 64,
      minSafeWaterLevel: 22,
      maxSafeWaterLevel: 97,
      intakeFlowRate: 52,
      chemicalBudget: 95,
      chemicalBurnRate: 1.85,
      stageEfficiencyDecay: 0.4,
      scoreMultiplier: 1.25,
    },
    {
      levelNumber: 3,
      name: "Storm Runoff",
      description: "Heavy turbidity surge requiring optimal facility balance.",
      durationSeconds: 55,
      targetWaterDelivered: 2400,
      targetPurity: 98.8,
      startingWaterLevel: 62,
      minSafeWaterLevel: 25,
      maxSafeWaterLevel: 96,
      intakeFlowRate: 60,
      chemicalBudget: 90,
      chemicalBurnRate: 2.05,
      stageEfficiencyDecay: 0.55,
      scoreMultiplier: 1.5,
    },
  ];

  // Static stage blueprints used to build/reset live treatmentStages
  const STAGE_TEMPLATES = [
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

  const PIPES = [
    { x1: 0, y1: 428, x2: 78, y2: 428, color: "#4d7866" },
    { x1: 236, y1: 404, x2: 286, y2: 404, color: "#3d948d" },
    { x1: 462, y1: 392, x2: 514, y2: 392, color: "#2ab4cb" },
    { x1: 718, y1: 382, x2: 770, y2: 382, color: "#39cde6" },
    { x1: 946, y1: 416, x2: 998, y2: 416, color: "#52e2f7" },
    { x1: 1176, y1: 420, x2: 1280, y2: 420, color: "#79f2ff" },
  ];

  // ---------------------------------------------------------------------------
  // 3. Clearly Named Game Variables
  // ---------------------------------------------------------------------------
  let gameState = GAME_STATES.TITLE;
  let currentLevelIndex = 0;
  let currentLevel = LEVEL_SETTINGS[0];

  // Overall facility water level (0–100%)
  let waterLevel = 68;

  // Live array of treatment stage objects (populated by createTreatmentStages)
  let treatmentStages = [];

  // Chemical tracking for the current level and full campaign
  const chemicalUsage = {
    budget: 100,
    reserve: 100,
    usedThisLevel: 0,
    totalUsed: 0,
    doseRate: 1.55,
    coagulantRatio: 0.45,
    chlorineRatio: 0.55,
    status: "OPTIMAL",
  };

  // Score & delivery tracking
  const score = {
    levelScore: 0,
    totalScore: 0,
    bestScore: 0,
    cleanWaterDelivered: 0,
    totalWaterDelivered: 0,
    currentPurity: 99.6,
    avgPuritySamples: 0,
    avgPuritySum: 0,
  };

  // All simulation timers in one place
  const timers = {
    worldTime: 0,
    stateTimer: 0,
    shiftElapsed: 0,
    totalPlayTime: 0,
    levelDuration: 45,
    levelTimeRemaining: 45,
    warningPulse: 0,
  };

  // Telemetry values for live analog gauges
  const telemetry = {
    flowRate: 420,
    pressure: 3.4,
    purity: 99.6,
  };

  // UI & runtime control variables
  let flowRamp = 0.48;
  let hoveredStageId = null;
  let selectedStageId = null;
  let failReason = "";
  let frameId = null;
  let lastTimestamp = 0;

  // Reusable visual particles
  const particles = {
    bubbles: [],
    debris: [],
    sparkles: [],
    clouds: [],
  };

  // Viewport scaling transform
  const view = {
    cssWidth: 0,
    cssHeight: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  // ---------------------------------------------------------------------------
  // 4. DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    // Overlays
    titleOverlay: document.getElementById("titleOverlay"),
    hudControls: document.getElementById("hudControls"),
    pauseOverlay: document.getElementById("pauseOverlay"),
    levelCompleteOverlay: document.getElementById("levelCompleteOverlay"),
    winOverlay: document.getElementById("winOverlay"),
    loseOverlay: document.getElementById("loseOverlay"),

    // Title stats
    titleLevelCount: document.getElementById("titleLevelCount"),
    titleBestScore: document.getElementById("titleBestScore"),

    // HUD indicators
    hudStatusDot: document.getElementById("hudStatusDot"),
    hudLevelPill: document.getElementById("hudLevelPill"),
    hudModePill: document.getElementById("hudModePill"),

    // Buttons
    startBtn: document.getElementById("startBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
    restartBtn: document.getElementById("restartBtn"),
    titleBtn: document.getElementById("titleBtn"),
    resumeBtn: document.getElementById("resumeBtn"),
    pauseRestartBtn: document.getElementById("pauseRestartBtn"),
    pauseTitleBtn: document.getElementById("pauseTitleBtn"),
    previewCompleteBtn: document.getElementById("previewCompleteBtn"),
    previewWinBtn: document.getElementById("previewWinBtn"),
    previewLoseBtn: document.getElementById("previewLoseBtn"),
    nextLevelBtn: document.getElementById("nextLevelBtn"),
    completeReplayBtn: document.getElementById("completeReplayBtn"),
    completeTitleBtn: document.getElementById("completeTitleBtn"),
    winPlayAgainBtn: document.getElementById("winPlayAgainBtn"),
    winTitleBtn: document.getElementById("winTitleBtn"),
    loseRetryBtn: document.getElementById("loseRetryBtn"),
    loseTitleBtn: document.getElementById("loseTitleBtn"),

    // Level complete text fields
    completeKicker: document.getElementById("completeKicker"),
    completeSubtitle: document.getElementById("completeSubtitle"),
    completeLevelScore: document.getElementById("completeLevelScore"),
    completeTotalScore: document.getElementById("completeTotalScore"),
    completeWaterLevel: document.getElementById("completeWaterLevel"),
    completeChemUsed: document.getElementById("completeChemUsed"),
    completeDelivered: document.getElementById("completeDelivered"),
    completeTimeLeft: document.getElementById("completeTimeLeft"),

    // Win text fields
    winFinalScore: document.getElementById("winFinalScore"),
    winBestScore: document.getElementById("winBestScore"),
    winPurity: document.getElementById("winPurity"),
    winChemUsed: document.getElementById("winChemUsed"),
    winWaterDelivered: document.getElementById("winWaterDelivered"),
    winTotalTime: document.getElementById("winTotalTime"),

    // Lose text fields
    loseReason: document.getElementById("loseReason"),
    loseLevel: document.getElementById("loseLevel"),
    loseScore: document.getElementById("loseScore"),
    loseWaterLevel: document.getElementById("loseWaterLevel"),
    loseChemLeft: document.getElementById("loseChemLeft"),
    loseDelivered: document.getElementById("loseDelivered"),
    loseElapsed: document.getElementById("loseElapsed"),
  };

  // ---------------------------------------------------------------------------
  // 5. Data Builders & State Reset Helpers
  // ---------------------------------------------------------------------------
  function createTreatmentStages(startingLevel) {
    return STAGE_TEMPLATES.map((tpl, index) => ({
      id: tpl.id,
      code: tpl.code,
      name: tpl.name,
      shortLabel: tpl.shortLabel,
      summary: tpl.summary,
      x: tpl.x,
      y: tpl.y,
      w: tpl.w,
      h: tpl.h,
      metricLabel: tpl.metricLabel,
      baseMetric: tpl.baseMetric,
      status: tpl.status,
      waterColorTop: tpl.waterColorTop,
      waterColorDeep: tpl.waterColorDeep,
      // Live dynamic values
      waterLevel: clamp(startingLevel + (2 - index) * 3, 35, 92),
      efficiency: 98.5 - index * 0.3,
      load: 0.45,
      isActive: true,
    }));
  }

  function loadBestScore() {
    try {
      const saved = window.localStorage.getItem("aquaworks_best_score");
      const parsed = Number(saved);
      if (Number.isFinite(parsed) && parsed > 0) {
        score.bestScore = Math.floor(parsed);
      }
    } catch (_err) {
      // Ignore storage access errors under strict privacy modes
    }
  }

  function saveBestScore() {
    if (score.totalScore > score.bestScore) {
      score.bestScore = Math.floor(score.totalScore);
      try {
        window.localStorage.setItem("aquaworks_best_score", String(score.bestScore));
      } catch (_err) {
        // Ignore storage write errors
      }
    }
  }

  function loadLevel(levelIndex, resetCampaign) {
    currentLevelIndex = clamp(levelIndex, 0, LEVEL_SETTINGS.length - 1);
    currentLevel = LEVEL_SETTINGS[currentLevelIndex];

    if (resetCampaign) {
      score.totalScore = 0;
      score.totalWaterDelivered = 0;
      score.avgPuritySamples = 0;
      score.avgPuritySum = 0;
      chemicalUsage.totalUsed = 0;
      timers.totalPlayTime = 0;
    }

    waterLevel = currentLevel.startingWaterLevel;
    treatmentStages = createTreatmentStages(currentLevel.startingWaterLevel);

    chemicalUsage.budget = currentLevel.chemicalBudget;
    chemicalUsage.reserve = currentLevel.chemicalBudget;
    chemicalUsage.usedThisLevel = 0;
    chemicalUsage.doseRate = currentLevel.chemicalBurnRate;
    chemicalUsage.status = "OPTIMAL";

    score.levelScore = 0;
    score.cleanWaterDelivered = 0;
    score.currentPurity = 99.6;

    timers.shiftElapsed = 0;
    timers.levelDuration = currentLevel.durationSeconds;
    timers.levelTimeRemaining = currentLevel.durationSeconds;
    timers.warningPulse = 0;

    telemetry.flowRate = currentLevel.intakeFlowRate * 10;
    telemetry.pressure = 3.4;
    telemetry.purity = score.currentPurity;

    failReason = "";
    selectedStageId = "intake";
    hoveredStageId = null;

    syncHudLabels();
  }

  function initParticles() {
    const aer = STAGE_TEMPLATES[1];
    particles.bubbles = [];
    for (let i = 0; i < 42; i++) {
      particles.bubbles.push({
        x: aer.x + 18 + Math.random() * (aer.w - 36),
        y: aer.y + 42 + Math.random() * (aer.h - 62),
        r: 1.8 + Math.random() * 3.8,
        speed: 32 + Math.random() * 44,
        wobble: Math.random() * Math.PI * 2,
        wobbleAmp: 2 + Math.random() * 4,
      });
    }

    const intake = STAGE_TEMPLATES[0];
    particles.debris = [];
    for (let i = 0; i < 20; i++) {
      particles.debris.push({
        x: intake.x + 18 + Math.random() * (intake.w - 36),
        y: intake.y + 52 + Math.random() * (intake.h - 70),
        r: 1.6 + Math.random() * 2.8,
        speedX: 8 + Math.random() * 14,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    const cw = STAGE_TEMPLATES[4];
    particles.sparkles = [];
    for (let i = 0; i < 18; i++) {
      particles.sparkles.push({
        x: cw.x + 20 + Math.random() * (cw.w - 40),
        y: cw.y + 48 + Math.random() * (cw.h - 72),
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 2.2,
        size: 2.2 + Math.random() * 2.8,
      });
    }

    particles.clouds = [
      { x: 110, y: 112, w: 170, h: 32, speed: 6 },
      { x: 470, y: 84, w: 220, h: 38, speed: 4.5 },
      { x: 920, y: 122, w: 190, h: 34, speed: 5.5 },
      { x: 1190, y: 92, w: 150, h: 28, speed: 3.8 },
    ];
  }

  // ---------------------------------------------------------------------------
  // 6. State Machine Transitions & Overlay Sync
  // ---------------------------------------------------------------------------
  function hideAllOverlays() {
    ui.titleOverlay.classList.add("is-hidden");
    ui.pauseOverlay.classList.add("is-hidden");
    ui.levelCompleteOverlay.classList.add("is-hidden");
    ui.winOverlay.classList.add("is-hidden");
    ui.loseOverlay.classList.add("is-hidden");
    ui.hudControls.classList.add("is-hidden");
  }

  function syncHudLabels() {
    ui.hudLevelPill.textContent =
      "LVL " + currentLevel.levelNumber + " / " + LEVEL_SETTINGS.length;
    ui.titleLevelCount.textContent = LEVEL_SETTINGS.length + " Levels";
    ui.titleBestScore.textContent = formatNumber(score.bestScore);
  }

  function populateLevelCompleteScreen() {
    ui.completeKicker.textContent =
      "SHIFT " + currentLevel.levelNumber + " COMPLETE  •  " + currentLevel.name.toUpperCase();
    ui.completeSubtitle.textContent =
      "Delivered clean water above " + currentLevel.targetPurity.toFixed(1) + "% purity target.";
    ui.completeLevelScore.textContent = formatNumber(score.levelScore);
    ui.completeTotalScore.textContent = formatNumber(score.totalScore);
    ui.completeWaterLevel.textContent = Math.round(waterLevel) + "%";
    ui.completeChemUsed.textContent = chemicalUsage.usedThisLevel.toFixed(1) + " L";
    ui.completeDelivered.textContent = formatNumber(score.cleanWaterDelivered) + " L";
    ui.completeTimeLeft.textContent = formatTimer(timers.levelTimeRemaining);
  }

  function populateWinScreen() {
    const avgPurity =
      score.avgPuritySamples > 0
        ? score.avgPuritySum / score.avgPuritySamples
        : score.currentPurity;

    ui.winFinalScore.textContent = formatNumber(score.totalScore);
    ui.winBestScore.textContent = formatNumber(score.bestScore);
    ui.winPurity.textContent = avgPurity.toFixed(1) + "%";
    ui.winChemUsed.textContent = chemicalUsage.totalUsed.toFixed(1) + " L";
    ui.winWaterDelivered.textContent = formatNumber(score.totalWaterDelivered) + " L";
    ui.winTotalTime.textContent = formatTimer(timers.totalPlayTime);
  }

  function populateLoseScreen() {
    const chemPct =
      chemicalUsage.budget > 0
        ? (chemicalUsage.reserve / chemicalUsage.budget) * 100
        : 0;

    ui.loseReason.textContent =
      failReason || "Critical operating threshold breached before shift target was met.";
    ui.loseLevel.textContent =
      currentLevel.levelNumber + " / " + LEVEL_SETTINGS.length;
    ui.loseScore.textContent = formatNumber(score.totalScore + score.levelScore);
    ui.loseWaterLevel.textContent = Math.round(waterLevel) + "%";
    ui.loseChemLeft.textContent = Math.max(0, Math.round(chemPct)) + "%";
    ui.loseDelivered.textContent = formatNumber(score.cleanWaterDelivered) + " L";
    ui.loseElapsed.textContent = formatTimer(timers.shiftElapsed);
  }

  function setGameState(nextState) {
    gameState = nextState;
    timers.stateTimer = 0;

    hideAllOverlays();
    canvas.classList.remove("is-interactive");
    syncHudLabels();

    switch (nextState) {
      case GAME_STATES.TITLE:
        selectedStageId = null;
        hoveredStageId = null;
        ui.titleOverlay.classList.remove("is-hidden");
        break;

      case GAME_STATES.PLAYING:
        ui.hudControls.classList.remove("is-hidden");
        ui.hudStatusDot.classList.remove("status-paused", "status-alert");
        ui.hudModePill.classList.remove("is-paused");
        ui.hudModePill.textContent = "PLAYING";
        ui.pauseBtn.setAttribute("aria-pressed", "false");
        ui.pauseBtn.textContent = "Pause";
        break;

      case GAME_STATES.PAUSED:
        ui.hudControls.classList.remove("is-hidden");
        ui.pauseOverlay.classList.remove("is-hidden");
        ui.hudStatusDot.classList.add("status-paused");
        ui.hudStatusDot.classList.remove("status-alert");
        ui.hudModePill.classList.add("is-paused");
        ui.hudModePill.textContent = "PAUSED";
        ui.pauseBtn.setAttribute("aria-pressed", "true");
        ui.pauseBtn.textContent = "Resume";
        break;

      case GAME_STATES.LEVEL_COMPLETE:
        populateLevelCompleteScreen();
        ui.levelCompleteOverlay.classList.remove("is-hidden");
        break;

      case GAME_STATES.WIN:
        populateWinScreen();
        ui.winOverlay.classList.remove("is-hidden");
        break;

      case GAME_STATES.LOSE:
        populateLoseScreen();
        ui.loseOverlay.classList.remove("is-hidden");
        break;
    }
  }

  function startNewGame() {
    loadLevel(0, true);
    setGameState(GAME_STATES.PLAYING);
  }

  function startNextLevel() {
    if (currentLevelIndex + 1 < LEVEL_SETTINGS.length) {
      loadLevel(currentLevelIndex + 1, false);
      setGameState(GAME_STATES.PLAYING);
    } else {
      setGameState(GAME_STATES.WIN);
    }
  }

  function restartCurrentLevel() {
    loadLevel(currentLevelIndex, false);
    setGameState(GAME_STATES.PLAYING);
  }

  function togglePause() {
    if (gameState === GAME_STATES.PLAYING) {
      setGameState(GAME_STATES.PAUSED);
    } else if (gameState === GAME_STATES.PAUSED) {
      setGameState(GAME_STATES.PLAYING);
    }
  }

  function completeCurrentLevel(isPreview) {
    const timeBonus = Math.round(timers.levelTimeRemaining * 15 * currentLevel.scoreMultiplier);
    const chemBonus = Math.round(chemicalUsage.reserve * 8 * currentLevel.scoreMultiplier);
    score.levelScore += timeBonus + chemBonus;
    score.totalScore += score.levelScore;
    score.totalWaterDelivered += score.cleanWaterDelivered;
    chemicalUsage.totalUsed += chemicalUsage.usedThisLevel;
    if (!isPreview) {
      saveBestScore();
    }

    if (currentLevelIndex + 1 >= LEVEL_SETTINGS.length) {
      setGameState(GAME_STATES.WIN);
    } else {
      setGameState(GAME_STATES.LEVEL_COMPLETE);
    }
  }

  function failCurrentLevel(reasonText) {
    failReason = reasonText;
    setGameState(GAME_STATES.LOSE);
  }

  // ---------------------------------------------------------------------------
  // 7. Reusable Update Functions
  // ---------------------------------------------------------------------------
  function update(dt) {
    timers.stateTimer += dt;

    if (gameState === GAME_STATES.PAUSED) {
      return;
    }

    const targetRamp = gameState === GAME_STATES.PLAYING ? 1.0 : 0.42;
    flowRamp += (targetRamp - flowRamp) * Math.min(1, dt * 3.0);

    const animDt = dt * flowRamp;
    timers.worldTime += animDt;

    updateParticles(dt, animDt);
    updateAmbientTelemetry();

    if (gameState === GAME_STATES.PLAYING) {
      updateTimers(dt);
      updateTreatmentStages(dt);
      updateChemicalUsage(dt);
      updateWaterLevelAndScore(dt);
      checkLevelConditions();
    }
  }

  function updateTimers(dt) {
    timers.shiftElapsed += dt;
    timers.totalPlayTime += dt;
    timers.levelTimeRemaining = Math.max(0, timers.levelTimeRemaining - dt);
    timers.warningPulse += dt * 4.2;
  }

  function updateParticles(dt, animDt) {
    // Distant clouds
    for (let i = 0; i < particles.clouds.length; i++) {
      const c = particles.clouds[i];
      c.x += c.speed * animDt;
      if (c.x - c.w * 0.5 > WORLD.WIDTH + 80) {
        c.x = -c.w * 0.6;
      }
    }

    // Aeration bubbles
    const aer = treatmentStages[1] || STAGE_TEMPLATES[1];
    const aerFill = (aer.waterLevel !== undefined ? aer.waterLevel : 70) / 100;
    const aerSurfaceY = aer.y + 14 + (aer.h - 24) * (1 - aerFill);
    const aerBottomY = aer.y + aer.h - 20;
    for (let i = 0; i < particles.bubbles.length; i++) {
      const b = particles.bubbles[i];
      b.y -= b.speed * animDt;
      b.wobble += dt * 3.2;
      if (b.y < aerSurfaceY) {
        b.y = aerBottomY;
        b.x = aer.x + 18 + Math.random() * (aer.w - 36);
      }
    }

    // Intake debris
    const intake = treatmentStages[0] || STAGE_TEMPLATES[0];
    for (let i = 0; i < particles.debris.length; i++) {
      const p = particles.debris[i];
      p.x += p.speedX * animDt;
      p.bobPhase += dt * 2.1;
      if (p.x > intake.x + intake.w - 22) {
        p.x = intake.x + 16;
        p.y = intake.y + 52 + Math.random() * (intake.h - 70);
      }
    }

    // Clearwell sparkles
    for (let i = 0; i < particles.sparkles.length; i++) {
      particles.sparkles[i].phase += particles.sparkles[i].speed * dt;
    }
  }

  function updateTreatmentStages(dt) {
    let efficiencySum = 0;
    const wave = Math.sin(timers.worldTime * 0.8);

    for (let i = 0; i < treatmentStages.length; i++) {
      const stage = treatmentStages[i];
      // Slight gentle efficiency wear across active shift (kept well above failure unless neglected)
      const drift = Math.sin(timers.worldTime * 0.55 + i * 1.3) * 0.25;
      stage.efficiency = clamp(
        stage.efficiency - currentLevel.stageEfficiencyDecay * 0.14 * dt + drift * dt * 0.5,
        72,
        99.9
      );

      // Gentle stage-by-stage water level propagation around global waterLevel
      const stageTarget = clamp(waterLevel + (2 - i) * 2.2 + wave * 1.8, 12, 97);
      stage.waterLevel += (stageTarget - stage.waterLevel) * Math.min(1, dt * 2.2);
      stage.load = clamp(0.4 + currentLevel.intakeFlowRate / 120, 0.25, 0.95);

      if (stage.efficiency >= 92) {
        stage.status = STAGE_TEMPLATES[i].status;
      } else if (stage.efficiency >= 82) {
        stage.status = "MONITOR";
      } else {
        stage.status = "SERVICE SOON";
      }

      efficiencySum += stage.efficiency;
    }

    const avgEff = efficiencySum / treatmentStages.length;
    const chemFactor = chemicalUsage.reserve > 10 ? 1.0 : 0.94;
    score.currentPurity = clamp((avgEff * 1.01) * chemFactor, 88, 99.9);
    score.avgPuritySum += score.currentPurity;
    score.avgPuritySamples += 1;
  }

  function updateChemicalUsage(dt) {
    const consumed = chemicalUsage.doseRate * dt;
    chemicalUsage.usedThisLevel += consumed;
    chemicalUsage.reserve = Math.max(0, chemicalUsage.reserve - consumed);

    const pct = (chemicalUsage.reserve / chemicalUsage.budget) * 100;
    if (pct > 45) {
      chemicalUsage.status = "OPTIMAL";
    } else if (pct > 20) {
      chemicalUsage.status = "LOW";
    } else {
      chemicalUsage.status = "CRITICAL";
    }
  }

  function updateWaterLevelAndScore(dt) {
    // Subtle oscillation simulating incoming river surge vs municipal outflow
    const balanceWave = Math.sin(timers.shiftElapsed * 0.45) * 1.4;
    waterLevel = clamp(waterLevel + balanceWave * dt, 0, 100);

    // Accumulate treated water delivery & score
    const deliveredThisFrame = currentLevel.intakeFlowRate * (score.currentPurity / 100) * dt;
    score.cleanWaterDelivered += deliveredThisFrame;
    score.levelScore += Math.round(deliveredThisFrame * 2.2 * currentLevel.scoreMultiplier);
  }

  function updateAmbientTelemetry() {
    const t = timers.worldTime;
    telemetry.flowRate =
      currentLevel.intakeFlowRate * 10 + Math.sin(t * 0.9) * 14 + Math.cos(t * 0.37) * 6;
    telemetry.pressure = 3.4 + Math.sin(t * 1.4 + 0.5) * 0.12;
    telemetry.purity = score.currentPurity;
  }

  function checkLevelConditions() {
    // Win / Level Complete trigger: delivery target achieved
    if (score.cleanWaterDelivered >= currentLevel.targetWaterDelivered) {
      completeCurrentLevel();
      return;
    }

    // Lose triggers
    if (waterLevel < currentLevel.minSafeWaterLevel) {
      failCurrentLevel("Main facility water level dropped below the safe intake threshold.");
      return;
    }
    if (waterLevel > currentLevel.maxSafeWaterLevel) {
      failCurrentLevel("Basin water level exceeded safe overflow capacity.");
      return;
    }
    if (chemicalUsage.reserve <= 0) {
      failCurrentLevel("Treatment chemical reserves were exhausted before shift completion.");
      return;
    }
    if (timers.levelTimeRemaining <= 0) {
      failCurrentLevel(
        "Shift timer expired with " +
          formatNumber(score.cleanWaterDelivered) +
          " / " +
          formatNumber(currentLevel.targetWaterDelivered) +
          " L delivered."
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Reusable Geometry & Formatting Helpers
  // ---------------------------------------------------------------------------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatNumber(value) {
    return Math.round(value).toLocaleString("en-US");
  }

  function formatTimer(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    return mm + ":" + ss;
  }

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

  function drawProgressBar(x, y, w, h, ratio, fillColor, bgColor) {
    const clamped = clamp(ratio, 0, 1);
    ctx.save();
    ctx.fillStyle = bgColor || "rgba(255, 255, 255, 0.12)";
    drawRoundedRect(x, y, w, h, h * 0.5);
    ctx.fill();

    if (clamped > 0.01) {
      ctx.fillStyle = fillColor;
      drawRoundedRect(x, y, Math.max(h, w * clamped), h, h * 0.5);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStatusBadge(x, y, text, dotColor) {
    ctx.save();
    ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
    const textW = ctx.measureText(text).width;
    const padX = 10;
    const badgeW = textW + padX * 2 + 12;
    const badgeH = 24;

    ctx.fillStyle = "rgba(10, 26, 38, 0.86)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.28)";
    ctx.lineWidth = 1;
    drawRoundedRect(x, y, badgeW, badgeH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(x + 11, y + badgeH * 0.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 20, y + badgeH * 0.5 + 0.5);
    ctx.restore();
    return badgeW;
  }

  // ---------------------------------------------------------------------------
  // 9. Reusable Draw Functions (Scene, Pipes, Tanks, Telemetry HUD)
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
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.GROUND_Y);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.58, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.GROUND_Y);

    const glow = ctx.createRadialGradient(640, 290, 20, 640, 290, 380);
    glow.addColorStop(0, "rgba(125, 220, 245, 0.18)");
    glow.addColorStop(1, "rgba(125, 220, 245, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(200, 0, 880, WORLD.GROUND_Y);

    ctx.fillStyle = PALETTE.cloudTint;
    for (let i = 0; i < particles.clouds.length; i++) {
      const c = particles.clouds[i];
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.25, c.y + 6, c.w * 0.28, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.28, c.y + 5, c.w * 0.26, c.h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant facility skyline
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

    // Municipal water tower silhouette
    ctx.save();
    ctx.fillStyle = "#163348";
    ctx.fillRect(1188, 212, 8, 92);
    ctx.fillRect(1234, 212, 8, 92);
    ctx.fillRect(1211, 220, 7, 84);
    ctx.strokeStyle = "#163348";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1192, 238);
    ctx.lineTo(1238, 280);
    ctx.moveTo(1238, 238);
    ctx.lineTo(1192, 280);
    ctx.stroke();
    drawRoundedRect(1176, 154, 78, 62, 18);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1182, 156);
    ctx.quadraticCurveTo(1215, 134, 1248, 156);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(75, 224, 245, 0.28)";
    ctx.fillRect(1176, 178, 78, 8);
    ctx.restore();

    ctx.strokeStyle = "rgba(130, 176, 198, 0.14)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(70, 265);
    ctx.lineTo(1210, 265);
    ctx.stroke();
  }

  function drawFacilityDeck() {
    ctx.fillStyle = PALETTE.deckTop;
    ctx.fillRect(0, WORLD.GROUND_Y, WORLD.WIDTH, 30);

    // Hazard stripe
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

    const floorGrad = ctx.createLinearGradient(0, WORLD.GROUND_Y + 36, 0, WORLD.HEIGHT);
    floorGrad.addColorStop(0, PALETTE.deckFront);
    floorGrad.addColorStop(1, "#0d1720");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, WORLD.GROUND_Y + 36, WORLD.WIDTH, WORLD.HEIGHT - WORLD.GROUND_Y - 36);

    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 2;
    for (let x = 160; x < WORLD.WIDTH; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD.GROUND_Y + 36);
      ctx.lineTo(x, WORLD.HEIGHT);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(0, 8, 16, 0.36)";
    ctx.fillRect(62, WORLD.GROUND_Y, 1134, 10);

    // Catwalk handrail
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

  function drawPipes() {
    const flowOffset = (timers.worldTime * 46) % 24;

    for (let i = 0; i < PIPES.length; i++) {
      const p = PIPES[i];
      const pipeH = 22;
      const topY = p.y1 - pipeH * 0.5;
      const len = p.x2 - p.x1;

      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(p.x1, topY + pipeH, len, 5);

      ctx.fillStyle = PALETTE.pipeFlange;
      ctx.fillRect(p.x1, topY, len, pipeH);

      ctx.fillStyle = p.color;
      ctx.fillRect(p.x1, topY + 4, len, pipeH - 8);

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

      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fillRect(p.x1, topY + 2, len, 2);

      drawFlange(p.x1 + 3, p.y1, pipeH + 8);
      drawFlange(p.x2 - 3, p.y1, pipeH + 8);
    }

    drawInlinePump(261, 404, 15, timers.worldTime * 5.2);
    drawInlinePump(972, 416, 15, timers.worldTime * 6.4);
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
    ctx.fillStyle = PALETTE.steelDark;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#164e64";
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();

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

    ctx.fillStyle = PALETTE.textBright;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTankShell(stage, isHighlighted) {
    const { x, y, w, h } = stage;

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

    const wallGrad = ctx.createLinearGradient(x, y, x + w, y);
    wallGrad.addColorStop(0, PALETTE.concreteLight);
    wallGrad.addColorStop(0.12, PALETTE.concreteMid);
    wallGrad.addColorStop(0.88, PALETTE.concreteMid);
    wallGrad.addColorStop(1, PALETTE.concreteDark);

    ctx.fillStyle = wallGrad;
    drawRoundedRect(x, y, w, h, 8);
    ctx.fill();

    ctx.fillStyle = PALETTE.steelLight;
    drawRoundedRect(x - 4, y - 8, w + 8, 12, 4);
    ctx.fill();

    const innerX = x + 10;
    const innerY = y + 14;
    const innerW = w - 20;
    const innerH = h - 24;
    ctx.fillStyle = "#0e2230";
    drawRoundedRect(innerX, innerY, innerW, innerH, 4);
    ctx.fill();

    return { innerX, innerY, innerW, innerH };
  }

  function drawWaterBody(ix, iy, iw, ih, fillPercent, topColor, deepColor, waveAmp, waveFreq) {
    const fillRatio = clamp(fillPercent / 100, 0.08, 0.94);
    const surfaceY = iy + ih * (1 - fillRatio);
    const t = timers.worldTime;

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
    const ledColor =
      stage.efficiency >= 92 ? PALETTE.okGreen : stage.efficiency >= 82 ? PALETTE.warnAmber : PALETTE.alertRed;

    ctx.save();
    ctx.fillStyle = isHighlighted ? "rgba(18, 56, 78, 0.96)" : "rgba(12, 29, 43, 0.88)";
    ctx.strokeStyle = isHighlighted ? PALETTE.accentCyan : "rgba(116, 200, 224, 0.3)";
    ctx.lineWidth = isHighlighted ? 1.8 : 1;
    drawRoundedRect(cx - plateW * 0.5, plateY, plateW, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ledColor;
    ctx.beginPath();
    ctx.arc(cx - plateW * 0.5 + 12, plateY + 12, 3.2, 0, Math.PI * 2);
    ctx.fill();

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
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 3.0, 0.06);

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

    ctx.fillStyle = "rgba(182, 165, 118, 0.72)";
    for (let i = 0; i < particles.debris.length; i++) {
      const p = particles.debris[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y + Math.sin(p.bobPhase) * 3, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageAeration(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    const surfaceY = drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 3.6, 0.075);

    ctx.save();
    ctx.fillStyle = "#2b4250";
    ctx.fillRect(inner.innerX + 12, inner.innerY + inner.innerH - 14, inner.innerW - 24, 8);
    for (let dx = 22; dx <= inner.innerW - 22; dx += 22) {
      ctx.fillStyle = "#5ee3f7";
      ctx.beginPath();
      ctx.arc(inner.innerX + dx, inner.innerY + inner.innerH - 14, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < particles.bubbles.length; i++) {
      const b = particles.bubbles[i];
      const bx = b.x + Math.sin(b.wobble) * b.wobbleAmp;
      ctx.strokeStyle = "rgba(220, 252, 255, 0.72)";
      ctx.fillStyle = "rgba(200, 248, 255, 0.22)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(228, 252, 255, 0.48)";
    for (let x = inner.innerX + 12; x < inner.innerX + inner.innerW - 10; x += 16) {
      const ry = Math.sin(x * 0.2 + timers.worldTime * 3.5) * 2;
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
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 2.0, 0.045);

    const cx = inner.innerX + inner.innerW * 0.5;
    const bottomY = inner.innerY + inner.innerH;

    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    const sludgeGrad = ctx.createLinearGradient(0, bottomY - 38, 0, bottomY);
    sludgeGrad.addColorStop(0, "rgba(42, 78, 72, 0)");
    sludgeGrad.addColorStop(0.55, "rgba(48, 72, 58, 0.55)");
    sludgeGrad.addColorStop(1, "rgba(38, 56, 44, 0.92)");
    ctx.fillStyle = sludgeGrad;
    ctx.fillRect(inner.innerX, bottomY - 38, inner.innerW, 38);

    ctx.fillStyle = "rgba(34, 62, 78, 0.85)";
    ctx.fillRect(cx - 18, inner.innerY + 12, 36, 72);
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 18, inner.innerY + 12, 36, 72);

    ctx.fillStyle = PALETTE.steelLight;
    ctx.fillRect(cx - 3, inner.innerY, 6, inner.innerH - 8);

    const rakeSweep = Math.sin(timers.worldTime * 0.65) * 14;
    ctx.strokeStyle = "#b5cad6";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 72 + rakeSweep * 0.25, bottomY - 14);
    ctx.lineTo(cx + 72 + rakeSweep * 0.25, bottomY - 14);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    for (let px = -62; px <= 62; px += 24) {
      const bx = cx + px + rakeSweep * 0.25;
      ctx.beginPath();
      ctx.moveTo(bx, bottomY - 14);
      ctx.lineTo(bx - 6, bottomY - 3);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = PALETTE.steelMid;
    drawRoundedRect(cx - 22, stage.y - 16, 44, 12, 4);
    ctx.fill();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);
  }

  function drawStageFilter(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 1.8, 0.05);

    const bottomY = inner.innerY + inner.innerH;
    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    ctx.fillStyle = "#263640";
    ctx.fillRect(inner.innerX, bottomY - 96, inner.innerW, 32);
    ctx.fillStyle = "rgba(120, 155, 175, 0.26)";
    for (let x = inner.innerX + 8; x < inner.innerX + inner.innerW; x += 14) {
      ctx.fillRect(x, bottomY - 90 + ((x * 3) % 18), 3, 2);
    }

    ctx.fillStyle = "#bfa87c";
    ctx.fillRect(inner.innerX, bottomY - 64, inner.innerW, 34);
    ctx.fillStyle = "rgba(255, 244, 210, 0.35)";
    for (let x = inner.innerX + 6; x < inner.innerX + inner.innerW; x += 11) {
      ctx.fillRect(x, bottomY - 58 + ((x * 5) % 20), 2, 2);
    }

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

    const dropOffset = (timers.worldTime * 34) % 92;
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
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 1.6, 0.042);

    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    const lampPulse = 0.7 + Math.sin(timers.worldTime * 3.8) * 0.22;
    for (let i = 0; i < 3; i++) {
      const lx = inner.innerX + 38 + i * 40;
      const ly = inner.innerY + 28;
      const lh = inner.innerH - 46;

      const aura = ctx.createLinearGradient(lx - 18, 0, lx + 18, 0);
      aura.addColorStop(0, "rgba(140, 158, 255, 0)");
      aura.addColorStop(0.5, "rgba(170, 200, 255, " + (0.34 * lampPulse).toFixed(3) + ")");
      aura.addColorStop(1, "rgba(140, 158, 255, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(lx - 18, ly, 36, lh);

      ctx.fillStyle = "rgba(225, 240, 255, " + (0.78 + 0.18 * lampPulse).toFixed(3) + ")";
      drawRoundedRect(lx - 3.5, ly, 7, lh, 3.5);
      ctx.fill();
    }

    for (let i = 0; i < particles.sparkles.length; i++) {
      const sp = particles.sparkles[i];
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
    for (let i = 0; i < treatmentStages.length; i++) {
      const stage = treatmentStages[i];
      const isHighlighted =
        gameState === GAME_STATES.PLAYING &&
        (hoveredStageId === stage.id || selectedStageId === stage.id);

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

  function drawGauge(cx, cy, radius, ratio, label, valueText, color) {
    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = "#10202e";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(118, 204, 228, 0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const startAngle = Math.PI * 0.78;
    const endAngle = Math.PI * 2.22;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, radius - 9, startAngle, endAngle);
    ctx.stroke();

    const valAngle = startAngle + (endAngle - startAngle) * clamp(ratio, 0, 1);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 9, startAngle, valAngle);
    ctx.stroke();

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

    ctx.font = "700 12px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "center";
    ctx.fillText(valueText, 0, radius * 0.45);

    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText(label, 0, radius + 14);
    ctx.restore();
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

  function drawShiftTelemetryStrip() {
    if (gameState !== GAME_STATES.PLAYING && gameState !== GAME_STATES.PAUSED) {
      return;
    }

    const panelX = 46;
    const panelY = 74;
    const panelW = WORLD.WIDTH - 92;
    const panelH = 74;

    ctx.save();
    ctx.fillStyle = "rgba(10, 24, 36, 0.82)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.24)";
    ctx.lineWidth = 1.4;
    drawRoundedRect(panelX, panelY, panelW, panelH, 12);
    ctx.fill();
    ctx.stroke();

    const chemRatio =
      chemicalUsage.budget > 0 ? chemicalUsage.reserve / chemicalUsage.budget : 0;
    const chemColor =
      chemRatio > 0.45 ? PALETTE.okGreen : chemRatio > 0.2 ? PALETTE.warnAmber : PALETTE.alertRed;
    const deliverRatio =
      currentLevel.targetWaterDelivered > 0
        ? score.cleanWaterDelivered / currentLevel.targetWaterDelivered
        : 0;
    const timerColor =
      timers.levelTimeRemaining <= 10 ? PALETTE.alertRed : PALETTE.accentCyan;

    // 1. Level Info
    ctx.textAlign = "left";
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.accentCyan;
    ctx.fillText("SHIFT " + currentLevel.levelNumber + " OF " + LEVEL_SETTINGS.length, panelX + 22, panelY + 24);
    ctx.font = "700 17px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(currentLevel.name, panelX + 22, panelY + 48);

    // 2. Water Level Bar
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("WATER LEVEL", panelX + 250, panelY + 24);
    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "right";
    ctx.fillText(Math.round(waterLevel) + "%", panelX + 430, panelY + 24);
    drawProgressBar(panelX + 250, panelY + 34, 180, 10, waterLevel / 100, PALETTE.accentCyan);
    ctx.textAlign = "left";
    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(
      "SAFE: " + currentLevel.minSafeWaterLevel + "%–" + currentLevel.maxSafeWaterLevel + "%",
      panelX + 250,
      panelY + 58
    );

    // 3. Chemical Usage Bar
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("CHEMICAL RESERVE", panelX + 468, panelY + 24);
    ctx.fillStyle = chemColor;
    ctx.textAlign = "right";
    ctx.fillText(
      chemicalUsage.reserve.toFixed(0) + " / " + chemicalUsage.budget + " L",
      panelX + 668,
      panelY + 24
    );
    drawProgressBar(panelX + 468, panelY + 34, 200, 10, chemRatio, chemColor);
    ctx.textAlign = "left";
    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(
      "USED: " + chemicalUsage.usedThisLevel.toFixed(1) + " L  •  " + chemicalUsage.status,
      panelX + 468,
      panelY + 58
    );

    // 4. Clean Water Delivery Progress
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("DELIVERY TARGET", panelX + 706, panelY + 24);
    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "right";
    ctx.fillText(
      formatNumber(score.cleanWaterDelivered) + " / " + formatNumber(currentLevel.targetWaterDelivered) + " L",
      panelX + 916,
      panelY + 24
    );
    drawProgressBar(panelX + 706, panelY + 34, 210, 10, deliverRatio, PALETTE.okGreen);
    ctx.textAlign = "left";
    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText("PURITY: " + score.currentPurity.toFixed(1) + "%", panelX + 706, panelY + 58);

    // 5. Score & Timer
    ctx.textAlign = "right";
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("SCORE", panelX + panelW - 118, panelY + 24);
    ctx.font = "700 21px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.goldWin;
    ctx.fillText(formatNumber(score.totalScore + score.levelScore), panelX + panelW - 118, panelY + 50);

    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("TIME LEFT", panelX + panelW - 22, panelY + 24);
    ctx.font = "700 21px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = timerColor;
    ctx.fillText(formatTimer(timers.levelTimeRemaining), panelX + panelW - 22, panelY + 50);

    ctx.restore();
  }

  function drawControlDeckPanel() {
    const panelY = 556;
    const panelH = 140;

    ctx.fillStyle = "rgba(10, 22, 33, 0.88)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.24)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(46, panelY, WORLD.WIDTH - 92, panelH, 14);
    ctx.fill();
    ctx.stroke();

    drawGauge(
      140,
      panelY + 60,
      40,
      (telemetry.flowRate - 300) / 350,
      "FLOW (L/s)",
      Math.round(telemetry.flowRate) + "",
      PALETTE.accentCyan
    );
    drawGauge(
      250,
      panelY + 60,
      40,
      telemetry.pressure / 5,
      "PRESSURE",
      telemetry.pressure.toFixed(1) + "b",
      PALETTE.okGreen
    );
    drawGauge(
      360,
      panelY + 60,
      40,
      (telemetry.purity - 90) / 10,
      "PURITY",
      telemetry.purity.toFixed(1) + "%",
      "#7befff"
    );

    ctx.strokeStyle = "rgba(110, 206, 232, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(432, panelY + 20);
    ctx.lineTo(432, panelY + panelH - 20);
    ctx.stroke();

    const focusId = hoveredStageId || selectedStageId || "intake";
    const stage = treatmentStages.find((s) => s.id === focusId) || treatmentStages[0];

    ctx.textAlign = "left";
    ctx.font = "700 11px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.accentCyan;
    ctx.fillText(
      "STAGE " + stage.code + "  •  " + stage.status + "  •  EFF " + stage.efficiency.toFixed(1) + "%",
      462,
      panelY + 34
    );

    ctx.font = "700 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(stage.name, 462, panelY + 64);

    ctx.font = "400 13.5px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#b4d2e0";
    ctx.fillText(stage.summary, 462, panelY + 92);

    drawStatusBadge(462, panelY + 104, "LEVEL " + Math.round(stage.waterLevel) + "%", PALETTE.accentCyan);

    ctx.strokeStyle = "rgba(110, 206, 232, 0.16)";
    ctx.beginPath();
    ctx.moveTo(1008, panelY + 20);
    ctx.lineTo(1008, panelY + panelH - 20);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = "600 10.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText(stage.metricLabel, 1122, panelY + 34);

    ctx.font = "700 22px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.okGreen;
    ctx.fillText(stage.baseMetric, 1122, panelY + 62);

    ctx.font = "600 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText("SHIFT ELAPSED", 1122, panelY + 94);

    ctx.font = "700 17px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(formatTimer(timers.shiftElapsed), 1122, panelY + 118);
  }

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

    ctx.beginPath();
    ctx.rect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    ctx.clip();

    drawSkyAndHorizon();
    drawFacilityDeck();
    drawPipes();
    drawPipeEndMarkers();
    drawAllStages();
    drawShiftTelemetryStrip();
    drawControlDeckPanel();

    ctx.strokeStyle = "rgba(110, 210, 235, 0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, WORLD.WIDTH - 2, WORLD.HEIGHT - 2);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 10. Responsive Sizing & Main Game Loop
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    view.cssWidth = Math.max(1, rect.width);
    view.cssHeight = Math.max(1, rect.height);
    view.dpr = Math.min(window.devicePixelRatio || 1, WORLD.MAX_DPR);

    canvas.width = Math.round(view.cssWidth * view.dpr);
    canvas.height = Math.round(view.cssHeight * view.dpr);

    const scaleX = view.cssWidth / WORLD.WIDTH;
    const scaleY = view.cssHeight / WORLD.HEIGHT;
    view.scale = Math.min(scaleX, scaleY);
    view.offsetX = (view.cssWidth - WORLD.WIDTH * view.scale) * 0.5;
    view.offsetY = (view.cssHeight - WORLD.HEIGHT * view.scale) * 0.5;
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.offsetX) / view.scale,
      y: (clientY - rect.top - view.offsetY) / view.scale,
    };
  }

  function hitTestStage(wx, wy) {
    for (let i = 0; i < treatmentStages.length; i++) {
      const s = treatmentStages[i];
      if (wx >= s.x - 6 && wx <= s.x + s.w + 6 && wy >= s.y - 46 && wy <= s.y + s.h + 10) {
        return s.id;
      }
    }
    return null;
  }

  function gameLoop(timestamp) {
    if (!lastTimestamp) {
      lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = clamp(rawDt, 0, WORLD.MAX_DT);

    update(dt);
    render();

    frameId = window.requestAnimationFrame(gameLoop);
  }

  // ---------------------------------------------------------------------------
  // 11. Event Listeners & Keyboard Controls
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Title
    ui.startBtn.addEventListener("click", startNewGame);

    // Active HUD
    ui.pauseBtn.addEventListener("click", togglePause);
    ui.restartBtn.addEventListener("click", restartCurrentLevel);
    ui.titleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    // Pause screen
    ui.resumeBtn.addEventListener("click", () => setGameState(GAME_STATES.PLAYING));
    ui.pauseRestartBtn.addEventListener("click", restartCurrentLevel);
    ui.pauseTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    // Phase 02 state preview buttons inside Pause screen
    ui.previewCompleteBtn.addEventListener("click", () => {
      score.cleanWaterDelivered = Math.max(score.cleanWaterDelivered, currentLevel.targetWaterDelivered);
      completeCurrentLevel(true);
    });
    ui.previewWinBtn.addEventListener("click", () => {
      score.totalScore = Math.max(score.totalScore, 4850);
      score.totalWaterDelivered = Math.max(score.totalWaterDelivered, 5400);
      chemicalUsage.totalUsed = Math.max(chemicalUsage.totalUsed, 198.4);
      setGameState(GAME_STATES.WIN);
    });
    ui.previewLoseBtn.addEventListener("click", () => {
      failCurrentLevel("Preview: Chemical reserves depleted during peak demand shift.");
    });

    // Level complete screen
    ui.nextLevelBtn.addEventListener("click", startNextLevel);
    ui.completeReplayBtn.addEventListener("click", restartCurrentLevel);
    ui.completeTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    // Win screen
    ui.winPlayAgainBtn.addEventListener("click", startNewGame);
    ui.winTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    // Lose screen
    ui.loseRetryBtn.addEventListener("click", restartCurrentLevel);
    ui.loseTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    // Responsive canvas
    window.addEventListener("resize", resizeCanvas);
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      const ro = new ResizeObserver(resizeCanvas);
      ro.observe(canvas.parentElement);
    }

    // Canvas stage hover & inspection
    canvas.addEventListener("pointermove", (e) => {
      if (gameState !== GAME_STATES.PLAYING) {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      const hit = hitTestStage(pt.x, pt.y);
      hoveredStageId = hit;
      canvas.classList.toggle("is-interactive", hit !== null);
    });

    canvas.addEventListener("pointerleave", () => {
      hoveredStageId = null;
      canvas.classList.remove("is-interactive");
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (gameState !== GAME_STATES.PLAYING) {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      const hit = hitTestStage(pt.x, pt.y);
      if (hit) {
        selectedStageId = hit;
      }
    });

    // State-aware keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      const targetTag = e.target && e.target.tagName;
      if (targetTag === "BUTTON" && (e.code === "Enter" || e.code === "Space")) {
        return;
      }

      switch (gameState) {
        case GAME_STATES.TITLE:
          if (e.code === "Enter" || e.code === "Space") {
            e.preventDefault();
            startNewGame();
          }
          break;

        case GAME_STATES.PLAYING:
          if (e.code === "KeyP" || e.code === "Space") {
            e.preventDefault();
            setGameState(GAME_STATES.PAUSED);
          } else if (e.code === "KeyR") {
            e.preventDefault();
            restartCurrentLevel();
          } else if (e.code === "Escape") {
            e.preventDefault();
            setGameState(GAME_STATES.TITLE);
          }
          break;

        case GAME_STATES.PAUSED:
          if (e.code === "KeyP" || e.code === "Space" || e.code === "Enter") {
            e.preventDefault();
            setGameState(GAME_STATES.PLAYING);
          } else if (e.code === "KeyR") {
            e.preventDefault();
            restartCurrentLevel();
          } else if (e.code === "Escape") {
            e.preventDefault();
            setGameState(GAME_STATES.TITLE);
          }
          break;

        case GAME_STATES.LEVEL_COMPLETE:
          if (e.code === "Enter" || e.code === "Space") {
            e.preventDefault();
            startNextLevel();
          } else if (e.code === "Escape") {
            e.preventDefault();
            setGameState(GAME_STATES.TITLE);
          }
          break;

        case GAME_STATES.WIN:
          if (e.code === "Enter" || e.code === "Space") {
            e.preventDefault();
            startNewGame();
          } else if (e.code === "Escape") {
            e.preventDefault();
            setGameState(GAME_STATES.TITLE);
          }
          break;

        case GAME_STATES.LOSE:
          if (e.code === "Enter" || e.code === "Space" || e.code === "KeyR") {
            e.preventDefault();
            restartCurrentLevel();
          } else if (e.code === "Escape") {
            e.preventDefault();
            setGameState(GAME_STATES.TITLE);
          }
          break;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 12. Bootstrap
  // ---------------------------------------------------------------------------
  function init() {
    loadBestScore();
    initParticles();
    loadLevel(0, true);
    resizeCanvas();
    bindEvents();
    setGameState(GAME_STATES.TITLE);
    lastTimestamp = 0;
    frameId = window.requestAnimationFrame(gameLoop);
  }

  init();
})();
