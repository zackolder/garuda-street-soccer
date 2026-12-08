// Garuda Street Soccer — Tactical 5v5 AI for teammates, opponents, and goalkeepers.
import { PITCH, PLAYER } from './config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

/**
 * Computes desired movement & actions for an AI-controlled player.
 * Returns { moveX, moveZ, sprint, wantPass, passTarget, wantShoot, shootDir, shootPower }
 */
export function computePlayerAI(p, world, dt) {
  const out = {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    wantPass: false,
    passTarget: null,
    wantShoot: false,
    shootDir: null,
    shootPower: 0.65,
    wantDive: false,
    diveDirZ: 0,
  };

  const ball = world.ball;
  const team = p.team;
  const attackDir = team === 'red' ? 1 : -1;
  const oppGoalX = attackDir * PITCH.halfL;
  const ownGoalX = -attackDir * PITCH.halfL;
  const teammates = world.players.filter((o) => o.team === team && o.id !== p.id);
  const opponents = world.players.filter((o) => o.team !== team);
  const carrier = world.ballCarrier;

  // 1. Goalkeeper behavior
  if (p.role === 'GK') {
    return computeGoalkeeperAI(p, world, teammates, opponents, ownGoalX, attackDir, out);
  }

  // 2. If THIS AI player has the ball
  if (carrier === p) {
    p.aiHoldTimer += dt;
    const distToOppGoal = dist2D(p.x, p.z, oppGoalX, 0);

    // Check pressure from nearest opponent
    let nearestOppDist = Infinity;
    let nearestOpp = null;
    for (const opp of opponents) {
      const d = dist2D(p.x, p.z, opp.x, opp.z);
      if (d < nearestOppDist) {
        nearestOppDist = d;
        nearestOpp = opp;
      }
    }

    // Shoot if within range and facing roughly toward goal
    const inShootRange = distToOppGoal < 14.5 && (p.x * attackDir > 6.2);
    if (inShootRange && p.aiHoldTimer > 0.36) {
      const aimZ = (Math.sin(world.matchClock * 7.3 + p.number) * 0.64) * (PITCH.goalHalfW - 0.8);
      const dx = oppGoalX - p.x;
      const dz = aimZ - p.z;
      const len = Math.hypot(dx, dz) || 1;
      out.wantShoot = true;
      out.shootDir = { x: dx / len, z: dz / len };
      out.shootPower = clamp(0.50 + (14.5 - distToOppGoal) * 0.03, 0.48, 0.86);
      return out;
    }

    // Evaluate passing to a better-positioned forward teammate (especially under pressure)
    if (p.aiHoldTimer > 0.45) {
      const bestTarget = findBestAIPassTarget(p, teammates, opponents, attackDir);
      const underPressure = nearestOppDist < 3.4;
      if (bestTarget && (underPressure || p.aiHoldTimer > 1.35)) {
        out.wantPass = true;
        out.passTarget = bestTarget;
        return out;
      }
    }

    // Dribble toward goal, sidestepping nearest defender
    let tx = oppGoalX - attackDir * 4.5;
    let tz = p.z * 0.72;
    if (nearestOpp && nearestOppDist < 4.8) {
      const awayZ = p.z >= nearestOpp.z ? 1 : -1;
      tz = clamp(p.z + awayZ * 4.2, -PITCH.halfW + 2.4, PITCH.halfW - 2.4);
    }
    const dx = tx - p.x;
    const dz = tz - p.z;
    const len = Math.hypot(dx, dz) || 1;
    out.moveX = dx / len;
    out.moveZ = dz / len;
    out.sprint = p.stamina > 35 && distToOppGoal > 9 && nearestOppDist < 7.5;
    return out;
  }

  // 3. Determine team phase & closest chaser role (prevents clumping!)
  const teamHasBall = carrier !== null && carrier.team === team;
  const looseBall = carrier === null;

  const outfieldMates = world.players.filter((o) => o.team === team && o.role !== 'GK');
  let closestToBall = null;
  let closestDist = Infinity;
  for (const m of outfieldMates) {
    const d = dist2D(m.x, m.z, ball.x, ball.z);
    if (d < closestDist) {
      closestDist = d;
      closestToBall = m;
    }
  }

  // If ball is loose or opponent has it, the closest non-controlled outfielder presses the ball
  const shouldPress = !teamHasBall && closestToBall === p;

  if (shouldPress) {
    // Predict slightly ahead of moving ball
    const predX = clamp(ball.x + ball.vx * 0.22, -PITCH.halfL + 1.2, PITCH.halfL - 1.2);
    const predZ = clamp(ball.z + ball.vz * 0.22, -PITCH.halfW + 1.2, PITCH.halfW - 1.2);
    const dx = predX - p.x;
    const dz = predZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.25) {
      out.moveX = dx / dist;
      out.moveZ = dz / dist;
      out.sprint = dist > 3.5 && p.stamina > 28 && (looseBall || dist < 12);
    }
    return out;
  }

  // 4. Formation positioning with dynamic shift based on ball position & attacking/defending state
  const ballFactorX = clamp(ball.x / PITCH.halfL, -1, 1);
  const ballFactorZ = clamp(ball.z / PITCH.halfW, -1, 1);

  let anchorX = p.homeX;
  let anchorZ = p.homeZ;

  if (teamHasBall) {
    // Attacking support runs! Push forward into open passing lanes
    const push = p.role === 'FWD' ? 12.5 : p.role === 'WNG' ? 10.5 : p.role === 'MID' ? 8.2 : 4.2;
    anchorX = clamp(p.homeX + attackDir * push + ballFactorX * 6.5, -PITCH.halfL + 4, PITCH.halfL - 3.2);
    // Spread wide to give the human player awesome passing triangles
    if (p.role === 'WNG') {
      anchorZ = Math.sign(p.homeZ) * (PITCH.halfW - 3.2);
    } else if (p.role === 'FWD') {
      anchorZ = clamp(-ballFactorZ * 4.5 + Math.sin(world.matchClock * 1.4 + p.number) * 2.2, -7.5, 7.5);
    } else {
      anchorZ = clamp(p.homeZ + ballFactorZ * 3.5, -PITCH.halfW + 3, PITCH.halfW - 3);
    }
  } else {
    // Defending shape: drop back toward own goal and cover passing lanes
    const drop = p.role === 'DEF' ? -5.0 : p.role === 'MID' ? -3.0 : -1.5;
    anchorX = clamp(p.homeX + attackDir * drop + ballFactorX * 7.5, -PITCH.halfL + 4.5, PITCH.halfL - 4.5);
    anchorZ = clamp(p.homeZ * 0.72 + ball.z * 0.36, -PITCH.halfW + 2.5, PITCH.halfW - 2.5);
  }

  // Repel from nearby teammates so players maintain clean readable spacing
  for (const mate of teammates) {
    const sx = p.x - mate.x;
    const sz = p.z - mate.z;
    const sd = Math.hypot(sx, sz);
    if (sd > 0.01 && sd < 4.4) {
      const pushStr = (4.4 - sd) * 0.9;
      anchorX += (sx / sd) * pushStr;
      anchorZ += (sz / sd) * pushStr;
    }
  }

  anchorX = clamp(anchorX, -PITCH.halfL + 2.2, PITCH.halfL - 2.2);
  anchorZ = clamp(anchorZ, -PITCH.halfW + 2.0, PITCH.halfW - 2.0);

  const dx = anchorX - p.x;
  const dz = anchorZ - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.65) {
    out.moveX = dx / dist;
    out.moveZ = dz / dist;
    out.sprint = dist > 7.5 && p.stamina > 48;
  }

  return out;
}

