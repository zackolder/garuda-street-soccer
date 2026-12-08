// Garuda Street Soccer — Three.js 3D Voxel / Low-Poly Pixel Art Stadium & Crowd Renderer.
import * as THREE from '../vendor/three.module.min.js';
import { BALL, CAMERA, COLORS, PITCH, TEAMS } from './config.js';
import {
  createAdBoardTexture,
  createBallTexture,
  createDirtEdgeTexture,
  createFaceTexture,
  createGoalNetTexture,
  createGrassBlockTexture,
  createJerseyTexture,
  createNumberBadgeTexture,
  createStandTileTexture,
} from './textures.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class StadiumRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x74c6ff);
    this.scene.fog = new THREE.Fog(0xa3dcff, 78, 165);

    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, 0.5, 240);
    this.camCurrentPos = new THREE.Vector3(CAMERA.basePos.x, CAMERA.basePos.y, CAMERA.basePos.z);
    this.camCurrentLook = new THREE.Vector3(CAMERA.baseLook.x, CAMERA.baseLook.y, CAMERA.baseLook.z);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    this.raycaster = new THREE.Raycaster();
    this.playerMeshes = new Map();
    this.playerHitTargets = [];
    this.goalNets = { left: null, right: null };
    this.clouds = [];
    this.cornerFlags = [];

    // Instanced particle pool for grass dust & goal confetti
    this.maxParticles = 140;
    this.particleMesh = null;

    // Instanced pixel spectator crowd data
    this.spectators = [];
    this.crowdParts = null;

    this._dummy = new THREE.Object3D();
    this._colorTmp = new THREE.Color();

    this._setupLights();
    this._buildSkyAndSurroundings();
    this._buildVoxelPitch();
    this._buildGoals();
    this._buildPerimeterBoards();
    this._buildStadiumStands();
    this._buildPixelSpectators();
    this._buildBall();
    this._buildIndicators();
    this._buildParticlePool();

    this.resize();
  }

  resize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _setupLights() {
    // Warm sunlit daylight sky + lush grass bounce light
    const hemi = new THREE.HemisphereLight(0xfff9e8, 0x4ca638, 0.92);
    hemi.position.set(0, 45, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(COLORS.sunLight, 1.35);
    sun.position.set(26, 44, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 14;
    sun.shadow.camera.far = 105;
    sun.shadow.bias = -0.002;
    this.scene.add(sun);

    // Subtle cool rim light from opposite side for crisp voxel edge readability
    const rim = new THREE.DirectionalLight(0x9cd6ff, 0.35);
    rim.position.set(-28, 18, -22);
    this.scene.add(rim);
  }

  _buildSkyAndSurroundings() {
    // Ground apron outside the stadium (bright meadow + street courtyard blocks)
    const apronGeo = new THREE.BoxGeometry(150, 2, 120);
    const apronMat = new THREE.MeshLambertMaterial({ color: 0x52a840 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, -2.05, 0);
    apron.receiveShadow = true;
    this.scene.add(apron);

    // Warm sunlit terracotta street plaza around the stadium perimeter
    const plazaGeo = new THREE.BoxGeometry(74, 0.6, 56);
    const plazaMat = new THREE.MeshLambertMaterial({ color: 0xd9c29c });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.set(0, -1.1, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Chunky drifting voxel clouds high in the sky
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cloudConfigs = [
      [-28, 26, -34, 1.2], [-6, 29, -38, 1.4], [22, 27, -32, 1.1],
      [-36, 25, -18, 0.9], [34, 28, -20, 1.0],
    ];
    for (const [cx, cy, cz, scale] of cloudConfigs) {
      const grp = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.6, 3.4), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 2.8), cloudMat);
      b2.position.set(0.6, 1.1, 0);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 2.4), cloudMat);
      b3.position.set(-1.9, 0.5, 0.4);
      grp.add(b1, b2, b3);
      grp.scale.setScalar(scale);
      grp.position.set(cx, cy, cz);
      this.scene.add(grp);
      this.clouds.push({ mesh: grp, baseX: cx, speed: 0.4 + Math.random() * 0.45 });
    }

    // Chunky voxel trees & tropical street palms behind the stands for warm atmosphere
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7b5230 });
    const leafDark = new THREE.MeshLambertMaterial({ color: 0x3b9630 });
    const leafBright = new THREE.MeshLambertMaterial({ color: 0x5cc43f });
    const treeSpots = [
      [-32, -23], [-24, -25], [-12, -26], [12, -26], [24, -25], [32, -23],
      [-34, -10], [-34, 10], [34, -10], [34, 10],
    ];
    for (let i = 0; i < treeSpots.length; i++) {
      const [tx, tz] = treeSpots[i];
      const tree = new THREE.Group();
      const h = 4.2 + (i % 3) * 1.1;
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.95, h, 0.95), trunkMat);
      trunk.position.y = h / 2 - 0.8;
      trunk.castShadow = true;
      tree.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 3.4), leafDark);
      crown1.position.y = h + 0.1;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 2.3), leafBright);
      crown2.position.y = h + 1.5;
      crown2.castShadow = true;
      tree.add(crown1, crown2);
      tree.position.set(tx, 0, tz);
      this.scene.add(tree);
    }

    // Four chunky voxel stadium floodlight towers at the corners
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x455061 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff7cf });
    const corners = [[-27.5, -19.5], [27.5, -19.5], [-27.5, 19.5], [27.5, 19.5]];
    for (const [fx, fz] of corners) {
      const tower = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.85, 15.5, 0.85), poleMat);
      pole.position.y = 7.0;
      pole.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 1.1), poleMat);
      head.position.set(0, 14.8, 0);
      head.lookAt(-fx, 4, -fz);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.2, 0.25), lampMat);
      bulb.position.set(0, 0, 0.55);
      head.add(bulb);
      tower.add(pole, head);
      tower.position.set(fx, 0, fz);
      this.scene.add(tower);
    }
  }

  _buildVoxelPitch() {
    // Chunky alternating voxel grass blocks (mown vertical stripes + lush pixel grain)
    const grassTexLight = createGrassBlockTexture('#6ed149', '#83e35b', '#5bb83a', 3);
    const grassTexDark = createGrassBlockTexture('#5bc039', '#6ed149', '#4aa32d', 11);
    const dirtEdgeTex = createDirtEdgeTexture();

    const matLight = new THREE.MeshLambertMaterial({ map: grassTexLight });
    const matDark = new THREE.MeshLambertMaterial({ map: grassTexDark });

    const blockSize = PITCH.blockSize; // 2x2 units
    const cols = Math.ceil((PITCH.length + 6) / blockSize); // include grass verge
    const rows = Math.ceil((PITCH.width + 6) / blockSize);
    const blockGeo = new THREE.BoxGeometry(blockSize - 0.02, 1.0, blockSize - 0.02);

    const lightCoords = [];
    const darkCoords = [];
    const startX = -((cols * blockSize) / 2) + blockSize / 2;
    const startZ = -((rows * blockSize) / 2) + blockSize / 2;

    for (let c = 0; c < cols; c++) {
      const x = startX + c * blockSize;
      // Alternating pitch mowing stripes along X, subtle checkerboard edge on verge
      const isLightStripe = c % 2 === 0;
      for (let r = 0; r < rows; r++) {
        const z = startZ + r * blockSize;
        const onVerge = Math.abs(x) > PITCH.halfL || Math.abs(z) > PITCH.halfW;
        const useLight = onVerge ? ((c + r) % 2 === 0) : isLightStripe;
        // Micro height variance on verge blocks for handcrafted voxel feel
        const yOff = onVerge ? -0.04 : 0;
        if (useLight) lightCoords.push([x, -0.5 + yOff, z]);
        else darkCoords.push([x, -0.5 + yOff, z]);
      }
    }

    const instLight = new THREE.InstancedMesh(blockGeo, matLight, lightCoords.length);
    instLight.receiveShadow = true;
    lightCoords.forEach(([x, y, z], i) => {
      this._dummy.position.set(x, y, z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      instLight.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(instLight);

    const instDark = new THREE.InstancedMesh(blockGeo, matDark, darkCoords.length);
    instDark.receiveShadow = true;
    darkCoords.forEach(([x, y, z], i) => {
      this._dummy.position.set(x, y, z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      instDark.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(instDark);

    // Chunky dirt-block foundation skirt around the raised grass island
    const skirtMat = new THREE.MeshLambertMaterial({ map: dirtEdgeTex });
    const skirtGeo = new THREE.BoxGeometry(cols * blockSize + 0.1, 1.05, rows * blockSize + 0.1);
    const skirt = new THREE.Mesh(skirtGeo, [
      skirtMat, skirtMat,
      new THREE.MeshLambertMaterial({ color: 0x5bc039 }),
      new THREE.MeshLambertMaterial({ color: 0x6b472b }),
      skirtMat, skirtMat,
    ]);
    skirt.position.set(0, -0.56, 0);
    skirt.receiveShadow = true;
    this.scene.add(skirt);

    // Crisp raised white voxel pitch markings
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfbfdf7 });
    const lineY = 0.025;
    const lw = 0.24;

    const addRectLine = (x, z, w, d) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), lineMat);
      mesh.position.set(x, lineY, z);
      this.scene.add(mesh);
    };

    // Outer touchlines & goal lines
    addRectLine(0, -PITCH.halfW, PITCH.length + lw, lw);
    addRectLine(0, PITCH.halfW, PITCH.length + lw, lw);
    addRectLine(-PITCH.halfL, 0, lw, PITCH.width + lw);
    addRectLine(PITCH.halfL, 0, lw, PITCH.width + lw);

    // Halfway line
    addRectLine(0, 0, lw, PITCH.width);

    // Center circle (voxel-segmented crisp ring) & center spot
    const circlePts = 32;
    for (let i = 0; i < circlePts; i++) {
      const a0 = (i / circlePts) * Math.PI * 2;
      const a1 = ((i + 1) / circlePts) * Math.PI * 2;
      const mx = Math.cos((a0 + a1) * 0.5) * PITCH.centerRadius;
      const mz = Math.sin((a0 + a1) * 0.5) * PITCH.centerRadius;
      const segLen = (2 * Math.PI * PITCH.centerRadius) / circlePts + 0.06;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.03, lw), lineMat);
      seg.position.set(mx, lineY, mz);
      seg.rotation.y = -(a0 + a1) * 0.5 + Math.PI / 2;
      this.scene.add(seg);
    }
    addRectLine(0, 0, 0.55, 0.55);

    // Penalty boxes, 6-yard goal boxes & penalty spots
    const penD = PITCH.penaltyDepth;
    const penW = PITCH.penaltyWidth;
    for (const side of [-1, 1]) {
      const gx = side * PITCH.halfL;
      const boxEdgeX = gx - side * penD;
      addRectLine(boxEdgeX, 0, lw, penW + lw);
      addRectLine(gx - side * (penD / 2), -penW / 2, penD, lw);
      addRectLine(gx - side * (penD / 2), penW / 2, penD, lw);

      // Inner small box
      const smD = 2.6;
      const smW = 8.4;
      addRectLine(gx - side * smD, 0, lw, smW + lw);
      addRectLine(gx - side * (smD / 2), -smW / 2, smD, lw);
      addRectLine(gx - side * (smD / 2), smW / 2, smD, lw);

      // Penalty spot
      addRectLine(gx - side * 4.8, 0, 0.42, 0.42);
    }

    // Four fluttering voxel corner flags
    const flagPoleMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const flagRedMat = new THREE.MeshLambertMaterial({ color: 0xe63946 });
    const flagBlueMat = new THREE.MeshLambertMaterial({ color: 0x1e68e6 });
    const cornerPos = [
      [-PITCH.halfL, -PITCH.halfW, flagRedMat],
      [-PITCH.halfL, PITCH.halfW, flagRedMat],
      [PITCH.halfL, -PITCH.halfW, flagBlueMat],
      [PITCH.halfL, PITCH.halfW, flagBlueMat],
    ];
    for (const [cx, cz, fMat] of cornerPos) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.14), flagPoleMat);
      pole.position.set(cx, 0.92, cz);
      pole.castShadow = true;
      const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.08), fMat);
      pennant.position.set(0.38, 0.65, 0);
      pole.add(pennant);
      this.scene.add(pole);
      this.cornerFlags.push(pennant);
    }
  }

  _buildGoals() {
    const postMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const backPostMat = new THREE.MeshLambertMaterial({ color: 0xdbe2ea });
    const netTex = createGoalNetTexture();
    const netMat = new THREE.MeshLambertMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const buildOneGoal = (side) => {
      // side = -1 (left goal, Garuda defends) or +1 (right goal, Komodo defends)
      const g = new THREE.Group();
      const gx = side * PITCH.halfL;
      const h = PITCH.goalHeight;
      const hw = PITCH.goalHalfW;
      const d = PITCH.goalDepth;
      const thick = 0.28;

      // Front posts & crossbar
      const postL = new THREE.Mesh(new THREE.BoxGeometry(thick, h, thick), postMat);
      postL.position.set(0, h / 2, -hw);
      postL.castShadow = true;

      const postR = new THREE.Mesh(new THREE.BoxGeometry(thick, h, thick), postMat);
      postR.position.set(0, h / 2, hw);
      postR.castShadow = true;

      const bar = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, hw * 2 + thick), postMat);
      bar.position.set(0, h, 0);
      bar.castShadow = true;

      // Back frame supports
      const backX = side * d;
      const backL = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), backPostMat);
      backL.position.set(backX, h / 2, -hw);
      const backR = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), backPostMat);
      backR.position.set(backX, h / 2, hw);
      const topL = new THREE.Mesh(new THREE.BoxGeometry(d, 0.16, 0.16), backPostMat);
      topL.position.set(backX / 2, h, -hw);
      const topR = new THREE.Mesh(new THREE.BoxGeometry(d, 0.16, 0.16), backPostMat);
      topR.position.set(backX / 2, h, hw);
      const topBack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, hw * 2), backPostMat);
      topBack.position.set(backX, h, 0);

      // Colored team stanchion stripe on back bottom bar
      const baseMat = new THREE.MeshLambertMaterial({ color: side === -1 ? 0xd92838 : 0x1e68e6 });
      const baseBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, hw * 2), baseMat);
      baseBack.position.set(backX, 0.12, 0);

      // Net panels grouped so they can ripple on goal impact
      const netGroup = new THREE.Group();
      const backNet = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, h), netMat);
      backNet.position.set(backX, h / 2, 0);
      backNet.rotation.y = Math.PI / 2;

      const topNet = new THREE.Mesh(new THREE.PlaneGeometry(d, hw * 2), netMat);
      topNet.position.set(backX / 2, h, 0);
      topNet.rotation.x = Math.PI / 2;

      const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(d, h), netMat);
      sideNetL.position.set(backX / 2, h / 2, -hw);

      const sideNetR = new THREE.Mesh(new THREE.PlaneGeometry(d, h), netMat);
      sideNetR.position.set(backX / 2, h / 2, hw);

      netGroup.add(backNet, topNet, sideNetL, sideNetR);
      g.add(postL, postR, bar, backL, backR, topL, topR, topBack, baseBack, netGroup);
      g.position.set(gx, 0, 0);
      this.scene.add(g);

      if (side === -1) this.goalNets.left = netGroup;
      else this.goalNets.right = netGroup;
    };

    buildOneGoal(-1);
    buildOneGoal(1);
  }

  _buildPerimeterBoards() {
    // Low colorful street-soccer perimeter boards along north/south touchlines & beside goals
    const ads = [
      createAdBoardTexture('GARUDA STREET', '#c92332', '#ffd147'),
      createAdBoardTexture('STREET CUP 5v5', '#1d2d44', '#5ce1e6'),
      createAdBoardTexture('KOMODO FC', '#1857c7', '#5ce1e6'),
      createAdBoardTexture('JAKARTA ARENA', '#2b9348', '#ffd147'),
    ];
    const backMat = new THREE.MeshLambertMaterial({ color: 0x2c3440 });
    const h = PITCH.boardHeight;

    // North sideboards (facing camera)
    const segCount = 6;
    const segLen = (PITCH.length + 2) / segCount;
    for (let i = 0; i < segCount; i++) {
      const mat = new THREE.MeshLambertMaterial({ map: ads[i % ads.length] });
      const board = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.14, h, 0.35), [
        backMat, backMat, backMat, backMat, mat, mat,
      ]);
      board.position.set(-((PITCH.length + 2) / 2) + segLen * (i + 0.5), h / 2, -(PITCH.halfW + 1.35));
      board.castShadow = true;
      board.receiveShadow = true;
      this.scene.add(board);
    }

    // South sideboards (low sleek edge so camera view stays wide open)
    for (let i = 0; i < segCount; i++) {
      const mat = new THREE.MeshLambertMaterial({ map: ads[(i + 2) % ads.length] });
      const board = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.14, h * 0.65, 0.3), [
        backMat, backMat, backMat, backMat, mat, mat,
      ]);
      board.position.set(-((PITCH.length + 2) / 2) + segLen * (i + 0.5), h * 0.325, PITCH.halfW + 1.35);
      board.receiveShadow = true;
      this.scene.add(board);
    }

    // End boards flanking the left and right goals
    for (const side of [-1, 1]) {
      const ex = side * (PITCH.halfL + 1.4);
      const wingLen = (PITCH.halfW - PITCH.goalHalfW) - 0.3;
      const mat = new THREE.MeshLambertMaterial({ map: ads[side === -1 ? 0 : 2] });
      for (const zSign of [-1, 1]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, wingLen), [
          mat, mat, backMat, backMat, backMat, backMat,
        ]);
        board.position.set(ex, h / 2, zSign * (PITCH.goalHalfW + wingLen / 2 + 0.45));
        board.castShadow = true;
        this.scene.add(board);
      }
    }
  }

  _buildStadiumStands() {
    const standTex = createStandTileTexture();
    const concreteMat = new THREE.MeshLambertMaterial({ map: standTex });
    const stepMat = new THREE.MeshLambertMaterial({ color: 0xb9ae9a });
    const railRedMat = new THREE.MeshLambertMaterial({ color: 0xd92838 });
    const railBlueMat = new THREE.MeshLambertMaterial({ color: 0x1e68e6 });
    const railGoldMat = new THREE.MeshLambertMaterial({ color: 0xf0b429 });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

    // 1. NORTH GRANDSTAND (5 chunky stepped tiers + canopy roof & colorful pennants)
    const northTiers = 5;
    const northLen = PITCH.length + 7;
    for (let t = 0; t < northTiers; t++) {
      const h = 1.05 + t * 0.92;
      const depth = 1.65;
      const z = -(PITCH.halfW + 2.9 + t * 1.55);
      const step = new THREE.Mesh(new THREE.BoxGeometry(northLen, h, depth), t % 2 === 0 ? concreteMat : stepMat);
      step.position.set(0, h / 2 - 0.5, z);
      step.castShadow = true;
      step.receiveShadow = true;
      this.scene.add(step);
    }
    // Back wall & roof canopy on north stand
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(northLen + 0.6, 5.2, 0.7), concreteMat);
    backWall.position.set(0, 4.4, -(PITCH.halfW + 10.6));
    backWall.castShadow = true;
    this.scene.add(backWall);

    const northRoof = new THREE.Mesh(new THREE.BoxGeometry(northLen + 1.2, 0.55, 6.2), roofMat);
    northRoof.position.set(0, 7.6, -(PITCH.halfW + 8.3));
    northRoof.rotation.x = 0.08;
    northRoof.castShadow = true;
    this.scene.add(northRoof);

    // Colorful voxel bunting / trim strip + festive triangular pennants along roof front edge
    const trim = new THREE.Mesh(new THREE.BoxGeometry(northLen + 1.2, 0.32, 0.3), railGoldMat);
    trim.position.set(0, 7.35, -(PITCH.halfW + 5.25));
    this.scene.add(trim);

    const pennantColors = [0xe63946, 0xffd147, 0xffffff, 0x1e68e6, 0x5ce1e6];
    for (let i = 0; i < 24; i++) {
      const px = -northLen / 2 + 1.1 + i * ((northLen - 2.2) / 23);
      const pMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.52, 0.16),
        new THREE.MeshLambertMaterial({ color: pennantColors[i % pennantColors.length] }),
      );
      pMesh.position.set(px, 6.95, -(PITCH.halfW + 5.25));
      this.scene.add(pMesh);
    }

    // 2. WEST STAND (Garuda home end, 4 tiers) & EAST STAND (Komodo away end, 4 tiers)
    const endTiers = 4;
    const endLen = PITCH.width + 4.5;
    for (const side of [-1, 1]) {
      for (let t = 0; t < endTiers; t++) {
        const h = 1.0 + t * 0.9;
        const x = side * (PITCH.halfL + 4.4 + t * 1.55);
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.65, h, endLen), t % 2 === 0 ? concreteMat : stepMat);
        step.position.set(x, h / 2 - 0.5, 0);
        step.castShadow = true;
        step.receiveShadow = true;
        this.scene.add(step);
      }
      // Team-colored front barrier wall
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.9, endLen),
        side === -1 ? railRedMat : railBlueMat,
      );
      wall.position.set(side * (PITCH.halfL + 3.45), 0.35, 0);
      this.scene.add(wall);
    }

    // 3. SOUTH FOREGROUND BLEACHERS (2 low rows visible at the bottom of the camera frame — never obstructs pitch!)
    const southLen = PITCH.length + 6;
    for (let t = 0; t < 2; t++) {
      const h = 0.72 + t * 0.75;
      const z = PITCH.halfW + 2.8 + t * 1.5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(southLen, h, 1.55), t % 2 === 0 ? concreteMat : stepMat);
      step.position.set(0, h / 2 - 0.5, z);
      step.receiveShadow = true;
      this.scene.add(step);
    }
  }

  _buildPixelSpectators() {
    // Generate hundreds of lively chunky pixel spectators across all 4 stands!
    const specs = [];

    const addRow = (count, x0, x1, y, z0, z1, faceYaw, teamBias) => {
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0.5 : i / (count - 1);
        const jitterX = (Math.sin(i * 17.3 + y * 5) * 0.22);
        const jitterZ = (Math.cos(i * 11.7 + y * 3) * 0.16);
        const x = x0 + (x1 - x0) * frac + jitterX;
        const z = z0 + (z1 - z0) * frac + jitterZ;

        // Pick jersey color with home/away section flavor plus varied street crowd colors
        let shirtHex;
        const r = Math.abs(Math.sin(i * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1;
        if (teamBias === 'red' && r < 0.58) {
          shirtHex = r < 0.36 ? 0xd92838 : r < 0.48 ? 0xffd147 : 0xffffff;
        } else if (teamBias === 'blue' && r < 0.58) {
          shirtHex = r < 0.36 ? 0x1e68e6 : r < 0.48 ? 0x5ce1e6 : 0xffffff;
        } else {
          const pal = COLORS.spectatorPalette;
          shirtHex = pal[Math.floor(r * pal.length) % pal.length];
        }

        const skinHex = COLORS.skinPalette[Math.floor((r * 19) % COLORS.skinPalette.length)];
        specs.push({
          x,
          baseY: y,
          z,
          yaw: faceYaw + (r - 0.5) * 0.28,
          shirt: new THREE.Color(shirtHex),
          skin: new THREE.Color(skinHex),
          phase: r * Math.PI * 2,
          speed: 3.4 + (r * 2.4),
          teamAffinity: teamBias,
        });
      }
    };

    // North Stand (5 rows x 38 fans = 190 spectators facing +Z toward pitch)
    for (let t = 0; t < 5; t++) {
      const y = 0.55 + t * 0.92;
      const z = -(PITCH.halfW + 2.85 + t * 1.55);
      // Left half favors Garuda red, right half favors Komodo blue, mixed colorful crowd
      addRow(19, -23.5, -1.0, y, z, z, 0, 'red');
      addRow(19, 1.0, 23.5, y, z, z, 0, 'blue');
    }

    // West Stand (Garuda end: 4 rows x 22 fans = 88 spectators facing +X)
    for (let t = 0; t < 4; t++) {
      const y = 0.52 + t * 0.9;
      const x = -(PITCH.halfL + 4.35 + t * 1.55);
      addRow(22, x, x, y, -14.2, 14.2, Math.PI / 2, 'red');
    }

    // East Stand (Komodo end: 4 rows x 22 fans = 88 spectators facing -X)
    for (let t = 0; t < 4; t++) {
      const y = 0.52 + t * 0.9;
      const x = PITCH.halfL + 4.35 + t * 1.55;
      addRow(22, x, x, y, -14.2, 14.2, -Math.PI / 2, 'blue');
    }

    // South Foreground Stand (2 rows x 36 fans = 72 spectators facing -Z, clearly visible along bottom!)
    for (let t = 0; t < 2; t++) {
      const y = 0.26 + t * 0.75;
      const z = PITCH.halfW + 2.75 + t * 1.5;
      addRow(18, -22.5, -1.0, y, z, z, Math.PI, 'red');
      addRow(18, 1.0, 22.5, y, z, z, Math.PI, 'blue');
    }

    this.spectators = specs;
    const count = specs.length;

    const torsoGeo = new THREE.BoxGeometry(0.56, 0.62, 0.36);
    const headGeo = new THREE.BoxGeometry(0.44, 0.44, 0.44);
    const armGeo = new THREE.BoxGeometry(0.18, 0.52, 0.18);

    const baseMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

    const torsos = new THREE.InstancedMesh(torsoGeo, baseMat, count);
    const heads = new THREE.InstancedMesh(headGeo, baseMat, count);
    const leftArms = new THREE.InstancedMesh(armGeo, baseMat, count);
    const rightArms = new THREE.InstancedMesh(armGeo, baseMat, count);

    // Disable shadow casting on 438 tiny crowd pieces for blazing 60fps even on software WebGL
    torsos.castShadow = false;
    heads.castShadow = false;
    torsos.receiveShadow = true;

    for (let i = 0; i < count; i++) {
      torsos.setColorAt(i, specs[i].shirt);
      heads.setColorAt(i, specs[i].skin);
      leftArms.setColorAt(i, specs[i].shirt);
      rightArms.setColorAt(i, specs[i].shirt);
    }
    torsos.instanceColor.needsUpdate = true;
    heads.instanceColor.needsUpdate = true;
    leftArms.instanceColor.needsUpdate = true;
    rightArms.instanceColor.needsUpdate = true;

    this.scene.add(torsos, heads, leftArms, rightArms);
    this.crowdParts = { torsos, heads, leftArms, rightArms };
  }

  _buildBall() {
    const ballTex = createBallTexture();
    // Low-poly voxel-faceted soccer ball that spins and pops cleanly against the grass
    const ballGeo = new THREE.IcosahedronGeometry(BALL.radius, 1);
    const ballMat = new THREE.MeshLambertMaterial({ map: ballTex, flatShading: true });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Subtle glowing aura ring on power shots
    const glowGeo = new THREE.IcosahedronGeometry(BALL.radius * 1.28, 0);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffd147,
      transparent: true,
      opacity: 0,
      wireframe: true,
    });
    this.ballGlow = new THREE.Mesh(glowGeo, glowMat);
    this.ballMesh.add(this.ballGlow);

    // Crisp ground contact shadow directly below ball so loft/height reads immediately
    const shadowGeo = new THREE.CircleGeometry(BALL.radius * 1.15, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x102810,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.ballShadow.position.y = 0.035;
    this.scene.add(this.ballShadow);
  }

  _buildIndicators() {
    // Active player golden ground ring
    const ringGeo = new THREE.RingGeometry(0.76, 1.04, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.activeRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffdf4d, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    );
    this.activeRing.position.y = 0.05;
    this.scene.add(this.activeRing);

    // Overhead bobbing pixel chevron above controlled player
    const chevGeo = new THREE.ConeGeometry(0.38, 0.56, 4);
    chevGeo.rotateX(Math.PI);
    this.activeChevron = new THREE.Mesh(
      chevGeo,
      new THREE.MeshBasicMaterial({ color: 0xffdf4d }),
    );
    this.scene.add(this.activeChevron);

    // Pass-target cyan dashed-feel ring under the teammate X will pass to
    const passGeo = new THREE.RingGeometry(0.74, 0.96, 16);
    passGeo.rotateX(-Math.PI / 2);
    this.passRing = new THREE.Mesh(
      passGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.passRing.position.y = 0.045;
    this.passRing.visible = false;
    this.scene.add(this.passRing);

    // Shot charge meter ring around controlled player's feet
    const chargeGeo = new THREE.RingGeometry(1.08, 1.32, 24);
    chargeGeo.rotateX(-Math.PI / 2);
    this.chargeRing = new THREE.Mesh(
      chargeGeo,
      new THREE.MeshBasicMaterial({ color: 0xff5a36, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.chargeRing.position.y = 0.06;
    this.chargeRing.visible = false;
    this.scene.add(this.chargeRing);
  }

  _buildParticlePool() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleMesh);
  }

  syncPlayers(players) {
    if (this.playerMeshes.size === 0) {
      for (const p of players) {
        const mesh = this._createVoxelPlayerMesh(p);
        this.scene.add(mesh.root);
        this.playerMeshes.set(p.id, mesh);
        if (p.team === 'red') {
          this.playerHitTargets.push(mesh.hitBox);
        }
      }
    }
  }

  _createVoxelPlayerMesh(p) {
    const teamCfg = TEAMS[p.team];
    const isGK = p.role === 'GK';
    const jerseyHex = isGK ? teamCfg.gkJersey : teamCfg.jersey;
    const shortsHex = isGK ? teamCfg.gkShorts : teamCfg.shorts;
    const trimHex = isGK ? '#ffffff' : teamCfg.accent;

    const root = new THREE.Group();

    // Soft pixel contact shadow under feet
    const shGeo = new THREE.CircleGeometry(0.62, 12);
    shGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shGeo,
      new THREE.MeshBasicMaterial({ color: 0x0d210d, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    shadow.position.y = 0.03;
    root.add(shadow);

    const body = new THREE.Group();
    body.scale.setScalar(1.22);
    root.add(body);

    // Torso with crisp pixel jersey numbers on both front (+X) and back (-X)!
    // Player local forward is +Z (rotated to match world facing), so front is +Z, back is -Z
    const sideJerseyMat = new THREE.MeshLambertMaterial({ color: jerseyHex });
    const frontJerseyMat = new THREE.MeshLambertMaterial({
      map: createJerseyTexture(jerseyHex, trimHex, p.number, true),
    });
    const backJerseyMat = new THREE.MeshLambertMaterial({
      map: createJerseyTexture(jerseyHex, trimHex, p.number, false),
    });

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.82, 0.46),
      [sideJerseyMat, sideJerseyMat, sideJerseyMat, sideJerseyMat, frontJerseyMat, backJerseyMat],
    );
    torso.position.y = 1.18;
    torso.castShadow = true;
    body.add(torso);

    // Chunky shorts
    const shortsMat = new THREE.MeshLambertMaterial({ color: shortsHex });
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.34, 0.44), shortsMat);
    shorts.position.y = 0.66;
    shorts.castShadow = true;
    body.add(shorts);

    // Chunky voxel head with pixel face & hair
    const skinMat = new THREE.MeshLambertMaterial({ color: p.skin });
    const hairMat = new THREE.MeshLambertMaterial({ color: p.hair });
    const faceMat = new THREE.MeshLambertMaterial({
      map: createFaceTexture(p.skin, p.hair, p.number === 10 ? teamCfg.accent : null),
    });
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.62, 0.62),
      [skinMat, skinMat, hairMat, skinMat, faceMat, hairMat],
    );
    head.position.y = 1.92;
    head.castShadow = true;
    body.add(head);

    // Articulated arms (pivot at shoulder)
    const armMat = new THREE.MeshLambertMaterial({ color: jerseyHex });
    const handMat = new THREE.MeshLambertMaterial({ color: isGK ? '#f8f9fa' : p.skin });
    const makeArm = (sideSign) => {
      const pivot = new THREE.Group();
      pivot.position.set(sideSign * 0.50, 1.50, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.26), armMat);
      sleeve.position.y = -0.20;
      sleeve.castShadow = true;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), handMat);
      hand.position.y = -0.50;
      pivot.add(sleeve, hand);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    body.add(leftArm, rightArm);

    // Articulated legs (pivot at hip) with team socks & dark cleats
    const sockMat = new THREE.MeshLambertMaterial({ color: isGK ? '#222831' : teamCfg.socks });
    const bootMat = new THREE.MeshLambertMaterial({ color: 0x1b1f27 });
    const makeLeg = (sideSign) => {
      const pivot = new THREE.Group();
      pivot.position.set(sideSign * 0.20, 0.55, 0);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.28), sockMat);
      shin.position.y = -0.21;
      shin.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.38), bootMat);
      boot.position.set(0, -0.46, 0.05);
      boot.castShadow = true;
      pivot.add(shin, boot);
      return pivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    body.add(leftLeg, rightLeg);

    // Crisp tiny floating pixel number badge so kit numbers read effortlessly at broadcast height
    const badgeMat = new THREE.SpriteMaterial({
      map: createNumberBadgeTexture(p.number, isGK ? teamCfg.gkJersey : teamCfg.jersey),
      transparent: true,
      depthTest: false,
    });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 3.05, 0);
    badge.scale.set(1.05, 0.66, 1);
    root.add(badge);

    // Invisible click hitbox for clicking teammates to pass/switch
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.6, 1.5),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.y = 1.25;
    hitBox.userData.playerId = p.id;
    root.add(hitBox);

    return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitBox };
  }

  pickTeammateAtNDC(ndc, players = []) {
    if (!ndc) return null;
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.playerHitTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(this.playerHitTargets, false);
      if (hits.length > 0 && hits[0].object.userData.playerId) {
        return hits[0].object.userData.playerId;
      }
    }
    // Forgiving pitch-plane fallback: pick closest Garuda teammate within 3.2 units of click point
    const pitchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8);
    const hitPoint = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(pitchPlane, hitPoint)) {
      let bestId = null;
      let bestDist = 3.2;
      for (const p of players) {
        if (p.team !== 'red') continue;
        const d = Math.hypot(p.x - hitPoint.x, p.z - hitPoint.z);
        if (d < bestDist) {
          bestDist = d;
          bestId = p.id;
        }
      }
      return bestId;
    }
    return null;
  }

  render(world, dt) {
    this.syncPlayers(world.players);
    const t = world.matchClock;

    // 1. Update drifting voxel clouds & fluttering corner flags
    for (const c of this.clouds) {
      c.mesh.position.x = ((c.baseX + t * c.speed + 55) % 110) - 55;
    }
    for (let i = 0; i < this.cornerFlags.length; i++) {
      this.cornerFlags[i].rotation.y = Math.sin(t * 6.5 + i * 1.4) * 0.28;
    }

    // 2. Ripple goal nets on goal impact
    if (this.goalNets.left) {
      const r = world.goalNetRipple.left;
      this.goalNets.left.scale.x = 1 + Math.sin(t * 28) * r * 0.12;
    }
    if (this.goalNets.right) {
      const r = world.goalNetRipple.right;
      this.goalNets.right.scale.x = 1 + Math.sin(t * 28) * r * 0.12;
    }

    // 3. Update 10 voxel players
    let controlledPlayer = null;
    let passTargetPlayer = null;

    for (const p of world.players) {
      const rig = this.playerMeshes.get(p.id);
      if (!rig) continue;

      rig.root.position.set(p.x, 0, p.z);
      // World facing: 0 = +X, PI/2 = +Z. Mesh front is +Z, so rotateY = Math.PI/2 - facing
      rig.body.rotation.y = Math.PI / 2 - p.facing;

      const speed = Math.hypot(p.vx, p.vz);
      const stride = clamp(speed / 9.5, 0, 1.15);
      const swing = Math.sin(p.runPhase) * stride * 0.85;

      // Celebration hops if team just scored
      let hopY = Math.abs(Math.sin(p.runPhase)) * stride * 0.14;
      if (world.phase === 'goal' && p.team === world.lastScoringTeam) {
        hopY = Math.abs(Math.sin(p.runPhase)) * 0.58;
        rig.leftArm.rotation.z = -2.4;
        rig.rightArm.rotation.z = 2.4;
        rig.leftArm.rotation.x = 0;
        rig.rightArm.rotation.x = 0;
      } else {
        rig.leftArm.rotation.z = 0;
        rig.rightArm.rotation.z = 0;
        rig.leftArm.rotation.x = -swing * 0.8;
        rig.rightArm.rotation.x = swing * 0.8;
      }

      rig.body.position.y = hopY;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;

      // Crisp kick leg swing
      if (p.kickAnim > 0.01) {
        rig.rightLeg.rotation.x = -Math.sin(p.kickAnim * Math.PI) * 1.25;
      }

      if (p.id === world.controlledId) controlledPlayer = p;
      if (p.id === world.passTargetId) passTargetPlayer = p;
    }

    // 4. Update active player & pass-target indicators
    if (controlledPlayer) {
      this.activeRing.visible = true;
      this.activeRing.position.set(controlledPlayer.x, 0.05, controlledPlayer.z);
      const pulse = 1 + Math.sin(t * 7) * 0.06;
      this.activeRing.scale.set(pulse, pulse, 1);

      this.activeChevron.visible = true;
      this.activeChevron.position.set(
        controlledPlayer.x,
        3.82 + Math.sin(t * 6.5) * 0.16,
        controlledPlayer.z,
      );
      this.activeChevron.rotation.y = t * 2.6;

      if (controlledPlayer.chargeRatio > 0.02) {
        this.chargeRing.visible = true;
        this.chargeRing.position.set(controlledPlayer.x, 0.06, controlledPlayer.z);
        const s = 0.85 + controlledPlayer.chargeRatio * 0.65;
        this.chargeRing.scale.set(s, s, 1);
      } else {
        this.chargeRing.visible = false;
      }
    } else {
      this.activeRing.visible = false;
      this.activeChevron.visible = false;
      this.chargeRing.visible = false;
    }

    if (passTargetPlayer && world.phase === 'playing') {
      this.passRing.visible = true;
      this.passRing.position.set(passTargetPlayer.x, 0.045, passTargetPlayer.z);
      const ps = 0.95 + Math.sin(t * 9) * 0.08;
      this.passRing.scale.set(ps, ps, 1);
    } else {
      this.passRing.visible = false;
    }

    // 5. Update chunky pixel ball & ground shadow
    const b = world.ball;
    this.ballMesh.position.set(b.x, b.y, b.z);
    this.ballMesh.rotation.x += b.spinX * dt;
    this.ballMesh.rotation.z += b.spinZ * dt;
    this.ballGlow.material.opacity = clamp(b.powerShotGlow * 0.65, 0, 0.7);
    this.ballGlow.rotation.y += dt * 6;

    this.ballShadow.position.set(b.x, 0.035, b.z);
    const heightScale = clamp(1 - (b.y - BALL.radius) * 0.11, 0.45, 1.05);
    this.ballShadow.scale.set(heightScale, heightScale, 1);
    this.ballShadow.material.opacity = clamp(0.45 * heightScale, 0.12, 0.45);

    // 6. Animate hundreds of pixel spectators (sitting/waving, near-ball hype, goal jumping!)
    this._animateSpectators(world, t);

    // 7. Update dust & confetti voxel particles
    this._updateParticleInstances(world.particles);

    // 8. Elevated broadcast camera gently tracking the ball without ever losing the pitch
    const targetPanX = clamp(b.x * CAMERA.followX, -CAMERA.maxPanX, CAMERA.maxPanX);
    const targetPanZ = clamp(b.z * CAMERA.followZ, -CAMERA.maxPanZ, CAMERA.maxPanZ);

    const shakeAmt = world.screenShake * 0.45;
    const shakeX = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt : 0;
    const shakeY = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt : 0;

    const desiredPosX = CAMERA.basePos.x + targetPanX + shakeX;
    const desiredPosY = CAMERA.basePos.y + shakeY;
    const desiredPosZ = CAMERA.basePos.z + targetPanZ;
    const desiredLookX = CAMERA.baseLook.x + targetPanX * 0.72;
    const desiredLookZ = CAMERA.baseLook.z + targetPanZ * 0.65;

    const lerpK = Math.min(1, dt * CAMERA.lerpSpeed);
    this.camCurrentPos.x += (desiredPosX - this.camCurrentPos.x) * lerpK;
    this.camCurrentPos.y += (desiredPosY - this.camCurrentPos.y) * lerpK;
    this.camCurrentPos.z += (desiredPosZ - this.camCurrentPos.z) * lerpK;
    this.camCurrentLook.x += (desiredLookX - this.camCurrentLook.x) * lerpK;
    this.camCurrentLook.z += (desiredLookZ - this.camCurrentLook.z) * lerpK;

    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    this.renderer.render(this.scene, this.camera);
  }

  _animateSpectators(world, t) {
    if (!this.crowdParts) return;
    const { torsos, heads, leftArms, rightArms } = this.crowdParts;
    const goalBoost = world.crowdState.goalBoost;
    const fx = world.crowdState.focusX;
    const fz = world.crowdState.focusZ;
    const dummy = this._dummy;

    for (let i = 0; i < this.spectators.length; i++) {
      const s = this.spectators[i];

      // Proximity hype when the ball goes near this spectator's section of the stand
      const distToBall = Math.hypot(s.x - fx, s.z - fz);
      const nearBall = clamp(1 - (distToBall - 4.5) / 11, 0, 1);

      // Periodic stadium Mexican wave sweeping across stands during play
      const waveAngle = t * 2.2 - (s.x * 0.14 + s.z * 0.1);
      const wave = Math.max(0, Math.sin(waveAngle) - 0.72) * 3.5;

      const energy = Math.min(1.4, goalBoost * 1.35 + nearBall * 0.7 + wave * 0.45);
      const bounceFreq = goalBoost > 0.1 ? s.speed * 2.4 : s.speed * (1 + nearBall * 0.7);
      const jumpH = Math.abs(Math.sin(t * bounceFreq + s.phase)) * (0.06 + energy * 0.48);

      const y = s.baseY + jumpH;
      const cosY = Math.cos(s.yaw);
      const sinY = Math.sin(s.yaw);

      // Torso
      dummy.position.set(s.x, y + 0.34, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      torsos.setMatrixAt(i, dummy.matrix);

      // Head
      dummy.position.set(s.x, y + 0.86, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);

      // Waving pixel arms (lift high when cheering/goal/near ball/wave!)
      const armLift = clamp(energy * 1.55 + Math.sin(t * bounceFreq + s.phase) * 0.25, 0, 1.0);
      const armOffsetSide = 0.38;
      const armY = y + 0.42 + armLift * 0.34;
      const armTilt = armLift * 2.65;

      // Left arm
      dummy.position.set(s.x - cosY * armOffsetSide, armY, s.z + sinY * armOffsetSide);
      dummy.rotation.set(0, s.yaw, -armTilt);
      dummy.updateMatrix();
      leftArms.setMatrixAt(i, dummy.matrix);

      // Right arm
      dummy.position.set(s.x + cosY * armOffsetSide, armY, s.z - sinY * armOffsetSide);
      dummy.rotation.set(0, s.yaw, armTilt);
      dummy.updateMatrix();
      rightArms.setMatrixAt(i, dummy.matrix);
    }

    torsos.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    leftArms.instanceMatrix.needsUpdate = true;
    rightArms.instanceMatrix.needsUpdate = true;
  }

  _updateParticleInstances(particles) {
    if (!this.particleMesh) return;
    const dummy = this._dummy;
    const count = Math.min(particles.length, this.maxParticles);
    for (let i = 0; i < count; i++) {
      const pt = particles[i];
      const frac = clamp(pt.life / pt.maxLife, 0, 1);
      const sc = pt.size * (0.4 + frac * 0.75);
      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.rotation.set(pt.life * 6, pt.life * 4, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, dummy.matrix);
      this._colorTmp.setHex(pt.color);
      this.particleMesh.setColorAt(i, this._colorTmp);
    }
    // Hide unused slots
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = count; i < this.maxParticles; i++) {
      this.particleMesh.setMatrixAt(i, dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }
}
