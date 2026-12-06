// NOVA AI — Assistant musical (moteur de règles musicales, 100 % local)
// Produit des données MIDI réelles (aucune simulation) : progressions, voix,
// basses, rythmiques, arpèges, arrangement, analyse harmonique et mixage.
// Chaque proposition est prévisualisable, acceptable ou annulable par l'utilisateur.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FR_NAMES = { do: 0, 'ré': 2, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
export function noteName(midi) { return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1); }
export function nameToMidi(name) {
  const m = String(name).match(/^([A-Ga-g])(#|b)?(\d)?$/);
  if (!m) return 60;
  let idx = 'C D EF G A B'.replace(/ /g, '').indexOf(m[1].toUpperCase());
  if (m[2] === '#') idx++; if (m[2] === 'b') idx--;
  const oct = m[3] !== undefined ? parseInt(m[3]) : 4;
  return (oct + 1) * 12 + ((idx % 12) + 12) % 12;
}

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  penta: [0, 2, 4, 7, 9],
  pentaMinor: [0, 3, 5, 7, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  afro: [0, 2, 3, 5, 7, 8, 11],
  blues: [0, 3, 5, 6, 7, 10],
  wholeTone: [0, 2, 4, 6, 8, 10],
};

export const GENRES = ['gospel', 'afrobeat', 'afropop', 'amapiano', 'hiphop', 'edm', 'jazz', 'rnb', 'reggae', 'pop', 'classique', 'cinematique', 'trap', 'soul'];

// Progressions exprimées en degrés de la gamme (0 = tonique)
const PROGRESSIONS = {
  gospel: [[0, 4, 7, 11], [5, 9, 12, 16], [7, 11, 14, 17], [0, 4, 7, 11], [2, 5, 9, 12], [0, 4, 7, 11]],
  afrobeat: [[0, 3, 7, 10], [10, 14, 17, 21], [0, 3, 7, 10], [8, 12, 15, 19]],
  afropop: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
  amapiano: [[0, 3, 7, 10], [5, 8, 12, 15], [10, 14, 17, 21], [3, 7, 10, 14]],
  hiphop: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]],
  trap: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
  edm: [[0, 3, 7], [8, 12, 15], [10, 14, 17], [8, 12, 15]],
  jazz: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]],
  rnb: [[0, 4, 7, 11], [3, 7, 10, 14], [5, 9, 12, 16], [7, 11, 14, 17]],
  reggae: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]],
  pop: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
  classique: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
  cinematique: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]],
  soul: [[0, 4, 7, 11], [2, 5, 9, 12], [5, 9, 12, 16], [0, 4, 7, 11]],
};

const DRUM_PATTERNS = {
  afrobeat: { kick: [0, 3, 6, 10, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [1, 3, 5, 7, 9, 11, 13, 15], djembe: [0, 6, 8, 14], agogo: [2, 10] },
  gospel: { kick: [0, 6, 8, 14], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], clap: [4, 12], rim: [7, 15] },
  afropop: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [1, 5, 9, 13], tomM: [14] },
  amapiano: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], shaker: [1, 3, 5, 7, 9, 11, 13, 15], rim: [7, 15] },
  hiphop: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  trap: { kick: [0, 6, 10], snare: [8], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], clap: [4, 12] },
  edm: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], clap: [4, 12], openhat: [2, 6, 10, 14] },
  reggae: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], shaker: [2, 6, 10, 14] },
  rnb: { kick: [0, 6, 10], snare: [4, 12], hat: [0, 3, 6, 8, 11, 14], shaker: [2, 10] },
  pop: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], clap: [4, 12] },
  jazz: { kick: [0, 6, 11], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], ride: [1, 3, 5, 7, 9, 11, 13, 15] },
  classique: { kick: [0, 8], timpani: [0, 12] },
  cinematique: { kick: [0, 8], tomL: [0, 4, 8, 12], crash: [0], snare: [12] },
  soul: { kick: [0, 6, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], rim: [11] },
};

export function getDrumPattern(name) { return DRUM_PATTERNS[name] || DRUM_PATTERNS.afrobeat; }

function rngFactory(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
}

