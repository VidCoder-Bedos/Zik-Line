// NOVA STUDIO ULTIMATE — Application (UI + orchestration)
// Moteur : js/engine.js · Modèle : js/project.js · IA : js/ai.js

import { AudioEngine } from './engine.js';
import { INSTRUMENTS, newProject, addTrack, addClip, serialize, deserialize, exportMidi } from './project.js';
import { generateChords, generateMelody, generateBass, getDrumPattern, drumsToNotes, analyzeProject, parseInstruction, SCALES, noteName } from './ai.js';

const $ = (s) => document.querySelector(s);
const engine = new AudioEngine();
let project = newProject();
let selTrack = null, selClip = null;
let zoom = 48; // px par temps (beat)
let pendingAi = null; // suggestion IA en attente d'acceptation
let bpm = 120;

const beatToX = (b) => b * zoom;
const xToBeat = (x) => Math.max(0, Math.round((x / zoom) * 4) / 4);

function ensureDemo() {
  if (project.tracks.length) return;
  const drums = addTrack(project, 'drum'); drums.name = 'Batterie';
  const dc = addClip(drums, 0, 16);
  dc.notes = drumsToNotes(getDrumPattern('afrobeat'), 4);
  const bass = addTrack(project, 'bass'); bass.name = 'Basse';
  const bc = addClip(bass, 0, 16);
  bc.notes = generateBass('afrobeat', 48, 4);
  const keys = addTrack(project, 'epiano'); keys.name = 'Clavier';
  const kc = addClip(keys, 0, 16);
  kc.notes = generateChords('afrobeat', 60, 4);
  const lead = addTrack(project, 'lead'); lead.name = 'Mélodie';
  const lc = addClip(lead, 0, 16);
  lc.notes = generateMelody('afrobeat', 60, 'minor', 4);
  selTrack = keys; selClip = kc;
}

// ---------- Rendu timeline ----------
function renderTimeline() {
  const headers = $('#trackHeaders'), lanes = $('#lanes'), ruler = $('#ruler');
  headers.innerHTML = ''; lanes.innerHTML = ''; ruler.innerHTML = '';
  const totalW = project.lengthBeats * zoom;
  ruler.style.width = totalW + 'px'; lanes.style.width = totalW + 'px';
  for (let b = 0; b < project.lengthBeats; b += 4) {
    const m = document.createElement('div');
    m.style.cssText = `position:absolute;left:${beatToX(b)}px;font-size:10px;color:#8a90a3;padding:2px`;
    m.textContent = 'M' + (b / 4 + 1); ruler.appendChild(m);
  }
  project.tracks.forEach(track => {
    const th = document.createElement('div');
    th.className = 'th' + (track === selTrack ? ' sel' : '');
    th.innerHTML = `<b>${track.name}</b><br><span style="color:#8a90a3">${INSTRUMENTS.find(i => i.id === track.instrument)?.name || ''}</span><div class="meter"><i data-meter="${track.id}"></i></div>`;
    th.onclick = () => { selTrack = track; renderTimeline(); renderInspector(); };
    headers.appendChild(th);
    const lane = document.createElement('div');
    lane.className = 'lane';
    lane.ondblclick = (e) => {
      const rect = lane.getBoundingClientRect();
      const beat = xToBeat(e.clientX - rect.left);
      const clip = addClip(track, beat, 4, track.type);
      selTrack = track; selClip = clip; renderTimeline(); renderInspector();
    };
    track.clips.forEach(clip => {
      const el = document.createElement('div');
      el.className = `clip ${clip.type}` + (clip === selClip ? ' sel' : '');
      el.style.left = beatToX(clip.startBeat) + 'px';
      el.style.width = Math.max(30, beatToX(clip.lengthBeats)) + 'px';
      el.textContent = clip.name;
      el.onclick = (e) => { e.stopPropagation(); selTrack = track; selClip = clip; renderTimeline(); renderInspector(); };
      el.ondblclick = (e) => { e.stopPropagation(); selTrack = track; selClip = clip; switchWs('composition'); renderPianoRoll(); };
      // Drag horizontal
      el.onmousedown = (e) => {
        const startX = e.clientX, orig = clip.startBeat;
        const move = (ev) => { clip.startBeat = Math.max(0, orig + (ev.clientX - startX) / zoom); el.style.left = beatToX(clip.startBeat) + 'px'; };
        const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); renderTimeline(); };
        window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
      };
      lane.appendChild(el);
    });
    lanes.appendChild(lane);
  });
  $('#trackInfo').textContent = `${project.tracks.length} piste(s) · ${project.tracks.reduce((a, t) => a + t.clips.length, 0)} clip(s)`;
}

