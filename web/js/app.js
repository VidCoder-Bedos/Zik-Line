// NOVA STUDIO ULTIMATE — Application (UI + orchestration)
// Moteur : js/engine.js · Modèle : js/project.js · IA : js/ai.js
import { AudioEngine, DRUM_NOTES, DRUM_KIT, timeStretch, pitchShift } from './engine.js';
import {
  INSTRUMENTS, newProject, addTrack, addGroup, addClip, duplicateClip, removeClip, cloneProject,
  serialize, deserialize, hydrateAudio, exportMidi, importMidi, addMarker, setAutomationPoint,
} from './project.js';
import {
  SCALES, GENRES, noteName, detectKey, generateChords, generateMelody, generateBass,
  generateArp, harmonize, humanize, quantize, getDrumPattern, drumsToNotes,
  analyzeProject, parseInstruction, arrangementPlan, suggestMastering, generateLyrics,
} from './ai.js';

window.__novaBoot = 'module chargé';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

const engine = new AudioEngine();

const state = {
  project: newProject('Nouveau projet NOVA'),
  selTrackId: null,
  selClipId: null,
  zoom: 48,
  snap: true,
  currentBeat: 0,
  history: [],
  future: [],
  pendingAi: null,
  recordingMidi: false,
  midiCapture: null,
  mic: { stream: null, recorder: null, chunks: [], source: null, monitorGain: null },
  sample: null,
  takes: [],
  versions: [],
  comments: [],
  sampleId: null,
};

const proj = () => state.project;
const selTrack = () => proj().tracks.find(t => t.id === state.selTrackId) || null;
const selClip = () => { const t = selTrack(); return t ? t.clips.find(c => c.id === state.selClipId) || null : null; };
const beatToX = (b) => b * state.zoom;
const xToBeat = (x) => Math.max(0, (state.snap ? Math.round(x / state.zoom * 4) / 4 : x / state.zoom));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ histoire
function snapshot() {
  state.history.push(cloneProject(proj()));
  if (state.history.length > 60) state.history.shift();
  state.future.length = 0;
  updateHistoryUI();
}
function updateHistoryUI() {
  $('#btnUndo').disabled = !state.history.length;
  $('#btnRedo').disabled = !state.future.length;
}
function undo() {
  if (!state.history.length) return;
  state.future.push(cloneProject(proj()));
  state.project = state.history.pop();
  ensureSelection();
  refreshAll();
}
function redo() {
  if (!state.future.length) return;
  state.history.push(cloneProject(proj()));
  state.project = state.future.pop();
  ensureSelection();
  refreshAll();
}
function ensureSelection() {
  const p = proj();
  if (!p.tracks.find(t => t.id === state.selTrackId)) state.selTrackId = p.tracks[0]?.id || null;
  const t = selTrack();
  if (!t || !t.clips.find(c => c.id === state.selClipId)) state.selClipId = t?.clips[0]?.id || null;
}

// ------------------------------------------------------------ projet de démo
function makeDemo() {
  const p = proj();
  const drums = addTrack(p, 'drum', 'midi', 'Batterie afrobeat');
  const dc = addClip(drums, 0, 16, 'midi', 'Afrobeat');
  dc.notes = drumsToNotes(getDrumPattern('afrobeat'), 4, 0);
  const bass = addTrack(p, 'bass', 'midi', 'Basse');
  const bc = addClip(bass, 0, 16, 'midi', 'Basse afrobeat');
  bc.notes = generateBass('afrobeat', 36, 4);
  const keys = addTrack(p, 'epiano', 'midi', 'Clavier Rhodes');
  const kc = addClip(keys, 0, 16, 'midi', 'Accords');
  kc.notes = generateChords('afrobeat', 60, 4, { rhythm: 'syncopated' });
  const lead = addTrack(p, 'flute', 'midi', 'Flûte lead');
  const lc = addClip(lead, 0, 16, 'midi', 'Mélodie');
  lc.notes = generateMelody('afrobeat', 60, 'afro', 4, 12);
  lc.notes = harmonize(lc.notes.slice(0, 8), 60, 'afro', 2).concat(lc.notes.slice(8));
  keys.reverb = 0.22; lead.reverb = 0.3; lead.delay = 0.18;
  state.selTrackId = keys.id; state.selClipId = kc.id;
  state.stepPattern = patternToGrid(getDrumPattern('afrobeat'));
}

const CHAIN_PRESETS = {
  'Vocal gospel': { eqLow: -4, eqMid: 2.5, eqHigh: 2, compression: 0.55, reverb: 0.24, delay: 0.08 },
  'Vocal rap': { eqLow: -5, eqMid: 1.5, eqHigh: 1, compression: 0.7, reverb: 0.09, delay: 0.05 },
  'Vocal pop': { eqLow: -3, eqMid: 3, eqHigh: 2.5, compression: 0.6, reverb: 0.16, delay: 0.12 },
  'Vocal R&B': { eqLow: -3.5, eqMid: 2, eqHigh: 1.5, compression: 0.5, reverb: 0.2, delay: 0.14 },
  'Batterie': { eqLow: 1.5, eqMid: -1, eqHigh: 2, compression: 0.62, reverb: 0.05, delay: 0 },
  'Basse': { eqLow: 2.5, eqMid: -1.5, eqHigh: -3, compression: 0.66, reverb: 0, delay: 0 },
  'Piano / keys': { eqLow: -1, eqMid: 1, eqHigh: 1.5, compression: 0.3, reverb: 0.18, delay: 0.05 },
  'Pad / cordes': { eqLow: -3, eqMid: 0.5, eqHigh: 2, compression: 0.22, reverb: 0.42, delay: 0.1 },
  'Lead / pluck': { eqLow: -2, eqMid: 2, eqHigh: 1, compression: 0.35, reverb: 0.2, delay: 0.22 },
};

// ------------------------------------------------------------- rendu global
function refreshAll() {
  ensureSelection();
  renderTimeline();
  renderInspector();
  renderMixer();
  renderSelects();
  renderPianoRoll();
  renderStepSeq();
  renderCollaboration();
  renderMastering();
  $('#projectInfo').textContent = `${proj().tracks.length} pistes · ${proj().tracks.reduce((a, t) => a + t.clips.length, 0)} clips · ${Math.round(proj().lengthBeats / 4)} mesures`;
}

function renderSelects() {
  const instSel = $('#newTrackInst');
  if (!instSel.options.length) {
    const families = {};
    INSTRUMENTS.forEach(i => { (families[i.family] ||= []).push(i); });
    instSel.innerHTML = Object.entries(families).map(([f, list]) =>
      `<optgroup label="${f}">${list.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}</optgroup>`).join('');
  }
  const insp = $('#inspInst');
  insp.innerHTML = INSTRUMENTS.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
  const t = selTrack();
  if (t) insp.value = t.instrument;

  const roots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  if (!$('#rootSel').options.length) $('#rootSel').innerHTML = roots.map((r, i) => `<option value="${i}">${r}</option>`).join('');
  if (!$('#scaleSel').options.length) {
    const labels = { major: 'Majeure', minor: 'Mineure', harmonicMinor: 'Mineure harmonique', penta: 'Pentatonique majeure', pentaMinor: 'Pentatonique mineure', dorian: 'Dorien', phrygian: 'Phrygien', mixolydian: 'Mixolydien', lydian: 'Lydien', afro: 'Afro (mineure harm.)', blues: 'Blues', wholeTone: 'Tons entiers' };
    $('#scaleSel').innerHTML = Object.keys(SCALES).map(k => `<option value="${k}">${labels[k] || k}</option>`).join('');
  }
  if (!$('#drumPattern').options.length) {
    $('#drumPattern').innerHTML = GENRES.map(g => `<option value="${g}">${g.charAt(0).toUpperCase() + g.slice(1)}</option>`).join('');
    $('#drumPattern').value = 'afrobeat';
  }
  const gsel = $('#inspGroup');
  const tg = selTrack();
  gsel.innerHTML = '<option value="">— Aucun (master) —</option>' +
    (proj().groups || []).map(g => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join('');
  if (tg) gsel.value = tg.group || '';
  if (!$('#chainPreset').options.length) {
    $('#chainPreset').innerHTML = Object.keys(CHAIN_PRESETS).map(k => `<option>${k}</option>`).join('');
  }
  for (const id of ['#recTarget', '#recMidiTarget']) {
    const prev = $(id).value;
    $(id).innerHTML = proj().tracks.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
    if (proj().tracks.find(t => t.id === prev)) $(id).value = prev;
  }
}

// ------------------------------------------------------------------ timeline
const PX_HEADER = 190;
function renderTimeline() {
  const headers = $('#trackHeaders'), lanes = $('#lanes'), ruler = $('#ruler');
  headers.innerHTML = ''; lanes.innerHTML = ''; ruler.innerHTML = '';
  const totalW = Math.max(proj().lengthBeats, 16) * state.zoom;
  ruler.style.width = totalW + 'px';
  lanes.style.width = totalW + 'px';
  const [num] = proj().timeSig;
  const barBeats = num;
  for (let b = 0; b < proj().lengthBeats + barBeats; b += barBeats) {
    const m = el('div', 'rulerTick', 'M' + (b / barBeats + 1));
    m.style.left = beatToX(b) + 'px';
    ruler.appendChild(m);
  }
  // boucle
  const loopEl = el('div', 'loopRegion');
  loopEl.style.left = beatToX(proj().loop.start) + 'px';
  loopEl.style.width = Math.max(4, beatToX(proj().loop.end - proj().loop.start)) + 'px';
  loopEl.classList.toggle('on', proj().loop.enabled);
  ruler.appendChild(loopEl);
  for (const mk of proj().markers) {
    const m = el('div', 'marker', '⚑ ' + mk.label);
    m.style.left = beatToX(mk.beat) + 'px';
    m.title = `Marqueur @ mesure ${(mk.beat / barBeats + 1).toFixed(1)} — double-clic pour supprimer`;
    m.ondblclick = (e) => { e.stopPropagation(); snapshot(); proj().markers = proj().markers.filter(x => x !== mk); renderTimeline(); };
    ruler.appendChild(m);
  }

  proj().tracks.forEach(track => {
    const th = el('div', 'th');
    th.classList.toggle('sel', track.id === state.selTrackId);
    th.innerHTML = `
      <div class="thTop"><span class="dot" style="background:${track.color}"></span>
        <b class="thName" title="Double-clic pour renommer">${escapeHtml(track.name)}</b>
        <span class="badge">${INSTRUMENTS.find(i => i.id === track.instrument)?.family || track.type}</span></div>
      <div class="thBtns">
        <button class="mini ${track.muted ? 'active' : ''}" data-act="mute" title="Mute">M</button>
        <button class="mini ${track.solo ? 'active solo' : ''}" data-act="solo" title="Solo">S</button>
        <button class="mini ${track.armed ? 'active rec' : ''}" data-act="arm" title="Armer">●</button>
        <span class="meter"><i data-meter="${track.id}"></i></span>
      </div>`;
    th.querySelector('.thName').ondblclick = () => {
      const n = window.prompt('Nom de la piste', track.name);
      if (n) { snapshot(); track.name = n; refreshAll(); }
    };
    th.querySelectorAll('[data-act]').forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      snapshot();
      if (b.dataset.act === 'mute') track.muted = !track.muted;
      if (b.dataset.act === 'solo') track.solo = !track.solo;
      if (b.dataset.act === 'arm') track.armed = !track.armed;
      refreshAll();
    });
    th.onclick = () => { state.selTrackId = track.id; state.selClipId = track.clips[0]?.id || null; refreshAll(); };
    headers.appendChild(th);

    const lane = el('div', 'lane');
    lane.style.height = '64px';
    lane.ondblclick = (e) => {
      if (e.target.closest('.clip')) return;
      snapshot();
      const rect = lane.getBoundingClientRect();
      const beat = xToBeat(e.clientX - rect.left);
      const clip = addClip(track, beat, 4, track.type, track.type === 'midi' ? 'Nouveau clip' : 'Région audio');
      state.selTrackId = track.id; state.selClipId = clip.id;
      refreshAll();
    };
    track.clips.forEach(clip => {
      const clipEl = el('div', 'clip ' + clip.type);
      clipEl.classList.toggle('sel', clip.id === state.selClipId);
      clipEl.style.left = beatToX(clip.startBeat) + 'px';
      clipEl.style.width = Math.max(26, beatToX(clip.lengthBeats)) + 'px';
      clipEl.style.background = `linear-gradient(180deg, ${track.color}dd, ${track.color}77)`;
      const label = el('span', 'clipLabel', clip.name);
      clipEl.appendChild(label);
      if (clip.type === 'audio' && clip.buffer) {
        const cv = document.createElement('canvas');
        cv.width = Math.max(30, Math.floor(beatToX(clip.lengthBeats)));
        cv.height = 38;
        drawWaveform(cv, clip.buffer, clip.offsetSec, clip.lengthBeats * 60 / proj().bpm, clip.reversed);
        clipEl.prepend(cv);
      } else if (clip.notes.length) {
        const mini = el('div', 'miniNotes');
        const maxP = Math.max(...clip.notes.map(n => n.pitch)), minP = Math.min(...clip.notes.map(n => n.pitch));
        clip.notes.slice(0, 400).forEach(n => {
          const d = el('i');
          d.style.left = (n.start / clip.lengthBeats * 100) + '%';
          d.style.width = Math.max(1.5, (n.dur / clip.lengthBeats) * 100) + '%';
          d.style.bottom = ((n.pitch - minP) / Math.max(1, maxP - minP) * 80 + 8) + '%';
          mini.appendChild(d);
        });
        clipEl.appendChild(mini);
      }
      const handle = el('span', 'resize');
      clipEl.appendChild(handle);

      clipEl.onpointerdown = (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        state.selTrackId = track.id; state.selClipId = clip.id;
        const startX = e.clientX;
        const origStart = clip.startBeat, origLen = clip.lengthBeats;
        const resizing = e.target === handle;
        let moved = false;
        const move = (ev) => {
          const dBeat = (ev.clientX - startX) / state.zoom;
          if (Math.abs(ev.clientX - startX) > 2) moved = true;
          if (resizing) clip.lengthBeats = Math.max(0.25, state.snap ? Math.round((origLen + dBeat) * 4) / 4 : origLen + dBeat);
          else clip.startBeat = Math.max(0, state.snap ? Math.round((origStart + dBeat) * 4) / 4 : origStart + dBeat);
          clipEl.style.left = beatToX(clip.startBeat) + 'px';
          clipEl.style.width = Math.max(26, beatToX(clip.lengthBeats)) + 'px';
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          if (moved) { snapshot(); refreshAll(); }
          else { renderTimeline(); renderInspector(); renderPianoRoll(); }
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      };
      clipEl.ondblclick = (e) => {
        e.stopPropagation();
        state.selTrackId = track.id; state.selClipId = clip.id;
        if (clip.type === 'audio') { loadSampleFromClip(clip); switchWs('sound'); }
        else { switchWs('composition'); renderPianoRoll(); }
      };
      lane.appendChild(clipEl);
    });
    lanes.appendChild(lane);
  });
  $('#trackInfo').textContent = `${proj().tracks.length} piste(s) · ${proj().tracks.reduce((a, t) => a + t.clips.length, 0)} clip(s) · ${Math.round(proj().lengthBeats / 4)} mesures`;
  updatePlayhead();
}

