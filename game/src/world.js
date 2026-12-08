// Garuda Street Soccer — Core match state, 3D ball physics, player physics, passing, shooting & crowd reactions.
import { BALL, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { computePlayerAI } from './ai.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class MatchWorld {
  constructor(sound) {
    this.sound = sound;
    this.phase = 'title'; // 'title' | 'kickoff' | 'playing' | 'goal' | 'fulltime'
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
      spinX: 0,
      spinZ: 0,
      lastKicker: null,
      pickupLock: 0,
      powerShotGlow: 0,
    };

    this.players = this._createPlayers();
    this.controlledId = 'red-10'; // Start controlling #10 Arjun (center midfielder)
    this.ballCarrier = null;
    this.passTargetId = null;

    // Visual/juice queues consumed by renderer
    this.particles = [];
    this.screenShake = 0;
    this.goalNetRipple = { left: 0, right: 0 };
    this.crowdState = {
      excitement: 0.15, // 0..1
      goalBoost: 0,
      focusX: 0,
      focusZ: 0,
      scoringTeam: null,
    };
    this.bannerText = '';
    this.bannerSub = '';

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
          homeX: spec.home[0],
          homeZ: spec.home[1],
          x: spec.home[0],
          z: spec.home[1],
          vx: 0,
          vz: 0,
          facing: teamKey === 'red' ? 0 : Math.PI, // 0 = +X, PI = -X
          stamina: PLAYER.staminaMax,
          sprinting: false,
          sprintBlocked: false,
          tackleCooldown: 0,
          kickAnim: 0,
          runPhase: Math.random() * Math.PI * 2,
          aiHoldTimer: 0,
          chargeRatio: 0,
        });
      }
    }
    return list;
  }

  getControlledPlayer() {
    return this.players.find((p) => p.id === this.controlledId) || this.players[3];
  }

  startNewMatch() {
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
    this.resetPositions('red');
    this.phase = 'kickoff';
    this.phaseTimer = MATCH.kickoffFreezeSec;
    this.bannerText = 'KICK OFF!';
    this.bannerSub = 'GARUDA STREET vs KOMODO FC';
    this.crowdState.excitement = 0.45;
    this.sound?.playWhistle('kickoff');
  }

  resetPositions(kickoffTeam = 'red') {
    this.ball.x = 0;
    this.ball.y = BALL.radius;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinX = 0;
    this.ball.spinZ = 0;
    this.ball.lastKicker = null;
    this.ball.pickupLock = 0;
    this.ball.powerShotGlow = 0;
    this.ballCarrier = null;

    for (const p of this.players) {
      p.x = p.homeX;
      p.z = p.homeZ;
      // Put kicking team's #10 right near the center spot
      if (p.team === kickoffTeam && p.number === 10) {
        p.x = kickoffTeam === 'red' ? -1.4 : 1.4;
        p.z = 0;
      } else if (p.team !== kickoffTeam && Math.hypot(p.x, p.z) < 4.8) {
        p.x = (p.team === 'red' ? -1 : 1) * 5.2;
      }
      p.vx = 0;
      p.vz = 0;
      p.facing = p.team === 'red' ? 0 : Math.PI;
      p.stamina = PLAYER.staminaMax;
      p.sprinting = false;
      p.sprintBlocked = false;
      p.tackleCooldown = 0;
      p.kickAnim = 0;
      p.aiHoldTimer = 0;
      p.chargeRatio = 0;
    }

    this.controlledId = 'red-10';
  }

  handleTeammateClick(playerId) {
    const clicked = this.players.find((p) => p.id === playerId && p.team === 'red');
    if (!clicked) return;

    const active = this.getControlledPlayer();
    if (this.phase === 'playing' && this.ballCarrier === active && clicked.id !== active.id) {
      this._executePass(active, clicked);
      this.controlledId = clicked.id;
    } else {
      this.controlledId = clicked.id;
    }
  }

  step(dt, input) {
    this.matchClock += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);
    this.goalNetRipple.left = Math.max(0, this.goalNetRipple.left - dt * 1.4);
    this.goalNetRipple.right = Math.max(0, this.goalNetRipple.right - dt * 1.4);
    this.crowdState.goalBoost = Math.max(0, this.crowdState.goalBoost - dt * 0.42);
    this._updateParticles(dt);

    // Subtle idle stadium animation on title or fulltime screen
    if (this.phase === 'title' || this.phase === 'fulltime') {
      this.crowdState.excitement = this.phase === 'fulltime' ? 0.65 : 0.35;
      this.crowdState.focusX = 0;
      this.crowdState.focusZ = 0;
      if (this.phase === 'title') {
        // Gentle idle bob on players during title screen
        for (const p of this.players) {
          p.runPhase += dt * 1.4;
        }
      }
      return;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      this.crowdState.excitement = 0.45;
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        this.bannerText = '';
        this.bannerSub = '';
      }
      return;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this._updateBallPhysics(dt, true);
      // Celebratory hopping for scoring team
      for (const p of this.players) {
        if (p.team === this.lastScoringTeam) {
          p.runPhase += dt * 11;
        }
        p.vx *= 0.9;
        p.vz *= 0.9;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      }
      if (this.phaseTimer <= 0) {
        this.resetPositions(this.kickoffTeam);
        this.phase = 'kickoff';
        this.phaseTimer = MATCH.kickoffFreezeSec;
        this.bannerText = 'KICK OFF!';
        this.bannerSub = `${TEAMS[this.kickoffTeam].name} BALL`;
        this.sound?.playWhistle('kickoff');
      }
      return;
    }

    // --- PLAYING PHASE ---
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.phase = 'fulltime';
      this.ballCarrier = null;
      this.crowdState.goalBoost = 0.9;
      this.sound?.playWhistle('fulltime');
      this.sound?.playCrowdRoar(this.score.red >= this.score.blue);
      return;
    }

    if (this.ballCarrier) {
      if (this.ballCarrier.team === 'red') this.stats.redPossession += dt;
      else this.stats.bluePossession += dt;
    }

    // Handle player switching (E / Tab or auto-switch when a teammate receives the ball)
    if (input.switchPlayer) {
      this._switchToBestDefender();
    }

    // Update active pass target indicator for HUD/renderer
    const controlled = this.getControlledPlayer();
    const aimPassTarget = this._findHumanPassTarget(controlled, input.moveX, input.moveZ);
    this.passTargetId = (this.ballCarrier === controlled && aimPassTarget) ? aimPassTarget.id : null;

    // Step all 10 players
    for (const p of this.players) {
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.kickAnim = Math.max(0, p.kickAnim - dt * 4.5);

      if (p.id === this.controlledId) {
        this._stepHumanPlayer(p, input, dt, aimPassTarget);
      } else {
        const ai = computePlayerAI(p, this, dt);
        this._applyPlayerMovement(p, ai.moveX, ai.moveZ, ai.sprint, dt);
        if (this.ballCarrier === p) {
          if (ai.wantShoot && ai.shootDir) {
            this._executeShot(p, ai.shootDir.x, ai.shootDir.z, ai.shootPower);
          } else if (ai.wantPass && ai.passTarget) {
            this._executePass(p, ai.passTarget);
          }
        }
      }
    }

    // Resolve player-to-player soft collisions
    this._resolvePlayerCollisions();

    // Update ball physics, dribbling & tackles
    this._updateBallPhysics(dt, false);

    // Update crowd excitement based on ball proximity to stands / goals
    const nearSide = Math.abs(this.ball.z) > PITCH.halfW - 4.5;
    const nearGoal = Math.abs(this.ball.x) > PITCH.halfL - 7.5;
    const targetExc = clamp(
      0.18 + (nearSide ? 0.35 : 0) + (nearGoal ? 0.42 : 0) + (this.ball.powerShotGlow > 0.2 ? 0.35 : 0),
      0.15,
      1.0,
    );
    this.crowdState.excitement += (targetExc - this.crowdState.excitement) * Math.min(1, dt * 4);
    this.crowdState.focusX = this.ball.x;
    this.crowdState.focusZ = this.ball.z;
    this.sound?.setCrowdIntensity(Math.max(this.crowdState.excitement, this.crowdState.goalBoost));
  }

  _stepHumanPlayer(p, input, dt, aimPassTarget) {
    this._applyPlayerMovement(p, input.moveX, input.moveZ, input.sprint, dt);

    const hasBall = this.ballCarrier === p;
    if (hasBall) {
      if (input.shootHeld) {
        p.chargeRatio = clamp(input.shootChargeTime / PLAYER.shotChargeSec, 0, 1);
      } else {
        p.chargeRatio = 0;
      }

      if (input.pass && aimPassTarget) {
        this._executePass(p, aimPassTarget);
        this.controlledId = aimPassTarget.id;
        return;
      }

      if (input.shootReleased) {
        const power = clamp(input.shootChargeTime / PLAYER.shotChargeSec, 0.12, 1.0);
        // Aim direction: current input direction blended lightly toward right goal mouth
        let dx = input.moveX;
        let dz = input.moveZ;
        if (Math.hypot(dx, dz) < 0.15) {
          dx = Math.cos(p.facing);
          dz = Math.sin(p.facing);
        }
        // Subtle aim assist toward opponent goal if generally facing +X
        if (dx > 0.15) {
          const toGoalX = PITCH.halfL - p.x;
          const toGoalZ = clamp(dz * 5.2, -PITCH.goalHalfW + 0.55, PITCH.goalHalfW - 0.55) - p.z;
          const gLen = Math.hypot(toGoalX, toGoalZ) || 1;
          dx = dx * 0.52 + (toGoalX / gLen) * 0.48;
          dz = dz * 0.52 + (toGoalZ / gLen) * 0.48;
        }
        const len = Math.hypot(dx, dz) || 1;
        this._executeShot(p, dx / len, dz / len, power);
        p.chargeRatio = 0;
        return;
      }
    } else {
      p.chargeRatio = 0;
      // Pressing X when defending switches to the closest defender to the ball or performs a lunge
      if (input.pass) {
        const distToBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
        if (distToBall < 2.6) {
          // Quick press tackle burst toward ball
          const dx = this.ball.x - p.x;
          const dz = this.ball.z - p.z;
          const len = Math.hypot(dx, dz) || 1;
          p.vx += (dx / len) * 5.2;
          p.vz += (dz / len) * 5.2;
          p.kickAnim = 0.8;
        } else {
          this._switchToBestDefender();
        }
      }
    }
  }

  _applyPlayerMovement(p, mx, mz, wantSprint, dt) {
    const moving = Math.hypot(mx, mz) > 0.08;

    // Stamina hysteresis so sprint doesn't jitter at 0
    if (p.stamina <= 2) p.sprintBlocked = true;
    if (p.sprintBlocked && p.stamina >= PLAYER.staminaMinSprint) p.sprintBlocked = false;

    const canSprint = wantSprint && moving && !p.sprintBlocked && p.stamina > 0;
    p.sprinting = canSprint;

    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrainPerSec * dt);
      if (Math.random() < 0.35) {
        this._spawnDust(p.x, 0.1, p.z, 0xd9e8b5);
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

    // Keep players inside pitch boundaries
    const margin = PLAYER.radius + 0.15;
    p.x = clamp(p.x, -PITCH.halfL + margin, PITCH.halfL - margin);
    p.z = clamp(p.z, -PITCH.halfW + margin, PITCH.halfW - margin);

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.45) {
      const targetAngle = Math.atan2(p.vz, p.vx);
      let diff = targetAngle - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing += diff * Math.min(1, dt * 13);
      p.runPhase += dt * (4.5 + speed * 0.92);
    } else {
      // Gently face the ball when stationary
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
      const dot = (dx * ax + dz * az) / dist;
      const gkPenalty = m.role === 'GK' ? -0.45 : 0;
      const score = dot * 2.4 - Math.abs(dist - 11) * 0.05 + gkPenalty;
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

  _executePass(kicker, target) {
    // Slight lead ahead of moving teammate
    const leadTime = clamp(Math.hypot(target.x - kicker.x, target.z - kicker.z) / 22, 0.12, 0.42);
    const tx = clamp(target.x + target.vx * leadTime, -PITCH.halfL + 1.5, PITCH.halfL - 1.5);
    const tz = clamp(target.z + target.vz * leadTime, -PITCH.halfW + 1.5, PITCH.halfW - 1.5);

    const dx = tx - kicker.x;
    const dz = tz - kicker.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = clamp(PLAYER.passSpeedMin + dist * 0.45, PLAYER.passSpeedMin, PLAYER.passSpeedMax);

    this.ballCarrier = null;
    this.ball.x = kicker.x + (dx / dist) * (PLAYER.radius + BALL.radius + 0.12);
    this.ball.z = kicker.z + (dz / dist) * (PLAYER.radius + BALL.radius + 0.12);
    this.ball.y = BALL.radius + 0.06;
    this.ball.vx = (dx / dist) * speed;
    this.ball.vz = (dz / dist) * speed;
    this.ball.vy = 1.4 + clamp(dist * 0.08, 0, 1.8);
    this.ball.lastKicker = kicker;
    this.ball.pickupLock = 0.16;
    this.ball.powerShotGlow = 0.2;
    this.lastTouchedTeam = kicker.team;

    kicker.facing = Math.atan2(dz, dx);
    kicker.kickAnim = 1.0;
    kicker.tackleCooldown = 0.25;
    kicker.aiHoldTimer = 0;

    if (kicker.team === 'red') this.stats.redPasses++;
    else this.stats.bluePasses++;

    this._spawnDust(this.ball.x, 0.2, this.ball.z, 0xffffff, 5);
    this.sound?.playPass();
  }

  _executeShot(kicker, dirX, dirZ, power01) {
    const p = clamp(power01, 0.1, 1.0);
    const speed = PLAYER.shotPowerMin + (PLAYER.shotPowerMax - PLAYER.shotPowerMin) * p;
    const loft = PLAYER.shotLoftMin + (PLAYER.shotLoftMax - PLAYER.shotLoftMin) * p;

    this.ballCarrier = null;
    this.ball.x = kicker.x + dirX * (PLAYER.radius + BALL.radius + 0.14);
    this.ball.z = kicker.z + dirZ * (PLAYER.radius + BALL.radius + 0.14);
    this.ball.y = BALL.radius + 0.1;
    this.ball.vx = dirX * speed;
    this.ball.vz = dirZ * speed;
    this.ball.vy = loft;
    this.ball.lastKicker = kicker;
    this.ball.pickupLock = 0.22;
    this.ball.powerShotGlow = 0.55 + p * 0.45;
    this.lastTouchedTeam = kicker.team;

    kicker.facing = Math.atan2(dirZ, dirX);
    kicker.kickAnim = 1.0;
    kicker.tackleCooldown = 0.35;
    kicker.aiHoldTimer = 0;

    if (kicker.team === 'red') this.stats.redShots++;
    else this.stats.blueShots++;

    this.screenShake = Math.max(this.screenShake, 0.18 + p * 0.28);
    this._spawnDust(this.ball.x, 0.25, this.ball.z, 0xffe484, 9);
    this.sound?.playKick(0.45 + p * 0.55);
  }

  _updateBallPhysics(dt, inGoalPhase) {
    const b = this.ball;
    b.pickupLock = Math.max(0, b.pickupLock - dt);
    b.powerShotGlow = Math.max(0, b.powerShotGlow - dt * 1.1);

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
      b.spinX = b.vz * 1.5;
      b.spinZ = -b.vx * 1.5;

      // Check opponent challenges / steals
      for (const opp of this.players) {
        if (opp.team === c.team || opp.tackleCooldown > 0) continue;
        const d = Math.hypot(opp.x - b.x, opp.z - b.z);
        if (d < PLAYER.tackleRadius) {
          // Steal the ball cleanly with brief cooldown on previous carrier
          c.tackleCooldown = PLAYER.tackleCooldown;
          c.aiHoldTimer = 0;
          this.ballCarrier = opp;
          opp.aiHoldTimer = 0;
          opp.kickAnim = 0.7;
          this.lastTouchedTeam = opp.team;
          if (opp.team === 'red' && opp.role !== 'GK') {
            this.controlledId = opp.id;
          }
          this._spawnDust(b.x, 0.2, b.z, 0xffffff, 6);
          this.sound?.playKick(0.32);
          break;
        }
      }
      return;
    }

    // Free-flight / rolling ball physics
    b.vy -= BALL.gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    // Ground contact & bounce
    if (b.y <= BALL.radius) {
      b.y = BALL.radius;
      if (b.vy < -1.8) {
        b.vy = -b.vy * BALL.bounceRestitution;
        this.sound?.playBounce(Math.min(1, Math.abs(b.vy) / 10));
        this._spawnDust(b.x, 0.08, b.z, 0x9de06c, 4);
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

    b.spinX = b.vz * 1.8;
    b.spinZ = -b.vx * 1.8;

    // Trail particles on power shots
    if (b.powerShotGlow > 0.25 && hSpeed > 13 && Math.random() < 0.75) {
      this.particles.push({
        x: b.x,
        y: b.y,
        z: b.z,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 0.6 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 1.5,
        color: this.lastTouchedTeam === 'red' ? 0xffd147 : 0x5ce1e6,
        size: 0.24,
        life: 0.28,
        maxLife: 0.28,
      });
    }

    // Sideboard collisions (Z boundaries: lively street-soccer boards!)
    const maxZ = PITCH.halfW - BALL.radius;
    if (b.z > maxZ) {
      b.z = maxZ;
      b.vz = -Math.abs(b.vz) * BALL.boardRestitution;
      this.sound?.playBounce(0.5);
    } else if (b.z < -maxZ) {
      b.z = -maxZ;
      b.vz = Math.abs(b.vz) * BALL.boardRestitution;
      this.sound?.playBounce(0.5);
    }

    // Goal detection, goalposts, crossbar, and end-boards (X boundaries)
    const inGoalMouthZ = Math.abs(b.z) < (PITCH.goalHalfW - BALL.radius * 0.5);
    const underCrossbar = b.y < (PITCH.goalHeight - BALL.radius * 0.45);
    const maxX = PITCH.halfL - BALL.radius;

    // Check goalpost & crossbar hits right near X = +-halfL
    for (const side of [-1, 1]) {
      const gx = side * PITCH.halfL;
      // Two vertical posts at z = +-goalHalfW
      for (const pz of [-PITCH.goalHalfW, PITCH.goalHalfW]) {
        if (b.y < PITCH.goalHeight + BALL.radius) {
          const dx = b.x - gx;
          const dz = b.z - pz;
          const d = Math.hypot(dx, dz);
          const minR = BALL.radius + 0.18;
          if (d < minR && d > 0.001) {
            const nx = dx / d;
            const nz = dz / d;
            b.x = gx + nx * minR;
            b.z = pz + nz * minR;
            const dot = b.vx * nx + b.vz * nz;
            if (dot < 0) {
              b.vx -= (1 + BALL.postRestitution) * dot * nx;
              b.vz -= (1 + BALL.postRestitution) * dot * nz;
              this.sound?.playPostHit();
              this.sound?.playCrowdOoh();
              this.screenShake = Math.max(this.screenShake, 0.3);
            }
          }
        }
      }
      // Crossbar at y = goalHeight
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
            this.sound?.playPostHit();
            this.sound?.playCrowdOoh();
          }
        }
      }
    }

    // End lines: either GOAL or bounce off back end-boards
    if (b.x > maxX) {
      if (inGoalMouthZ && underCrossbar) {
        if (!inGoalPhase && b.x > PITCH.halfL + BALL.radius * 0.35) {
          this._scoreGoal('red');
        }
        // Keep inside right goal net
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
        this.sound?.playBounce(0.5);
      }
    } else if (b.x < -maxX) {
      if (inGoalMouthZ && underCrossbar) {
        if (!inGoalPhase && b.x < -(PITCH.halfL + BALL.radius * 0.35)) {
          this._scoreGoal('blue');
        }
        // Keep inside left goal net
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
        this.sound?.playBounce(0.5);
      }
    }

    if (inGoalPhase) return;

    // Loose ball pickup / goalkeeper save check
    for (const p of this.players) {
      if (p === b.lastKicker && b.pickupLock > 0) continue;
      if (p.tackleCooldown > 0) continue;
      const reachH = p.role === 'GK' ? 2.35 : 1.75;
      if (b.y > reachH) continue;
      const reachR = p.role === 'GK' ? PLAYER.pickupRadius + 0.25 : PLAYER.pickupRadius;
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < reachR) {
        // Fast shot hit by goalkeeper can deflect/parry or be caught
        const shotSpeed = Math.hypot(b.vx, b.vz);
        if (p.role === 'GK' && shotSpeed > 18 && b.lastKicker?.team !== p.team) {
          // Dramatic diving parry!
          const parryDir = p.team === 'red' ? 1 : -1;
          b.vx = parryDir * (8 + Math.random() * 4);
          b.vz = (b.z >= p.z ? 1 : -1) * (5 + Math.random() * 4);
          b.vy = 3.5;
          b.lastKicker = p;
          b.pickupLock = 0.22;
          p.kickAnim = 1.0;
          this._spawnDust(b.x, 0.5, b.z, 0xffffff, 10);
          this.sound?.playKick(0.6);
          this.sound?.playCrowdOoh();
          break;
        }

        // Clean trap & possession!
        this.ballCarrier = p;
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
    this.phase = 'goal';
    this.phaseTimer = MATCH.goalCelebrateSec;
    this.ballCarrier = null;

    const scorer = (this.ball.lastKicker && this.ball.lastKicker.team === scoringTeam)
      ? this.ball.lastKicker
      : this.players.find((p) => p.team === scoringTeam && p.number === 9);
    this.lastScorer = scorer;

    this.bannerText = 'GOOOAL!';
    this.bannerSub = `${TEAMS[scoringTeam].name}  •  #${scorer.number} ${scorer.name.toUpperCase()}`;

    this.crowdState.goalBoost = 1.0;
    this.crowdState.excitement = 1.0;
    this.crowdState.scoringTeam = scoringTeam;
    this.screenShake = 0.65;
    if (scoringTeam === 'red') this.goalNetRipple.right = 1.0;
    else this.goalNetRipple.left = 1.0;

    // Confetti burst in team colors around the goal and stands!
    const confettiColors = scoringTeam === 'red'
      ? [0xe63946, 0xffd147, 0xffffff, 0xff6b6b]
      : [0x1e68e6, 0x5ce1e6, 0xffffff, 0x3a86ff];
    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: (scoringTeam === 'red' ? PITCH.halfL - 2 : -PITCH.halfL + 2) + (Math.random() - 0.5) * 14,
        y: 2.5 + Math.random() * 5.5,
        z: (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 7,
        vy: 3.5 + Math.random() * 6.5,
        vz: (Math.random() - 0.5) * 7,
        color: confettiColors[i % confettiColors.length],
        size: 0.28 + Math.random() * 0.16,
        life: 2.0 + Math.random() * 0.8,
        maxLife: 2.8,
      });
    }

    this.sound?.playWhistle('goal');
    this.sound?.playCrowdRoar(scoringTeam === 'red');
  }

  _spawnDust(x, y, z, color, count = 3) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.4,
        y: y + Math.random() * 0.15,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.0 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 2.4,
        color,
        size: 0.16 + Math.random() * 0.1,
        life: 0.32 + Math.random() * 0.18,
        maxLife: 0.5,
      });
    }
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
      pt.y = Math.max(0.08, pt.y + pt.vy * dt);
      pt.z += pt.vz * dt;
      if (pt.y <= 0.09) {
        pt.vx *= 0.7;
        pt.vz *= 0.7;
      }
    }
    if (this.particles.length > 140) {
      this.particles.splice(0, this.particles.length - 140);
    }
  }
}
