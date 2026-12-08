// Garuda Street Soccer — Core configuration, pitch dimensions, teams & tuning.

export const MATCH = {
  durationSec: 120,
  kickoffFreezeSec: 0.75,
  goalCelebrateSec: 2.6,
  fixedDt: 1 / 60,
  maxFrameDt: 0.1,
};

export const PITCH = {
  length: 44,      // X axis: -22 to +22
  width: 28,       // Z axis: -14 to +14
  halfL: 22,
  halfW: 14,
  blockSize: 2,    // Chunky 2x2 voxel grass tiles
  goalWidth: 7.4,  // Z: -3.7 to +3.7
  goalHalfW: 3.7,
  goalHeight: 3.1,
  goalDepth: 2.8,
  penaltyDepth: 6.5,
  penaltyWidth: 13.5,
  centerRadius: 4.2,
  boardHeight: 0.85,
};

export const BALL = {
  radius: 0.44,
  gravity: 24,
  groundDrag: 2.35,
  airDrag: 0.35,
  bounceRestitution: 0.62,
  boardRestitution: 0.74,
  postRestitution: 0.78,
  stopSpeed: 0.08,
  maxSpeed: 33,
};

export const PLAYER = {
  radius: 0.68,
  baseSpeed: 8.6,
  sprintSpeed: 12.2,
  accel: 42,
  dribbleSpeedFactor: 0.90,
  staminaMax: 100,
  staminaDrainPerSec: 32,
  staminaRegenIdle: 24,
  staminaRegenJog: 13,
  staminaMinSprint: 12,
  pickupRadius: 1.22,
  tackleRadius: 1.38,
  tackleCooldown: 0.65,
  dribbleLead: 0.96,
  passSpeedMin: 14.5,
  passSpeedMax: 21.5,
  shotPowerMin: 17.5,
  shotPowerMax: 29.5,
  shotChargeSec: 0.68,
  shotLoftMin: 3.4,
  shotLoftMax: 9.6,
};

export const CAMERA = {
  fov: 39,
  basePos: { x: 0, y: 31.8, z: 37.8 },
  baseLook: { x: 0, y: 0.6, z: -1.6 },
  followX: 0.22,
  followZ: 0.12,
  maxPanX: 5.2,
  maxPanZ: 2.2,
  lerpSpeed: 4.8,
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'GARUDA STREET',
    shortName: 'GAR',
    attackDir: 1, // Attacks +X (right goal)
    jersey: '#d92838',
    jerseyDark: '#9e1926',
    shorts: '#f7f4ea',
    socks: '#d92838',
    accent: '#ffd147',
    gkJersey: '#f2b824',
    gkShorts: '#222831',
    roster: [
      { number: 1,  role: 'GK',  name: 'Bima',   home: [-19.8,  0.0], skin: '#d89b6e', hair: '#1d1a1a' },
      { number: 4,  role: 'DEF', name: 'Surya',  home: [-12.2, -3.6], skin: '#c48354', hair: '#231c18' },
      { number: 7,  role: 'WNG', name: 'Raka',   home: [ -7.4,  7.4], skin: '#e2ae82', hair: '#171717' },
      { number: 10, role: 'MID', name: 'Arjun',  home: [ -2.2,  0.0], skin: '#d19264', hair: '#2c1e16' },
      { number: 9,  role: 'FWD', name: 'Dimas',  home: [ -4.6, -7.2], skin: '#b9774b', hair: '#181414' },
    ],
  },
  blue: {
    id: 'blue',
    name: 'KOMODO FC',
    shortName: 'KOM',
    attackDir: -1, // Attacks -X (left goal)
    jersey: '#1e68e6',
    jerseyDark: '#1245a3',
    shorts: '#eef4ff',
    socks: '#1e68e6',
    accent: '#5ce1e6',
    gkJersey: '#27b87a',
    gkShorts: '#1c2430',
    roster: [
      { number: 1,  role: 'GK',  name: 'Fajar',  home: [ 19.8,  0.0], skin: '#d49a6c', hair: '#19191b' },
      { number: 4,  role: 'DEF', name: 'Dewa',   home: [ 12.2,  3.6], skin: '#be7d52', hair: '#241c17' },
      { number: 7,  role: 'WNG', name: 'Ilham',  home: [  7.4, -7.4], skin: '#e0aa7e', hair: '#181818' },
      { number: 10, role: 'MID', name: 'Nando',  home: [  5.6,  1.2], skin: '#c9885b', hair: '#2a1d15' },
      { number: 9,  role: 'FWD', name: 'Tegar',  home: [  5.2,  6.8], skin: '#d79b6f', hair: '#141414' },
    ],
  },
};

export const COLORS = {
  skyTop: 0x6dc5ff,
  skyHorizon: 0xc9ecff,
  sunLight: 0xfff5dc,
  grassLight: '#68c945',
  grassDark: '#57b538',
  dirtSide: '#7f5434',
  dirtTop: '#9c6b43',
  standConcrete: 0xd9d2c3,
  standStep: 0xc2b8a3,
  standRoof: 0x3b4859,
  spectatorPalette: [
    0xe63946, 0xd92838, 0xff6b6b, 0xffd147,
    0x1e68e6, 0x3a86ff, 0x5ce1e6, 0x2ec4b6,
    0xf4a261, 0xff9f1c, 0x9b5de5, 0xf15bb5,
    0x4cc9f0, 0x8ac926, 0xffffff, 0xffe5b4,
  ],
  skinPalette: [0xe8b891, 0xd89b6e, 0xc48354, 0xae6e44, 0xf2caa7],
};