function renderInspector() {
  const t = selTrack;
  $('#inspName').textContent = t ? t.name : '—';
  const sel = $('#inspInst');
  sel.innerHTML = INSTRUMENTS.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
  if (!t) return;
  sel.value = t.instrument;
  $('#inspVol').value = t.volume * 100; $('#inspPan').value = t.pan * 50;
  $('#inspEqLow').value = t.eqLow; $('#inspEqMid').value = t.eqMid; $('#inspEqHigh').value = t.eqHigh;
  $('#inspRev').value = t.reverb * 100; $('#inspDel').value = t.delay * 100; $('#inspComp').value = t.compression * 100;
  $('#btnArm').textContent = t.armed ? '● Armée' : '● Armement';
  $('#btnMute').textContent = t.muted ? 'Unmute' : 'Mute';
  $('#btnSolo').textContent = t.solo ? 'Unsolo' : 'Solo';
}

function applyTrackParams() {
  if (!selTrack || !engine.ctx) return;
  engine.setTrackParams(selTrack.id, {
    volume: selTrack.volume, pan: selTrack.pan,
    eqLow: selTrack.eqLow, eqMid: selTrack.eqMid, eqHigh: selTrack.eqHigh,
    reverb: selTrack.reverb, delay: selTrack.delay, compression: selTrack.compression,
  });
}

// ---------- Piano Roll ----------
const PR_TOP = 84, PR_BOT = 36, PR_H = 18;
function renderPianoRoll() {
  const cv = $('#pianoRoll'), ctx = cv.getContext('2d');
  const wrap = $('#pianoRollWrap');
  cv.width = wrap.clientWidth - 56; cv.height = (PR_TOP - PR_BOT + 1) * PR_H;
  const keys = $('#pianoKeys'); keys.innerHTML = '';
  for (let p = PR_TOP; p >= PR_BOT; p--) {
    const k = document.createElement('div'); k.className = 'pk'; k.textContent = noteName(p);
    k.onclick = () => previewNote(p); keys.appendChild(k);
  }
  ctx.fillStyle = '#0a0c10'; ctx.fillRect(0, 0, cv.width, cv.height);
  const clip = selClip;
  if (!clip) { ctx.fillStyle = '#8a90a3'; ctx.fillText('Sélectionnez un clip MIDI', 20, 30); return; }
  const beatW = zoom;
  for (let b = 0; b < clip.lengthBeats; b++) {
    ctx.fillStyle = b % 4 === 0 ? '#1a1d27' : '#101218';
    ctx.fillRect(b * beatW, 0, beatW, cv.height);
  }
  for (let p = PR_BOT; p <= PR_TOP; p++) {
    const y = (PR_TOP - p) * PR_H;
    if (p % 12 === 0) { ctx.fillStyle = '#232733'; ctx.fillRect(0, y, cv.width, 1); }
  }
  for (const n of clip.notes) {
    const y = (PR_TOP - n.pitch) * PR_H;
    ctx.fillStyle = '#7c5cff';
    ctx.fillRect(n.start * beatW, y + 2, Math.max(6, n.dur * beatW - 2), PR_H - 4);
  }
  cv.onmousedown = (e) => {
    const rect = cv.getBoundingClientRect();
    const beat = Math.max(0, Math.round(((e.clientX - rect.left) / beatW) * 4) / 4);
    const pitch = PR_TOP - Math.floor((e.clientY - rect.top) / PR_H);
    if (pitch < PR_BOT || pitch > PR_TOP) return;
    const existing = clip.notes.find(n => n.pitch === pitch && Math.abs(n.start - beat) < 0.3);
    if (existing) { clip.notes = clip.notes.filter(n => n !== existing); }
    else clip.notes.push({ pitch, start: beat, dur: 0.5, vel: 0.8 });
    renderPianoRoll();
  };
  $('#prTitle').textContent = `Piano Roll — ${selTrack?.name || ''} / ${clip.name} (${clip.notes.length} notes)`;
}

function previewNote(pitch) {
  engine.init();
  engine.playNote(selTrack?.id || 'preview', pitch, engine.ctx.currentTime + 0.02, 0.5, 0.8, selTrack?.instrument || 'piano');
}