function drawWaveform(canvas, buffer, offsetSec = 0, durSec = 4, reversed = false) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.fillRect(0, 0, w, h);
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const start = clamp(Math.floor(offsetSec * sr), 0, data.length);
  const len = Math.min(Math.floor(durSec * sr), data.length - start);
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath();
  if (len <= 0) return;
  for (let x = 0; x < w; x++) {
    const a = start + Math.floor((x / w) * len);
    const b = start + Math.floor(((x + 1) / w) * len);
    let min = 1, max = -1;
    for (let i = a; i < b && i < data.length; i++) {
      const idx = reversed ? start + (len - 1 - (i - start)) : i;
      const v = data[idx] || 0;
      if (v < min) min = v; if (v > max) max = v;
    }
    const y1 = (1 - (max + 1) / 2) * h, y2 = (1 - (min + 1) / 2) * h;
    ctx.moveTo(x + 0.5, y1); ctx.lineTo(x + 0.5, y2);
  }
  ctx.stroke();
}

// ------------------------------------------------------------------ inspecteur
function renderInspector() {
  const t = selTrack();
  $('#inspName').textContent = t ? t.name : 'aucune piste';
  const controls = ['#inspInst', '#inspVol', '#inspPan', '#inspEqLow', '#inspEqMid', '#inspEqHigh', '#inspComp', '#inspRev', '#inspDel', '#btnArm', '#btnMute', '#btnSolo'];
  controls.forEach(s => { const n = $(s); if (n) n.disabled = !t; });
  if (!t) return;
  $('#inspInst').value = t.instrument;
  $('#inspVol').value = Math.round(t.volume * 100); $('#oVol').textContent = Math.round(t.volume * 100);
  $('#inspPan').value = Math.round(t.pan * 100); $('#oPan').textContent = panLabel(t.pan);
  $('#inspEqLow').value = t.eqLow; $('#oEqLow').textContent = t.eqLow.toFixed(1);
  $('#inspEqMid').value = t.eqMid; $('#oEqMid').textContent = t.eqMid.toFixed(1);
  $('#inspEqHigh').value = t.eqHigh; $('#oEqHigh').textContent = t.eqHigh.toFixed(1);
  $('#inspComp').value = Math.round(t.compression * 100); $('#oComp').textContent = Math.round(t.compression * 100);
  $('#inspRev').value = Math.round(t.reverb * 100); $('#oRev').textContent = Math.round(t.reverb * 100);
  $('#inspDel').value = Math.round(t.delay * 100); $('#oDel').textContent = Math.round(t.delay * 100);
  $('#btnArm').textContent = t.armed ? '● Armée' : '● Armer';
  $('#btnArm').classList.toggle('active', t.armed);
  $('#btnMute').textContent = t.muted ? 'Unmute' : 'Mute';
  $('#btnMute').classList.toggle('active', t.muted);
  $('#btnSolo').textContent = t.solo ? 'Unsolo' : 'Solo';
  $('#btnSolo').classList.toggle('active', t.solo);
}
const panLabel = (p) => Math.abs(p) < 0.02 ? 'C' : (p < 0 ? `G ${Math.round(-p * 100)}` : `D ${Math.round(p * 100)}`);

function applyTrackParams(t) {
  if (!t || !engine.ctx) return;
  engine.setTrackParams(t.id, {
    volume: t.volume, pan: t.pan, eqLow: t.eqLow, eqMid: t.eqMid, eqHigh: t.eqHigh,
    reverb: t.reverb, delay: t.delay, compression: t.compression,
  });
}

// ------------------------------------------------------------------ piano roll
const PR_TOP = 84, PR_BOT = 36, PR_H = 16;
function renderPianoRoll() {
  const cv = $('#pianoRoll');
  const keys = $('#pianoKeys');
  const clip = selClip();
  const track = selTrack();
  const keysH = (PR_TOP - PR_BOT + 1) * PR_H;
  keys.innerHTML = '';
  for (let p = PR_TOP; p >= PR_BOT; p--) {
    const k = el('div', 'pk' + ([1, 3, 6, 8, 10].includes(p % 12) ? ' black' : ''), noteName(p));
    k.onmousedown = () => audition(p, 0.5, 0.85);
    keys.appendChild(k);
  }
  const width = Math.max(600, Math.ceil(beatToX(clip ? clip.lengthBeats : 8)) + 20);
  cv.width = width; cv.height = keysH;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0a0c12'; ctx.fillRect(0, 0, width, keysH);
  // lignes horizontales
  for (let p = PR_BOT; p <= PR_TOP; p++) {
    const y = (PR_TOP - p) * PR_H;
    ctx.fillStyle = p % 12 === 0 ? '#1d2130' : ([1, 3, 6, 8, 10].includes(p % 12) ? '#0d1017' : '#121620');
    ctx.fillRect(0, y, width, PR_H - 1);
  }
  if (!clip || clip.type !== 'midi') {
    ctx.fillStyle = '#7b8296'; ctx.font = '13px system-ui'; ctx.fillText('Sélectionnez un clip MIDI', 20, 28);
    $('#prTitle').textContent = 'Piano Roll — aucun clip MIDI';
    renderVelocity();
    return;
  }
  // grille temporelle
  const beatsPerBar = proj().timeSig[0];
  const grid = parseFloat($('#gridSel').value) || 0.25;
  const end = Math.ceil(clip.lengthBeats);
  for (let b = 0; b <= end; b += grid) {
    const x = beatToX(b);
    const isBar = Math.abs(b % beatsPerBar) < 1e-6;
    const isBeat = Math.abs(b % 1) < 1e-6;
    ctx.fillStyle = isBar ? '#333a4d' : isBeat ? '#232838' : '#191d28';
    ctx.fillRect(x, 0, 1, keysH);
  }
  // gamme
  const root = parseInt($('#rootSel').value) || 0;
  const scale = SCALES[$('#scaleSel').value] || SCALES.major;
  for (let p = PR_BOT; p <= PR_TOP; p++) {
    const rel = ((p - root) % 12 + 12) % 12;
    if (scale.includes(rel)) { ctx.fillStyle = 'rgba(124,92,255,.06)'; ctx.fillRect(0, (PR_TOP - p) * PR_H, width, PR_H - 1); }
  }
  // notes
  for (const n of clip.notes) {
    const y = (PR_TOP - n.pitch) * PR_H;
    const x = beatToX(n.start);
    const w = Math.max(4, beatToX(n.dur) - 1);
    const hue = n.harmony ? '#4aa3ff' : n.note === 'bass' ? '#22c1a4' : '#8b6cff';
    ctx.fillStyle = hue;
    ctx.globalAlpha = 0.45 + (n.vel || 0.8) * 0.55;
    ctx.fillRect(x, y + 1, w, PR_H - 3);
    ctx.globalAlpha = 1;
  }
  // sélection / survol
  cv.onpointerdown = (e) => {
    const rect = cv.getBoundingClientRect();
    const beat = Math.max(0, (e.clientX - rect.left) / state.zoom);
    const gridBeat = Math.round(beat / grid) * grid;
    const pitch = PR_TOP - Math.floor((e.clientY - rect.top) / PR_H);
    if (pitch < PR_BOT || pitch > PR_TOP) return;
    const hit = clip.notes.find(n => n.pitch === pitch && beat >= n.start - 0.02 && beat <= n.start + n.dur + 0.02);
    snapshot();
    if (e.button === 2 || hit) {
      if (hit) clip.notes = clip.notes.filter(n => n !== hit);
    } else {
      const note = { pitch, start: gridBeat, dur: Math.max(grid * 2, 0.25), vel: 0.8 };
      if (track?.instrument === 'drum') note.drum = DRUM_NOTES[pitch] || 'kick';
      clip.notes.push(note);
      audition(pitch, 0.35, 0.85);
    }
    renderPianoRoll(); renderVelocity(); renderTimeline();
  };
  cv.oncontextmenu = (e) => e.preventDefault();
  $('#prTitle').textContent = `Piano Roll — ${track?.name || ''} / ${clip.name} · ${clip.notes.length} notes`;
  renderVelocity();
}

function renderVelocity() {
  const cv = $('#velocity');
  const clip = selClip();
  const w = Math.max(600, Math.ceil(beatToX(clip ? clip.lengthBeats : 8)) + 20);
  cv.width = w;
  cv.style.width = w + 'px';
  const h = cv.height;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0b0e15'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#242a39'; ctx.fillRect(0, h - 1, w, 1);
  if (!clip) return;
  clip.notes.forEach(n => {
    const x = beatToX(n.start);
    const bh = Math.max(3, n.vel * (h - 8));
    ctx.fillStyle = '#f5c451';
    ctx.fillRect(x, h - bh, Math.max(2, beatToX(n.dur) * 0.6), bh);
  });
  cv.onpointerdown = (e) => {
    const rect = cv.getBoundingClientRect();
    const beat = (e.clientX - rect.left) / state.zoom;
    const list = clip.notes.filter(n => Math.abs(n.start - beat) < 0.18);
    if (!list.length) return;
    snapshot();
    const v = clamp(1 - (e.clientY - rect.top) / h, 0.05, 1);
    list.forEach(n => n.vel = v);
    renderVelocity(); renderPianoRoll();
    audition(list[0].pitch, 0.2, v);
  };
}

