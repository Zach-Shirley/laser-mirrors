// All sound is synthesised with Web Audio: no audio files. A slow glassy ambient loop plus short effects.
let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'laser-mirrors';
const read = (k: string) => { try { return localStorage.getItem(`${KEY}.${k}`); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(`${KEY}.${k}`, v); } catch { /* storage blocked */ } };
const prefs = { music: read('music') !== '0', sfx: read('sfx') !== '0' };
const MUSIC_VOL = 0.22;
let timer = 0;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(comp);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.7 : 0; sfxBus.connect(master);
  const sv = ctx.createGain(); sv.gain.value = 0.3; sfxBus.connect(sv).connect(verb);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) { prefs.music = on; write('music', on ? '1' : '0'); if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1); }
export function setSfx(on: boolean) { prefs.sfx = on; write('sfx', on ? '1' : '0'); if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.05); }

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, v: number, d: number, type: OscillatorType = 'sine', f2?: number, a = 0.005) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.05);
}

// slow chords, a soft bell arpeggio over them
const CHORDS = [[57, 64, 69, 72], [53, 60, 65, 69], [55, 62, 67, 71], [52, 59, 64, 67]];
let bar = 0;
function startMusic() {
  const step = () => {
    if (!ctx) return;
    const t = ctx.currentTime + 0.05, ch = CHORDS[bar % CHORDS.length];
    for (const n of ch) tone(musicBus, t, mtof(n - 12), 0.05, 7.5, 'triangle', undefined, 1.8);
    tone(musicBus, t, mtof(ch[0] - 24), 0.07, 7.5, 'sine', undefined, 1.5);
    for (let i = 0; i < 6; i++) if (Math.random() < 0.6) tone(musicBus, t + 0.6 + i * 1.1, mtof(ch[i % 4] + 12 + (i > 3 ? 12 : 0)), 0.025, 2.2, 'sine');
    bar++;
  };
  step();
  timer = window.setInterval(step, 8000);
}

export type Sfx = 'place' | 'turn' | 'remove' | 'lit' | 'unlit' | 'win' | 'bad' | 'undo' | 'click' | 'hint' | 'star';
export function sfx(kind: Sfx, n = 0) {
  if (!ctx || !prefs.sfx) return;
  const t = ctx.currentTime + 0.005, b = sfxBus;
  switch (kind) {
    case 'place': tone(b, t, 1200, 0.08, 0.08, 'triangle', 700); tone(b, t, 2400, 0.03, 0.05); break;
    case 'turn': tone(b, t, 900, 0.07, 0.07, 'triangle', 1300); break;
    case 'remove': tone(b, t, 700, 0.06, 0.1, 'triangle', 350); break;
    case 'lit': { const m = [76, 79, 83, 86, 88][n % 5]; tone(b, t, mtof(m), 0.09, 0.9); tone(b, t, mtof(m + 12), 0.03, 0.6); break; }
    case 'unlit': tone(b, t, mtof(64), 0.04, 0.25, 'sine', mtof(58)); break;
    case 'bad': tone(b, t, 180, 0.08, 0.3, 'sawtooth', 120); break;
    case 'undo': tone(b, t, 600, 0.05, 0.08, 'sine', 400); break;
    case 'click': tone(b, t, mtof(84), 0.04, 0.08); break;
    case 'hint': tone(b, t, mtof(81), 0.05, 0.4); tone(b, t + 0.08, mtof(88), 0.04, 0.5); break;
    case 'star': tone(b, t, mtof(91), 0.07, 0.6); tone(b, t, mtof(96), 0.03, 0.4); break;
    case 'win': [0, 4, 7, 12, 16].forEach((d, i) => tone(b, t + i * 0.08, mtof(72 + d), 0.07, 1.2)); break;
  }
}
