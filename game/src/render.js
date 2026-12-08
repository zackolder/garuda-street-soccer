// Garuda Street Soccer — Crisp 2D 16-bit Pixel Art Stadium, Crowd & Match Renderer.
import { PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import {
  createBallSprites,
  createPlayerSpriteSet,
  createStadiumBackdrop,
  drawPixelEllipseOutline,
  drawPixelText,
} from './textures.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class PixelStadiumRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    // Low-res offscreen pixel buffer (426x240) blitted cleanly onto full canvas with nearest-neighbor scaling
    this.buf = document.createElement('canvas');
    this.buf.width = VIEW.width;
    this.buf.height = VIEW.height;
    this.bctx = this.buf.getContext('2d');
    this.bctx.imageSmoothingEnabled = false;

    const backdrop = createStadiumBackdrop();
    this.backdropCanvas = backdrop.canvas;
    this.pitchRect = backdrop.pitchRect;

    this.ballSprites = createBallSprites();
    this.playerSprites = new Map();
    this.spectators = this._buildSpectators();

    this.camX = (VIEW.worldW - VIEW.width) / 2;
    this.camY = (VIEW.worldH - VIEW.height) / 2;

    this.resize();
  }

  resize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx.imageSmoothingEnabled = false;
  }

  worldToStadium(wx, wz) {
    return {
      x: this.pitchRect.cx + wx * VIEW.pxPerUnitX,
      y: this.pitchRect.cy + wz * VIEW.pxPerUnitZ,
    };
  }

  stadiumToWorld(sx, sy) {
    return {
      x: (sx - this.pitchRect.cx) / VIEW.pxPerUnitX,
      z: (sy - this.pitchRect.cy) / VIEW.pxPerUnitZ,
    };
  }

  _buildSpectators() {
    const list = [];
    const { left, right, top, bottom } = this.pitchRect;
    const W = VIEW.worldW;

    const addFan = (x, y, bias, idx) => {
      const r = Math.abs(Math.sin(idx * 12.9898 + x * 0.37 + y * 0.71) * 43758.5453) % 1;
      let shirt;
      if (bias === 'red' && r < 0.62) {
        shirt = r < 0.38 ? '#e0293b' : r < 0.50 ? '#ffd43b' : '#ffffff';
      } else if (bias === 'blue' && r < 0.62) {
        shirt = r < 0.38 ? '#1e6df0' : r < 0.50 ? '#5ce1e6' : '#ffffff';
      } else {
        const pal = PALETTE.spectatorShirts;
        shirt = pal[Math.floor(r * pal.length) % pal.length];
      }
      const skin = PALETTE.spectatorSkins[Math.floor((r * 17) % PALETTE.spectatorSkins.length)];
      const hair = r < 0.5 ? '#1b1818' : r < 0.8 ? '#3a271c' : '#634329';
      const hat = r > 0.82 ? shirt : null;
      const worldPos = this.stadiumToWorld(x, y);
      list.push({
        x: Math.round(x),
        y: Math.round(y),
        wx: worldPos.x,
        wz: worldPos.z,
        shirt,
        skin,
        hair,
        hat,
        phase: r * Math.PI * 2,
        speed: 4.0 + r * 3.0,
      });
    };

    let idx = 1;
    // 1. North Grandstand (4 packed rows across the top)
    for (let row = 0; row < 4; row++) {
      const ry = 20 + row * 9;
      for (let x = 32; x <= W - 34; x += 8) {
        // Leave stairway aisles clear
        if (Math.abs(x - 121) < 5 || Math.abs(x - 243) < 5 || Math.abs(x - 365) < 5) continue;
        const jx = ((idx * 3) % 3) - 1;
        addFan(x + jx, ry, x < W / 2 ? 'red' : 'blue', idx++);
      }
    }

    // 2. West Stand (left Garuda home end — 3 columns x 18 fans)
    for (let col = 0; col < 3; col++) {
      const rx = 10 + col * 17;
      for (let y = top - 10; y <= bottom + 10; y += 10) {
        addFan(rx + ((idx % 3) - 1), y, 'red', idx++);
      }
    }

    // 3. East Stand (right Komodo away end — 3 columns x 18 fans)
    for (let col = 0; col < 3; col++) {
      const rx = right + 31 + col * 17;
      for (let y = top - 10; y <= bottom + 10; y += 10) {
        addFan(rx + ((idx % 3) - 1), y, 'blue', idx++);
      }
    }

    // 4. South Foreground Stand (2 lively rows across bottom!)
    const southBase = bottom + 24;
    for (let row = 0; row < 2; row++) {
      const ry = southBase + row * 12;
      for (let x = 34; x <= W - 36; x += 9) {
        addFan(x + ((idx % 3) - 1), ry, x < W / 2 ? 'red' : 'blue', idx++);
      }
    }

    return list;
  }

  _ensurePlayerSprites(players) {
    if (this.playerSprites.size > 0) return;
    for (const p of players) {
      this.playerSprites.set(p.id, createPlayerSpriteSet(p, p.team));
    }
  }

  pickTeammateAtUV(uv, players) {
    if (!uv) return null;
    const sx = this.camX + uv.u * VIEW.width;
    const sy = this.camY + uv.v * VIEW.height;
    const wp = this.stadiumToWorld(sx, sy);

    let bestId = null;
    let bestDist = 4.2;
    for (const p of players) {
      if (p.team !== 'red') continue;
      const d = Math.hypot(p.x - wp.x, p.z - wp.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = p.id;
      }
    }
    return bestId;
  }

  render(world, dt) {
    this._ensurePlayerSprites(world.players);
    const t = world.matchClock;
    const isReplay = world.phase === 'goal-replay' && world.activeReplayFrame;
    const renderBall = isReplay ? world.activeReplayFrame.ball : world.ball;
    const renderPlayers = isReplay ? world.activeReplayFrame.players : world.players;
    const renderRipple = isReplay ? world.activeReplayFrame.goalNetRipple : world.goalNetRipple;

    // 1. Smoothly pan camera to follow ball slightly without ever losing either goal or stands
    const ballPos = this.worldToStadium(renderBall.x, renderBall.z);
    const centerCamX = (VIEW.worldW - VIEW.width) / 2;
    const centerCamY = (VIEW.worldH - VIEW.height) / 2;
    const maxOffX = centerCamX;
    const maxOffY = centerCamY;

    const targetX = clamp(
      centerCamX + (ballPos.x - this.pitchRect.cx) * VIEW.camFollowX,
      0,
      maxOffX * 2,
    );
    const targetY = clamp(
      centerCamY + (ballPos.y - this.pitchRect.cy) * VIEW.camFollowZ,
      0,
      maxOffY * 2,
    );

    const k = Math.min(1, dt * VIEW.camLerp);
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;

    const shake = isReplay ? 0 : world.screenShake * 3.8;
    const sx = Math.round(this.camX + (shake > 0.1 ? (Math.random() - 0.5) * shake : 0));
    const sy = Math.round(this.camY + (shake > 0.1 ? (Math.random() - 0.5) * shake : 0));

    const ctx = this.bctx;
    ctx.save();
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    ctx.translate(-sx, -sy);

    // 2. Blit cached 16-bit stadium & pitch backdrop
    ctx.drawImage(this.backdropCanvas, 0, 0);

    // 3. Draw turf slide-tackle skid marks on grass
    this._drawSkidMarks(ctx, world.skidMarks);

    // 4. Draw North, West, and East pixel spectators (South foreground drawn after pitch)
    this._drawSpectators(ctx, world, t, 'back');

    // 5. Draw fluttering corner flags
    this._drawCornerFlags(ctx, t);

    // 6. Draw Penalty Aim reticle if in Penalty Kicks mode
    if (world.mode === 'penalty' && world.phase === 'penalty-aim') {
      this._drawPenaltyReticle(ctx, world, t);
    }

    // 7. Draw ground indicators under controlled player & locked pass line (hidden during replay)
    if (!isReplay) {
      this._drawGroundIndicators(ctx, world, t);
    }

    // 8. Draw goal interior back-shadows & back nets
    this._drawGoalBack(ctx, -1, renderRipple.left, t);
    this._drawGoalBack(ctx, 1, renderRipple.right, t);

    // 9. Depth-sort players & ball by screen Y
    const drawList = [];
    for (const p of renderPlayers) {
      const pos = this.worldToStadium(p.x, p.z);
      drawList.push({ sortY: pos.y, kind: 'player', player: p, pos });
    }
    const bPos = this.worldToStadium(renderBall.x, renderBall.z);
    drawList.push({ sortY: bPos.y + 0.5, kind: 'ball', pos: bPos });
    drawList.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawList) {
      if (item.kind === 'player') {
        this._drawPlayer(ctx, item.player, item.pos, world, t, isReplay);
      } else {
        this._drawBall(ctx, renderBall, item.pos);
      }
    }

    // 10. Draw goal front white posts, crossbars & side netting
    this._drawGoalFront(ctx, -1, renderRipple.left, t);
    this._drawGoalFront(ctx, 1, renderRipple.right, t);

    // 11. Draw South foreground pixel spectators along bottom edge
    this._drawSpectators(ctx, world, t, 'front');

    // 12. Draw grass dust, shot sparks & goal confetti
    this._drawParticles(ctx, world.particles);

    // 13. Floating arcade popup callouts
    if (!isReplay) {
      this._drawCallouts(ctx, world.callouts);
    }

    ctx.restore();

    // 14. Retro broadcast overlay for Goal Slow-Mo / Instant Replay
    if (isReplay) {
      this._drawReplayFrameOverlay(ctx, t);
    } else if (world.phase === 'goal-slowmo') {
      // Subtle crisp SLOW-MO corner pill
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(6, 6, 46, 11);
      ctx.fillStyle = '#e0293b';
      ctx.fillRect(7, 7, 44, 9);
      drawPixelText(ctx, 'SLOW MO', 29, 9, '#fff6b8', null);
    }

    // 15. Blit crisp nearest-neighbor pixel buffer onto display canvas
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.buf, 0, 0, this.canvas.width, this.canvas.height);
  }

  _drawReplayFrameOverlay(ctx, t) {
    // Subtle retro scanlines & TV replay border
    ctx.fillStyle = 'rgba(8, 14, 26, 0.14)';
    for (let y = 0; y < VIEW.height; y += 3) {
      ctx.fillRect(0, y, VIEW.width, 1);
    }
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, VIEW.width - 4, VIEW.height - 4);

    // Blinking REC / REPLAY broadcast badge in top-left
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(7, 7, 54, 12);
    ctx.fillStyle = '#141a29';
    ctx.fillRect(8, 8, 52, 10);
    if (Math.sin(t * 10) > -0.2) {
      ctx.fillStyle = '#ff3b4e';
      ctx.fillRect(11, 11, 4, 4);
    }
    drawPixelText(ctx, 'REPLAY', 38, 10, '#ffd43b', null);
  }

  _drawSkidMarks(ctx, marks) {
    if (!marks || marks.length === 0) return;
    for (const m of marks) {
      const pos = this.worldToStadium(m.x, m.z);
      ctx.fillStyle = `rgba(34, 78, 28, ${Math.min(0.65, m.life / 4)})`;
      ctx.fillRect(Math.round(pos.x - 3), Math.round(pos.y), 6, 2);
    }
  }

  _drawSpectators(ctx, world, t, layer) {
    const goalBoost = world.crowdState.goalBoost;
    const fx = world.crowdState.focusX;
    const fz = world.crowdState.focusZ;
    const splitY = this.pitchRect.bottom + 8;

    for (let i = 0; i < this.spectators.length; i++) {
      const s = this.spectators[i];
      if (layer === 'back' && s.y >= splitY) continue;
      if (layer === 'front' && s.y < splitY) continue;

      const dist = Math.hypot(s.wx - fx, s.wz - fz);
      const near = clamp(1 - (dist - 5) / 12, 0, 1);
      const wave = Math.max(0, Math.sin(t * 2.5 - s.x * 0.032) - 0.72) * 3.5;
      const hype = Math.min(1.5, goalBoost * 1.45 + near * 0.65 + wave * 0.45);

      const freq = goalBoost > 0.1 ? s.speed * 2.3 : s.speed * (1 + near * 0.6);
      const bounce = Math.round(Math.abs(Math.sin(t * freq + s.phase)) * (hype > 0.25 ? 1 + hype * 2.2 : 0.6));
      const armsUp = goalBoost > 0.12 || wave > 0.35 || (near > 0.45 && Math.sin(t * freq + s.phase) > 0.1);

      const x = s.x;
      const y = s.y - bounce;

      // Ground seat shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x - 2, s.y + 3, 5, 2);

      // Tiny crisp 16-bit pixel spectator (dark outline + jersey + head + waving arms!)
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(x - 3, y - 4, 7, 8);
      // Shirt torso
      ctx.fillStyle = s.shirt;
      ctx.fillRect(x - 2, y, 5, 3);
      // Head
      ctx.fillStyle = s.skin;
      ctx.fillRect(x - 1, y - 3, 3, 3);
      ctx.fillStyle = s.hat || s.hair;
      ctx.fillRect(x - 1, y - 3, 3, 1);

      // Arms! Raised high in cheer when goal/wave/near-ball, else resting at sides
      if (armsUp) {
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(x - 4, y - 3, 2, 4);
        ctx.fillRect(x + 3, y - 3, 2, 4);
        ctx.fillStyle = s.shirt;
        ctx.fillRect(x - 3, y - 1, 1, 2);
        ctx.fillRect(x + 3, y - 1, 1, 2);
        ctx.fillStyle = s.skin;
        ctx.fillRect(x - 3, y - 2, 1, 1);
        ctx.fillRect(x + 3, y - 2, 1, 1);
      } else {
        ctx.fillStyle = s.shirt;
        ctx.fillRect(x - 3, y + 1, 1, 2);
        ctx.fillRect(x + 3, y + 1, 1, 2);
      }
    }
  }

  _drawCornerFlags(ctx, t) {
    const { left, right, top, bottom } = this.pitchRect;
    const corners = [
      [left, top, '#e0293b'],
      [left, bottom, '#e0293b'],
      [right, top, '#1e6df0'],
      [right, bottom, '#1e6df0'],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy, color] = corners[i];
      const flutter = Math.round(Math.sin(t * 7 + i * 1.5));
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(cx - 1, cy - 8, 3, 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx, cy - 7, 1, 7);
      ctx.fillStyle = color;
      ctx.fillRect(cx + 1, cy - 7, 4, 3);
      ctx.fillRect(cx + 5, cy - 7 + (flutter > 0 ? 1 : 0), 2, 2);
    }
  }

  _drawGoalBack(ctx, side, ripple, t) {
    const { left, right, cy } = this.pitchRect;
    const halfH = Math.round(PITCH.goalHalfW * VIEW.pxPerUnitZ);
    const depth = Math.round(PITCH.goalDepth * VIEW.pxPerUnitX);
    const topY = cy - halfH;
    const goalH = halfH * 2;
    const gx = side === -1 ? left : right;
    const backX = side === -1 ? gx - depth : gx + depth;
    const bulge = ripple > 0.02 ? Math.round(Math.sin(t * 32) * ripple * 2.5) * side : 0;

    // Subtle shaded goal mouth turf
    ctx.fillStyle = 'rgba(12, 34, 16, 0.25)';
    const xMin = Math.min(gx, backX);
    ctx.fillRect(xMin, topY, depth, goalH);

    // Crisp pixel net mesh inside back of goal
    ctx.fillStyle = 'rgba(240, 248, 255, 0.45)';
    for (let ny = topY; ny <= topY + goalH; ny += 4) {
      ctx.fillRect(xMin + (side === -1 ? bulge : 0), ny, depth, 1);
    }
    for (let nx = xMin; nx <= xMin + depth; nx += 4) {
      ctx.fillRect(nx + (side === -1 ? bulge : 0), topY, 1, goalH);
    }

    // Back team-colored stanchion bar
    ctx.fillStyle = side === -1 ? '#e0293b' : '#1e6df0';
    ctx.fillRect(backX + bulge - 1, topY, 2, goalH);
  }

  _drawGoalFront(ctx, side, ripple, t) {
    const { left, right, cy } = this.pitchRect;
    const halfH = Math.round(PITCH.goalHalfW * VIEW.pxPerUnitZ);
    const depth = Math.round(PITCH.goalDepth * VIEW.pxPerUnitX);
    const topY = cy - halfH;
    const botY = cy + halfH;
    const gx = side === -1 ? left : right;
    const backX = side === -1 ? gx - depth : gx + depth;
    const bulge = ripple > 0.02 ? Math.round(Math.sin(t * 32) * ripple * 2.2) * side : 0;
    const barLift = 11; // 3/4 vertical height of crossbar above goal line

    // Top net canopy mesh (angled above goal)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    const xMin = Math.min(gx, backX);
    for (let ny = topY - barLift; ny <= topY; ny += 3) {
      ctx.fillRect(xMin + (side === -1 ? bulge : 0), ny, depth, 1);
    }
    for (let nx = xMin; nx <= xMin + depth; nx += 4) {
      ctx.fillRect(nx + (side === -1 ? bulge : 0), topY - barLift, 1, barLift);
    }

    // Chunky outlined white front goalposts & crossbar!
    ctx.fillStyle = PALETTE.outline;
    // Crossbar
    ctx.fillRect(gx - 2, topY - barLift - 1, 4, botY - topY + 2);
    // Top & bottom side depth bars
    ctx.fillRect(xMin - 1, topY - barLift - 1, depth + 2, 3);
    ctx.fillRect(xMin - 1, botY - 1, depth + 2, 3);

    // Pure white post & crossbar fill
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 1, topY - barLift, 2, botY - topY);
    ctx.fillRect(xMin, topY - barLift, depth, 1);
    ctx.fillRect(xMin, botY, depth, 1);

    // Vertical front post bases dropping from crossbar to goal line
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(gx - 1, topY - barLift, 2, barLift);
    ctx.fillRect(gx - 1, botY - barLift, 2, barLift);
  }

  _drawGroundIndicators(ctx, world, t) {
    const active = world.getControlledPlayer();
    if (active && world.mode === 'match') {
      const pos = this.worldToStadium(active.x, active.z);
      const pulse = Math.sin(t * 8) > 0 ? 1 : 0;
      const rx = 8 + pulse;
      const ry = 4 + (pulse ? 1 : 0);

      // Golden active-player pixel ring
      drawPixelEllipseOutline(ctx, pos.x, pos.y + 1, rx, ry, '#ffd43b');
      drawPixelEllipseOutline(ctx, pos.x, pos.y + 1, rx - 1, ry - 1, '#fff3a1');

      // Aim direction pixel chevron while charging a shot!
      if (active.chargeRatio > 0.02) {
        const ax = pos.x + active.aimDirX * 14;
        const ay = pos.y + active.aimDirZ * 10;
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(Math.round(ax) - 2, Math.round(ay) - 2, 5, 5);
        ctx.fillStyle = active.chargeRatio > 0.72 ? '#ff4d4f' : '#ffd43b';
        ctx.fillRect(Math.round(ax) - 1, Math.round(ay) - 1, 3, 3);
      }
    }

    // Locked pass target ring + subtle dotted pass-lock line from carrier to locked teammate!
    if (world.passTargetId && world.phase === 'playing') {
      const target = world.players.find((p) => p.id === world.passTargetId);
      if (target) {
        const tPos = this.worldToStadium(target.x, target.z);
        drawPixelEllipseOutline(ctx, tPos.x, tPos.y + 1, 9, 5, '#5ce1e6');
        drawPixelEllipseOutline(ctx, tPos.x, tPos.y + 1, 8, 4, '#ffffff');
        if (active) {
          const aPos = this.worldToStadium(active.x, active.z);
          const steps = 8;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          for (let i = 2; i < steps; i++) {
            const frac = i / steps;
            ctx.fillRect(
              Math.round(aPos.x + (tPos.x - aPos.x) * frac),
              Math.round(aPos.y + (tPos.y - aPos.y) * frac),
              2,
              1,
            );
          }
        }
      }
    }
  }

  _drawPenaltyReticle(ctx, world, t) {
    const pen = world.penalty;
    if (!pen) return;
    const goalX = PITCH.halfL;
    const pos = this.worldToStadium(goalX, pen.aimZ);
    const liftY = Math.round(pen.aimY * VIEW.heightScale);
    const rx = Math.round(pos.x);
    const ry = Math.round(pos.y - liftY);
    const blink = Math.sin(t * 14) > 0 ? '#ffd43b' : '#ff5263';

    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(rx - 5, ry - 1, 11, 3);
    ctx.fillRect(rx - 1, ry - 5, 3, 11);
    ctx.fillStyle = blink;
    ctx.fillRect(rx - 4, ry, 9, 1);
    ctx.fillRect(rx, ry - 4, 1, 9);
  }

  _drawPlayer(ctx, p, pos, world, t, isReplay = false) {
    const set = this.playerSprites.get(p.id);
    if (!set) return;

    const facingLeft = p.diveTimer > 0
      ? (p.diveDirZ < 0)
      : (Math.cos(p.facing) < -0.05);
    const dirSet = facingLeft ? set.left : set.right;

    // Pick crisp animation pose!
    let pose = 'idle';
    const speed = Math.hypot(p.vx, p.vz);
    if ((world.phase === 'goal-slowmo' && !isReplay) && p.team === world.lastScoringTeam) {
      pose = 'celebrate';
    } else if (p.specialPose && p.specialTimer > 0) {
      pose = p.specialPose; // 'bicycle' or 'header'!
    } else if (p.diveTimer > 0) {
      pose = 'dive';
    } else if (p.slideTimer > 0) {
      pose = 'slide';
    } else if (p.slideRecoverTimer > 0) {
      pose = 'fallen';
    } else if (p.jumpY > 0.12) {
      pose = 'jump';
    } else if (p.kickAnim > 0.2) {
      pose = 'kick';
    } else if (speed > 0.65) {
      const frameIdx = Math.floor(p.runPhase * 1.45) % 4;
      pose = `run${frameIdx}`;
    }

    const sprite = dirSet[pose] || dirSet.idle;
    const px = Math.round(pos.x);
    const py = Math.round(pos.y);

    // Ground elliptical pixel shadow
    ctx.fillStyle = 'rgba(10, 26, 12, 0.38)';
    ctx.fillRect(px - 5, py, 10, 3);
    ctx.fillRect(px - 4, py - 1, 8, 5);

    const hop = (pose === 'celebrate')
      ? Math.round(Math.abs(Math.sin(p.runPhase * 1.2)) * 5)
      : Math.round(p.jumpY * VIEW.heightScale);

    ctx.drawImage(sprite, px - 11, py - 20 - hop);

    // Crisp floating pixel jersey number badge above head
    const badgeColor = p.team === 'red' ? '#d92838' : '#1e68e6';
    const numStr = String(p.number);
    const bw = numStr.length * 4 + 3;
    const bx = Math.round(px - bw / 2);
    const by = py - 28 - hop;
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
    ctx.fillStyle = badgeColor;
    ctx.fillRect(bx, by, bw, 6);
    drawPixelText(ctx, numStr, px, by + 1, '#ffffff', null);

    // Shot charge POWER BAR directly ABOVE the charging player!
    if (!isReplay && p.chargeRatio > 0.02) {
      const pw = 22;
      const pbx = Math.round(px - pw / 2);
      const pby = by - 7;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(pbx - 1, pby - 1, pw + 2, 6);
      ctx.fillStyle = '#141824';
      ctx.fillRect(pbx, pby, pw, 4);
      const fillW = Math.max(1, Math.round(pw * p.chargeRatio));
      ctx.fillStyle = p.chargeRatio < 0.45 ? '#4ade80' : p.chargeRatio < 0.78 ? '#ffd43b' : '#ff3b4e';
      ctx.fillRect(pbx, pby, fillW, 4);
      // Bright highlight pixel row along top of charge bar
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(pbx, pby, fillW, 1);
    } else if (!isReplay && p.id === world.controlledId) {
      // Bouncing golden pixel arrow above the user-controlled player
      const arrowY = by - 6 + Math.round(Math.sin(t * 8) * 1.5);
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(px - 3, arrowY - 1, 7, 2);
      ctx.fillRect(px - 2, arrowY + 1, 5, 2);
      ctx.fillRect(px - 1, arrowY + 3, 3, 2);
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(px - 2, arrowY, 5, 1);
      ctx.fillRect(px - 1, arrowY + 1, 3, 1);
      ctx.fillRect(px, arrowY + 2, 1, 1);
    }
  }

  _drawBall(ctx, b, pos) {
    const bx = Math.round(pos.x);
    const by = Math.round(pos.y);
    const lift = Math.round(Math.max(0, b.y - 0.45) * VIEW.heightScale);

    // Crisp elliptical ball shadow on pitch (shrinks slightly as ball rises!)
    const shScale = clamp(1 - lift * 0.025, 0.45, 1);
    const sw = Math.max(4, Math.round(8 * shScale));
    const sh = Math.max(2, Math.round(4 * shScale));
    ctx.fillStyle = 'rgba(10, 26, 12, 0.44)';
    ctx.fillRect(Math.round(bx - sw / 2), Math.round(by - sh / 2 + 1), sw, sh);

    // Power-shot glowing pixel streak behind fast rising strikes
    const spd = Math.hypot(b.vx, b.vz);
    if (b.powerShotGlow > 0.2 && spd > 12) {
      const dirX = b.vx / spd;
      const dirZ = b.vz / spd;
      for (let k = 1; k <= 3; k++) {
        const tx = Math.round(bx - dirX * k * 4.5);
        const ty = Math.round(by - lift - dirZ * k * 3.0);
        ctx.fillStyle = k === 1 ? '#ffd43b' : 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(tx - 2, ty - 2, 5 - k, 5 - k);
      }
    }

    const frame = Math.floor(Math.abs(b.rollDist) * 1.4) % 4;
    ctx.drawImage(this.ballSprites[frame], bx - 4, by - 5 - lift);
  }

  _drawParticles(ctx, particles) {
    if (!particles || particles.length === 0) return;
    for (const pt of particles) {
      const pos = this.worldToStadium(pt.x, pt.z);
      const lift = Math.round(pt.y * VIEW.heightScale);
      const sz = Math.max(1, Math.round(pt.size * 6));
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pos.x - sz / 2), Math.round(pos.y - lift - sz / 2), sz, sz);
    }
  }

  _drawCallouts(ctx, callouts) {
    if (!callouts || callouts.length === 0) return;
    for (const c of callouts) {
      const pos = this.worldToStadium(c.x, c.z);
      const lift = Math.round((1 - c.life / c.maxLife) * 14);
      drawPixelText(ctx, c.text, pos.x, pos.y - 22 - lift, c.color || '#ffd43b', PALETTE.outline);
    }
  }
}
