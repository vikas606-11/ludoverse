let ctx: AudioContext | null = null;
export const sfxState = { muted: false };
function tone(freq: number, dur: number, type: OscillatorType = 'sine', at = 0, vol = 0.06) {
  if (sfxState.muted) return;
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
  } catch { /* audio unavailable */ }
}
export function sfx(kind: string) {
  switch (kind) {
    case 'roll': [0, 0.07, 0.14, 0.21].forEach((d, i) => tone(300 + i * 40, 0.06, 'square', d)); break;
    case 'move': tone(520, 0.1, 'triangle'); break;
    case 'ladder': [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'triangle', i * 0.09)); break;
    case 'snake': [500, 400, 300, 200].forEach((f, i) => tone(f, 0.14, 'sawtooth', i * 0.09, 0.04)); break;
    case 'power': tone(700, 0.2, 'sine'); tone(1050, 0.25, 'sine', 0.1); break;
    case 'capture': tone(180, 0.25, 'square', 0, 0.07); tone(120, 0.3, 'square', 0.12, 0.07); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'triangle', i * 0.14)); break;
    default: tone(440, 0.08);
  }
}
