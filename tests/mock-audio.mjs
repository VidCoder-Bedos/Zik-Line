// Mock strict de la Web Audio API pour les tests headless.
// Il rejette les valeurs NaN et les rampes exponentielles vers 0 exactement
// comme un navigateur réel, afin de détecter les bugs de synthèse.

export const stats = {
  oscillators: 0, buffers: 0, gainNodes: 0, filters: 0, compressors: 0,
  starts: 0, stops: 0, errors: [], nodeCount: 0, bufferSources: 0, noiseBuffers: 0,
};

let NOW = 0;
export const clock = {
  advance(sec) { NOW += sec; },
  get now() { return NOW; },
  reset() { NOW = 0; },
};

function assertNum(v, where) {
  if (typeof v !== 'number' || Number.isNaN(v) || !Number.isFinite(v)) {
    stats.errors.push(`valeur invalide (${v}) dans ${where}`);
    throw new Error(`AudioParam invalide : ${v} (${where})`);
  }
}

class Param {
  constructor(name, value = 0, min = -Infinity, max = Infinity) {
    this.name = name; this._v = value; this.min = min; this.max = max;
    this.events = [];
  }
  get value() { return this._v; }
  set value(v) { assertNum(v, `${this.name}.value`); this._v = v; }
  _push(ev) { assertNum(ev.value, `${this.name}.${ev.type}`); this.events.push(ev); return this; }
  setValueAtTime(v, t) { assertNum(t, `${this.name}.setValueAtTime.time`); return this._push({ type: 'set', value: v, time: t }); }
  linearRampToValueAtTime(v, t) { assertNum(t, `${this.name}.linearRamp.time`); return this._push({ type: 'linear', value: v, time: t }); }
  exponentialRampToValueAtTime(v, t) {
    assertNum(t, `${this.name}.expRamp.time`);
    if (v === 0) { stats.errors.push(`rampe exponentielle vers 0 (${this.name})`); throw new Error(`exponentialRampToValueAtTime(0) invalide : ${this.name}`); }
    return this._push({ type: 'exp', value: v, time: t });
  }
  setTargetAtTime(v, t, c) { assertNum(t, `${this.name}.target.time`); assertNum(c, `${this.name}.target.constant`); return this._push({ type: 'target', value: v, time: t, constant: c }); }
  cancelScheduledValues(t) { return this._push({ type: 'cancel', value: 0, time: t || 0 }); }
}

class Node {
  constructor(ctx, kind) {
    this.context = ctx; this.kind = kind; this.outputs = [];
    stats.nodeCount++;
  }
  connect(dest, out = 0, inp = 0) { this.outputs.push(dest); return dest; }
  disconnect() { this.outputs.length = 0; }
}

class SourceNode extends Node {
  constructor(ctx, kind) { super(ctx, kind); this._started = false; this._stopped = false; }
  start(when = 0, offset = 0, dur) {
    this._started = true; stats.starts++;
    if (typeof when !== 'number' || Number.isNaN(when)) stats.errors.push(`${this.kind}.start(${when})`);
    if (typeof offset !== 'number' || Number.isNaN(offset)) stats.errors.push(`${this.kind}.start offset ${offset}`);
  }
  stop() { if (this._started) { this._stopped = true; stats.stops++; } }
}

class BufferMock {
  constructor(ch, len, rate) {
    this.numberOfChannels = ch; this.length = len; this.sampleRate = rate;
    this.duration = len / rate;
    this._data = Array.from({ length: ch }, () => new Float32Array(len));
  }
  getChannelData(i) { return this._data[i]; }
  copyToChannel(src, i) { this._data[i].set(src); }
}

class Analyser extends Node {
  constructor(ctx) {
    super(ctx, 'analyser'); this.fftSize = 2048; this.smoothingTimeConstant = 0.8;
  }
  get frequencyBinCount() { return this.fftSize / 2; }
  getFloatTimeDomainData(arr) {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.sin(i * 0.1) * 0.5;
  }
  getByteFrequencyData(arr) {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.max(0, 200 - (i * 200) / arr.length);
  }
  getFloatFrequencyData(arr) { arr.fill(-60); }
}

