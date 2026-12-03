// Midnight Asphalt — keyboard, touch and mouse input.
// One job: read the player's controls and hand the race a single
// {steer, throttle, brake, handbrake} object each frame.

export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    touch: { left: false, right: false, gas: false, brake: false, drift: false },
    paused: false,
    onPause: null,
    onMute: null,
    onRestart: null,
    onAnyKey: null,

    // Current driving input, -1..1 steer, 0..1 pedals.
    read() {
      const k = this.keys;
      const t = this.touch;
      let steer = 0;
      if (k.has('ArrowLeft') || k.has('KeyA') || t.left) steer -= 1;
      if (k.has('ArrowRight') || k.has('KeyD') || t.right) steer += 1;
      const throttle = k.has('ArrowUp') || k.has('KeyW') || t.gas ? 1 : 0;
      const brake = k.has('ArrowDown') || k.has('KeyS') || t.brake ? 1 : 0;
      const handbrake = k.has('Space') || t.drift;
      return { steer, throttle, brake, handbrake };
    },

    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.repeat) return;
        this.keys.add(e.code);
        if (this.onAnyKey) this.onAnyKey();
        if (e.code === 'Escape' && this.onPause) this.onPause();
        if (e.code === 'KeyM' && this.onMute) this.onMute();
        if (e.code === 'KeyR' && this.onRestart) this.onRestart();
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
      this.buildTouchControls();
    },

    buildTouchControls() {
      if (!('ontouchstart' in window) && navigator.maxTouchPoints === 0) return;
      const bar = document.createElement('div');
      bar.id = 'touch-controls';
      bar.style.cssText = [
        'position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-between',
        'padding:0 14px 16px;z-index:5;pointer-events:none',
      ].join(';');
      const group = (buttons) => {
        const g = document.createElement('div');
        g.style.cssText = 'display:flex;gap:10px;pointer-events:auto';
        buttons.forEach(([label, key]) => {
          const b = document.createElement('button');
          b.textContent = label;
          b.style.cssText = [
            'width:64px;height:64px;border-radius:50%;border:1px solid rgba(255,255,255,0.35)',
            'background:rgba(10,12,16,0.6);color:#f2f0e8;font-size:22px;font-weight:700',
            'touch-action:none;user-select:none;-webkit-user-select:none',
          ].join(';');
          const on = (e) => {
            e.preventDefault();
            this.touch[key] = true;
            if (this.onAnyKey) this.onAnyKey();
          };
          const off = (e) => {
            e.preventDefault();
            this.touch[key] = false;
          };
          b.addEventListener('pointerdown', on);
          b.addEventListener('pointerup', off);
          b.addEventListener('pointerleave', off);
          b.addEventListener('pointercancel', off);
          g.appendChild(b);
        });
        return g;
      };
      bar.appendChild(group([['◀', 'left'], ['▶', 'right']]));
      bar.appendChild(group([['DRIFT', 'drift'], ['BRAKE', 'brake'], ['GAS', 'gas']]));
      document.body.appendChild(bar);
    },
  };
  return input;
}
