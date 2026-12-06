// NOVA STUDIO ULTIMATE — Modèle de projet (sérialisable, non destructif)
// Toutes les mutations passent par des fonctions : aucune édition destructive
// du signal (les clips audio gardent leur buffer d'origine, offset et durée).

export const INSTRUMENTS = [
  { id: 'piano', name: 'Piano acoustique', family: 'Claviers', program: 0 },
  { id: 'epiano', name: 'Piano électrique (Rhodes)', family: 'Claviers', program: 4 },
  { id: 'hammond', name: 'Orgue Hammond', family: 'Claviers', program: 16 },
  { id: 'organGospel', name: 'Orgue Gospel', family: 'Claviers', program: 19 },
  { id: 'bass', name: 'Basse synthétique', family: 'Basses', program: 38 },
  { id: 'lead', name: 'Lead synthé', family: 'Synthés', program: 81 },
  { id: 'pad', name: 'Pad atmosphérique', family: 'Synthés', program: 89 },
  { id: 'synth', name: 'Synthétiseur polyvalent', family: 'Synthés', program: 80 },
  { id: 'strings', name: 'Cordes (ensemble)', family: 'Orchestre', program: 48 },
  { id: 'brass', name: 'Cuivres', family: 'Orchestre', program: 61 },
  { id: 'flute', name: 'Flûte', family: 'Orchestre', program: 73 },
  { id: 'marimba', name: 'Marimba / Balafon', family: 'Percussions mélodiques', program: 12 },
  { id: 'pluck', name: 'Pluck (kora / kalimba)', family: 'Percussions mélodiques', program: 104 },
  { id: 'guitar', name: 'Guitare', family: 'Cordes pincées', program: 25 },
  { id: 'drum', name: 'Batterie / Percussions', family: 'Rythme', program: 0 },
];

export const TRACK_COLORS = ['#7c5cff', '#22c1a4', '#ff7a59', '#f5c451', '#4aa3ff', '#e2569b', '#8ed14f', '#b07bff'];

let _uid = 1;
export const uid = (p = 'id') => p + Date.now().toString(36) + (_uid++).toString(36);

export function newProject(name = 'Nouveau projet NOVA') {
  return {
    version: 2,
    name,
    bpm: 120,
    timeSig: [4, 4],
    lengthBeats: 64,
    metronome: false,
    loop: { enabled: false, start: 0, end: 16 },
    markers: [],
    master: { volume: 0.8, ceiling: -1, width: 100, saturation: 0, mastering: false },
    groups: [],
    tracks: [],
    createdAt: new Date().toISOString(),
  };
}

export function addGroup(project, name = 'Bus') {
  const g = { id: uid('grp'), name, volume: 0.8, muted: false };
  project.groups.push(g);
  return g;
}

export function addTrack(project, instrument = 'piano', type = 'midi', name) {
  const def = INSTRUMENTS.find(i => i.id === instrument);
  const t = {
    id: uid('trk'),
    name: name || def?.name || 'Piste',
    instrument,
    type,
    color: TRACK_COLORS[project.tracks.length % TRACK_COLORS.length],
    volume: 0.8, pan: 0,
    eqLow: 0, eqMid: 0, eqHigh: 0,
    reverb: instrument === 'pad' || instrument === 'strings' ? 0.25 : 0.08,
    delay: 0, compression: 0.25,
    muted: false, solo: false, armed: false,
    group: null,
    automation: { volume: [], pan: [] },
    clips: [],
  };
  if (type === 'audio') { t.volume = 0.9; t.reverb = 0.05; }
  project.tracks.push(t);
  return t;
}

export function addClip(track, startBeat, lengthBeats, type = track.type || 'midi', name = 'Clip') {
  const c = {
    id: uid('clp'),
    name,
    startBeat: Math.max(0, startBeat),
    lengthBeats: Math.max(0.25, lengthBeats),
    type,
    notes: [],
    buffer: null,
    offsetSec: 0,
    fadeIn: 0, fadeOut: 0,
    gain: 1,
    reversed: false,
  };
  track.clips.push(c);
  return c;
}

export function duplicateClip(track, clip) {
  const c = { ...clip, id: uid('clp'), startBeat: clip.startBeat + clip.lengthBeats, name: clip.name + ' (copie)' };
  c.notes = clip.notes.map(n => ({ ...n }));
  track.clips.push(c);
  return c;
}

export function removeClip(track, clip) {
  track.clips = track.clips.filter(c => c !== clip);
}

/** Automatisation : points triés { beat, value }. */
export function setAutomationPoint(track, param, beat, value) {
  const pts = track.automation[param] || (track.automation[param] = []);
  const i = pts.findIndex(p => Math.abs(p.beat - beat) < 0.01);
  if (i >= 0) pts[i].value = value; else pts.push({ beat, value });
  pts.sort((a, b) => a.beat - b.beat);
  return pts;
}

export function addMarker(project, beat, label = 'Marqueur') {
  const m = { id: uid('mrk'), beat, label };
  project.markers.push(m);
  project.markers.sort((a, b) => a.beat - b.beat);
  return m;
}

