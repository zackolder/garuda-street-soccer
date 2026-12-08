// Garuda Street Soccer — Main game loop, retro pixel HUD sync & match/penalty lifecycle.
import { MATCH } from './config.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MatchWorld } from './world.js';
import { PixelStadiumRenderer } from './render.js';

const canvas = document.getElementById('game-canvas');
const scoreRedEl = document.getElementById('score-red');
const scoreBlueEl = document.getElementById('score-blue');
const clockEl = document.getElementById('match-clock');
const clockLabelEl = document.getElementById('clock-label');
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
const btnPenalty = document.getElementById('btn-penalty');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnEndPenalty = document.getElementById('btn-end-penalty');
const btnMute = document.getElementById('btn-mute');

const sound = new SoundEngine();
const input = new InputManager(canvas);
const world = new MatchWorld(sound);
const renderer = new PixelStadiumRenderer(canvas);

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

function clearFocus() {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  input.resetActionTriggers();
}

function startMatch() {
  sound.unlock();
  clearFocus();
  overlayStartEl.classList.add('hidden');
  overlayEndEl.classList.add('hidden');
  world.startNewMatch();
}

function startPenaltyMode() {
  sound.unlock();
  clearFocus();
  overlayStartEl.classList.add('hidden');
  overlayEndEl.classList.add('hidden');
  world.startPenaltyShootout();
}

btnKickoff.addEventListener('click', startMatch);
btnPlayAgain.addEventListener('click', startMatch);
if (btnPenalty) btnPenalty.addEventListener('click', startPenaltyMode);
if (btnEndPenalty) btnEndPenalty.addEventListener('click', startPenaltyMode);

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

  if (world.mode === 'penalty' && world.penalty) {
    clockEl.textContent = `RD ${world.penalty.round}/${world.penalty.maxRounds}`;
    clockLabelEl.textContent = 'PENALTIES';
  } else {
    clockEl.textContent = formatClock(world.timeLeft);
    clockLabelEl.textContent = '5v5 ARCADE';
  }

  const active = world.getControlledPlayer();
  if (active) {
    activeNameEl.textContent = `#${active.number} ${active.name.toUpperCase()}`;
    activeRoleEl.textContent = active.role;
    const stamPct = Math.round(active.stamina);
    staminaFillEl.style.width = `${stamPct}%`;
    staminaFillEl.classList.toggle('low', stamPct < 24);
    powerFillEl.style.width = `${Math.round(active.chargeRatio * 100)}%`;
  }

  const showBanner = Boolean(world.bannerText) && (
    world.phase === 'kickoff' ||
    world.phase === 'goal-slowmo' ||
    world.phase === 'penalty-aim' ||
    world.phase === 'penalty-result'
  );

  if (showBanner) {
    bannerTitleEl.textContent = world.bannerText;
    bannerSubEl.textContent = world.bannerSub;
    bannerBoxEl.className = 'banner-box';
    if ((world.phase === 'goal-slowmo' || world.phase === 'penalty-result') && world.lastScoringTeam) {
      bannerBoxEl.classList.add(world.lastScoringTeam);
    }
    bannerEl.classList.add('visible');
  } else {
    bannerEl.classList.remove('visible');
  }

  if (world.phase === 'fulltime' && lastPhase !== 'fulltime') {
    overlayEndEl.classList.remove('hidden');
    ftScoreRedEl.textContent = String(world.score.red);
    ftScoreBlueEl.textContent = String(world.score.blue);

    const prefix = world.mode === 'penalty' ? 'PENALTIES' : 'FULL TIME';
    if (world.score.red > world.score.blue) {
      ftBadgeEl.textContent = `${prefix} — VICTORY`;
      ftHeadlineEl.textContent = 'GARUDA STREET WINS!';
    } else if (world.score.blue > world.score.red) {
      ftBadgeEl.textContent = prefix;
      ftHeadlineEl.textContent = 'KOMODO FC WINS!';
    } else {
      ftBadgeEl.textContent = prefix;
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

  if (sampled.confirm && (world.phase === 'title' || world.phase === 'fulltime')) {
    startMatch();
  }

  if (sampled.clickUV && world.phase === 'playing') {
    sound.unlock();
    const pickedId = renderer.pickTeammateAtUV(sampled.clickUV, world.players);
    if (pickedId) {
      world.handleTeammateClick(pickedId);
    }
  }

  accumulator += frameDt;
  while (accumulator >= MATCH.fixedDt) {
    world.step(MATCH.fixedDt, sampled);
    sampled.pass = false;
    sampled.tackle = false;
    sampled.switchPlayer = false;
    sampled.shootReleased = false;
    sampled.confirm = false;
    accumulator -= MATCH.fixedDt;
  }

  renderer.render(world, frameDt);
  updateHUD();

  requestAnimationFrame(tick);
}

// Read-only state inspector for automated browser play-testing
window.__GARUDA_STATE__ = () => {
  const active = world.getControlledPlayer();
  return {
    mode: world.mode,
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
    passTargetId: world.passTargetId,
    controlledPos: active
      ? {
          x: Number(active.x.toFixed(2)),
          z: Number(active.z.toFixed(2)),
          stamina: Number(active.stamina.toFixed(1)),
          chargeRatio: Number(active.chargeRatio.toFixed(2)),
          sliding: active.slideTimer > 0,
          slideRecovering: active.slideRecoverTimer > 0,
          specialPose: active.specialPose,
        }
      : null,
    keepersDiving: world.players.filter((p) => p.role === 'GK' && p.diveTimer > 0).map((p) => p.id),
    ballCurveApplied: world.ball.curveApplied,
    replayFrameCount: world.replayFrames.length,
    carrierId: world.ballCarrier ? world.ballCarrier.id : null,
    spectatorCount: renderer.spectators.length,
    stats: { ...world.stats },
  };
};

requestAnimationFrame(tick);