export function generateChords(genre, rootMidi, bars = 4, opts = {}) {
  const prog = PROGRESSIONS[genre] || PROGRESSIONS.pop;
  const rand = rngFactory(opts.seed ?? 7);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const chord = prog[bar % prog.length];
    const octave = opts.voicing === 'open' ? 0 : 12;
    chord.forEach((iv, i) => {
      const oct = opts.voicing === 'open' ? (iv >= 12 ? 0 : 12) : octave;
      notes.push({
        pitch: rootMidi + oct + iv + (opts.userOctave || 0),
        start: bar * 4,
        dur: (opts.rhythm === 'stab' ? 1.5 : 3.6),
        vel: 0.55 + rand() * 0.2,
        note: 'chord',
      });
    });
    if (opts.rhythm === 'syncopated') {
      // Re-attaque rythmique de l'accord (gospel/afrobeat)
      chord.forEach(iv => notes.push({ pitch: rootMidi + octave + iv, start: bar * 4 + 2.5, dur: 1.2, vel: 0.5, note: 'chord' }));
    }
  }
  return notes;
}

export function generateMelody(genre, rootMidi, scaleName = 'major', bars = 4, seed = 42) {
  const scale = SCALES[scaleName] || SCALES.major;
  const rand = rngFactory(seed);
  const notes = [];
  let degree = 4;
  const rythms = [0.5, 0.5, 1, 1, 1.5];
  for (let bar = 0; bar < bars; bar++) {
    let beat = 0;
    while (beat < 4) {
      const dur = rythms[Math.floor(rand() * rythms.length)];
      if (rand() > 0.16) {
        degree += Math.floor(rand() * 5) - 2;
        if (degree < 0) degree = 0;
        if (degree > scale.length * 2 - 1) degree = scale.length * 2 - 1;
        const oct = Math.floor(degree / scale.length);
        const pitch = rootMidi + 12 + scale[degree % scale.length] + oct * 12;
        notes.push({ pitch, start: bar * 4 + beat, dur: Math.min(dur, 4 - beat), vel: 0.55 + rand() * 0.35, note: 'melody' });
      }
      beat += dur;
    }
  }
  return notes;
}

export function generateBass(genre, rootMidi, bars = 4, chordProg) {
  const prog = chordPages(chordProg, genre);
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = rootMidi + (prog[bar % prog.length] ?? 0);
    let pattern;
    if (['afrobeat', 'afropop', 'amapiano'].includes(genre)) pattern = [0, 0.75, 1.5, 2.5, 3, 3.5];
    else if (['edm', 'pop'].includes(genre)) pattern = [0, 0.5, 1, 2, 2.5, 3];
    else if (['hiphop', 'trap'].includes(genre)) pattern = [0, 1.5, 2, 3];
    else if (genre === 'jazz') pattern = [0, 1.5, 2.66];
    else pattern = [0, 1, 2, 3];
    for (const b of pattern) {
      const fifth = b === pattern[1] && (genre === 'jazz' || genre === 'gospel');
      notes.push({ pitch: root + (fifth ? 7 : 0), start: bar * 4 + b, dur: 0.35, vel: 0.8, note: 'bass' });
    }
  }
  return notes;
}
function chordPages(chordProg, genre) {
  if (chordProg && chordProg.length) return chordProg;
  return (PROGRESSIONS[genre] || PROGRESSIONS.pop).map(c => c[0]);
}

/** Arpège réel : déroule les accords sur un pas donné. */
export function generateArp(genre, rootMidi, bars = 4, rate = 0.25, shape = 'up') {
  const prog = PROGRESSIONS[genre] || PROGRESSIONS.pop;
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const chord = prog[bar % prog.length].map(iv => rootMidi + 12 + iv);
    const seq = shape === 'down' ? [...chord].reverse() : shape === 'updown' ? [...chord, ...chord.slice(1, -1).reverse()] : chord;
    let i = 0;
    for (let b = 0; b < 4; b += rate) {
      notes.push({ pitch: seq[i % seq.length], start: bar * 4 + b, dur: rate * 0.9, vel: 0.5 + (i % 3) * 0.08, note: 'arp' });
      i++;
    }
  }
  return notes;
}

/** Harmonisation : ajoute une 3ce/5te sous la mélodie en restant dans la gamme. */
export function harmonize(notes, rootMidi, scaleName = 'major', interval = 2) {
  const scale = SCALES[scaleName] || SCALES.major;
  const inScale = (p) => {
    const rel = ((p - rootMidi) % 12 + 12) % 12;
    return scale.includes(rel);
  };
  return notes.map(n => {
    let p = n.pitch;
    let steps = 0;
    while (steps < interval) { p--; if (inScale(p)) steps++; }
    return { ...n, pitch: p, vel: n.vel * 0.7, harmony: true };
  });
}