/** Clonage profond qui conserve les buffers audio (pour l'historique undo). */
export function cloneProject(project) {
  const clone = JSON.parse(JSON.stringify(project, (k, v) => (k === 'buffer' ? undefined : v)));
  clone.tracks.forEach((t, i) => {
    t.clips.forEach((c, j) => {
      const src = project.tracks[i].clips[j];
      c.buffer = src ? src.buffer : null;
      if (src && src.reversed !== undefined) c.reversed = src.reversed;
    });
  });
  return clone;
}

function wavBytes(buffer) {
  const numCh = buffer.numberOfChannels, sr = buffer.sampleRate;
  const len = buffer.length * numCh * 2 + 44;
  const ab = new ArrayBuffer(len), v = new DataView(ab);
  const ws = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * numCh * 2, true);
  v.setUint16(32, numCh * 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, buffer.length * numCh * 2, true);
  const chans = [];
  for (let c = 0; c < numCh; c++) chans.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true); off += 2;
    }
  }
  return new Uint8Array(ab);
}

function toBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Décode les buffers audio embarqués (opération asynchrone, après chargement). */
export async function hydrateAudio(project, ctx) {
  let restored = 0;
  for (const t of project.tracks) {
    for (const c of t.clips) {
      if (c.audioData && !c.buffer) {
        try {
          c.buffer = await ctx.decodeAudioData(fromBase64(c.audioData));
          restored++;
        } catch (e) { c.audioData = null; }
      }
    }
  }
  return restored;
}

/**
 * Sérialisation. `withAudio` embarque les prises audio en WAV base64 :
 * le fichier projet est alors autonome (aucune perte à la réouverture).
 */
export function serialize(project, withAudio = true) {
  return JSON.stringify({
    version: project.version,
    name: project.name, bpm: project.bpm, timeSig: project.timeSig,
    lengthBeats: project.lengthBeats, metronome: project.metronome,
    loop: project.loop, markers: project.markers, master: project.master,
    groups: project.groups || [], comments: project.comments || [], createdAt: project.createdAt,
    tracks: project.tracks.map(t => ({
      ...t,
      clips: t.clips.map(c => {
        const copy = { ...c, buffer: null };
        if (withAudio && c.buffer) copy.audioData = toBase64(wavBytes(c.buffer));
        else delete copy.audioData;
        return copy;
      }),
    })),
  }, null, 2);
}

export function deserialize(json) {
  const p = JSON.parse(json);
  const base = newProject(p.name || 'Projet importé');
  const merged = { ...base, ...p };
  merged.loop = { ...base.loop, ...(p.loop || {}) };
  merged.master = { ...base.master, ...(p.master || {}) };
  merged.groups = p.groups || [];
  merged.markers = p.markers || [];
  merged.comments = p.comments || [];
  merged.tracks = (p.tracks || []).map((t, i) => ({
    ...t,
    color: t.color || TRACK_COLORS[i % TRACK_COLORS.length],
    automation: t.automation || { volume: [], pan: [] },
    clips: (t.clips || []).map(c => ({
      ...c, buffer: null, notes: c.notes || [], offsetSec: c.offsetSec || 0,
      gain: c.gain ?? 1, fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0,
    })),
  }));
  return merged;
}

// ------------------------------------------------------------------ MIDI
const vlq = (v) => {
  const b = [v & 0x7f];
  v >>= 7;
  while (v) { b.unshift((v & 0x7f) | 0x80); v >>= 7; }
  return b;
};
const str = (s) => [...new TextEncoder().encode(s)];

function chunk(type, data) {
  return [...str(type), (data.length >>> 24) & 0xff, (data.length >>> 16) & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff, ...data];
}

