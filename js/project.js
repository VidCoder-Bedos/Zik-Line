// NOVA STUDIO ULTIMATE — Modèle de projet (sérialisable, non destructif)

export const INSTRUMENTS = [
  { id: 'piano', name: 'Piano acoustique' },
  { id: 'epiano', name: 'Piano électrique' },
  { id: 'hammond', name: 'Orgue Hammond' },
  { id: 'bass', name: 'Basse synthétique' },
  { id: 'lead', name: 'Lead synthé' },
  { id: 'pad', name: 'Pad atmosphérique' },
  { id: 'strings', name: 'Cordes' },
  { id: 'pluck', name: 'Pluck' },
  { id: 'guitar', name: 'Guitare' },
  { id: 'flute', name: 'Flûte' },
  { id: 'drum', name: 'Batterie' },
  { id: 'synth', name: 'Synthétiseur' },
];

let _uid = 1;
export const uid = () => 'id' + Date.now().toString(36) + (_uid++);

export function newProject() {
  return {
    name: 'Nouveau projet NOVA',
    bpm: 120,
    lengthBeats: 32,
    metronome: false,
    tracks: [],
  };
}

export function addTrack(project, instrument = 'piano', type = 'midi') {
  const t = {
    id: uid(),
    name: instrument === 'drum' ? 'Batterie' : INSTRUMENTS.find(i => i.id === instrument)?.name || 'Piste',
    instrument, type,
    volume: 0.8, pan: 0, eqLow: 0, eqMid: 0, eqHigh: 0,
    reverb: 0.1, delay: 0, compression: 0.3,
    muted: false, solo: false, armed: false,
    clips: [],
  };
  project.tracks.push(t);
  return t;
}

export function addClip(track, startBeat, lengthBeats, type = 'midi') {
  const c = { id: uid(), name: 'Clip', startBeat, lengthBeats, type, notes: [], buffer: null, offsetSec: 0 };
  track.clips.push(c);
  return c;
}

export function serialize(project) {
  return JSON.stringify({
    name: project.name, bpm: project.bpm, lengthBeats: project.lengthBeats, metronome: project.metronome,
    tracks: project.tracks.map(t => ({
      ...t, clips: t.clips.map(c => ({ ...c, buffer: null })), // l'audio est ré-enregistrable, non sérialisé en JSON
    })),
  }, null, 2);
}

export function deserialize(json) {
  const p = JSON.parse(json);
  p.tracks.forEach(t => t.clips.forEach(c => { c.buffer = null; }));
  return p;
}

// Export MIDI (SMF type 0) — réel, lisible par tout DAW
export function exportMidi(project) {
  const events = [];
  const tpq = 480;
  for (const track of project.tracks) {
    if (track.type !== 'midi') continue;
    for (const clip of track.clips) {
      for (const n of clip.notes) {
        const start = Math.round((clip.startBeat + n.start) * tpq);
        const end = start + Math.round(n.dur * tpq);
        events.push({ tick: start, type: 'on', pitch: n.pitch, vel: Math.round(n.vel * 127) });
        events.push({ tick: end, type: 'off', pitch: n.pitch, vel: 0 });
      }
    }
  }
  events.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));
  const vlq = (v) => { const b = [v & 0x7f]; v >>= 7; while (v) { b.unshift((v & 0x7f) | 0x80); v >>= 7; } return b; };
  const trackData = [];
  let last = 0;
  for (const e of events) {
    trackData.push(...vlq(e.tick - last)); last = e.tick;
    if (e.type === 'on') trackData.push(0x90, e.pitch, e.vel);
    else trackData.push(0x80, e.pitch, 0);
  }
  trackData.push(0, 0xff, 0x2f, 0);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (tpq >> 8) & 0xff, tpq & 0xff];
  const trk = [0x4d, 0x54, 0x72, 0x6b, (trackData.length >> 24) & 0xff, (trackData.length >> 16) & 0xff, (trackData.length >> 8) & 0xff, trackData.length & 0xff, ...trackData];
  return new Blob([new Uint8Array([...header, ...trk])], { type: 'audio/midi' });
}