/** Humanisation : micro-décalages et variations de vélocité. */
export function humanize(notes, amount = 0.05, seed = Date.now()) {
  const rand = rngFactory(seed);
  return notes.map(n => ({
    ...n,
    start: Math.max(0, n.start + (rand() - 0.5) * amount * 2),
    vel: Math.max(0.05, Math.min(1, n.vel + (rand() - 0.5) * 0.16)),
  }));
}

/** Quantification avec force (0 = aucune, 1 = totale) et grille en temps. */
export function quantize(notes, grid = 0.25, strength = 1) {
  return notes.map(n => {
    const q = Math.round(n.start / grid) * grid;
    return { ...n, start: n.start + (q - n.start) * strength };
  });
}

const DRUM_MAP = { kick: 36, snare: 38, hat: 42, openhat: 46, clap: 39, shaker: 70, djembe: 43, rim: 37, tomL: 41, tomM: 45, tomH: 47, cowbell: 56, agogo: 76, clave: 75, crash: 49, ride: 51, conga: 64, timpani: 47 };
export function drumsToNotes(pattern, bars = 4, swing = 0) {
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const [drum, steps] of Object.entries(pattern)) {
      for (const s of steps) {
        const off = (swing > 0 && s % 2 === 1) ? swing : 0;
        notes.push({
          pitch: DRUM_MAP[drum] ?? 36, drum,
          start: bar * 4 + s * 0.25 + off * 0.25,
          dur: 0.2, vel: s % 4 === 0 ? 0.95 : 0.68,
        });
      }
    }
  }
  return notes.sort((a, b) => a.start - b.start);
}

// ------------------------------------------------ analyse harmonique / mix
export function detectKey(project) {
  const hist = new Array(12).fill(0);
  let total = 0;
  for (const t of project.tracks) {
    if (t.instrument === 'drum') continue;
    for (const c of t.clips) for (const n of c.notes) { hist[n.pitch % 12] += n.dur || 1; total++; }
  }
  if (!total) return { root: 0, scale: 'major', confidence: 0, name: 'C major' };
  // corrélation avec les profils majeur/mineur (Krumhansl simplifié)
  const major = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const minor = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  let best = { score: -Infinity, root: 0, scale: 'major' };
  for (let r = 0; r < 12; r++) {
    for (const [scale, prof] of [['major', major], ['minor', minor]]) {
      let score = 0;
      for (let i = 0; i < 12; i++) score += hist[(r + i) % 12] * prof[i];
      if (score > best.score) best = { score, root: r, scale };
    }
  }
  return { root: best.root, scale: best.scale, confidence: best.score, name: `${NOTE_NAMES[best.root]} ${best.scale === 'major' ? 'majeur' : 'mineur'}` };
}

export function analyzeProject(project) {
  const issues = [];
  const t = project.tracks;
  if (!t.length) return ['Projet vide : ajoutez une piste ou demandez une base à NOVA AI.'];
  const notes = t.reduce((a, x) => a + x.clips.reduce((b, c) => b + c.notes.length, 0), 0);
  if (!notes) issues.push('Aucune note MIDI : la lecture sera silencieuse (hors pistes audio).');
  const basses = t.filter(x => x.instrument === 'bass');
  if (basses.length > 2) issues.push(`${basses.length} pistes de basse : risque de masquage dans les graves.`);

  // Détection de clipping / niveaux
  const hot = t.filter(x => x.volume >= 0.95);
  if (hot.length) issues.push(`${hot.length} piste(s) au volume maximum — réduisez de 2–3 dB pour libérer du headroom.`);
  const sumVol = t.reduce((a, x) => a + (x.muted ? 0 : x.volume), 0);
  if (sumVol > t.length * 0.85) issues.push('Somme des volumes élevée : le bus master risque de saturer.');

  // Conflits spectraux
  const lowHeavy = t.filter(x => x.eqLow > 3).length;
  if (lowHeavy > 2) issues.push('Plus de 2 pistes avec EQ bas boosté : accumulation de boue sous 200 Hz.');
  const noHp = t.filter(x => x.instrument !== 'bass' && x.instrument !== 'drum' && x.eqLow >= 0).length;
  if (noHp > 3) issues.push('Aucun coupe-bas sur les instruments mélodiques : essayez un high-pass vers 80–120 Hz.');

  // Espace et dynamique
  if (t.every(x => x.reverb < 0.05) && t.length > 2) issues.push('Mix très sec : 10–20 % de réverbération sur les pads/voix améliorerait la profondeur.');
  if (t.filter(x => x.compression > 0.7).length > 2) issues.push('Compression forte sur plusieurs pistes : la dynamique globale peut être écrasée.');
  if (t.filter(x => x.pan === 0).length === t.length) issues.push('Toutes les pistes sont centrées : élargissez avec le panoramique.');

  const key = detectKey(project);
  issues.push(`Tonalité détectée : ${key.name}.`);
  return issues;
}

