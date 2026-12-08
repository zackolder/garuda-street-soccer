// Garuda Street Soccer — Pure 2D 16-bit Pixel Art Sprite & Stadium Baker (no external images).
import { PALETTE, PITCH, TEAMS, VIEW } from './config.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function pxHash(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

// Compact crisp 3x5 pixel bitmap font for jersey numbers & ad boards
const FONT_3X5 = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  'A': ['010', '101', '111', '101', '101'],
  'B': ['110', '101', '110', '101', '110'],
  'C': ['111', '100', '100', '100', '111'],
  'D': ['110', '101', '101', '101', '110'],
  'E': ['111', '100', '110', '100', '111'],
  'F': ['111', '100', '110', '100', '100'],
  'G': ['111', '100', '101', '101', '111'],
  'H': ['101', '101', '111', '101', '101'],
  'I': ['111', '010', '010', '010', '111'],
  'J': ['001', '001', '001', '101', '111'],
  'K': ['101', '101', '110', '101', '101'],
  'L': ['100', '100', '100', '100', '111'],
  'M': ['101', '111', '111', '101', '101'],
  'N': ['111', '101', '101', '101', '101'],
  'O': ['111', '101', '101', '101', '111'],
  'P': ['111', '101', '111', '100', '100'],
  'R': ['110', '101', '110', '101', '101'],
  'S': ['111', '100', '111', '001', '111'],
  'T': ['111', '010', '010', '010', '010'],
  'U': ['101', '101', '101', '101', '111'],
  'V': ['101', '101', '101', '101', '010'],
  'W': ['101', '101', '111', '111', '101'],
  'Y': ['101', '101', '010', '010', '010'],
  '!': ['010', '010', '010', '000', '010'],
  ' ': ['000', '000', '000', '000', '000'],
};

export function drawPixelText(ctx, text, cx, y, color = '#ffffff', shadow = '#141824') {
  const s = text.toUpperCase();
  const totalW = s.length * 4 - 1;
  let ox = Math.round(cx - totalW / 2);
  const oy = Math.round(y);
  for (let i = 0; i < s.length; i++) {
    const glyph = FONT_3X5[s[i]] || FONT_3X5[' '];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (glyph[r][c] === '1') {
          if (shadow) {
            ctx.fillStyle = shadow;
            ctx.fillRect(ox + c + 1, oy + r + 1, 1, 1);
          }
          ctx.fillStyle = color;
          ctx.fillRect(ox + c, oy + r, 1, 1);
        }
      }
    }
    ox += 4;
  }
}

export function drawPixelEllipseOutline(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  const steps = Math.max(48, Math.round((rx + ry) * 6));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx);
    const py = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(px, py, 1, 1);
  }
}

