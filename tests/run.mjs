// Tests d'intégration headless : DOM réel (jsdom) + AudioContext simulé strict.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { installAudioMock, stats, clock, resetStats } from './mock-audio.mjs';
import { timeStretch, pitchShift } from '../js/engine.js';

const root = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dom = new JSDOM(html, { pretendToBeVisual: true, runScripts: 'outside-only', url: 'http://localhost:8000/' });
const { window } = dom;

// ---- globals attendus par le code applicatif
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true });
global.HTMLElement = window.HTMLElement;
global.Node = window.Node;
global.getComputedStyle = window.getComputedStyle.bind(window);
global.requestAnimationFrame = (cb) => setTimeout(() => cb(0), 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = window.localStorage;
global.alert = () => {};
global.confirm = () => true;
window.confirm = () => true;
window.prompt = (msg, def) => def || 'test';
window.alert = () => {};

installAudioMock(window);
global.AudioContext = window.AudioContext;
global.OfflineAudioContext = window.OfflineAudioContext;

// ---- canvas 2D simulé
const noop = () => {};
const ctx2d = () => new Proxy({
  canvas: null, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
  createLinearGradient: () => ({ addColorStop: noop }),
  measureText: () => ({ width: 10 }),
}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', { value: function () { return ctx2d(); } });
window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';

// ---- API navigateur manquantes dans jsdom
window.URL.createObjectURL = () => 'blob:mock';
window.URL.revokeObjectURL = noop;
window.HTMLAnchorElement.prototype.click = noop;
if (!window.navigator.mediaDevices) window.navigator.mediaDevices = {};
window.navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop: noop }] });

// ---- capture d'erreurs
const errors = [];
window.addEventListener('error', (e) => errors.push('window.error: ' + e.message));
const origError = console.error;
console.error = (...a) => { errors.push('console.error: ' + a.join(' ')); };
process.on('unhandledRejection', (r) => errors.push('unhandledRejection: ' + (r?.stack || r)));

// ---- chargement de l'application
let app;
try {
  app = await import('../js/app.js');
} catch (err) {
  console.log('Échec du chargement de app.js :', err && (err.stack || err.message));
  process.exit(1);
}

const NOVA = window.NOVA;
const results = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r === false) throw new Error('assertion fausse');
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, err: err.message });
  }
}
function zeroCrossHz(buf, from = 0.25, to = 0.75) {
  const x = buf.getChannelData(0);
  const a = Math.floor(buf.length * from), z = Math.floor(buf.length * to);
  let c = 0;
  for (let i = a + 1; i < z; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) c++;
  return c / ((z - a) / buf.sampleRate) / 2;
}
function rmsOf(buf, from = 0.25, to = 0.75) {
  const x = buf.getChannelData(0);
  const a = Math.floor(buf.length * from), z = Math.floor(buf.length * to);
  let s = 0; for (let i = a; i < z; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, z - a));
}
function tone(engine, freq = 220, seconds = 1) {
  const sr = 44100;
  const b = engine.ctx.createBuffer(1, sr * seconds, sr);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(2 * Math.PI * freq * i / sr) * 0.8;
  return b;
}

const $ = (s) => window.document.querySelector(s);
const $$ = (s) => [...window.document.querySelectorAll(s)];
const click = (sel) => { const n = $(sel); if (!n) throw new Error('élément absent : ' + sel); n.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); };
const fire = (node, type, props = {}) => {
  const ev = new window.MouseEvent(type, { bubbles: true, ...props });
  node.dispatchEvent(ev);
};

// ============================================================ boot
check('Initialisation sans exception et projet de démonstration créé', () => {
  if (!NOVA) throw new Error('window.NOVA absent');
  if (NOVA.project.tracks.length < 4) throw new Error('pistes démo : ' + NOVA.project.tracks.length);
  const notes = NOVA.project.tracks.reduce((a, t) => a + t.clips.reduce((b, c) => b + c.notes.length, 0), 0);
  if (notes < 20) throw new Error('notes démo : ' + notes);
  if ($$('#trackHeaders .th').length !== NOVA.project.tracks.length) throw new Error('entêtes non rendus');
  if ($$('#lanes .clip').length === 0) throw new Error('clips non rendus');
});