class Ctx {
  constructor(opts = {}) {
    this.sampleRate = opts.sampleRate || 44100;
    this.state = 'running';
    this.destination = new Node(this, 'destination');
    this.baseLatency = 0.0029; this.outputLatency = 0.005;
    this.latencyHint = opts.latencyHint;
  }
  get currentTime() { return NOW; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createGain() { stats.gainNodes++; const n = new Node(this, 'gain'); n.gain = new Param('gain', 1); return n; }
  createOscillator() {
    stats.oscillators++; const n = new SourceNode(this, 'oscillator');
    n.type = 'sine'; n.frequency = new Param('frequency', 440, 0, 22050); n.detune = new Param('detune', 0);
    n.start = function (w = 0, o = 0) { this._started = true; stats.starts++; if (Number.isNaN(w)) stats.errors.push('osc.start NaN'); };
    return n;
  }
  createBufferSource() {
    stats.bufferSources++; const n = new SourceNode(this, 'bufferSource');
    n.buffer = null; n.playbackRate = new Param('playbackRate', 1);
    n.start = function (w = 0, o = 0, d) {
      this._started = true; stats.starts++;
      if (Number.isNaN(w)) stats.errors.push('bufferSource.start NaN');
      if (Number.isNaN(o)) stats.errors.push('bufferSource.start offset NaN');
      if (d !== undefined && Number.isNaN(d)) stats.errors.push('bufferSource.start duration NaN');
      if (d !== undefined && d < 0) stats.errors.push('bufferSource.start durée négative');
    };
    return n;
  }
  createBiquadFilter() {
    stats.filters++; const n = new Node(this, 'filter');
    n.type = 'lowpass'; n.frequency = new Param('frequency', 350); n.Q = new Param('Q', 1); n.gain = new Param('gain', 0);
    return n;
  }
  createDynamicsCompressor() {
    stats.compressors++; const n = new Node(this, 'compressor');
    n.threshold = new Param('threshold', -24); n.knee = new Param('knee', 30);
    n.ratio = new Param('ratio', 12); n.attack = new Param('attack', 0.003); n.release = new Param('release', 0.25);
    return n;
  }
  createStereoPanner() { const n = new Node(this, 'panner'); n.pan = new Param('pan', 0, -1, 1); return n; }
  createConvolver() { const n = new Node(this, 'convolver'); n.buffer = null; return n; }
  createDelay() { const n = new Node(this, 'delay'); n.delayTime = new Param('delayTime', 0); return n; }
  createWaveShaper() { const n = new Node(this, 'shaper'); n.curve = null; return n; }
  createChannelSplitter() { return new Node(this, 'splitter'); }
  createChannelMerger() { return new Node(this, 'merger'); }
  createAnalyser() { return new Analyser(this); }
  createBuffer(ch, len, rate) {
    if (!len || len <= 0) stats.errors.push(`createBuffer longueur invalide : ${len}`);
    stats.buffers++;
    return new BufferMock(ch, Math.max(1, len), rate);
  }
  createMediaStreamSource() { return new Node(this, 'mediaStream'); }
  decodeAudioData(ab) {
    return Promise.resolve(new BufferMock(2, this.sampleRate, this.sampleRate));
  }
}

class OfflineCtx extends Ctx {
  constructor(ch, len, rate) { super({ sampleRate: rate }); this.length = len; this.numberOfChannels = ch; }
  startRendering() {
    const buf = new BufferMock(this.numberOfChannels, this.length, this.sampleRate);
    for (let c = 0; c < this.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.sin((i / this.sampleRate) * 2 * Math.PI * 220) * 0.3;
    }
    return Promise.resolve(buf);
  }
}

export function installAudioMock(window) {
  window.AudioContext = Ctx;
  window.webkitAudioContext = Ctx;
  window.OfflineAudioContext = OfflineCtx;
  return { Ctx, OfflineCtx };
}

export function resetStats() {
  for (const k of Object.keys(stats)) {
    if (Array.isArray(stats[k])) stats[k].length = 0; else stats[k] = 0;
  }
  clock.reset();
}