// -------------------------------------------------------------- step sequencer
const STEP_LANES = ['kick', 'snare', 'clap', 'closed hat', 'open hat', 'shaker', 'djembe', 'agogo'];
const STEP_MAP = { kick: 'kick', snare: 'snare', clap: 'clap', 'closed hat': 'hat', 'open hat': 'openhat', shaker: 'shaker', djembe: 'djembe', agogo: 'agogo' };
function patternToGrid(pattern) {
  const grid = {};
  for (const [label, drum] of Object.entries(STEP_MAP)) grid[label] = new Set(pattern[drum] || []);
  return grid;
}
function gridToPattern(grid) {
  const p = {};
  for (const [label, drum] of Object.entries(STEP_MAP)) {
    const steps = [...(grid[label] || [])].sort((a, b) => a - b);
    if (steps.length) p[drum] = steps;
  }
  return p;
}
function renderStepSeq() {
  const host = $('#stepSeq');
  if (!state.stepPattern) state.stepPattern = patternToGrid(getDrumPattern('afrobeat'));
  host.innerHTML = '';
  const head = el('div', 'stepRow head');
  head.appendChild(el('span', 'stepLane', ''));
  for (let i = 0; i < 16; i++) head.appendChild(el('span', 'stepNum', (i % 4 === 0) ? String(i / 4 + 1) : '·'));
  host.appendChild(head);
  for (const label of STEP_LANES) {
    const row = el('div', 'stepRow');
    row.appendChild(el('span', 'stepLane', label));
    for (let i = 0; i < 16; i++) {
      const s = el('button', 'step' + (state.stepPattern[label].has(i) ? ' on' : ''));
      s.dataset.step = i; s.dataset.lane = label;
      s.onclick = () => {
        const set = state.stepPattern[label];
        if (set.has(i)) set.delete(i); else { set.add(i); auditionDrum(STEP_MAP[label], 0.9); }
        s.classList.toggle('on');
      };
      s.oncontextmenu = (e) => { e.preventDefault(); state.stepPattern[label].delete(i); s.classList.remove('on'); };
      row.appendChild(s);
    }
    host.appendChild(row);
  }
}
function auditionDrum(drum, vel = 0.9) {
  // Audition sur un nœud éphémère : aucune piste parasite n'est créée.
  engine.init();
  const t = selTrack();
  const id = (t && t.instrument === 'drum') ? t.id : '__audition';
  engine.playDrum(id, drum, engine.ctx.currentTime + 0.01, vel);
}

// -------------------------------------------------------------------- clavier
function buildKeyboard() {
  const vk = $('#vkeyboard');
  vk.innerHTML = '';
  const base = 60;
  const keys = [['C', 0, false], ['C#', 1, true], ['D', 2, false], ['D#', 3, true], ['E', 4, false], ['F', 5, false],
    ['F#', 6, true], ['G', 7, false], ['G#', 8, true], ['A', 9, false], ['A#', 10, true], ['B', 11, false]];
  for (let oct = 0; oct < 2; oct++) {
    for (const [name, semi, black] of keys) {
      const p = base + oct * 12 + semi;
      const k = el('div', 'vk' + (black ? ' black' : ''), name + (4 + oct));
      k.dataset.pitch = p;
      k.onpointerdown = (e) => { e.preventDefault(); k.classList.add('playing'); noteOn(p); };
      k.onpointerup = () => { k.classList.remove('playing'); noteOff(p); };
      k.onpointerleave = () => { if (k.classList.contains('playing')) { k.classList.remove('playing'); noteOff(p); } };
      vk.appendChild(k);
    }
  }
}

function audition(pitch, dur = 0.45, vel = 0.8) {
  engine.init();
  const t = selTrack();
  const inst = t?.instrument || 'piano';
  engine.playNote(t?.id || '__preview', pitch, engine.ctx.currentTime + 0.01, dur, vel, inst);
}
function noteOn(pitch) {
  audition(pitch, 1.2, 0.85);
  if (state.recordingMidi && engine.playing && state.midiCapture) {
    const clip = state.midiCapture.clip;
    const start = Math.max(0, state.currentBeat - clip.startBeat);
    const n = { pitch, start: Math.round(start * 8) / 8, dur: 0.25, vel: 0.85 };
    if (selTrack()?.instrument === 'drum') n.drum = DRUM_NOTES[pitch] || 'kick';
    clip.notes.push(n);
    state.midiCapture.open = n;
  }
}
function noteOff(pitch) {
  const open = state.midiCapture?.open;
  if (open && open.pitch === pitch && state.midiCapture) {
    const clip = state.midiCapture.clip;
    const now = Math.max(0, state.currentBeat - clip.startBeat);
    open.dur = Math.max(0.1, now - open.start);
    state.midiCapture.open = null;
    renderTimeline();
  }
}

// ---------------------------------------------------------------------- mixer
function renderMixer() {
  const host = $('#mixer');
  host.innerHTML = '';
  proj().tracks.forEach(track => {
    const ch = el('div', 'ch');
    ch.style.setProperty('--c', track.color);
    ch.innerHTML = `
      <div class="chHead" title="Cliquer pour sélectionner"><span class="dot" style="background:${track.color}"></span>${escapeHtml(track.name)}</div>
      <span class="meter"><i data-meter="${track.id}"></i></span>
      <input class="fader" type="range" min="0" max="100" value="${Math.round(track.volume * 100)}" title="Volume">
      <div class="chVal">${Math.round(track.volume * 100)}</div>
      <label class="knob">Pan<input type="range" min="-100" max="100" value="${Math.round(track.pan * 100)}"></label>
      <label class="knob">EQ B<input type="range" min="-18" max="18" value="${track.eqLow}" step="0.5"></label>
      <label class="knob">EQ M<input type="range" min="-18" max="18" value="${track.eqMid}" step="0.5"></label>
      <label class="knob">EQ H<input type="range" min="-18" max="18" value="${track.eqHigh}" step="0.5"></label>
      <label class="knob">Comp<input type="range" min="0" max="100" value="${Math.round(track.compression * 100)}"></label>
      <label class="knob">Rev<input type="range" min="0" max="100" value="${Math.round(track.reverb * 100)}"></label>
      <label class="knob">Dly<input type="range" min="0" max="100" value="${Math.round(track.delay * 100)}"></label>
      <div class="chBtns"><button class="mini ${track.muted ? 'active' : ''}" data-a="mute">M</button>
        <button class="mini ${track.solo ? 'active solo' : ''}" data-a="solo">S</button></div>`;
    ch.onclick = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
      state.selTrackId = track.id; refreshAll();
    };
    const inputs = ch.querySelectorAll('input');
    const bindings = [
      (v) => { track.volume = v / 100; ch.querySelector('.chVal').textContent = v; },
      (v) => { track.pan = v / 100; },
      (v) => { track.eqLow = v; }, (v) => { track.eqMid = v; }, (v) => { track.eqHigh = v; },
      (v) => { track.compression = v / 100; }, (v) => { track.reverb = v / 100; }, (v) => { track.delay = v / 100; },
    ];
    inputs.forEach((inp, i) => {
      inp.oninput = () => {
        bindings[i](parseFloat(inp.value));
        applyTrackParams(track);
        if (i === 1) renderInspector(); // pan meter
      };
      inp.onchange = () => { snapshot(); };
    });
    ch.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      snapshot();
      if (b.dataset.a === 'mute') track.muted = !track.muted; else track.solo = !track.solo;
      refreshAll();
    });
    host.appendChild(ch);
  });
  (proj().groups || []).forEach(g => {
    const ch = el('div', 'ch grp');
    ch.innerHTML = `<div class="chHead" title="Bus de groupe">◈ ${escapeHtml(g.name)}</div>
      <input class="fader" type="range" min="0" max="100" value="${Math.round((g.volume ?? 0.8) * 100)}" title="Volume du bus">
      <div class="chVal">${Math.round((g.volume ?? 0.8) * 100)}</div>
      <div class="chBtns"><button class="mini ${g.muted ? 'active' : ''}" data-g="mute">M</button></div>`;
    ch.querySelector('.fader').oninput = (e) => {
      g.volume = parseInt(e.target.value) / 100;
      ch.querySelector('.chVal').textContent = e.target.value;
      engine.syncRouting(proj());
    };
    ch.querySelector('.fader').onchange = () => snapshot();
    ch.querySelector('[data-g]').onclick = () => { snapshot(); g.muted = !g.muted; engine.syncRouting(proj()); refreshAll(); };
    host.appendChild(ch);
  });
  if (!proj().tracks.length) host.innerHTML = '<p class="hint">Aucune piste. Ajoutez une piste dans Production.</p>';
}

// ------------------------------------------------------------------ transport
function updatePlayhead() {
  const ph = $('#playhead');
  if (!ph) return;
  ph.style.left = beatToX(state.currentBeat) + 'px';
  const beats = proj().timeSig[0];
  const bar = Math.floor(state.currentBeat / beats) + 1;
  const beat = Math.floor(state.currentBeat % beats) + 1;
  const sub = Math.floor((state.currentBeat % 1) * 4) + 1;
  $('#posDisplay').textContent = `${bar}.${beat}.${sub}`;
  // tête de lecture du step sequencer
  const step = Math.floor((state.currentBeat % 4) * 4) % 16;
  $$('#stepSeq .step').forEach(s => s.classList.toggle('playing', parseInt(s.dataset.step) === step && engine.playing));
}

function play() {
  try { engine.init(); } catch (err) { flash('Audio indisponible : ' + err.message); return; }
  engine.setBPM(proj().bpm);
  engine.loop = { enabled: proj().loop.enabled, start: proj().loop.start, end: proj().loop.end };
  proj().tracks.forEach(applyTrackParams);
  engine.syncRouting(proj());
  engine.setMaster(proj().master.volume);
  engine.onPosition = (beat) => { state.currentBeat = beat; updatePlayhead(); };
  engine.setMastering({ ...proj().master, enabled: !!proj().master.mastering });
  engine.play(proj(), state.currentBeat);
  $('#btnPlay').textContent = '⏸';
  $('#btnPlay').classList.add('on');
  updatePlayhead();
}
function stop() {
  engine.stop();
  state.currentBeat = proj().loop.enabled ? proj().loop.start : 0;
  $('#btnPlay').textContent = '▶';
  $('#btnPlay').classList.remove('on');
  updatePlayhead();
}
function togglePlay() { engine.playing ? stop() : play(); }
function seek(beat) {
  state.currentBeat = Math.max(0, beat);
  if (engine.playing) { engine.stop(); play(); }
  else updatePlayhead();
}

// ------------------------------------------------------------ sélection & UI
function switchWs(name) {
  $$('#workspaces button').forEach(b => b.classList.toggle('active', b.dataset.ws === name));
  $$('.ws').forEach(s => s.classList.toggle('active', s.id === 'ws-' + name));
  if (name === 'composition') { renderPianoRoll(); renderStepSeq(); }
  if (name === 'mixage') renderMixer();
  if (name === 'mastering') renderMastering();
  if (name === 'record') renderSelects();
  if (name === 'collab') renderCollaboration();
  if (name === 'sound' && !state.sample) drawSamplePlaceholder();
}

// ------------------------------------------------------------- touches clavier
const KEYMAP = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72, o: 73, l: 74, p: 75 };

// ------------------------------------------------------------ enregistrement
async function requestMic() {
  try {
    state.mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    $('#micStatus').textContent = 'autorisation accordée';
    $('#micStatus').className = 'status ok';
    engine.init();
    const src = engine.ctx.createMediaStreamSource(state.mic.stream);
    const gain = engine.ctx.createGain(); gain.gain.value = 1;
    src.connect(gain); // monitoring branché à la demande
    state.mic.source = src; state.mic.monitorGain = gain;
    return true;
  } catch (err) {
    $('#micStatus').textContent = 'refusé : ' + err.message;
    $('#micStatus').className = 'status error';
    return false;
  }
}

