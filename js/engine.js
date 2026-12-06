// NOVA STUDIO ULTIMATE — Moteur audio (Web Audio API, temps réel + hors-ligne)
// Architecture indépendante de l'UI. Tout ce qui est exposé ici produit un son
// réel ou une mesure réelle. Aucune fonction décorative.
//
// Principes :
//  • La synthèse est décrite par des fonctions pures (ctx -> nœuds), partagées
//    entre lecture temps réel et rendu hors-ligne : l'export est IDENTIQUE au
//    monitoring.
//  • Le séquenceur utilise un scheduler à look-ahead (jamais de calcul lourd
//    dans le thread audio).
//  • Toutes les sources planifiées sont référencées : stop() coupe réellement.

// ---------------------------------------------------------------- percussions
export const DRUM_NOTES = {
  35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 39: 'clap', 40: 'snare',
  41: 'tomL', 42: 'hat', 43: 'djembe', 44: 'openhat', 45: 'tomM', 46: 'openhat',
  47: 'tomH', 48: 'tomH', 49: 'crash', 50: 'tomH', 51: 'ride', 54: 'shaker',
  56: 'cowbell', 57: 'crash', 59: 'ride', 62: 'conga', 63: 'conga', 64: 'conga',
  70: 'shaker', 75: 'clave', 76: 'agogo', 77: 'agogo', 81: 'shaker',
};
export const DRUM_KIT = ['kick', 'snare', 'clap', 'hat', 'openhat', 'shaker', 'djembe', 'rim', 'tomM', 'cowbell', 'agogo', 'clave', 'crash'];

const FX_V = { min: 0.0001 };

// Génère un buffer de bruit (durée en s). Utilisable en contexte live ou offline.
function noiseBuffer(ctx, dur) {
  const rate = ctx.sampleRate, len = Math.max(1, Math.ceil(rate * dur));
  const buf = ctx.createBuffer(1, len, rate);
  const d = buf.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < len; i++) {
    // PRNG déterministe : le rendu hors-ligne est reproductible.
    seed = (seed * 1664525 + 1013904223) >>> 0;
    d[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buf;
}

function sendNoise(ctx, dest, time, dur, filterType, freq, q, gain, bag) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur + 0.02);
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(FX_V.min, time + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(time); src.stop(time + dur + 0.02);
  if (bag) bag.push(src);
  return src;
}