// ---------- Mixer ----------
function renderMixer() {
  const mix = $('#mixer'); mix.innerHTML = '';
  project.tracks.forEach(track => {
    const ch = document.createElement('div'); ch.className = 'ch';
    ch.innerHTML = `<b>${track.name}</b><div class="meter"><i data-meter="${track.id}"></i></div>
      <input type="range" min="0" max="100" value="${track.volume * 100}">
      <div style="font-size:11px">${track.muted ? '🔇' : '🔊'} ${track.solo ? 'SOLO' : ''}</div>`;
    const range = ch.querySelector('input');
    range.oninput = () => { track.volume = range.value / 100; if (track === selTrack) applyTrackParams(); else engine.setTrackParams(track.id, { volume: track.volume }); };
    ch.onclick = () => { selTrack = track; renderTimeline(); renderInspector(); };
    mix.appendChild(ch);
  });
}

// ---------- Transport ----------
function setPlayingUI(on) {
  $('#btnPlay').textContent = on ? '⏸' : '▶';
  $('#btnPlay').classList.toggle('on', on);
}
function play() {
  engine.init(); engine.setBPM(bpm);
  project.tracks.forEach(t => engine.setTrackParams(t.id, { volume: t.volume, pan: t.pan, eqLow: t.eqLow, eqMid: t.eqMid, eqHigh: t.eqHigh, reverb: t.reverb, delay: t.delay, compression: t.compression }));
  engine.onPosition = (beat) => {
    $('#playhead').style.left = beatToX(beat) + 'px';
    const bar = Math.floor(beat / 4) + 1, b = Math.floor(beat % 4) + 1, s = Math.floor((beat % 1) * 4) + 1;
    $('#posDisplay').textContent = `${bar}.${b}.${s}`;
  };
  engine.play(project, 0); setPlayingUI(true);
}
function stop() { engine.stop(); setPlayingUI(false); $('#playhead').style.left = '0px'; $('#posDisplay').textContent = '1.1.1'; }

// ---------- Enregistrement audio (micro réel) ----------
let mediaRecorder = null, recChunks = [];
async function recordAudio() {
  engine.init();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    recChunks = [];
    mediaRecorder.ondataavailable = (e) => recChunks.push(e.data);
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recChunks, { type: 'audio/webm' });
      const ab = await blob.arrayBuffer();
      const buf = await engine.ctx.decodeAudioData(ab);
      const track = selTrack || addTrack(project, 'synth', 'audio');
      const clip = addClip(track, 0, Math.max(4, Math.ceil(buf.duration / (60 / bpm) / 4) * 4), 'audio');
      clip.buffer = buf; clip.name = 'Prise ' + new Date().toLocaleTimeString();
      renderTimeline(); renderMixer();
      alert('Prise enregistrée et ajoutée à la piste ' + track.name);
    };
    mediaRecorder.start();
    $('#btnRecAudio').textContent = '■ Arrêter l\'enregistrement';
    $('#btnRecAudio').onclick = () => { mediaRecorder.stop(); $('#btnRecAudio').textContent = '🎙 Enregistrer audio (micro)'; $('#btnRecAudio').onclick = recordAudio; };
  } catch (err) {
    alert('Microphone indisponible : ' + err.message + '\n(Autorisez l\'accès au micro dans le navigateur.)');
  }
}

