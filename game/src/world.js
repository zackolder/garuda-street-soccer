// Garuda Street Soccer — 2D Top-Down Arcade Match Simulation:
// Charge Shooting + Curve, Risky Slide Tackle, Locked/Through/Lob Passing,
// Goalkeeper Diving, Goal Slow-Mo + Instant Replay, Contextual Bicycle Kick & Diving Header, and Penalty Kicks.
import { BALL, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { computePlayerAI } from './ai.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class MatchWorld {
  constructor(sound) {
    this.sound = sound;
    this.mode = 'match'; // 'match' | 'penalty'
    this.phase = 'title'; // 'title' | 'kickoff' | 'playing' | 'goal-slowmo' | 'goal-replay' | 'fulltime' | 'penalty-aim' | 'penalty-shot' | 'penalty-result'
    this.phaseTimer = 0;
    this.timeLeft = MATCH.durationSec;
    this.matchClock = 0;

    this.score = { red: 0, blue: 0 };
    this.stats = {
      redShots: 0,
      blueShots: 0,
      redPasses: 0,
      bluePasses: 0,
      redPossession: 0,
      bluePossession: 0,
    };

    this.kickoffTeam = 'red';
    this.lastScorer = null;
    this.lastScoringTeam = null;
    this.lastTouchedTeam = 'red';

    this.ball = {
      x: 0,
      y: BALL.radius,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rollDist: 0,
      lastKicker: null,
      pickupLock: 0,
      powerShotGlow: 0,
      curveTimer: 0,
      curveTeam: null,
      curveApplied: false,
    };

    this.players = this._createPlayers();
    this.controlledId = 'red-10';
    this.ballCarrier = null;
    this.passTargetId = null;

    this.particles = [];
    this.skidMarks = [];
    this.callouts = [];
    this.screenShake = 0;
    this.goalNetRipple = { left: 0, right: 0 };
    this.crowdState = {
      excitement: 0.2,
      goalBoost: 0,
      focusX: 0,
      focusZ: 0,
      scoringTeam: null,
    };
    this.bannerText = '';
    this.bannerSub = '';
    this.penalty = null;

    // Instant Goal Replay ring buffer & active playback state
    this.replayBuffer = [];
    this.replayFrames = [];
    this.replayIndex = 0;
    this.activeReplayFrame = null;

    this.resetPositions('red');
  }

  _createPlayers() {
    const list = [];
    for (const teamKey of ['red', 'blue']) {
      const cfg = TEAMS[teamKey];
      for (const spec of cfg.roster) {
        list.push({
          id: `${teamKey}-${spec.number}`,
          team: teamKey,
          number: spec.number,
          role: spec.role,
          name: spec.name,
          skin: spec.skin,
          hair: spec.hair,
          hairStyle: spec.hairStyle ?? 0,
          homeX: spec.home[0],
          homeZ: spec.home[1],
          x: spec.home[0],
          z: spec.home[1],
          vx: 0,
          vz: 0,
          facing: teamKey === 'red' ? 0 : Math.PI,
          stamina: PLAYER.staminaMax,
          sprinting: false,
          sprintBlocked: false,
          tackleCooldown: 0,
          slideTimer: 0,
          slideRecoverTimer: 0,
          slideCooldown: 0,
          slideHit: false,
          slideDirX: 1,
          slideDirZ: 0,
          diveTimer: 0,
          diveRecoverTimer: 0,
          diveDirZ: 0,
          specialPose: null, // 'bicycle' | 'header' | null
          specialTimer: 0,
          jumpY: 0,
          jumpVy: 0,
          kickAnim: 0,
          runPhase: Math.random() * Math.PI * 2,
          aiHoldTimer: 0,
          chargeRatio: 0,
          aimDirX: teamKey === 'red' ? 1 : -1,
          aimDirZ: 0,
        });
      }
    }
    return list;
  }

  getControlledPlayer() {
    return this.players.find((p) => p.id === this.controlledId) || this.players[3];
  }

  startNewMatch() {
    this.mode = 'match';
    this.penalty = null;
    this.score.red = 0;
    this.score.blue = 0;
    this.stats = {
      redShots: 0,
      blueShots: 0,
      redPasses: 0,
      bluePasses: 0,
      redPossession: 0,
      bluePossession: 0,
    };
    this.timeLeft = MATCH.durationSec;
    this.kickoffTeam = 'red';
    this.lastScorer = null;
    this.lastScoringTeam = null;
    this.particles.length = 0;
    this.skidMarks.length = 0;
    this.callouts.length = 0;
    this.replayBuffer.length = 0;
    this.replayFrames = [];
    this.activeReplayFrame = null;
    this.resetPositions('red');
    this.phase = 'kickoff';
    this.phaseTimer = MATCH.kickoffFreezeSec;
    this.bannerText = 'KICK OFF!';
    this.bannerSub = 'GARUDA STREET vs KOMODO FC';
    this.crowdState.excitement = 0.5;
    this.sound?.playWhistle('kickoff');
  }

  startPenaltyShootout() {
    this.mode = 'penalty';
    this.score.red = 0;
    this.score.blue = 0;
    this.stats = { redShots: 0, blueShots: 0, redPasses: 0, bluePasses: 0, redPossession: 1, bluePossession: 1 };
    this.timeLeft = 0;
    this.particles.length = 0;
    this.skidMarks.length = 0;
    this.callouts.length = 0;
    this.replayBuffer.length = 0;
    this.activeReplayFrame = null;
    this.penalty = {
      round: 1,
      maxRounds: 5,
      kickerTeam: 'red',
      aimZ: 0,
      aimY: 1.4,
      keeperDiveZ: 0,
      shotTimer: 0,
      redTaken: 0,
      blueTaken: 0,
    };
    this._setupPenaltyRound();
    this.sound?.playWhistle('kickoff');
  }

  _setupPenaltyRound() {
    const pen = this.penalty;
    this.ballCarrier = null;
    this.ball.x = PITCH.halfL - 6.0;
    this.ball.z = 0;
    this.ball.y = BALL.radius;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.powerShotGlow = 0;
    this.ball.curveTimer = 0;

    const shooterTeam = pen.kickerTeam;
    const gkTeam = shooterTeam === 'red' ? 'blue' : 'red';
    let redIdx = 0;
    let blueIdx = 0;
    for (const p of this.players) {
      p.vx = 0;
      p.vz = 0;
      p.slideTimer = 0;
      p.slideRecoverTimer = 0;
      p.diveTimer = 0;
      p.diveRecoverTimer = 0;
      p.specialPose = null;
      p.specialTimer = 0;
      p.jumpY = 0;
      p.jumpVy = 0;
      p.kickAnim = 0;
      p.chargeRatio = 0;
      if (p.team === shooterTeam && p.number === 10) {
        p.x = PITCH.halfL - 8.2;
        p.z = 0;
        p.facing = 0;
      } else if (p.team === gkTeam && p.role === 'GK') {
        p.x = PITCH.halfL - 0.85;
        p.z = 0;
        p.facing = Math.PI;
      } else {
        const idx = p.team === 'red' ? redIdx++ : blueIdx++;
        p.x = -2.5 - (p.team === 'red' ? 1.5 : 0);
        p.z = -6 + idx * 3.0;
        p.facing = 0;
      }
    }

    this.controlledId = shooterTeam === 'red' ? 'red-10' : 'red-1';
    pen.aimZ = 0;
    pen.aimY = 1.4;
    pen.keeperDiveZ = 0;
    pen.shotTimer = 0;
    this.phase = 'penalty-aim';
    this.phaseTimer = 0;
    this.bannerText = shooterTeam === 'red' ? `PENALTY RD ${pen.round}` : `SAVE RD ${pen.round}!`;
    this.bannerSub = shooterTeam === 'red'
      ? 'AIM WITH W/S + SPACE TO SHOOT'
      : 'USE W/S TO DIVE & BLOCK KOMODO!';
  }

  resetPositions(kickoffTeam = 'red') {
    this.ball.x = 0;
    this.ball.y = BALL.radius;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.rollDist = 0;
    this.ball.lastKicker = null;
    this.ball.pickupLock = 0;
    this.ball.powerShotGlow = 0;
    this.ball.curveTimer = 0;
    this.ball.curveTeam = null;
    this.ball.curveApplied = false;
    this.ballCarrier = null;

    for (const p of this.players) {
      p.x = p.homeX;
      p.z = p.homeZ;
      if (p.team === kickoffTeam && p.number === 10) {
        p.x = kickoffTeam === 'red' ? -1.4 : 1.4;
        p.z = 0;
      } else if (p.team !== kickoffTeam && Math.hypot(p.x, p.z) < 5.0) {
        p.x = (p.team === 'red' ? -1 : 1) * 5.4;
      }
      p.vx = 0;
      p.vz = 0;
      p.facing = p.team === 'red' ? 0 : Math.PI;
      p.stamina = PLAYER.staminaMax;
      p.sprinting = false;
      p.sprintBlocked = false;
      p.tackleCooldown = 0;
      p.slideTimer = 0;
      p.slideRecoverTimer = 0;
      p.slideCooldown = 0;
      p.slideHit = false;
      p.diveTimer = 0;
      p.diveRecoverTimer = 0;
      p.specialPose = null;
      p.specialTimer = 0;
      p.jumpY = 0;
      p.jumpVy = 0;
      p.kickAnim = 0;
      p.aiHoldTimer = 0;
      p.chargeRatio = 0;
    }

    this.controlledId = 'red-10';
  }

  handleTeammateClick(playerId) {
    if (this.mode !== 'match') return;
    const clicked = this.players.find((p) => p.id === playerId && p.team === 'red');
    if (!clicked) return;

    const active = this.getControlledPlayer();
    if (this.phase === 'playing' && this.ballCarrier === active && clicked.id !== active.id) {
      this._executePass(active, clicked, 'ground');
      this.controlledId = clicked.id;
    } else {
      this.controlledId = clicked.id;
    }
  }

  _recordReplaySnapshot() {
    const snap = {
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
        vx: this.ball.vx,
        vz: this.ball.vz,
        rollDist: this.ball.rollDist,
        powerShotGlow: this.ball.powerShotGlow,
      },
      goalNetRipple: { left: this.goalNetRipple.left, right: this.goalNetRipple.right },
      players: this.players.map((p) => ({
        id: p.id,
        team: p.team,
        number: p.number,
        x: p.x,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        facing: p.facing,
        jumpY: p.jumpY,
        runPhase: p.runPhase,
        kickAnim: p.kickAnim,
        slideTimer: p.slideTimer,
        slideRecoverTimer: p.slideRecoverTimer,
        diveTimer: p.diveTimer,
        diveDirZ: p.diveDirZ,
        specialPose: p.specialPose,
        specialTimer: p.specialTimer,
      })),
    };
    this.replayBuffer.push(snap);
    if (this.replayBuffer.length > MATCH.goalReplayFrames) {
      this.replayBuffer.shift();
    }
  }

  step(dt, input) {
    this.matchClock += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);

    // Update jump arcs (scaled during slow-mo)
    const simScale = this.phase === 'goal-slowmo' ? MATCH.goalSlowMoScale : 1.0;
    const simDt = dt * simScale;

    this.goalNetRipple.left = Math.max(0, this.goalNetRipple.left - simDt * 1.4);
    this.goalNetRipple.right = Math.max(0, this.goalNetRipple.right - simDt * 1.4);
    this.crowdState.goalBoost = Math.max(0, this.crowdState.goalBoost - dt * 0.28);
    this._updateParticles(simDt);
    this._updateSkidsAndCallouts(simDt);

    for (const p of this.players) {
      if (p.jumpY > 0 || p.jumpVy > 0) {
        p.jumpVy -= 20 * simDt;
        p.jumpY = Math.max(0, p.jumpY + p.jumpVy * simDt);
        if (p.jumpY === 0) p.jumpVy = 0;
      }
      if (p.specialTimer > 0) {
        p.specialTimer = Math.max(0, p.specialTimer - simDt);
        if (p.specialTimer === 0) p.specialPose = null;
      }
    }

    if (this.phase === 'title' || this.phase === 'fulltime') {
      this.activeReplayFrame = null;
      this.crowdState.excitement = this.phase === 'fulltime' ? 0.72 : 0.35;
      this.crowdState.focusX = 0;
      this.crowdState.focusZ = 0;
      if (this.phase === 'title') {
        for (const p of this.players) p.runPhase += dt * 1.2;
      }
      return;
    }

    if (this.mode === 'penalty') {
      this._stepPenaltyMode(dt, input);
      return;
    }

    if (this.phase === 'kickoff') {
      this.activeReplayFrame = null;
      this.phaseTimer -= dt;
      this.crowdState.excitement = 0.48;
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        this.bannerText = '';
        this.bannerSub = '';
      }
      return;
    }

    // --- GOAL SLOW-MO PHASE ---
    if (this.phase === 'goal-slowmo') {
      this.phaseTimer -= dt;
      this._updateBallPhysics(simDt, true);
      for (const p of this.players) {
        if (p.team === this.lastScoringTeam) {
          p.runPhase += dt * 9;
        }
        p.vx *= 0.94;
        p.vz *= 0.94;
        p.x += p.vx * simDt;
        p.z += p.vz * simDt;
      }
      // Continue capturing a few post-goal slow-mo frames into replay!
      if (this.replayBuffer.length < MATCH.goalReplayFrames + 24) {
        this._recordReplaySnapshot();
      }
      if (this.phaseTimer <= 0) {
        if (this.replayBuffer.length > 20) {
          this.phase = 'goal-replay';
          this.replayFrames = this.replayBuffer.slice();
          this.replayIndex = 0;
          this.activeReplayFrame = this.replayFrames[0];
          this.bannerText = '';
          this.bannerSub = '';
          this.crowdState.goalBoost = 0.85;
        } else {
          this._finishGoalToKickoff();
        }
      }
      return;
    }

    // --- GOAL INSTANT REPLAY PHASE ---
    if (this.phase === 'goal-replay') {
      this.crowdState.goalBoost = 0.75;
      // Allow skipping replay early with Space or Enter
      if (input.confirm || input.shootReleased) {
        this._finishGoalToKickoff();
        return;
      }
      // Advance replay cleanly (~0.88x speed so the strike reads crystal-clear!)
      this.replayIndex += 0.88;
      const idx = Math.floor(this.replayIndex);
      if (idx >= this.replayFrames.length) {
        this._finishGoalToKickoff();
      } else {
        this.activeReplayFrame = this.replayFrames[idx];
      }
      return;
    }

    // --- PLAYING PHASE ---
    this.activeReplayFrame = null;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.phase = 'fulltime';
      this.ballCarrier = null;
      this.crowdState.goalBoost = 0.95;
      this.sound?.playWhistle('fulltime');
      this.sound?.playCrowdRoar(this.score.red >= this.score.blue);
      return;
    }

    if (this.ballCarrier) {
      if (this.ballCarrier.team === 'red') this.stats.redPossession += dt;
      else this.stats.bluePossession += dt;
    }

    if (input.switchPlayer) {
      this._switchToBestDefender();
    }

    const controlled = this.getControlledPlayer();
    const aimPassTarget = this._findHumanPassTarget(controlled, input.moveX, input.moveZ);
    this.passTargetId = (this.ballCarrier === controlled && aimPassTarget) ? aimPassTarget.id : null;

    for (const p of this.players) {
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.slideCooldown = Math.max(0, p.slideCooldown - dt);
      p.diveRecoverTimer = Math.max(0, p.diveRecoverTimer - dt);
      p.kickAnim = Math.max(0, p.kickAnim - dt * 4.2);

      // 1. Goalkeeper active diving flight
      if (p.diveTimer > 0) {
        this._stepKeeperDive(p, dt);
        continue;
      }

      // 2. Active slide tackle lunge
      if (p.slideTimer > 0) {
        this._stepSlideTackle(p, dt);
        continue;
      }

      // 3. Missed-slide fallen recovery penalty (price paid for missing a slide!)
      if (p.slideRecoverTimer > 0) {
        p.slideRecoverTimer = Math.max(0, p.slideRecoverTimer - dt);
        p.vx *= Math.exp(-9 * dt);
        p.vz *= Math.exp(-9 * dt);
        p.x = clamp(p.x + p.vx * dt, -PITCH.halfL + PLAYER.radius, PITCH.halfL - PLAYER.radius);
        p.z = clamp(p.z + p.vz * dt, -PITCH.halfW + PLAYER.radius, PITCH.halfW - PLAYER.radius);
        p.chargeRatio = 0;
        continue;
      }

      // 4. Keeper post-dive recovery
      if (p.diveRecoverTimer > 0) {
        p.vx *= 0.85;
        p.vz *= 0.85;
        continue;
      }

      if (p.id === this.controlledId) {
        this._stepHumanPlayer(p, input, dt, aimPassTarget);
      } else {
        const ai = computePlayerAI(p, this, dt);
        if (ai.wantDive && p.role === 'GK') {
          this._startKeeperDive(p, ai.diveDirZ);
          continue;
        }
        this._applyPlayerMovement(p, ai.moveX, ai.moveZ, ai.sprint, dt);
        if (this.ballCarrier === p) {
          if (ai.wantShoot && ai.shootDir) {
            this._executeShot(p, ai.shootDir.x, ai.shootDir.z, ai.shootPower);
          } else if (ai.wantPass && ai.passTarget) {
            this._executePass(p, ai.passTarget, 'ground');
          }
        }
      }
    }

    this._resolvePlayerCollisions();

    // After-touch CURVE control while a user shot is flying!
    this._applyShotCurve(dt, input);

    this._updateBallPhysics(dt, false);

    // Record snapshot for instant goal replay
    this._recordReplaySnapshot();

    const nearSide = Math.abs(this.ball.z) > PITCH.halfW - 4.5;
    const nearGoal = Math.abs(this.ball.x) > PITCH.halfL - 7.5;
    const targetExc = clamp(
      0.18 + (nearSide ? 0.35 : 0) + (nearGoal ? 0.44 : 0) + (this.ball.powerShotGlow > 0.2 ? 0.35 : 0),
      0.15,
      1.0,
    );
    this.crowdState.excitement += (targetExc - this.crowdState.excitement) * Math.min(1, dt * 4);
    this.crowdState.focusX = this.ball.x;
    this.crowdState.focusZ = this.ball.z;
    this.sound?.setCrowdIntensity(Math.max(this.crowdState.excitement, this.crowdState.goalBoost));
  }

  _finishGoalToKickoff() {
    this.activeReplayFrame = null;
    this.replayBuffer.length = 0;
    this.replayFrames = [];
    this.resetPositions(this.kickoffTeam);
    this.phase = 'kickoff';
    this.phaseTimer = MATCH.kickoffFreezeSec;
    this.bannerText = 'KICK OFF!';
    this.bannerSub = `${TEAMS[this.kickoffTeam].name} BALL`;
    this.sound?.playWhistle('kickoff');
  }

  _applyShotCurve(dt, input) {
    const b = this.ball;
    if (b.curveTimer <= 0 || this.ballCarrier !== null) {
      b.curveTimer = 0;
      return;
    }
    b.curveTimer = Math.max(0, b.curveTimer - dt);
    if (b.curveTeam !== 'red') return;

    const hSpeed = Math.hypot(b.vx, b.vz);
    if (hSpeed < 6.0) return;

    // Steer curve using Left/Right (A/D) or Up/Down (W/S) while shot is flying!
    // Left (moveX < 0) curves counter-clockwise (upward when shooting right);
    // Right (moveX > 0) curves clockwise (downward when shooting right);
    // W/S also curves directly along Z for super intuitive top-down control!
    const steer = clamp(input.moveZ + input.moveX * 0.85, -1, 1);
    if (Math.abs(steer) > 0.12) {
      // Perpendicular unit vector to ball velocity (vx, vz) -> (-vz, vx) / speed
      const perpX = -b.vz / hSpeed;
      const perpZ = b.vx / hSpeed;
      const curveAccel = steer * PLAYER.curveForce;
      b.vx += perpX * curveAccel * dt;
      b.vz += perpZ * curveAccel * dt;
      // Preserve speed so curve bends trajectory cleanly without draining momentum
      const newSpeed = Math.hypot(b.vx, b.vz) || 1;
      b.vx = (b.vx / newSpeed) * hSpeed;
      b.vz = (b.vz / newSpeed) * hSpeed;

      if (!b.curveApplied) {
        b.curveApplied = true;
        this._spawnCallout(b.x, b.z, 'CURVE!', '#5ce1e6');
      }
      if (Math.random() < 0.75) {
        this.particles.push({
          x: b.x,
          y: b.y,
          z: b.z,
          vx: -perpX * steer * 1.5,
          vy: 0.4,
          vz: -perpZ * steer * 1.5,
          color: '#5ce1e6',
          size: 0.25,
          life: 0.22,
          maxLife: 0.22,
        });
      }
    }
  }

  _startKeeperDive(gk, dirZ) {
    gk.diveTimer = PLAYER.diveDuration;
    gk.diveDirZ = dirZ >= 0 ? 1 : -1;
    gk.jumpVy = 5.6;
    gk.facing = gk.team === 'red' ? 0 : Math.PI;
    this.sound?.playSlideTackle();
    this._spawnDust(gk.x, 0.1, gk.z, '#ffffff', 5);
  }

  _stepKeeperDive(gk, dt) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    const decay = 0.42 + 0.58 * (gk.diveTimer / PLAYER.diveDuration);
    gk.vx = 0;
    gk.vz = gk.diveDirZ * PLAYER.diveSpeed * decay;
    gk.z = clamp(gk.z + gk.vz * dt, -PITCH.goalHalfW - 0.5, PITCH.goalHalfW + 0.5);

    if (gk.diveTimer <= 0) {
      gk.diveRecoverTimer = PLAYER.diveRecover;
      this._spawnDust(gk.x, 0.08, gk.z, '#9ce884', 4);
    }
  }

  _stepPenaltyMode(dt, input) {
    const pen = this.penalty;
    const shooter = this.players.find((p) => p.team === pen.kickerTeam && p.number === 10);
    const keeper = this.players.find((p) => p.team !== pen.kickerTeam && p.role === 'GK');

    if (this.phase === 'penalty-aim') {
      this.crowdState.excitement = 0.65;
      this.crowdState.focusX = PITCH.halfL;
      this.crowdState.focusZ = 0;

      if (pen.kickerTeam === 'red') {
        pen.aimZ = clamp(pen.aimZ + input.moveZ * 7.5 * dt, -PITCH.goalHalfW + 0.55, PITCH.goalHalfW - 0.55);
        pen.aimY = clamp(pen.aimY - input.moveX * 2.5 * dt, 0.5, 2.5);
        if (input.shootHeld) {
          shooter.chargeRatio = clamp(input.shootChargeTime / 0.55, 0, 1);
        }
        if (input.shootReleased || input.pass) {
          const power = Math.max(0.55, shooter.chargeRatio || 0.72);
          shooter.chargeRatio = 0;
          pen.keeperDiveZ = (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 2.2);
          keeper.diveTimer = PLAYER.diveDuration;
          keeper.diveDirZ = Math.sign(pen.keeperDiveZ);
          keeper.jumpVy = 5.4;
          this._launchPenaltyKick(shooter, pen.aimZ, pen.aimY, power);
        }
      } else {
        keeper.z = clamp(keeper.z + input.moveZ * 7.0 * dt, -PITCH.goalHalfW + 0.6, PITCH.goalHalfW - 0.6);
        this.phaseTimer += dt;
        if (this.phaseTimer > 1.35) {
          const aiAimZ = (Math.random() * 2 - 1) * (PITCH.goalHalfW - 0.75);
          const aiAimY = 0.7 + Math.random() * 1.5;
          pen.keeperDiveZ = clamp(keeper.z + input.moveZ * 2.6, -PITCH.goalHalfW + 0.5, PITCH.goalHalfW - 0.5);
          keeper.diveTimer = PLAYER.diveDuration;
          keeper.diveDirZ = Math.sign(input.moveZ || (aiAimZ - keeper.z) || 1);
          keeper.jumpVy = 5.4;
          this._launchPenaltyKick(shooter, aiAimZ, aiAimY, 0.78);
        }
      }
      return;
    }

    if (this.phase === 'penalty-shot') {
      pen.shotTimer += dt;
      keeper.diveTimer = Math.max(0, keeper.diveTimer - dt);
      const diveTarget = pen.kickerTeam === 'red'
        ? pen.keeperDiveZ
        : clamp(keeper.z + input.moveZ * 11.5 * dt, -PITCH.goalHalfW + 0.55, PITCH.goalHalfW - 0.55);
      keeper.z += (diveTarget - keeper.z) * Math.min(1, dt * 6.5);

      this.ball.vy -= BALL.gravity * 0.65 * dt;
      this.ball.x += this.ball.vx * dt;
      this.ball.y = Math.max(BALL.radius, this.ball.y + this.ball.vy * dt);
      this.ball.z += this.ball.vz * dt;
      this.ball.rollDist += Math.hypot(this.ball.vx, this.ball.vz) * dt;

      const distGK = Math.hypot(keeper.x - this.ball.x, keeper.z - this.ball.z);
      if (distGK < 1.55 && this.ball.y < 2.5 && this.ball.vx > 0) {
        this.ball.vx = -6;
        this.ball.vy = 3.2;
        this.sound?.playKick(0.6);
        this.sound?.playCrowdOoh();
        this._spawnCallout(keeper.x, keeper.z, 'SAVE!', '#5ce1e6');
        this._finishPenaltyKick(false);
        return;
      }

      if (this.ball.x > PITCH.halfL + 0.3) {
        const scored = Math.abs(this.ball.z) < PITCH.goalHalfW - 0.25 && this.ball.y < PITCH.goalHeight;
        if (scored) {
          this.goalNetRipple.right = 1.0;
          this._finishPenaltyKick(true);
        } else {
          this._finishPenaltyKick(false);
        }
      } else if (pen.shotTimer > 1.8) {
        this._finishPenaltyKick(false);
      }
      return;
    }

    if (this.phase === 'penalty-result') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        if (pen.redTaken >= pen.maxRounds && pen.blueTaken >= pen.maxRounds && this.score.red !== this.score.blue) {
          this.phase = 'fulltime';
          this.crowdState.goalBoost = 0.9;
          this.sound?.playWhistle('fulltime');
          this.sound?.playCrowdRoar(this.score.red > this.score.blue);
          return;
        }
        if (pen.kickerTeam === 'red') {
          pen.kickerTeam = 'blue';
        } else {
          pen.kickerTeam = 'red';
          pen.round += 1;
        }
        this._setupPenaltyRound();
      }
    }
  }

  _launchPenaltyKick(shooter, targetZ, targetY, power) {
    const dx = PITCH.halfL + 1.2 - this.ball.x;
    const dz = targetZ - this.ball.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = 22 + power * 9;
    const flightT = dist / speed;
    this.ball.vx = (dx / dist) * speed;
    this.ball.vz = (dz / dist) * speed;
    this.ball.vy = (targetY - BALL.radius) / Math.max(0.25, flightT) + 0.5 * BALL.gravity * 0.65 * flightT;
    this.ball.powerShotGlow = 0.9;
    shooter.kickAnim = 1.0;
    shooter.x += 1.4;
    if (shooter.team === 'red') this.stats.redShots++;
    else this.stats.blueShots++;
    this.bannerText = '';
    this.bannerSub = '';
    this.phase = 'penalty-shot';
    this.sound?.playKick(0.85);
  }

  _finishPenaltyKick(scored) {
    const pen = this.penalty;
    if (pen.kickerTeam === 'red') pen.redTaken++;
    else pen.blueTaken++;

    if (scored) {
      this.score[pen.kickerTeam] += 1;
      this.lastScoringTeam = pen.kickerTeam;
      this.bannerText = 'GOOOAL!';
      this.bannerSub = `${TEAMS[pen.kickerTeam].name} CONVERTS!`;
      this.crowdState.goalBoost = 1.0;
      this._spawnConfetti(pen.kickerTeam, PITCH.halfL - 2);
      this.sound?.playCrowdRoar(pen.kickerTeam === 'red');
    } else {
      this.bannerText = 'SAVED!';
      this.bannerSub = 'GREAT DIVING STOP!';
      this.sound?.playCrowdOoh();
    }
    this.phase = 'penalty-result';
    this.phaseTimer = 1.75;
  }

  _stepHumanPlayer(p, input, dt, aimPassTarget) {
    this._applyPlayerMovement(p, input.moveX, input.moveZ, input.sprint, dt);

    // Track live aim vector for power-bar direction arrow & accurate shooting
    if (Math.hypot(input.moveX, input.moveZ) > 0.15) {
      p.aimDirX = input.moveX;
      p.aimDirZ = input.moveZ;
    } else {
      p.aimDirX = Math.cos(p.facing);
      p.aimDirZ = Math.sin(p.facing);
    }

    const hasBall = this.ballCarrier === p;
    if (hasBall) {
      if (input.shootHeld) {
        p.chargeRatio = clamp(input.shootChargeTime / PLAYER.shotChargeSec, 0, 1);
      } else {
        p.chargeRatio = 0;
      }

      if (input.pass && aimPassTarget) {
        // Pass variants:
        // - Hold X (>= 0.22s) -> high arcing LOB PASS (great for setting up Bicycle Kicks / Headers!)
        // - Shift + X -> THROUGH PASS into open space ahead of runner!
        // - Tap X -> crisp locked GROUND PASS!
        let kind = 'ground';
        if (input.passHoldTime >= PLAYER.passLobHoldSec) kind = 'lob';
        else if (input.sprint) kind = 'through';

        this._executePass(p, aimPassTarget, kind);
        this.controlledId = aimPassTarget.id;
        return;
      }

      if (input.shootReleased) {
        const power = clamp(input.shootChargeTime / PLAYER.shotChargeSec, 0.14, 1.0);
        // Aim follows player's movement direction (gentle assist only when already aiming near right goal)
        let dx = p.aimDirX;
        let dz = p.aimDirZ;
        if (dx > 0.45 && Math.abs(dz) < 0.72) {
          const toGoalX = PITCH.halfL - p.x;
          const toGoalZ = clamp(dz * 5.2, -PITCH.goalHalfW + 0.55, PITCH.goalHalfW - 0.55) - p.z;
          const gLen = Math.hypot(toGoalX, toGoalZ) || 1;
          dx = dx * 0.74 + (toGoalX / gLen) * 0.26;
          dz = dz * 0.74 + (toGoalZ / gLen) * 0.26;
        }
        const len = Math.hypot(dx, dz) || 1;
        this._executeShot(p, dx / len, dz / len, power);
        p.chargeRatio = 0;
        return;
      }
    } else {
      p.chargeRatio = 0;

      // Contextual Spectacular Skills: Bicycle Kick / Diving Header when Space is pressed near a high airborne ball!
      if ((input.shootReleased || (input.shootHeld && input.shootChargeTime < 0.08)) && this.ballCarrier === null) {
        const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
        if (dBall < 2.75 && this.ball.y >= 1.05 && this.ball.y <= 3.1) {
          this._executeContextualAirStrike(p);
          return;
        }
      }

      // Dedicated RISKY SLIDE TACKLE button: Z or C!
      if (input.tackle && p.slideCooldown <= 0) {
        this._startSlideTackle(p, input.moveX, input.moveZ);
        return;
      }

      // Pressing X when defending switches to the best defender
      if (input.pass) {
        this._switchToBestDefender();
      }
    }
  }

  _executeContextualAirStrike(p) {
    const attackDir = p.team === 'red' ? 1 : -1;
    const oppGoalX = attackDir * PITCH.halfL;
    const relX = (this.ball.x - p.x) * attackDir;
    // Overhead / behind player -> BICYCLE KICK; ahead of player -> DIVING HEADER!
    const isBicycle = relX <= 0.65 || this.ball.y >= 1.6;

    const aimZ = clamp(p.aimDirZ * 4.5, -PITCH.goalHalfW + 0.5, PITCH.goalHalfW - 0.5);
    const dx = oppGoalX - this.ball.x;
    const dz = aimZ - this.ball.z;
    const len = Math.hypot(dx, dz) || 1;

    p.specialPose = isBicycle ? 'bicycle' : 'header';
    p.specialTimer = 0.52;
    p.jumpVy = isBicycle ? 7.2 : 4.6;
    if (!isBicycle) {
      p.vx = (dx / len) * 10.5;
      p.vz = (dz / len) * 10.5;
    }
    p.facing = Math.atan2(dz, dx);

    this._executeShot(p, dx / len, dz / len, isBicycle ? 0.96 : 0.82);
    this.ball.vy = isBicycle ? 5.6 : 2.6;
    this._spawnCallout(p.x, p.z, isBicycle ? 'BICYCLE!' : 'HEADER!', '#ffd43b');
    this._spawnDust(this.ball.x, this.ball.y, this.ball.z, '#ffd43b', 12);
    this.sound?.playCrowdOoh();
  }

  _startSlideTackle(p, moveX, moveZ) {
    let dx = moveX;
    let dz = moveZ;
    if (Math.hypot(dx, dz) < 0.15) {
      dx = this.ball.x - p.x;
      dz = this.ball.z - p.z;
    }
    const len = Math.hypot(dx, dz) || 1;
    p.slideDirX = dx / len;
    p.slideDirZ = dz / len;
    p.facing = Math.atan2(p.slideDirZ, p.slideDirX);
    p.slideTimer = PLAYER.slideDuration;
    p.slideCooldown = PLAYER.slideCooldown;
    p.slideHit = false;
    this.sound?.playSlideTackle();
    this._spawnCallout(p.x, p.z, 'SLIDE!', '#ffe066');
    this._spawnDust(p.x, 0.1, p.z, '#86efac', 6);
  }

  _stepSlideTackle(p, dt) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
    const decay = 0.42 + 0.58 * (p.slideTimer / PLAYER.slideDuration);
    p.vx = p.slideDirX * PLAYER.slideSpeed * decay;
    p.vz = p.slideDirZ * PLAYER.slideSpeed * decay;
    p.x = clamp(p.x + p.vx * dt, -PITCH.halfL + PLAYER.radius, PITCH.halfL - PLAYER.radius);
    p.z = clamp(p.z + p.vz * dt, -PITCH.halfW + PLAYER.radius, PITCH.halfW - PLAYER.radius);

    if (Math.random() < 0.58) {
      this.skidMarks.push({ x: p.x, z: p.z, life: 4.2 });
      if (this.skidMarks.length > 40) this.skidMarks.shift();
      this._spawnDust(p.x, 0.08, p.z, '#9ce884', 1);
    }

    // Check if slide wins the ball!
    const dBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    if (dBall < PLAYER.tackleRadius + 0.52 && this.ball.y < 1.3) {
      if (this.ballCarrier && this.ballCarrier.team !== p.team) {
        this.ballCarrier.tackleCooldown = PLAYER.tackleCooldown + 0.35;
        this.ballCarrier.jumpVy = 4.6;
      }
      this.ballCarrier = p;
      this.lastTouchedTeam = p.team;
      p.aiHoldTimer = 0;
      p.slideHit = true;
      p.slideTimer = 0;
      if (p.team === 'red' && p.role !== 'GK') this.controlledId = p.id;
      this.sound?.playKick(0.45);
      this._spawnCallout(p.x, p.z, 'TACKLE!', '#4ade80');
      this._spawnDust(this.ball.x, 0.2, this.ball.z, '#ffffff', 7);
      return;
    }

    // If slide ended WITHOUT hitting the ball -> pay the price (fallen/stunned recovery)!
    if (p.slideTimer <= 0 && !p.slideHit) {
      p.slideRecoverTimer = PLAYER.slideMissRecover;
      this._spawnCallout(p.x, p.z, 'MISS!', '#ff6b78');
    }
  }

  _applyPlayerMovement(p, mx, mz, wantSprint, dt) {
    const moving = Math.hypot(mx, mz) > 0.08;

    if (p.stamina <= 2) p.sprintBlocked = true;
    if (p.sprintBlocked && p.stamina >= PLAYER.staminaMinSprint) p.sprintBlocked = false;

    const canSprint = wantSprint && moving && !p.sprintBlocked && p.stamina > 0;
    p.sprinting = canSprint;

    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrainPerSec * dt);
      if (Math.random() < 0.3) {
        this._spawnDust(p.x, 0.06, p.z, '#c7f5a3', 1);
      }
    } else {
      const regen = moving ? PLAYER.staminaRegenJog : PLAYER.staminaRegenIdle;
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + regen * dt);
    }

    let maxSpeed = canSprint ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
    if (p.role === 'GK') maxSpeed *= 0.88;
    if (this.ballCarrier === p) maxSpeed *= PLAYER.dribbleSpeedFactor;

    const targetVx = moving ? mx * maxSpeed : 0;
    const targetVz = moving ? mz * maxSpeed : 0;
    const blend = Math.min(1, PLAYER.accel * dt / Math.max(1, maxSpeed));
    p.vx += (targetVx - p.vx) * blend;
    p.vz += (targetVz - p.vz) * blend;

    p.x += p.vx * dt;
    p.z += p.vz * dt;

    const margin = PLAYER.radius + 0.15;
    p.x = clamp(p.x, -PITCH.halfL + margin, PITCH.halfL - margin);
    p.z = clamp(p.z, -PITCH.halfW + margin, PITCH.halfW - margin);

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.45) {
      const targetAngle = Math.atan2(p.vz, p.vx);
      let diff = targetAngle - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing += diff * Math.min(1, dt * 14);
      p.runPhase += dt * (4.2 + speed * 0.82);
    } else {
      const toBall = Math.atan2(this.ball.z - p.z, this.ball.x - p.x);
      let diff = toBall - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing += diff * Math.min(1, dt * 5);
    }
  }

  _resolvePlayerCollisions() {
    const minSep = PLAYER.radius * 2;
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < minSep) {
          const overlap = (minSep - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
        }
      }
    }
  }

  /**
   * Smart pass locking: locks onto the teammate nearest to the player's aim vector
   * (minimizing perpendicular ray distance while favoring forward cone alignment).
   */
  _findHumanPassTarget(carrier, moveX, moveZ) {
    const mates = this.players.filter((o) => o.team === carrier.team && o.id !== carrier.id);
    const hasAim = Math.hypot(moveX, moveZ) > 0.15;
    const dirX = hasAim ? moveX : Math.cos(carrier.facing);
    const dirZ = hasAim ? moveZ : Math.sin(carrier.facing);
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const ax = dirX / dLen;
    const az = dirZ / dLen;

    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const dx = m.x - carrier.x;
      const dz = m.z - carrier.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5) continue;
      // Along-ray projection & perpendicular distance from pass vector
      const along = dx * ax + dz * az;
      const perp = Math.abs(dx * -az + dz * ax);
      const cosAngle = along / dist;
      const gkPenalty = m.role === 'GK' ? -1.1 : 0;
      const behindPenalty = along < 0 ? -3.0 : 0;
      const score = cosAngle * 4.5 - perp * 0.34 - Math.abs(dist - 10.5) * 0.04 + gkPenalty + behindPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  _switchToBestDefender() {
    const redPlayers = this.players.filter((p) => p.team === 'red' && p.role !== 'GK');
    let best = null;
    let bestDist = Infinity;
    for (const p of redPlayers) {
      const d = Math.hypot(p.x - this.ball.x, p.z - this.ball.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) this.controlledId = best.id;
  }

  _executePass(kicker, target, kind = 'ground') {
    const attackDir = kicker.team === 'red' ? 1 : -1;
    const rawDist = Math.hypot(target.x - kicker.x, target.z - kicker.z);

    let tx = target.x;
    let tz = target.z;
    if (kind === 'through') {
      // Through pass: lead generously into open attacking space ahead of the runner!
      const leadX = Math.abs(target.vx) > 1.5 ? target.vx * 0.55 : attackDir * 4.8;
      const leadZ = target.vz * 0.45;
      tx = clamp(target.x + leadX, -PITCH.halfL + 1.8, PITCH.halfL - 1.8);
      tz = clamp(target.z + leadZ, -PITCH.halfW + 1.6, PITCH.halfW - 1.6);
    } else if (kind === 'lob') {
      // Lob pass: slight forward lead for aerial reception / bicycle kick / header!
      tx = clamp(target.x + target.vx * 0.32 + attackDir * 1.4, -PITCH.halfL + 1.8, PITCH.halfL - 1.8);
      tz = clamp(target.z + target.vz * 0.32, -PITCH.halfW + 1.6, PITCH.halfW - 1.6);
    } else {
      const leadTime = clamp(rawDist / 24, 0.1, 0.34);
      tx = clamp(target.x + target.vx * leadTime, -PITCH.halfL + 1.5, PITCH.halfL - 1.5);
      tz = clamp(target.z + target.vz * leadTime, -PITCH.halfW + 1.5, PITCH.halfW - 1.5);
    }

    const dx = tx - kicker.x;
    const dz = tz - kicker.z;
    const dist = Math.hypot(dx, dz) || 1;
    let speed = clamp(PLAYER.passSpeedMin + dist * 0.48, PLAYER.passSpeedMin, PLAYER.passSpeedMax);
    let vy = 1.1 + clamp(dist * 0.05, 0, 1.3);

    if (kind === 'through') {
      speed = clamp(speed * 1.08, PLAYER.passSpeedMin + 2, PLAYER.passSpeedMax + 2);
      vy = 1.5;
      if (kicker.team === 'red') this._spawnCallout(kicker.x, kicker.z, 'THROUGH!', '#5ce1e6');
    } else if (kind === 'lob') {
      // Lofted high pass over defenders' heads!
      speed = clamp(dist * 1.05, 11.5, 19.5);
      vy = clamp(8.6 + dist * 0.18, 8.6, 12.2);
      if (kicker.team === 'red') this._spawnCallout(kicker.x, kicker.z, 'LOB!', '#ffd43b');
    }

    this.ballCarrier = null;
    this.ball.x = kicker.x + (dx / dist) * (PLAYER.radius + BALL.radius + 0.12);
    this.ball.z = kicker.z + (dz / dist) * (PLAYER.radius + BALL.radius + 0.12);
    this.ball.y = BALL.radius + 0.08;
    this.ball.vx = (dx / dist) * speed;
    this.ball.vz = (dz / dist) * speed;
    this.ball.vy = vy;
    this.ball.lastKicker = kicker;
    this.ball.pickupLock = 0.16;
    this.ball.powerShotGlow = kind === 'lob' ? 0.35 : 0.2;
    this.ball.curveTimer = 0;
    this.lastTouchedTeam = kicker.team;

    kicker.facing = Math.atan2(dz, dx);
    kicker.kickAnim = 1.0;
    kicker.tackleCooldown = 0.25;
    kicker.aiHoldTimer = 0;

    if (kicker.team === 'red') this.stats.redPasses++;
    else this.stats.bluePasses++;

    this._spawnDust(this.ball.x, 0.15, this.ball.z, '#ffffff', 4);
    this.sound?.playPass();
  }

  _executeShot(kicker, dirX, dirZ, power01) {
    const p = clamp(power01, 0.12, 1.0);
    const speed = PLAYER.shotPowerMin + (PLAYER.shotPowerMax - PLAYER.shotPowerMin) * p;
    const loft = PLAYER.shotLoftMin + (PLAYER.shotLoftMax - PLAYER.shotLoftMin) * p;

    this.ballCarrier = null;
    this.ball.x = kicker.x + dirX * (PLAYER.radius + BALL.radius + 0.14);
    this.ball.z = kicker.z + dirZ * (PLAYER.radius + BALL.radius + 0.14);
    this.ball.y = BALL.radius + 0.12;
    this.ball.vx = dirX * speed;
    this.ball.vz = dirZ * speed;
    this.ball.vy = loft;
    this.ball.lastKicker = kicker;
    this.ball.pickupLock = 0.22;
    this.ball.powerShotGlow = 0.55 + p * 0.45;
    this.ball.curveTimer = kicker.team === 'red' ? PLAYER.curveDuration : 0;
    this.ball.curveTeam = kicker.team;
    this.ball.curveApplied = false;
    this.lastTouchedTeam = kicker.team;

    kicker.facing = Math.atan2(dirZ, dirX);
    kicker.kickAnim = 1.0;
    if (p > 0.68 && !kicker.specialPose) kicker.jumpVy = 4.2;
    kicker.tackleCooldown = 0.35;
    kicker.aiHoldTimer = 0;

    if (kicker.team === 'red') this.stats.redShots++;
    else this.stats.blueShots++;

    this.screenShake = Math.max(this.screenShake, 0.22 + p * 0.35);
    this._spawnDust(this.ball.x, 0.25, this.ball.z, '#ffd43b', 8);
    this.sound?.playKick(0.45 + p * 0.55);
  }

  _updateBallPhysics(dt, inGoalPhase) {
    const b = this.ball;
    b.pickupLock = Math.max(0, b.pickupLock - dt);
    b.powerShotGlow = Math.max(0, b.powerShotGlow - dt * 1.15);

    if (this.ballCarrier && !inGoalPhase) {
      const c = this.ballCarrier;
      const targetX = c.x + Math.cos(c.facing) * PLAYER.dribbleLead;
      const targetZ = c.z + Math.sin(c.facing) * PLAYER.dribbleLead;
      b.x += (targetX - b.x) * Math.min(1, dt * 18);
      b.z += (targetZ - b.z) * Math.min(1, dt * 18);
      b.y = BALL.radius + Math.abs(Math.sin(c.runPhase)) * 0.08;
      b.vx = c.vx;
      b.vz = c.vz;
      b.vy = 0;
      b.rollDist += Math.hypot(c.vx, c.vz) * dt;

      for (const opp of this.players) {
        if (opp.team === c.team || opp.tackleCooldown > 0 || opp.slideRecoverTimer > 0) continue;
        const d = Math.hypot(opp.x - b.x, opp.z - b.z);
        if (d < PLAYER.tackleRadius) {
          c.tackleCooldown = PLAYER.tackleCooldown;
          c.aiHoldTimer = 0;
          this.ballCarrier = opp;
          opp.aiHoldTimer = 0;
          opp.kickAnim = 0.7;
          this.lastTouchedTeam = opp.team;
          if (opp.team === 'red' && opp.role !== 'GK') {
            this.controlledId = opp.id;
          }
          this._spawnDust(b.x, 0.2, b.z, '#ffffff', 5);
          this.sound?.playKick(0.32);
          break;
        }
      }
      return;
    }

    b.vy -= BALL.gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.rollDist += Math.hypot(b.vx, b.vz) * dt;

    if (b.y <= BALL.radius) {
      b.y = BALL.radius;
      if (b.vy < -1.8) {
        b.vy = -b.vy * BALL.bounceRestitution;
        this.sound?.playBounce(Math.min(1, Math.abs(b.vy) / 10));
        this._spawnDust(b.x, 0.06, b.z, '#9ce884', 3);
      } else {
        b.vy = 0;
      }
      const drag = Math.exp(-BALL.groundDrag * dt);
      b.vx *= drag;
      b.vz *= drag;
    } else {
      const airDrag = Math.exp(-BALL.airDrag * dt);
      b.vx *= airDrag;
      b.vz *= airDrag;
    }

    const hSpeed = Math.hypot(b.vx, b.vz);
    if (hSpeed > BALL.maxSpeed) {
      const s = BALL.maxSpeed / hSpeed;
      b.vx *= s;
      b.vz *= s;
    }
    if (hSpeed < BALL.stopSpeed && b.y <= BALL.radius + 0.02) {
      b.vx = 0;
      b.vz = 0;
    }

    if (b.powerShotGlow > 0.25 && hSpeed > 13 && Math.random() < 0.7) {
      this.particles.push({
        x: b.x,
        y: b.y,
        z: b.z,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 0.6 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 1.5,
        color: this.lastTouchedTeam === 'red' ? '#ffd43b' : '#5ce1e6',
        size: 0.28,
        life: 0.26,
        maxLife: 0.26,
      });
    }

    const maxZ = PITCH.halfW - BALL.radius;
    if (b.z > maxZ) {
      b.z = maxZ;
      b.vz = -Math.abs(b.vz) * BALL.boardRestitution;
      b.curveTimer = 0;
      this.sound?.playBounce(0.5);
    } else if (b.z < -maxZ) {
      b.z = -maxZ;
      b.vz = Math.abs(b.vz) * BALL.boardRestitution;
      b.curveTimer = 0;
      this.sound?.playBounce(0.5);
    }

    const inGoalMouthZ = Math.abs(b.z) < (PITCH.goalHalfW - BALL.radius * 0.45);
    const underCrossbar = b.y < (PITCH.goalHeight - BALL.radius * 0.4);
    const maxX = PITCH.halfL - BALL.radius;

    for (const side of [-1, 1]) {
      const gx = side * PITCH.halfL;
      for (const pz of [-PITCH.goalHalfW, PITCH.goalHalfW]) {
        if (b.y < PITCH.goalHeight + BALL.radius) {
          const dx = b.x - gx;
          const dz = b.z - pz;
          const d = Math.hypot(dx, dz);
          const minR = BALL.radius + 0.2;
          if (d < minR && d > 0.001) {
            const nx = dx / d;
            const nz = dz / d;
            b.x = gx + nx * minR;
            b.z = pz + nz * minR;
            const dot = b.vx * nx + b.vz * nz;
            if (dot < 0) {
              b.vx -= (1 + BALL.postRestitution) * dot * nx;
              b.vz -= (1 + BALL.postRestitution) * dot * nz;
              b.curveTimer = 0;
              this.sound?.playPostHit();
              this.sound?.playCrowdOoh();
              this._spawnCallout(gx, pz, 'POST!', '#ffffff');
              this.screenShake = Math.max(this.screenShake, 0.35);
            }
          }
        }
      }
      if (Math.abs(b.z) <= PITCH.goalHalfW) {
        const dx = b.x - gx;
        const dy = b.y - PITCH.goalHeight;
        const d = Math.hypot(dx, dy);
        const minR = BALL.radius + 0.16;
        if (d < minR && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          b.x = gx + nx * minR;
          b.y = PITCH.goalHeight + ny * minR;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= (1 + BALL.postRestitution) * dot * nx;
            b.vy -= (1 + BALL.postRestitution) * dot * ny;
            b.curveTimer = 0;
            this.sound?.playPostHit();
            this.sound?.playCrowdOoh();
            this._spawnCallout(gx, b.z, 'BAR!', '#ffffff');
          }
        }
      }
    }

    if (b.x > maxX) {
      if (inGoalMouthZ && underCrossbar) {
        if (!inGoalPhase && b.x > PITCH.halfL + BALL.radius * 0.35) {
          this._scoreGoal('red');
        }
        if (b.x > PITCH.halfL + PITCH.goalDepth - BALL.radius) {
          b.x = PITCH.halfL + PITCH.goalDepth - BALL.radius;
          b.vx = -Math.abs(b.vx) * 0.25;
          b.vz *= 0.5;
          this.goalNetRipple.right = 1.0;
        }
        b.z = clamp(b.z, -PITCH.goalHalfW + BALL.radius, PITCH.goalHalfW - BALL.radius);
      } else {
        b.x = maxX;
        b.vx = -Math.abs(b.vx) * BALL.boardRestitution;
        b.curveTimer = 0;
        this.sound?.playBounce(0.5);
      }
    } else if (b.x < -maxX) {
      if (inGoalMouthZ && underCrossbar) {
        if (!inGoalPhase && b.x < -(PITCH.halfL + BALL.radius * 0.35)) {
          this._scoreGoal('blue');
        }
        if (b.x < -(PITCH.halfL + PITCH.goalDepth - BALL.radius)) {
          b.x = -(PITCH.halfL + PITCH.goalDepth - BALL.radius);
          b.vx = Math.abs(b.vx) * 0.25;
          b.vz *= 0.5;
          this.goalNetRipple.left = 1.0;
        }
        b.z = clamp(b.z, -PITCH.goalHalfW + BALL.radius, PITCH.goalHalfW - BALL.radius);
      } else {
        b.x = -maxX;
        b.vx = Math.abs(b.vx) * BALL.boardRestitution;
        b.curveTimer = 0;
        this.sound?.playBounce(0.5);
      }
    }

    if (inGoalPhase) return;

    for (const p of this.players) {
      if (p === b.lastKicker && b.pickupLock > 0) continue;
      if (p.tackleCooldown > 0 || p.slideRecoverTimer > 0) continue;

      const isDivingGK = p.role === 'GK' && p.diveTimer > 0;
      const reachH = p.role === 'GK' ? (isDivingGK ? 2.85 : 2.35) : 1.75;
      if (b.y > reachH) continue;
      const reachR = p.role === 'GK'
        ? (isDivingGK ? PLAYER.pickupRadius + 0.65 : PLAYER.pickupRadius + 0.28)
        : PLAYER.pickupRadius;
      const d = Math.hypot(p.x - b.x, p.z - b.z);

      if (d < reachR) {
        const shotSpeed = Math.hypot(b.vx, b.vz);
        if (p.role === 'GK' && shotSpeed > 15 && b.lastKicker?.team !== p.team) {
          const parryDir = p.team === 'red' ? 1 : -1;
          b.vx = parryDir * (8.5 + Math.random() * 4);
          b.vz = (b.z >= p.z ? 1 : -1) * (5 + Math.random() * 4);
          b.vy = 3.8;
          b.lastKicker = p;
          b.pickupLock = 0.22;
          b.curveTimer = 0;
          p.kickAnim = 1.0;
          if (!isDivingGK) p.jumpVy = 5.5;
          this._spawnDust(b.x, 0.5, b.z, '#ffffff', 10);
          this._spawnCallout(p.x, p.z, isDivingGK ? 'DIVE SAVE!' : 'SAVE!', '#5ce1e6');
          this.sound?.playKick(0.65);
          this.sound?.playCrowdOoh();
          break;
        }

        this.ballCarrier = p;
        b.curveTimer = 0;
        p.aiHoldTimer = 0;
        this.lastTouchedTeam = p.team;
        if (p.team === 'red' && p.role !== 'GK') {
          this.controlledId = p.id;
        }
        break;
      }
    }
  }

  _scoreGoal(scoringTeam) {
    this.score[scoringTeam] += 1;
    this.lastScoringTeam = scoringTeam;
    this.kickoffTeam = scoringTeam === 'red' ? 'blue' : 'red';
    this.phase = 'goal-slowmo';
    this.phaseTimer = MATCH.goalSlowMoSec;
    this.ballCarrier = null;
    this.ball.curveTimer = 0;

    const scorer = (this.ball.lastKicker && this.ball.lastKicker.team === scoringTeam)
      ? this.ball.lastKicker
      : this.players.find((p) => p.team === scoringTeam && p.number === 9);
    this.lastScorer = scorer;

    this.bannerText = 'GOOOAL!';
    this.bannerSub = `${TEAMS[scoringTeam].name}  •  #${scorer.number} ${scorer.name.toUpperCase()}`;

    this.crowdState.goalBoost = 1.0;
    this.crowdState.excitement = 1.0;
    this.crowdState.scoringTeam = scoringTeam;
    this.screenShake = 0.72;
    if (scoringTeam === 'red') this.goalNetRipple.right = 1.0;
    else this.goalNetRipple.left = 1.0;

    this._spawnConfetti(scoringTeam, scoringTeam === 'red' ? PITCH.halfL - 2 : -PITCH.halfL + 2);
    this.sound?.playWhistle('goal');
    this.sound?.playCrowdRoar(scoringTeam === 'red');
  }

  _spawnConfetti(scoringTeam, centerX) {
    const confettiColors = scoringTeam === 'red'
      ? ['#e0293b', '#ffd43b', '#ffffff', '#ff6b76']
      : ['#1e6df0', '#5ce1e6', '#ffffff', '#60a5fa'];
    for (let i = 0; i < 72; i++) {
      this.particles.push({
        x: centerX + (Math.random() - 0.5) * 18,
        y: 2.2 + Math.random() * 5.0,
        z: (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 7.5,
        vy: 3.5 + Math.random() * 6.5,
        vz: (Math.random() - 0.5) * 7.5,
        color: confettiColors[i % confettiColors.length],
        size: 0.34 + Math.random() * 0.22,
        life: 2.0 + Math.random() * 0.8,
        maxLife: 2.8,
      });
    }
  }

  _spawnDust(x, y, z, color, count = 3) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + Math.random() * 0.15,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 2.5,
        vy: 0.9 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 2.5,
        color,
        size: 0.22 + Math.random() * 0.14,
        life: 0.30 + Math.random() * 0.18,
        maxLife: 0.48,
      });
    }
  }

  _spawnCallout(x, z, text, color) {
    this.callouts.push({ x, z, text, color, life: 0.95, maxLife: 0.95 });
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 9.5 * dt;
      pt.x += pt.vx * dt;
      pt.y = Math.max(0.06, pt.y + pt.vy * dt);
      pt.z += pt.vz * dt;
      if (pt.y <= 0.08) {
        pt.vx *= 0.7;
        pt.vz *= 0.7;
      }
    }
    if (this.particles.length > 160) {
      this.particles.splice(0, this.particles.length - 160);
    }
  }

  _updateSkidsAndCallouts(dt) {
    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      this.skidMarks[i].life -= dt;
      if (this.skidMarks[i].life <= 0) this.skidMarks.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].life -= dt;
      if (this.callouts[i].life <= 0) this.callouts.splice(i, 1);
    }
  }
}