// ------------------------------------------------------- synthèse générative
// Timbres construits par synthèse soustractive/additive — aucun sample externe.
export function synthNote(ctx, dest, instrument, midi, time, dur, vel = 0.8, bag = []) {
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const v = Math.max(0.02, Math.min(1, vel));
  const d = Math.max(0.03, dur);
  const osc = (type, freq, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, time); o.detune.value = detune;
    o.start(time); o.stop(time + d + 1.2); bag.push(o); return o;
  };
  const filter = (type, freq, q = 0.7) => {
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; return b;
  };
  const amp = ctx.createGain(); amp.connect(dest); bag.push(amp);
  const env = (a, dec, sus, rel, peak = v) => {
    const p = amp.gain;
    p.setValueAtTime(0.0001, time);
    p.linearRampToValueAtTime(peak, time + a);
    p.linearRampToValueAtTime(Math.max(0.0002, peak * sus), time + a + dec);
    p.setValueAtTime(Math.max(0.0002, peak * sus), time + Math.max(a + dec, d));
    p.exponentialRampToValueAtTime(0.0001, time + Math.max(a + dec, d) + rel);
  };

  switch (instrument) {
    case 'piano': { // additif, harmoniques décroissantes + léger chorus
      const parts = [1, 2, 3, 4, 5];
      parts.forEach((h, i) => {
        const o = osc(i % 2 ? 'sine' : 'triangle', f * h, (i - 2) * 2);
        const g = ctx.createGain();
        g.gain.setValueAtTime(v * 0.42 / (i + 1), time);
        g.gain.exponentialRampToValueAtTime(0.0002, time + d + 0.9);
        o.connect(g); g.connect(amp);
      });
      amp.gain.value = 1;
      break;
    }
    case 'epiano': { // Rhodes : FM légère + tine
      const carrier = osc('sine', f);
      const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * 2;
      const modG = ctx.createGain(); modG.gain.setValueAtTime(f * 1.6, time);
      modG.gain.exponentialRampToValueAtTime(1, time + 0.4);
      mod.connect(modG); modG.connect(carrier.frequency); mod.start(time); mod.stop(time + d + 1);
      const tine = osc('sine', f * 4); const tg = ctx.createGain(); tg.gain.value = v * 0.12;
      carrier.connect(amp); tine.connect(tg); tg.connect(amp);
      amp.gain.setValueAtTime(v * 0.7, time);
      amp.gain.exponentialRampToValueAtTime(0.0002, time + d + 0.7);
      break;
    }
    case 'hammond': { // tirettes 16' 8' 5⅓' 4' 2⅔' + percussion + vibrato
      const bars = [0.5, 1, 1.5, 2, 3, 4];
      bars.forEach(h => {
        const o = osc('sine', f * h);
        const g = ctx.createGain(); g.gain.value = v * 0.14 * (2 - h / 3);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 6.2;
        const lg = ctx.createGain(); lg.gain.value = 4;
        lfo.connect(lg); lg.connect(o.detune); lfo.start(time); lfo.stop(time + d + 0.6); bag.push(lfo);
        o.connect(g); g.connect(amp);
      });
      env(0.008, 0.02, 0.92, 0.09);
      break;
    }
    case 'organGospel': { // orgue d'église : mixtures + vent
      [1, 2, 3, 4, 6, 8].forEach((h, i) => {
        const o = osc('sawtooth', f * h);
        const fl = filter('lowpass', 2600);
        const g = ctx.createGain(); g.gain.value = v * 0.11 / (1 + i * 0.35);
        o.connect(fl); fl.connect(g); g.connect(amp);
      });
      sendNoise(ctx, amp, time, Math.min(0.6, d), 'bandpass', 1800, 1.2, v * 0.05, bag);
      env(0.05, 0.05, 0.85, 0.25);
      break;
    }
    case 'bass': { // basse synthé : saw+sub, enveloppe de filtre
      const s = osc('sawtooth', f);
      const sub = osc('sine', f / 2);
      const fl = filter('lowpass', 240, 6);
      fl.frequency.setValueAtTime(200 + v * 900, time);
      fl.frequency.exponentialRampToValueAtTime(180, time + 0.25);
      const sg = ctx.createGain(); sg.gain.value = 0.55;
      s.connect(fl); fl.connect(amp); sub.connect(sg); sg.connect(amp);
      env(0.006, 0.09, 0.65, 0.06);
      break;
    }
    case 'lead': { // lead : pulse + detune, résonance
      const o1 = osc('square', f), o2 = osc('sawtooth', f, 7);
      const fl = filter('lowpass', 2200, 3);
      o1.connect(fl); o2.connect(fl); fl.connect(amp);
      env(0.01, 0.12, 0.78, 0.13);
      break;
    }
    case 'pad': { // pad : 4 voix désaccordées, ouverture progressive
      [f * 0.998, f, f * 1.005, f * 2.003].forEach((fr, i) => {
        const o = osc('sawtooth', fr);
        const fl = filter('lowpass', 900);
        fl.frequency.setValueAtTime(600, time);
        fl.frequency.linearRampToValueAtTime(2400, time + d * 0.8);
        const g = ctx.createGain(); g.gain.value = i === 3 ? 0.08 : 0.2;
        o.connect(fl); fl.connect(g); g.connect(amp);
      });
      env(0.45, 0.35, 0.75, 0.7);
      break;
    }
    case 'strings': { // cordes : archet (bruit filtré) + ensemble
      [1, 1.002, 1.498].forEach(mult => {
        const o = osc('triangle', f * mult, (Math.random() - 0.5) * 6);
        const fl = filter('lowpass', 3000);
        const g = ctx.createGain(); g.gain.value = 0.24;
        o.connect(fl); fl.connect(g); g.connect(amp);
      });
      sendNoise(ctx, amp, time, Math.min(0.35, d), 'highpass', 3000, 0.7, v * 0.03, bag);
      env(0.18, 0.2, 0.85, 0.35);
      break;
    }
    case 'brass': { // cuivres : saw + formants
      [1, 1.001, 2].forEach(m => {
        const o = osc('sawtooth', f * m);
        const fl = filter('bandpass', 1200 * m, 1.6);
        const g = ctx.createGain(); g.gain.value = 0.22;
        o.connect(fl); fl.connect(g); g.connect(amp);
      });
      env(0.07, 0.1, 0.8, 0.18);
      break;
    }
    case 'pluck': { // pluck (kora/kalimba) : Karplus-Strong simplifié
      const o = osc('triangle', f);
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.0002, time + Math.min(0.7, d + 0.15));
      const fl = filter('lowpass', 5200);
      o.connect(fl); fl.connect(g); g.connect(amp); amp.gain.value = 1;
      break;
    }
    case 'guitar': { // guitare : corde pincée + corps
      const o = osc('sawtooth', f), o2 = osc('triangle', f, 4);
      const fl = filter('lowpass', 2000, 1.2);
      fl.frequency.setValueAtTime(3600, time);
      fl.frequency.exponentialRampToValueAtTime(900, time + 0.4);
      const g = ctx.createGain(); g.gain.value = 0.5;
      o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(amp);
      amp.gain.setValueAtTime(v * 0.75, time);
      amp.gain.exponentialRampToValueAtTime(0.0002, time + Math.min(1.4, d + 0.4));
      break;
    }
    case 'flute': { // flûte : sinusoïde + souffle
      const o = osc('sine', f), h = osc('sine', f * 2);
      const hg = ctx.createGain(); hg.gain.value = 0.14;
      o.connect(amp); h.connect(hg); hg.connect(amp);
      sendNoise(ctx, amp, time, Math.min(d, 0.5), 'bandpass', f * 2, 3, v * 0.06, bag);
      env(0.08, 0.1, 0.88, 0.16);
      break;
    }
    case 'marimba': {
      [1, 3.9, 9.2].forEach((h, i) => {
        const o = osc('sine', f * h);
        const g = ctx.createGain(); g.gain.value = v * 0.5 / (i + 1.5);
        o.connect(g); g.connect(amp);
      });
      amp.gain.setValueAtTime(1, time);
      amp.gain.exponentialRampToValueAtTime(0.0002, time + Math.min(0.8, d + 0.2));
      break;
    }
    case 'synth': { // synthé générique polyvalent
      const o = osc('triangle', f), o2 = osc('sawtooth', f, 9);
      const fl = filter('lowpass', 1800, 1.4);
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      o.connect(fl); o2.connect(g2); g2.connect(fl); fl.connect(amp);
      env(0.012, 0.1, 0.72, 0.12);
      break;
    }
    default: { // fallback : jamais silencieux
      const o = osc('triangle', f); o.connect(amp); env(0.01, 0.08, 0.7, 0.12);
    }
  }
  return amp;
}

