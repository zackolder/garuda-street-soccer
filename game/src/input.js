// Garuda Street Soccer — Keyboard, mouse teammate click, and optional touch input.

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.passQueued = false;
    this.switchQueued = false;
    this.shootHeld = false;
    this.shootReleased = false;
    this.shootChargeTime = 0;
    this.muteQueued = false;
    this.confirmQueued = false;
    this.clickNDC = null;

    this.touchMove = { x: 0, z: 0 };
    this.touchSprint = false;

    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onBlur = () => this._clearAll();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    if (canvas) {
      canvas.addEventListener('pointerdown', this._onPointerDown);
    }
  }

  _handleKeyDown(e) {
    const code = e.code;
    if ([
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'Tab',
    ].includes(code)) {
      e.preventDefault();
    }
    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (code === 'KeyX') this.passQueued = true;
      if (code === 'KeyE' || code === 'Tab' || code === 'KeyQ') this.switchQueued = true;
      if (code === 'KeyM') this.muteQueued = true;
      if (code === 'Enter') this.confirmQueued = true;
      if (code === 'Space') {
        this.shootHeld = true;
        this.shootChargeTime = 0;
        this.confirmQueued = true;
      }
    }
  }

  resetActionTriggers() {
    this.passQueued = false;
    this.switchQueued = false;
    this.shootHeld = false;
    this.shootReleased = false;
    this.shootChargeTime = 0;
    this.confirmQueued = false;
  }

  _handleKeyUp(e) {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'Space' && this.shootHeld) {
      this.shootHeld = false;
      this.shootReleased = true;
    }
  }

  _handlePointerDown(e) {
    if (e.button !== 0 || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.clickNDC = { x: nx, y: ny };
  }

  _clearAll() {
    this.keys.clear();
    this.shootHeld = false;
    this.shootReleased = false;
    this.shootChargeTime = 0;
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.touchSprint = false;
  }

  // Bind optional mobile touch buttons if present in DOM
  bindTouchControls(elMap) {
    if (!elMap) return;
    const bindDir = (el, dx, dz) => {
      if (!el) return;
      const start = (e) => { e.preventDefault(); this.touchMove.x = dx; this.touchMove.z = dz; };
      const end = (e) => { e.preventDefault(); this.touchMove.x = 0; this.touchMove.z = 0; };
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointerleave', end);
      el.addEventListener('pointercancel', end);
    };
    bindDir(elMap.up, 0, -1);
    bindDir(elMap.down, 0, 1);
    bindDir(elMap.left, -1, 0);
    bindDir(elMap.right, 1, 0);

    if (elMap.pass) {
      elMap.pass.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.passQueued = true;
      });
    }
    if (elMap.shoot) {
      elMap.shoot.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.shootHeld = true;
        this.shootChargeTime = 0;
      });
      const releaseShoot = (e) => {
        e.preventDefault();
        if (this.shootHeld) {
          this.shootHeld = false;
          this.shootReleased = true;
        }
      };
      elMap.shoot.addEventListener('pointerup', releaseShoot);
      elMap.shoot.addEventListener('pointercancel', releaseShoot);
    }
    if (elMap.sprint) {
      elMap.sprint.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touchSprint = true; });
      const endSprint = (e) => { e.preventDefault(); this.touchSprint = false; };
      elMap.sprint.addEventListener('pointerup', endSprint);
      elMap.sprint.addEventListener('pointercancel', endSprint);
    }
  }

  sample(dt) {
    let mx = this.touchMove.x;
    let mz = this.touchMove.z;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    if (this.shootHeld) {
      this.shootChargeTime += dt;
    }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;

    const state = {
      moveX: mx,
      moveZ: mz,
      sprint,
      pass: this.passQueued,
      switchPlayer: this.switchQueued,
      shootHeld: this.shootHeld,
      shootReleased: this.shootReleased,
      shootChargeTime: this.shootChargeTime,
      mute: this.muteQueued,
      confirm: this.confirmQueued,
      clickNDC: this.clickNDC,
    };

    // Consume one-shot triggers
    this.passQueued = false;
    this.switchQueued = false;
    this.shootReleased = false;
    this.muteQueued = false;
    this.confirmQueued = false;
    this.clickNDC = null;
    if (!this.shootHeld) {
      this.shootChargeTime = 0;
    }

    return state;
  }
}
