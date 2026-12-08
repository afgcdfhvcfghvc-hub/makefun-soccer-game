// Harbor Lights Derby: constants, teams, formations and match settings.
// Every number here is real and shown on screen: 7v7, 14 players, 2 formations,
// a 90-minute clock, golden-goal extra time, wind and stamina.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// Pitch rectangle (the playing surface inside the stands).
export const PITCH = { x: 96, y: 128, w: 1088, h: 544 };
export const GOAL_MOUTH = 150; // goal mouth height in px
export const GOAL_DEPTH = 26;

// A 90-minute match played in 240 real seconds: 1 match minute = 2.667 s.
export const MATCH_MINUTES = 90;
export const MATCH_SECONDS = 240;
export const EXTRA_MINUTES = 15;
export const EXTRA_SECONDS = 40;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'HARBOR LIGHTS',
    short: 'HBR',
    kit: '#19b8d8', // cyan shirts
    kitTrim: '#0b5f73',
    shorts: '#10233a',
    socks: '#19b8d8',
  },
  away: {
    key: 'away',
    name: 'DOCKSIDE UTD',
    short: 'DOC',
    kit: '#f2a71b', // amber shirts
    kitTrim: '#7a2e0e',
    shorts: '#3a1408',
    socks: '#f2a71b',
  },
};

// Formation slots as fractions of pitch length (0 = own goal line, 1 = far goal)
// and fractions of pitch width. 7 players: 1 GK, 2 DF, 3 MF, 1 FW.
export const FORMATIONS = {
  home: [
    { role: 'GK', x: 0.03, y: 0.50 },
    { role: 'DF', x: 0.22, y: 0.26 },
    { role: 'DF', x: 0.22, y: 0.74 },
    { role: 'MF', x: 0.45, y: 0.20 },
    { role: 'MF', x: 0.45, y: 0.50 },
    { role: 'MF', x: 0.45, y: 0.80 },
    { role: 'FW', x: 0.68, y: 0.50 },
  ],
  away: [
    { role: 'GK', x: 0.97, y: 0.50 },
    { role: 'DF', x: 0.78, y: 0.26 },
    { role: 'DF', x: 0.78, y: 0.74 },
    { role: 'MF', x: 0.55, y: 0.20 },
    { role: 'MF', x: 0.55, y: 0.50 },
    { role: 'MF', x: 0.55, y: 0.80 },
    { role: 'FW', x: 0.32, y: 0.50 },
  ],
};

export const PLAYER_NAMES = {
  home: ['MARLOW', 'KEANE', 'OKAFOR', 'SILVA', 'BRANN', 'PETROV', 'HAYES'],
  away: ['DOYLE', 'KOVAC', 'NWANKWO', 'REYES', 'LINDQ', 'ABE', 'FROST'],
};

export const PLAYER_NUMBERS = {
  home: [1, 4, 5, 6, 8, 10, 9],
  away: [1, 2, 3, 7, 8, 11, 9],
};

// Player tuning: base speed, sprint speed, stamina drain / regen per second.
export const PLAYER = {
  radius: 13,
  baseSpeed: 178,
  sprintSpeed: 262,
  accel: 900,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 13,
  tackleRange: 30,
  tackleCooldown: 1.4,
};

export const BALL = {
  radius: 7,
  friction: 0.62, // per-second velocity retention factor (exponential)
  maxSpeed: 980,
  passSpeed: 520,
  shootSpeed: 760,
  dribbleKick: 210,
};

// Harbor wind: a steady breeze off the water that pushes the ball.
// It changes direction at half time and is shown in the HUD.
export const WINDS = [
  { label: 'WIND NW 14 km/h', ax: -11, ay: 5 },
  { label: 'WIND W 11 km/h', ax: -9, ay: -3 },
];

export const CONTROLS = [
  ['MOVE', 'WASD / ARROW KEYS'],
  ['PASS', 'X  or  LEFT CLICK (aim with mouse)'],
  ['SHOOT', 'SPACE  or  RIGHT CLICK'],
  ['SPRINT', 'HOLD SHIFT (uses stamina)'],
  ['TACKLE', 'C'],
  ['PAUSE', 'P'],
  ['SOUND', 'M'],
];
