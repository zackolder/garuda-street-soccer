// Garuda Street Soccer — Procedural crisp pixel-art textures for Three.js voxel meshes.
import * as THREE from '../vendor/three.module.min.js';

function makePixelCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function toNearestTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

// Deterministic tiny hash for repeatable pixel dither
function pxHash(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function createGrassBlockTexture(baseHex, lightHex, darkHex, seed = 1) {
  const { canvas, ctx } = makePixelCanvas(16, 16);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = pxHash(x, y, seed);
      if (r < 0.17) {
        ctx.fillStyle = lightHex;
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.85) {
        ctx.fillStyle = darkHex;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // Subtle voxel bevel border
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(15, 0, 1, 16);

  return toNearestTexture(canvas);
}

export function createDirtEdgeTexture() {
  const { canvas, ctx } = makePixelCanvas(16, 16);
  // Grass overhang on top 4px, warm chunky soil below (classic voxel block look)
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, 16, 16);

  for (let y = 3; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = pxHash(x, y, 19);
      if (r < 0.2) {
        ctx.fillStyle = '#734b2e';
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.84) {
        ctx.fillStyle = '#a3714a';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // Grass lip overhang
  ctx.fillStyle = '#5ec43d';
  ctx.fillRect(0, 0, 16, 3);
  for (let x = 0; x < 16; x++) {
    const drop = Math.floor(pxHash(x, 1, 7) * 3);
    ctx.fillStyle = x % 2 === 0 ? '#5ec43d' : '#4eaa31';
    ctx.fillRect(x, 3, 1, drop);
  }
  return toNearestTexture(canvas, 22, 1);
}

export function createBallTexture() {
  const { canvas, ctx } = makePixelCanvas(32, 16);
  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(0, 0, 32, 16);

  // Subtle off-white shading pixels
  ctx.fillStyle = '#e5e9f0';
  for (let y = 0; y < 16; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < 32; x += 4) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Bold dark charcoal voxel patches so ball spin & position pop against bright green grass
  ctx.fillStyle = '#1b1f29';
  const patches = [
    [2, 2, 5, 4], [12, 1, 5, 4], [22, 2, 5, 4],
    [7, 9, 5, 5], [17, 10, 5, 4], [27, 9, 4, 5],
  ];
  for (const [x, y, w, h] of patches) {
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#313847';
    ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), 1);
    ctx.fillStyle = '#1b1f29';
  }
  return toNearestTexture(canvas);
}

export function createJerseyTexture(jerseyHex, trimHex, number, isFront = true) {
  const { canvas, ctx } = makePixelCanvas(24, 24);
  ctx.fillStyle = jerseyHex;
  ctx.fillRect(0, 0, 24, 24);

  // Crisp voxel collar, shoulders & hem trim
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 21, 24, 3);
  ctx.fillRect(6, 0, 12, 3);

  // Subtle side pixel shading for 3D block depth
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 0, 2, 24);
  ctx.fillRect(22, 0, 2, 24);

  if (isFront) {
    ctx.fillStyle = trimHex;
    ctx.fillRect(2, 4, 20, 2);
  }

  // Bold 2x pixel number clearly readable from elevated broadcast camera
  drawPixelNumber(ctx, String(number), 12, isFront ? 8 : 6, '#ffffff', '#121620', 2);
  return toNearestTexture(canvas);
}

export function createNumberBadgeTexture(number, bgHex) {
  const { canvas, ctx } = makePixelCanvas(32, 20);
  ctx.fillStyle = '#121620';
  ctx.fillRect(2, 2, 28, 16);
  ctx.fillStyle = bgHex;
  ctx.fillRect(4, 4, 24, 12);
  drawPixelNumber(ctx, String(number), 16, 5, '#ffffff', '#121620', 2);
  return toNearestTexture(canvas);
}

const DIGIT_BITMAPS = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '7': ['111', '001', '010', '010', '010'],
  '9': ['111', '101', '111', '001', '111'],
};

function drawPixelNumber(ctx, str, cx, yTop, fg, shadow, scale = 1) {
  const charW = 3 * scale;
  const gap = 1 * scale;
  const totalW = str.length * charW + (str.length - 1) * gap;
  let ox = Math.floor(cx - totalW / 2);

  for (const ch of str) {
    const bm = DIGIT_BITMAPS[ch] || DIGIT_BITMAPS['0'];
    for (let r = 0; r < bm.length; r++) {
      for (let c = 0; c < bm[r].length; c++) {
        if (bm[r][c] === '1') {
          ctx.fillStyle = shadow;
          ctx.fillRect(ox + c * scale + 1, yTop + r * scale + 1, scale, scale);
          ctx.fillStyle = fg;
          ctx.fillRect(ox + c * scale, yTop + r * scale, scale, scale);
        }
      }
    }
    ox += charW + gap;
  }
}

export function createFaceTexture(skinHex, hairHex, headbandHex = null) {
  const { canvas, ctx } = makePixelCanvas(12, 12);
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 12, 12);

  // Hair fringe across top
  ctx.fillStyle = hairHex;
  ctx.fillRect(0, 0, 12, 3);
  ctx.fillRect(0, 3, 2, 2);
  ctx.fillRect(10, 3, 2, 2);

  if (headbandHex) {
    ctx.fillStyle = headbandHex;
    ctx.fillRect(0, 3, 12, 1);
  }

  // Crisp readable pixel eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(2, 5, 2, 2);
  ctx.fillRect(8, 5, 2, 2);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(3, 5, 1, 2);
  ctx.fillRect(8, 5, 1, 2);

  // Determined little mouth & cheek shading
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(4, 9, 4, 1);
  return toNearestTexture(canvas);
}

export function createAdBoardTexture(text, bgHex, accentHex, textHex = '#ffffff') {
  const { canvas, ctx } = makePixelCanvas(128, 20);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 20);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 128, 3);
  ctx.fillRect(0, 17, 128, 3);
  ctx.fillRect(4, 5, 4, 10);
  ctx.fillRect(120, 5, 4, 10);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 10.5);

  return toNearestTexture(canvas);
}

export function createGoalNetTexture() {
  const { canvas, ctx } = makePixelCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(0, 0, 16, 2);
  ctx.fillRect(0, 0, 2, 16);
  ctx.fillStyle = 'rgba(220, 232, 245, 0.32)';
  ctx.fillRect(8, 0, 1, 16);
  ctx.fillRect(0, 8, 16, 1);
  return toNearestTexture(canvas, 6, 3);
}

export function createStandTileTexture() {
  const { canvas, ctx } = makePixelCanvas(16, 16);
  ctx.fillStyle = '#cfc7b8';
  ctx.fillRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = pxHash(x, y, 42);
      if (r < 0.14) {
        ctx.fillStyle = '#bfb6a5';
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.88) {
        ctx.fillStyle = '#ddd6c8';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 15, 16, 1);
  return toNearestTexture(canvas, 18, 2);
}
