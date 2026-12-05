// NOVA AI — Assistant musical (moteur de règles musicales, 100% local)
// Génère des suggestions MIDI réelles (progressions, mélodies, basses, rythmiques)
// que l'utilisateur prévisualise puis accepte ou annule. Aucune IA cloud requise.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteName(midi) { return NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1); }
export function nameToMidi(name) {
  const m = name.match(/^([A-G]#?)(\d)$/); if (!m) return 60;
  const idx = NOTE_NAMES.indexOf(m[1]); return (parseInt(m[2]) + 1) * 12 + idx;
}

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  penta: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  afro: [0, 2, 3, 5, 7, 8, 11],
};

const PROGRESSIONS = {
  gospel: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],       // I–IV–V–I
  pop: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],        // I–vi–IV–V
  afrobeat: [[0, 3, 7], [10, 14, 17], [0, 3, 7], [8, 12, 15]],   // i–VII–i–VI
  jazz: [[0, 4, 7, 11], [5, 9, 12, 16], [7, 11, 14, 17], [0, 4, 7, 11]],
  edm: [[0, 3, 7], [8, 12, 15], [10, 14, 17], [8, 12, 15]],
  hiphop: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]],
  reggae: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]],
  rnb: [[0, 4, 7, 11], [3, 7, 10, 14], [5, 9, 12, 16], [7, 11, 14, 17]],
};

const DRUM_PATTERNS = {
  afrobeat: { kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [1, 3, 5, 7, 9, 11, 13, 15], djembe: [0, 6, 8, 14] },
  gospel: { kick: [0, 6, 8, 14], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], clap: [4, 12] },
  hiphop: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [] },
  edm: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], clap: [4, 12] },
  reggae: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [2, 6, 10, 14] },
  rnb: { kick: [0, 6, 10], snare: [4, 12], hat: [0, 3, 6, 8, 11, 14], shaker: [2, 10] },
};

export function getDrumPattern(name) { return DRUM_PATTERNS[name] || DRUM_PATTERNS.afrobeat; }

export function generateChords(genre, rootMidi, bars = 4) {
  const prog = PROGRESSIONS[genre] || PROGRESSIONS.pop;
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const chord = prog[bar % prog.length];
    for (const iv of chord) {
      notes.push({ pitch: rootMidi + 12 + iv, start: bar * 4, dur: 3.5, vel: 0.7 });
    }
  }
  return notes;
}

export function generateMelody(genre, rootMidi, scaleName = 'major', bars = 4) {
  const scale = SCALES[scaleName] || SCALES.major;
  const notes = [];
  let degree = 2;
  for (let bar = 0; bar < bars; bar++) {
    for (let beat = 0; beat < 4; beat++) {
      if (Math.random() < 0.25) continue;
      degree += Math.floor(Math.random() * 5) - 2;
      degree = Math.max(0, Math.min(scale.length * 2 - 1, degree));
      const oct = Math.floor(degree / scale.length);
      const pitch = rootMidi + 24 + scale[degree % scale.length] + oct * 12;
      notes.push({ pitch, start: bar * 4 + beat + (Math.random() < 0.3 ? 0.5 : 0), dur: 0.5, vel: 0.6 + Math.random() * 0.3 });
    }
  }
  return notes;
}

export function generateBass(genre, rootMidi, bars = 4) {
  const prog = PROGRESSIONS[genre] || PROGRESSIONS.pop;
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = rootMidi + prog[bar % prog.length][0];
    const pattern = genre === 'afrobeat' ? [0, 0.5, 1.5, 2, 3, 3.5] : [0, 1, 2, 3];
    for (const b of pattern) notes.push({ pitch: root, start: bar * 4 + b, dur: 0.4, vel: 0.85 });
  }
  return notes;
}

export function drumsToNotes(pattern, bars = 4) {
  const map = { kick: 36, snare: 38, hat: 42, clap: 39, shaker: 70, djembe: 43 };
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const [drum, steps] of Object.entries(pattern)) {
      for (const s of steps) notes.push({ pitch: map[drum] || 36, start: bar * 4 + s * 0.25, dur: 0.2, vel: 0.8, drum });
    }
  }
  return notes;
}

// Analyse simple du projet : détecte les problèmes de mixage probables
export function analyzeProject(project) {
  const issues = [];
  if (project.tracks.length === 0) issues.push('Aucune piste : ajoutez au moins une piste instrumentale.');
  const bassCount = project.tracks.filter(t => t.instrument === 'bass').length;
  if (bassCount > 2) issues.push(`${bassCount} pistes de basse : risque de conflit dans les graves (masquage).`);
  const loud = project.tracks.filter(t => t.volume > 0.9).length;
  if (loud > 3) issues.push(`${loud} pistes à volume élevé : risque de clipping au bus master.`);
  const noReverb = project.tracks.every(t => t.reverb < 0.05);
  if (noReverb && project.tracks.length > 2) issues.push('Aucune réverbération : le mix peut paraître sec. Essayez 10–20% sur les pads/voix.');
  const totalNotes = project.tracks.reduce((a, t) => a + t.clips.reduce((b, c) => b + c.notes.length, 0), 0);
  if (totalNotes === 0) issues.push('Aucune note MIDI : le projet est vide. Utilisez NOVA AI pour générer une base.');
  return issues.length ? issues : ['Aucun problème majeur détecté. Le mix semble équilibré.'];
}

// Interprétation d'instructions en langage naturel (français/anglais simplifié)
export function parseInstruction(text) {
  const t = text.toLowerCase();
  const genreMatch = ['gospel', 'afrobeat', 'afropop', 'hiphop', 'hip-hop', 'edm', 'jazz', 'rnb', 'r&b', 'reggae', 'pop', 'classique', 'cinematique', 'cinématographique']
    .find(g => t.includes(g));
  const genre = genreMatch === 'hip-hop' ? 'hiphop' : genreMatch === 'r&b' ? 'rnb' : genreMatch === 'afropop' ? 'afrobeat' : genreMatch === 'classique' ? 'jazz' : genreMatch === 'cinematique' || genreMatch === 'cinématographique' ? 'jazz' : genreMatch || 'pop';
  const rootMatch = t.match(/en (do|ré|mi|fa|sol|la|si)\b/i);
  const roots = { do: 60, ré: 62, mi: 64, fa: 65, sol: 67, la: 69, si: 71 };
  const root = rootMatch ? roots[rootMatch[1].toLowerCase()] : 60;
  const wants = [];
  if (t.includes('accord') || t.includes('progression') || t.includes('harmonie')) wants.push('chords');
  if (t.includes('batterie') || t.includes('rythme') || t.includes('drum')) wants.push('drums');
  if (t.includes('basse') || t.includes('bass')) wants.push('bass');
  if (t.includes('mélodie') || t.includes('melodie') || t.includes('melody')) wants.push('melody');
  if (t.includes('analyse') || t.includes('problème') || t.includes('mixage')) wants.push('analyze');
  if (wants.length === 0) wants.push('chords', 'drums', 'bass', 'melody');
  return { genre, root, wants };
}
