let ctx = null;
let muted = localStorage.getItem('sh_muted') === '1';

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function isMuted() {
  return muted;
}

export function setMuted(m) {
  muted = m;
  localStorage.setItem('sh_muted', m ? '1' : '0');
}

function noise(duration, { freq = 3000, q = 1, gain = 0.3, type = 'bandpass', delay = 0 } = {}) {
  const c = ac();
  const len = Math.floor(c.sampleRate * duration);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(c.currentTime + delay);
}

function tone(freq, duration, { type = 'sine', gain = 0.15, delay = 0, slide } = {}) {
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  const t = c.currentTime + delay;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + duration);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + duration + 0.05);
}

const sounds = {
  deal: () => noise(0.08, { freq: 2500, q: 0.7, gain: 0.25 }),
  card: () => { noise(0.06, { freq: 3200, gain: 0.2 }); },
  chip: () => {
    tone(2600, 0.08, { gain: 0.08 }); tone(3400, 0.06, { gain: 0.05, delay: 0.03 }); noise(0.04, { freq: 6000, gain: 0.1 });
    tone(3000, 0.05, { gain: 0.05, delay: 0.42 }); tone(3900, 0.04, { gain: 0.035, delay: 0.45 }); tone(3300, 0.03, { gain: 0.025, delay: 0.55 });
  },
  heartbeat: () => { tone(62, 0.14, { gain: 0.5, slide: 40 }); tone(58, 0.16, { gain: 0.38, slide: 38, delay: 0.2 }); },
  boom: () => { tone(80, 0.9, { type: 'sine', gain: 0.45, slide: 30 }); noise(0.6, { freq: 300, q: 0.4, gain: 0.5, type: 'lowpass' }); },
  shatter: () => { noise(0.35, { freq: 5200, q: 0.6, gain: 0.35, type: 'highpass' }); [0, 0.05, 0.11, 0.18, 0.26].forEach((d, i) => tone(2800 + i * 700, 0.07, { gain: 0.04, delay: d, type: 'triangle' })); },
  check: () => { noise(0.05, { freq: 400, q: 2, gain: 0.5, type: 'lowpass' }); noise(0.05, { freq: 400, q: 2, gain: 0.4, type: 'lowpass', delay: 0.12 }); },
  fold: () => noise(0.18, { freq: 1200, q: 0.5, gain: 0.15 }),
  turn: () => { tone(880, 0.12, { gain: 0.08 }); tone(1320, 0.18, { gain: 0.08, delay: 0.1 }); },
  snipePhase: () => { tone(110, 0.9, { type: 'sawtooth', gain: 0.05, slide: 55 }); tone(220, 0.6, { type: 'triangle', gain: 0.06 }); },
  shot: () => { noise(0.5, { freq: 900, q: 0.3, gain: 0.9, type: 'lowpass' }); tone(140, 0.35, { type: 'square', gain: 0.12, slide: 40 }); noise(0.9, { freq: 2500, q: 0.5, gain: 0.08, delay: 0.08 }); },
  pass: () => tone(330, 0.15, { type: 'triangle', gain: 0.06 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.09, delay: i * 0.09 })),
  sniped: () => { tone(300, 0.6, { type: 'sawtooth', gain: 0.07, slide: 80 }); },
  tick: () => tone(1500, 0.03, { gain: 0.04 }),
};

export function buzz(pattern) {
  if (muted) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* vibration unavailable */
  }
}

export function play(name) {
  if (muted) return;
  try {
    sounds[name]?.();
  } catch {
    /* audio unavailable */
  }
}