// ---------- NOVA AI ----------
function aiGenerate() {
  const text = $('#aiInput').value || 'crée une progression gospel en Do majeur';
  const { genre, root, wants } = parseInstruction(text);
  pendingAi = { genre, root, wants, tracks: [] };
  const log = [];
  if (wants.includes('chords')) {
    const t = addTrack(project, 'epiano'); t.name = 'NOVA — Accords ' + genre;
    const c = addClip(t, 0, 16); c.notes = generateChords(genre, root, 4); c.name = 'Accords IA';
    pendingAi.tracks.push(t); log.push(`🎹 Progression ${genre} en ${noteName(root)} : ${c.notes.length} notes.`);
  }
  if (wants.includes('bass')) {
    const t = addTrack(project, 'bass'); t.name = 'NOVA — Basse';
    const c = addClip(t, 0, 16); c.notes = generateBass(genre, root - 12, 4); c.name = 'Basse IA';
    pendingAi.tracks.push(t); log.push(`🎸 Ligne de basse ${genre} : ${c.notes.length} notes.`);
  }
  if (wants.includes('melody')) {
    const t = addTrack(project, 'lead'); t.name = 'NOVA — Mélodie';
    const c = addClip(t, 0, 16); c.notes = generateMelody(genre, root, 'major', 4); c.name = 'Mélodie IA';
    pendingAi.tracks.push(t); log.push(`🎵 Mélodie générée : ${c.notes.length} notes.`);
  }
  if (wants.includes('drums')) {
    const t = addTrack(project, 'drum'); t.name = 'NOVA — Batterie ' + genre;
    const c = addClip(t, 0, 16); c.notes = drumsToNotes(getDrumPattern(genre), 4); c.name = 'Rythme IA';
    pendingAi.tracks.push(t); log.push(`🥁 Rythme ${genre} : ${c.notes.length} coups.`);
  }
  if (wants.includes('analyze')) log.push('🔍 Analyse :\n- ' + analyzeProject(project).join('\n- '));
  $('#aiLog').textContent = log.join('\n') + '\n\nPrévisualisez avec ▶ puis Acceptez ou Annulez.';
  $('#btnAiAccept').disabled = false; $('#btnAiCancel').disabled = false; $('#btnAiPreview').disabled = false;
  renderTimeline(); renderMixer();
}
function aiAccept() {
  pendingAi = null;
  $('#btnAiAccept').disabled = true; $('#btnAiCancel').disabled = true; $('#btnAiPreview').disabled = true;
  $('#aiLog').textContent += '\n✓ Suggestion acceptée.';
  renderTimeline(); renderMixer();
}
function aiCancel() {
  if (pendingAi) project.tracks = project.tracks.filter(t => !pendingAi.tracks.includes(t));
  pendingAi = null;
  $('#btnAiAccept').disabled = true; $('#btnAiCancel').disabled = true; $('#btnAiPreview').disabled = true;
  $('#aiLog').textContent += '\n✗ Suggestion annulée (pistes IA retirées).';
  renderTimeline(); renderMixer();
}