export function createStadiumBackdrop() {
  const W = VIEW.worldW;
  const H = VIEW.worldH;
  const { canvas, ctx } = makeCanvas(W, H);

  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2) + 4;
  const pitchW = Math.round(PITCH.length * VIEW.pxPerUnitX);
  const pitchH = Math.round(PITCH.width * VIEW.pxPerUnitZ);
  const left = Math.round(cx - pitchW / 2);
  const right = left + pitchW;
  const top = Math.round(cy - pitchH / 2);
  const bottom = top + pitchH;

  // 1. Stadium apron & concrete stand base
  ctx.fillStyle = '#333b4d';
  ctx.fillRect(0, 0, W, H);

  // Outer lush stadium verge grass around pitch
  const vergePadX = 24;
  const vergePadY = 14;
  ctx.fillStyle = PALETTE.verge;
  ctx.fillRect(left - vergePadX, top - vergePadY, pitchW + vergePadX * 2, pitchH + vergePadY * 2);

  // Subtle pixel texture on verge grass
  for (let y = top - vergePadY; y < bottom + vergePadY; y += 2) {
    for (let x = left - vergePadX; x < right + vergePadX; x += 2) {
      const r = pxHash(x, y, 5);
      if (r < 0.14) {
        ctx.fillStyle = '#2d7d26';
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.88) {
        ctx.fillStyle = '#3fa135';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // 2. Terraced Pixel Stands on all 4 sides!
  // North Grandstand (top)
  const northStandBottom = top - 16;
  ctx.fillStyle = '#242b3b';
  ctx.fillRect(0, 0, W, northStandBottom);
  // Roof overhang & rafters at very top
  ctx.fillStyle = '#1b2232';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = '#323f59';
  ctx.fillRect(0, 9, W, 2);
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(0, 11, W, 1);
  // Festive retro bunting triangles along roof
  const buntColors = ['#e0293b', '#ffd43b', '#ffffff', '#1e6df0', '#5ce1e6'];
  for (let i = 0; i < 48; i++) {
    ctx.fillStyle = buntColors[i % buntColors.length];
    const bx = 4 + i * 10;
    ctx.fillRect(bx, 12, 5, 2);
    ctx.fillRect(bx + 1, 14, 3, 1);
  }
  // 4 Stepped concrete tiers in North stand
  for (let row = 0; row < 4; row++) {
    const ry = 17 + row * 9;
    ctx.fillStyle = row % 2 === 0 ? PALETTE.standStepA : PALETTE.standStepB;
    ctx.fillRect(28, ry, W - 56, 8);
    ctx.fillStyle = '#736c5e';
    ctx.fillRect(28, ry + 8, W - 56, 1);
  }
  // Concrete stairway aisles cutting through north stand
  for (const ax of [118, 240, 362]) {
    ctx.fillStyle = '#8b8375';
    ctx.fillRect(ax, 17, 6, 36);
    for (let s = 18; s < 53; s += 3) {
      ctx.fillStyle = '#5c564c';
      ctx.fillRect(ax, s, 6, 1);
    }
  }

  // West Stand (left — Garuda Home End)
  const westStandRight = left - 24;
  for (let col = 0; col < 3; col++) {
    const rx = 4 + col * 17;
    ctx.fillStyle = col % 2 === 0 ? PALETTE.standStepA : PALETTE.standStepB;
    ctx.fillRect(rx, top - 16, 16, pitchH + 32);
    ctx.fillStyle = '#736c5e';
    ctx.fillRect(rx + 16, top - 16, 1, pitchH + 32);
  }
  // Garuda red barrier wall
  ctx.fillStyle = '#e0293b';
  ctx.fillRect(westStandRight - 2, top - 16, 3, pitchH + 32);
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(westStandRight + 1, top - 16, 1, pitchH + 32);

  // East Stand (right — Komodo Away End)
  const eastStandLeft = right + 24;
  for (let col = 0; col < 3; col++) {
    const rx = eastStandLeft + 2 + col * 17;
    ctx.fillStyle = col % 2 === 0 ? PALETTE.standStepA : PALETTE.standStepB;
    ctx.fillRect(rx, top - 16, 16, pitchH + 32);
    ctx.fillStyle = '#736c5e';
    ctx.fillRect(rx - 1, top - 16, 1, pitchH + 32);
  }
  // Komodo blue barrier wall
  ctx.fillStyle = '#1e6df0';
  ctx.fillRect(eastStandLeft - 1, top - 16, 3, pitchH + 32);
  ctx.fillStyle = '#5ce1e6';
  ctx.fillRect(eastStandLeft - 2, top - 16, 1, pitchH + 32);

  // South Stand (bottom foreground — 2 stepped tiers clearly visible!)
  const southStandTop = bottom + 15;
  ctx.fillStyle = '#242b3b';
  ctx.fillRect(0, southStandTop, W, H - southStandTop);
  for (let row = 0; row < 2; row++) {
    const ry = southStandTop + 4 + row * 12;
    ctx.fillStyle = row % 2 === 0 ? PALETTE.standStepA : PALETTE.standStepB;
    ctx.fillRect(28, ry, W - 56, 11);
    ctx.fillStyle = '#736c5e';
    ctx.fillRect(28, ry + 11, W - 56, 1);
  }

  // Corner floodlight tower bases
  const towers = [[12, 12], [W - 22, 12], [12, H - 22], [W - 22, H - 22]];
  for (const [tx, ty] of towers) {
    ctx.fillStyle = '#181e2b';
    ctx.fillRect(tx, ty, 10, 10);
    ctx.fillStyle = '#475569';
    ctx.fillRect(tx + 1, ty + 1, 8, 8);
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(tx + 2, ty + 2, 2, 2);
    ctx.fillRect(tx + 6, ty + 2, 2, 2);
    ctx.fillRect(tx + 2, ty + 6, 2, 2);
    ctx.fillRect(tx + 6, ty + 6, 2, 2);
  }

  // 3. Retro Pixel Ad Boards along North & South touchlines!
  const boards = [
    { label: 'GARUDA STREET', bg: '#c91e30', fg: '#fff6c2', border: '#ffd43b' },
    { label: 'JAKARTA ARENA', bg: '#1e293b', fg: '#ffffff', border: '#5ce1e6' },
    { label: '5V5 STREET CUP', bg: '#166534', fg: '#fde047', border: '#86efac' },
    { label: 'KOMODO FC', bg: '#1754c4', fg: '#e0f2fe', border: '#5ce1e6' },
  ];
  const boardCount = 4;
  const boardW = Math.floor((pitchW + 16) / boardCount);
  for (let i = 0; i < boardCount; i++) {
    const b = boards[i % boards.length];
    const bx = left - 8 + i * boardW;
    // North board
    const nby = top - 14;
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(bx, nby, boardW - 2, 9);
    ctx.fillStyle = b.bg;
    ctx.fillRect(bx + 1, nby + 1, boardW - 4, 7);
    ctx.fillStyle = b.border;
    ctx.fillRect(bx + 1, nby + 1, boardW - 4, 1);
    drawPixelText(ctx, b.label, bx + (boardW - 2) / 2, nby + 3, b.fg, null);

    // South board
    const sby = bottom + 6;
    const b2 = boards[(i + 2) % boards.length];
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(bx, sby, boardW - 2, 8);
    ctx.fillStyle = b2.bg;
    ctx.fillRect(bx + 1, sby + 1, boardW - 4, 6);
    ctx.fillStyle = b2.border;
    ctx.fillRect(bx + 1, sby + 1, boardW - 4, 1);
    drawPixelText(ctx, b2.label, bx + (boardW - 2) / 2, sby + 2, b2.fg, null);
  }

  // 4. Lush Mown 16-bit Pixel Grass Pitch!
  const stripeCount = 12;
  const stripeW = pitchW / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const sx = Math.round(left + i * stripeW);
    const sw = Math.round(left + (i + 1) * stripeW) - sx;
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(sx, top, sw, pitchH);
  }

  // Handcrafted pixel turf grain & tiny grass blades across the pitch
  for (let y = top + 1; y < bottom - 1; y += 2) {
    for (let x = left + 1; x < right - 1; x += 2) {
      const r = pxHash(x, y, 29);
      if (r < 0.09) {
        ctx.fillStyle = PALETTE.grassHighlight;
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.91) {
        ctx.fillStyle = PALETTE.grassShadow;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Subtle shadow edge inside pitch border for 16-bit crispness
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(left, top, pitchW, 2);

  // 5. Crisp White Pixel Pitch Markings
  ctx.fillStyle = PALETTE.line;
  // Outer touchlines & goal lines
  ctx.fillRect(left, top, pitchW, 2);
  ctx.fillRect(left, bottom - 1, pitchW, 2);
  ctx.fillRect(left, top, 2, pitchH);
  ctx.fillRect(right - 1, top, 2, pitchH);

  // Halfway line
  ctx.fillRect(cx - 1, top, 2, pitchH);

  // Center circle (3/4 perspective ellipse) & center spot
  const cRx = Math.round(PITCH.centerRadius * VIEW.pxPerUnitX);
  const cRy = Math.round(PITCH.centerRadius * VIEW.pxPerUnitZ);
  drawPixelEllipseOutline(ctx, cx, cy, cRx, cRy, PALETTE.line);
  drawPixelEllipseOutline(ctx, cx, cy, cRx - 1, cRy - 1, 'rgba(248, 250, 245, 0.35)');
  ctx.fillStyle = PALETTE.line;
  ctx.fillRect(cx - 2, cy - 1, 4, 3);

  // Penalty boxes, 6-yard goal boxes, penalty spots & penalty arcs
  const penW = Math.round(PITCH.penaltyDepth * VIEW.pxPerUnitX);
  const penH = Math.round(PITCH.penaltyWidth * VIEW.pxPerUnitZ);
  const penTop = Math.round(cy - penH / 2);
  const smW = Math.round(2.7 * VIEW.pxPerUnitX);
  const smH = Math.round(8.8 * VIEW.pxPerUnitZ);
  const smTop = Math.round(cy - smH / 2);
  const spotDist = Math.round(4.9 * VIEW.pxPerUnitX);

  // Left boxes
  ctx.fillRect(left, penTop, penW, 1);
  ctx.fillRect(left, penTop + penH, penW, 1);
  ctx.fillRect(left + penW, penTop, 1, penH + 1);
  ctx.fillRect(left, smTop, smW, 1);
  ctx.fillRect(left, smTop + smH, smW, 1);
  ctx.fillRect(left + smW, smTop, 1, smH + 1);
  ctx.fillRect(left + spotDist - 1, cy - 1, 3, 2);

  // Right boxes
  ctx.fillRect(right - penW, penTop, penW, 1);
  ctx.fillRect(right - penW, penTop + penH, penW, 1);
  ctx.fillRect(right - penW, penTop, 1, penH + 1);
  ctx.fillRect(right - smW, smTop, smW, 1);
  ctx.fillRect(right - smW, smTop + smH, smW, 1);
  ctx.fillRect(right - smW, smTop, 1, smH + 1);
  ctx.fillRect(right - spotDist - 1, cy - 1, 3, 2);

  // Penalty arcs (D-curves)
  for (let deg = -52; deg <= 52; deg += 4) {
    const rad = (deg * Math.PI) / 180;
    const axL = Math.round(left + spotDist + Math.cos(rad) * 20);
    const ayL = Math.round(cy + Math.sin(rad) * 16);
    if (axL > left + penW) ctx.fillRect(axL, ayL, 1, 1);
    const axR = Math.round(right - spotDist - Math.cos(rad) * 20);
    const ayR = Math.round(cy + Math.sin(rad) * 16);
    if (axR < right - penW) ctx.fillRect(axR, ayR, 1, 1);
  }

  // Corner arcs
  const cornerR = 6;
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2);
    ctx.fillRect(Math.round(left + Math.cos(a) * cornerR), Math.round(top + Math.sin(a) * cornerR), 1, 1);
    ctx.fillRect(Math.round(right - Math.cos(a) * cornerR), Math.round(top + Math.sin(a) * cornerR), 1, 1);
    ctx.fillRect(Math.round(left + Math.cos(a) * cornerR), Math.round(bottom - Math.sin(a) * cornerR), 1, 1);
    ctx.fillRect(Math.round(right - Math.cos(a) * cornerR), Math.round(bottom - Math.sin(a) * cornerR), 1, 1);
  }

  return {
    canvas,
    pitchRect: { left, right, top, bottom, cx, cy, width: pitchW, height: pitchH },
  };
}

/**
 * Generates crisp 16-bit pixel-art player sprite frames (20x22 logical pixels each).
 * Supports idle, run0..run3, kick, slide, jump/dive, celebrate — both right & left facing!
 */
export function createPlayerSpriteSet(playerSpec, teamKey) {
  const team = TEAMS[teamKey];
  const isGK = playerSpec.role === 'GK';
  const jersey = isGK ? team.gkJersey : team.jersey;
  const jerseyLight = isGK ? team.gkJerseyLight : team.jerseyLight;
  const jerseyDark = isGK ? team.gkJerseyDark : team.jerseyDark;
  const shorts = isGK ? team.gkShorts : team.shorts;
  const socks = isGK ? '#232a38' : team.socks;
  const gloveOrSkin = isGK ? '#f8fafc' : playerSpec.skin;
  const accent = isGK ? '#ffffff' : team.accent;
  const skin = playerSpec.skin;
  const hair = playerSpec.hair;
  const hasHeadband = playerSpec.number === 10;

  const drawFrame = (pose, flipX) => {
    const { canvas, ctx } = makeCanvas(22, 24);
    if (flipX) {
      ctx.translate(22, 0);
      ctx.scale(-1, 1);
    }

    const px = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Slide tackle pose — dynamic horizontal lunging arcade sprite!
    if (pose === 'slide') {
      px(1, 13, 19, 7, PALETTE.outline);
      px(2, 10, 7, 5, PALETTE.outline);
      // Head leaning back
      px(3, 11, 5, 4, skin);
      px(3, 10, 5, 2, hair);
      px(6, 12, 1, 1, '#141824');
      // Horizontal torso jersey
      px(5, 14, 7, 5, jersey);
      px(6, 14, 5, 1, jerseyLight);
      px(5, 18, 7, 1, jerseyDark);
      px(8, 15, 2, 3, accent);
      // Outstretched shorts & tackling leg
      px(11, 14, 4, 4, shorts);
      px(14, 15, 3, 2, socks);
      px(17, 14, 3, 3, '#1a1e28');
      px(18, 15, 1, 1, '#ffffff');
      px(3, 16, 3, 2, gloveOrSkin);
      return canvas;
    }

    // Fallen / missed-slide recovery pose — sitting/sprawled on turf paying the price!
    if (pose === 'fallen') {
      px(3, 14, 15, 6, PALETTE.outline);
      px(5, 11, 7, 5, PALETTE.outline);
      // Head tilted down
      px(6, 12, 5, 4, skin);
      px(6, 11, 5, 2, hair);
      px(9, 14, 1, 1, '#141824');
      // Slumped jersey & bent legs
      px(5, 15, 7, 4, jersey);
      px(6, 16, 5, 1, accent);
      px(11, 16, 4, 3, shorts);
      px(14, 17, 3, 2, '#1a1e28');
      // Tiny dizzy star pixel above head
      px(8, 8, 2, 2, '#ffd43b');
      px(12, 9, 1, 1, '#ffffff');
      return canvas;
    }

    // Goalkeeper full-stretch airborne DIVING save pose!
    if (pose === 'dive') {
      // Full horizontal stretch: boots on left, outstretched gloves on right!
      px(1, 9, 20, 7, PALETTE.outline);
      // Stretched boots & legs
      px(2, 11, 3, 3, '#1a1e28');
      px(5, 11, 2, 3, socks);
      px(7, 10, 3, 5, shorts);
      // Stretched torso
      px(10, 10, 5, 5, jersey);
      px(10, 10, 5, 1, jerseyLight);
      px(11, 12, 3, 1, accent);
      // Head tucked along shoulder
      px(13, 8, 5, 4, PALETTE.outline);
      px(14, 9, 3, 3, skin);
      px(14, 9, 3, 1, hair);
      // Outstretched goalkeeper gloves reaching for the top corner!
      px(16, 10, 4, 4, '#ffffff');
      px(18, 10, 2, 1, '#5ce1e6');
      return canvas;
    }

    // Spectacular contextual BICYCLE KICK pose (inverted overhead strike!)
    if (pose === 'bicycle') {
      px(3, 4, 15, 14, PALETTE.outline);
      // Overhead kicking leg high in the air!
      px(12, 5, 4, 3, '#1a1e28');
      px(14, 5, 1, 1, '#ffd43b');
      px(10, 7, 3, 3, socks);
      px(8, 9, 4, 4, shorts);
      // Inverted torso
      px(6, 11, 6, 5, jersey);
      px(7, 12, 4, 1, accent);
      // Head upside-down on lower left
      px(4, 13, 5, 4, skin);
      px(4, 15, 5, 2, hair);
      // Arms out for acrobatic balance
      px(11, 13, 4, 2, gloveOrSkin);
      return canvas;
    }

    // Spectacular contextual DIVING HEADER pose (horizontal forward-flying head strike!)
    if (pose === 'header') {
      px(1, 9, 19, 7, PALETTE.outline);
      px(2, 11, 3, 3, '#1a1e28');
      px(5, 11, 3, 3, shorts);
      px(8, 10, 6, 5, jersey);
      px(8, 10, 6, 1, jerseyLight);
      px(9, 12, 4, 1, accent);
      // Head leading forward into the ball!
      px(14, 10, 5, 5, skin);
      px(14, 10, 4, 2, hair);
      px(17, 12, 1, 1, '#141824');
      px(11, 14, 4, 2, gloveOrSkin);
      return canvas;
    }

    // Bobbing & limb offsets per pose
    let bobY = 0;
    let legL = 0;
    let legR = 0;
    let armL = 0;
    let armR = 0;
    let celebrateArms = false;
    let kickExt = false;
    let jumpPose = false;

    if (pose === 'run0') { bobY = 0; legL = -2; legR = 2; armL = 2; armR = -2; }
    else if (pose === 'run1') { bobY = -1; legL = 0; legR = 0; armL = 0; armR = 0; }
    else if (pose === 'run2') { bobY = 0; legL = 2; legR = -2; armL = -2; armR = 2; }
    else if (pose === 'run3') { bobY = -1; legL = 0; legR = 0; armL = 0; armR = 0; }
    else if (pose === 'kick') { bobY = -1; legL = -2; legR = 4; armL = -2; armR = 1; kickExt = true; }
    else if (pose === 'jump') { bobY = -2; legL = -1; legR = 1; jumpPose = true; }
    else if (pose === 'celebrate') { bobY = -2; legL = -1; legR = 1; celebrateArms = true; }

    const y = 2 + bobY;

    // 1. Legs & Boots (with crisp dark outline)
    const lx = 7 + legL;
    const rx = 12 + legR;
    // Left leg
    px(lx - 1, y + 14, 4, 6, PALETTE.outline);
    px(lx, y + 15, 2, 2, socks);
    px(lx, y + 17, 3, 2, '#1a1e28');
    // Right leg (kicks forward cleanly in kick pose)
    if (kickExt) {
      px(rx - 1, y + 13, 5, 5, PALETTE.outline);
      px(rx, y + 14, 2, 2, socks);
      px(rx + 1, y + 14, 3, 3, '#1a1e28');
      px(rx + 2, y + 15, 1, 1, '#ffffff');
    } else {
      px(rx - 1, y + 14, 4, 6, PALETTE.outline);
      px(rx, y + 15, 2, 2, socks);
      px(rx, y + 17, 3, 2, '#1a1e28');
    }

    // 2. Shorts
    px(6, y + 11, 10, 5, PALETTE.outline);
    px(7, y + 12, 8, 3, shorts);
    px(10, y + 14, 2, 1, PALETTE.outline); // short split pixel

    // 3. Torso / Jersey (chunky 16-bit shaded chest)
    px(5, y + 6, 12, 7, PALETTE.outline);
    px(6, y + 7, 10, 5, jersey);
    px(6, y + 7, 10, 1, jerseyLight);
    px(6, y + 11, 10, 1, jerseyDark);
    // Stylish arcade diagonal / chest trim stripe
    px(6, y + 9, 10, 1, accent);

    // 4. Arms (swinging during sprint, raised high on celebrate/jump!)
    if (celebrateArms || jumpPose) {
      // Both arms thrown up in celebration / volley balance
      px(3, y + 2, 3, 6, PALETTE.outline);
      px(4, y + 3, 2, 2, gloveOrSkin);
      px(4, y + 5, 2, 2, jersey);

      px(16, y + 2, 3, 6, PALETTE.outline);
      px(16, y + 3, 2, 2, gloveOrSkin);
      px(16, y + 5, 2, 2, jersey);
    } else {
      const alY = y + 7 + Math.max(-1, Math.min(1, Math.round(armL / 2)));
      const arY = y + 7 + Math.max(-1, Math.min(1, Math.round(armR / 2)));
      px(3, alY, 3, 5, PALETTE.outline);
      px(4, alY + 1, 2, 2, jerseyDark);
      px(4, alY + 3, 2, 1, gloveOrSkin);

      px(16, arY, 3, 5, PALETTE.outline);
      px(16, arY + 1, 2, 2, jerseyLight);
      px(16, arY + 3, 2, 1, gloveOrSkin);
    }

    // 5. Chunky 16-bit Head with expressive eyes & hair style
    px(6, y, 10, 8, PALETTE.outline);
    px(7, y + 1, 8, 6, skin);
    // Hair top + style variation
    px(7, y + 1, 8, 2, hair);
    if (playerSpec.hairStyle === 1) {
      px(6, y + 1, 2, 3, hair); // classic side swept
    } else if (playerSpec.hairStyle === 2) {
      px(8, y, 6, 2, hair); // spiky arcade hair
    } else if (playerSpec.hairStyle === 3) {
      px(7, y + 1, 9, 2, hair); // fuller cut
    }
    if (hasHeadband) {
      px(7, y + 3, 8, 1, accent);
    }
    // Eyes facing right (+X)
    px(10, y + 4, 1, 2, '#141824');
    px(13, y + 4, 1, 2, '#141824');
    px(10, y + 4, 1, 1, '#ffffff');
    px(13, y + 4, 1, 1, '#ffffff');

    return canvas;
  };

  const poses = ['idle', 'run0', 'run1', 'run2', 'run3', 'kick', 'slide', 'fallen', 'dive', 'bicycle', 'header', 'jump', 'celebrate'];
  const sprites = { right: {}, left: {} };
  for (const pose of poses) {
    sprites.right[pose] = drawFrame(pose, false);
    sprites.left[pose] = drawFrame(pose, true);
  }
  return sprites;
}

export function createBallSprites() {
  const frames = [];
  const patchOffsets = [
    [[2, 2], [5, 5]],
    [[4, 2], [2, 5]],
    [[5, 3], [2, 3]],
    [[3, 5], [4, 2]],
  ];

  for (let f = 0; f < 4; f++) {
    const { canvas, ctx } = makeCanvas(9, 9);
    // Crisp dark circular pixel outline
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(2, 0, 5, 9);
    ctx.fillRect(0, 2, 9, 5);
    ctx.fillRect(1, 1, 7, 7);

    // Bright white soccer ball body
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 1, 5, 7);
    ctx.fillRect(1, 2, 7, 5);

    // Subtle shaded bottom crescent
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(2, 6, 5, 1);
    ctx.fillRect(6, 5, 1, 2);

    // Rotating dark charcoal pentagon patches
    ctx.fillStyle = '#1e2433';
    for (const [px, py] of patchOffsets[f]) {
      ctx.fillRect(px, py, 2, 2);
    }
    // Top-left specular highlight pixel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, 1, 1);

    frames.push(canvas);
  }
  return frames;
}