/** Export SMF de type 1 : un MTrk par piste, tempo et signature réels. */
export function exportMidi(project) {
  const tpq = 480;
  const [num, den] = project.timeSig || [4, 4];
  const tempo = Math.round(60000000 / project.bpm);

  // Piste 0 : métadonnées
  const meta = [];
  meta.push(0, 0xff, 0x03, ...vlq(project.name.length), ...str(project.name));
  meta.push(0, 0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff);
  const dd = Math.round(Math.log2(den));
  meta.push(0, 0xff, 0x58, 0x04, num, dd, 24, 8);
  for (const m of project.markers || []) {
    meta.push(...vlq(0), 0xff, 0x06, ...vlq(m.label.length), ...str(m.label));
  }
  meta.push(0, 0xff, 0x2f, 0x00);

  const tracks = [chunk('MTrk', meta)];
  const drumTrackIndex = project.tracks.findIndex(t => t.instrument === 'drum');
  project.tracks.forEach((track, ti) => {
    const events = [];
    for (const clip of track.clips) {
      if (clip.type !== 'midi') continue;
      for (const n of clip.notes) {
        const start = Math.round((clip.startBeat + n.start) * tpq);
        const end = Math.max(start + 1, start + Math.round(n.dur * tpq));
        events.push({ tick: start, kind: 'on', pitch: n.pitch, vel: Math.max(1, Math.min(127, Math.round((n.vel ?? 0.8) * 127))) });
        events.push({ tick: end, kind: 'off', pitch: n.pitch, vel: 0 });
      }
    }
    events.sort((a, b) => a.tick - b.tick || (a.kind === 'off' ? -1 : 1));
    const ch = track.instrument === 'drum' ? 9 : Math.min(15, ti === drumTrackIndex ? 0 : ti % 9);
    const data = [];
    data.push(0, 0xff, 0x03, ...vlq(track.name.length), ...str(track.name));
    const prog = INSTRUMENTS.find(i => i.id === track.instrument)?.program ?? 0;
    if (track.instrument !== 'drum') data.push(0, 0xc0 | ch, prog);
    let last = 0;
    for (const e of events) {
      data.push(...vlq(e.tick - last)); last = e.tick;
      if (e.kind === 'on') data.push(0x90 | ch, e.pitch & 0x7f, e.vel);
      else data.push(0x80 | ch, e.pitch & 0x7f, 0x40);
    }
    data.push(0, 0xff, 0x2f, 0x00);
    tracks.push(chunk('MTrk', data));
  });

  const header = chunk('MThd', [0, 1, (tracks.length >> 8) & 0xff, tracks.length & 0xff, (tpq >> 8) & 0xff, tpq & 0xff]);
  const bytes = new Uint8Array([...header, ...tracks.flat()]);
  return new Blob([bytes], { type: 'audio/midi' });
}

/** Import SMF basique (type 0/1) : reconstruit des clips MIDI. */
export function importMidi(arrayBuffer, project) {
  const d = new DataView(arrayBuffer);
  let p = 0;
  const tag = () => String.fromCharCode(d.getUint8(p++), d.getUint8(p++), d.getUint8(p++), d.getUint8(p++));
  if (tag() !== 'MThd') throw new Error('Fichier MIDI invalide (en-tête manquant)');
  const headerLen = d.getUint32(p); p += 4;
  const format = d.getUint16(p); p += 2;
  const ntrk = d.getUint16(p); p += 2;
  const division = d.getUint16(p); p += 2;
  p += Math.max(0, headerLen - 6);
  const tpq = division & 0x8000 ? 480 : division;
  let added = 0;
  for (let i = 0; i < ntrk && p < d.byteLength; i++) {
    const id = tag();
    if (id !== 'MTrk') break;
    const len = d.getUint32(p); p += 4;
    const end = p + len;
    let tick = 0, running = 0;
    const notes = [];
    const open = new Map();
    let name = '';
    while (p < end) {
      let delta = 0, b;
      do { b = d.getUint8(p++); delta = (delta << 7) | (b & 0x7f); } while (b & 0x80);
      tick += delta;
      let status = d.getUint8(p);
      if (status & 0x80) p++;
      else status = running;
      running = status;
      if (status === 0xff) {
        const type = d.getUint8(p++);
        let l = 0; do { b = d.getUint8(p++); l = (l << 7) | (b & 0x7f); } while (b & 0x80);
        if (type === 0x03) name = new TextDecoder().decode(new Uint8Array(arrayBuffer, p, l));
        if (type === 0x51) {
          const tempo = (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2);
          project.bpm = Math.round(60000000 / tempo);
        }
        p += l;
      } else if ((status & 0xf0) === 0x90 || (status & 0xf0) === 0x80) {
        const pitch = d.getUint8(p++), vel = d.getUint8(p++);
        const key = (status & 0x0f) + ':' + pitch;
        if ((status & 0xf0) === 0x90 && vel > 0) open.set(key, { tick, vel: vel / 127 });
        else if (open.has(key)) {
          const o = open.get(key); open.delete(key);
          notes.push({ pitch, start: o.tick / tpq, dur: Math.max(0.05, (tick - o.tick) / tpq), vel: o.vel });
        }
      } else if ((status & 0xf0) === 0xa0 || (status & 0xf0) === 0xb0) p += 2;
      else if ((status & 0xf0) === 0xc0) p += 1;
      else if ((status & 0xf0) === 0xe0) p += 2;
    }
    p = end;
    if (notes.length) {
      const isDrum = notes.every(n => n.pitch >= 35 && n.pitch <= 81) && format === 1 && i > 0 && /drum|batterie|perc/i.test(name);
      const track = addTrack(project, isDrum ? 'drum' : 'piano', 'midi', name || 'Piste MIDI ' + (i + 1));
      const clip = addClip(track, 0, Math.ceil(Math.max(...notes.map(n => n.start + n.dur))), 'midi', name || 'Import MIDI');
      clip.notes = notes;
      if (isDrum) clip.notes.forEach(n => { n.drum = { 36: 'kick', 35: 'kick', 38: 'snare', 39: 'clap', 42: 'hat', 44: 'openhat', 70: 'shaker', 43: 'djembe', 37: 'rim', 45: 'tomM' }[n.pitch] || 'kick'; });
      added++;
    }
  }
  return added;
}
