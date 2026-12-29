/**
 * AquaWorks — Water Treatment Facility (Phase 04)
 * Single-screen 2D HTML5 Canvas water treatment facility featuring:
 *  - Clearly reserved Top HUD & Bottom Console zones (unobstructed plant bay)
 *  - Intake Tank, 3 Treatment Chambers (Aeration, Clarifier, Filter), Output Tank
 *  - Multi-segment flanged pipes with elbows, flow chevrons & interactive valves
 *  - Tracked water units moving cleanly along exact visible pipe routes
 *  - Per-unit position, processing state, purity progression & bounds safety
 *  - Dedicated Energy Display (kW load, segmented bar, kWh usage, analog gauge)
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Game States, Water Unit States, Layout Zones & Palette
  // ---------------------------------------------------------------------------
  const GAME_STATES = {
    TITLE: "title",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    WIN: "win",
    LOSE: "lose",
  };

  const WATER_UNIT_STATES = {
    RAW: "RAW",
    AERATING: "AERATING",
    CLARIFYING: "CLARIFYING",
    FILTERING: "FILTERING",
    DISINFECTING: "DISINFECTING",
    TREATED: "TREATED",
  };

  const STAGE_PROCESS_CONFIG = [
    { state: WATER_UNIT_STATES.RAW, duration: 1.4, targetPurity: 45, color: "#79b498" },
    { state: WATER_UNIT_STATES.AERATING, duration: 2.0, targetPurity: 64, color: "#44dce8" },
    { state: WATER_UNIT_STATES.CLARIFYING, duration: 2.3, targetPurity: 80, color: "#50dcfa" },
    { state: WATER_UNIT_STATES.FILTERING, duration: 2.1, targetPurity: 93, color: "#72ebff" },
    { state: WATER_UNIT_STATES.DISINFECTING, duration: 1.8, targetPurity: 99.8, color: "#c2f9ff" },
  ];

  const WATER_UNIT_CONFIG = {
    MAX_ACTIVE: 28,
    BASE_RADIUS: 5.4,
    PIPE_SPEED_PX: 76,
    SPAWN_INTERVAL_BASE: 1.55,
    PLAYABLE_MIN_X: 0,
    PLAYABLE_MAX_X: 1280,
    PLAYABLE_MIN_Y: 166,
    PLAYABLE_MAX_Y: 494,
  };

  const WORLD = {
    WIDTH: 1280,
    HEIGHT: 720,
    GROUND_Y: 502,
    MAX_DT: 0.05,
    MAX_DPR: 2.5,
  };

  // Explicit reserved zones so the HUD and the treatment plant never overlap
  const HUD_LAYOUT = {
    TOP_CONTROLS_BOTTOM: 54,
    TELEMETRY_Y: 60,
    TELEMETRY_H: 82,
    PLANT_BAY_TOP: 158,
    PLANT_BAY_BOTTOM: 542,
    CONSOLE_Y: 552,
    CONSOLE_H: 136,
    SIDE_MARGIN: 34,
  };

  // Spatial left-to-right control order for ArrowLeft/ArrowRight selection
  const CONTROL_SEQUENCE = [
    { type: "stage", id: "intake" },
    { type: "valve", id: "v1" },
    { type: "stage", id: "aeration" },
    { type: "valve", id: "v2" },
    { type: "stage", id: "clarifier" },
    { type: "valve", id: "v3" },
    { type: "stage", id: "filter" },
    { type: "valve", id: "v4" },
    { type: "stage", id: "output" },
    { type: "valve", id: "v5" },
  ];

  // Debounce & cooldown guards preventing accidental repeated inputs
  const INPUT_COOLDOWNS = {
    VALVE_TOGGLE_MS: 260,
    STAGE_ACTIVATE_SEC: 3.0,
    STAGE_BOOST_SEC: 3.0,
    SETTING_STEP_MS: 130,
    STATE_SWITCH_MS: 220,
  };

  const PALETTE = {
    skyTop: "#11283c",
    skyMid: "#1c4059",
    skyHorizon: "#33677f",
    distantPlant: "#163348",
    cloudTint: "rgba(182, 224, 240, 0.11)",

    deckTop: "#2b3e4c",
    deckFront: "#1a2833",
    safetyYellow: "#f0b938",
    safetyDark: "#212a30",
    steelLight: "#9ab3c2",
    steelMid: "#627b8c",
    steelDark: "#324452",
    concreteLight: "#8297a4",
    concreteMid: "#5b707e",
    concreteDark: "#3a4b57",
    pipeFlange: "#273742",

    waterRawTop: "#4f7a68",
    waterRawDeep: "#25463b",
    waterAeratedTop: "#2ab7ca",
    waterAeratedDeep: "#146d81",
    waterClarifiedTop: "#33c7e0",
    waterClarifiedDeep: "#13799b",
    waterFilteredTop: "#4be0f5",
    waterFilteredDeep: "#1590b8",
    waterPureTop: "#7af2ff",
    waterPureDeep: "#18a2ca",

    textBright: "#edf8fc",
    textSoft: "#a6c5d4",
    textDim: "#6f92a6",
    okGreen: "#38d39f",
    warnAmber: "#f5b942",
    alertRed: "#f26464",
    accentCyan: "#34d2eb",
    energyYellow: "#ffd65c",
    goldWin: "#ffd166",
    chemAmber: "#f2b84b",
  };

  // ---------------------------------------------------------------------------
  // 2. Clearly Named Level Settings
  // ---------------------------------------------------------------------------
  const LEVEL_SETTINGS = [
    {
      levelNumber: 1,
      name: "Tutorial: Calm Intake",
      description: "Calm guided shift teaching intake, chemical dosing, filtration, and energy.",
      durationSeconds: 75,
      targetWaterDelivered: 1000,
      targetPurity: 96.5,
      startingWaterLevel: 68,
      minSafeWaterLevel: 18,
      maxSafeWaterLevel: 98,
      intakeFlowRate: 38,
      chemicalBudget: 120,
      chemicalBurnRate: 1.25,
      maxEnergyKW: 160,
      baseEnergyKW: 68,
      energyBudgetKWh: 340,
      stageEfficiencyDecay: 0.14,
      scoreMultiplier: 1.0,
    },
    {
      levelNumber: 2,
      name: "Peak Demand",
      description: "Timed shift with branching pipes and tighter chemical & power budgets.",
      durationSeconds: 55,
      targetWaterDelivered: 1700,
      targetPurity: 98.2,
      startingWaterLevel: 64,
      minSafeWaterLevel: 22,
      maxSafeWaterLevel: 97,
      intakeFlowRate: 52,
      chemicalBudget: 95,
      chemicalBurnRate: 1.85,
      maxEnergyKW: 180,
      baseEnergyKW: 94,
      energyBudgetKWh: 340,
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
      maxEnergyKW: 200,
      baseEnergyKW: 112,
      energyBudgetKWh: 400,
      stageEfficiencyDecay: 0.55,
      scoreMultiplier: 1.5,
    },
  ];

  // ---------------------------------------------------------------------------
  // 3. Facility Blueprints: Intake Tank, Treatment Chambers, Output Tank
  // ---------------------------------------------------------------------------
  const STAGE_TEMPLATES = [
    {
      id: "intake",
      code: "01",
      role: "INTAKE TANK",
      name: "Intake Tank",
      shortLabel: "INTAKE TANK",
      summary: "Receives raw river water, screens coarse debris, and primes the plant line.",
      x: 56,
      y: 328,
      w: 148,
      h: 174,
      metricLabel: "TURBIDITY",
      baseMetric: "18.4 NTU",
      status: "RECEIVING",
      waterColorTop: PALETTE.waterRawTop,
      waterColorDeep: PALETTE.waterRawDeep,
    },
    {
      id: "aeration",
      code: "02",
      role: "TREATMENT CHAMBER",
      name: "Aeration Chamber",
      shortLabel: "AERATION",
      summary: "Injects fine air bubbles and chemical coagulant to oxygenate raw water.",
      x: 278,
      y: 314,
      w: 158,
      h: 188,
      metricLabel: "DISSOLVED O2",
      baseMetric: "8.2 mg/L",
      status: "OXYGENATING",
      waterColorTop: PALETTE.waterAeratedTop,
      waterColorDeep: PALETTE.waterAeratedDeep,
    },
    {
      id: "clarifier",
      code: "03",
      role: "TREATMENT CHAMBER",
      name: "Clarifier Chamber",
      shortLabel: "CLARIFIER",
      summary: "Slowly sweeps scraper rakes so heavy flocs settle before overflow.",
      x: 510,
      y: 304,
      w: 186,
      h: 198,
      metricLabel: "SETTLING",
      baseMetric: "94% CLEAR",
      status: "SKIMMING",
      waterColorTop: PALETTE.waterClarifiedTop,
      waterColorDeep: PALETTE.waterClarifiedDeep,
    },
    {
      id: "filter",
      code: "04",
      role: "TREATMENT CHAMBER",
      name: "Filter Chamber",
      shortLabel: "FILTRATION",
      summary: "Percolates water through carbon, silica sand, and gravel media beds.",
      x: 770,
      y: 314,
      w: 158,
      h: 188,
      metricLabel: "FLOW HEAD",
      baseMetric: "1.4 bar",
      status: "FILTERING",
      waterColorTop: PALETTE.waterFilteredTop,
      waterColorDeep: PALETTE.waterFilteredDeep,
    },
    {
      id: "output",
      code: "05",
      role: "OUTPUT TANK",
      name: "Output Tank",
      shortLabel: "OUTPUT TANK",
      summary: "UV-C clearwell reservoir holding purified water for city distribution.",
      x: 1002,
      y: 308,
      w: 176,
      h: 194,
      metricLabel: "PURITY",
      baseMetric: "99.8%",
      status: "DISTRIBUTING",
      waterColorTop: PALETTE.waterPureTop,
      waterColorDeep: PALETTE.waterPureDeep,
    },
  ];

  // Clear multi-segment pipe paths showing exact step-by-step water movement
  const PIPES = [
    {
      id: "p_in",
      color: "#4f7c6a",
      points: [
        { x: 0, y: 446 },
        { x: 26, y: 446 },
        { x: 26, y: 424 },
        { x: 56, y: 424 },
      ],
      valveId: null,
      tag: "RAW",
      tagX: 28,
      tagY: 400,
    },
    {
      id: "p_1_2",
      color: "#3d948d",
      points: [
        { x: 204, y: 418 },
        { x: 224, y: 418 },
        { x: 224, y: 402 },
        { x: 278, y: 402 },
      ],
      valveId: "v1",
      pump: { x: 214, y: 418, r: 12 },
    },
    {
      id: "p_2_3",
      color: "#2ab4cb",
      points: [
        { x: 436, y: 396 },
        { x: 454, y: 396 },
        { x: 454, y: 382 },
        { x: 510, y: 382 },
      ],
      valveId: "v2",
      pump: null,
    },
    {
      id: "p_3_4",
      color: "#39cde6",
      points: [
        { x: 696, y: 382 },
        { x: 718, y: 382 },
        { x: 718, y: 396 },
        { x: 770, y: 396 },
      ],
      valveId: "v3",
      pump: null,
    },
    {
      id: "p_4_5",
      color: "#52e2f7",
      points: [
        { x: 928, y: 424 },
        { x: 946, y: 424 },
        { x: 946, y: 408 },
        { x: 1002, y: 408 },
      ],
      valveId: "v4",
      pump: { x: 938, y: 424, r: 12 },
    },
    {
      id: "p_out",
      color: "#7af2ff",
      points: [
        { x: 1178, y: 416 },
        { x: 1246, y: 416 },
        { x: 1246, y: 396 },
        { x: 1280, y: 396 },
      ],
      valveId: "v5",
      tag: "CITY",
      tagX: 1248,
      tagY: 372,
    },
  ];

  // Static valve blueprints mounted directly on the pipe network
  const VALVE_TEMPLATES = [
    { id: "v1", code: "V1", name: "Intake Transfer Valve", x: 252, y: 402, summary: "Controls raw water flow from the Intake Tank to the Aeration Chamber." },
    { id: "v2", code: "V2", name: "Aeration Outlet Valve", x: 482, y: 382, summary: "Regulates oxygenated flow entering the Clarifier Chamber." },
    { id: "v3", code: "V3", name: "Clarifier Weir Valve", x: 744, y: 396, summary: "Manages clarified water heading into the Sand & Carbon Filter." },
    { id: "v4", code: "V4", name: "Filter Discharge Valve", x: 974, y: 408, summary: "Balances filtered water entering the UV Output Tank." },
    { id: "v5", code: "V5", name: "City Output Valve", x: 1212, y: 416, summary: "Controls purified water exiting the Output Tank to municipal supply." },
  ];

  // Level 2+ Branching Pipes & Additional Control Valves (Phase 12)
  const BRANCH_PIPES = [
    {
      id: "b_bypass",
      color: "#2ec2d9",
      points: [
        { x: 357, y: 314 },
        { x: 357, y: 266 },
        { x: 849, y: 266 },
        { x: 849, y: 314 },
      ],
      valveId: "v6",
      tag: "BYPASS",
    },
    {
      id: "b_recirc",
      color: "#52e2f7",
      points: [
        { x: 1090, y: 502 },
        { x: 1090, y: 524 },
        { x: 603, y: 524 },
        { x: 603, y: 502 },
      ],
      valveId: "v7",
      tag: "RECIRC",
    },
  ];

  const EXTRA_VALVE_TEMPLATES = [
    { id: "v6", code: "V6", name: "Clarifier Bypass Valve", x: 603, y: 266, summary: "Routes Aeration flow directly to Filter (+18% speed, -1.4% purity)." },
    { id: "v7", code: "V7", name: "Output Recirculation Valve", x: 846, y: 524, summary: "Loops Output water back to Clarifier (+1.2% purity, +12 kW power)." },
  ];

  // ---------------------------------------------------------------------------
  // 4. Clearly Named Game Variables
  // ---------------------------------------------------------------------------
  let gameState = GAME_STATES.TITLE;
  let currentLevelIndex = 0;
  let currentLevel = LEVEL_SETTINGS[0];

  let waterLevel = 68;
  let treatmentStages = [];
  let valves = [];

  // Tracked water units moving from Intake Tank through the treatment system
  let waterUnits = [];
  let nextWaterUnitId = 1;
  let waterUnitSpawnTimer = 0;
  let selectedUnitId = null;

  const waterUnitStats = {
    activeCount: 0,
    spawnedTotal: 0,
    completedTotal: 0,
    rejectedTotal: 0,
    outOfBoundsCorrected: 0,
    byState: {
      raw: 0,
      aerating: 0,
      clarifying: 0,
      filtering: 0,
      disinfecting: 0,
      treated: 0,
    },
  };

  const chemicalUsage = {
    budget: 100,
    reserve: 100,
    usedThisLevel: 0,
    totalUsed: 0,
    doseRate: 1.55,
    status: "OPTIMAL",
  };

  // Dedicated Energy Display & power telemetry state
  const energy = {
    currentKW: 74,
    maxKW: 160,
    pumpKW: 24,
    treatmentKW: 50,
    budgetKWh: 280,
    reserveKWh: 280,
    reserveRatio: 1.0,
    totalKWh: 0,
    loadRatio: 0.46,
    efficiency: 96,
    status: "NOMINAL",
  };

  // Level 3 Dynamic / Movable Pipe Route State (Phase 13)
  const routeShift = {
    active: false,
    mode: "A", // "A" (Standard) | "B" (Elevated)
    intervalSec: 14,
    timerSec: 14,
    warningWindowSec: 3.5,
  };

  // Level 1 Calm Tutorial Guide (Phase 11)
  const tutorial = {
    active: true,
    step: 0, // 0: Intake, 1: Chemical, 2: Filtration, 3: Energy, 4: Done
    stepTimer: 0,
  };

  // Targeted ranges & limits for chemical consumption and energy usage (Phase 15)
  const RESOURCE_LIMITS = {
    CHEM_WARN_PCT: 25,
    ENERGY_LOAD_WARN_RATIO: 0.8,
    ENERGY_RESERVE_WARN_PCT: 25,
    WARNING_COOLDOWN_SEC: 4.5,
  };

  let resourceWarningCooldown = 0;

  // Final Output Tank water quality & resource-limit rules (Phase 10)
  const outputRules = {
    qualityOk: true,
    chemOk: true,
    energyOk: true,
    allCompliant: true,
    statusText: "COMPLIANT",
    badgeColor: PALETTE.okGreen,
  };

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

  const timers = {
    worldTime: 0,
    stateTimer: 0,
    shiftElapsed: 0,
    totalPlayTime: 0,
    levelDuration: 45,
    levelTimeRemaining: 45,
    warningPulse: 0,
  };

  const telemetry = {
    flowRate: 420,
    pressure: 3.4,
    purity: 99.6,
  };

  // Runtime interaction state
  let flowRamp = 0.48;
  let hoveredTarget = null; // { type: 'stage' | 'valve' | 'unit' | 'button', id: string }
  let selectedTarget = { type: "stage", id: "intake" };
  let failReason = "";
  let frameId = null;
  let lastTimestamp = 0;

  // Adjustable plant settings (controlled via keyboard or mouse buttons)
  const plantSettings = {
    pumpFlowPct: 100,
    chemDosePct: 100,
    minPct: 70,
    maxPct: 130,
    chemMinPct: 50,
    chemMaxPct: 150,
    stepPct: 10,
  };

  // Dedicated Chemical Treatment Stage evaluator (Phase 07)
  const chemicalTreatment = {
    recommendedDosePct: 100,
    doseDeltaPct: 0,
    tolerancePct: 12,
    rating: "EFFECTIVE", // "EFFECTIVE" | "UNDER-DOSED" | "OVER-DOSED"
    effectivenessPct: 98,
    progressPct: 0,
    wastedLiters: 0,
    purityImpact: 0,
    efficiencyImpact: 0,
    feedbackText: "EFFECTIVE DOSE",
    pulseTimer: 0,
  };

  // Dedicated Intake Regulator System (Phase 06)
  const intakeSystem = {
    gateOpenPct: 100, // Player-adjustable 30%–160%
    minGatePct: 30,
    maxGatePct: 160,
    stepPct: 10,
    optimalMinPct: 80,
    optimalMaxPct: 115,
    surgeThresholdPct: 135,
    riverWavePct: 0,
    effectiveRatePct: 100,
    currentFlowLps: 420,
    status: "OPTIMAL", // "LOW" | "OPTIMAL" | "HIGH" | "SURGE"
    efficiencyImpact: 0,
    purityPenalty: 0,
    warningText: "",
    stressSeconds: 0,
    gateVisualOpen: 1.0,
  };

  // Input guard state to prevent accidental rapid/repeated actions
  const inputGuard = {
    lastValveActionMs: 0,
    lastSettingActionMs: 0,
    lastStateSwitchMs: 0,
    blockedCount: 0,
  };

  // Transient feedback message shown in the lower control console
  const feedbackBanner = {
    text: "",
    color: PALETTE.accentCyan,
    timer: 0,
  };

  const particles = {
    bubbles: [],
    debris: [],
    sparkles: [],
    clouds: [],
  };

  const view = {
    cssWidth: 0,
    cssHeight: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  // ---------------------------------------------------------------------------
  // 5. DOM References
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    titleOverlay: document.getElementById("titleOverlay"),
    hudControls: document.getElementById("hudControls"),
    controlStrip: document.getElementById("controlStrip"),
    pauseOverlay: document.getElementById("pauseOverlay"),
    levelCompleteOverlay: document.getElementById("levelCompleteOverlay"),
    winOverlay: document.getElementById("winOverlay"),
    loseOverlay: document.getElementById("loseOverlay"),

    titleLevelCount: document.getElementById("titleLevelCount"),
    titleBestScore: document.getElementById("titleBestScore"),

    hudStatusDot: document.getElementById("hudStatusDot"),
    hudLevelPill: document.getElementById("hudLevelPill"),
    hudModePill: document.getElementById("hudModePill"),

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

    completeKicker: document.getElementById("completeKicker"),
    completeSubtitle: document.getElementById("completeSubtitle"),
    completeLevelScore: document.getElementById("completeLevelScore"),
    completeTotalScore: document.getElementById("completeTotalScore"),
    completeWaterLevel: document.getElementById("completeWaterLevel"),
    completeChemUsed: document.getElementById("completeChemUsed"),
    completeDelivered: document.getElementById("completeDelivered"),
    completeTimeLeft: document.getElementById("completeTimeLeft"),

    winFinalScore: document.getElementById("winFinalScore"),
    winBestScore: document.getElementById("winBestScore"),
    winPurity: document.getElementById("winPurity"),
    winChemUsed: document.getElementById("winChemUsed"),
    winWaterDelivered: document.getElementById("winWaterDelivered"),
    winTotalTime: document.getElementById("winTotalTime"),

    loseReason: document.getElementById("loseReason"),
    loseLevel: document.getElementById("loseLevel"),
    loseScore: document.getElementById("loseScore"),
    loseWaterLevel: document.getElementById("loseWaterLevel"),
    loseChemLeft: document.getElementById("loseChemLeft"),
    loseDelivered: document.getElementById("loseDelivered"),
    loseElapsed: document.getElementById("loseElapsed"),
  };

  // ---------------------------------------------------------------------------
  // 6. Data Builders & Persistence Helpers
  // ---------------------------------------------------------------------------
  function createTreatmentStages(startingLevel) {
    return STAGE_TEMPLATES.map((tpl, index) => {
      // Level 2+ uses a more complex multi-elevation chamber arrangement
      let yOffset = 0;
      if (currentLevelIndex >= 1) {
        if (tpl.id === "clarifier") {
          yOffset = -12;
        } else if (tpl.id === "filter") {
          yOffset = 10;
        }
      }
      return {
        ...tpl,
        y: tpl.y + yOffset,
        waterLevel: clamp(startingLevel + (2 - index) * 3, 35, 92),
        efficiency: 98.5 - index * 0.3,
        load: 0.45,
        isActive: true,
        boostTimer: 0,
        cooldownTimer: 0,
        pulseTimer: 0,
      };
    });
  }

  function createValves() {
    const baseList = currentLevelIndex >= 1
      ? VALVE_TEMPLATES.concat(EXTRA_VALVE_TEMPLATES)
      : VALVE_TEMPLATES;
    return baseList.map((tpl) => ({
      ...tpl,
      isOpen: tpl.id === "v6" ? false : true,
      openRatio: tpl.id === "v6" ? 0.0 : 1.0,
      wheelAngle: tpl.id === "v6" ? Math.PI * 0.5 : 0,
      status: tpl.id === "v6" ? "THROTTLED" : "OPEN",
    }));
  }

  function getValveFlowMultiplier() {
    if (!valves.length) {
      return 1;
    }
    let sum = 0;
    let count = 0;
    for (let i = 0; i < valves.length; i++) {
      if (valves[i].id === "v6" || valves[i].id === "v7") {
        continue;
      }
      sum += valves[i].openRatio;
      count += 1;
    }
    const base = count > 0 ? sum / count : 1;
    const v6 = valves.find((v) => v.id === "v6");
    const bypassBoost = v6 && v6.isOpen ? 0.18 : 0;
    return clamp(base + bypassBoost, 0.35, 1.25);
  }

  function loadBestScore() {
    try {
      const parsed = Number(window.localStorage.getItem("aquaworks_best_score"));
      if (Number.isFinite(parsed) && parsed > 0) {
        score.bestScore = Math.floor(parsed);
      }
    } catch (_err) {
      // Ignore storage access errors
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
      energy.totalKWh = 0;
      timers.totalPlayTime = 0;
    }

    waterLevel = currentLevel.startingWaterLevel;
    treatmentStages = createTreatmentStages(currentLevel.startingWaterLevel);
    valves = createValves();

    chemicalUsage.budget = currentLevel.chemicalBudget;
    chemicalUsage.reserve = currentLevel.chemicalBudget;
    chemicalUsage.usedThisLevel = 0;
    chemicalUsage.doseRate = currentLevel.chemicalBurnRate;
    chemicalUsage.status = "OPTIMAL";

    chemicalTreatment.recommendedDosePct = Math.round((96 + currentLevelIndex * 12) / 10) * 10;
    chemicalTreatment.doseDeltaPct = 100 - chemicalTreatment.recommendedDosePct;
    chemicalTreatment.rating = "EFFECTIVE";
    chemicalTreatment.effectivenessPct = 98;
    chemicalTreatment.progressPct = 0;
    chemicalTreatment.wastedLiters = 0;
    chemicalTreatment.purityImpact = 0;
    chemicalTreatment.efficiencyImpact = 0;
    chemicalTreatment.feedbackText = "EFFECTIVE DOSE";
    chemicalTreatment.pulseTimer = 0;

    energy.maxKW = currentLevel.maxEnergyKW;
    energy.currentKW = currentLevel.baseEnergyKW;
    energy.pumpKW = Math.round(currentLevel.baseEnergyKW * 0.35);
    energy.treatmentKW = Math.round(currentLevel.baseEnergyKW * 0.65);
    energy.budgetKWh = currentLevel.energyBudgetKWh;
    energy.reserveKWh = currentLevel.energyBudgetKWh;
    energy.reserveRatio = 1.0;
    energy.loadRatio = energy.currentKW / energy.maxKW;
    energy.efficiency = 96;
    energy.status = "OPTIMAL";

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
    selectedTarget = { type: "stage", id: "intake" };
    hoveredTarget = null;
    plantSettings.pumpFlowPct = 100;
    plantSettings.chemDosePct = 100;

    intakeSystem.gateOpenPct = 100;
    intakeSystem.riverWavePct = 0;
    intakeSystem.effectiveRatePct = 100;
    intakeSystem.currentFlowLps = currentLevel.intakeFlowRate * 10;
    intakeSystem.status = "OPTIMAL";
    intakeSystem.efficiencyImpact = 0;
    intakeSystem.purityPenalty = 0;
    intakeSystem.warningText = "";
    intakeSystem.stressSeconds = 0;
    intakeSystem.gateVisualOpen = 1.0;

    feedbackBanner.text = "";
    feedbackBanner.timer = 0;

    tutorial.active = currentLevelIndex === 0;
    tutorial.step = 0;
    tutorial.stepTimer = 0;

    routeShift.active = currentLevelIndex >= 2;
    routeShift.mode = "A";
    routeShift.timerSec = routeShift.intervalSec;
    applyRouteLayout("A");

    resetWaterUnits();
    seedInitialWaterUnits();
    syncHudLabels();
  }

  // ---------------------------------------------------------------------------
  // 6B. Water Unit Creation, Route Geometry & State Helpers
  // ---------------------------------------------------------------------------
  function resetWaterUnits() {
    waterUnits = [];
    nextWaterUnitId = 1;
    waterUnitSpawnTimer = 0;
    selectedUnitId = null;
    waterUnitStats.activeCount = 0;
    waterUnitStats.spawnedTotal = 0;
    waterUnitStats.completedTotal = 0;
    waterUnitStats.rejectedTotal = 0;
    waterUnitStats.outOfBoundsCorrected = 0;
    waterUnitStats.byState.raw = 0;
    waterUnitStats.byState.aerating = 0;
    waterUnitStats.byState.clarifying = 0;
    waterUnitStats.byState.filtering = 0;
    waterUnitStats.byState.disinfecting = 0;
    waterUnitStats.byState.treated = 0;
  }

  function createWaterUnit(options) {
    const opts = options || {};
    const routeIndex = opts.routeIndex !== undefined ? opts.routeIndex : 0;
    const pipe = PIPES[clamp(routeIndex, 0, PIPES.length - 1)];
    const startPt = pipe.points[0];

    const unit = {
      id: nextWaterUnitId++,
      x: startPt.x,
      y: startPt.y,
      radius: WATER_UNIT_CONFIG.BASE_RADIUS,
      phase: opts.phase || "pipe", // "pipe" | "chamber"
      routeIndex: routeIndex,
      segmentIndex: 0,
      segmentT: 0,
      stageIndex: opts.stageIndex !== undefined ? opts.stageIndex : -1,
      lastCompletedStageIndex: opts.stageIndex !== undefined ? opts.stageIndex - 1 : -1,
      state: opts.state || WATER_UNIT_STATES.RAW,
      purity: opts.purity !== undefined ? opts.purity : 34,
      isFiltered: opts.isFiltered || false,
      color: opts.color || STAGE_PROCESS_CONFIG[0].color,
      processProgress: opts.processProgress || 0,
      processDuration: opts.processDuration || STAGE_PROCESS_CONFIG[0].duration,
      entryX: startPt.x,
      entryY: startPt.y,
      exitX: startPt.x,
      exitY: startPt.y,
      wobblePhase: Math.random() * Math.PI * 2,
    };

    if (unit.phase === "chamber" && unit.stageIndex >= 0) {
      configureChamberPath(unit, unit.stageIndex);
      unit.processProgress = opts.processProgress || 0.25;
      positionUnitInChamber(unit);
    }

    waterUnits.push(unit);
    waterUnitStats.spawnedTotal += 1;
    return unit;
  }

  function seedInitialWaterUnits() {
    // Place a handful of starter units along the system so flow is immediately legible
    createWaterUnit({ routeIndex: 0, phase: "pipe", state: WATER_UNIT_STATES.RAW, purity: 32, color: STAGE_PROCESS_CONFIG[0].color });
    createWaterUnit({ phase: "chamber", stageIndex: 0, processProgress: 0.55, state: WATER_UNIT_STATES.RAW, purity: 42, color: STAGE_PROCESS_CONFIG[0].color });
    createWaterUnit({ phase: "chamber", stageIndex: 1, processProgress: 0.42, state: WATER_UNIT_STATES.AERATING, purity: 60, color: STAGE_PROCESS_CONFIG[1].color });
    createWaterUnit({ phase: "chamber", stageIndex: 2, processProgress: 0.5, state: WATER_UNIT_STATES.CLARIFYING, purity: 76, color: STAGE_PROCESS_CONFIG[2].color });
    createWaterUnit({ phase: "chamber", stageIndex: 3, processProgress: 0.48, state: WATER_UNIT_STATES.FILTERING, purity: 89, color: STAGE_PROCESS_CONFIG[3].color });
    refreshWaterUnitStats();
  }

  function getPipeSpeedForRoute(routeIndex) {
    const pipe = PIPES[routeIndex];
    const flowSetting = plantSettings.pumpFlowPct / 100;
    const baseSpeed = WATER_UNIT_CONFIG.PIPE_SPEED_PX * flowSetting * (0.78 + currentLevel.intakeFlowRate / 180);
    if (!pipe || !pipe.valveId) {
      return baseSpeed;
    }
    const valve = valves.find((v) => v.id === pipe.valveId);
    const mult = valve ? Math.max(0.2, valve.openRatio) : 1;
    return baseSpeed * mult;
  }

  function configureChamberPath(unit, stageIndex) {
    const expectedStage = clamp(unit.lastCompletedStageIndex + 1, 0, treatmentStages.length - 1);
    const safeStageIndex = stageIndex === expectedStage ? stageIndex : expectedStage;
    const cfg = STAGE_PROCESS_CONFIG[safeStageIndex];
    const inPipe = PIPES[safeStageIndex];
    const outPipe = PIPES[safeStageIndex + 1];
    const entryPt = inPipe.points[inPipe.points.length - 1];
    const exitPt = outPipe.points[0];

    unit.phase = "chamber";
    unit.stageIndex = safeStageIndex;
    unit.state = cfg.state;
    unit.processProgress = 0;
    unit.processDuration = cfg.duration / (0.85 + currentLevel.intakeFlowRate / 180);
    unit.entryX = entryPt.x;
    unit.entryY = entryPt.y;
    unit.exitX = exitPt.x;
    unit.exitY = exitPt.y;
    unit.color = cfg.color;
  }

  function positionUnitInChamber(unit) {
    const stage = treatmentStages[unit.stageIndex] || STAGE_TEMPLATES[unit.stageIndex];
    const t = clamp(unit.processProgress, 0, 1);
    const innerTop = stage.y + 14;
    const innerH = stage.h - 24;
    const fillRatio = clamp((stage.waterLevel || 70) / 100, 0.14, 0.92);
    const waterSurfaceY = innerTop + innerH * (1 - fillRatio) + 10;
    const floorY = innerTop + innerH - 12;

    // Linear horizontal travel strictly from exact entry pipe flange to exit pipe flange
    const baseX = unit.entryX + (unit.exitX - unit.entryX) * t;
    let baseY = unit.entryY + (unit.exitY - unit.entryY) * t;

    // Stage-specific realistic path inside the chamber interior
    const arc = Math.sin(t * Math.PI);
    if (stage.id === "aeration") {
      // Buoyant upward swirl through bubble column
      baseY -= arc * 26 + Math.sin(timers.worldTime * 3.2 + unit.wobblePhase) * 4;
    } else if (stage.id === "clarifier") {
      // Gentle downward settling curve before rising toward overflow weir
      baseY += arc * 22 + Math.sin(timers.worldTime * 1.4 + unit.wobblePhase) * 2;
    } else if (stage.id === "filter") {
      // Clearly percolate down through Carbon -> Sand -> Gravel media beds
      baseY += arc * 52;
    } else if (stage.id === "output") {
      // Smooth pass across UV-C lamp array
      baseY += Math.sin(t * Math.PI * 2 + unit.wobblePhase) * 10;
    } else {
      // Intake gentle ripple crossing bar screen
      baseY += Math.sin(timers.worldTime * 2.2 + unit.wobblePhase) * 5;
    }

    // Keep unit strictly inside the submerged interior of its chamber
    unit.x = clamp(baseX, stage.x + 12, stage.x + stage.w - 12);
    unit.y = clamp(baseY, Math.min(waterSurfaceY, floorY - 4), floorY);
  }

  function advanceUnitAlongPipe(unit, distancePx) {
    const pipe = PIPES[unit.routeIndex];
    if (!pipe) {
      return true;
    }
    const pts = pipe.points;
    let remaining = distancePx;

    while (remaining > 0 && unit.segmentIndex < pts.length - 1) {
      const a = pts[unit.segmentIndex];
      const b = pts[unit.segmentIndex + 1];
      const segDx = b.x - a.x;
      const segDy = b.y - a.y;
      const segLen = Math.hypot(segDx, segDy);

      if (segLen < 0.001) {
        unit.segmentIndex += 1;
        unit.segmentT = 0;
        continue;
      }

      const distLeft = segLen * (1 - unit.segmentT);
      if (remaining < distLeft) {
        unit.segmentT += remaining / segLen;
        unit.x = a.x + segDx * unit.segmentT;
        unit.y = a.y + segDy * unit.segmentT;
        return false;
      }

      remaining -= distLeft;
      unit.segmentIndex += 1;
      unit.segmentT = 0;
      unit.x = b.x;
      unit.y = b.y;
    }

    return unit.segmentIndex >= pts.length - 1;
  }

  function enforceUnitBounds(unit) {
    const minX = WATER_UNIT_CONFIG.PLAYABLE_MIN_X;
    const maxX = WATER_UNIT_CONFIG.PLAYABLE_MAX_X;
    const minY = WATER_UNIT_CONFIG.PLAYABLE_MIN_Y;
    const maxY = WATER_UNIT_CONFIG.PLAYABLE_MAX_Y;

    const clampedX = clamp(unit.x, minX, maxX);
    const clampedY = clamp(unit.y, minY, maxY);
    if (clampedX !== unit.x || clampedY !== unit.y) {
      unit.x = clampedX;
      unit.y = clampedY;
      waterUnitStats.outOfBoundsCorrected += 1;
    }
  }

  function refreshWaterUnitStats() {
    const counts = waterUnitStats.byState;
    counts.raw = 0;
    counts.aerating = 0;
    counts.clarifying = 0;
    counts.filtering = 0;
    counts.disinfecting = 0;
    counts.treated = 0;

    for (let i = 0; i < waterUnits.length; i++) {
      switch (waterUnits[i].state) {
        case WATER_UNIT_STATES.RAW:
          counts.raw += 1;
          break;
        case WATER_UNIT_STATES.AERATING:
          counts.aerating += 1;
          break;
        case WATER_UNIT_STATES.CLARIFYING:
          counts.clarifying += 1;
          break;
        case WATER_UNIT_STATES.FILTERING:
          counts.filtering += 1;
          break;
        case WATER_UNIT_STATES.DISINFECTING:
          counts.disinfecting += 1;
          break;
        case WATER_UNIT_STATES.TREATED:
          counts.treated += 1;
          break;
      }
    }
    waterUnitStats.activeCount = waterUnits.length;
  }

  function getIntakeStatusColor() {
    switch (intakeSystem.status) {
      case "OPTIMAL":
        return PALETTE.okGreen;
      case "SURGE":
        return PALETTE.alertRed;
      default:
        return PALETTE.warnAmber; // LOW or HIGH
    }
  }

  function updateIntakeSystem(dt) {
    // Calm steady river on Level 1 tutorial; natural fluctuation scales up on Levels 2–3
    const waveAmp = currentLevelIndex === 0 ? 0 : 4 + currentLevelIndex * 3.5;
    intakeSystem.riverWavePct =
      Math.sin(timers.worldTime * 0.42) * waveAmp +
      Math.cos(timers.worldTime * 0.21 + 1.1) * (waveAmp * 0.45);

    const effective = clamp(intakeSystem.gateOpenPct + intakeSystem.riverWavePct, 20, 180);
    intakeSystem.effectiveRatePct = effective;
    intakeSystem.currentFlowLps = currentLevel.intakeFlowRate * 10 * (effective / 100);

    // Smooth shutter visual animation
    const targetVisual = (intakeSystem.gateOpenPct - intakeSystem.minGatePct) /
      (intakeSystem.maxGatePct - intakeSystem.minGatePct);
    intakeSystem.gateVisualOpen += (targetVisual - intakeSystem.gateVisualOpen) * Math.min(1, dt * 8);

    // Determine processing performance impact from intake rate
    if (effective < intakeSystem.optimalMinPct) {
      const deficit = (intakeSystem.optimalMinPct - effective) / intakeSystem.optimalMinPct;
      intakeSystem.status = "LOW";
      intakeSystem.efficiencyImpact = -(0.6 + deficit * 2.2);
      intakeSystem.purityPenalty = deficit * 4.5;
      intakeSystem.warningText = "INTAKE LOW — STARVING PLANT";
      if (gameState === GAME_STATES.PLAYING) {
        intakeSystem.stressSeconds += dt;
      }
    } else if (effective >= intakeSystem.surgeThresholdPct) {
      const excess = (effective - intakeSystem.surgeThresholdPct) / 40;
      intakeSystem.status = "SURGE";
      intakeSystem.efficiencyImpact = -(1.8 + excess * 3.4);
      intakeSystem.purityPenalty = 3.2 + excess * 6.5;
      intakeSystem.warningText = "SURGE — EXCESSIVE INTAKE!";
      if (gameState === GAME_STATES.PLAYING) {
        intakeSystem.stressSeconds += dt;
      }
    } else if (effective > intakeSystem.optimalMaxPct) {
      const excess = (effective - intakeSystem.optimalMaxPct) / 25;
      intakeSystem.status = "HIGH";
      intakeSystem.efficiencyImpact = -(0.5 + excess * 1.4);
      intakeSystem.purityPenalty = excess * 2.8;
      intakeSystem.warningText = "HIGH INTAKE — REDUCED RETENTION";
      if (gameState === GAME_STATES.PLAYING) {
        intakeSystem.stressSeconds += dt * 0.5;
      }
    } else {
      intakeSystem.status = "OPTIMAL";
      intakeSystem.efficiencyImpact = 0.28;
      intakeSystem.purityPenalty = 0;
      intakeSystem.warningText = "";
      if (gameState === GAME_STATES.PLAYING) {
        intakeSystem.stressSeconds = Math.max(0, intakeSystem.stressSeconds - dt * 1.5);
      }
    }
  }

  function updateWaterUnits(dt, isActiveShift) {
    // Spawn new raw water units scaled directly by the Intake System gate opening
    const intakeFactor = clamp(intakeSystem.effectiveRatePct / 100, 0.3, 1.65);
    const spawnFactor = isActiveShift
      ? Math.max(0.35, getValveFlowMultiplier() * intakeFactor)
      : 0.55;
    const spawnInterval =
      (WATER_UNIT_CONFIG.SPAWN_INTERVAL_BASE / (0.8 + currentLevel.intakeFlowRate / 120)) /
      spawnFactor;

    waterUnitSpawnTimer += dt;
    if (waterUnitSpawnTimer >= spawnInterval && waterUnits.length < WATER_UNIT_CONFIG.MAX_ACTIVE) {
      waterUnitSpawnTimer = 0;
      createWaterUnit({
        routeIndex: 0,
        phase: "pipe",
        state: WATER_UNIT_STATES.RAW,
        purity: 34,
        color: STAGE_PROCESS_CONFIG[0].color,
      });
    }

    const surviving = [];
    for (let i = 0; i < waterUnits.length; i++) {
      const unit = waterUnits[i];

      if (unit.phase === "pipe") {
        const pipeSpeed = getPipeSpeedForRoute(unit.routeIndex) * (isActiveShift ? 1 : 0.6);
        const reachedEnd = advanceUnitAlongPipe(unit, pipeSpeed * dt);

        if (reachedEnd) {
          if (unit.routeIndex < treatmentStages.length) {
            // Enter the next treatment chamber cleanly from this exact pipe endpoint
            configureChamberPath(unit, unit.routeIndex);
            positionUnitInChamber(unit);
            enforceUnitBounds(unit);
            surviving.push(unit);
          } else {
            // Exited the final city output pipe: enforce Output Tank quality & resource rules
            const minPassPurity = currentLevel.targetPurity - 4;
            if (unit.isFiltered && unit.purity >= minPassPurity) {
              waterUnitStats.completedTotal += 1;
              if (isActiveShift) {
                const pts = outputRules.allCompliant ? 45 : 18;
                score.levelScore += Math.round(pts * currentLevel.scoreMultiplier);
              }
            } else {
              waterUnitStats.rejectedTotal += 1;
              if (isActiveShift) {
                showFeedback("UNTREATED WATER REJECTED!", PALETTE.alertRed);
              }
            }
            if (selectedUnitId === unit.id) {
              selectedUnitId = null;
              selectedTarget = { type: "stage", id: "output" };
            }
          }
        } else {
          enforceUnitBounds(unit);
          surviving.push(unit);
        }
      } else {
        // Inside a treatment tank/chamber: process water smoothly
        // Excessive intake rushes water through with reduced retention time
        const cfg = STAGE_PROCESS_CONFIG[unit.stageIndex];
        const stage = treatmentStages[unit.stageIndex];
        const retentionSpeed = isActiveShift
          ? clamp(intakeSystem.effectiveRatePct / 100, 0.55, 1.55)
          : 0.6;
        unit.processProgress += (dt * retentionSpeed) / unit.processDuration;

        // Gradually improve unit quality as it passes through filtration & other chambers
        const baseTarget =
          cfg.targetPurity * ((stage ? stage.efficiency : 98) / 100) -
          intakeSystem.purityPenalty * 0.6;
        if (unit.stageIndex === 3) {
          // Filtration stage gradually scrubs turbidity from entry quality up to ~93%
          const filterQualityCap = clamp(baseTarget * (0.85 + 0.15 * (chemicalTreatment.effectivenessPct / 100)), 72, 95);
          const gradPurity = 74 + (filterQualityCap - 74) * clamp(unit.processProgress, 0, 1);
          unit.purity += (gradPurity - unit.purity) * Math.min(1, dt * 3.0);
        } else {
          unit.purity += (baseTarget - unit.purity) * Math.min(1, dt * 1.8);
        }
        unit.color = cfg.color;

        if (unit.processProgress >= 1) {
          if (unit.stageIndex === 3 && unit.purity >= 82) {
            unit.isFiltered = true;
          }
          // Mark stage completed so it can never be processed twice
          unit.lastCompletedStageIndex = Math.max(unit.lastCompletedStageIndex, unit.stageIndex);
          // Leave chamber via the exact next outgoing pipe route
          const nextRouteIndex = clamp(unit.stageIndex + 1, 0, PIPES.length - 1);
          unit.phase = "pipe";
          unit.routeIndex = nextRouteIndex;
          unit.segmentIndex = 0;
          unit.segmentT = 0;
          if (nextRouteIndex >= treatmentStages.length) {
            unit.state = WATER_UNIT_STATES.TREATED;
            unit.color = "#d4fcff";
          }
          const startPt = PIPES[nextRouteIndex].points[0];
          unit.x = startPt.x;
          unit.y = startPt.y;
        } else {
          positionUnitInChamber(unit);
        }

        enforceUnitBounds(unit);
        surviving.push(unit);
      }
    }

    waterUnits = surviving;
    refreshWaterUnitStats();
  }

  function initParticles() {
    const aer = STAGE_TEMPLATES[1];
    particles.bubbles = [];
    for (let i = 0; i < 40; i++) {
      particles.bubbles.push({
        x: aer.x + 18 + Math.random() * (aer.w - 36),
        y: aer.y + 42 + Math.random() * (aer.h - 62),
        r: 1.8 + Math.random() * 3.6,
        speed: 32 + Math.random() * 44,
        wobble: Math.random() * Math.PI * 2,
        wobbleAmp: 2 + Math.random() * 3.8,
      });
    }

    const intake = STAGE_TEMPLATES[0];
    particles.debris = [];
    for (let i = 0; i < 18; i++) {
      particles.debris.push({
        x: intake.x + 18 + Math.random() * (intake.w - 36),
        y: intake.y + 52 + Math.random() * (intake.h - 70),
        r: 1.6 + Math.random() * 2.6,
        speedX: 8 + Math.random() * 14,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    const out = STAGE_TEMPLATES[4];
    particles.sparkles = [];
    for (let i = 0; i < 18; i++) {
      particles.sparkles.push({
        x: out.x + 20 + Math.random() * (out.w - 40),
        y: out.y + 48 + Math.random() * (out.h - 72),
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 2.2,
        size: 2.2 + Math.random() * 2.8,
      });
    }

    particles.clouds = [
      { x: 140, y: 196, w: 165, h: 28, speed: 5.5 },
      { x: 520, y: 184, w: 210, h: 32, speed: 4.2 },
      { x: 960, y: 202, w: 175, h: 28, speed: 5.0 },
    ];
  }

  // ---------------------------------------------------------------------------
  // 7. State Transitions & UI Sync
  // ---------------------------------------------------------------------------
  function hideAllOverlays() {
    ui.titleOverlay.classList.add("is-hidden");
    ui.pauseOverlay.classList.add("is-hidden");
    ui.levelCompleteOverlay.classList.add("is-hidden");
    ui.winOverlay.classList.add("is-hidden");
    ui.loseOverlay.classList.add("is-hidden");
    ui.hudControls.classList.add("is-hidden");
    ui.controlStrip.classList.add("is-hidden");
  }

  function syncHudLabels() {
    ui.hudLevelPill.textContent =
      "LVL " + currentLevel.levelNumber + " / " + LEVEL_SETTINGS.length;
    ui.titleLevelCount.textContent = LEVEL_SETTINGS.length + " Levels";
    ui.titleBestScore.textContent = formatNumber(score.bestScore);
  }

  function populateLevelCompleteScreen() {
    const diffLabel =
      currentLevel.scoreMultiplier >= 1.5 ? "EXPERT" : currentLevel.scoreMultiplier >= 1.25 ? "HARD" : "TUTORIAL";
    ui.completeKicker.textContent =
      "SHIFT " + currentLevel.levelNumber + " (" + diffLabel + ") COMPLETE  •  " + currentLevel.name.toUpperCase();
    ui.completeSubtitle.textContent =
      "Preserved total score: " + formatNumber(score.totalScore) + " pts. Next shift raises demand & difficulty.";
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
      chemicalUsage.budget > 0 ? (chemicalUsage.reserve / chemicalUsage.budget) * 100 : 0;

    ui.loseReason.textContent =
      failReason || "Critical operating threshold breached before shift target was met.";
    ui.loseLevel.textContent = currentLevel.levelNumber + " / " + LEVEL_SETTINGS.length;
    ui.loseScore.textContent = formatNumber(score.totalScore + score.levelScore);
    ui.loseWaterLevel.textContent = Math.round(waterLevel) + "%";
    ui.loseChemLeft.textContent = Math.max(0, Math.round(chemPct)) + "%";
    ui.loseDelivered.textContent = formatNumber(score.cleanWaterDelivered) + " L";
    ui.loseElapsed.textContent = formatTimer(timers.shiftElapsed);
  }

  function setGameState(nextState) {
    gameState = nextState;
    timers.stateTimer = 0;
    inputGuard.lastStateSwitchMs = performance.now();

    hideAllOverlays();
    canvas.classList.remove("is-interactive");
    syncHudLabels();

    switch (nextState) {
      case GAME_STATES.TITLE:
        hoveredTarget = null;
        ui.titleOverlay.classList.remove("is-hidden");
        break;

      case GAME_STATES.PLAYING:
        ui.hudControls.classList.remove("is-hidden");
        ui.controlStrip.classList.remove("is-hidden");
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

  function showFeedback(text, color) {
    feedbackBanner.text = text;
    feedbackBanner.color = color || PALETTE.accentCyan;
    feedbackBanner.timer = 1.8;
  }

  function toggleValve(valveId) {
    const now = performance.now();
    if (now - inputGuard.lastValveActionMs < INPUT_COOLDOWNS.VALVE_TOGGLE_MS) {
      inputGuard.blockedCount += 1;
      return false;
    }
    const valve = valves.find((v) => v.id === valveId);
    if (!valve) {
      return false;
    }
    inputGuard.lastValveActionMs = now;
    valve.isOpen = !valve.isOpen;
    valve.openRatio = valve.isOpen ? 1.0 : 0.55;
    valve.status = valve.isOpen ? "OPEN" : "THROTTLED";
    selectedUnitId = null;
    selectedTarget = { type: "valve", id: valve.id };
    showFeedback(valve.code + " " + valve.status, valve.isOpen ? PALETTE.okGreen : PALETTE.warnAmber);
    return true;
  }

  function activateStage(stageId) {
    const stage = treatmentStages.find((s) => s.id === stageId);
    if (!stage) {
      return false;
    }
    selectedUnitId = null;
    selectedTarget = { type: "stage", id: stage.id };

    if (stage.cooldownTimer > 0) {
      inputGuard.blockedCount += 1;
      showFeedback(stage.shortLabel + " COOLING (" + stage.cooldownTimer.toFixed(1) + "s)", PALETTE.warnAmber);
      return false;
    }

    stage.efficiency = clamp(stage.efficiency + 14, 72, 99.9);
    stage.boostTimer = INPUT_COOLDOWNS.STAGE_BOOST_SEC;
    stage.cooldownTimer = INPUT_COOLDOWNS.STAGE_ACTIVATE_SEC;
    stage.pulseTimer = 0.75;
    score.levelScore += Math.round(35 * currentLevel.scoreMultiplier);
    showFeedback(stage.shortLabel + " ACTIVATED +BOOST", PALETTE.okGreen);
    return true;
  }

  function getChemRatingColor() {
    if (chemicalTreatment.rating === "EFFECTIVE") {
      return PALETTE.okGreen;
    }
    return chemicalTreatment.rating === "UNDER-DOSED" ? PALETTE.alertRed : PALETTE.warnAmber;
  }

  function evaluateChemicalTreatment(dt) {
    // Recommended dose rises with incoming river flow & level turbidity load
    const levelTurbidityBase = 96 + currentLevelIndex * 12;
    const intakeDemandOffset = (intakeSystem.effectiveRatePct - 100) * 0.55;
    const rawRecommended = clamp(levelTurbidityBase + intakeDemandOffset, 60, 145);
    chemicalTreatment.recommendedDosePct = Math.round(rawRecommended / 5) * 5;

    const delta = plantSettings.chemDosePct - chemicalTreatment.recommendedDosePct;
    chemicalTreatment.doseDeltaPct = delta;

    const prevRating = chemicalTreatment.rating;
    if (Math.abs(delta) <= chemicalTreatment.tolerancePct) {
      chemicalTreatment.rating = "EFFECTIVE";
      chemicalTreatment.effectivenessPct = clamp(99 - Math.abs(delta) * 0.45, 92, 99.8);
      chemicalTreatment.purityImpact = 0.6;
      chemicalTreatment.efficiencyImpact = 0.35;
      chemicalTreatment.feedbackText = "EFFECTIVE — OPTIMAL TREATMENT";
    } else if (delta < -chemicalTreatment.tolerancePct) {
      const deficit = Math.min(1, (Math.abs(delta) - chemicalTreatment.tolerancePct) / 45);
      chemicalTreatment.rating = "UNDER-DOSED";
      chemicalTreatment.effectivenessPct = clamp(78 - deficit * 36, 35, 80);
      chemicalTreatment.purityImpact = -(2.4 + deficit * 5.2);
      chemicalTreatment.efficiencyImpact = -(0.8 + deficit * 1.9);
      chemicalTreatment.feedbackText = "UNDER-DOSED — NEED ~" + chemicalTreatment.recommendedDosePct + "%";
    } else {
      const excess = Math.min(1, (delta - chemicalTreatment.tolerancePct) / 45);
      chemicalTreatment.rating = "OVER-DOSED";
      chemicalTreatment.effectivenessPct = clamp(82 - excess * 22, 55, 84);
      chemicalTreatment.purityImpact = -(1.1 + excess * 2.8);
      chemicalTreatment.efficiencyImpact = -(0.35 + excess * 0.9);
      chemicalTreatment.feedbackText = "OVER-DOSED — WASTING CHEM";
    }

    if (prevRating !== chemicalTreatment.rating) {
      chemicalTreatment.pulseTimer = 0.9;
      if (gameState === GAME_STATES.PLAYING) {
        showFeedback(
          chemicalTreatment.rating + " (TGT " + chemicalTreatment.recommendedDosePct + "%)",
          getChemRatingColor()
        );
      }
    }

    if (dt > 0 && chemicalTreatment.pulseTimer > 0) {
      chemicalTreatment.pulseTimer = Math.max(0, chemicalTreatment.pulseTimer - dt);
    }

    chemicalTreatment.progressPct =
      currentLevel.targetWaterDelivered > 0
        ? clamp((score.cleanWaterDelivered / currentLevel.targetWaterDelivered) * 100, 0, 100)
        : 0;
  }

  function applyRecommendedChemDose() {
    const snapped = clamp(
      Math.round(chemicalTreatment.recommendedDosePct / plantSettings.stepPct) * plantSettings.stepPct,
      plantSettings.chemMinPct,
      plantSettings.chemMaxPct
    );
    plantSettings.chemDosePct = snapped;
    evaluateChemicalTreatment(0);
    chemicalTreatment.pulseTimer = 0.9;
    showFeedback("CHEM MATCHED " + snapped + "% • EFFECTIVE!", PALETTE.okGreen);
  }

  function activateSelectedControl() {
    if (!selectedTarget) {
      return;
    }
    if (selectedTarget.type === "chem") {
      applyRecommendedChemDose();
    } else if (selectedTarget.type === "valve") {
      toggleValve(selectedTarget.id);
    } else if (selectedTarget.type === "stage") {
      activateStage(selectedTarget.id);
    } else if (selectedTarget.type === "unit") {
      const unit = waterUnits.find((u) => u.id === selectedTarget.id);
      if (unit && unit.stageIndex >= 0) {
        activateStage(treatmentStages[unit.stageIndex].id);
      }
    }
  }

  function cycleControlSelection(step) {
    const len = CONTROL_SEQUENCE.length;
    let idx = CONTROL_SEQUENCE.findIndex(
      (c) => selectedTarget && c.type === selectedTarget.type && c.id === selectedTarget.id
    );
    if (idx === -1) {
      idx = step >= 0 ? -1 : 0;
    }
    const next = CONTROL_SEQUENCE[(idx + step + len) % len];
    selectedUnitId = null;
    selectedTarget = { type: next.type, id: next.id };
  }

  function cycleValveSelection() {
    const currentIdx =
      selectedTarget && selectedTarget.type === "valve"
        ? valves.findIndex((v) => v.id === selectedTarget.id)
        : -1;
    const next = valves[(currentIdx + 1) % valves.length];
    selectedUnitId = null;
    selectedTarget = { type: "valve", id: next.id };
  }

  function selectStageByNumber(num) {
    const stage = treatmentStages[num - 1];
    if (!stage) {
      return;
    }
    selectedUnitId = null;
    selectedTarget = { type: "stage", id: stage.id };
  }

  function adjustPlantSetting(settingKey, delta) {
    const now = performance.now();
    if (now - inputGuard.lastSettingActionMs < INPUT_COOLDOWNS.SETTING_STEP_MS) {
      inputGuard.blockedCount += 1;
      return;
    }
    inputGuard.lastSettingActionMs = now;

      if (settingKey === "intake") {
        const next = clamp(intakeSystem.gateOpenPct + delta, intakeSystem.minGatePct, intakeSystem.maxGatePct);
        if (next !== intakeSystem.gateOpenPct) {
          intakeSystem.gateOpenPct = next;
          const lps = Math.round(currentLevel.intakeFlowRate * 10 * (next / 100));
          showFeedback("INTAKE " + next + "% (" + lps + " L/s)", getIntakeStatusColor());
        }
      } else if (settingKey === "pumpFlow") {
        const next = clamp(plantSettings.pumpFlowPct + delta, plantSettings.minPct, plantSettings.maxPct);
        if (next !== plantSettings.pumpFlowPct) {
          plantSettings.pumpFlowPct = next;
          showFeedback("PUMP FLOW " + next + "%", PALETTE.accentCyan);
        }
      } else if (settingKey === "chemDose") {
        const next = clamp(plantSettings.chemDosePct + delta, plantSettings.chemMinPct, plantSettings.chemMaxPct);
        if (next !== plantSettings.chemDosePct) {
          plantSettings.chemDosePct = next;
          evaluateChemicalTreatment(0);
          chemicalTreatment.pulseTimer = 0.75;
          showFeedback(
            "CHEM " + next + "% • " + chemicalTreatment.rating + " (TGT " + chemicalTreatment.recommendedDosePct + "%)",
            getChemRatingColor()
          );
        }
      }
  }

  function completeCurrentLevel(isPreview) {
    const timeBonus = Math.round(timers.levelTimeRemaining * 15 * currentLevel.scoreMultiplier);
    const chemBonus = Math.round(chemicalUsage.reserve * 8 * currentLevel.scoreMultiplier);
    const energyBonus = Math.round(energy.reserveKWh * 4 * currentLevel.scoreMultiplier);
    const efficiencyBonus = outputRules.chemOk && outputRules.energyOk
      ? Math.round(250 * currentLevel.scoreMultiplier)
      : 0;
    score.levelScore += timeBonus + chemBonus + energyBonus + efficiencyBonus;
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
  // 8. Reusable Update Functions
  // ---------------------------------------------------------------------------
  function update(dt) {
    timers.stateTimer += dt;

    if (gameState === GAME_STATES.PAUSED) {
      return;
    }

    const valveFactor = getValveFlowMultiplier();
    const intakeFactor = clamp(intakeSystem.effectiveRatePct / 100, 0.35, 1.65);
    const targetRamp = gameState === GAME_STATES.PLAYING ? valveFactor * Math.min(1.45, intakeFactor) : 0.48;
    flowRamp += (targetRamp - flowRamp) * Math.min(1, dt * 3.0);

    const animDt = dt * flowRamp;
    timers.worldTime += animDt;

    updateIntakeSystem(dt);
    evaluateChemicalTreatment(dt);
    evaluateOutputTankRules();
    checkResourceWarnings(dt);
    updateTutorial(dt);
    updateDynamicRouteShift(dt);
    updateParticles(dt, animDt);
    updateValves(dt);
    updateWaterUnits(dt, gameState === GAME_STATES.PLAYING);
    updateEnergy(dt);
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

    if (feedbackBanner.timer > 0) {
      feedbackBanner.timer = Math.max(0, feedbackBanner.timer - dt);
    }

    for (let i = 0; i < treatmentStages.length; i++) {
      const s = treatmentStages[i];
      if (s.boostTimer > 0) {
        s.boostTimer = Math.max(0, s.boostTimer - dt);
      }
      if (s.cooldownTimer > 0) {
        s.cooldownTimer = Math.max(0, s.cooldownTimer - dt);
      }
      if (s.pulseTimer > 0) {
        s.pulseTimer = Math.max(0, s.pulseTimer - dt);
      }
    }
  }

  function updateValves(dt) {
    for (let i = 0; i < valves.length; i++) {
      const v = valves[i];
      const targetAngle = v.isOpen ? 0 : Math.PI * 0.5;
      v.wheelAngle += (targetAngle - v.wheelAngle) * Math.min(1, dt * 8);
    }
  }

  function updateEnergy(dt) {
    const throttledCount = valves.filter((v) => !v.isOpen).length;
    const boostedCount = treatmentStages.filter((s) => s.boostTimer > 0).length;
    const flowSetting = plantSettings.pumpFlowPct / 100;
    const valveMult = getValveFlowMultiplier();

    // Pumps draw quadratically more power at high speed + extra head resistance from throttled valves
    const v7 = valves.find((v) => v.id === "v7");
    const recircDraw = v7 && v7.isOpen ? 12 : 0;
    const pumpDraw =
      currentLevel.baseEnergyKW * 0.32 * (flowSetting * flowSetting) * (0.5 + 0.5 * valveMult) +
      throttledCount * 11 +
      recircDraw;

    // Treatment equipment (aeration blowers, clarifier rake, UV-C lamps) scales with intake & boosts
    const intakeLoad = Math.max(0, (intakeSystem.effectiveRatePct - 80) / 100) * 28;
    const boostLoad = boostedCount * 18;
    const pulse = Math.sin(timers.worldTime * 1.6) * 3.5;
    const treatmentDraw = currentLevel.baseEnergyKW * 0.58 + intakeLoad + boostLoad;

    energy.pumpKW = Math.round(pumpDraw);
    energy.treatmentKW = Math.round(treatmentDraw);
    energy.currentKW = clamp(pumpDraw + treatmentDraw + pulse, 20, energy.maxKW);
    energy.loadRatio = energy.currentKW / energy.maxKW;
    energy.efficiency = clamp(98 - throttledCount * 6.5 - (energy.loadRatio > 0.8 ? 4 : 0), 62, 99);

    if (gameState === GAME_STATES.PLAYING) {
      const usedKWh = (energy.currentKW * dt) / 18;
      energy.totalKWh += usedKWh;
      energy.reserveKWh = Math.max(0, energy.reserveKWh - usedKWh);
    }

    energy.reserveRatio = energy.budgetKWh > 0 ? energy.reserveKWh / energy.budgetKWh : 0;

    if (energy.reserveRatio < 0.22) {
      energy.status = "LOW POWER";
    } else if (energy.loadRatio < 0.65) {
      energy.status = "OPTIMAL";
    } else if (energy.loadRatio < 0.85) {
      energy.status = "HIGH LOAD";
    } else {
      energy.status = "PEAK";
    }
  }

  function updateParticles(dt, animDt) {
    for (let i = 0; i < particles.clouds.length; i++) {
      const c = particles.clouds[i];
      c.x += c.speed * animDt;
      if (c.x - c.w * 0.5 > WORLD.WIDTH + 80) {
        c.x = -c.w * 0.6;
      }
    }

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

    for (let i = 0; i < particles.sparkles.length; i++) {
      particles.sparkles[i].phase += particles.sparkles[i].speed * dt;
    }
  }

  function updateTreatmentStages(dt) {
    let efficiencySum = 0;
    const wave = Math.sin(timers.worldTime * 0.8);

    for (let i = 0; i < treatmentStages.length; i++) {
      const stage = treatmentStages[i];
      const drift = Math.sin(timers.worldTime * 0.55 + i * 1.3) * 0.25;
      const intakeDelta = intakeSystem.efficiencyImpact * (i === 0 ? 1.2 : 0.85);
      const chemDelta = i === 1 || i === 2 ? chemicalTreatment.efficiencyImpact : chemicalTreatment.efficiencyImpact * 0.35;
      stage.efficiency = clamp(
        stage.efficiency - currentLevel.stageEfficiencyDecay * 0.14 * dt + (intakeDelta + chemDelta) * dt + drift * dt * 0.4,
        66,
        99.9
      );

      const stageTarget = clamp(waterLevel + (2 - i) * 2.2 + wave * 1.8, 12, 96);
      stage.waterLevel += (stageTarget - stage.waterLevel) * Math.min(1, dt * 2.2);
      stage.load = clamp(0.35 + (intakeSystem.effectiveRatePct / 100) * 0.45, 0.2, 1.0);

      if (stage.efficiency >= 92) {
        stage.status = STAGE_TEMPLATES[i].status;
      } else if (stage.efficiency >= 82) {
        stage.status = "MONITOR";
      } else {
        stage.status = "OVERLOAD/LOW";
      }
      efficiencySum += stage.efficiency;
    }

    const avgEff = efficiencySum / treatmentStages.length;
    const chemFactor = chemicalUsage.reserve > 10 ? 1.0 : 0.94;
    const v6 = valves.find((v) => v.id === "v6");
    const v7 = valves.find((v) => v.id === "v7");
    const branchPurityDelta = (v6 && v6.isOpen ? -1.4 : 0) + (v7 && v7.isOpen ? 1.2 : 0);
    score.currentPurity = clamp(
      avgEff * 1.01 * chemFactor - intakeSystem.purityPenalty + chemicalTreatment.purityImpact + branchPurityDelta,
      78,
      99.9
    );
    score.avgPuritySum += score.currentPurity;
    score.avgPuritySamples += 1;
  }

  function updateChemicalUsage(dt) {
    const valveFactor = getValveFlowMultiplier();
    const intakeMult = clamp(intakeSystem.effectiveRatePct / 100, 0.45, 1.6);
    const doseMult = plantSettings.chemDosePct / 100;
    const wastePenalty = chemicalTreatment.rating === "OVER-DOSED" ? 1.32 : 1.0;
    const consumed = chemicalUsage.doseRate * doseMult * intakeMult * wastePenalty * (0.4 + 0.6 * valveFactor) * dt;
    chemicalUsage.usedThisLevel += consumed;
    chemicalUsage.reserve = Math.max(0, chemicalUsage.reserve - consumed);

    // Track exact liters wasted whenever over-dosing past target + tolerance
    if (chemicalTreatment.rating === "OVER-DOSED") {
      const excessRatio = Math.max(0, (plantSettings.chemDosePct - (chemicalTreatment.recommendedDosePct + chemicalTreatment.tolerancePct)) / 100);
      chemicalTreatment.wastedLiters += chemicalUsage.doseRate * (excessRatio + 0.15) * dt;
    }

    const pct = (chemicalUsage.reserve / chemicalUsage.budget) * 100;
    chemicalUsage.status = pct > 45 ? "OPTIMAL" : pct > 20 ? "LOW" : "CRITICAL";
  }

  function updateWaterLevelAndScore(dt) {
    const valveFactor = getValveFlowMultiplier();
    const flowMult = plantSettings.pumpFlowPct / 100;
    const intakeRatio = intakeSystem.effectiveRatePct / 100;

    // Excessive intake pushes water level up toward overflow; insufficient intake starves the plant
    const inflowDelta = (intakeRatio - 1.0) * 7.5;
    const outflowDelta = (valveFactor * flowMult - 1.0) * -2.8;
    const balanceWave = Math.sin(timers.shiftElapsed * 0.45) * 0.8 + inflowDelta + outflowDelta;
    waterLevel = clamp(waterLevel + balanceWave * dt, 0, 100);

    const doseEffectiveness = chemicalTreatment.effectivenessPct / 100;
    const throughputFactor = Math.min(intakeRatio, 1.25) * valveFactor * flowMult;
    const isQualityAcceptable = score.currentPurity >= currentLevel.targetPurity - 5;

    // Untreated water cannot be counted as successfully processed
    if (isQualityAcceptable) {
      const deliveredThisFrame =
        currentLevel.intakeFlowRate * throughputFactor * ((score.currentPurity / 100) * (0.72 + 0.28 * doseEffectiveness)) * dt;
      score.cleanWaterDelivered += deliveredThisFrame;
      const stabilityBonus =
        (intakeSystem.status === "OPTIMAL" ? 1.08 : 0.88) *
        (chemicalTreatment.rating === "EFFECTIVE" ? 1.12 : 0.86);
      score.levelScore += Math.round(deliveredThisFrame * 2.2 * currentLevel.scoreMultiplier * stabilityBonus);
    }
  }

  function applyRouteLayout(mode) {
    // Shift PIPES[3] (Clarifier->Filter) and PIPES[4] (Filter->Output) + their valves V3/V4
    const p3y = mode === "B" ? 356 : 396;
    const p4y = mode === "B" ? 446 : 408;

    PIPES[3].points[2].y = p3y;
    PIPES[3].points[3].y = p3y;
    PIPES[4].points[2].y = p4y;
    PIPES[4].points[3].y = p4y;

    const v3 = valves.find((v) => v.id === "v3");
    const v4 = valves.find((v) => v.id === "v4");
    if (v3) {
      v3.y = p3y;
    }
    if (v4) {
      v4.y = p4y;
    }

    // Re-sync any water units currently inside PIPES[3] or PIPES[4] so routing stays consistent
    for (let i = 0; i < waterUnits.length; i++) {
      const u = waterUnits[i];
      if (u.phase === "pipe" && (u.routeIndex === 3 || u.routeIndex === 4)) {
        const pts = PIPES[u.routeIndex].points;
        const idx = clamp(u.segmentIndex, 0, pts.length - 2);
        const a = pts[idx];
        const b = pts[idx + 1];
        u.x = a.x + (b.x - a.x) * u.segmentT;
        u.y = a.y + (b.y - a.y) * u.segmentT;
        enforceUnitBounds(u);
      } else if (u.phase === "chamber" && (u.stageIndex === 2 || u.stageIndex === 3 || u.stageIndex === 4)) {
        const inPipe = PIPES[u.stageIndex];
        const outPipe = PIPES[u.stageIndex + 1];
        u.entryX = inPipe.points[inPipe.points.length - 1].x;
        u.entryY = inPipe.points[inPipe.points.length - 1].y;
        u.exitX = outPipe.points[0].x;
        u.exitY = outPipe.points[0].y;
        positionUnitInChamber(u);
      }
    }
  }

  function updateDynamicRouteShift(dt) {
    if (!routeShift.active || gameState !== GAME_STATES.PLAYING) {
      return;
    }
    routeShift.timerSec -= dt;
    if (routeShift.timerSec <= 0) {
      routeShift.mode = routeShift.mode === "A" ? "B" : "A";
      routeShift.timerSec = routeShift.intervalSec;
      applyRouteLayout(routeShift.mode);
      showFeedback("ROUTE SHIFTED TO " + routeShift.mode, PALETTE.accentCyan);
    }
  }

  function drawRouteShiftBanner() {
    if (!routeShift.active || gameState !== GAME_STATES.PLAYING) {
      return;
    }
    const isWarning = routeShift.timerSec <= routeShift.warningWindowSec;
    const nextMode = routeShift.mode === "A" ? "B" : "A";
    const text = isWarning
      ? "ROUTE SHIFTING TO " + nextMode + " IN " + routeShift.timerSec.toFixed(1) + "s..."
      : "ADVANCED LAYOUT • ROUTE " + routeShift.mode + " ACTIVE  (NEXT SHIFT " + Math.ceil(routeShift.timerSec) + "s)";

    const bw = 470;
    const bh = 24;
    const bx = (WORLD.WIDTH - bw) * 0.5;
    const by = 204;

    ctx.save();
    ctx.fillStyle = "rgba(10, 26, 40, 0.9)";
    ctx.strokeStyle = isWarning ? PALETTE.warnAmber : PALETTE.accentCyan;
    ctx.lineWidth = isWarning ? 1.6 : 1.2;
    drawRoundedRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isWarning ? PALETTE.warnAmber : PALETTE.textBright;
    ctx.fillText(text, WORLD.WIDTH * 0.5, by + bh * 0.5 + 0.5);
    ctx.restore();
  }

  function updateTutorial(dt) {
    if (!tutorial.active || gameState !== GAME_STATES.PLAYING || tutorial.step >= 4) {
      return;
    }
    tutorial.stepTimer += dt;
    if (tutorial.step === 0 && intakeSystem.status === "OPTIMAL" && tutorial.stepTimer >= 2.5) {
      tutorial.step = 1;
      tutorial.stepTimer = 0;
      showFeedback("STEP 1 DONE • CHECK CHEM DOSE!", PALETTE.okGreen);
    } else if (tutorial.step === 1 && chemicalTreatment.rating === "EFFECTIVE" && tutorial.stepTimer >= 2.5) {
      tutorial.step = 2;
      tutorial.stepTimer = 0;
      showFeedback("STEP 2 DONE • CHECK FILTRATION!", PALETTE.okGreen);
    } else if (
      tutorial.step === 2 &&
      ((selectedTarget && selectedTarget.id === "filter") || score.currentPurity >= 95) &&
      tutorial.stepTimer >= 2.5
    ) {
      tutorial.step = 3;
      tutorial.stepTimer = 0;
      showFeedback("STEP 3 DONE • BALANCE ENERGY!", PALETTE.okGreen);
    } else if (tutorial.step === 3 && energy.loadRatio < 0.85 && outputRules.allCompliant && tutorial.stepTimer >= 2.5) {
      tutorial.step = 4;
      tutorial.stepTimer = 0;
      showFeedback("TUTORIAL COMPLETE!", PALETTE.okGreen);
    }
  }

  function drawTutorialBanner() {
    if (!tutorial.active || gameState !== GAME_STATES.PLAYING) {
      return;
    }
    const messages = [
      "TUTORIAL 1/4 • INTAKE: Use , / . (or INTAKE −/+) to keep flow OPTIMAL (80–115%).",
      "TUTORIAL 2/4 • CHEMICAL: Adjust CHEM DOSE (−/=) to match TGT " + chemicalTreatment.recommendedDosePct + "%.",
      "TUTORIAL 3/4 • FILTRATION: Press 4 to inspect Filter Chamber & E to boost quality.",
      "TUTORIAL 4/4 • ENERGY: Balance PUMP FLOW (↑↓) so ⚡ ENERGY stays <85% kW.",
      "TUTORIAL COMPLETE • Deliver " + formatNumber(currentLevel.targetWaterDelivered) + " L to finish Shift 1!",
    ];
    const msg = messages[clamp(tutorial.step, 0, 4)];
    const bw = 660;
    const bh = 24;
    const bx = (WORLD.WIDTH - bw) * 0.5;
    const by = 204;

    ctx.save();
    ctx.fillStyle = "rgba(10, 30, 44, 0.88)";
    ctx.strokeStyle = tutorial.step >= 4 ? PALETTE.okGreen : PALETTE.accentCyan;
    ctx.lineWidth = 1.2;
    drawRoundedRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = tutorial.step >= 4 ? PALETTE.okGreen : PALETTE.textBright;
    ctx.fillText(msg, WORLD.WIDTH * 0.5, by + bh * 0.5 + 0.5);
    ctx.restore();
  }

  function checkResourceWarnings(dt) {
    if (gameState !== GAME_STATES.PLAYING) {
      return;
    }
    if (resourceWarningCooldown > 0) {
      resourceWarningCooldown = Math.max(0, resourceWarningCooldown - dt);
      return;
    }
    const chemPct = chemicalUsage.budget > 0 ? (chemicalUsage.reserve / chemicalUsage.budget) * 100 : 0;
    if (chemPct > 0 && chemPct <= RESOURCE_LIMITS.CHEM_WARN_PCT) {
      resourceWarningCooldown = RESOURCE_LIMITS.WARNING_COOLDOWN_SEC;
      showFeedback("WARN: CHEM RESERVE <25%!", PALETTE.warnAmber);
    } else if (energy.reserveRatio > 0 && energy.reserveRatio * 100 <= RESOURCE_LIMITS.ENERGY_RESERVE_WARN_PCT) {
      resourceWarningCooldown = RESOURCE_LIMITS.WARNING_COOLDOWN_SEC;
      showFeedback("WARN: POWER RESERVE <25%!", PALETTE.warnAmber);
    } else if (energy.loadRatio >= RESOURCE_LIMITS.ENERGY_LOAD_WARN_RATIO) {
      resourceWarningCooldown = RESOURCE_LIMITS.WARNING_COOLDOWN_SEC;
      showFeedback("WARN: HIGH POWER LOAD >80%!", PALETTE.warnAmber);
    }
  }

  function evaluateOutputTankRules() {
    outputRules.qualityOk = score.currentPurity >= currentLevel.targetPurity;
    outputRules.chemOk =
      chemicalUsage.reserve > chemicalUsage.budget * 0.15 &&
      chemicalTreatment.rating !== "OVER-DOSED";
    outputRules.energyOk =
      energy.currentKW <= energy.maxKW * 0.85 &&
      energy.reserveRatio > 0.15;

    outputRules.allCompliant = outputRules.qualityOk && outputRules.chemOk && outputRules.energyOk;

    if (outputRules.allCompliant) {
      outputRules.statusText = "COMPLIANT +PTS";
      outputRules.badgeColor = PALETTE.okGreen;
    } else if (!outputRules.qualityOk) {
      outputRules.statusText = "LOW QUALITY";
      outputRules.badgeColor = PALETTE.alertRed;
    } else if (!outputRules.chemOk) {
      outputRules.statusText = "CHEM LIMIT";
      outputRules.badgeColor = PALETTE.warnAmber;
    } else {
      outputRules.statusText = "POWER LIMIT";
      outputRules.badgeColor = PALETTE.warnAmber;
    }
  }

  function updateAmbientTelemetry() {
    const t = timers.worldTime;
    const valveFactor = getValveFlowMultiplier();
    const flowMult = plantSettings.pumpFlowPct / 100;
    telemetry.flowRate =
      intakeSystem.currentFlowLps * valveFactor * flowMult +
      Math.sin(t * 0.9) * 10 +
      Math.cos(t * 0.37) * 4;
    telemetry.pressure =
      2.0 + (intakeSystem.effectiveRatePct / 100) * valveFactor * flowMult * 1.4 + Math.sin(t * 1.4 + 0.5) * 0.1;
    telemetry.purity = score.currentPurity;
  }

  function checkLevelConditions() {
    if (score.cleanWaterDelivered >= currentLevel.targetWaterDelivered) {
      completeCurrentLevel(false);
      return;
    }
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
    if (energy.reserveKWh <= 0) {
      failCurrentLevel("Facility power reserves were exhausted before shift completion.");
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
  // 9. Reusable Formatting & Drawing Primitives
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

  function drawSegmentedBar(x, y, w, h, segments, ratio, activeColor) {
    const gap = 3;
    const segW = (w - gap * (segments - 1)) / segments;
    const lit = Math.round(clamp(ratio, 0, 1) * segments);
    ctx.save();
    for (let i = 0; i < segments; i++) {
      ctx.fillStyle = i < lit ? activeColor : "rgba(255, 255, 255, 0.11)";
      drawRoundedRect(x + i * (segW + gap), y, segW, h, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStatusBadge(x, y, text, dotColor) {
    ctx.save();
    ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
    const textW = ctx.measureText(text).width;
    const badgeW = textW + 30;
    const badgeH = 22;

    ctx.fillStyle = "rgba(10, 26, 38, 0.88)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.28)";
    ctx.lineWidth = 1;
    drawRoundedRect(x, y, badgeW, badgeH, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(x + 11, y + badgeH * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 20, y + badgeH * 0.5 + 0.5);
    ctx.restore();
    return badgeW;
  }

  function strokePolyline(points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
  }

  // ---------------------------------------------------------------------------
  // 10. Scene Draw Functions: Backdrop, Plant Bay, Energy Bus, Tanks, Valves
  // ---------------------------------------------------------------------------
  function drawFullBleedBackdrop() {
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    const grad = ctx.createLinearGradient(0, 0, 0, view.cssHeight);
    grad.addColorStop(0, "#091520");
    grad.addColorStop(0.65, "#0f2435");
    grad.addColorStop(1, "#08121b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.cssWidth, view.cssHeight);

    ctx.strokeStyle = "rgba(86, 178, 212, 0.045)";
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
    // Dedicated top reserved HUD backdrop band (distinct quiet zone)
    ctx.fillStyle = "rgba(8, 18, 28, 0.72)";
    ctx.fillRect(0, 0, WORLD.WIDTH, HUD_LAYOUT.PLANT_BAY_TOP);

    // Subtle divider marking the reserved HUD boundary
    ctx.strokeStyle = "rgba(88, 188, 222, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HUD_LAYOUT.PLANT_BAY_TOP);
    ctx.lineTo(WORLD.WIDTH, HUD_LAYOUT.PLANT_BAY_TOP);
    ctx.stroke();

    // Plant Bay sky gradient (strictly below HUD_LAYOUT.PLANT_BAY_TOP)
    const sky = ctx.createLinearGradient(0, HUD_LAYOUT.PLANT_BAY_TOP, 0, WORLD.GROUND_Y);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, HUD_LAYOUT.PLANT_BAY_TOP, WORLD.WIDTH, WORLD.GROUND_Y - HUD_LAYOUT.PLANT_BAY_TOP);

    // Subtle architectural bay glow
    const glow = ctx.createRadialGradient(640, 310, 20, 640, 310, 420);
    glow.addColorStop(0, "rgba(120, 222, 248, 0.16)");
    glow.addColorStop(1, "rgba(120, 222, 248, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(160, HUD_LAYOUT.PLANT_BAY_TOP, 960, WORLD.GROUND_Y - HUD_LAYOUT.PLANT_BAY_TOP);

    // Drifting clouds inside the plant bay sky
    ctx.fillStyle = PALETTE.cloudTint;
    for (let i = 0; i < particles.clouds.length; i++) {
      const c = particles.clouds[i];
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.25, c.y + 5, c.w * 0.28, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.28, c.y + 4, c.w * 0.26, c.h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant facility skyline cleanly inside the bay
    ctx.fillStyle = PALETTE.distantPlant;
    ctx.beginPath();
    ctx.moveTo(0, WORLD.GROUND_Y);
    ctx.lineTo(0, 304);
    ctx.lineTo(70, 304);
    ctx.lineTo(70, 258);
    ctx.lineTo(138, 258);
    ctx.lineTo(138, 290);
    ctx.lineTo(310, 290);
    ctx.lineTo(310, 242);
    ctx.lineTo(368, 242);
    ctx.lineTo(392, 272);
    ctx.lineTo(540, 272);
    ctx.lineTo(540, 244);
    ctx.lineTo(720, 244);
    ctx.lineTo(720, 278);
    ctx.lineTo(875, 278);
    ctx.lineTo(875, 238);
    ctx.lineTo(960, 238);
    ctx.lineTo(960, 274);
    ctx.lineTo(1160, 274);
    ctx.lineTo(1160, 296);
    ctx.lineTo(1280, 296);
    ctx.lineTo(1280, WORLD.GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Distant municipal water tower (crown safely below HUD line at y=184)
    ctx.save();
    ctx.fillStyle = "#163348";
    ctx.fillRect(1196, 254, 7, 66);
    ctx.fillRect(1236, 254, 7, 66);
    ctx.strokeStyle = "#163348";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(1199, 266);
    ctx.lineTo(1239, 302);
    ctx.moveTo(1239, 266);
    ctx.lineTo(1199, 302);
    ctx.stroke();
    drawRoundedRect(1186, 206, 68, 52, 16);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1190, 208);
    ctx.quadraticCurveTo(1220, 188, 1250, 208);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(92, 230, 250, 0.25)";
    ctx.fillRect(1186, 226, 68, 7);
    ctx.restore();

    // Overhead treatment gantry beam
    ctx.strokeStyle = "rgba(130, 178, 200, 0.14)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(46, 250);
    ctx.lineTo(1182, 250);
    ctx.stroke();

    // Chemical dosing hopper & gravity line feeding the Aeration Chamber
    drawChemicalDosingUnit();
  }

  function drawChemicalDosingUnit() {
    const cx = 228;
    const cy = 202;
    const cw = 36;
    const ch = 56;
    const ratingColor = getChemRatingColor();
    const isHighlighted =
      gameState === GAME_STATES.PLAYING &&
      ((hoveredTarget && hoveredTarget.type === "chem") ||
        (selectedTarget && selectedTarget.type === "chem"));

    ctx.save();
    // Dosing feed pipe color & pulse speed react to treatment rating
    const pipeAlpha = chemicalTreatment.rating === "UNDER-DOSED" ? 0.28 : 0.65;
    ctx.strokeStyle =
      chemicalTreatment.rating === "EFFECTIVE"
        ? "rgba(56, 211, 159, " + pipeAlpha + ")"
        : chemicalTreatment.rating === "UNDER-DOSED"
          ? "rgba(242, 100, 100, " + pipeAlpha + ")"
          : "rgba(245, 185, 66, " + pipeAlpha + ")";
    ctx.lineWidth = chemicalTreatment.rating === "OVER-DOSED" ? 6.5 : 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokePolyline([
      { x: cx + cw * 0.5, y: cy + ch },
      { x: cx + cw * 0.5, y: 268 },
      { x: 320, y: 268 },
      { x: 320, y: 314 },
    ]);

    // Animated dosing pulse dots
    const chemRatio = chemicalUsage.budget > 0 ? chemicalUsage.reserve / chemicalUsage.budget : 0;
    const pulseSpeed =
      chemicalTreatment.rating === "OVER-DOSED" ? 1.8 : chemicalTreatment.rating === "UNDER-DOSED" ? 0.45 : 1.0;
    const dropT = (timers.worldTime * pulseSpeed) % 1;
    ctx.fillStyle = ratingColor;
    ctx.beginPath();
    ctx.arc(246 + dropT * 74, 268, chemicalTreatment.rating === "OVER-DOSED" ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Selection or rating-change feedback halo
    if (isHighlighted || chemicalTreatment.pulseTimer > 0) {
      const pulseAlpha = chemicalTreatment.pulseTimer > 0 ? 0.85 : 0.55 + Math.sin(timers.worldTime * 5) * 0.25;
      ctx.save();
      ctx.shadowColor = ratingColor;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = ratingColor;
      ctx.globalAlpha = pulseAlpha;
      ctx.lineWidth = 2.4;
      drawRoundedRect(cx - 5, cy - 5, cw + 10, ch + 10, 9);
      ctx.stroke();
      ctx.restore();
    }

    // Cylinder shell
    ctx.fillStyle = "#3a4c58";
    drawRoundedRect(cx, cy, cw, ch, 6);
    ctx.fill();
    ctx.strokeStyle = isHighlighted ? ratingColor : PALETTE.steelLight;
    ctx.lineWidth = isHighlighted ? 2 : 1.5;
    ctx.stroke();

    // Live chemical reserve level inside sight glass
    const innerH = ch - 14;
    const fillH = innerH * clamp(chemRatio, 0.05, 1);
    ctx.fillStyle = "#162632";
    ctx.fillRect(cx + 6, cy + 7, cw - 12, innerH);
    ctx.fillStyle = ratingColor;
    ctx.fillRect(cx + 6, cy + 7 + (innerH - fillH), cw - 12, fillH);

    // Compact live dose & target readout badge directly above hopper
    const shortRating =
      chemicalTreatment.rating === "EFFECTIVE" ? "OK" : chemicalTreatment.rating === "UNDER-DOSED" ? "LOW" : "HIGH";
    const bx = cx - 22;
    const by = cy - 30;
    const bw = 80;
    const bh = 24;
    ctx.fillStyle = "rgba(8, 22, 34, 0.92)";
    ctx.strokeStyle = ratingColor;
    ctx.lineWidth = 1.2;
    drawRoundedRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 8px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = ratingColor;
    ctx.fillText("CHEM • " + shortRating, bx + bw * 0.5, by + 8.5);
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText("TGT " + chemicalTreatment.recommendedDosePct + "%", bx + bw * 0.5, by + 18.5);
    ctx.restore();
  }

  function drawFacilityDeck() {
    // Deck slab
    ctx.fillStyle = PALETTE.deckTop;
    ctx.fillRect(0, WORLD.GROUND_Y, WORLD.WIDTH, 24);

    // Hazard stripe edge
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, WORLD.GROUND_Y + 22, WORLD.WIDTH, 8);
    ctx.clip();
    ctx.fillStyle = PALETTE.safetyDark;
    ctx.fillRect(0, WORLD.GROUND_Y + 22, WORLD.WIDTH, 8);
    ctx.fillStyle = PALETTE.safetyYellow;
    for (let x = -20; x < WORLD.WIDTH + 40; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, WORLD.GROUND_Y + 30);
      ctx.lineTo(x + 11, WORLD.GROUND_Y + 22);
      ctx.lineTo(x + 26, WORLD.GROUND_Y + 22);
      ctx.lineTo(x + 15, WORLD.GROUND_Y + 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Lower foundation backdrop containing the Power Bus Conduit
    const floorGrad = ctx.createLinearGradient(0, WORLD.GROUND_Y + 30, 0, WORLD.HEIGHT);
    floorGrad.addColorStop(0, PALETTE.deckFront);
    floorGrad.addColorStop(1, "#0b141d");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, WORLD.GROUND_Y + 30, WORLD.WIDTH, WORLD.HEIGHT - WORLD.GROUND_Y - 30);

    // Under-deck power bus conduit linking pumps & UV Output Tank
    drawPowerBusConduit();

    // Soft contact shadows beneath each tank
    ctx.fillStyle = "rgba(0, 6, 14, 0.38)";
    for (let i = 0; i < treatmentStages.length; i++) {
      const s = treatmentStages[i];
      ctx.fillRect(s.x - 4, WORLD.GROUND_Y, s.w + 8, 8);
    }

    // Subtle background catwalk railing
    ctx.save();
    ctx.strokeStyle = "rgba(154, 186, 204, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(42, 296);
    ctx.lineTo(1238, 296);
    ctx.moveTo(42, 306);
    ctx.lineTo(1238, 306);
    for (let x = 42; x <= 1238; x += 52) {
      ctx.moveTo(x, 296);
      ctx.lineTo(x, WORLD.GROUND_Y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPowerBusConduit() {
    const busY = 542;
    const busColor =
      energy.loadRatio < 0.65 ? PALETTE.energyYellow : energy.loadRatio < 0.85 ? PALETTE.warnAmber : PALETTE.alertRed;

    ctx.save();
    // Conduit casing
    ctx.strokeStyle = "#2b3e4c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(120, busY);
    ctx.lineTo(1160, busY);
    ctx.stroke();

    // Animated dashed power pulses
    ctx.strokeStyle = busColor;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = -(timers.worldTime * 42 * (0.6 + energy.loadRatio));
    ctx.beginPath();
    ctx.moveTo(120, busY);
    ctx.lineTo(1160, busY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Vertical power risers to key powered assets (Intake, Aeration, Clarifier, Output UV)
    const risers = [130, 357, 603, 1090];
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < risers.length; i++) {
      ctx.beginPath();
      ctx.moveTo(risers[i], busY);
      ctx.lineTo(risers[i], WORLD.GROUND_Y);
      ctx.stroke();
      ctx.fillStyle = busColor;
      ctx.beginPath();
      ctx.arc(risers[i], busY, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small Power Substation label pill on left side
    ctx.globalAlpha = 1;
    ctx.font = "700 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = busColor;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("PWR " + Math.round(energy.currentKW) + " kW →", 112, busY);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 11. Pipes, Flow Pulses, Pumps & Interactive Valves
  // ---------------------------------------------------------------------------
  function drawPipes() {
    const flowOffset = (timers.worldTime * 44) % 22;

    for (let i = 0; i < PIPES.length; i++) {
      const p = PIPES[i];
      const pts = p.points;

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Drop shadow
      ctx.translate(0, 4);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
      ctx.lineWidth = 22;
      strokePolyline(pts);
      ctx.translate(0, -4);

      // Steel outer pipe wall
      ctx.strokeStyle = PALETTE.pipeFlange;
      ctx.lineWidth = 22;
      strokePolyline(pts);

      // Inner sight-glass water core
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 14;
      strokePolyline(pts);

      // Animated water pulse line showing exact direction of movement
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 16]);
      ctx.lineDashOffset = -flowOffset;
      strokePolyline(pts);
      ctx.setLineDash([]);

      // Top glass specular line
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 2;
      ctx.translate(0, -5);
      strokePolyline(pts);
      ctx.translate(0, 5);

      ctx.restore();

      // End flanges
      drawFlange(pts[0].x + 2, pts[0].y, 28);
      drawFlange(pts[pts.length - 1].x - 2, pts[pts.length - 1].y, 28);

      // Optional inline pump
      if (p.pump) {
        drawInlinePump(p.pump.x, p.pump.y, p.pump.r, timers.worldTime * 5.6);
      }

      // Endpoint tags (RAW / CITY)
      if (p.tag === "RAW") {
        drawIntakeSluiceGate(26, 434);
      } else if (p.tag === "CITY") {
        ctx.save();
        ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(136, 246, 255, 0.92)";
        ctx.fillText("OUT →", p.tagX, p.tagY);
        ctx.restore();
      }
    }

    // Level 2+ Branching Pipes (Bypass & Recirculation Loop)
    if (currentLevelIndex >= 1) {
      for (let i = 0; i < BRANCH_PIPES.length; i++) {
        const bp = BRANCH_PIPES[i];
        const v = valves.find((val) => val.id === bp.valveId);
        const isOpen = v ? v.isOpen : false;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = PALETTE.pipeFlange;
        ctx.lineWidth = 14;
        strokePolyline(bp.points);

        ctx.strokeStyle = isOpen ? bp.color : "rgba(45, 72, 88, 0.55)";
        ctx.lineWidth = 8;
        strokePolyline(bp.points);

        if (isOpen) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 14]);
          ctx.lineDashOffset = -flowOffset;
          strokePolyline(bp.points);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
    }
  }

  function drawIntakeSluiceGate(cx, cy) {
    const statusColor = getIntakeStatusColor();
    const shutterLift = intakeSystem.gateVisualOpen * 16;

    ctx.save();
    // Gate vertical guide frame
    ctx.fillStyle = PALETTE.steelDark;
    drawRoundedRect(cx - 8, cy - 28, 16, 44, 3);
    ctx.fill();
    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Moving sluice shutter blade inside frame (rises as gate opens)
    ctx.fillStyle = PALETTE.steelLight;
    ctx.fillRect(cx - 5, cy - 10 - shutterLift, 10, 18);

    // Status LED on top actuator cap
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.arc(cx, cy - 32, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Live floating Intake Flow Rate badge
    const badgeW = 72;
    const badgeH = 26;
    const bx = Math.max(4, cx - 22);
    const by = cy - 66;
    ctx.fillStyle = "rgba(8, 22, 34, 0.92)";
    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 1.4;
    drawRoundedRect(bx, by, badgeW, badgeH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 8px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = statusColor;
    ctx.fillText("IN • " + intakeSystem.status, bx + badgeW * 0.5, by + 9);
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(Math.round(intakeSystem.currentFlowLps) + " L/s", bx + badgeW * 0.5, by + 20);
    ctx.restore();
  }

  function drawFlange(cx, cy, height) {
    ctx.fillStyle = PALETTE.steelMid;
    drawRoundedRect(cx - 3.5, cy - height * 0.5, 7, height, 2);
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
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = "#164e64";
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);
    ctx.strokeStyle = "#8ef4ff";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r - 3.5, 0);
      ctx.stroke();
    }

    ctx.fillStyle = PALETTE.textBright;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawAllValves() {
    for (let i = 0; i < valves.length; i++) {
      const v = valves[i];
      const isHovered =
        gameState === GAME_STATES.PLAYING &&
        hoveredTarget &&
        hoveredTarget.type === "valve" &&
        hoveredTarget.id === v.id;
      const isSelected =
        gameState === GAME_STATES.PLAYING &&
        selectedTarget &&
        selectedTarget.type === "valve" &&
        selectedTarget.id === v.id;

      drawValve(v, isHovered || isSelected);
    }
  }

  function drawValve(valve, isHighlighted) {
    const { x, y, code, isOpen, wheelAngle } = valve;
    const statusColor = isOpen ? PALETTE.okGreen : PALETTE.warnAmber;

    ctx.save();
    ctx.translate(x, y);

    if (isHighlighted) {
      const pulseAlpha = 0.65 + Math.sin(timers.worldTime * 5.2) * 0.25;
      ctx.save();
      ctx.shadowColor = statusColor;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = statusColor;
      ctx.globalAlpha = pulseAlpha;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -timers.worldTime * 18;
      ctx.beginPath();
      ctx.arc(0, -14, 25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Valve body flange collar on pipe
    ctx.fillStyle = PALETTE.steelMid;
    drawRoundedRect(-9, -11, 18, 22, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.steelDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Vertical actuator stem
    ctx.fillStyle = PALETTE.steelLight;
    ctx.fillRect(-2.5, -28, 5, 18);

    // Rotating handwheel / T-handle
    ctx.save();
    ctx.translate(0, -28);
    ctx.rotate(wheelAngle);
    ctx.fillStyle = statusColor;
    drawRoundedRect(-12, -3.5, 24, 7, 3.5);
    ctx.fill();
    ctx.strokeStyle = "#0b1a24";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = PALETTE.textBright;
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Compact valve ID badge underneath pipe
    ctx.fillStyle = "rgba(10, 24, 36, 0.9)";
    ctx.strokeStyle = isHighlighted ? statusColor : "rgba(116, 200, 224, 0.3)";
    ctx.lineWidth = 1;
    drawRoundedRect(-16, 15, 32, 15, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 9px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = statusColor;
    ctx.fillText(code, 0, 22.8);

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 12. Tanks & Treatment Chambers
  // ---------------------------------------------------------------------------
  function drawTankShell(stage, isHighlighted) {
    const { x, y, w, h } = stage;

    if (isHighlighted) {
      const pulseGlow = 0.65 + Math.sin(timers.worldTime * 5.0) * 0.25;
      ctx.save();
      ctx.shadowColor = PALETTE.accentCyan;
      ctx.shadowBlur = 24;
      ctx.strokeStyle = "rgba(52, 210, 235, " + pulseGlow.toFixed(3) + ")";
      ctx.lineWidth = 3.2;
      drawRoundedRect(x - 6, y - 6, w + 12, h + 12, 12);
      ctx.stroke();
      ctx.restore();
    }

    // Expanding activation boost ripple when stage is triggered
    if (stage.pulseTimer > 0) {
      const p = 1 - stage.pulseTimer / 0.75;
      ctx.save();
      ctx.strokeStyle = "rgba(56, 211, 159, " + ((1 - p) * 0.85).toFixed(3) + ")";
      ctx.lineWidth = 4 * (1 - p) + 1;
      drawRoundedRect(x - p * 18, y - p * 18, w + p * 36, h + p * 36, 14);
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

  function drawLevelTicks(ix, iy, ih) {
    ctx.save();
    ctx.strokeStyle = "rgba(220, 245, 255, 0.34)";
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 4; i++) {
      const ty = iy + (ih * i) / 5;
      const tickW = i === 2 ? 9 : 5;
      ctx.beginPath();
      ctx.moveTo(ix + 2, ty);
      ctx.lineTo(ix + 2 + tickW, ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStageLabelPlate(stage, isHighlighted) {
    const cx = stage.x + stage.w * 0.5;
    const plateY = stage.id === "clarifier" ? stage.y - 46 : stage.y - 38;
    const plateW = Math.max(126, stage.w - 10);
    const ledColor =
      stage.efficiency >= 92 ? PALETTE.okGreen : stage.efficiency >= 82 ? PALETTE.warnAmber : PALETTE.alertRed;

    ctx.save();
    ctx.fillStyle = isHighlighted ? "rgba(18, 56, 78, 0.96)" : "rgba(12, 29, 43, 0.9)";
    ctx.strokeStyle = isHighlighted ? PALETTE.accentCyan : "rgba(116, 200, 224, 0.32)";
    ctx.lineWidth = isHighlighted ? 1.8 : 1;
    drawRoundedRect(cx - plateW * 0.5, plateY, plateW, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ledColor;
    ctx.beginPath();
    ctx.arc(cx - plateW * 0.5 + 11, plateY + 12, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 10.2px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isHighlighted ? "#ffffff" : PALETTE.textBright;
    ctx.fillText(stage.code + " " + stage.shortLabel, cx + 6, plateY + 12.5);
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
    const waveAmp = intakeSystem.status === "SURGE" ? 6.0 : intakeSystem.status === "HIGH" ? 4.4 : intakeSystem.status === "LOW" ? 1.4 : 3.0;
    const topCol = intakeSystem.status === "SURGE" ? "#5f6e52" : stage.waterColorTop;
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, topCol, stage.waterColorDeep, waveAmp, 0.065);

    // Visual warning rim if intake is excessively high or starved
    if (intakeSystem.status !== "OPTIMAL" && gameState === GAME_STATES.PLAYING) {
      const warnColor = getIntakeStatusColor();
      const pulse = 0.45 + Math.sin(timers.worldTime * 6.5) * 0.35;
      ctx.save();
      ctx.strokeStyle = warnColor;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.6;
      drawRoundedRect(stage.x - 2, stage.y - 2, stage.w + 4, stage.h + 4, 10);
      ctx.stroke();
      ctx.restore();
    }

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

    drawLevelTicks(inner.innerX, inner.innerY, inner.innerH);
    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);

    // Simple Water Quality Indicator badge on Filter Chamber
    const qInfo = getWaterQualityInfo(score.currentPurity);
    ctx.save();
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8, 22, 34, 0.9)";
    ctx.strokeStyle = qInfo.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(stage.x + stage.w * 0.5 - 48, stage.y + 16, 96, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = qInfo.color;
    ctx.fillText("QUALITY: " + qInfo.label, stage.x + stage.w * 0.5, stage.y + 27.5);
    ctx.restore();
  }

  function drawStageAeration(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    const surfaceY = drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 3.6, 0.075);

    ctx.save();
    ctx.fillStyle = "#2b4250";
    ctx.fillRect(inner.innerX + 10, inner.innerY + inner.innerH - 14, inner.innerW - 20, 8);
    for (let dx = 20; dx <= inner.innerW - 20; dx += 20) {
      ctx.fillStyle = "#5ee3f7";
      ctx.beginPath();
      ctx.arc(inner.innerX + dx, inner.innerY + inner.innerH - 14, 2.3, 0, Math.PI * 2);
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
      ctx.ellipse(x, surfaceY + 2 + ry, 6, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);

    // Simple Water Quality Indicator badge on Filter Chamber
    const qInfo = getWaterQualityInfo(score.currentPurity);
    ctx.save();
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8, 22, 34, 0.9)";
    ctx.strokeStyle = qInfo.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(stage.x + stage.w * 0.5 - 48, stage.y + 16, 96, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = qInfo.color;
    ctx.fillText("QUALITY: " + qInfo.label, stage.x + stage.w * 0.5, stage.y + 27.5);
    ctx.restore();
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
    ctx.fillRect(cx - 17, inner.innerY + 12, 34, 72);
    ctx.strokeStyle = PALETTE.steelLight;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 17, inner.innerY + 12, 34, 72);

    ctx.fillStyle = PALETTE.steelLight;
    ctx.fillRect(cx - 3, inner.innerY, 6, inner.innerH - 8);

    const rakeSweep = Math.sin(timers.worldTime * 0.65) * 14;
    ctx.strokeStyle = "#b5cad6";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 64 + rakeSweep * 0.25, bottomY - 14);
    ctx.lineTo(cx + 64 + rakeSweep * 0.25, bottomY - 14);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    for (let px = -56; px <= 56; px += 22) {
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

    // Simple Water Quality Indicator badge on Filter Chamber
    const qInfo = getWaterQualityInfo(score.currentPurity);
    ctx.save();
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8, 22, 34, 0.9)";
    ctx.strokeStyle = qInfo.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(stage.x + stage.w * 0.5 - 48, stage.y + 16, 96, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = qInfo.color;
    ctx.fillText("QUALITY: " + qInfo.label, stage.x + stage.w * 0.5, stage.y + 27.5);
    ctx.restore();
  }

  function getWaterQualityInfo(purity) {
    if (purity >= 97) {
      return { label: "EXCELLENT", color: PALETTE.okGreen };
    }
    if (purity >= 92) {
      return { label: "GOOD", color: PALETTE.accentCyan };
    }
    if (purity >= 85) {
      return { label: "FAIR", color: PALETTE.warnAmber };
    }
    return { label: "UNTREATED", color: PALETTE.alertRed };
  }

  function drawStageFilter(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 1.8, 0.05);

    const bottomY = inner.innerY + inner.innerH;
    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    ctx.fillStyle = "#263640";
    ctx.fillRect(inner.innerX, bottomY - 94, inner.innerW, 30);
    ctx.fillStyle = "rgba(120, 155, 175, 0.26)";
    for (let x = inner.innerX + 8; x < inner.innerX + inner.innerW; x += 14) {
      ctx.fillRect(x, bottomY - 88 + ((x * 3) % 16), 3, 2);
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
    for (let i = 0; i < 18; i++) {
      const gx = inner.innerX + 10 + ((i * 19) % (inner.innerW - 20));
      const gy = bottomY - 22 + ((i * 7) % 16);
      ctx.beginPath();
      ctx.arc(gx, gy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    const dropOffset = (timers.worldTime * 34) % 90;
    ctx.strokeStyle = "rgba(130, 242, 255, 0.52)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const sx = inner.innerX + 20 + i * 24;
      const sy = inner.innerY + 28 + ((dropOffset + i * 19) % 90);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 10);
      ctx.stroke();
    }

    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(235, 248, 252, 0.85)";
    ctx.fillText("CARBON", inner.innerX + inner.innerW - 6, bottomY - 76);
    ctx.fillStyle = "#2b2517";
    ctx.fillText("SAND", inner.innerX + inner.innerW - 6, bottomY - 45);
    ctx.fillStyle = "rgba(235, 248, 252, 0.9)";
    ctx.fillText("GRAVEL", inner.innerX + inner.innerW - 6, bottomY - 12);
    ctx.restore();

    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);

    // Simple Water Quality Indicator badge on Filter Chamber
    const qInfo = getWaterQualityInfo(score.currentPurity);
    ctx.save();
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8, 22, 34, 0.9)";
    ctx.strokeStyle = qInfo.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(stage.x + stage.w * 0.5 - 48, stage.y + 16, 96, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = qInfo.color;
    ctx.fillText("QUALITY: " + qInfo.label, stage.x + stage.w * 0.5, stage.y + 27.5);
    ctx.restore();
  }

  function drawStageOutput(stage, isHighlighted) {
    const inner = drawTankShell(stage, isHighlighted);
    drawWaterBody(inner.innerX, inner.innerY, inner.innerW, inner.innerH, stage.waterLevel, stage.waterColorTop, stage.waterColorDeep, 1.6, 0.042);

    ctx.save();
    drawRoundedRect(inner.innerX, inner.innerY, inner.innerW, inner.innerH, 4);
    ctx.clip();

    // Vertical UV-C sterilization lamps powered by the Energy bus
    const lampPulse = 0.72 + Math.sin(timers.worldTime * 3.8) * 0.22;
    for (let i = 0; i < 3; i++) {
      const lx = inner.innerX + 38 + i * 40;
      const ly = inner.innerY + 26;
      const lh = inner.innerH - 44;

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

    // Volume sight ticks on output reservoir
    drawLevelTicks(inner.innerX, inner.innerY, inner.innerH);
    drawGlassHighlight(inner.innerX, inner.innerY, inner.innerW, inner.innerH);
    drawStageLabelPlate(stage, isHighlighted);

    // Final Output Tank Compliance Badge (Quality + Chem + Energy limits)
    ctx.save();
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8, 22, 34, 0.92)";
    ctx.strokeStyle = outputRules.badgeColor;
    ctx.lineWidth = 1.2;
    drawRoundedRect(stage.x + stage.w * 0.5 - 56, stage.y + 16, 112, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = outputRules.badgeColor;
    ctx.fillText(outputRules.statusText, stage.x + stage.w * 0.5, stage.y + 27.5);
    ctx.restore();
  }

  function drawAllStages() {
    for (let i = 0; i < treatmentStages.length; i++) {
      const stage = treatmentStages[i];
      const isHighlighted =
        gameState === GAME_STATES.PLAYING &&
        ((hoveredTarget && hoveredTarget.type === "stage" && hoveredTarget.id === stage.id) ||
          (selectedTarget && selectedTarget.type === "stage" && selectedTarget.id === stage.id));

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
        case "output":
          drawStageOutput(stage, isHighlighted);
          break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 12B. Tracked Water Units & Live Unit State Tracker
  // ---------------------------------------------------------------------------
  function drawWaterUnits() {
    ctx.save();
    for (let i = 0; i < waterUnits.length; i++) {
      const unit = waterUnits[i];
      const isSelected =
        gameState === GAME_STATES.PLAYING &&
        ((hoveredTarget && hoveredTarget.type === "unit" && hoveredTarget.id === unit.id) ||
          (selectedTarget && selectedTarget.type === "unit" && selectedTarget.id === unit.id));

      // Subtle glow ring inside chambers or when highlighted
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(unit.x, unit.y, unit.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (unit.phase === "chamber") {
        // Processing progress ring around chamber water units
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(
          unit.x,
          unit.y,
          unit.radius + 2.6,
          -Math.PI * 0.5,
          -Math.PI * 0.5 + Math.PI * 2 * clamp(unit.processProgress, 0, 1)
        );
        ctx.stroke();
      }

      // Main droplet/unit body
      ctx.fillStyle = unit.color;
      ctx.beginPath();
      ctx.arc(unit.x, unit.y, unit.radius, 0, Math.PI * 2);
      ctx.fill();

      // Crisp dark rim so unit stands out inside both pipes and water bodies
      ctx.strokeStyle = "rgba(6, 20, 30, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Specular droplet glint
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(unit.x - unit.radius * 0.32, unit.y - unit.radius * 0.32, unit.radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWaterUnitTrackerBar() {
    if (gameState !== GAME_STATES.PLAYING && gameState !== GAME_STATES.PAUSED) {
      return;
    }

    const barW = 638;
    const barH = 26;
    const barX = (WORLD.WIDTH - barW) * 0.5;
    const barY = 172;
    const counts = waterUnitStats.byState;

    ctx.save();
    ctx.fillStyle = "rgba(9, 24, 36, 0.78)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.24)";
    ctx.lineWidth = 1;
    drawRoundedRect(barX, barY, barW, barH, 13);
    ctx.fill();
    ctx.stroke();

    const items = [
      { label: "UNITS " + waterUnitStats.activeCount, color: PALETTE.accentCyan },
      { label: "RAW " + counts.raw, color: STAGE_PROCESS_CONFIG[0].color },
      { label: "AER " + counts.aerating, color: STAGE_PROCESS_CONFIG[1].color },
      { label: "CLR " + counts.clarifying, color: STAGE_PROCESS_CONFIG[2].color },
      { label: "FLT " + counts.filtering, color: STAGE_PROCESS_CONFIG[3].color },
      { label: "UV " + counts.disinfecting, color: STAGE_PROCESS_CONFIG[4].color },
      { label: "DONE " + waterUnitStats.completedTotal, color: PALETTE.okGreen },
    ];

    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const slotW = (barW - 24) / items.length;
    for (let i = 0; i < items.length; i++) {
      const ix = barX + 16 + i * slotW;
      ctx.fillStyle = items[i].color;
      ctx.beginPath();
      ctx.arc(ix, barY + barH * 0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.textBright;
      ctx.fillText(items[i].label, ix + 8, barY + barH * 0.5 + 0.5);
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 13. Reserved HUD Zones: Top Telemetry + Energy Display & Bottom Console
  // ---------------------------------------------------------------------------
  function drawShiftTelemetryStrip() {
    if (gameState !== GAME_STATES.PLAYING && gameState !== GAME_STATES.PAUSED) {
      return;
    }

    const x = HUD_LAYOUT.SIDE_MARGIN;
    const y = HUD_LAYOUT.TELEMETRY_Y;
    const w = WORLD.WIDTH - HUD_LAYOUT.SIDE_MARGIN * 2;
    const h = HUD_LAYOUT.TELEMETRY_H;

    ctx.save();
    ctx.fillStyle = "rgba(9, 22, 34, 0.92)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.28)";
    ctx.lineWidth = 1.4;
    drawRoundedRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();

    const chemRatio = chemicalUsage.budget > 0 ? chemicalUsage.reserve / chemicalUsage.budget : 0;
    const chemColor =
      chemRatio > 0.45 ? PALETTE.okGreen : chemRatio > 0.2 ? PALETTE.warnAmber : PALETTE.alertRed;
    const energyColor =
      energy.loadRatio < 0.65 ? PALETTE.energyYellow : energy.loadRatio < 0.85 ? PALETTE.warnAmber : PALETTE.alertRed;
    const deliverRatio =
      currentLevel.targetWaterDelivered > 0
        ? score.cleanWaterDelivered / currentLevel.targetWaterDelivered
        : 0;
    const timerColor = timers.levelTimeRemaining <= 10 ? PALETTE.alertRed : PALETTE.accentCyan;

    // 1. Shift & Level + Current Objective + Simple Water Quality Indicator
    const qInfo = getWaterQualityInfo(score.currentPurity);
    const diffTag =
      currentLevel.scoreMultiplier >= 1.5 ? "EXPERT" : currentLevel.scoreMultiplier >= 1.25 ? "HARD" : "CALM";
    ctx.textAlign = "left";
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.accentCyan;
    ctx.fillText("LVL " + currentLevel.levelNumber + "/" + LEVEL_SETTINGS.length + " • " + diffTag + " (" + currentLevel.scoreMultiplier + "x)", x + 20, y + 23);
    ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(currentLevel.name, x + 20, y + 43);
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = qInfo.color;
    ctx.fillText("OBJ: " + formatNumber(currentLevel.targetWaterDelivered) + "L @ ≥" + currentLevel.targetPurity.toFixed(1) + "% • " + qInfo.label, x + 20, y + 66);

    // 2. Water Level + Live Intake Rate Status
    drawHudDivider(x + 196, y + 16, h - 32);
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("WATER LEVEL", x + 214, y + 24);
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(Math.round(waterLevel) + "%", x + 374, y + 24);
    drawProgressBar(x + 214, y + 36, 160, 10, waterLevel / 100, PALETTE.accentCyan);
    ctx.textAlign = "left";
    ctx.font = "600 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = getIntakeStatusColor();
    ctx.fillText(
      "IN " + Math.round(intakeSystem.currentFlowLps) + " L/s • " + intakeSystem.status,
      x + 214,
      y + 64
    );

    // 3. Chemical Reserve & Live Dosing Feedback
    drawHudDivider(x + 392, y + 16, h - 32);
    const chemRatingCol = getChemRatingColor();
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("CHEM • " + chemicalTreatment.rating, x + 410, y + 24);
    ctx.textAlign = "right";
    ctx.fillStyle = chemColor;
    ctx.fillText(chemicalUsage.reserve.toFixed(0) + "/" + chemicalUsage.budget + " L", x + 576, y + 24);
    drawProgressBar(x + 410, y + 36, 166, 10, chemRatio, chemColor);
    ctx.textAlign = "left";
    ctx.font = "600 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = chemRatingCol;
    ctx.fillText(
      "DOSE " + plantSettings.chemDosePct + "% / TGT " + chemicalTreatment.recommendedDosePct + "%",
      x + 410,
      y + 64
    );

    // 4. Dedicated Energy Display (Finite Reserve + Live Pump/Equipment Draw)
    drawHudDivider(x + 594, y + 16, h - 32);
    const reserveCol =
      energy.reserveRatio > 0.45 ? PALETTE.energyYellow : energy.reserveRatio > 0.22 ? PALETTE.warnAmber : PALETTE.alertRed;
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.energyYellow;
    ctx.fillText("⚡ ENERGY", x + 612, y + 24);
    ctx.textAlign = "right";
    ctx.fillStyle = reserveCol;
    ctx.fillText(Math.round(energy.reserveKWh) + "/" + energy.budgetKWh + " kWh", x + 784, y + 24);
    drawSegmentedBar(x + 612, y + 36, 172, 10, 10, energy.reserveRatio, reserveCol);
    ctx.textAlign = "left";
    ctx.font = "600 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = energy.status === "LOW POWER" || energy.status === "PEAK" ? reserveCol : PALETTE.textDim;
    ctx.fillText(
      "P:" + energy.pumpKW + " EQ:" + energy.treatmentKW + " kW • " + energy.status,
      x + 612,
      y + 64
    );

    // 5. Delivery Target
    drawHudDivider(x + 802, y + 16, h - 32);
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("OUTPUT TARGET", x + 820, y + 24);
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(
      formatNumber(score.cleanWaterDelivered) + "/" + formatNumber(currentLevel.targetWaterDelivered) + " L",
      x + 998,
      y + 24
    );
    drawProgressBar(x + 820, y + 36, 178, 10, deliverRatio, PALETTE.okGreen);
    ctx.textAlign = "left";
    ctx.font = "600 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    const openValves = valves.filter((v) => v.isOpen).length;
    ctx.fillText("VALVES OPEN: " + openValves + "/" + valves.length, x + 820, y + 64);

    // 6. Score & Timer
    drawHudDivider(x + 1016, y + 16, h - 32);
    ctx.textAlign = "right";
    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("SCORE", x + w - 98, y + 24);
    ctx.font = "700 21px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.goldWin;
    ctx.fillText(formatNumber(score.totalScore + score.levelScore), x + w - 98, y + 54);

    ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = currentLevelIndex === 1 && timers.levelTimeRemaining <= 12 ? PALETTE.alertRed : PALETTE.textSoft;
    ctx.fillText(currentLevelIndex === 1 ? "L2 TIMER" : "TIME", x + w - 18, y + 24);
    ctx.font = "700 21px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = timerColor;
    ctx.fillText(formatTimer(timers.levelTimeRemaining), x + w - 18, y + 54);

    ctx.restore();
  }

  function drawHudDivider(x, y, h) {
    ctx.strokeStyle = "rgba(110, 206, 232, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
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
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, radius - 8, startAngle, endAngle);
    ctx.stroke();

    const valAngle = startAngle + (endAngle - startAngle) * clamp(ratio, 0, 1);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 8, startAngle, valAngle);
    ctx.stroke();

    ctx.save();
    ctx.rotate(valAngle);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(radius - 12, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 11px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.textAlign = "center";
    ctx.fillText(valueText, 0, radius * 0.48);

    ctx.font = "600 9px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText(label, 0, radius + 14);
    ctx.restore();
  }

  function getConsoleButtonRects() {
    const x = HUD_LAYOUT.SIDE_MARGIN;
    const y = HUD_LAYOUT.CONSOLE_Y;
    return [
      { id: "action", x: x + 694, y: y + 92, w: 112, h: 30 },
      { id: "intakeMinus", x: x + 952, y: y + 14, w: 28, h: 22 },
      { id: "intakePlus", x: x + 1044, y: y + 14, w: 28, h: 22 },
      { id: "flowMinus", x: x + 952, y: y + 46, w: 28, h: 22 },
      { id: "flowPlus", x: x + 1044, y: y + 46, w: 28, h: 22 },
      { id: "chemMinus", x: x + 952, y: y + 78, w: 28, h: 22 },
      { id: "chemPlus", x: x + 1044, y: y + 78, w: 28, h: 22 },
    ];
  }

  function drawConsoleButton(rect, label, isActive, accentColor) {
    const isHovered =
      gameState === GAME_STATES.PLAYING &&
      hoveredTarget &&
      hoveredTarget.type === "button" &&
      hoveredTarget.id === rect.id;

    ctx.save();
    ctx.fillStyle = isHovered
      ? "rgba(52, 210, 235, 0.28)"
      : isActive
        ? "rgba(22, 60, 82, 0.92)"
        : "rgba(18, 36, 50, 0.85)";
    ctx.strokeStyle = isHovered ? "#ffffff" : isActive ? accentColor : "rgba(110, 206, 232, 0.25)";
    ctx.lineWidth = isHovered ? 1.8 : 1.2;
    drawRoundedRect(rect.x, rect.y, rect.w, rect.h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isActive ? PALETTE.textBright : PALETTE.textDim;
    ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 0.5);
    ctx.restore();
  }

  function getConciseSystemMessage() {
    if (energy.status === "LOW POWER" || energy.reserveRatio <= 0.22) {
      return { text: "LOW ENERGY — REDUCE PUMP FLOW", color: PALETTE.alertRed };
    }
    if (!outputRules.qualityOk || score.currentPurity < currentLevel.targetPurity - 4) {
      return { text: "QUALITY LOW — CHECK CHEM & FILTER", color: PALETTE.alertRed };
    }
    if (chemicalTreatment.rating !== "EFFECTIVE") {
      return { text: "INEFFICIENT — " + chemicalTreatment.feedbackText, color: getChemRatingColor() };
    }
    if (intakeSystem.status !== "OPTIMAL") {
      return { text: "INEFFICIENT — " + (intakeSystem.warningText || "ADJUST INTAKE"), color: getIntakeStatusColor() };
    }
    return { text: "TREATMENT OPTIMAL — OUTPUT COMPLIANT", color: PALETTE.okGreen };
  }

  function drawControlDeckPanel() {
    const x = HUD_LAYOUT.SIDE_MARGIN;
    const y = HUD_LAYOUT.CONSOLE_Y;
    const w = WORLD.WIDTH - HUD_LAYOUT.SIDE_MARGIN * 2;
    const h = HUD_LAYOUT.CONSOLE_H;
    const btns = getConsoleButtonRects();
    const actionBtn = btns[0];

    ctx.fillStyle = "rgba(9, 21, 32, 0.92)";
    ctx.strokeStyle = "rgba(110, 206, 232, 0.26)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    // Left: 4 analog telemetry dials
    drawGauge(x + 56, y + 58, 34, (telemetry.flowRate - 150) / 500, "FLOW L/s", Math.round(telemetry.flowRate) + "", PALETTE.accentCyan);
    drawGauge(x + 146, y + 58, 34, telemetry.pressure / 5, "PRESSURE", telemetry.pressure.toFixed(1) + "b", PALETTE.okGreen);
    drawGauge(x + 236, y + 58, 34, energy.loadRatio, "ENERGY kW", Math.round(energy.currentKW) + "", PALETTE.energyYellow);
    drawGauge(x + 326, y + 58, 34, (telemetry.purity - 90) / 10, "PURITY", telemetry.purity.toFixed(1) + "%", "#7befff");

    drawHudDivider(x + 382, y + 18, h - 36);

    // Middle: Selected Stage / Valve / Chem / Unit readout + Action Button
    let focus = selectedTarget || { type: "stage", id: "intake" };
    if (
      hoveredTarget &&
      (hoveredTarget.type === "stage" ||
        hoveredTarget.type === "valve" ||
        hoveredTarget.type === "unit" ||
        hoveredTarget.type === "chem")
    ) {
      focus = hoveredTarget;
    }

    let focusedUnit = null;
    if (focus.type === "unit") {
      focusedUnit = waterUnits.find((u) => u.id === focus.id) || null;
      if (!focusedUnit) {
        selectedUnitId = null;
        selectedTarget = { type: "stage", id: "output" };
        focus = selectedTarget;
      }
    }

    if (focus.type === "chem") {
      const cColor = getChemRatingColor();
      ctx.textAlign = "left";
      ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
      ctx.fillStyle = cColor;
      ctx.fillText(
        "CHEMICAL STAGE • " + chemicalTreatment.rating + " • EFF " + Math.round(chemicalTreatment.effectivenessPct) + "%",
        x + 404,
        y + 29
      );

      ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = PALETTE.textBright;
      ctx.fillText(
        "Dose " + plantSettings.chemDosePct + "%  (Target " + chemicalTreatment.recommendedDosePct + "%)",
        x + 404,
        y + 56
      );

      ctx.font = "400 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#b4d2e0";
      ctx.fillText(
        "Used " + chemicalUsage.usedThisLevel.toFixed(1) + " L • Wasted " + chemicalTreatment.wastedLiters.toFixed(1) + " L • Progress " + Math.round(chemicalTreatment.progressPct) + "%",
        x + 404,
        y + 78
      );

      drawStatusBadge(x + 404, y + 96, chemicalTreatment.rating, cColor);
      drawConsoleButton(actionBtn, "MATCH TGT [E]", chemicalTreatment.rating !== "EFFECTIVE", PALETTE.okGreen);
    } else if (focus.type === "unit" && focusedUnit) {
      const unit = focusedUnit;
      const routeLabel =
        unit.phase === "pipe"
          ? "PIPE " + (unit.routeIndex + 1) + "/" + PIPES.length
          : "CHAMBER " + (unit.stageIndex + 1);

      ctx.textAlign = "left";
      ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
      ctx.fillStyle = unit.color;
      ctx.fillText("UNIT #" + unit.id + "  •  " + unit.state + "  •  " + routeLabel, x + 404, y + 29);

      ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = PALETTE.textBright;
      ctx.fillText("Water Unit (" + Math.round(unit.x) + ", " + Math.round(unit.y) + ")", x + 404, y + 56);

      ctx.font = "400 12.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#b4d2e0";
      ctx.fillText("Tracked inside visible pipes & chambers.", x + 404, y + 78);

      drawStatusBadge(x + 404, y + 96, "PURITY " + unit.purity.toFixed(1) + "%", unit.color);
      drawConsoleButton(actionBtn, "BOOST STAGE", unit.stageIndex >= 0, PALETTE.okGreen);
    } else if (focus.type === "valve") {
      const valve = valves.find((v) => v.id === focus.id) || valves[0];
      const vColor = valve.isOpen ? PALETTE.okGreen : PALETTE.warnAmber;

      ctx.textAlign = "left";
      ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
      ctx.fillStyle = vColor;
      ctx.fillText("SELECTED VALVE " + valve.code + "  •  " + valve.status, x + 404, y + 29);

      ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = PALETTE.textBright;
      ctx.fillText(valve.name, x + 404, y + 56);

      ctx.font = "400 12.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#b4d2e0";
      ctx.fillText("Flow " + Math.round(valve.openRatio * 100) + "%  •  Press E/Enter or click Toggle.", x + 404, y + 78);

      drawStatusBadge(x + 404, y + 96, valve.status, vColor);
      drawConsoleButton(actionBtn, valve.isOpen ? "THROTTLE" : "OPEN VALVE", true, vColor);
    } else {
      const stage = treatmentStages.find((s) => s.id === focus.id) || treatmentStages[0];
      const ready = stage.cooldownTimer <= 0;
      const equipState = !stage.isActive
        ? "INACTIVE"
        : !ready
          ? "UNAVAILABLE"
          : stage.boostTimer > 0
            ? "ACTIVE • BOOST"
            : "SELECTED • ACTIVE";
      const btnText = ready ? "BOOST [E]" : "UNAVAIL " + stage.cooldownTimer.toFixed(1) + "s";

      ctx.textAlign = "left";
      ctx.font = "700 10.5px 'Cascadia Code', Consolas, monospace";
      ctx.fillStyle = !ready ? PALETTE.textDim : stage.boostTimer > 0 ? PALETTE.okGreen : PALETTE.accentCyan;
      ctx.fillText(
        equipState + " • " + stage.code + " • EFF " + stage.efficiency.toFixed(1) + "%",
        x + 404,
        y + 29
      );

      ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = PALETTE.textBright;
      ctx.fillText(stage.name, x + 404, y + 56);

      ctx.font = "400 12.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#b4d2e0";
      ctx.fillText("Level " + Math.round(stage.waterLevel) + "%  •  Press E/Enter or click Boost.", x + 404, y + 78);

      drawStatusBadge(x + 404, y + 96, stage.boostTimer > 0 ? "BOOSTING" : stage.metricLabel + " " + stage.baseMetric, stage.boostTimer > 0 ? PALETTE.okGreen : PALETTE.accentCyan);
      drawConsoleButton(actionBtn, btnText, ready, PALETTE.okGreen);
    }

    // Transient action / debounce feedback pill inside middle column
    if (feedbackBanner.timer > 0 && feedbackBanner.text) {
      ctx.save();
      ctx.font = "700 9.5px 'Cascadia Code', Consolas, monospace";
      ctx.textAlign = "right";
      ctx.fillStyle = feedbackBanner.color;
      ctx.globalAlpha = Math.min(1, feedbackBanner.timer);
      ctx.fillText(feedbackBanner.text, x + 806, y + 29);
      ctx.restore();
    }

    // Right: Adjustable Plant Settings (Intake Gate, Pump Flow, Chem Dose)
    drawHudDivider(x + 824, y + 18, h - 36);
    const inColor = getIntakeStatusColor();

    ctx.textAlign = "left";
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = inColor;
    ctx.fillText("INTAKE", x + 844, y + 25);
    drawConsoleButton(btns[1], "−", intakeSystem.gateOpenPct > intakeSystem.minGatePct, inColor);
    ctx.textAlign = "center";
    ctx.font = "700 12px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = inColor;
    ctx.fillText(intakeSystem.gateOpenPct + "%", x + 1012, y + 26);
    drawConsoleButton(btns[2], "+", intakeSystem.gateOpenPct < intakeSystem.maxGatePct, inColor);

    ctx.textAlign = "left";
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("PUMP FLOW", x + 844, y + 57);
    drawConsoleButton(btns[3], "−", plantSettings.pumpFlowPct > plantSettings.minPct, PALETTE.accentCyan);
    ctx.textAlign = "center";
    ctx.font = "700 12px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.accentCyan;
    ctx.fillText(plantSettings.pumpFlowPct + "%", x + 1012, y + 58);
    drawConsoleButton(btns[4], "+", plantSettings.pumpFlowPct < plantSettings.maxPct, PALETTE.accentCyan);

    const chemCol = getChemRatingColor();
    ctx.textAlign = "left";
    ctx.font = "700 10px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = chemCol;
    ctx.fillText("CHEM " + chemicalTreatment.recommendedDosePct + "%", x + 844, y + 89);
    drawConsoleButton(btns[5], "−", plantSettings.chemDosePct > plantSettings.chemMinPct, chemCol);
    ctx.textAlign = "center";
    ctx.font = "700 12px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = chemCol;
    ctx.fillText(plantSettings.chemDosePct + "%", x + 1012, y + 90);
    drawConsoleButton(btns[6], "+", plantSettings.chemDosePct < plantSettings.chemMaxPct, chemCol);

    const sysMsg = getConciseSystemMessage();
    ctx.textAlign = "left";
    ctx.font = "700 8.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = sysMsg.color;
    ctx.fillText(sysMsg.text, x + 844, y + 119);

    drawHudDivider(x + 1088, y + 18, h - 36);
    ctx.textAlign = "center";
    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textSoft;
    ctx.fillText("VALVES OPEN", x + 1149, y + 34);
    ctx.font = "700 19px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.okGreen;
    ctx.fillText(valves.filter((v) => v.isOpen).length + "/" + valves.length, x + 1149, y + 59);

    ctx.font = "600 9.5px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText("ELAPSED", x + 1149, y + 90);
    ctx.font = "700 16px 'Cascadia Code', Consolas, monospace";
    ctx.fillStyle = PALETTE.textBright;
    ctx.fillText(formatTimer(timers.shiftElapsed), x + 1149, y + 113);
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
    drawAllStages();
    drawWaterUnits();
    drawAllValves();
    drawWaterUnitTrackerBar();
    drawTutorialBanner();
    drawRouteShiftBanner();
    drawShiftTelemetryStrip();
    drawControlDeckPanel();

    ctx.strokeStyle = "rgba(110, 210, 235, 0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, WORLD.WIDTH - 2, WORLD.HEIGHT - 2);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 14. Responsive Sizing, Hit Testing & Main Game Loop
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

  function hitTestInteractive(wx, wy) {
    // Check clickable console buttons first (plant settings + activate/toggle)
    const btns = getConsoleButtonRects();
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) {
        return { type: "button", id: b.id };
      }
    }

    // Check overhead Chemical Dosing Hopper
    if (wx >= 206 && wx <= 286 && wy >= 170 && wy <= 264) {
      return { type: "chem", id: "chem" };
    }

    // Check tracked water units next for crisp direct inspection
    for (let i = waterUnits.length - 1; i >= 0; i--) {
      const u = waterUnits[i];
      const dx = wx - u.x;
      const dy = wy - u.y;
      if (dx * dx + dy * dy <= 11 * 11) {
        return { type: "unit", id: u.id };
      }
    }

    // Check pipe valves next
    for (let i = 0; i < valves.length; i++) {
      const v = valves[i];
      const dx = wx - v.x;
      const dy = wy - (v.y - 12);
      if (dx * dx + dy * dy <= 28 * 28) {
        return { type: "valve", id: v.id };
      }
    }

    // Check treatment tanks/chambers
    for (let i = 0; i < treatmentStages.length; i++) {
      const s = treatmentStages[i];
      if (wx >= s.x - 6 && wx <= s.x + s.w + 6 && wy >= s.y - 46 && wy <= s.y + s.h + 10) {
        return { type: "stage", id: s.id };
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
  // 15. Event Wiring & Bootstrap
  // ---------------------------------------------------------------------------
  function bindEvents() {
    ui.startBtn.addEventListener("click", startNewGame);
    ui.pauseBtn.addEventListener("click", togglePause);
    ui.restartBtn.addEventListener("click", restartCurrentLevel);
    ui.titleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    ui.resumeBtn.addEventListener("click", () => setGameState(GAME_STATES.PLAYING));
    ui.pauseRestartBtn.addEventListener("click", restartCurrentLevel);
    ui.pauseTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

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

    ui.nextLevelBtn.addEventListener("click", startNextLevel);
    ui.completeReplayBtn.addEventListener("click", restartCurrentLevel);
    ui.completeTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    ui.winPlayAgainBtn.addEventListener("click", startNewGame);
    ui.winTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    ui.loseRetryBtn.addEventListener("click", restartCurrentLevel);
    ui.loseTitleBtn.addEventListener("click", () => setGameState(GAME_STATES.TITLE));

    window.addEventListener("resize", resizeCanvas);
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      const ro = new ResizeObserver(resizeCanvas);
      ro.observe(canvas.parentElement);
    }

    canvas.addEventListener("pointermove", (e) => {
      if (gameState !== GAME_STATES.PLAYING) {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      hoveredTarget = hitTestInteractive(pt.x, pt.y);
      canvas.classList.toggle("is-interactive", hoveredTarget !== null);
    });

    canvas.addEventListener("pointerleave", () => {
      hoveredTarget = null;
      canvas.classList.remove("is-interactive");
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (gameState !== GAME_STATES.PLAYING) {
        return;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      const hit = hitTestInteractive(pt.x, pt.y);
      if (!hit) {
        return;
      }
      if (hit.type === "button") {
        if (hit.id === "action") {
          activateSelectedControl();
        } else if (hit.id === "intakeMinus") {
          adjustPlantSetting("intake", -intakeSystem.stepPct);
        } else if (hit.id === "intakePlus") {
          adjustPlantSetting("intake", intakeSystem.stepPct);
        } else if (hit.id === "flowMinus") {
          adjustPlantSetting("pumpFlow", -plantSettings.stepPct);
        } else if (hit.id === "flowPlus") {
          adjustPlantSetting("pumpFlow", plantSettings.stepPct);
        } else if (hit.id === "chemMinus") {
          adjustPlantSetting("chemDose", -plantSettings.stepPct);
        } else if (hit.id === "chemPlus") {
          adjustPlantSetting("chemDose", plantSettings.stepPct);
        }
      } else if (hit.type === "valve") {
        toggleValve(hit.id);
      } else if (hit.type === "unit") {
        selectedUnitId = hit.id;
        selectedTarget = hit;
      } else {
        selectedUnitId = null;
        selectedTarget = hit;
      }
    });

    window.addEventListener("keydown", (e) => {
      // Ignore held-key OS auto-repeat so actions cannot fire accidentally
      if (e.repeat) {
        inputGuard.blockedCount += 1;
        return;
      }

      // Brief guard right after changing game states
      if (performance.now() - inputGuard.lastStateSwitchMs < INPUT_COOLDOWNS.STATE_SWITCH_MS) {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          inputGuard.blockedCount += 1;
          return;
        }
      }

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
          if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4" || e.code === "Digit5") {
            e.preventDefault();
            selectStageByNumber(Number(e.code.replace("Digit", "")));
          } else if (e.code === "Tab") {
            e.preventDefault();
            cycleValveSelection();
          } else if (e.code === "ArrowRight" || e.code === "KeyD") {
            e.preventDefault();
            cycleControlSelection(1);
          } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
            e.preventDefault();
            cycleControlSelection(-1);
          } else if (e.code === "KeyE" || e.code === "Enter") {
            e.preventDefault();
            activateSelectedControl();
          } else if (e.code === "Comma") {
            e.preventDefault();
            adjustPlantSetting("intake", -intakeSystem.stepPct);
          } else if (e.code === "Period") {
            e.preventDefault();
            adjustPlantSetting("intake", intakeSystem.stepPct);
          } else if (e.code === "ArrowUp" || e.code === "KeyW") {
            e.preventDefault();
            adjustPlantSetting("pumpFlow", plantSettings.stepPct);
          } else if (e.code === "ArrowDown" || e.code === "KeyS") {
            e.preventDefault();
            adjustPlantSetting("pumpFlow", -plantSettings.stepPct);
          } else if (e.code === "Equal" || e.code === "NumpadAdd" || e.code === "BracketRight") {
            e.preventDefault();
            adjustPlantSetting("chemDose", plantSettings.stepPct);
          } else if (e.code === "Minus" || e.code === "NumpadSubtract" || e.code === "BracketLeft") {
            e.preventDefault();
            adjustPlantSetting("chemDose", -plantSettings.stepPct);
          } else if (e.code === "KeyP" || e.code === "Space") {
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
