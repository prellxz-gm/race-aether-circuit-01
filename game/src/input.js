// Aether Circuit — input. One job: keyboard and mouse state for the game.
export function makeInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered keys, consumed once per frame
  const input = {
    keys,
    pressed,
    mouseClicked: false,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      window.addEventListener('keyup', (e) => keys.delete(e.code));
      window.addEventListener('mousedown', () => { input.mouseClicked = true; });
      window.addEventListener('blur', () => keys.clear());
    },
    // Driving state for this frame: throttle 0..1, brake 0..1, steer -1..1, boost.
    drive() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      };
    },
    consume(code) {
      if (pressed.has(code)) { pressed.delete(code); return true; }
      return false;
    },
    endFrame() {
      pressed.clear();
      input.mouseClicked = false;
    },
  };
  return input;
}