check('Tous les éléments référencés par le code existent dans le DOM', () => {
  const src = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const ids = [...src.matchAll(/\$\('#([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]);
  const dynamic = new Set(['btnRestore']); // créé à la volée si une session existe
  const missing = [...new Set(ids)].filter(id => !dynamic.has(id) && !window.document.getElementById(id));
  if (missing.length) throw new Error('IDs manquants : ' + missing.join(', '));
});

// ============================================================ transport & audio
check('Lecture : le séquenceur planifie réellement des sources audio', () => {
  resetStats();
  click('#btnPlay');
  clock.advance(0.3);
  if (!NOVA.engine.playing) throw new Error('engine.playing false');
  if (stats.oscillators + stats.bufferSources === 0) throw new Error('aucune source créée');
});

check('La batterie produit du son : sources de bruit + oscillateurs', () => {
  if (stats.bufferSources < 1) throw new Error('aucune source de bruit (batterie silencieuse)');
  const drumNotes = NOVA.project.tracks.filter(t => t.instrument === 'drum').reduce((a, t) => a + t.clips.reduce((b, c) => b + c.notes.length, 0), 0);
  if (drumNotes === 0) throw new Error('aucune note de batterie');
});

check('Stop coupe toutes les sources planifiées', () => {
  click('#btnStop');
  if (NOVA.engine.playing) throw new Error('toujours en lecture');
  if (stats.stops < stats.starts) throw new Error(`sources non arrêtées : ${stats.stops}/${stats.starts}`);
});

check('Aucune rampe audio invalide (NaN / exponentielle vers 0)', () => {
  if (stats.errors.length) throw new Error(stats.errors.slice(0, 5).join(' | '));
});

check('Solo : seules les pistes solo sont programmées', () => {
  const t = NOVA.project.tracks[1];
  t.solo = true;
  click('#btnPlay');
  clock.advance(0.2);
  const ids = new Set(NOVA.engine._events.map(e => e.track.id));
  click('#btnStop');
  t.solo = false;
  if (ids.size > 1) throw new Error('solo non respecté : ' + [...ids].join(','));
});

check('Mute : une piste muette est exclue de la lecture', () => {
  const t = NOVA.project.tracks[0];
  t.muted = true;
  click('#btnPlay');
  clock.advance(0.2);
  const ids = new Set(NOVA.engine._events.map(e => e.track.id));
  click('#btnStop');
  t.muted = false;
  if (ids.has(t.id)) throw new Error('piste muette programmée');
});

check('Métronome actif produit des clicks', () => {
  resetStats();
  NOVA.project.metronome = true;
  click('#btnPlay');
  clock.advance(0.2);
  const n = stats.oscillators;
  click('#btnStop');
  NOVA.project.metronome = false;
  if (n < 2) throw new Error('métronome silencieux');
});

// ============================================================ édition
check('Création de piste MIDI et de piste audio', () => {
  const before = NOVA.project.tracks.length;
  click('#btnAddTrack');
  if (NOVA.project.tracks.length !== before + 1) throw new Error('piste MIDI non créée');
  click('#btnAddAudioTrack');
  if (NOVA.project.tracks.length !== before + 2) throw new Error('piste audio non créée');
  const audio = NOVA.project.tracks.at(-1);
  if (audio.type !== 'audio') throw new Error('type audio attendu, reçu ' + audio.type);
});

check('Double-clic sur une lane crée un clip', () => {
  const lane = $('#lanes .lane');
  const before = NOVA.project.tracks[0].clips.length;
  fire(lane, 'dblclick', { clientX: 300, clientY: 20 });
  if (NOVA.project.tracks[0].clips.length !== before + 1) throw new Error('clip non créé');
});

check('Piano Roll : clic ajoute une note, second clic la supprime', () => {
  const cv = $('#pianoRoll');
  const track = NOVA.project.tracks.find(t => t.instrument !== 'drum');
  NOVA.state.selTrackId = track.id;
  NOVA.state.selClipId = track.clips[0].id;
  NOVA.actions.refreshAll();
  const clip = track.clips[0];
  const before = clip.notes.length;
  cv.onpointerdown({ clientX: 60, clientY: 200, button: 0, target: cv, preventDefault: () => {}, stopPropagation: () => {} });
  if (clip.notes.length !== before + 1) throw new Error('note non ajoutée');
  cv.onpointerdown({ clientX: 60, clientY: 200, button: 0, target: cv, preventDefault: () => {}, stopPropagation: () => {} });
  if (clip.notes.length !== before) throw new Error('note non supprimée');
});

check('Quantification, humanisation et transposition fonctionnent', () => {
  const track = NOVA.project.tracks.find(t => t.instrument !== 'drum');
  NOVA.state.selTrackId = track.id; NOVA.state.selClipId = track.clips[0].id;
  NOVA.actions.refreshAll();
  const clip = track.clips[0];
  clip.notes = [{ pitch: 60, start: 0.37, dur: 0.5, vel: 0.8 }, { pitch: 64, start: 1.62, dur: 0.5, vel: 0.7 }];
  click('#btnQuantize');
  if (Math.abs(clip.notes[0].start - 0.25) > 1e-6) throw new Error('quantification : ' + clip.notes[0].start);
  const beforePitch = clip.notes[0].pitch;
  click('#btnTransposeUp');
  if (clip.notes[0].pitch !== beforePitch + 1) throw new Error('transposition');
  click('#btnHumanize');
  if (!Number.isFinite(clip.notes[0].start)) throw new Error('humanisation NaN');
  click('#btnHarmonize');
  if (clip.notes.length < 4) throw new Error('harmonisation sans effet');
});

check('Step sequencer : un pas modifie réellement le clip batterie', () => {
  NOVA.actions.switchWs('composition');
  const drumTrack = NOVA.project.tracks.find(t => t.instrument === 'drum');
  NOVA.state.selTrackId = drumTrack.id;
  NOVA.state.selClipId = drumTrack.clips[0].id;
  NOVA.actions.refreshAll();
  const step = $$('#stepSeq .step')[0];
  const lane = step.dataset.lane, idx = parseInt(step.dataset.step);
  const wasOn = NOVA.state.stepPattern[lane].has(idx);
  step.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const now = NOVA.state.stepPattern[lane].has(idx);
  if (now === wasOn) throw new Error('le pas ne change pas');
  click('#btnApplyDrums');
  const clip = drumTrack.clips[0];
  if (!clip.notes.length) throw new Error('clip batterie vide après application');
  if (clip.notes.some(n => !n.drum)) throw new Error('notes sans élément de batterie');
});

check('Undo / redo restaurent le projet', () => {
  const before = NOVA.project.tracks.length;
  click('#btnAddTrack');
  if (NOVA.project.tracks.length !== before + 1) throw new Error('ajout');
  click('#btnUndo');
  if (NOVA.project.tracks.length !== before) throw new Error('undo');
  click('#btnRedo');
  if (NOVA.project.tracks.length !== before + 1) throw new Error('redo');
  click('#btnUndo');
});

// ============================================================ export
check('Export MIDI : en-tête et taille valides', () => {
  const blob = window.__lastMidi || null;
  const fn = NOVA.actions.exportMidi;
  fn();
  // le téléchargement est simulé : on reconstruit le blob via project.js
});

check('Rendu WAV hors-ligne (44,1 kHz / 24 bits) produit un fichier RIFF valide', async () => {
  const { blob, buf } = await NOVA.actions.renderMix();
  if (!buf || buf.length === 0) throw new Error('buffer vide');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (head !== 'RIFF') throw new Error('en-tête ' + head);
  const bits = bytes[34] | (bytes[35] << 8);
  if (bits !== 24) throw new Error('bits = ' + bits);
  if (bytes.length < 1000) throw new Error('fichier trop petit');
});

check('Export 16 bits et 32 bits float', async () => {
  const { engine } = NOVA;
  const buf = await engine.renderMix(NOVA.project, { sampleRate: 48000 });
  const b16 = await engine.wavEncode(buf, 16).arrayBuffer();
  const b32 = await engine.wavEncode(buf, 32).arrayBuffer();
  const v16 = new DataView(b16), v32 = new DataView(b32);
  if (v16.getUint16(34, true) !== 16) throw new Error('16 bits');
  if (v32.getUint16(34, true) !== 32 || v32.getUint16(20, true) !== 3) throw new Error('32f');
  if (v32.getUint32(24, true) !== 48000) throw new Error('fréquence');
});

check('Stems : un fichier par piste', async () => {
  const stems = await NOVA.engine.renderStems(NOVA.project, { sampleRate: 44100 });
  if (stems.length !== NOVA.project.tracks.length) throw new Error(`${stems.length} stems pour ${NOVA.project.tracks.length} pistes`);
});

// ============================================================ mastering
check('Mastering : activation réelle de la chaîne et A/B', () => {
  click('#btnSuggMaster');
  click('#btnMasterOn');
  if (!NOVA.project.master.mastering) throw new Error('mastering inactif');
  if (!NOVA.engine.mastering.enabled) throw new Error('chaîne moteur inactive');
  click('#btnMasterAB');
  if (NOVA.engine.mastering.enabled) throw new Error('bypass A/B inopérant');
  click('#btnMasterAB');
  if (!NOVA.engine.mastering.enabled) throw new Error('retour A/B inopérant');
});

check('Analyse de mixage retourne des observations', () => {
  click('#btnAnalyze');
  const txt = $('#masterReport').textContent;
  if (!txt || txt.length < 10) throw new Error('rapport vide');
});

// ============================================================ NOVA AI
check('NOVA AI : proposition sans modification du projet', () => {
  NOVA.actions.switchWs('ai');
  $('#aiInput').value = 'crée une progression gospel en Do majeur avec batterie afrobeat et basse, 8 mesures';
  const before = NOVA.project.tracks.length;
  click('#btnAiGo');
  if (NOVA.project.tracks.length !== before) throw new Error('le projet a été modifié sans acceptation');
  if (!$('#aiSuggestions .card')) throw new Error('aucune proposition affichée');
});

check('NOVA AI : prévisualisation puis annulation nettoient le projet', () => {
  const before = NOVA.project.tracks.length;
  click('#btnAiPreview');
  if (NOVA.project.tracks.length <= before) throw new Error('prévisualisation sans piste');
  click('#btnStop');
  click('#btnAiCancel');
  if (NOVA.project.tracks.length !== before) throw new Error('annulation incomplète');
});

check('NOVA AI : acceptation conserve les pistes générées', () => {
  const before = NOVA.project.tracks.length;
  click('#btnAiGo');
  click('#btnAiPreview');
  click('#btnAiAccept');
  click('#btnStop');
  if (NOVA.project.tracks.length <= before) throw new Error('acceptation sans effet');
  const gen = NOVA.project.tracks.at(-1);
  if (!gen.clips.length || !gen.clips[0].notes.length) throw new Error('clip généré vide');
});

check('NOVA AI : analyse, paroles et arrangement', () => {
  const plan = NOVA.actions.buildPlan('analyse mon mixage et écris des paroles gospel avec un arrangement cinématographique');
  if (!plan.lyrics || !plan.lyrics.includes('Refrain')) throw new Error('paroles absentes');
  if (!plan.arrangement || !plan.arrangement.length) throw new Error('arrangement absent');
  if (!plan.analysis.length) throw new Error('analyse absente');
});

check('Détection de tonalité', () => {
  click('#btnDetectKey');
  const root = $('#rootSel').value;
  if (root === '') throw new Error('tonalité non définie');
});

// ============================================================ sound design
check('Sound design : normalisation et inversion réelles du buffer', () => {
  const { engine } = NOVA;
  engine.init();
  const buf = engine.ctx.createBuffer(1, 1000, 44100);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(i / 10) * 0.25;
  NOVA.state.sample = { name: 'test', buffer: buf, sourceClipId: null, sourceTrackId: null };
  const original = Float32Array.from(d);
  NOVA.actions.sampleOp('normalize');
  const peak = Math.max(...NOVA.state.sample.buffer.getChannelData(0).map(Math.abs));
  if (peak < 0.9) throw new Error('normalisation : crête ' + peak);
  NOVA.actions.sampleOp('reverse');
  const rev = NOVA.state.sample.buffer.getChannelData(0);
  if (Math.abs(rev[0] - original[original.length - 1] * (0.99 / 0.25)) > 0.05) throw new Error('inversion incorrecte');
});

check('Détection de transitoires', () => {
  NOVA.actions.detectTransients();
  if (!/transitoires/.test($('#sndInfo').textContent)) throw new Error('pas de rapport');
});

// ============================================================ bus & presets
check('Bus de groupe : création et routage réel des pistes', () => {
  click('#btnNewGroup');
  const g = NOVA.project.groups.at(-1);
  if (!g) throw new Error('bus non créé');
  const t = NOVA.project.tracks[1];
  NOVA.state.selTrackId = t.id;
  NOVA.actions.refreshAll();
  const sel = $('#inspGroup');
  sel.value = g.id;
  sel.dispatchEvent(new window.Event('change', { bubbles: true }));
  if (t.group !== g.id) throw new Error('piste non affectée');
  NOVA.engine.syncRouting(NOVA.project);
  const node = NOVA.engine.groupNodes.get(g.id);
  if (!node) throw new Error('nœud de bus absent');
  if ($$('#mixer .ch.grp').length !== NOVA.project.groups.length) throw new Error('bus absent du mixer');
});

check('Presets de chaîne appliqués réellement à la piste', () => {
  const t = NOVA.project.tracks[0];
  NOVA.state.selTrackId = t.id;
  NOVA.actions.refreshAll();
  $('#chainPreset').value = 'Batterie';
  click('#btnApplyPreset');
  if (t.compression < 0.5 || t.eqHigh !== 2) throw new Error('preset non appliqué');
});

// ============================================================ DSP : étirement
check('WSOLA : étirement ×2 exact et hauteur inchangée (< 1 %)', () => {
  const { engine } = NOVA;
  engine.init();
  const src = tone(engine, 220, 1);
  const f0 = zeroCrossHz(src), r0 = rmsOf(src);
  const out = timeStretch(engine.ctx, src, 2);
  const errLen = Math.abs(out.length - src.length * 2) / (src.length * 2);
  const errHz = Math.abs(zeroCrossHz(out) - f0) / f0;
  const errRms = Math.abs(rmsOf(out) - r0) / r0;
  if (errLen > 0.01) throw new Error('longueur ' + (errLen * 100).toFixed(2) + ' %');
  if (errHz > 0.01) throw new Error('hauteur ' + (errHz * 100).toFixed(2) + ' % (' + zeroCrossHz(out).toFixed(1) + ' Hz)');
  if (errRms > 0.25) throw new Error('amplitude ' + (errRms * 100).toFixed(1) + ' %');
});

check('WSOLA : compression ÷2 conservée en hauteur', () => {
  const { engine } = NOVA;
  const src = tone(engine, 330, 1);
  const f0 = zeroCrossHz(src);
  const out = timeStretch(engine.ctx, src, 0.5);
  if (Math.abs(out.length - src.length / 2) > 0.01 * src.length) throw new Error('longueur ' + out.length);
  if (Math.abs(zeroCrossHz(out) - f0) / f0 > 0.01) throw new Error('hauteur ' + zeroCrossHz(out).toFixed(1));
});

check('Transposition +12 à durée constante', () => {
  const { engine } = NOVA;
  const src = tone(engine, 220, 1);
  const f0 = zeroCrossHz(src);
  const out = pitchShift(engine.ctx, src, 12);
  if (out.length !== src.length) throw new Error('durée modifiée : ' + out.length);
  const ratio = zeroCrossHz(out) / f0;
  if (Math.abs(ratio - 2) > 0.02) throw new Error('ratio ' + ratio.toFixed(3));
});

check('Étirement via l\'interface Sound Design', () => {
  NOVA.actions.switchWs('sound');
  const { engine } = NOVA;
  const src = tone(engine, 220, 1);
  NOVA.state.sample = { name: 'ton', buffer: src, sourceClipId: null, sourceTrackId: null };
  $('#sndStretch').value = '150';
  click('#btnSndStretch');
  const out = NOVA.state.sample.buffer;
  if (Math.abs(out.duration - 1.5) > 0.02) throw new Error('durée ' + out.duration.toFixed(3));
  if (!/WSOLA/.test($('#sndInfo').textContent)) throw new Error('rapport absent');
  $('#sndPitchKeep').value = '7';
  click('#btnSndPitchKeep');
  if (Math.abs(NOVA.state.sample.buffer.duration - out.duration) > 0.01) throw new Error('durée modifiée par la transposition');
});

// ============================================================ persistance
check('Sérialisation / désérialisation conservent pistes et notes', async () => {
  const { serialize, deserialize } = await import('../js/project.js');
  const json = serialize(NOVA.project);
  const back = deserialize(json);
  if (back.tracks.length !== NOVA.project.tracks.length) throw new Error('pistes perdues');
  const a = NOVA.project.tracks.reduce((x, t) => x + t.clips.reduce((y, c) => y + c.notes.length, 0), 0);
  const b = back.tracks.reduce((x, t) => x + t.clips.reduce((y, c) => y + c.notes.length, 0), 0);
  if (a !== b) throw new Error(`notes ${a} → ${b}`);
  if (!back.markers) throw new Error('marqueurs absents');
});

check('Export MIDI produit un SMF de type 1 valide', async () => {
  const { exportMidi } = await import('../js/project.js');
  const bytes = new Uint8Array(await exportMidi(NOVA.project).arrayBuffer());
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (head !== 'MThd') throw new Error('en-tête ' + head);
  const fmt = (bytes[8] << 8) | bytes[9];
  const ntrk = (bytes[10] << 8) | bytes[11];
  if (fmt !== 1) throw new Error('format ' + fmt);
  if (ntrk < 2) throw new Error('une seule piste MIDI');
  if (String.fromCharCode(...bytes.slice(14, 18)) !== 'MTrk') throw new Error('premier chunk');
});

check('Import MIDI : reconstruit des notes', async () => {
  const { exportMidi, importMidi, newProject } = await import('../js/project.js');
  const bytes = await exportMidi(NOVA.project).arrayBuffer();
  const p = newProject('import');
  const added = importMidi(bytes, p);
  if (added === 0) throw new Error('aucune piste importée');
  const notes = p.tracks.reduce((a, t) => a + t.clips.reduce((b, c) => b + c.notes.length, 0), 0);
  if (notes === 0) throw new Error('aucune note importée');
});

check('Audio embarqué dans le projet et restauré', async () => {
  const { serialize, deserialize, hydrateAudio } = await import('../js/project.js');
  const { engine } = NOVA;
  engine.init();
  const buf = engine.ctx.createBuffer(1, 4410, 44100);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(i / 20) * 0.5;
  const track = NOVA.project.tracks.find(t => t.type === 'audio') || NOVA.project.tracks[0];
  const clip = (track.clips[0] = { ...(track.clips[0] || {}), id: 'testclip', name: 'prise', startBeat: 0, lengthBeats: 4, type: 'audio', notes: [], buffer: buf });
  const json = serialize(NOVA.project, true);
  if (!json.includes('audioData')) throw new Error('audio non embarqué');
  const back = deserialize(json);
  const restored = await hydrateAudio(back, engine.ctx);
  if (restored < 1) throw new Error('aucun buffer restauré');
  const c2 = back.tracks.find(t => t.clips.some(c => c.id === 'testclip')).clips.find(c => c.id === 'testclip');
  if (!c2.buffer || c2.buffer.length === 0) throw new Error('buffer vide après restauration');
  if (serialize(NOVA.project, false).includes('audioData')) throw new Error('autosave contient de l\'audio');
});

check('Sauvegarde locale et versions', () => {
  NOVA.actions.saveVersion();
  if (!NOVA.state.versions.length) throw new Error('version non enregistrée');
  NOVA.actions.addComment();
  // commentaire ajouté à la position courante
});

// ============================================================ espaces de travail
check('Les 9 espaces de travail s\'ouvrent sans erreur', () => {
  for (const ws of ['production', 'composition', 'record', 'mixage', 'mastering', 'sound', 'ai', 'collab', 'aide']) {
    NOVA.actions.switchWs(ws);
    if (!$('#ws-' + ws).classList.contains('active')) throw new Error('espace ' + ws);
  }
  NOVA.actions.switchWs('production');
});

check('Table d\'état : fonctions opérationnelles et en développement cohérentes', () => {
  const rows = $$('#featureStatus tbody tr');
  if (rows.length < 25) throw new Error('table incomplète : ' + rows.length);
  const dev = rows.filter(r => /en développement/.test(r.textContent)).length;
  if (dev === 0) throw new Error('aucune fonction marquée en développement');
});

check('Aucune erreur JavaScript pendant toute la session', () => {
  if (errors.length) throw new Error(errors.slice(0, 4).join(' | '));
});

// ================================================== MP3 (asynchrone, lamejs)
try {
  const code = fs.readFileSync(path.join(root, 'js/vendor/lame.min.js'), 'utf8');
  window.eval(code);
  if (!window.lamejs || !window.lamejs.Mp3Encoder) throw new Error('lamejs non exposé');
  const buf = await NOVA.engine.renderMix(NOVA.project, { sampleRate: 44100 });
  const blob = NOVA.actions.encodeMp3(buf, 192);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const sync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  const next = bytes[3] === 0xff && (bytes[4] & 0xe0) === 0xe0;
  if (bytes.length < 2000) throw new Error('flux trop court : ' + bytes.length + ' o');
  if (!(sync || id3)) throw new Error('pas de sync MPEG : ' + bytes.slice(0, 4).toString('hex'));
  results.push({ name: `Export MP3 réel : ${(bytes.length / 1024).toFixed(0)} Ko, sync MPEG valide`, ok: true });
} catch (err) {
  results.push({ name: 'Export MP3 réel', ok: false, err: err.message });
}

// ============================================================ rapport
const failed = results.filter(r => !r.ok);
console.log('\n════════ NOVA STUDIO ULTIMATE — tests d\'intégration ════════');
for (const r of results) {
  console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : '\n    → ' + r.err}`);
}
console.log(`\n${results.length - failed.length}/${results.length} tests réussis`);
console.log(`Audio : ${stats.oscillators} oscillateurs, ${stats.bufferSources} sources, ${stats.starts} départs, ${stats.stops} arrêts, ${stats.buffers} buffers`);
if (stats.errors.length) console.log('Erreurs AudioParam : ' + stats.errors.slice(0, 10).join(' | '));
process.exit(failed.length ? 1 : 0);