async function recordAudio() {
  if (!state.mic.stream && !(await requestMic())) return;
  const btn = $('#btnRecAudio');
  if (state.mic.recorder && state.mic.recorder.state === 'recording') {
    state.mic.recorder.stop();
    return;
  }
  engine.init();
  const targetId = $('#recTarget').value;
  const track = proj().tracks.find(t => t.id === targetId) || proj().tracks.find(t => t.type === 'audio') || addTrack(proj(), 'synth', 'audio', 'Audio');
  const chunks = [];
  const rec = new MediaRecorder(state.mic.stream);
  state.mic.recorder = rec;
  state.mic.chunks = chunks;
  const startBeat = proj().loop.enabled ? proj().loop.start : state.currentBeat;
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = async () => {
    btn.textContent = '● Enregistrer une prise';
    btn.classList.remove('recording');
    if (!chunks.length) return;
    const blob = new Blob(chunks, { type: chunks[0].type || 'audio/webm' });
    try {
      const buf = await engine.ctx.decodeAudioData(await blob.arrayBuffer());
      const lenBeats = Math.max(1, Math.ceil((buf.duration / (60 / proj().bpm)) * 4) / 4);
      snapshot();
      const clip = addClip(track, startBeat, lenBeats, 'audio', 'Prise ' + (state.takes.length + 1));
      clip.buffer = buf;
      state.selTrackId = track.id; state.selClipId = clip.id;
      state.takes.push({ name: clip.name, dur: buf.duration, buffer: buf, trackId: track.id });
      refreshAll(); renderTakes();
    } catch (err) {
      setReport('#masterReport', 'Décodage audio impossible : ' + err.message);
    }
  };
  rec.start();
  btn.textContent = '■ Arrêter la prise';
  btn.classList.add('recording');
}
function renderTakes() {
  const host = $('#takesList');
  if (!state.takes.length) { host.innerHTML = '<p class="hint">Aucune prise pour l\'instant.</p>'; return; }
  host.innerHTML = '';
  state.takes.forEach((take, i) => {
    const row = el('div', 'listRow');
    row.innerHTML = `<b>${escapeHtml(take.name)}</b><span>${take.dur.toFixed(2)} s</span>`;
    const b = el('button', 'mini', 'Écouter');
    b.onclick = () => {
      engine.init();
      const src = engine.ctx.createBufferSource(); src.buffer = take.buffer;
      src.connect(engine.master); src.start();
    };
    row.appendChild(b);
    host.appendChild(row);
  });
}

function toggleMidiCapture() {
  if (state.recordingMidi) {
    state.recordingMidi = false;
    $('#btnRecMidi').textContent = '● Capturer le clavier';
    $('#recMidiStatus').textContent = 'inactif'; $('#recMidiStatus').className = 'status off';
    $('#btnRec').classList.remove('on');
    if (state.midiCapture?.clip.notes.length) { snapshot(); }
    state.midiCapture = null;
    refreshAll();
    return;
  }
  const track = proj().tracks.find(t => t.id === $('#recMidiTarget').value);
  if (!track) return;
  if (!engine.playing) play();
  const startBeat = Math.floor(state.currentBeat / 4) * 4;
  snapshot();
  const clip = addClip(track, startBeat, 16, 'midi', 'Capture MIDI');
  state.midiCapture = { clip, open: null };
  state.recordingMidi = true;
  state.selTrackId = track.id; state.selClipId = clip.id;
  $('#btnRecMidi').textContent = '■ Stop capture';
  $('#recMidiStatus').textContent = 'capture en cours…'; $('#recMidiStatus').className = 'status ok';
  $('#btnRec').classList.add('on');
  refreshAll();
}

// -------------------------------------------------------------- NOVA AI
function aiPanelReset() {
  $('#btnAiAccept').disabled = true;
  $('#btnAiCancel').disabled = true;
  $('#btnAiPreview').disabled = true;
}

function buildPlan(instruction) {
  const parsed = parseInstruction(instruction);
  const { genre, root, wants, bars, scale, mood } = parsed;
  const plan = { genre, root, scale, bars, mood, blocks: [], notes: [], lyrics: null, mastering: null, arrangement: null };
  if (wants.includes('chords')) {
    const notes = generateChords(genre, root, bars, { rhythm: ['gospel', 'afrobeat', 'afropop', 'soul'].includes(genre) ? 'syncopated' : 'sustain' });
    plan.blocks.push({ label: `Accords ${genre} — ${noteName(root)}`, instrument: 'epiano', type: 'midi', bars, notes });
  }
  if (wants.includes('drums')) {
    const notes = drumsToNotes(getDrumPattern(genre), bars, parseFloat($('#swing').value) / 100);
    plan.blocks.push({ label: `Rythme ${genre}`, instrument: 'drum', type: 'midi', bars, notes });
  }
  if (wants.includes('bass')) {
    const notes = generateBass(genre, root - 24, bars);
    plan.blocks.push({ label: `Basse ${genre}`, instrument: 'bass', type: 'midi', bars, notes });
  }
  if (wants.includes('melody')) {
    const notes = generateMelody(genre, root, scale, bars, (Date.now() % 9999));
    plan.blocks.push({ label: `Mélodie ${mood}`, instrument: genre === 'cinematique' ? 'strings' : 'lead', type: 'midi', bars, notes });
  }
  if (wants.includes('arp')) {
    const notes = generateArp(genre, root, bars, 0.25, 'updown');
    plan.blocks.push({ label: `Arpège ${genre}`, instrument: 'pluck', type: 'midi', bars, notes });
  }
  if (wants.includes('harmony') && plan.blocks.length) {
    const src = plan.blocks.find(b => b.instrument !== 'drum');
    if (src) {
      const harmony = harmonize(src.notes, root, scale, 2);
      plan.blocks.push({ label: 'Harmonie (3ces)', instrument: 'hammond', type: 'midi', bars, notes: harmony });
    }
  }
  if (wants.includes('arrangement')) plan.arrangement = arrangementPlan(genre, bars);
  if (wants.includes('lyrics')) plan.lyrics = generateLyrics(mood === 'neutre' ? 'voyage' : mood, genre);
  if (wants.includes('mastering')) plan.mastering = suggestMastering(genre, $('#mTarget').value);
  plan.analysis = analyzeProject(proj());
  plan.parsed = parsed;
  return plan;
}

function renderPlan(plan) {
  const host = $('#aiSuggestions');
  host.innerHTML = '';
  const card = el('div', 'card');
  card.innerHTML = `<h3>Proposition NOVA AI</h3>
    <p class="hint">Genre : <b>${plan.genre}</b> · tonalité : <b>${noteName(plan.root)}</b> · gamme : <b>${plan.scale}</b> · ${plan.bars} mesures · ambiance : ${plan.mood}</p>`;
  const list = el('ul');
  plan.blocks.forEach(b => {
    const li = el('li', '', `${b.label} — ${b.notes.length} notes (${INSTRUMENTS.find(i => i.id === b.instrument)?.name || b.instrument})`);
    list.appendChild(li);
  });
  card.appendChild(list);
  if (plan.arrangement) {
    const p = el('p', 'hint', 'Arrangement proposé : ' + plan.arrangement.map(s => `${s.label} (${s.length / 4} mes.)`).join(' → '));
    card.appendChild(p);
  }
  if (plan.mastering) card.appendChild(el('p', 'hint', 'Mastering : ' + plan.mastering.explanation));
  if (plan.lyrics) {
    const pre = el('pre', 'log', plan.lyrics);
    card.appendChild(pre);
  }
  if (plan.analysis?.length) card.appendChild(el('p', 'hint', 'Analyse : ' + plan.analysis.join(' · ')));
  host.appendChild(card);
}

function aiGenerate() {
  const text = $('#aiInput').value.trim() || 'crée une progression gospel en Do majeur avec batterie et basse, 8 mesures';
  const plan = buildPlan(text);
  state.pendingAi = { plan, applied: null };
  renderPlan(plan);
  aiPanelReset();
  $('#btnAiAccept').disabled = false;
  $('#btnAiCancel').disabled = false;
  $('#btnAiPreview').disabled = false;
  $('#aiLog').textContent = `Instruction interprétée : genre=${plan.genre}, tonalité=${noteName(plan.root)}, gamme=${plan.scale}, ${plan.bars} mesures.\n` +
    `Actions prévues : ${plan.blocks.map(b => b.label).join(', ') || 'analyse / conseils'}.\n` +
    `Prévisualisez (lecture en boucle), puis acceptez ou annulez.`;
}

function applyPlan(plan) {
  const created = [];
  const startBeat = Math.floor(state.currentBeat / 4) * 4;
  for (const block of plan.blocks) {
    const track = addTrack(proj(), block.instrument, 'midi', 'NOVA — ' + block.label);
    const clip = addClip(track, startBeat, block.bars * 4, 'midi', block.label);
    clip.notes = block.notes.map(n => ({ ...n }));
    if (block.instrument === 'drum') clip.notes.forEach(n => { n.drum = n.drum || DRUM_NOTES[n.pitch] || 'kick'; });
    created.push({ track, clip });
  }
  if (plan.mastering) {
    Object.assign(proj().master, { ceiling: plan.mastering.ceiling, width: plan.mastering.width, saturation: plan.mastering.saturation, mastering: true });
    engine.setMastering({ ...proj().master, enabled: true });
    renderMastering();
  }
  if (plan.arrangement) {
    proj().markers = proj().markers.filter(m => !m.ai);
    plan.arrangement.forEach(sec => proj().markers.push({ id: 'ai' + Math.random().toString(36).slice(2), beat: startBeat + sec.start, label: sec.label, ai: true }));
    proj().markers.sort((a, b) => a.beat - b.beat);
  }
  return created;
}
function removePlanTracks(created) {
  for (const { track } of created) proj().tracks = proj().tracks.filter(t => t !== track);
}
function aiPreview() {
  const pa = state.pendingAi;
  if (!pa) return;
  if (!pa.applied) { snapshot(); pa.applied = applyPlan(pa.plan); }
  const first = pa.applied[0];
  proj().loop = { enabled: true, start: first ? first.clip.startBeat : 0, end: first ? first.clip.startBeat + first.clip.lengthBeats : 16 };
  engine.loop = { ...proj().loop };
  refreshAll();
  if (engine.playing) engine.stop();
  state.currentBeat = proj().loop.start;
  play();
  $('#aiLog').textContent += '\n▶ Prévisualisation en boucle sur la région générée.';
}
function aiAccept() {
  const pa = state.pendingAi;
  if (!pa) return;
  if (!pa.applied) { snapshot(); pa.applied = applyPlan(pa.plan); }
  proj().loop.enabled = false;
  engine.loop.enabled = false;
  $('#aiLog').textContent += '\n✓ Accepté : les pistes générées sont conservées (Ctrl+Z pour annuler).';
  state.pendingAi = null;
  aiPanelReset();
  refreshAll();
}
function aiCancel() {
  const pa = state.pendingAi;
  if (!pa) return;
  if (pa.applied) removePlanTracks(pa.applied);
  proj().loop.enabled = false;
  engine.loop.enabled = false;
  $('#aiLog').textContent += '\n✗ Annulé : les pistes proposées ont été retirées.';
  state.pendingAi = null;
  aiPanelReset();
  refreshAll();
}

// ------------------------------------------------------------------ mastering
function renderMastering() {
  const m = proj().master;
  $('#mCeil').value = m.ceiling; $('#oCeil').textContent = m.ceiling.toFixed(1);
  $('#mWidth').value = m.width; $('#oWidth').textContent = m.width;
  $('#mSat').value = m.saturation; $('#oSat').textContent = m.saturation;
  $('#masterState').textContent = m.mastering ? 'chaîne active' : 'chaîne inactive';
  $('#masterState').className = 'status ' + (m.mastering ? 'ok' : 'off');
  $('#mstCeil').textContent = m.ceiling.toFixed(1);
  if (engine.ctx) engine.setMastering({ ...m, enabled: !!m.mastering });
}

function applyMastering() {
  snapshot();
  Object.assign(proj().master, {
    ceiling: parseFloat($('#mCeil').value), width: parseFloat($('#mWidth').value),
    saturation: parseFloat($('#mSat').value), mastering: true,
  });
  engine.setMastering({ ...proj().master, enabled: true });
  renderMastering();
  setReport('#masterReport', `Chaîne active : plafond ${proj().master.ceiling} dBFS, largeur ${proj().master.width} %, saturation ${proj().master.saturation} %. Traitement non destructif sur le bus master ; le signal source des pistes n'est pas modifié.`);
}