// ---------- Export ----------
async function exportWav() {
  engine.init();
  $('#btnExport').textContent = '⏳ Rendu…';
  try {
    const buf = await engine.renderMix(project);
    const blob = engine.bufferToWav(buf);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (project.name || 'nova') + '.wav'; a.click();
  } finally { $('#btnExport').textContent = '⬇ Export WAV'; }
}
function exportMidiFile() {
  const blob = exportMidi(project);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = (project.name || 'nova') + '.mid'; a.click();
}
function saveProject() {
  localStorage.setItem('nova-project', serialize(project));
  const blob = new Blob([serialize(project)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = (project.name || 'nova') + '.nova.json'; a.click();
}
function loadProject(json) {
  project = deserialize(json); bpm = project.bpm; $('#bpm').value = bpm;
  selTrack = project.tracks[0] || null; selClip = selTrack?.clips[0] || null;
  renderTimeline(); renderInspector(); renderMixer();
}

// ---------- Espaces de travail ----------
function switchWs(name) {
  document.querySelectorAll('#workspaces button').forEach(b => b.classList.toggle('active', b.dataset.ws === name));
  document.querySelectorAll('.ws').forEach(s => s.classList.toggle('active', s.id === 'ws-' + name));
  if (name === 'composition') renderPianoRoll();
  if (name === 'mixage') renderMixer();
}

// ---------- État des fonctionnalités (honnêteté) ----------
function renderFeatureStatus() {
  const rows = [
    ['Moteur audio temps réel (Web Audio)', 'ok', 'Opérationnel'],
    ['Multipiste MIDI + audio', 'ok', 'Opérationnel'],
    ['Piano Roll / édition MIDI', 'ok', 'Opérationnel'],
    ['Instruments synthétisés (12)', 'ok', 'Opérationnel'],
    ['Mixage : volume/pan/EQ/comp/réverb/delay', 'ok', 'Opérationnel'],
    ['Enregistrement micro', 'ok', 'Opérationnel (autorisation navigateur)'],
    ['Export WAV (rendu hors-ligne) + MIDI', 'ok', 'Opérationnel'],
    ['NOVA AI : génération locale', 'ok', 'Opérationnel (règles musicales)'],
    ['Mastering : analyse spectrale + limiteur', 'ok', 'Opérationnel'],
    ['VST3 / CLAP / AU (plugins natifs)', 'dev', 'En développement — architecture JUCE/C++ prévue (voir docs/)'],
    ['Séparation de sources (stem splitting)', 'dev', 'En développement — nécessite un modèle IA dédié'],
    ['Collaboration cloud temps réel', 'dev', 'En développement — backend à déployer'],
    ['Time-stretch / pitch-shift pro', 'dev', 'En développement — algorithmes DSP à intégrer'],
  ];
  $('#featureStatus').innerHTML = '<table><tr><th>Fonctionnalité</th><th>État</th><th>Détail</th></tr>' +
    rows.map(r => `<tr><td>${r[0]}</td><td class="${r[1]}">${r[1] === 'ok' ? '● Opérationnel' : '◐ En développement'}</td><td>${r[2]}</td></tr>`).join('') + '</table>';
}

// ---------- Boucle de mesure ----------
setInterval(() => {
  if (!engine.ctx) return;
  document.querySelectorAll('[data-meter]').forEach(el => {
    el.style.width = Math.min(100, engine.level(el.dataset.meter) * 100) + '%';
  });
  if (engine.analyser) $('#latDisplay').textContent = Math.round(engine.ctx.outputLatency * 1000 || engine.ctx.baseLatency * 1000) + ' ms';
  const spec = engine.spectrum();
  if (spec && $('#ws-mastering').classList.contains('active')) {
    const cv = $('#spectrum'), ctx = cv.getContext('2d');
    ctx.fillStyle = '#0a0c10'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#7c5cff';
    const n = 64;
    for (let i = 0; i < n; i++) {
      const v = spec[Math.floor(i * spec.length / n / 4)] / 255;
      ctx.fillRect(i * (cv.width / n), cv.height - v * cv.height, cv.width / n - 2, v * cv.height);
    }
  }
}, 100);

// ---------- Initialisation ----------
function init() {
  ensureDemo();
  // Remplir tonalités
  const roots = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  $('#rootSel').innerHTML = roots.map(r => `<option value="${r}">${r}</option>`).join('');
  // Clavier virtuel (2 octaves)
  const vk = $('#vkeyboard');
  const startMidi = 60;
  for (let i = 0; i < 24; i++) {
    const p = startMidi + i;
    const isBlack = [1, 3, 6, 8, 10].includes(p % 12);
    const k = document.createElement('div');
    k.className = 'vk' + (isBlack ? ' black' : '');
    k.onmousedown = () => { k.classList.add('playing'); previewNote(p); setTimeout(() => k.classList.remove('playing'), 300); };
    vk.appendChild(k);
  }
  // Step sequencer (aperçu batterie)
  const ss = $('#stepSeq');
  for (let i = 0; i < 16; i++) {
    const s = document.createElement('div'); s.className = 'step';
    s.onclick = () => s.classList.toggle('on'); ss.appendChild(s);
  }
  renderTimeline(); renderInspector(); renderMixer(); renderFeatureStatus();
  $('#engineInfo').textContent = 'Web Audio · ' + (window.AudioContext ? 'AudioContext OK' : 'non supporté');

  // Événements transport
  $('#btnPlay').onclick = () => engine.playing ? stop() : play();
  $('#btnStop').onclick = stop;
  $('#btnRec').onclick = () => { $('#btnRec').classList.toggle('recording'); alert('Enregistrement MIDI : jouez le clavier virtuel (A–K) ou le piano roll pendant la lecture. L\'enregistrement audio se fait via « Enregistrer audio (micro) » dans l\'inspecteur.'); };
  $('#btnMetro').onclick = () => { project.metronome = !project.metronome; $('#btnMetro').classList.toggle('on', project.metronome); };
  $('#bpm').onchange = (e) => { bpm = parseInt(e.target.value) || 120; project.bpm = bpm; engine.setBPM(bpm); };
  $('#zoom').oninput = (e) => { zoom = parseInt(e.target.value); renderTimeline(); };
  $('#btnAddTrack').onclick = () => { const t = addTrack(project, 'piano'); selTrack = t; renderTimeline(); renderInspector(); renderMixer(); };
  $('#btnAddAudioTrack').onclick = () => { const t = addTrack(project, 'synth', 'audio'); selTrack = t; renderTimeline(); renderInspector(); renderMixer(); };
  $('#btnSave').onclick = saveProject;
  $('#btnExport').onclick = exportWav;
  $('#btnExportMidi').onclick = exportMidiFile;
  $('#btnLoad').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    loadProject(await f.text());
  };
  document.querySelectorAll('#workspaces button').forEach(b => b.onclick = () => switchWs(b.dataset.ws));

  // Inspecteur
  $('#inspInst').onchange = (e) => { if (selTrack) { selTrack.instrument = e.target.value; renderTimeline(); } };
  const bind = (id, key, scale = 1) => $(id).oninput = (e) => { if (selTrack) { selTrack[key] = parseFloat(e.target.value) / scale; applyTrackParams(); } };
  bind('#inspVol', 'volume', 100); bind('#inspPan', 'pan', 50);
  bind('#inspEqLow', 'eqLow'); bind('#inspEqMid', 'eqMid'); bind('#inspEqHigh', 'eqHigh');
  bind('#inspRev', 'reverb', 100); bind('#inspDel', 'delay', 100); bind('#inspComp', 'compression', 100);
  $('#btnMute').onclick = () => { if (selTrack) { selTrack.muted = !selTrack.muted; renderInspector(); renderMixer(); } };
  $('#btnSolo').onclick = () => { if (selTrack) { selTrack.solo = !selTrack.solo; renderInspector(); } };
  $('#btnArm').onclick = () => { if (selTrack) { selTrack.armed = !selTrack.armed; renderInspector(); } };
  $('#btnRecAudio').onclick = recordAudio;
  $('#btnDelClip').onclick = () => { if (selTrack && selClip) { selTrack.clips = selTrack.clips.filter(c => c !== selClip); selClip = null; renderTimeline(); } };
  $('#btnDelTrack').onclick = () => { if (selTrack) { project.tracks = project.tracks.filter(t => t !== selTrack); selTrack = null; renderTimeline(); renderInspector(); renderMixer(); } };
  $('#masterVol').oninput = (e) => engine.setMaster(e.target.value / 100);

  // Composition
  $('#btnQuantize').onclick = () => { if (selClip) { selClip.notes.forEach(n => n.start = Math.round(n.start * 4) / 4); renderPianoRoll(); } };
  $('#btnHumanize').onclick = () => { if (selClip) { selClip.notes.forEach(n => { n.start += (Math.random() - 0.5) * 0.06; n.vel = Math.max(0.1, Math.min(1, n.vel + (Math.random() - 0.5) * 0.2)); }); renderPianoRoll(); } };
  $('#btnTransposeUp').onclick = () => { if (selClip) { selClip.notes.forEach(n => n.pitch++); renderPianoRoll(); } };
  $('#btnTransposeDown').onclick = () => { if (selClip) { selClip.notes.forEach(n => n.pitch--); renderPianoRoll(); } };
  $('#btnClearNotes').onclick = () => { if (selClip) { selClip.notes = []; renderPianoRoll(); } };
  $('#btnApplyDrums').onclick = () => {
    if (!selClip) return;
    const pat = getDrumPattern($('#drumPattern').value);
    selClip.notes = drumsToNotes(pat, Math.max(1, Math.round(selClip.lengthBeats / 4)));
    renderPianoRoll();
  };

  // Mastering
  $('#btnAnalyze').onclick = () => {
    const issues = analyzeProject(project);
    $('#masterReport').textContent = 'Analyse : ' + issues.join(' | ');
  };
  $('#btnMasterChain').onclick = () => {
    engine.mastering.enabled = true;
    engine.mastering.ceiling = parseFloat($('#mCeil').value);
    engine.mastering.width = parseFloat($('#mWidth').value);
    engine.mastering.saturation = parseFloat($('#mSat').value);
    $('#masterReport').textContent = `Chaîne mastering appliquée (non destructive) : plafond ${engine.mastering.ceiling} dB, largeur ${engine.mastering.width}%, saturation ${engine.mastering.saturation}%.`;
  };

  // NOVA AI
  $('#btnAiGo').onclick = aiGenerate;
  $('#btnAiAccept').onclick = aiAccept;
  $('#btnAiCancel').onclick = aiCancel;
  $('#btnAiPreview').onclick = () => { play(); setTimeout(stop, 8000); };

  // Clavier
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); engine.playing ? stop() : play(); }
    if (e.ctrlKey && e.key === 's') { e.preventDefault(); saveProject(); }
    const map = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72 };
    if (map[e.key.toLowerCase()] !== undefined) previewNote(map[e.key.toLowerCase()]);
  });
}

init();
