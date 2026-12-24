// input-and-sound.js — keyboard, mouse pin, and small WebAudio chimes
// (no audio files: every sound is synthesized, so the game stays offline).

export function makeInput(canvas, onPin) {
  const input = {
    left: false, right: false, up: false, down: false,
    sprint: false, mountPressed: false, mutePressed: false,
  };
  const keys = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  };
  addEventListener('keydown', (e) => {
    if (keys[e.code]) { input[keys[e.code]] = true; e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = true;
    if (e.code === 'KeyE' && !e.repeat) input.mountPressed = true;
    if (e.code === 'KeyM' && !e.repeat) input.mutePressed = true;
  });
  addEventListener('keyup', (e) => {
    if (keys[e.code]) input[keys[e.code]] = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = false;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    onPin((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
  });
  return input;
}

let audioCtx = null;
let muted = false;
export function toggleMute() { muted = !muted; return muted; }

// A two-note post-office chime on delivery; a soft splash-chime for pools.
export function chime(kind) {
  if (muted) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === 'deliver' ? [659, 988] : kind === 'pool' ? [880, 1318] : [440];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      const start = audioCtx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(start); osc.stop(start + 0.55);
    });
  } catch { /* sound is decoration; never break the game for it */ }
}