function renderSpectrum() {
  const spec = engine.spectrum();
  const cv = $('#spectrum');
  if (!spec || !cv) return;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#080a0f'; ctx.fillRect(0, 0, cv.width, cv.height);
  // grille
  ctx.strokeStyle = '#1b2030'; ctx.beginPath();
  for (let i = 1; i < 6; i++) { const x = (cv.width / 6) * i; ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); }
  for (let i = 1; i < 4; i++) { const y = (cv.height / 4) * i; ctx.moveTo(0, y); ctx.lineTo(cv.width, y); }
  ctx.stroke();
  const n = 180;
  const grad = ctx.createLinearGradient(0, cv.height, 0, 0);
  grad.addColorStop(0, '#22c1a4'); grad.addColorStop(0.6, '#7c5cff'); grad.addColorStop(1, '#ff7a59');
  ctx.fillStyle = grad;
  for (let i = 0; i < n; i++) {
    // échelle log approximative
    const t = i / n;
    const idx = Math.floor(Math.pow(t, 2.2) * (spec.length * 0.72));
    const v = spec[idx] / 255;
    const h = v * cv.height * 0.95;
    const w = cv.width / n;
    ctx.fillRect(i * w, cv.height - h, Math.max(1, w - 1.5), h);
  }
  ctx.fillStyle = '#6b7387'; ctx.font = '10px system-ui';
  ctx.fillText('20 Hz', 4, cv.height - 4);
  ctx.fillText('1 kHz', cv.width * 0.45, cv.height - 4);
  ctx.fillText('20 kHz', cv.width - 46, cv.height - 4);
}

