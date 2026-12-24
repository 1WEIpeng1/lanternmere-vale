// Lanternmere sound: everything synthesized with WebAudio — chimes, the
// snow bell, water, wind and a slow festival pad. No audio files at all.

let ctx = null;
let master = null;
let muted = false;
let padTimer = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startWind();
  } catch { ctx = null; }
}
export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}
function noiseBurst(dur, freq, gain = 0.1, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t);
}
function startWind() {
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; data[i] = last * 3; }
  const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.05;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start();
}

// One cue per engine event name.
export function playCue(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'shard': tone(1180, 0.35, 'sine', 0.14); tone(1770, 0.4, 'sine', 0.1, 0.07); break;
    case 'berry': tone(660, 0.16, 'triangle', 0.16, 0, 880); break;
    case 'lantern': tone(990, 0.3, 'sine', 0.07); break;
    case 'talk': tone(520, 0.09, 'triangle', 0.1); break;
    case 'mount': noiseBurst(0.18, 700, 0.08); tone(330, 0.2, 'triangle', 0.1, 0.05, 440); break;
    case 'dismount': noiseBurst(0.14, 500, 0.08); break;
    case 'quest': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, i * 0.11)); break;
    case 'bell':
      [392, 587, 784, 1175].forEach((f, i) => tone(f, 2.6, 'sine', 0.16 - i * 0.03));
      break;
    case 'win':
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, 'triangle', 0.15, i * 0.16));
      noiseBurst(0.5, 2400, 0.05, 0.4);
      break;
    default: break;
  }
}

// Gentle two-chord pad under exploration, called once a frame.
export function ambientTick(dt, night) {
  if (!ctx || muted) return;
  padTimer -= dt;
  if (padTimer > 0) return;
  padTimer = 6;
  const chords = night ? [[220, 262, 330], [196, 247, 294]] : [[262, 330, 392], [220, 262, 330]];
  const chord = chords[Math.floor(Math.random() * chords.length)];
  chord.forEach((f) => tone(f, 5.5, 'sine', 0.028));
  if (!night && Math.random() < 0.6) { // a distant bird
    const base = 2100 + Math.random() * 700;
    tone(base, 0.12, 'sine', 0.03, 0.3, base * 1.25);
    tone(base * 1.1, 0.1, 'sine', 0.025, 0.5, base * 0.9);
  }
}
