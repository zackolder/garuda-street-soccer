// Garuda Street Soccer — Main game loop, HUD synchronization, and match lifecycle.
import { MATCH } from './config.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MatchWorld } from './world.js';
import { StadiumRenderer } from './render.js';

const canvas = document.getElementById('game-canvas');
const scoreRedEl = document.getElementById('score-red');
const scoreBlueEl = document.getElementById('score-blue');
const clockEl = document.getElementById('match-clock');
const activeNameEl = document.getElementById('active-player-name');
const activeRoleEl = document.getElementById('active-player-role');
const staminaFillEl = document.getElementById('stamina-fill');
const powerFillEl = document.getElementById('power-fill');

const bannerEl = document.getElementById('event-banner');
const bannerBoxEl = document.getElementById('banner-box');
const bannerTitleEl = document.getElementById('banner-title');
const bannerSubEl = document.getElementById('banner-sub');

const overlayStartEl = document.getElementById('overlay-start');
const overlayEndEl = document.getElementById('overlay-end');
const ftBadgeEl = document.getElementById('ft-badge');
const ftHeadlineEl = document.getElementById('ft-headline');
const ftScoreRedEl = document.getElementById('ft-score-red');
const ftScoreBlueEl = document.getElementById('ft-score-blue');
const statRedShotsEl = document.getElementById('stat-red-shots');
const statBlueShotsEl = document.getElementById('stat-blue-shots');
const statRedPassesEl = document.getElementById('stat-red-passes');
const statBluePassesEl = document.getElementById('stat-blue-passes');
const statRedPossEl = document.getElementById('stat-red-poss');
const statBluePossEl = document.getElementById('stat-blue-poss');

const btnKickoff = document.getElementById('btn-kickoff');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnMute = document.getElementById('btn-mute');

const sound = new SoundEngine();
const input = new InputManager(canvas);
const world = new MatchWorld(sound);
const renderer = new StadiumRenderer(canvas);

input.bindTouchControls({
  up: document.getElementById('touch-up'),
  down: document.getElementById('touch-down'),
  left: document.getElementById('touch-left'),
  right: document.getElementById('touch-right'),
  pass: document.getElementById('touch-pass'),
  shoot: document.getElementById('touch-shoot'),
  sprint: document.getElementById('touch-sprint'),
});

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function startMatch() {
  sound.unlock();
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  input.resetActionTriggers();
  overlayStartEl.classList.add('hidden');
  overlayEndEl.classList.add('hidden');
  world.startNewMatch();
}

btnKickoff.addEventListener('click', startMatch);
btnPlayAgain.addEventListener('click', startMatch);
btnMute.addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
});

window.addEventListener('resize', () => renderer.resize());

let lastPhase = world.phase;
let accumulator = 0;
let prevNow = performance.now();