// --------------------------------------------------------------------- export
async function renderProjectWav(opts = {}) {
  const sr = parseInt($('#expRate').value) || 44100;
  const depth = parseInt($('#expDepth').value) || 24;
  const buf = await engine.renderMix(proj(), { sampleRate: sr, strength: 1 });
  return { blob: engine.wavEncode(buf, depth), buf, sr, depth };
}
async function exportWav() {
  const btn = $('#btnExport');
  const old = btn.textContent;
  btn.textContent = '⏳ rendu…'; btn.disabled = true;
  try {
    const { blob } = await renderProjectWav();
    download(blob, safeName(proj().name) + `_${$('#expRate').value}_${$('#expDepth').value}bit.wav`);
  } catch (err) { setReport('#masterReport', 'Échec du rendu : ' + err.message); }
  finally { btn.textContent = old; btn.disabled = false; }
}
async function exportStems() {
  const btn = $('#btnExportStems');
  const old = btn.textContent; btn.textContent = '⏳ rendu…'; btn.disabled = true;
  try {
    const stems = await engine.renderStems(proj(), { sampleRate: parseInt($('#expRate').value) || 44100 });
    const depth = parseInt($('#expDepth').value) || 24;
    const zip = [];
    stems.forEach((s, i) => zip.push({ name: `${String(i + 1).padStart(2, '0')}_${safeName(s.name)}.wav`, blob: engine.wavEncode(s.buffer, depth) }));
    for (const f of zip) { download(f.blob, f.name); await new Promise(r => setTimeout(r, 250)); }
    setReport('#masterReport', `${zip.length} stems exportés (${zip.map(f => f.name).join(', ')}).`);
  } catch (err) { setReport('#masterReport', 'Échec des stems : ' + err.message); }
  finally { btn.textContent = old; btn.disabled = false; }
}
function floatToInt16(data) {
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

/** Encodage MP3 réel via lamejs (vendorisé, LGPL). Retourne un Blob audio/mpeg. */
function encodeMp3(buffer, kbps = 192) {
  const lame = window.lamejs;
  if (!lame || !lame.Mp3Encoder) throw new Error('Encodeur MP3 non chargé (js/vendor/lame.min.js).');
  const channels = Math.min(2, buffer.numberOfChannels);
  const encoder = new lame.Mp3Encoder(channels, buffer.sampleRate, kbps);
  const left = floatToInt16(buffer.getChannelData(0));
  const right = channels > 1 ? floatToInt16(buffer.getChannelData(1)) : null;
  const BLOCK = 1152;
  const chunks = [];
  for (let i = 0; i < left.length; i += BLOCK) {
    const l = left.subarray(i, i + BLOCK);
    const buf = right ? encoder.encodeBuffer(l, right.subarray(i, i + BLOCK)) : encoder.encodeBuffer(l);
    if (buf.length) chunks.push(new Uint8Array(buf));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(new Uint8Array(tail));
  return new Blob(chunks, { type: 'audio/mpeg' });
}

async function exportMp3() {
  const btn = $('#btnExportMp3');
  const old = btn.textContent;
  btn.textContent = '⏳ encodage…'; btn.disabled = true;
  try {
    // MP3 n'accepte que 32/44,1/48 kHz : on rend dans la fréquence la plus proche
    const asked = parseInt($('#expRate').value) || 44100;
    const sr = asked === 48000 ? 48000 : 44100;
    const kbps = parseInt($('#expBitrate').value) || 192;
    const buf = await engine.renderMix(proj(), { sampleRate: sr });
    const blob = encodeMp3(buf, kbps);
    download(blob, `${safeName(proj().name)}_${sr}_${kbps}kbps.mp3`);
    setReport('#masterReport', `MP3 exporté : ${sr} Hz, ${kbps} kb/s, ${(buf.duration).toFixed(1)} s, ${(blob.size / 1024).toFixed(0)} Ko.` +
      (asked !== sr ? ` (rendu à ${sr} Hz, format MP3 limité à 48 kHz)` : ''));
  } catch (err) {
    setReport('#masterReport', 'Échec MP3 : ' + err.message);
  } finally {
    btn.textContent = old; btn.disabled = false;
  }
}

function exportMidiFile() {
  const blob = exportMidi(proj());
  download(blob, safeName(proj().name) + '.mid');
}
const safeName = (s) => (s || 'nova').replace(/[^\wÀ-ÿ\-. ]+/g, '').trim().replace(/\s+/g, '_') || 'nova';
function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function setReport(sel, text) { const n = $(sel); if (n) n.textContent = text; }

// --------------------------------------------------------------- sauvegarde
function saveProject(showToast = true) {
  const audioClips = proj().tracks.reduce((a, t) => a + t.clips.filter(c => c.buffer).length, 0);
  const json = serialize(proj(), true); // inclut les prises audio (WAV base64) : fichier autonome
  try { localStorage.setItem('nova:last', serialize(proj(), false)); } catch (e) { /* quota local */ }
  download(new Blob([json], { type: 'application/json' }), safeName(proj().name) + '.nova.json');
  if (showToast) flash(`Projet enregistré (${audioClips} clip(s) audio embarqué(s)).`);
}
async function loadProjectJson(json) {
  state.project = deserialize(json);
  state.history.length = 0; state.future.length = 0;
  state.selTrackId = proj().tracks[0]?.id || null;
  state.selClipId = proj().tracks[0]?.clips[0]?.id || null;
  state.stepPattern = patternToGrid(getDrumPattern('afrobeat'));
  $('#bpm').value = proj().bpm;
  $('#timeSig').value = proj().timeSig.join('/');
  engine.init();
  const restored = await hydrateAudio(proj(), engine.ctx);
  refreshAll(); updateHistoryUI();
  if (restored) flash(`${restored} prise(s) audio restaurée(s).`);
}
function autosave() {
  try {
    localStorage.setItem('nova:autosave', JSON.stringify({ at: Date.now(), json: serialize(proj(), false) }));
    $('#autosaveInfo').textContent = 'Sauvegarde auto ' + new Date().toLocaleTimeString();
  } catch (e) { $('#autosaveInfo').textContent = 'Sauvegarde auto indisponible'; }
}
function flash(msg) {
  const n = $('#autosaveInfo');
  const prev = n.textContent;
  n.textContent = msg;
  setTimeout(() => { n.textContent = prev; }, 2500);
}

// ------------------------------------------------------------- sound design
function drawSamplePlaceholder() {
  const cv = $('#sampleWave');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0a0c12'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#5d6478'; ctx.font = '13px system-ui';
  ctx.fillText('Chargez un échantillon ou sélectionnez un clip audio.', 20, 30);
}
function loadSampleFromClip(clip) {
  if (!clip?.buffer) { setReport('#sndInfo', 'Ce clip ne contient pas de buffer audio.'); return; }
  state.sample = { name: clip.name, buffer: clip.buffer, sourceClipId: clip.id, sourceTrackId: state.selTrackId };
  renderSample();
}
async function loadSampleFile(file) {
  engine.init();
  const buf = await engine.ctx.decodeAudioData(await file.arrayBuffer());
  state.sample = { name: file.name, buffer: buf, sourceClipId: null, sourceTrackId: null };
  renderSample();
}
function renderSample(transients = null) {
  const cv = $('#sampleWave');
  if (!state.sample) { drawSamplePlaceholder(); return; }
  const ctx = cv.getContext('2d');
  drawWaveform(cv, state.sample.buffer, 0, state.sample.buffer.duration);
  if (transients) {
    const { times } = transients;
    ctx.strokeStyle = '#f5c451';
    times.forEach(t => {
      const x = (t / state.sample.buffer.duration) * cv.width;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); ctx.stroke();
    });
  }
  const b = state.sample.buffer;
  setReport('#sndInfo', `${state.sample.name} · ${b.duration.toFixed(2)} s · ${b.sampleRate} Hz · ${b.numberOfChannels} canal(aux) · ${b.length} échantillons` +
    (transients ? ` · ${transients.times.length} transitoires détectés` : ''));
}
function newBuffer(length, channels, rate) {
  engine.init();
  return engine.ctx.createBuffer(channels, Math.max(1, length), rate);
}
function copyBuffer(buf, transform) {
  const out = newBuffer(buf.length, buf.numberOfChannels, buf.sampleRate);
  transform(out, buf);
  return out;
}
function sampleOp(op) {
  if (!state.sample) { setReport('#sndInfo', 'Aucun échantillon chargé.'); return; }
  snapshot();
  const src = state.sample.buffer;
  const g = parseFloat($('#sndGain').value) / 100;
  let note = '';
  if (op === 'normalize') {
    let peak = 0;
    for (let c = 0; c < src.numberOfChannels; c++) { const d = src.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
    const k = peak > 0 ? 0.99 / peak : 1;
    state.sample.buffer = copyBuffer(src, (out, inp) => {
      for (let c = 0; c < inp.numberOfChannels; c++) { const s = inp.getChannelData(c), d = out.getChannelData(c); for (let i = 0; i < s.length; i++) d[i] = s[i] * k; }
    });
  } else if (op === 'reverse') {
    state.sample.buffer = copyBuffer(src, (out, inp) => {
      for (let c = 0; c < inp.numberOfChannels; c++) {
        const s = inp.getChannelData(c), d = out.getChannelData(c);
        for (let i = 0; i < s.length; i++) d[i] = s[s.length - 1 - i];
      }
    });
  } else if (op === 'trim') {
    const d = src.getChannelData(0);
    let a = 0, b = d.length - 1;
    const thr = 0.005;
    while (a < b && Math.abs(d[a]) < thr) a++;
    while (b > a && Math.abs(d[b]) < thr) b--;
    const len = Math.max(1, b - a + 1);
    const out = newBuffer(len, src.numberOfChannels, src.sampleRate);
    for (let c = 0; c < src.numberOfChannels; c++) out.getChannelData(c).set(src.getChannelData(c).subarray(a, b + 1));
    state.sample.buffer = out;
  } else if (op === 'fade') {
    state.sample.buffer = copyBuffer(src, (out, inp) => {
      const n = Math.floor(inp.sampleRate * 0.02);
      for (let c = 0; c < inp.numberOfChannels; c++) {
        const s = inp.getChannelData(c), d = out.getChannelData(c);
        for (let i = 0; i < s.length; i++) {
          let k = 1;
          if (i < n) k = i / n;
          if (i > s.length - n) k = Math.min(k, (s.length - i) / n);
          d[i] = s[i] * k;
        }
      }
    });
  } else if (op === 'pitch') {
    // Ré-échantillonnage réel : hauteur +12 demi-tons, durée divisée par 2 (comportement honnête, sans time-stretch)
    const factor = 0.5;
    const out = newBuffer(Math.max(1, Math.floor(src.length * factor)), src.numberOfChannels, src.sampleRate);
    for (let c = 0; c < src.numberOfChannels; c++) {
      const s = src.getChannelData(c), d = out.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const pos = i / factor;
        const i0 = Math.floor(pos);
        const frac = pos - i0;
        d[i] = (s[i0] || 0) * (1 - frac) + (s[i0 + 1] || 0) * frac;
      }
    }
    state.sample.buffer = out;
  } else if (op === 'stretch') {
    const ratio = parseFloat($('#sndStretch').value) / 100;
    const t0 = performance.now();
    state.sample.buffer = timeStretch(engine.ctx, src, ratio);
    const ms = Math.round(performance.now() - t0);
    note = `WSOLA ×${ratio.toFixed(2)} : ${src.duration.toFixed(2)} s → ${state.sample.buffer.duration.toFixed(2)} s, hauteur inchangée (calcul ${ms} ms).`;
  } else if (op === 'pitchKeep') {
    const st = parseFloat($('#sndPitchKeep').value);
    if (!st) { setReport('#sndInfo', 'Choisissez un intervalle non nul.'); return; }
    const t0 = performance.now();
    state.sample.buffer = pitchShift(engine.ctx, src, st);
    const ms = Math.round(performance.now() - t0);
    note = `Transposition ${st > 0 ? '+' : ''}${st} demi-tons à durée constante (${src.duration.toFixed(2)} s), WSOLA + ré-échantillonnage (calcul ${ms} ms).`;
  } else if (op === 'gain') {
    state.sample.buffer = copyBuffer(src, (out, inp) => {
      for (let c = 0; c < inp.numberOfChannels; c++) { const s = inp.getChannelData(c), d = out.getChannelData(c); for (let i = 0; i < s.length; i++) d[i] = s[i] * g; }
    });
  }
  renderSample();
  if (note) setReport('#sndInfo', $('#sndInfo').textContent + ' — ' + note);
  if (op === 'pitch') setReport('#sndInfo', (($('#sndInfo').textContent) + ' — ré-échantillonnage brut : la durée change. Pour conserver la durée, utilisez « Transposer sans changer la durée » (WSOLA).'));
}
function detectTransients() {
  if (!state.sample) return;
  const buf = state.sample.buffer;
  const d = buf.getChannelData(0);
  const win = Math.max(1, Math.floor(buf.sampleRate * 0.01));
  const times = [];
  let prev = 0;
  const thr = 0.12;
  for (let i = 0; i < d.length; i += win) {
    let e = 0;
    for (let j = i; j < Math.min(d.length, i + win); j++) e += d[j] * d[j];
    e = Math.sqrt(e / win);
    if (e > thr && e > prev * 2.2 && (times.length === 0 || i / buf.sampleRate - times[times.length - 1] > 0.05)) {
      times.push(i / buf.sampleRate);
    }
    prev = e;
  }
  renderSample({ times });
}
function applySampleToClip() {
  if (!state.sample || !state.sample.sourceClipId) { setReport('#sndInfo', 'Sélectionnez un clip audio source avant d\'appliquer.'); return; }
  const track = proj().tracks.find(t => t.id === state.sample.sourceTrackId);
  const clip = track?.clips.find(c => c.id === state.sample.sourceClipId);
  if (!clip) { setReport('#sndInfo', 'Clip source introuvable (il a peut-être été supprimé).'); return; }
  snapshot();
  clip.buffer = state.sample.buffer;
  clip.lengthBeats = Math.max(0.25, Math.ceil((clip.buffer.duration / (60 / proj().bpm)) * 4) / 4);
  refreshAll();
  setReport('#sndInfo', 'Échantillon appliqué au clip (édition destructive du clip uniquement — le buffer original reste dans l\'historique Ctrl+Z).');
}

// --------------------------------------------------------------- collaboration
function renderCollaboration() {
  const cHost = $('#commentsList');
  if (!cHost) return;
  cHost.innerHTML = '';
  const comments = proj().comments || [];
  if (!comments.length) cHost.innerHTML = '<p class="hint">Aucun commentaire.</p>';
  comments.slice().sort((a, b) => a.beat - b.beat).forEach(c => {
    const row = el('div', 'listRow');
    row.innerHTML = `<b>M ${(c.beat / proj().timeSig[0] + 1).toFixed(1)}</b> ${escapeHtml(c.text)} <span>${new Date(c.at).toLocaleString()}</span>`;
    const b = el('button', 'mini', 'Aller');
    b.onclick = () => { seek(c.beat); switchWs('production'); };
    row.appendChild(b);
    cHost.appendChild(row);
  });
  const vHost = $('#versionsList');
  vHost.innerHTML = '';
  if (!state.versions.length) vHost.innerHTML = '<p class="hint">Aucune version enregistrée.</p>';
  state.versions.slice().reverse().forEach((v, i) => {
    const row = el('div', 'listRow');
    row.innerHTML = `<b>${escapeHtml(v.name)}</b><span>${new Date(v.at).toLocaleString()}</span>`;
    const back = el('button', 'mini', 'Restaurer');
    back.onclick = async () => {
      if (!window.confirm('Restaurer cette version ? L\'état actuel sera ajouté à l\'historique (Ctrl+Z).')) return;
      snapshot();
      await loadProjectJson(v.json);
    };
    row.appendChild(back);
    vHost.appendChild(row);
  });
}
function addComment() {
  const text = $('#commentInput').value.trim();
  if (!text) return;
  snapshot();
  proj().comments ||= [];
  proj().comments.push({ id: 'cm' + Date.now(), text, beat: state.currentBeat, at: Date.now(), author: 'local' });
  $('#commentInput').value = '';
  renderCollaboration();
}
function saveVersion() {
  const name = $('#versionName').value.trim() || 'Version ' + (state.versions.length + 1);
  // Les versions conservent MIDI, mixage et mastering ; les prises audio restent dans le fichier projet.
  state.versions.push({ name, at: Date.now(), json: serialize(proj(), false) });
  localStorage.setItem('nova:versions', JSON.stringify(state.versions.slice(-10)));
  $('#versionName').value = '';
  renderCollaboration();
  flash('Version « ' + name + ' » enregistrée (MIDI/mixage ; audio via export de fichier).');
}

// --------------------------------------------------------------- état / aide
const FEATURES = [
  ['Moteur audio temps réel (Web Audio, scheduler à look-ahead)', 'ok', 'Synthèse et séquenceur actifs'],
  ['Multipiste MIDI + audio (pistes illimitées)', 'ok', 'Création, duplication, suppression'],
  ['Édition non destructive (déplacer / étirer / dupliquer les clips)', 'ok', 'Historique Ctrl+Z'],
  ['Piano Roll avancé (grille, vélocité, gammes)', 'ok', 'Édition directe sur canvas'],
  ['Step sequencer 16 pas × 8 lanes', 'ok', 'Écrit un clip batterie réel'],
  ['15 instruments synthétisés', 'ok', 'Piano, Rhodes, orgues, cordes, cuivres, flûte, kora, batterie…'],
  ['Batterie synthétisée 13 éléments', 'ok', 'Kick, snare, clap, hats, shaker, djembé, agogo…'],
  ['Mixage : gain, pan, EQ 3 bandes, compresseur, sends', 'ok', 'Chaîne réelle par piste'],
  ['Buses d\'effets partagés (réverb à convolution, delay synchronisé)', 'ok', 'Sends par piste'],
  ['Automatisation volume / panoramique', 'ok', 'Points écrits à la position de lecture'],
  ['Bus de groupes (routage réel des pistes)', 'ok', 'Gain et mute par bus, appliqués en lecture et à l\'export'],
  ['Presets de chaîne (voix gospel/rap/pop/R&B, batterie, basse…)', 'ok', 'Modifient EQ, compression, sends de la piste'],
  ['Prises audio embarquées dans le fichier projet', 'ok', 'WAV base64 : réouverture sans perte'],
  ['Enregistrement micro (MediaRecorder + décodage)', 'ok', 'Nécessite l\'autorisation du navigateur'],
  ['Capture MIDI du clavier virtuel', 'ok', 'Écriture dans un clip'],
  ['Export WAV hors-ligne fidèle (16/24/32 bits, 44,1–96 kHz)', 'ok', 'Même synthèse que la lecture'],
  ['Export des stems (une piste = un fichier)', 'ok', 'Rendu hors-ligne par piste'],
  ['Export MIDI type 1 (tempo, signatures, marqueurs)', 'ok', 'Compatible tout DAW'],
  ['Import MIDI type 0/1', 'ok', 'Reconstruction des clips'],
  ['NOVA AI : génération locale (règles musicales)', 'ok', 'Aucune IA cloud, 100 % hors ligne'],
  ['Détection de tonalité (profils de Krumhansl)', 'ok', 'Analyse du projet réel'],
  ['Harmonisation / arpèges / arrangement', 'ok', 'MIDI généré et jouable'],
  ['Analyse de mixage (niveaux, masquage, EQ)', 'ok', 'Conseils basés sur le projet'],
  ['Analyse spectrale + LUFS-M + crête', 'ok', 'Mesures réelles sur le bus master'],
  ['Chaîne de mastering (saturation, largeur M/S, limiteur)', 'ok', 'Bus master uniquement, A/B'],
  ['A/B bypass du mastering', 'ok', 'Comparaison instantanée'],
  ['Sound design : normaliser, inverser, rogner, fondu, transitoires', 'ok', 'Traitement réel du buffer'],
  ['Sauvegarde projet, autosave, récupération', 'ok', 'JSON local + disque'],
  ['Commentaires et versions locales', 'ok', 'Stockage navigateur'],
  ['VST3 / CLAP / AU (plugins natifs)', 'dev', 'Nécessite la version native JUCE/C++ (Phase 10)'],
  ['Séparation de sources (stems IA)', 'dev', 'Modèle de séparation à intégrer'],
  ['Collaboration cloud temps réel', 'dev', 'Backend et permissions à déployer'],
  ['Time-stretch WSOLA (hauteur préservée, 0,25×–4×)', 'ok', 'Traitement réel du buffer, mesuré par tests'],
  ['Transposition à durée constante (±12 demi-tons)', 'ok', 'WSOLA + ré-échantillonnage interpolé'],
  ['True Peak (sur-échantillonnage)', 'partiel', 'Crête échantillon mesurée ; ITU-R BS.1770-4 TP à venir'],
  ['Correction vocale (pitch/timing)', 'dev', 'Éditeur de prises disponible'],
  ['Export MP3 (128–320 kb/s)', 'ok', 'Encodeur lamejs vendorisé, 44,1/48 kHz'],
  ['Export FLAC / OGG', 'dev', 'Encodeurs sans perte/Vorbis à intégrer (WAV et MP3 opérationnels)'],
  ['Synthèse granulaire / matrice de modulation', 'dev', 'Moteur de synthèse actuel : soustractif/additif'],
  ['Phase vocoder (qualité studio sur grandes étirements)', 'dev', 'WSOLA opérationnel jusqu\'à ±4×'],
  ['Bus imbriqués, sidechain et routage libre', 'dev', 'Bus de groupes simples opérationnels'],
  ['Automation par effet et contrôleurs MIDI (CC)', 'dev', 'Volume et pan sont automatisables'],
  ['Éditeur de partitions et reconnaissance d\'accords', 'dev', 'Détection de tonalité opérationnelle'],
  ['Comping multi-prises automatisé', 'dev', 'Prises enregistrées et écoutables une à une'],
  ['Punch-in / enregistrement en boucle', 'dev', 'Boucle de lecture opérationnelle'],
];

function renderFeatureStatus() {
  const rows = FEATURES.map(f => {
    const badge = f[1] === 'ok' ? '<span class="status ok">● opérationnel</span>'
      : f[1] === 'partiel' ? '<span class="status partiel">◐ partiel</span>'
        : '<span class="status dev">◐ en développement</span>';
    return `<tr><td>${f[0]}</td><td>${badge}</td><td>${f[2]}</td></tr>`;
  }).join('');
  $('#featureStatus').innerHTML = `<table><thead><tr><th>Fonctionnalité</th><th>État</th><th>Détail</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ------------------------------------------------------------------ utilitaires
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ------------------------------------------------------------------ boucle UI
let lastLufs = -Infinity;
setInterval(() => {
  if (!engine.ctx) return;
  for (const meter of $$('[data-meter]')) {
    const id = meter.dataset.meter;
    const v = id === 'master' ? engine.masterLevel() : engine.level(id);
    meter.style.width = clamp(v * 100, 0, 100) + '%';
    meter.classList.toggle('hot', v > 0.92);
  }
  const lufs = engine.loudnessMomentary();
  if (Number.isFinite(lufs)) {
    lastLufs = lastLufs === -Infinity ? lufs : lastLufs * 0.8 + lufs * 0.2;
    $('#lufsDisplay').textContent = lastLufs.toFixed(1) + ' LUFS';
    $('#mstLufs').textContent = lastLufs.toFixed(1);
    $('#mixLufs').textContent = lastLufs.toFixed(1);
  }
  const pk = engine.peakDb();
  const pkTxt = Number.isFinite(pk) ? pk.toFixed(1) : '—';
  $('#mstPeak').textContent = pkTxt;
  $('#mixPeak').textContent = pkTxt;
  const lat = engine.ctx.outputLatency || engine.ctx.baseLatency;
  if (lat) $('#latDisplay').textContent = (lat * 1000).toFixed(1) + ' ms';
  if ($('#ws-mastering').classList.contains('active')) renderSpectrum();
  if (engine.playing) updatePlayhead();
}, 80);

// ---------------------------------------------------------------- initialisation
function init() {
  window.__novaBoot = 'initialisation…';
  makeDemo();
  buildKeyboard();
  renderSelects();
  renderFeatureStatus();
  refreshAll();
  renderTakes();
  updateHistoryUI();
  $('#verLabel').textContent = 'v1.2';
  $('#engineInfo').textContent = (window.AudioContext || window.webkitAudioContext) ? 'Web Audio · OfflineAudioContext' : 'Web Audio non supporté';
  $('#aboutText').textContent = 'NOVA STUDIO ULTIMATE — Create Without Limits. Station de production musicale modulaire : moteur audio Web (temps réel + rendu hors-ligne), composition assistée, mixage, mastering non destructif, laboratoire sonore et collaboration locale. Aucune fonction affichée comme opérationnelle n\'est simulée.';

  $('#timeline').addEventListener('scroll', () => {
    $('#trackHeaders').scrollTop = $('#timeline').scrollTop;
  });
  document.querySelector('.prcol').addEventListener('scroll', (e) => {
    $('#pianoKeys').scrollTop = e.target.scrollTop;
  });

  // transport
  $('#btnPlay').onclick = togglePlay;
  $('#btnStop').onclick = stop;
  $('#btnLoop').onclick = () => {
    proj().loop.enabled = !proj().loop.enabled;
    $('#btnLoop').classList.toggle('on', proj().loop.enabled);
    // sans région personnalisée, la boucle suit le clip sélectionné
    const c = selClip();
    if (proj().loop.enabled && c && (!proj().loop.end || proj().loop.end - proj().loop.start <= 0)) {
      proj().loop.start = c.startBeat; proj().loop.end = c.startBeat + c.lengthBeats;
    }
    engine.loop = { ...proj().loop };
    renderTimeline();
  };
  $('#btnMetro').onclick = () => {
    proj().metronome = !proj().metronome;
    $('#btnMetro').classList.toggle('on', proj().metronome);
    if (engine.playing) { engine.stop(); play(); }
  };
  $('#bpm').onchange = (e) => {
    snapshot();
    proj().bpm = clamp(parseFloat(e.target.value) || 120, 20, 300);
    e.target.value = proj().bpm;
    engine.setBPM(proj().bpm);
    if (engine.playing) { engine.stop(); play(); }
  };
  $('#timeSig').onchange = (e) => {
    const m = e.target.value.match(/^(\d{1,2})\/(\d{1,2})$/);
    if (!m) { e.target.value = proj().timeSig.join('/'); return; }
    snapshot();
    proj().timeSig = [parseInt(m[1]), parseInt(m[2])];
    renderTimeline(); renderPianoRoll();
  };
  $('#btnUndo').onclick = undo;
  $('#btnRedo').onclick = redo;
  $('#btnSave').onclick = () => saveProject(true);
  $('#btnLoad').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      if (/\.midi?$/i.test(f.name)) {
        snapshot();
        const added = importMidi(await f.arrayBuffer(), proj());
        refreshAll();
        flash(`${added} piste(s) MIDI importée(s).`);
      } else {
        await loadProjectJson(await f.text());
        flash('Projet chargé.');
      }
    } catch (err) { flash('Import impossible : ' + err.message); }
    e.target.value = '';
  };
  $('#btnExport').onclick = exportWav;
  $('#btnExportMidi').onclick = exportMidiFile;
  $('#btnExportHQ').onclick = exportWav;
  $('#btnExportStems').onclick = exportStems;
  $('#btnExportMp3').onclick = exportMp3;

  // production
  $('#btnAddTrack').onclick = () => {
    snapshot();
    const inst = $('#newTrackInst').value || 'piano';
    const t = addTrack(proj(), inst, 'midi');
    state.selTrackId = t.id; state.selClipId = null;
    refreshAll();
  };
  $('#btnAddAudioTrack').onclick = () => {
    snapshot();
    const t = addTrack(proj(), 'synth', 'audio', 'Piste audio ' + (proj().tracks.filter(x => x.type === 'audio').length + 1));
    state.selTrackId = t.id; refreshAll();
  };
  $('#btnDuplicateTrack').onclick = () => {
    const t = selTrack(); if (!t) return;
    snapshot();
    const copy = addTrack(proj(), t.instrument, t.type, t.name + ' (copie)');
    Object.assign(copy, { volume: t.volume, pan: t.pan, eqLow: t.eqLow, eqMid: t.eqMid, eqHigh: t.eqHigh, reverb: t.reverb, delay: t.delay, compression: t.compression });
    t.clips.forEach(c => {
      const nc = addClip(copy, c.startBeat, c.lengthBeats, c.type, c.name);
      nc.notes = c.notes.map(n => ({ ...n }));
      nc.buffer = c.buffer;
    });
    state.selTrackId = copy.id; refreshAll();
  };
  $('#btnAddTime').onclick = () => { snapshot(); proj().lengthBeats += 64; refreshAll(); };
  $('#zoom').oninput = (e) => { state.zoom = parseInt(e.target.value); renderTimeline(); renderPianoRoll(); };
  $('#snap').onchange = (e) => { state.snap = e.target.checked; };
  $('#btnMarker').onclick = () => {
    snapshot();
    const label = window.prompt('Nom du marqueur', 'Section ' + (proj().markers.length + 1));
    if (label) { addMarker(proj(), state.currentBeat, label); renderTimeline(); }
  };

  // règle : clic = position, glisser = boucle, alt+clic = marqueur
  const ruler = $('#ruler');
  ruler.onpointerdown = (e) => {
    const rect = ruler.getBoundingClientRect();
    const beat = Math.max(0, (e.clientX - rect.left) / state.zoom);
    if (e.altKey) {
      snapshot();
      const label = window.prompt('Nom du marqueur', 'Section ' + (proj().markers.length + 1));
      if (label) { addMarker(proj(), Math.round(beat), label); renderTimeline(); }
      return;
    }
    if (e.shiftKey) {
      const start = Math.round(beat * 4) / 4;
      const move = (ev) => {
        const b2 = Math.max(0, (ev.clientX - rect.left) / state.zoom);
        proj().loop = { enabled: true, start, end: Math.max(start + 0.25, Math.round(b2 * 4) / 4) };
        renderTimeline();
      };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); engine.loop = { ...proj().loop }; $('#btnLoop').classList.add('on'); if (engine.playing) { engine.stop(); play(); } };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      return;
    }
    seek(Math.round(beat * 4) / 4);
  };

  // inspecteur
  const bindRange = (sel, key, scale = 1, out = null, fmt = (v) => v) => {
    $(sel).oninput = (e) => {
      const t = selTrack(); if (!t) return;
      const raw = parseFloat(e.target.value);
      t[key] = raw / scale;
      if (out) $(out).textContent = fmt(raw);
      applyTrackParams(t);
    };
    $(sel).onchange = () => snapshot();
  };
  bindRange('#inspVol', 'volume', 100, '#oVol');
  bindRange('#inspPan', 'pan', 100, '#oPan', (v) => panLabel(v / 100));
  bindRange('#inspEqLow', 'eqLow', 1, '#oEqLow', v => v.toFixed(1));
  bindRange('#inspEqMid', 'eqMid', 1, '#oEqMid', v => v.toFixed(1));
  bindRange('#inspEqHigh', 'eqHigh', 1, '#oEqHigh', v => v.toFixed(1));
  bindRange('#inspComp', 'compression', 100, '#oComp');
  bindRange('#inspRev', 'reverb', 100, '#oRev');
  bindRange('#inspDel', 'delay', 100, '#oDel');
  $('#inspInst').onchange = (e) => { const t = selTrack(); if (!t) return; snapshot(); t.instrument = e.target.value; refreshAll(); };
  $('#btnMute').onclick = () => { const t = selTrack(); if (!t) return; snapshot(); t.muted = !t.muted; refreshAll(); };
  $('#btnSolo').onclick = () => { const t = selTrack(); if (!t) return; snapshot(); t.solo = !t.solo; refreshAll(); };
  $('#btnArm').onclick = () => { const t = selTrack(); if (!t) return; snapshot(); t.armed = !t.armed; refreshAll(); };
  $('#btnDelClip').onclick = () => {
    const t = selTrack(), c = selClip(); if (!t || !c) return;
    snapshot(); removeClip(t, c); state.selClipId = t.clips[0]?.id || null; refreshAll();
  };
  $('#btnDelTrack').onclick = () => {
    const t = selTrack(); if (!t) return;
    if (!window.confirm(`Supprimer la piste « ${t.name} » ? (Ctrl+Z permet de revenir en arrière)`)) return;
    snapshot(); proj().tracks = proj().tracks.filter(x => x !== t); engine.removeTrack(t.id);
    state.selTrackId = proj().tracks[0]?.id || null; state.selClipId = null; refreshAll();
  };
  $('#inspGroup').onchange = (e) => {
    const t = selTrack(); if (!t) return;
    snapshot();
    t.group = e.target.value || null;
    engine.syncRouting(proj());
    refreshAll();
  };
  $('#btnNewGroup').onclick = () => {
    const name = window.prompt('Nom du bus de groupe', 'Bus ' + ((proj().groups?.length || 0) + 1));
    if (!name) return;
    snapshot();
    addGroup(proj(), name);
    engine.init();
    engine.syncRouting(proj());
    refreshAll();
  };
  $('#btnApplyPreset').onclick = () => {
    const t = selTrack(); if (!t) return;
    const preset = CHAIN_PRESETS[$('#chainPreset').value];
    if (!preset) return;
    snapshot();
    Object.assign(t, preset);
    applyTrackParams(t);
    refreshAll();
    flash('Preset « ' + $('#chainPreset').value + ' » appliqué à ' + t.name + '.');
  };
  $('#btnAutoAdd').onclick = () => {
    const t = selTrack(); if (!t) return;
    snapshot();
    const param = $('#autoParam').value;
    const value = param === 'volume' ? t.volume : t.pan;
    setAutomationPoint(t, param, Math.round(state.currentBeat * 4) / 4, value);
    flash(`Point d'automatisation ${param} à ${state.currentBeat.toFixed(2)} temps.`);
  };
  $('#btnAutoClear').onclick = () => {
    const t = selTrack(); if (!t) return;
    snapshot(); t.automation = { volume: [], pan: [] }; flash('Automatisation effacée.');
  };

  // composition
  $('#btnQuantize').onclick = () => {
    const c = selClip(); if (!c) return; snapshot();
    const grid = parseFloat($('#gridSel').value);
    c.notes = quantize(c.notes, grid, parseFloat($('#qStrength').value) / 100);
    renderPianoRoll(); renderTimeline();
  };
  $('#btnHumanize').onclick = () => {
    const c = selClip(); if (!c) return; snapshot();
    c.notes = humanize(c.notes, 0.05, Date.now() & 0xffff);
    renderPianoRoll(); renderTimeline();
  };
  const transpose = (d) => {
    const c = selClip(); if (!c) return; snapshot();
    c.notes.forEach(n => n.pitch = clamp(n.pitch + d, 12, 120));
    renderPianoRoll(); renderTimeline();
    if (c.notes[0]) audition(c.notes[0].pitch, 0.3, 0.8);
  };
  $('#btnTransposeUp').onclick = () => transpose(1);
  $('#btnTransposeDown').onclick = () => transpose(-1);
  $('#btnClearNotes').onclick = () => { const c = selClip(); if (!c) return; snapshot(); c.notes = []; refreshAll(); };
  $('#btnHarmonize').onclick = () => {
    const c = selClip(); if (!c) return; snapshot();
    const root = parseInt($('#rootSel').value) || 0;
    const scale = $('#scaleSel').value;
    c.notes = c.notes.concat(harmonize(c.notes, 60 + root, scale, 2));
    c.notes.sort((a, b) => a.start - b.start);
    renderPianoRoll(); renderTimeline();
  };
  $('#btnArp').onclick = () => {
    const c = selClip(); if (!c) return; snapshot();
    const genre = $('#drumPattern').value || 'pop';
    const root = 60 + (parseInt($('#rootSel').value) || 0);
    c.notes = generateArp(genre, root, Math.max(1, Math.round(c.lengthBeats / 4)), 0.25, 'updown');
    renderPianoRoll(); renderTimeline();
  };
  $('#btnDetectKey').onclick = () => {
    const k = detectKey(proj());
    $('#rootSel').value = k.root;
    $('#scaleSel').value = k.scale === 'minor' ? 'minor' : 'major';
    flash('Tonalité détectée : ' + k.name);
  };
  $('#btnApplyDrums').onclick = () => {
    let c = selClip();
    const t = selTrack();
    if (!c || t?.instrument !== 'drum') {
      flash('Sélectionnez un clip sur une piste batterie.');
      return;
    }
    snapshot();
    c.notes = drumsToNotes(gridToPattern(state.stepPattern), Math.max(1, Math.round(c.lengthBeats / 4)), parseFloat($('#swing').value) / 100);
    refreshAll();
    flash(`${c.notes.length} coups écrits dans « ${c.name} ».`);
  };
  $('#btnAddDrumTrack').onclick = () => {
    snapshot();
    const t = addTrack(proj(), 'drum', 'midi', 'Batterie');
    const c = addClip(t, Math.floor(state.currentBeat / 4) * 4, 16, 'midi', 'Pattern');
    c.notes = drumsToNotes(gridToPattern(state.stepPattern), 4, 0);
    state.selTrackId = t.id; state.selClipId = c.id;
    refreshAll();
  };

  // enregistrement
  $('#btnMicPerm').onclick = requestMic;
  $('#btnRecAudio').onclick = recordAudio;
  $('#btnRecMidi').onclick = toggleMidiCapture;
  $('#micGain').oninput = (e) => {
    $('#oMicGain').textContent = e.target.value;
    if (state.mic.monitorGain) state.mic.monitorGain.gain.value = parseInt(e.target.value) / 100;
  };
  $('#micMonitor').onchange = async (e) => {
    if (!state.mic.stream) await requestMic();
    if (!state.mic.stream) { e.target.checked = false; return; }
    engine.init();
    if (e.target.checked) {
      state.mic.monitorGain.gain.value = parseInt($('#micGain').value) / 100;
      state.mic.monitorGain.connect(engine.master);
    } else {
      try { state.mic.monitorGain.disconnect(); } catch (err) { /* ignoré */ }
    }
  };

  // mixage
  $('#masterVol').oninput = (e) => {
    proj().master.volume = parseInt(e.target.value) / 100;
    $('#oMasterVol').textContent = e.target.value;
    engine.setMaster(proj().master.volume);
  };
  $('#masterVol').onchange = () => snapshot();

  // mastering
  $('#btnAnalyze').onclick = () => {
    const issues = analyzeProject(proj());
    setReport('#masterReport', 'Analyse :\n• ' + issues.join('\n• '));
  };
  $('#btnSuggMaster').onclick = () => {
    const genre = detectKey(proj()).name;
    const s = suggestMastering($('#drumPattern').value || 'pop', $('#mTarget').value);
    $('#mCeil').value = s.ceiling; $('#mWidth').value = s.width; $('#mSat').value = s.saturation;
    $('#oCeil').textContent = s.ceiling.toFixed(1); $('#oWidth').textContent = s.width; $('#oSat').textContent = s.saturation;
    setReport('#masterReport', 'Suggestion NOVA (' + s.target + ') : ' + s.explanation + '\nCliquez « Activer la chaîne » pour appliquer (non destructif, réversible via A/B).');
  };
  $('#btnMasterOn').onclick = applyMastering;
  $('#btnMasterAB').onclick = () => {
    proj().master.mastering = !proj().master.mastering;
    engine.setMastering({ ...proj().master, enabled: !!proj().master.mastering });
    renderMastering();
    setReport('#masterReport', proj().master.mastering ? 'Chaîne A/B : traitement actif (B).' : 'Chaîne A/B : bypass (A) — signal direct.');
  };
  ['#mCeil', '#mWidth', '#mSat'].forEach((sel, i) => {
    $(sel).oninput = (e) => {
      const keys = ['ceiling', 'width', 'saturation'];
      const outs = ['#oCeil', '#oWidth', '#oSat'];
      proj().master[keys[i]] = parseFloat(e.target.value);
      $(outs[i]).textContent = keys[i] === 'ceiling' ? parseFloat(e.target.value).toFixed(1) : e.target.value;
      $('#mstCeil').textContent = proj().master.ceiling.toFixed(1);
      engine.setMastering({ ...proj().master, enabled: !!proj().master.mastering });
    };
    $(sel).onchange = () => snapshot();
  });

  // sound design
  $('#btnLoadSample').onclick = () => $('#sampleInput').click();
  $('#sampleInput').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await loadSampleFile(f); } catch (err) { setReport('#sndInfo', 'Décodage impossible : ' + err.message); }
    e.target.value = '';
  };
  $('#btnUseClipSample').onclick = () => {
    const c = selClip();
    if (!c || c.type !== 'audio') { setReport('#sndInfo', 'Sélectionnez un clip audio dans la timeline.'); return; }
    loadSampleFromClip(c);
  };
  $('#sndGain').oninput = () => { if (state.sample) sampleOp('gain'); };
  $('#sndStretch').oninput = (e) => { $('#oStretch').textContent = '×' + (e.target.value / 100).toFixed(2); };
  $('#sndPitchKeep').oninput = (e) => { $('#oPitchKeep').textContent = (e.target.value > 0 ? '+' : '') + e.target.value + ' dt'; };
  $('#btnSndStretch').onclick = () => sampleOp('stretch');
  $('#btnSndPitchKeep').onclick = () => sampleOp('pitchKeep');
  $('#btnSndNormalize').onclick = () => sampleOp('normalize');
  $('#btnSndReverse').onclick = () => sampleOp('reverse');
  $('#btnSndTrim').onclick = () => sampleOp('trim');
  $('#btnSndFade').onclick = () => sampleOp('fade');
  $('#btnSndPitch').onclick = () => sampleOp('pitch');
  $('#btnSndTransients').onclick = detectTransients;
  $('#btnSndApply').onclick = applySampleToClip;
  $('#btnSndExport').onclick = () => {
    if (!state.sample) return;
    download(engine.wavEncode(state.sample.buffer, 24), safeName(state.sample.name) + '_edite.wav');
  };

  // AI
  $('#btnAiGo').onclick = aiGenerate;
  $('#btnAiAccept').onclick = aiAccept;
  $('#btnAiCancel').onclick = aiCancel;
  $('#btnAiPreview').onclick = aiPreview;
  $('#aiInput').onkeydown = (e) => { if (e.key === 'Enter') aiGenerate(); };
  const chips = ['Progression gospel en Do majeur, 8 mesures', 'Batterie afrobeat et basse', 'Ambiance cinématographique avec cordes',
    'Analyse mon mixage', 'Arpège amapiano en La mineur', 'Paroles gospel sur l\'espoir'];
  $('#aiChips').innerHTML = chips.map(c => `<button class="chip">${escapeHtml(c)}</button>`).join('');
  $$('#aiChips .chip').forEach(b => b.onclick = () => { $('#aiInput').value = b.textContent; aiGenerate(); });

  // collaboration
  $('#btnAddComment').onclick = addComment;
  $('#commentInput').onkeydown = (e) => { if (e.key === 'Enter') addComment(); };
  $('#btnSaveVersion').onclick = saveVersion;
  $('#btnShare').onclick = () => {
    download(new Blob([serialize(proj())], { type: 'application/json' }), safeName(proj().name) + '_partage.nova.json');
  };

  // navigation
  $$('#workspaces button').forEach(b => b.onclick = () => switchWs(b.dataset.ws));

  // clavier
  const held = new Set();
  window.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(true); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const t = selTrack(), c = selClip();
      if (t && c) { e.preventDefault(); snapshot(); removeClip(t, c); state.selClipId = null; refreshAll(); }
      return;
    }
    if (e.key.toLowerCase() === 'r') { toggleMidiCapture(); return; }
    if (e.key.toLowerCase() === 'l') { $('#btnLoop').click(); return; }
    const pitch = KEYMAP[e.key.toLowerCase()];
    if (pitch !== undefined && !held.has(pitch)) { held.add(pitch); noteOn(pitch); }
  });
  window.addEventListener('keyup', (e) => {
    const pitch = KEYMAP[e.key.toLowerCase()];
    if (pitch !== undefined) { held.delete(pitch); noteOff(pitch); }
  });

  // boucle de lecture
  setInterval(autosave, 15000);
  window.addEventListener('beforeunload', () => { autosave(); });

  // récupération de session
  const auto = localStorage.getItem('nova:autosave');
  if (auto) {
    try {
      const data = JSON.parse(auto);
      const age = (Date.now() - data.at) / 60000;
      if (age < 60 * 24) {
        $('#autosaveInfo').innerHTML = `Session récupérable <button id="btnRestore" class="mini">Restaurer</button>`;
        $('#btnRestore').onclick = async () => {
          if (!window.confirm('Restaurer la session sauvegardée automatiquement ? (les prises audio ne sont pas incluses dans l\'autosave)')) return;
          snapshot();
          await loadProjectJson(data.json);
          $('#autosaveInfo').textContent = 'Session restaurée.';
        };
      }
    } catch (err) { /* autosave corrompu : ignoré */ }
  }
  const savedVersions = localStorage.getItem('nova:versions');
  if (savedVersions) { try { state.versions = JSON.parse(savedVersions); } catch (err) { state.versions = []; } }

  // premier clic : débloquer l'audio (politique navigateur)
  const unlock = () => { engine.init(); window.removeEventListener('pointerdown', unlock); };
  window.addEventListener('pointerdown', unlock);

  // Point d'entrée public (console, automatisation, tests)
  window.NOVA = {
    engine, state,
    get project() { return state.project; },
    actions: {
      play, stop, seek, undo, redo, switchWs, aiGenerate, aiAccept, aiCancel, aiPreview,
      exportMidi: exportMidiFile, renderMix: renderProjectWav, applyPlan, buildPlan,
      snapshot, refreshAll, sampleOp, detectTransients, addComment, saveVersion,
      applyMastering, togglePlay, encodeMp3, exportMp3,
    },
  };
  // Métadonnées de déploiement (GitHub Pages) : version réellement en ligne
  fetch('version.json', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(v => {
      if (!v) return;
      const d = new Date(v.date);
      $('#deployInfo').textContent = `en ligne : ${v.commit} · ${v.ref} · ${d.toLocaleString()}`;
    })
    .catch(() => { /* exécution locale : pas de version de déploiement */ });

  window.__novaBoot = 'prêt';
}

// l'étape de mise en page doit être terminée pour mesurer les canvas
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
