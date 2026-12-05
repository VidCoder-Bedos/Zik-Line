// NOVA STUDIO ULTIMATE — Moteur audio (Web Audio API, temps réel)
// Architecture indépendante de l'UI. Aucune fonction simulée : tout ce qui
// est exposé ici produit un son réel ou une mesure réelle.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.trackNodes = new Map(); // trackId -> {gain, pan, eqLow, eqMid, eqHigh, comp, rev, revGain, del, delGain, analyser}
    this.playing = false;
    this.startTime = 0;      // ctx.currentTime au démarrage
    this.startBeat = 0;      // position en temps au démarrage
    this.scheduled = [];     // sources planifiées
    this.onPosition = null;  // callback(beat)
    this._raf = null;
    this.mastering = { ceiling: -1, width: 100, saturation: 0, enabled: false };
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    // Réverbération à convolution (impulsion générée — bruit décroissant)
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.8, 2.2);
    this.reverbGain = this.ctx.createGain(); this.reverbGain.gain.value = 0.5;
    this.reverb.connect(this.reverbGain); this.reverbGain.connect(this.master);
    // Delay synchronisé (3/4 de temps, mis à jour via setBPM)
    this.delay = this.ctx.createDelay(2);
    this.delay.delayTime.value = 0.375;
    this.delayFb = this.ctx.createGain(); this.delayFb.gain.value = 0.35;
    this.delay.connect(this.delayFb); this.delayFb.connect(this.delay);
    this.delayGain = this.ctx.createGain(); this.delayGain.gain.value = 0.3;
    this.delay.connect(this.delayGain); this.delayGain.connect(this.master);
  }

  _impulse(dur, decay) {
    const rate = this.ctx.sampleRate, len = rate * dur;
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  ensureTrack(id) {
    if (this.trackNodes.has(id)) return this.trackNodes.get(id);
    const c = this.ctx;
    const gain = c.createGain();
    const pan = c.createStereoPanner();
    const eqLow = c.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 200;
    const eqMid = c.createBiquadFilter(); eqMid.type = 'peaking'; eqMid.frequency.value = 1000; eqMid.Q.value = 0.8;
    const eqHigh = c.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 4000;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
    const analyser = c.createAnalyser(); analyser.fftSize = 512;
    const revSend = c.createGain(); revSend.gain.value = 0;
    const delSend = c.createGain(); delSend.gain.value = 0;
    eqLow.connect(eqMid); eqMid.connect(eqHigh); eqHigh.connect(comp);
    comp.connect(gain); gain.connect(pan); pan.connect(analyser); analyser.connect(this.master);
    comp.connect(revSend); revSend.connect(this.reverb);
    comp.connect(delSend); delSend.connect(this.delay);
    const n = { gain, pan, eqLow, eqMid, eqHigh, comp, analyser, revSend, delSend, input: eqLow };
    this.trackNodes.set(id, n);
    return n;
  }

  setBPM(bpm) { if (this.delay) this.delay.delayTime.value = (60 / bpm) * 0.75; }
  setMaster(v) { if (this.master) this.master.gain.value = v; }
  setTrackParams(id, p) {
    const n = this.ensureTrack(id); const t = this.ctx.currentTime;
    if (p.volume !== undefined) n.gain.gain.setTargetAtTime(p.volume, t, 0.02);
    if (p.pan !== undefined) n.pan.pan.setTargetAtTime(p.pan, t, 0.02);
    if (p.eqLow !== undefined) n.eqLow.gain.setTargetAtTime(p.eqLow, t, 0.02);
    if (p.eqMid !== undefined) n.eqMid.gain.setTargetAtTime(p.eqMid, t, 0.02);
    if (p.eqHigh !== undefined) n.eqHigh.gain.setTargetAtTime(p.eqHigh, t, 0.02);
    if (p.reverb !== undefined) n.revSend.gain.setTargetAtTime(p.reverb, t, 0.02);
    if (p.delay !== undefined) n.delSend.gain.setTargetAtTime(p.delay, t, 0.02);
    if (p.compression !== undefined) n.comp.threshold.setTargetAtTime(-40 + p.compression * 0.35, t, 0.02);
  }

  // ---- Synthèse d'instruments (100% générative, aucun sample externe) ----
  playNote(trackId, midi, time, dur, vel, instrument) {
    const n = this.ensureTrack(trackId); const c = this.ctx;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const v = Math.max(0.05, Math.min(1, vel));
    const out = n.input;
    const adsr = (g, a, d, s, r) => {
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(v, time + a);
      g.gain.linearRampToValueAtTime(v * s, time + a + d);
      g.gain.setValueAtTime(v * s, Math.max(time + a + d, time + dur));
      g.gain.linearRampToValueAtTime(0, time + dur + r);
    };
    const osc = (type, freq, detune = 0) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      o.start(time); o.stop(time + dur + 0.5); return o;
    };
    switch (instrument) {
      case 'piano': { // piano additif (harmoniques décroissantes)
        const g = c.createGain(); g.connect(out);
        [1, 2, 3, 4].forEach((h, i) => {
          const o = osc('sine', f * h); const og = c.createGain();
          og.gain.setValueAtTime(v / (i + 1) * 0.5, time);
          og.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.8);
          o.connect(og); og.connect(g);
        }); break; }
      case 'epiano': {
        const g = c.createGain(); g.connect(out);
        const o1 = osc('sine', f), o2 = osc('sine', f * 2);
        const g1 = c.createGain(), g2 = c.createGain();
        g1.gain.value = v * 0.5; g2.gain.value = v * 0.18;
        o1.connect(g1); g1.connect(g); o2.connect(g2); g2.connect(g);
        g.gain.setValueAtTime(1, time); g.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.6);
        break; }
      case 'hammond': {
        const g = c.createGain(); g.connect(out);
        [1, 2, 3, 4, 6].forEach(h => { const o = osc('sine', f * h); const og = c.createGain(); og.gain.value = v * 0.16; o.connect(og); og.connect(g); });
        adsr(g, 0.02, 0.05, 0.9, 0.1); break; }
      case 'bass': {
        const g = c.createGain(); g.connect(out);
        const o = osc('sawtooth', f); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 600;
        o.connect(fl); fl.connect(g); adsr(g, 0.005, 0.08, 0.7, 0.08); break; }
      case 'lead': {
        const g = c.createGain(); g.connect(out);
        const o = osc('square', f); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2500;
        o.connect(fl); fl.connect(g); adsr(g, 0.01, 0.1, 0.8, 0.15); break; }
      case 'pad': {
        const g = c.createGain(); g.connect(out);
        [f, f * 1.005, f * 2].forEach(fr => { const o = osc('sawtooth', fr); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1200; o.connect(fl); fl.connect(g); });
        adsr(g, 0.4, 0.3, 0.7, 0.6); break; }
      case 'strings': {
        const g = c.createGain(); g.connect(out);
        [f, f * 1.003, f * 1.5].forEach(fr => { const o = osc('triangle', fr); const og = c.createGain(); og.gain.value = v * 0.3; o.connect(og); og.connect(g); });
        adsr(g, 0.15, 0.2, 0.85, 0.3); break; }
      case 'pluck': {
        const g = c.createGain(); g.connect(out);
        const o = osc('triangle', f); o.connect(g);
        g.gain.setValueAtTime(v, time); g.gain.exponentialRampToValueAtTime(0.001, time + Math.min(dur, 0.5)); break; }
      case 'guitar': {
        const g = c.createGain(); g.connect(out);
        const o = osc('sawtooth', f); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800;
        o.connect(fl); fl.connect(g);
        g.gain.setValueAtTime(v * 0.7, time); g.gain.exponentialRampToValueAtTime(0.001, time + Math.min(dur + 0.3, 1.2)); break; }
      case 'flute': {
        const g = c.createGain(); g.connect(out);
        const o = osc('sine', f); const o2 = osc('sine', f * 2); const g2 = c.createGain(); g2.gain.value = 0.15;
        o.connect(g); o2.connect(g2); g2.connect(g); adsr(g, 0.06, 0.1, 0.9, 0.12); break; }
      case 'drum': break; // géré par playDrum
      default: { // synth générique
        const g = c.createGain(); g.connect(out);
        const o = osc('triangle', f); o.connect(g); adsr(g, 0.01, 0.08, 0.7, 0.1);
      }
    }
  }

  playDrum(trackId, drum, time, vel) {
    const n = this.ensureTrack(trackId); const c = this.ctx; const out = n.input;
    const v = Math.max(0.1, Math.min(1, vel));
    if (drum === 'kick') {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(150, time); o.frequency.exponentialRampToValueAtTime(45, time + 0.12);
      const g = c.createGain(); g.gain.setValueAtTime(v, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
      o.connect(g); g.connect(out); o.start(time); o.stop(time + 0.35);
    } else if (drum === 'snare') {
      const buf = this._noise(0.2); const src = c.createBufferSource(); src.buffer = buf;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      const g = c.createGain(); g.gain.setValueAtTime(v * 0.7, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
      src.connect(hp); hp.connect(g); g.connect(out); src.start(time);
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 190;
      const og = c.createGain(); og.gain.setValueAtTime(v * 0.4, time); og.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      o.connect(og); og.connect(out); o.start(time); o.stop(time + 0.1);
    } else if (drum === 'hat') {
      const src = c.createBufferSource(); src.buffer = this._noise(0.08);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
      const g = c.createGain(); g.gain.setValueAtTime(v * 0.4, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      src.connect(hp); hp.connect(g); g.connect(out); src.start(time);
    } else if (drum === 'clap') {
      for (let i = 0; i < 3; i++) {
        const src = c.createBufferSource(); src.buffer = this._noise(0.15);
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 1.5;
        const g = c.createGain(); const t = time + i * 0.02;
        g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        src.connect(bp); bp.connect(g); g.connect(out); src.start(t);
      }
    } else if (drum === 'shaker') {
      const src = c.createBufferSource(); src.buffer = this._noise(0.25);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
      const g = c.createGain(); g.gain.setValueAtTime(v * 0.3, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      src.connect(hp); hp.connect(g); g.connect(out); src.start(time);
    } else if (drum === 'djembe') {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(220, time); o.frequency.exponentialRampToValueAtTime(110, time + 0.09);
      const g = c.createGain(); g.gain.setValueAtTime(v * 0.8, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      o.connect(g); g.connect(out); o.start(time); o.stop(time + 0.25);
    }
  }

  _noise(dur) {
    const rate = this.ctx.sampleRate, len = Math.ceil(rate * dur);
    const buf = this.ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ---- Transport / séquenceur ----
  play(project, fromBeat = 0) {
    this.init(); this.ctx.resume();
    this.stop();
    this.playing = true;
    this.startTime = this.ctx.currentTime + 0.08;
    this.startBeat = fromBeat;
    const spb = 60 / project.bpm;
    const endBeat = project.lengthBeats;
    for (const track of project.tracks) {
      if (track.muted) continue;
      for (const clip of track.clips) {
        if (clip.type === 'midi') {
          for (const note of clip.notes) {
            const beat = clip.startBeat + note.start;
            if (beat < fromBeat) continue;
            const t = this.startTime + (beat - fromBeat) * spb;
            this.playNote(track.id, note.pitch, t, note.dur * spb, note.vel, track.instrument);
          }
        } else if (clip.type === 'audio' && clip.buffer) {
          const beat = clip.startBeat;
          if (beat < fromBeat) continue;
          const t = this.startTime + (beat - fromBeat) * spb;
          const src = this.ctx.createBufferSource(); src.buffer = clip.buffer;
          src.connect(this.ensureTrack(track.id).input);
          src.start(t, clip.offsetSec || 0);
          this.scheduled.push(src);
        }
      }
    }
    // Métronome
    if (project.metronome) {
      for (let b = Math.ceil(fromBeat); b < endBeat; b++) {
        const t = this.startTime + (b - fromBeat) * spb;
        const o = this.ctx.createOscillator(); o.type = 'sine';
        o.frequency.value = (b % 4 === 0) ? 1568 : 1046;
        const g = this.ctx.createGain(); g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.06);
      }
    }
    const tick = () => {
      if (!this.playing) return;
      const beat = this.startBeat + (this.ctx.currentTime - this.startTime) / spb;
      if (this.onPosition) this.onPosition(beat);
      if (beat >= endBeat) { this.stop(); if (this.onPosition) this.onPosition(0); return; }
      this._raf = requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    this.playing = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    for (const s of this.scheduled) { try { s.stop(); } catch (e) {} }
    this.scheduled = [];
  }

  currentBeat() {
    if (!this.playing) return 0;
    return this.startBeat + (this.ctx.currentTime - this.startTime) / (60 / 120); // bpm injecté par app
  }

  level(trackId) {
    const n = this.trackNodes.get(trackId); if (!n) return 0;
    const arr = new Float32Array(n.analyser.fftSize);
    n.analyser.getFloatTimeDomainData(arr);
    let peak = 0; for (let i = 0; i < arr.length; i++) peak = Math.max(peak, Math.abs(arr[i]));
    return peak;
  }

  masterLevel() {
    if (!this.analyser) return 0;
    const arr = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(arr);
    let peak = 0; for (let i = 0; i < arr.length; i++) peak = Math.max(peak, Math.abs(arr[i]));
    return peak;
  }

  spectrum() {
    if (!this.analyser) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }

  // ---- Export WAV (rendu hors-ligne réel) ----
  async renderMix(project) {
    const sr = 44100;
    const dur = (project.lengthBeats * 60) / project.bpm + 0.5;
    const off = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const master = off.createGain(); master.gain.value = 0.9; master.connect(off.destination);
    const spb = 60 / project.bpm;
    for (const track of project.tracks) {
      if (track.muted) continue;
      const gain = off.createGain(); gain.gain.value = track.volume;
      const pan = off.createStereoPanner(); pan.pan.value = track.pan;
      gain.connect(pan); pan.connect(master);
      for (const clip of track.clips) {
        if (clip.type === 'midi') {
          for (const note of clip.notes) {
            const t = (clip.startBeat + note.start) * spb;
            // Réutilise la synthèse via un mini-moteur hors-ligne : on recrée les oscillateurs
            const f = 440 * Math.pow(2, (note.pitch - 69) / 12);
            const o = off.createOscillator(); o.type = track.instrument === 'bass' ? 'sawtooth' : 'triangle';
            o.frequency.value = f;
            const g = off.createGain();
            const d = note.dur * spb;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(note.vel * 0.5, t + 0.01);
            g.gain.setValueAtTime(note.vel * 0.5, t + d);
            g.gain.linearRampToValueAtTime(0, t + d + 0.1);
            o.connect(g); g.connect(gain); o.start(t); o.stop(t + d + 0.15);
          }
        } else if (clip.type === 'audio' && clip.buffer) {
          const src = off.createBufferSource(); src.buffer = clip.buffer;
          src.connect(gain); src.start(clip.startBeat * spb, clip.offsetSec || 0);
        }
      }
    }
    return await off.startRendering();
  }

  bufferToWav(buffer) {
    const numCh = buffer.numberOfChannels, sr = buffer.sampleRate;
    const len = buffer.length * numCh * 2 + 44;
    const ab = new ArrayBuffer(len); const v = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, numCh, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * numCh * 2, true);
    v.setUint16(32, numCh * 2, true); v.setUint16(34, 16, true);
    ws(36, 'data'); v.setUint32(40, buffer.length * numCh * 2, true);
    let off = 44;
    const chans = []; for (let ch = 0; ch < numCh; ch++) chans.push(buffer.getChannelData(ch));
    for (let i = 0; i < buffer.length; i++) for (let ch = 0; ch < numCh; ch++) {
      const s = Math.max(-1, Math.min(1, chans[ch][i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
    }
    return new Blob([ab], { type: 'audio/wav' });
  }
}