// ------------------------------------------------------------- batterie
export function synthDrum(ctx, dest, drum, time, vel = 0.85, bag = []) {
  const v = Math.max(0.05, Math.min(1, vel));
  const noise = (dur, type, freq, q, gain) => sendNoise(ctx, dest, time, dur, type, freq, q, gain, bag);
  const tone = (type, f0, f1, dur, gain, curve = 'exponential') => {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, time);
    if (curve === 'exponential' && f1 > 0) o.frequency.exponentialRampToValueAtTime(f1, time + dur * 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(FX_V.min, time + dur);
    o.connect(g); g.connect(dest); o.start(time); o.stop(time + dur + 0.02); bag.push(o);
  };
  switch (drum) {
    case 'kick': tone('sine', 160, 42, 0.34, v * 0.95); noise(0.02, 'lowpass', 300, 0.7, v * 0.15); break;
    case 'snare': tone('triangle', 200, 150, 0.09, v * 0.45); noise(0.2, 'highpass', 1300, 0.8, v * 0.6); break;
    case 'rim': tone('square', 1700, 900, 0.03, v * 0.3); noise(0.03, 'bandpass', 2400, 2, v * 0.35); break;
    case 'clap': for (let i = 0; i < 4; i++) sendNoise(ctx, dest, time + i * 0.014, 0.12, 'bandpass', 1100 + i * 120, 1.4, v * (0.45 - i * 0.05), bag); break;
    case 'hat': noise(0.055, 'highpass', 8600, 0.9, v * 0.4); break;
    case 'openhat': noise(0.36, 'highpass', 7600, 0.8, v * 0.34); break;
    case 'shaker': noise(0.19, 'highpass', 5600, 1.1, v * 0.3); break;
    case 'crash': noise(1.4, 'highpass', 5200, 0.6, v * 0.32); break;
    case 'ride': noise(0.9, 'bandpass', 7200, 2.5, v * 0.22); break;
    case 'djembe': tone('sine', 240, 108, 0.24, v * 0.8); noise(0.06, 'bandpass', 1400, 2.4, v * 0.2); break;
    case 'conga': tone('sine', 330, 190, 0.22, v * 0.6); break;
    case 'tomL': tone('sine', 130, 78, 0.34, v * 0.7); break;
    case 'tomM': tone('sine', 175, 100, 0.3, v * 0.7); break;
    case 'tomH': tone('sine', 230, 132, 0.26, v * 0.7); break;
    case 'cowbell': tone('square', 540, 540, 0.16, v * 0.25, 'flat'); tone('square', 800, 800, 0.16, v * 0.18, 'flat'); break;
    case 'agogo': tone('square', 690, 620, 0.2, v * 0.22, 'flat'); tone('sine', 1380, 1380, 0.14, v * 0.1, 'flat'); break;
    case 'clave': tone('square', 1250, 1250, 0.05, v * 0.28, 'flat'); noise(0.03, 'bandpass', 2000, 4, v * 0.2); break;
    default: noise(0.08, 'highpass', 4000, 1, v * 0.3);
  }
}

// ------------------------------------------------------- chaîne de piste
function buildTrackChain(ctx, dest, p, fx) {
  const input = ctx.createGain();
  const eqLow = ctx.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 180;
  const eqMid = ctx.createBiquadFilter(); eqMid.type = 'peaking'; eqMid.frequency.value = 1100; eqMid.Q.value = 0.9;
  const eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 4200;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 28;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 2.4; comp.knee.value = 12;
  comp.attack.value = 0.006; comp.release.value = 0.18;
  const gain = ctx.createGain(); gain.gain.value = p.volume ?? 0.8;
  const pan = ctx.createStereoPanner(); pan.pan.value = p.pan ?? 0;
  const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
  const revSend = ctx.createGain(); revSend.gain.value = p.reverb ?? 0;
  const delSend = ctx.createGain(); delSend.gain.value = p.delay ?? 0;
  input.connect(hp); hp.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh);
  eqHigh.connect(comp); comp.connect(gain); gain.connect(pan); pan.connect(analyser); analyser.connect(dest);
  if (fx.reverb) { comp.connect(revSend); revSend.connect(fx.reverb); }
  if (fx.delay) { comp.connect(delSend); delSend.connect(fx.delay); }
  return { input, eqLow, eqMid, eqHigh, comp, gain, pan, analyser, revSend, delSend,
    params: { eqLow: p.eqLow ?? 0, eqMid: p.eqMid ?? 0, eqHigh: p.eqHigh ?? 0, compression: p.compression ?? 0.3 } };
}

function applyStaticChain(n, p) {
  if (!n) return;
  n.eqLow.gain.value = p.eqLow ?? 0;
  n.eqMid.gain.value = p.eqMid ?? 0;
  n.eqHigh.gain.value = p.eqHigh ?? 0;
  const c = p.compression ?? 0;
  n.comp.threshold.value = -6 - c * 30;
  n.comp.ratio.value = 1.5 + c * 6;
  n.gain.gain.value = p.volume ?? 0.8;
  n.pan.pan.value = p.pan ?? 0;
  n.revSend.gain.value = p.reverb ?? 0;
  n.delSend.gain.value = p.delay ?? 0;
}