function updateHUD() {
  scoreRedEl.textContent = String(world.score.red);
  scoreBlueEl.textContent = String(world.score.blue);
  clockEl.textContent = formatClock(world.timeLeft);

  const active = world.getControlledPlayer();
  if (active) {
    activeNameEl.textContent = `#${active.number} ${active.name.toUpperCase()}`;
    activeRoleEl.textContent = active.role;
    const stamPct = Math.round(active.stamina);
    staminaFillEl.style.width = `${stamPct}%`;
    staminaFillEl.classList.toggle('low', stamPct < 24);
    powerFillEl.style.width = `${Math.round(active.chargeRatio * 100)}%`;
  }

  // Event banner (Kickoff or Goal)
  if (world.bannerText && (world.phase === 'kickoff' || world.phase === 'goal')) {
    bannerTitleEl.textContent = world.bannerText;
    bannerSubEl.textContent = world.bannerSub;
    bannerBoxEl.className = 'banner-box';
    if (world.phase === 'goal' && world.lastScoringTeam) {
      bannerBoxEl.classList.add(world.lastScoringTeam);
    }
    bannerEl.classList.add('visible');
  } else {
    bannerEl.classList.remove('visible');
  }

  // Phase transition into Full-Time
  if (world.phase === 'fulltime' && lastPhase !== 'fulltime') {
    overlayEndEl.classList.remove('hidden');
    ftScoreRedEl.textContent = String(world.score.red);
    ftScoreBlueEl.textContent = String(world.score.blue);

    if (world.score.red > world.score.blue) {
      ftBadgeEl.textContent = 'FULL TIME — VICTORY';
      ftHeadlineEl.textContent = 'GARUDA STREET WINS!';
    } else if (world.score.blue > world.score.red) {
      ftBadgeEl.textContent = 'FULL TIME';
      ftHeadlineEl.textContent = 'KOMODO FC WINS!';
    } else {
      ftBadgeEl.textContent = 'FULL TIME';
      ftHeadlineEl.textContent = 'HONORS EVEN — DRAW!';
    }

    statRedShotsEl.textContent = String(world.stats.redShots);
    statBlueShotsEl.textContent = String(world.stats.blueShots);
    statRedPassesEl.textContent = String(world.stats.redPasses);
    statBluePassesEl.textContent = String(world.stats.bluePasses);

    const totalPoss = world.stats.redPossession + world.stats.bluePossession;
    const redPct = totalPoss > 0.1 ? Math.round((world.stats.redPossession / totalPoss) * 100) : 50;
    statRedPossEl.textContent = `${redPct}%`;
    statBluePossEl.textContent = `${100 - redPct}%`;
  }
  lastPhase = world.phase;
}

function tick(now) {
  const frameDt = Math.min(MATCH.maxFrameDt, Math.max(0.001, (now - prevNow) / 1000));
  prevNow = now;

  const sampled = input.sample(frameDt);

  if (sampled.mute) {
    sound.unlock();
    const muted = sound.toggleMute();
    btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
  }

  // Allow Enter/Space to start or replay from title / full-time overlays
  if (sampled.confirm && (world.phase === 'title' || world.phase === 'fulltime')) {
    startMatch();
  }

  // Mouse click on a Garuda teammate to pass (if holding ball) or switch
  if (sampled.clickNDC && world.phase === 'playing') {
    sound.unlock();
    const pickedId = renderer.pickTeammateAtNDC(sampled.clickNDC, world.players);
    if (pickedId) {
      world.handleTeammateClick(pickedId);
    }
  }

  accumulator += frameDt;
  while (accumulator >= MATCH.fixedDt) {
    world.step(MATCH.fixedDt, sampled);
    // Clear one-shot triggers after first sub-step so they don't double-fire
    sampled.pass = false;
    sampled.switchPlayer = false;
    sampled.shootReleased = false;
    accumulator -= MATCH.fixedDt;
  }

  renderer.render(world, frameDt);
  updateHUD();

  requestAnimationFrame(tick);
}

// Lightweight read-only debug handle for automated browser verification
window.__GARUDA_STATE__ = () => {
  const active = world.getControlledPlayer();
  return {
    phase: world.phase,
    timeLeft: Number(world.timeLeft.toFixed(2)),
    score: { ...world.score },
    ball: {
      x: Number(world.ball.x.toFixed(2)),
      y: Number(world.ball.y.toFixed(2)),
      z: Number(world.ball.z.toFixed(2)),
      vx: Number(world.ball.vx.toFixed(2)),
      vz: Number(world.ball.vz.toFixed(2)),
    },
    controlledId: world.controlledId,
    controlledPos: active
      ? { x: Number(active.x.toFixed(2)), z: Number(active.z.toFixed(2)), stamina: Number(active.stamina.toFixed(1)) }
      : null,
    carrierId: world.ballCarrier ? world.ballCarrier.id : null,
    spectatorCount: renderer.spectators.length,
    stats: { ...world.stats },
  };
};

requestAnimationFrame(tick);
