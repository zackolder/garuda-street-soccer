// Garuda Street Soccer — 2D Retro Pixel-Art Arcade Configuration (Pixel Cup arcade style).

export const VIEW = {
  width: 426,       // Crisp 16:9 pixel buffer (scales ~3x cleanly to 1280x720)
  height: 240,
  worldW: 484,      // Full stadium canvas width in logical pixels
  worldH: 292,      // Full stadium canvas height in logical pixels
  pxPerUnitX: 7.4,  // World X (-22..+22 -> 325.6 logical px pitch length)
  pxPerUnitZ: 5.5,  // World Z (-14..+14 -> 154.0 logical px pitch height, 3/4 top-down aspect)
  heightScale: 6.2, // Logical px lifted upward per unit of ball/player Y height
  camFollowX: 0.24,
  camFollowZ: 0.20,
  camLerp: 6.5,
};

export const MATCH = {
  durationSec: 120,
  kickoffFreezeSec: 0.85,
  goalSlowMoSec: 1.25,
  goalSlowMoScale: 0.28,
  goalReplayFrames: 132, // ~2.2 seconds of buildup + goal recorded at 60Hz
  goalCelebrateSec: 2.5,
  fixedDt: 1 / 60,
  maxFrameDt: 0.08,
};

export const PITCH = {
  length: 44,      // X: -22 to +22
  width: 28,       // Z: -14 to +14
  halfL: 22,
  halfW: 14,
  goalWidth: 8.2,  // Z: -4.1 to +4.1
  goalHalfW: 4.1,
  goalHeight: 3.2,
  goalDepth: 2.6,
  penaltyDepth: 6.6,
  penaltyWidth: 14.0,
  centerRadius: 4.4,
};

export const BALL = {
  radius: 0.45,
  gravity: 24.5,
  groundDrag: 2.15,
  airDrag: 0.30,
  bounceRestitution: 0.64,
  boardRestitution: 0.76,
  postRestitution: 0.80,
  stopSpeed: 0.08,
  maxSpeed: 34,
};

export const PLAYER = {
  radius: 0.72,
  baseSpeed: 9.2,
  sprintSpeed: 13.0,
  accel: 48,
  dribbleSpeedFactor: 0.91,
  staminaMax: 100,
  staminaDrainPerSec: 30,
  staminaRegenIdle: 26,
  staminaRegenJog: 14,
  staminaMinSprint: 12,
  pickupRadius: 1.32,
  tackleRadius: 1.52,
  slideSpeed: 17.5,
  slideDuration: 0.34,
  slideMissRecover: 0.65, // Penalty pause when a slide tackle misses!
  slideCooldown: 0.95,
  diveDuration: 0.48,
  diveRecover: 0.30,
  diveSpeed: 13.8,
  tackleCooldown: 0.62,
  dribbleLead: 1.02,
  passSpeedMin: 15.8,
  passSpeedMax: 23.2,
  passLobHoldSec: 0.22,   // Hold X >= 0.22s for a lofted Lob Pass
  shotPowerMin: 16.5,
  shotPowerMax: 32.8,
  shotChargeSec: 0.68,
  shotLoftMin: 2.6,
  shotLoftMax: 10.4,
  curveForce: 19.5,       // Lateral after-touch Magnus bend on shots in flight
  curveDuration: 0.78,
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'GARUDA STREET',
    shortName: 'GAR',
    attackDir: 1,
    jersey: '#e0293b',
    jerseyLight: '#ff5263',
    jerseyDark: '#991523',
    shorts: '#f7f4eb',
    socks: '#e0293b',
    accent: '#ffd43b',
    gkJersey: '#f4b41a',
    gkJerseyLight: '#ffe066',
    gkJerseyDark: '#b37900',
    gkShorts: '#202634',
    roster: [
      { number: 1,  role: 'GK',  name: 'Bima',  home: [-19.8,  0.0], skin: '#e0a372', hair: '#1d191a', hairStyle: 0 },
      { number: 4,  role: 'DEF', name: 'Surya', home: [-12.6, -2.6], skin: '#c98859', hair: '#261d17', hairStyle: 1 },
      { number: 7,  role: 'WNG', name: 'Raka',  home: [ -7.4,  6.4], skin: '#e8b588', hair: '#18181b', hairStyle: 2 },
      { number: 10, role: 'MID', name: 'Arjun', home: [ -2.0,  0.0], skin: '#d89868', hair: '#2e1f16', hairStyle: 3 },
      { number: 9,  role: 'FWD', name: 'Dimas', home: [ -6.2, -5.0], skin: '#be7b4e', hair: '#1a1515', hairStyle: 1 },
    ],
  },
  blue: {
    id: 'blue',
    name: 'KOMODO FC',
    shortName: 'KOM',
    attackDir: -1,
    jersey: '#1e6df0',
    jerseyLight: '#569dff',
    jerseyDark: '#1044a6',
    shorts: '#eef5ff',
    socks: '#1e6df0',
    accent: '#5ce1e6',
    gkJersey: '#22c57e',
    gkJerseyLight: '#68eba9',
    gkJerseyDark: '#128050',
    gkShorts: '#1c2433',
    roster: [
      { number: 1,  role: 'GK',  name: 'Fajar', home: [ 19.8,  0.0], skin: '#dba070', hair: '#1a1a1f', hairStyle: 0 },
      { number: 4,  role: 'DEF', name: 'Dewa',  home: [ 12.6,  2.6], skin: '#c48356', hair: '#261d17', hairStyle: 2 },
      { number: 7,  role: 'WNG', name: 'Ilham', home: [  6.8, -5.0], skin: '#e5b084', hair: '#191919', hairStyle: 1 },
      { number: 10, role: 'MID', name: 'Nando', home: [  5.6,  0.6], skin: '#cf8e60', hair: '#2d1e15', hairStyle: 3 },
      { number: 9,  role: 'FWD', name: 'Tegar', home: [  5.8,  6.2], skin: '#dca072', hair: '#141414', hairStyle: 2 },
    ],
  },
};

export const PALETTE = {
  grassA: '#49b83d',
  grassB: '#3ea634',
  grassHighlight: '#5ec94f',
  grassShadow: '#338c2a',
  verge: '#348e2c',
  line: '#f8faf5',
  outline: '#141824',
  standBg: '#464d5e',
  standStepA: '#c4bba8',
  standStepB: '#aba18e',
  standRoof: '#252e42',
  spectatorShirts: [
    '#e0293b', '#ff5263', '#ffd43b', '#ffffff',
    '#1e6df0', '#569dff', '#5ce1e6', '#22c57e',
    '#ff8c24', '#f4a261', '#a855f7', '#f472b6',
    '#84cc16', '#fde047', '#38bdf8', '#fb7185',
  ],
  spectatorSkins: ['#f0c59b', '#e0a372', '#c98859', '#b57449', '#f5d2b0'],
};