export function suggestMastering(genre, target = 'streaming') {
  const base = {
    streaming: { ceiling: -1.0, width: 108, saturation: 12 },
    club: { ceiling: -0.3, width: 118, saturation: 25 },
    podcast: { ceiling: -1.5, width: 100, saturation: 4 },
    hifi: { ceiling: -0.8, width: 112, saturation: 18 },
  }[target] || { ceiling: -1, width: 108, saturation: 12 };
  const genreAdj = {
    edm: { saturation: +8, width: +4 }, hiphop: { saturation: +6, width: 0 }, trap: { saturation: +5, width: 0 },
    gospel: { saturation: +2, width: +2 }, afrobeat: { saturation: +3, width: +3 },
    jazz: { saturation: -8, width: 0 }, classique: { saturation: -10, width: -4 },
    cinematique: { width: +6, saturation: -4 }, rnb: { saturation: 0, width: +2 },
  }[genre] || {};
  return {
    ceiling: base.ceiling,
    width: Math.max(100, base.width + (genreAdj.width || 0)),
    saturation: Math.max(0, Math.min(60, base.saturation + (genreAdj.saturation || 0))),
    target, genre,
    explanation: `Cible ${target} · plafond ${base.ceiling} dBFS, largeur ${Math.max(100, base.width + (genreAdj.width || 0))} %, saturation ${Math.max(0, base.saturation + (genreAdj.saturation || 0))} %.`,
  };
}

/** Plan d'arrangement (structure réelle en sections, appliquée par l'UI). */
export function arrangementPlan(genre, bars = 16) {
  const templates = {
    edm: [['Intro', 4], ['Build', 4], ['Drop', 8], ['Break', 4], ['Drop 2', 8], ['Outro', 4]],
    afrobeat: [['Intro rythmique', 4], ['Couplet', 8], ['Refrain', 8], ['Percussions', 4], ['Couplet 2', 8], ['Refrain final', 8]],
    gospel: [['Intro orgue', 4], ['Couplet', 8], ['Chœur', 8], ['Pont', 4], ['Chœur final', 8]],
    pop: [['Intro', 4], ['Couplet', 8], ['Pré-refrain', 4], ['Refrain', 8], ['Couplet 2', 8], ['Refrain', 8], ['Outro', 4]],
    hiphop: [['Intro', 4], ['Couplet', 16], ['Hook', 8], ['Couplet 2', 16], ['Hook', 8]],
  };
  const plan = templates[genre] || templates.pop;
  let beat = 0;
  const out = [];
  for (const [label, b] of plan) {
    out.push({ label, start: beat, length: b * 4 });
    beat += b * 4;
    if (beat > bars * 4 + 32) break;
  }
  return out;
}

/** Paroles : génération par gabarits thématiques (pas de LLM cloud). */
export function generateLyrics(theme = 'espoir', genre = 'gospel') {
  const banks = {
    gospel: {
      coupet: ['Quand la nuit tombe sur mes pas', 'Je lève les yeux vers la lumière', 'Ta grâce me relève encore', 'Rien ne peut briser cette foi'],
      refrain: ['Oh, chante avec moi', 'La joie revient chaque matin', 'Nous sommes debout, ensemble', 'Gloire, gloire pour toujours'],
    },
    afrobeat: {
      coupet: ['La ville danse sous le soleil', 'Nos tambours racontent nos vies', 'Les enfants courent dans la rue', 'On célèbre ce qu’on a'],
      refrain: ['Danse, danse encore', 'Ce soir on oublie le reste', 'Frère, reste près de moi', 'La nuit est à nous'],
    },
    defaults: {
      coupet: ['J’ai cherché un chemin dans le bruit', 'Mes mains tremblent mais j’avance', 'Chaque pas raconte une histoire', 'Le silence a sa propre voix'],
      refrain: ['Et je chante encore', 'Même quand tout s’efface', 'Il reste cette flamme', 'Elle ne s’éteint pas'],
    },
  };
  const bank = banks[genre] || banks.defaults;
  return `# ${theme} — ${genre}\n\n[Couplet 1]\n${bank.coupet.join('\n')}\n\n[Refrain]\n${bank.refrain.join('\n')}\n\n[Couplet 2]\n${bank.coupet.slice().reverse().join('\n')}\n\n[Refrain]\n${bank.refrain.join('\n')}`;
}