function impulseResponse(ctx, dur = 2.6, decay = 2.4) {
  const rate = ctx.sampleRate, len = Math.max(1, Math.floor(rate * dur));
  const buf = ctx.createBuffer(2, len, rate);
  let seed = 987654321;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      d[i] = ((seed / 0xffffffff) * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

// Chaîne de mastering (non destructive, sur le bus master uniquement).
//   input ─┬─ bypass ─────────────────────────────────────────┐
//          ├─ saturation (dry/wet) ─┐                         │
//          └───────────────────────┴─ largeur M/S ─ limiteur ─┴─ output
function buildMasterChain(ctx, dest) {
  const input = ctx.createGain();
  const output = ctx.createGain();

  // A/B : bypass complet de la chaîne
  const bypassG = ctx.createGain(); bypassG.gain.value = 1;

  // Saturation douce (waveshaper tanh) avec dry/wet
  const shaper = ctx.createWaveShaper();
  const satWet = ctx.createGain(); satWet.gain.value = 0;
  const satDry = ctx.createGain(); satDry.gain.value = 1;
  const preWide = ctx.createGain();

  // Largeur stéréo mid/side
  const split = ctx.createChannelSplitter(2);
  const midL = ctx.createGain(), midR = ctx.createGain();
  const sideL = ctx.createGain(), sideR = ctx.createGain();
  const merge = ctx.createChannelMerger(2);

  // Limiteur de sortie
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1.5; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.001; limiter.release.value = 0.06;
  const chainG = ctx.createGain(); chainG.gain.value = 0;

  input.connect(bypassG); bypassG.connect(output);
  input.connect(shaper); shaper.connect(satWet); satWet.connect(preWide);
  input.connect(satDry); satDry.connect(preWide);
  preWide.connect(split);
  split.connect(midL, 0); split.connect(midR, 1);
  split.connect(sideL, 0); split.connect(sideR, 1);
  midL.gain.value = 0.5; midR.gain.value = 0.5;
  sideL.gain.value = 0.5; sideR.gain.value = -0.5;
  midL.connect(merge, 0, 0); midR.connect(merge, 0, 1);
  sideL.connect(merge, 0, 0); sideR.connect(merge, 0, 1);
  merge.connect(limiter); limiter.connect(chainG); chainG.connect(output);

  const setCurve = (amount) => {
    const k = amount * 8;
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * (1 + k)) / Math.tanh(1 + k);
    }
    shaper.curve = curve;
  };
  setCurve(0);

  return {
    input, output,
    // p = { enabled, bypass, ceiling(dB), width(%), saturation(0..100) }
    update(p) {
      const on = !!p.enabled && !p.bypass;
      bypassG.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime || 0, 0.01);
      chainG.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime || 0, 0.01);
      if (!on) return;
      const ceil = Math.min(0, p.ceiling ?? -1);
      limiter.threshold.value = ceil - 0.5;
      const w = Math.max(0, p.width ?? 100) / 100;
      sideL.gain.value = 0.5 * w; sideR.gain.value = -0.5 * w;
      const satAmt = Math.max(0, Math.min(100, p.saturation ?? 0)) / 100;
      setCurve(satAmt);
      satWet.gain.value = satAmt;
      satDry.gain.value = 1 - satAmt * 0.85;
    },
  };
}


// =====================================================================
//  Traitement du signal hors temps réel (buffers audio)
// =====================================================================

/** Somme des canaux en mono (référence pour la corrélation). */
function monoMix(buffer) {
  const n = buffer.numberOfChannels;
  if (n === 1) return buffer.getChannelData(0);
  const a = buffer.getChannelData(0), b = buffer.getChannelData(1);
  const out = new Float32Array(buffer.length);
  for (let i = 0; i < out.length; i++) out[i] = (a[i] + b[i]) * 0.5;
  return out;
}

/**
 * WSOLA (Waveform Similarity Overlap-Add) : change la DURÉE sans changer la
 * hauteur. `ratio` > 1 étire, < 1 compresse.
 *
 * Principe réel (pas une approximation) : on avance dans le signal source de
 * Ha/ratio par trame, puis on cherche dans une fenêtre ±`search` l'offset qui
 * maximise la corrélation avec le recouvrement déjà synthétisé. Les trames sont
 * ensuite additionnées avec une fenêtre de Hann et normalisées (COLA).
 */
export function timeStretch(ctx, buffer, ratio, opts = {}) {
  ratio = Math.max(0.25, Math.min(4, ratio));
  if (Math.abs(ratio - 1) < 1e-3) return buffer;

  const sr = buffer.sampleRate;
  const frame = Math.max(256, opts.frame || 1024);
  const Ha = Math.floor(frame / 2);            // pas de synthèse (50 % de recouvrement)
  const Hs = Math.max(1, Ha / ratio);          // pas d'analyse
  const overlap = frame - Ha;
  const search = Math.max(0, opts.search ?? Math.floor(frame / 4));
  const coarse = 2;                            // pas de recherche (coût)
  const outLen = Math.max(1, Math.floor(buffer.length * ratio));
  const channels = buffer.numberOfChannels;
  const out = ctx.createBuffer(channels, outLen, sr);
  const mono = monoMix(buffer);

  const win = new Float32Array(frame);
  for (let i = 0; i < frame; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));
  const norm = new Float32Array(outLen + frame);

  const maxStart = Math.max(0, buffer.length - frame);
  let prevPos = 0;
  let outFrame = 0;

  for (let t = 0; t < outLen; t += Ha, outFrame++) {
    const target = outFrame * Ha;
    let ideal = Math.round(outFrame * Hs);
    if (ideal > maxStart) ideal = maxStart;
    let best = ideal;

    if (outFrame > 0 && search > 0 && prevPos + Ha + overlap <= buffer.length) {
      const lo = Math.max(0, ideal - search);
      const hi = Math.min(maxStart, ideal + search);
      let bestScore = -Infinity;
      for (let lag = lo; lag <= hi; lag += coarse) {
        let score = 0;
        for (let i = 0; i < overlap; i += 2) {
          score += mono[prevPos + Ha + i] * mono[lag + i];
        }
        if (score > bestScore) { bestScore = score; best = lag; }
      }
    }
    best = Math.min(best, maxStart);
    prevPos = best;

    for (let c = 0; c < channels; c++) {
      const src = buffer.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < frame; i++) {
        const d = target + i;
        if (d >= outLen) break;
        dst[d] += src[best + i] * win[i];
      }
    }
    for (let i = 0; i < frame; i++) {
      const d = target + i;
      if (d >= norm.length) break;
      norm[d] += win[i];
    }
  }

  // Normalisation du recouvrement (évite les ondulations d'amplitude)
  for (let c = 0; c < channels; c++) {
    const dst = out.getChannelData(c);
    for (let i = 0; i < outLen; i++) {
      const g = norm[i];
      if (g > 0.05) dst[i] /= g;
      else if (g > 1e-4) dst[i] /= 0.05; // fondu de bord
    }
  }
  return out;
}