function computeGoalkeeperAI(gk, world, teammates, opponents, ownGoalX, attackDir, out) {
  const ball = world.ball;
  const lineX = ownGoalX + attackDir * 1.75;

  // If GK has the ball, quickly pass it out to an open teammate!
  if (world.ballCarrier === gk) {
    gk.aiHoldTimer += 1 / 60;
    if (gk.aiHoldTimer > 0.42) {
      const target = findBestAIPassTarget(gk, teammates, opponents, attackDir) || teammates[0];
      if (target) {
        out.wantPass = true;
        out.passTarget = target;
      }
    }
    return out;
  }

  // If loose ball is right inside the box and slow, rush out to claim it
  const distToBall = dist2D(gk.x, gk.z, ball.x, ball.z);
  const ballInBox = Math.abs(ball.x - ownGoalX) < 6.4 && Math.abs(ball.z) < 5.6;
  if (world.ballCarrier === null && ballInBox && distToBall < 6.2) {
    const dx = ball.x - gk.x;
    const dz = ball.z - gk.z;
    const len = Math.hypot(dx, dz) || 1;
    out.moveX = dx / len;
    out.moveZ = dz / len;
    out.sprint = distToBall > 2.2;
    return out;
  }

  // Otherwise track ball laterally across the goal mouth, predicting shot line
  let targetZ = ball.z * 0.72;
  const shotIncoming = Math.sign(ball.vx) === -attackDir && Math.abs(ball.vx) > 9.5;
  if (Math.sign(ball.vx) === -attackDir && Math.abs(ball.vx) > 3.5) {
    const tToGoal = clamp((lineX - ball.x) / ball.vx, 0, 0.65);
    const reactFactor = ball.y > 1.75 ? 0.72 : 0.94;
    targetZ = ball.z + ball.vz * tToGoal * reactFactor;

    // Trigger dramatic DIVING SAVE when an on-target shot approaches and is offset laterally!
    const distX = Math.abs(ball.x - lineX);
    const onTarget = Math.abs(targetZ) <= PITCH.goalHalfW + 0.6;
    const lateralGap = targetZ - gk.z;
    if (
      shotIncoming &&
      onTarget &&
      distX < 14.5 &&
      distX > 1.2 &&
      Math.abs(lateralGap) > 1.05 &&
      gk.diveTimer <= 0 &&
      gk.diveRecoverTimer <= 0
    ) {
      out.wantDive = true;
      out.diveDirZ = Math.sign(lateralGap);
      return out;
    }
  }
  targetZ = clamp(targetZ, -PITCH.goalHalfW + 0.75, PITCH.goalHalfW - 0.75);

  // Step slightly off the line when ball is nearby to narrow the shooting angle
  const stepOut = clamp(1 - Math.abs(ball.x - ownGoalX) / 26, 0, 1) * 1.65;
  const targetX = lineX + attackDir * stepOut;

  const dx = targetX - gk.x;
  const dz = targetZ - gk.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.18) {
    out.moveX = dx / dist;
    out.moveZ = dz / dist;
    out.sprint = Math.abs(dz) > 1.4 && Math.abs(ball.vx) > 7;
  }
  return out;
}

function findBestAIPassTarget(carrier, teammates, opponents, attackDir) {
  let best = null;
  let bestScore = -Infinity;

  for (const mate of teammates) {
    if (mate.role === 'GK') continue;
    const dx = mate.x - carrier.x;
    const dz = mate.z - carrier.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.2 || dist > 25) continue;

    // Prefer forward progress and open passing lane
    let score = dx * attackDir * 1.4 - Math.abs(dist - 11) * 0.25;

    // Penalize if an opponent is close to the pass segment or tightly marking the receiver
    for (const opp of opponents) {
      const dToMate = dist2D(opp.x, opp.z, mate.x, mate.z);
      if (dToMate < 2.8) score -= (2.8 - dToMate) * 3.5;

      // Distance from opponent to segment carrier -> mate
      const t = clamp(((opp.x - carrier.x) * dx + (opp.z - carrier.z) * dz) / (dist * dist), 0.1, 0.9);
      const px = carrier.x + dx * t;
      const pz = carrier.z + dz * t;
      const laneDist = dist2D(opp.x, opp.z, px, pz);
      if (laneDist < 2.0) score -= (2.0 - laneDist) * 5.0;
    }

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  return bestScore > -4 ? best : null;
}