// ------------------------------------- interprétation du langage naturel (FR/EN)
const GENRE_ALIASES = {
  gospel: 'gospel', 'afrobeat': 'afrobeat', afropop: 'afropop', amapiano: 'amapiano',
  'hip-hop': 'hiphop', hiphop: 'hiphop', hip: 'hiphop', rap: 'hiphop', trap: 'trap',
  edm: 'edm', house: 'edm', techno: 'edm', jazz: 'jazz', 'r&b': 'rnb', rnb: 'rnb', soul: 'soul',
  reggae: 'reggae', pop: 'pop', 'classique': 'classique', classique: 'classique', orchestre: 'cinematique',
  'cinématographique': 'cinematique', cinematique: 'cinematique', film: 'cinematique',
};

export function parseInstruction(text) {
  const t = (text || '').toLowerCase();
  let genre = 'pop';
  for (const [k, v] of Object.entries(GENRE_ALIASES)) if (t.includes(k)) { genre = v; break; }

  // tonalité / mode
  const rootMatch = t.match(/\b(en|in)\s+(do|ré|re|mi|fa|sol|la|si|[a-g])(#|b| bémol| dièse)?\b/);
  let root = 60;
  if (rootMatch) {
    const token = rootMatch[2];
    const acc = rootMatch[3];
    if (FR_NAMES[token] !== undefined) root = 60 + FR_NAMES[token];
    else {
      const base = { a: 9, b: 11, c: 0, d: 2, e: 4, f: 5, g: 7 }[token] || 0;
      root = 60 + base;
    }
    if (acc === '#' || acc === ' dièse') root += 1;
    if (acc === 'b' || acc === ' bémol') root -= 1;
  }
  let scale = 'major';
  if (/mineur|minor|triste|sombre/.test(t)) scale = 'minor';
  if (/dorien|dorian/.test(t)) scale = 'dorian';
  if (/penta/.test(t)) scale = 'penta';
  if (/afro|gospel/.test(t)) scale = genre === 'gospel' ? 'harmonicMinor' : 'afro';
  if (/mixolydien|mixolydian/.test(t)) scale = 'mixolydian';

  const wants = [];
  if (/accord|progression|harmonie|chord/.test(t)) wants.push('chords');
  if (/batterie|rythm|percuss|drum|beat/.test(t)) wants.push('drums');
  if (/basse|bass/.test(t)) wants.push('bass');
  if (/m[ée]lodie|melody|lead|th[èe]me/.test(t)) wants.push('melody');
  if (/arp[èe]ge|arp[e]g|arpeggiator/.test(t)) wants.push('arp');
  if (/analyse|probl[èe]me|mixage|critique|mix/.test(t)) wants.push('analyze');
  if (/arrangement|structure|orchestr|cin[ée]mat/.test(t)) wants.push('arrangement');
  if (/parole|lyrics|texte/.test(t)) wants.push('lyrics');
  if (/mastering|masteriser|limiteur/.test(t)) wants.push('mastering');
  if (/harmoni[sz]/.test(t)) wants.push('harmony');
  if (!wants.length) wants.push('chords', 'drums', 'bass', 'melody');

  const barsMatch = t.match(/(\d+)\s*(mesures?|bars?)/);
  const bars = barsMatch ? Math.max(1, Math.min(64, parseInt(barsMatch[1]))) : 4;
  const mood = /[ée]motion|melancol|m[ée]lancol|triste/.test(t) ? 'émotionnel'
    : /[ée]nergi|festif|dance|club/.test(t) ? 'énergique'
    : /calme|doux|ambient/.test(t) ? 'apaisé' : 'neutre';

  return { genre, root, scale, wants, bars, mood, text };
}