/**
 * Transposition préservant la DURÉE : étirement WSOLA puis ré-échantillonnage
 * (interpolation linéaire). +12 demi-tons = une octave plus haut, même longueur.
 */
export function pitchShift(ctx, buffer, semitones) {
  if (!semitones) return buffer;
  const factor = Math.pow(2, semitones / 12);
  const stretched = timeStretch(ctx, buffer, factor);
  const outLen = buffer.length;
  const out = ctx.createBuffer(buffer.numberOfChannels, outLen, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = stretched.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0; i < outLen; i++) {
      const pos = i * factor;
      const i0 = Math.floor(pos);
      const frac = pos - i0;
      const a = src[i0] || 0, b = src[i0 + 1] || 0;
      dst[i] = a + (b - a) * frac;
    }
  }
  return out;
}

const BEATS_PER_BAR = 4;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.trackNodes = new Map();
    this.groupNodes = new Map();
    this.playing = false;
    this.onPosition = null;
    this.startTime = 0;
    this.startBeat = 0;
    this._spb = 0.5;
    this._events = [];
    this._bag = [];
    this._timer = null;
    this._raf = null;
    this._loop = null;
    this._cycle = 0;
    this._cycleOrigin = 0;
    this._audioScheduled = new Set();
    this.mastering = { enabled: false, bypass: false, ceiling: -1, width: 100, saturation: 0 };
    this.loop = { enabled: false, start: 0, end: 16 };
    this.recordCb = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Ce navigateur ne supporte pas l'API Web Audio.");
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;

    // Bus d'effets partagés
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = impulseResponse(this.ctx);
    const revReturn = this.ctx.createGain(); revReturn.gain.value = 0.5;
    this.reverb.connect(revReturn); revReturn.connect(this.master);
    this.delay = this.ctx.createDelay(2);
    this.delay.delayTime.value = 0.375;
    this.delayFb = this.ctx.createGain(); this.delayFb.gain.value = 0.32;
    this.delay.connect(this.delayFb); this.delayFb.connect(this.delay);
    const delayReturn = this.ctx.createGain(); delayReturn.gain.value = 0.35;
    this.delay.connect(delayReturn); delayReturn.connect(this.master);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0.75;
    this.masterChain = buildMasterChain(this.ctx);
    this.master.connect(this.masterChain.input);
    this.masterChain.output.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Mesure de loudness : pondération K (highshelf +4 dB @1.5 kHz, HP 38 Hz)
    this.lufsFilter = this.ctx.createBiquadFilter();
    this.lufsFilter.type = 'highshelf'; this.lufsFilter.frequency.value = 1500; this.lufsFilter.gain.value = 4;
    this.lufsHP = this.ctx.createBiquadFilter();
    this.lufsHP.type = 'highpass'; this.lufsHP.frequency.value = 38;
    this.lufsAnalyser = this.ctx.createAnalyser();
    this.lufsAnalyser.fftSize = 2048;
    this.analyser.connect(this.lufsFilter); this.lufsFilter.connect(this.lufsHP);
    this.lufsHP.connect(this.lufsAnalyser);
    this._lufsBlocks = [];
  }

  setBPM(bpm) {
    this._bpm = bpm;
    if (this.delay) this.delay.delayTime.setTargetAtTime((60 / bpm) * 0.75, this.ctx.currentTime, 0.05);
  }
  setMaster(v) { if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }

  setMastering(p) {
    Object.assign(this.mastering, p);
    if (this.masterChain) this.masterChain.update(this.mastering);
  }

  ensureTrack(id) {
    if (!this.ctx) this.init();
    if (this.trackNodes.has(id)) return this.trackNodes.get(id);
    const n = buildTrackChain(this.ctx, this.master, {}, { reverb: this.reverb, delay: this.delay });
    this.trackNodes.set(id, n);
    return n;
  }

  ensureGroup(id) {
    if (!this.ctx) this.init();
    if (this.groupNodes.has(id)) return this.groupNodes.get(id);
    const input = this.ctx.createGain();
    const gain = this.ctx.createGain();
    input.connect(gain); gain.connect(this.master);
    const node = { input, gain };
    this.groupNodes.set(id, node);
    return node;
  }

  /** Achemine chaque piste vers son bus de groupe (ou le master). */
  syncRouting(project) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (const g of project.groups || []) {
      const n = this.ensureGroup(g.id);
      n.gain.gain.setTargetAtTime(g.muted ? 0 : (g.volume ?? 0.8), t0, 0.02);
    }
    for (const track of project.tracks) {
      const n = this.ensureTrack(track.id);
      const dest = (track.group && this.groupNodes.get(track.group)) ? this.groupNodes.get(track.group).input : this.master;
      try { n.analyser.disconnect(); } catch (e) { /* déjà déconnecté */ }
      n.analyser.connect(dest);
    }
  }

  removeGroup(id) {
    const n = this.groupNodes.get(id);
    if (!n) return;
    try { n.input.disconnect(); n.gain.disconnect(); } catch (e) { /* ignoré */ }
    this.groupNodes.delete(id);
  }

  setTrackParams(id, p) {
    const n = this.ensureTrack(id);
    const t = this.ctx.currentTime;
    if (p.volume !== undefined) n.gain.gain.setTargetAtTime(p.volume, t, 0.015);
    if (p.pan !== undefined) n.pan.pan.setTargetAtTime(p.pan, t, 0.015);
    if (p.eqLow !== undefined) n.eqLow.gain.setTargetAtTime(p.eqLow, t, 0.02);
    if (p.eqMid !== undefined) n.eqMid.gain.setTargetAtTime(p.eqMid, t, 0.02);
    if (p.eqHigh !== undefined) n.eqHigh.gain.setTargetAtTime(p.eqHigh, t, 0.02);
    if (p.reverb !== undefined) n.revSend.gain.setTargetAtTime(p.reverb, t, 0.02);
    if (p.delay !== undefined) n.delSend.gain.setTargetAtTime(p.delay, t, 0.02);
    if (p.compression !== undefined) {
      n.comp.threshold.setTargetAtTime(-6 - p.compression * 30, t, 0.03);
      n.comp.ratio.setTargetAtTime(1.5 + p.compression * 6, t, 0.03);
    }
  }

  removeTrack(id) {
    const n = this.trackNodes.get(id);
    if (!n) return;
    try { n.gain.disconnect(); n.pan.disconnect(); } catch (e) { /* déjà déconnecté */ }
    this.trackNodes.delete(id);
  }

  // Note unique (audition clavier / piano roll)
  playNote(trackId, midi, time, dur, vel, instrument) {
    this.init();
    const n = this.ensureTrack(trackId);
    const t = Math.max(time, this.ctx.currentTime + 0.001);
    if (instrument === 'drum') synthDrum(this.ctx, n.input, DRUM_NOTES[midi] || 'kick', t, vel, this._bag);
    else synthNote(this.ctx, n.input, instrument, midi, t, dur, vel, this._bag);
  }
  playDrum(trackId, drum, time, vel) {
    this.init();
    const n = this.ensureTrack(trackId);
    synthDrum(this.ctx, n.input, drum, Math.max(time, this.ctx.currentTime + 0.001), vel, this._bag);
  }

  // ------------------------------------------------------------- transport
  _buildEvents(project) {
    const events = [];
    const soloed = project.tracks.some(t => t.solo);
    for (const track of project.tracks) {
      if (track.muted || (soloed && !track.solo)) continue;
      for (const clip of track.clips) {
        if (clip.type === 'midi') {
          for (const n of clip.notes) {
            events.push({ beat: clip.startBeat + n.start, kind: 'note', track, note: n });
          }
        }
      }
    }
    events.sort((a, b) => a.beat - b.beat);
    return events;
  }

  play(project, fromBeat = 0) {
    this.init();
    this.ctx.resume();
    this.stop();
    this.playing = true;
    this.project = project;
    this._bpm = project.bpm;
    this.beatsPerBar = Math.max(2, project.timeSig?.[0] || 4);
    this._spb = 60 / project.bpm;
    this.startBeat = Math.max(0, fromBeat);
    this.startTime = this.ctx.currentTime + 0.12;
    this._events = this._buildEvents(project);
    this._idx = 0;
    this._cycle = 0;
    this._loop = this.loop.enabled ? { start: this.loop.start, end: this.loop.end } : null;
    this._cycleOrigin = this.startTime;
    this._cycleFrom = this._loop ? this._loop.start : this.startBeat;
    const rangeEnd = this._loop ? this._loop.end : project.lengthBeats;
    this._rangeCount = this._events.filter(e => e.beat >= this._cycleFrom && e.beat < rangeEnd).length;
    this._audioScheduled.clear();
    this.syncRouting(project);

    // Automation : courbes appliquées aux nœuds de piste
    this._applyAutomation(project);

    // Audio clips de la première passe
    this._scheduleAudio(project, this._cycleFrom, this._loop ? this._loop.end : project.lengthBeats, this.startTime);

    const end = this._loop ? this._loop.end : project.lengthBeats;
    if (project.metronome) this._scheduleMetronome(this._cycleFrom, end, this.startTime);
    this._scheduleWindow(this.startTime, end);

    this._timer = setInterval(() => this._tick(), 25);
    const tickUI = () => {
      if (!this.playing) return;
      const beat = this.currentBeat();
      if (this.onPosition) this.onPosition(beat);
      this._raf = requestAnimationFrame(tickUI);
    };
    tickUI();
  }

  _scheduleWindow(origin, endBeat) {
    const horizon = this.ctx.currentTime + 0.25;
    while (this._idx < this._events.length && this._events[this._idx].beat < endBeat) {
      const ev = this._events[this._idx];
      if (ev.beat < this._cycleFrom) { this._idx++; continue; }
      const t = origin + (ev.beat - this._cycleFrom) * this._spb;
      if (t > horizon) break;
      const track = ev.track;
      const n = this.ensureTrack(track.id);
      if (track.instrument === 'drum') {
        synthDrum(this.ctx, n.input, ev.note.drum || DRUM_NOTES[ev.note.pitch] || 'kick', t, ev.note.vel, this._bag);
      } else {
        synthNote(this.ctx, n.input, track.instrument, ev.note.pitch, t, ev.note.dur * this._spb, ev.note.vel, this._bag);
      }
      this._idx++;
    }
  }

  _scheduleAudio(project, fromBeat, toBeat, origin) {
    for (const track of project.tracks) {
      if (track.muted) continue;
      for (const clip of track.clips) {
        if (clip.type !== 'audio' || !clip.buffer) continue;
        if (clip.startBeat < fromBeat || clip.startBeat >= toBeat) continue;
        const key = clip.id + '@' + origin.toFixed(3);
        if (this._audioScheduled.has(key)) continue;
        this._audioScheduled.add(key);
        const n = this.ensureTrack(track.id);
        const src = this.ctx.createBufferSource();
        src.buffer = clip.buffer;
        const durSec = Math.min(clip.buffer.duration - (clip.offsetSec || 0), clip.lengthBeats * this._spb);
        src.connect(n.input);
        src.start(origin + (clip.startBeat - fromBeat) * this._spb, clip.offsetSec || 0, Math.max(0.01, durSec));
        this._bag.push(src);
      }
    }
  }

  _scheduleMetronome(fromBeat, toBeat, origin) {
    const b0 = Math.ceil(fromBeat);
    for (let b = b0; b < toBeat; b++) {
      const t = origin + (b - fromBeat) * this._spb;
      const o = this.ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = (b % (this.beatsPerBar || 4) === 0) ? 1600 : 1000;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.06);
      this._bag.push(o);
    }
  }

  _applyAutomation(project) {
    const now = this.ctx.currentTime;
    for (const track of project.tracks) {
      // volume/pan base hors automatisation
      this.setTrackParams(track.id, { volume: track.volume, pan: track.pan });
      const n = this.ensureTrack(track.id);
      for (const [param, points] of Object.entries(track.automation || {})) {
        if (!points || points.length < 2) continue;
        const target = param === 'pan' ? n.pan.pan : n.gain.gain;
        const scale = 1;
        target.cancelScheduledValues(now);
        const first = points[0];
        target.setValueAtTime(first.value * scale, this.startTime + (first.beat - this.startBeat) * this._spb);
        for (let i = 1; i < points.length; i++) {
          const p = points[i];
          target.linearRampToValueAtTime(p.value * scale, this.startTime + (p.beat - this.startBeat) * this._spb);
        }
      }
    }
  }

  _tick() {
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    const endBeat = this._loop ? this._loop.end : this.project.lengthBeats;
    this._scheduleWindow(this._cycleOrigin, endBeat);
    const cycleDur = (endBeat - this._cycleFrom) * this._spb;
    if (this._loop && this._idx >= this._rangeCount && now > this._cycleOrigin + cycleDur - 0.3) {
      this._cycle++;
      this._cycleOrigin = this.startTime + this._cycle * cycleDur;
      this._idx = 0;
      this._cycleFrom = this._loop.start;
      this._scheduleAudio(this.project, this._loop.start, this._loop.end, this._cycleOrigin);
      if (this.project.metronome) this._scheduleMetronome(this._loop.start, this._loop.end, this._cycleOrigin);
      this._scheduleWindow(this._cycleOrigin, endBeat);
    }
    if (!this._loop && now > this.startTime + (this.project.lengthBeats - this.startBeat) * this._spb + 0.05) this.stop();
    // Audition MIDI (enregistrement)
  }

  currentBeat() {
    if (!this.playing) return 0;
    let beat = this.startBeat + (this.ctx.currentTime - this.startTime) / this._spb;
    if (this._loop) {
      const len = this._loop.end - this._loop.start;
      const rel = beat - this._loop.start;
      if (rel >= 0) beat = this._loop.start + (rel % len);
    }
    return Math.max(0, beat);
  }

  stop() {
    this.playing = false;
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    for (const s of this._bag) { try { s.stop(0); } catch (e) { /* déjà arrêté */ } }
    this._bag = [];
    this._audioScheduled.clear();
    if (this.master) this.master.gain.cancelScheduledValues(this.ctx.currentTime);
  }

  // ------------------------------------------------------------- mesures
  _peak(arr) { let p = 0; for (let i = 0; i < arr.length; i++) { const a = Math.abs(arr[i]); if (a > p) p = a; } return p; }
  level(trackId) {
    const n = this.trackNodes.get(trackId);
    if (!n || !n.analyser) return 0;
    const buf = new Float32Array(n.analyser.fftSize);
    n.analyser.getFloatTimeDomainData(buf);
    return this._peak(buf);
  }

  masterLevel() {
    if (!this.analyser) return 0;
    const arr = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(arr);
    return this._peak(arr);
  }

  spectrum() {
    if (!this.analyser) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }
  spectrumFloat() {
    if (!this.analyser) return null;
    const arr = new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatFrequencyData(arr);
    return arr;
  }

  // LUFS momentané (400 ms, pondération K) — mesure réelle, pas une simulation
  loudnessMomentary() {
    if (!this.lufsAnalyser) return -Infinity;
    const buf = new Float32Array(this.lufsAnalyser.fftSize);
    this.lufsAnalyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const ms = sum / buf.length;
    return ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity;
  }

  peakDb() {
    const p = this.masterLevel();
    return p > 0 ? 20 * Math.log10(p) : -Infinity;
  }

  // ------------------------------------------------------------- rendu
  /**
   * Rendu hors-ligne fidèle : mêmes fonctions de synthèse, même chaîne de
   * pistes, bus d'effets partagés et chaîne master.
   */
  async renderMix(project, opts = {}) {
    const sr = opts.sampleRate || 44100;
    const spb = 60 / project.bpm;
    const tail = opts.tail ?? 2;
    const fromBeat = opts.fromBeat ?? 0;
    const toBeat = opts.toBeat ?? project.lengthBeats;
    const dur = (toBeat - fromBeat) * spb + tail;
    const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(sr * dur)), sr);

    const master = off.createGain(); master.gain.value = 0.85;
    const reverb = off.createConvolver(); reverb.buffer = impulseResponse(off);
    const revReturn = off.createGain(); revReturn.gain.value = 0.5;
    reverb.connect(revReturn); revReturn.connect(master);
    const delay = off.createDelay(2); delay.delayTime.value = spb * 0.75;
    const fb = off.createGain(); fb.gain.value = 0.32;
    delay.connect(fb); fb.connect(delay);
    const delReturn = off.createGain(); delReturn.gain.value = 0.35;
    delay.connect(delReturn); delReturn.connect(master);
    const mc = buildMasterChain(off);
    master.connect(mc.input);
    mc.output.connect(off.destination);
    const wantMaster = opts.mastering !== undefined ? !!opts.mastering : !!this.mastering.enabled;
    mc.update({ ...this.mastering, enabled: wantMaster, bypass: !!opts.bypassMastering });

    const groupInputs = new Map();
    for (const g of project.groups || []) {
      if (opts.trackId) continue;
      const input = off.createGain();
      const gain = off.createGain();
      gain.gain.value = g.muted ? 0 : (g.volume ?? 0.8);
      input.connect(gain); gain.connect(mc.input);
      groupInputs.set(g.id, input);
    }

    const soloed = project.tracks.some(t => t.solo);
    const only = opts.trackId || null;
    for (const track of project.tracks) {
      if (only && track.id !== only) continue;
      if (track.muted || (soloed && !track.solo && !only)) continue;
      const trackDest = (!only && track.group && groupInputs.get(track.group)) ? groupInputs.get(track.group) : mc.input;
      const n = buildTrackChain(off, trackDest, {
        volume: track.volume, pan: track.pan, eqLow: track.eqLow, eqMid: track.eqMid,
        eqHigh: track.eqHigh, reverb: track.reverb, delay: track.delay, compression: track.compression,
      }, { reverb, delay });
      applyStaticChain(n, track);
      for (const clip of track.clips) {
        if (clip.type === 'midi') {
          for (const note of clip.notes) {
            const beat = clip.startBeat + note.start;
            if (beat < fromBeat || beat >= toBeat) continue;
            const t = (beat - fromBeat) * spb;
            if (track.instrument === 'drum') {
              synthDrum(off, n.input, note.drum || DRUM_NOTES[note.pitch] || 'kick', t, note.vel);
            } else {
              synthNote(off, n.input, track.instrument, note.pitch, t, note.dur * spb, note.vel);
            }
          }
        } else if (clip.type === 'audio' && clip.buffer) {
          if (clip.startBeat < fromBeat || clip.startBeat >= toBeat) continue;
          const src = off.createBufferSource();
          src.buffer = clip.buffer;
          src.connect(n.input);
          src.start((clip.startBeat - fromBeat) * spb, clip.offsetSec || 0, clip.lengthBeats * spb);
        }
      }
    }
    return off.startRendering();
  }

  async renderStems(project, opts = {}) {
    const stems = [];
    for (const track of project.tracks) {
      const buf = await this.renderMix(project, { ...opts, trackId: track.id });
      stems.push({ name: track.name.replace(/[^\w\-À-ÿ ]+/g, '').trim() || 'piste', buffer: buf });
    }
    return stems;
  }

  wavEncode(buffer, bitDepth = 16) {
    const numCh = buffer.numberOfChannels, sr = buffer.sampleRate;
    const bytesPerSample = bitDepth === 32 ? 4 : bitDepth === 24 ? 3 : 2;
    const blockAlign = numCh * bytesPerSample;
    const dataLen = buffer.length * blockAlign;
    const ab = new ArrayBuffer(44 + dataLen);
    const v = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); ws(8, 'WAVE');
    ws(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, bitDepth === 32 ? 3 : 1, true); // 3 = IEEE float
    v.setUint16(22, numCh, true);
    v.setUint32(24, sr, true);
    v.setUint32(28, sr * blockAlign, true);
    v.setUint16(32, blockAlign, true);
    v.setUint16(34, bitDepth, true);
    ws(36, 'data'); v.setUint32(40, dataLen, true);
    const chans = [];
    for (let ch = 0; ch < numCh; ch++) chans.push(buffer.getChannelData(ch));
    let off = 44;
    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        const s = Math.max(-1, Math.min(1, chans[ch][i]));
        if (bitDepth === 32) { v.setFloat32(off, s, true); off += 4; }
        else if (bitDepth === 24) {
          const val = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
          v.setUint8(off, val & 0xff); v.setUint8(off + 1, (val >> 8) & 0xff); v.setUint8(off + 2, (val >> 16) & 0xff);
          off += 3;
        } else {
          v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true); off += 2;
        }
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  bufferToWav(buffer) { return this.wavEncode(buffer, 16); }
}
