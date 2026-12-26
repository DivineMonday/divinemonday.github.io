
/* Divine Music Machine engine: theory, genres, generators, arrangement, feel, polish, masks, MIDI. No DOM.
   ONE engine for every app (Machine, Lite, Groove, UJAM, Studios, Divine Groove Machine). Edit engine/engine.js only, then run tools/sync_engine.py. */
(function (root) {
'use strict';
const E = {};
E.PPQ = 480;
E.STEP = 120; // one sixteenth
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
E.NOTE = NOTE;
E.PARTS = ['beat', 'bass', 'chords', 'pad', 'melody', 'answer'];
// parts made of notes (not hits, not one chord per bar)
E.NOTE_PARTS = ['bass', 'pad', 'melody', 'answer'];
E.LANES = [
  { id: 'kick', name: 'Kick', shape: 'circle' },
  { id: 'kick2', name: 'Kick 2', shape: 'ring' },
  { id: 'snare', name: 'Snare', shape: 'square' },
  { id: 'clap', name: 'Clap', shape: 'diamond' },
  { id: 'hat', name: 'Hihat', shape: 'triangle' },
  { id: 'ohat', name: 'Open hat', shape: 'otriangle' },
  { id: 'perc', name: 'Perc', shape: 'dot' },
  { id: 'crash', name: 'Crash', shape: 'star' }
];
const K = 0, K2 = 1, SN = 2, CP = 3, HH = 4, OH = 5, PC = 6, CR = 7;
E.L = { K, K2, SN, CP, HH, OH, PC, CR };

/* ---------- random ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = (n) => Math.floor(f() * n);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}
E.rng = rng;
function hash() { let h = 2166136261; for (const x of arguments) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 124; } return h >>> 0; }
E.hash = hash;
E.newSeed = () => (Math.random() * 4294967295) >>> 0;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
E.clamp = clamp;
const clone = (o) => JSON.parse(JSON.stringify(o));
E.clone = clone;

/* ---------- meter ---------- */
E.METERS = {
  '4/4': { steps: 16, beats: 4, unit: 4, strong: [0, 8], medium: [4, 12], beatSteps: [0, 4, 8, 12], num: 4, den: 4 },
  '3/4': { steps: 12, beats: 3, unit: 4, strong: [0], medium: [4, 8], beatSteps: [0, 4, 8], num: 3, den: 4 },
  '6/8': { steps: 12, beats: 2, unit: 8, strong: [0], medium: [6], beatSteps: [0, 6], num: 6, den: 8 }
};
E.meter = (song) => E.METERS[song.meter] || E.METERS['4/4'];
E.barTicks = (song) => E.meter(song).steps * E.STEP;

/* ---------- theory ---------- */
E.SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10]
};
E.SCALE_NAMES = { minor: 'minor', major: 'major', dorian: 'dorian', mixolydian: 'mixolydian' };
const Q = {
  M: { iv: [0, 4, 7], sfx: '' }, m: { iv: [0, 3, 7], sfx: 'm' }, dim: { iv: [0, 3, 6], sfx: '°' }, aug: { iv: [0, 4, 8], sfx: '+' },
  '7': { iv: [0, 4, 7, 10], sfx: '7' }, M7: { iv: [0, 4, 7, 11], sfx: 'maj7' }, m7: { iv: [0, 3, 7, 10], sfx: 'm7' }, m7b5: { iv: [0, 3, 6, 10], sfx: 'ø' },
  sus2: { iv: [0, 2, 7], sfx: 'sus2' }, sus4: { iv: [0, 5, 7], sfx: 'sus4' }
};
E.Q = Q;
E.scalePcs = (key) => (E.SCALES[key.scale] || E.SCALES.minor).map((x) => (x + key.root) % 12);
E.inScale = (key, p) => E.scalePcs(key).includes(((p % 12) + 12) % 12);
// note spelling follows the key: flats in flat keys, sharps elsewhere
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
let useFlats = false;
E.flatKey = (key) => { const off = { major: 0, minor: 3, dorian: -2, mixolydian: -7 }[key.scale] || 0; const parent = ((key.root + off) % 12 + 12) % 12; return [5, 10, 3, 8, 1, 6].includes(parent); };
E.setSpelling = (key) => { useFlats = !!key && E.flatKey(key); };
E.pcName = (pc) => (useFlats ? FLAT : NOTE)[((pc % 12) + 12) % 12];
E.keyName = (key) => E.pcName(key.root) + ' ' + (E.SCALE_NAMES[key.scale] || key.scale);
E.chordName = (c) => c ? E.pcName(c.root) + (Q[c.q] ? Q[c.q].sfx : '') : '';
E.chordPcs = (c) => Q[c.q].iv.map((x) => (x + c.root) % 12);
E.diatonic = function (key, deg, sevenths) {
  const s = E.SCALES[key.scale] || E.SCALES.minor;
  const r = s[deg % 7], t = s[(deg + 2) % 7], f = s[(deg + 4) % 7], sv = s[(deg + 6) % 7];
  const i3 = (t - r + 12) % 12, i5 = (f - r + 12) % 12, i7 = (sv - r + 12) % 12;
  let q;
  if (i3 === 4 && i5 === 7) q = sevenths ? (i7 === 11 ? 'M7' : '7') : 'M';
  else if (i3 === 3 && i5 === 7) q = sevenths ? 'm7' : 'm';
  else if (i3 === 3 && i5 === 6) q = sevenths ? 'm7b5' : 'dim';
  else q = 'aug';
  return { root: (r + key.root) % 12, q, deg: deg % 7 };
};
E.degreeOf = (key, pc) => { const s = E.scalePcs(key); return s.indexOf(((pc % 12) + 12) % 12); };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
E.roman = (key, c) => { if (!c) return ''; const d = E.degreeOf(key, c.root); if (d < 0) return ''; const r = ROMAN[d]; return /^m|dim|m7b5/.test(c.q) ? r.toLowerCase() + (c.q === 'dim' || c.q === 'm7b5' ? '°' : '') : r; };
// voice a chord near a centre, voice leading from previous
E.voice = function (c, prev, lo, hi) {
  lo = lo || 52; hi = hi || 72;
  const pcs = Q[c.q].iv.map((x) => (x + c.root) % 12);
  let best = null, bs = 1e9;
  for (let base = lo - 12; base <= hi; base++) {
    if (base % 12 !== pcs[0] && base % 12 !== pcs[1] && base % 12 !== pcs[2]) continue;
    // build ascending voicing starting at base using all pcs once
    const startIdx = pcs.indexOf(base % 12);
    const order = pcs.slice(startIdx).concat(pcs.slice(0, startIdx));
    const v = []; let cur = base;
    for (const pc of order) { while (cur % 12 !== pc) cur++; v.push(cur); cur++; }
    if (v[0] < lo || v[v.length - 1] > hi) continue;
    let s = 0;
    if (prev && prev.length) { for (const n of v) { let m = 99; for (const q of prev) m = Math.min(m, Math.abs(n - q)); s += m; } }
    else s = Math.abs((v[0] + v[v.length - 1]) / 2 - (lo + hi) / 2);
    if (s < bs) { bs = s; best = v; }
  }
  return best || pcs.map((p) => 60 + p);
};
// Krumhansl key finding
const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KMIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
E.detectKey = function (notes) {
  const h = new Array(12).fill(0);
  for (const n of notes) h[((n.p % 12) + 12) % 12] += (n.d || 1) * ((n.v || 90) / 100);
  const tot = h.reduce((a, b) => a + b, 0);
  if (!tot) return null;
  function corr(prof, r) { let mx = 0, my = 0; for (let i = 0; i < 12; i++) { mx += h[i]; my += prof[i]; } mx /= 12; my /= 12; let a = 0, b = 0, c = 0; for (let i = 0; i < 12; i++) { const x = h[(i + r) % 12] - mx, y = prof[i] - my; a += x * y; b += x * x; c += y * y; } return a / Math.sqrt(b * c || 1); }
  let best = { root: 9, scale: 'minor', s: -2 };
  for (let r = 0; r < 12; r++) { const a = corr(KMAJ, r), b = corr(KMIN, r); if (a > best.s) best = { root: r, scale: 'major', s: a }; if (b > best.s) best = { root: r, scale: 'minor', s: b }; }
  return { root: best.root, scale: best.scale };
};

/* ---------- genres ---------- */
E.GENRES = {
  techno: { name: 'Techno', bpm: [126, 138], def: 132, swing: 50, mode: 'minor', L: 4, sevenths: 0.3, melScale: 'scale', mel: { density: 0.55, len: 1.4, range: [62, 79] }, chordRhythm: 'stab', bass: 'offbeat',
    sections: [['intro', 16], ['build', 8], ['chorus', 16], ['break', 16], ['build', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 5, 6], [0, 6, 0, 6], [0, 0, 3, 3]], chorus: [[0, 0, 5, 6], [5, 6, 0, 0], [0, 3, 0, 6]] } },
  triphop: { name: 'Trip hop', bpm: [70, 82], def: 75, swing: 50, mode: 'minor', L: 4, sevenths: 0.6, melScale: 'scale', mel: { density: 0.38, len: 3.2, range: [62, 81] }, chordRhythm: 'pad', bass: 'long',
    sections: [['intro', 8], ['verse', 16], ['chorus', 8], ['verse', 16], ['break', 8], ['chorus', 8], ['outro', 8]],
    progs: { verse: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 0, 5, 5], [0, 6, 5, 6]], chorus: [[5, 6, 0, 0], [3, 5, 0, 6], [5, 2, 6, 0]] } },
  hiphop: { name: 'Hip hop', bpm: [84, 98], def: 90, swing: 56, mode: 'minor', L: 4, sevenths: 0.7, melScale: 'penta', mel: { density: 0.5, len: 1.6, range: [62, 79] }, chordRhythm: 'half', bass: 'kick',
    sections: [['intro', 4], ['verse', 16], ['chorus', 8], ['verse', 16], ['chorus', 8], ['outro', 4]],
    progs: { verse: [[0, 0, 3, 3], [0, 5, 3, 4], [0, 6, 5, 4], [5, 5, 0, 0]], chorus: [[5, 6, 0, 0], [3, 4, 0, 0], [0, 5, 3, 4]] } },
  newwave: { name: 'New wave', bpm: [114, 130], def: 122, swing: 50, mode: 'either', L: 4, sevenths: 0.1, melScale: 'scale', mel: { density: 0.6, len: 1.8, range: [62, 81] }, chordRhythm: 'eighths', bass: 'drive',
    sections: [['intro', 8], ['verse', 16], ['chorus', 8], ['verse', 16], ['chorus', 8], ['break', 8], ['chorus', 8], ['outro', 8]],
    progs: { verse: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 4, 5, 3]], chorus: [[5, 3, 0, 4], [3, 4, 0, 0], [0, 4, 5, 3]] } },
  blues: { name: 'Blues', bpm: [70, 110], def: 92, swing: 66, mode: 'major', L: 12, sevenths: 1, dom: true, melScale: 'blues', mel: { density: 0.45, len: 2.2, range: [62, 81] }, chordRhythm: 'shuffle', bass: 'walk', shuffle: true,
    sections: [['intro', 12], ['verse', 12], ['verse', 12], ['chorus', 12], ['verse', 12], ['outro', 4]],
    progs: { verse: [[0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], [0, 3, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], [0, 0, 0, 0, 3, 3, 0, 0, 4, 4, 0, 4], [0, 0, 0, 0, 3, 3, 0, 0, 1, 4, 0, 4], [0, 3, 0, 0, 3, 3, 0, 5, 1, 4, 0, 4]], chorus: [[0, 3, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], [0, 3, 0, 0, 3, 3, 0, 0, 1, 4, 0, 4], [0, 3, 0, 0, 3, 3, 0, 5, 1, 4, 0, 4]] } }
};
E.GENRES.free = { name: 'Free flow', bpm: [70, 140], def: 100, swing: 52, mode: 'either', L: 4, sevenths: 0.4, melScale: 'scale', mel: { density: 0.5, len: 2, range: [62, 81] }, chordRhythm: 'half', bass: 'kick', free: true,
  sections: [['intro', 8], ['verse', 16], ['prechorus', 4], ['chorus', 8], ['verse', 16], ['chorus', 8], ['outro', 8]],
  progs: { verse: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 4, 5, 3]], chorus: [[5, 6, 0, 0], [3, 4, 0, 0], [5, 3, 0, 4]] } };
/* ---------- more genres: house, acid, trance, eurodance, breakbeat, EBM, punk ----------
   Techniques, never anyone's riffs: the organ bass and piano stabs of early house, the sliding 303 line of acid,
   the arpeggios and rolling bass of trance, the offbeat octave bass of eurodance, the chopped breaks of big beat,
   the stomp and sequenced bass of EBM, the eighth note power chords and skate beat of punk. */
Object.assign(E.GENRES, {
  house: { name: 'House', bpm: [118, 128], def: 124, swing: 50, mode: 'either', L: 4, sevenths: 0.6, melScale: 'scale', mel: { density: 0.5, len: 1.6, range: [62, 81] }, chordRhythm: 'housestab', bass: 'organ',
    sections: [['intro', 16], ['verse', 16], ['build', 8], ['chorus', 16], ['break', 16], ['build', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 0, 5, 5], [0, 3, 0, 3], [0, 5, 3, 4], [5, 3, 0, 4]], chorus: [[0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 5, 4]] } },
  acid: { name: 'Acid', bpm: [128, 142], def: 136, swing: 50, mode: 'minor', L: 4, sevenths: 0.2, melScale: 'scale', melStyle: 'acid', mel: { density: 0.55, len: 1, range: [55, 72] }, chordRhythm: 'stab', bass: 'acid',
    sections: [['intro', 16], ['build', 8], ['drop', 16], ['break', 8], ['build', 8], ['drop', 16], ['outro', 8]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 6, 6], [0, 0, 5, 5]], chorus: [[0, 0, 0, 0], [0, 6, 0, 6], [0, 0, 3, 3]] } },
  trance: { name: 'Trance', bpm: [132, 140], def: 136, swing: 50, mode: 'minor', L: 4, sevenths: 0.1, melScale: 'scale', mel: { density: 0.5, len: 2.4, range: [64, 84] }, chordRhythm: 'arp', bass: 'rolling',
    sections: [['intro', 16], ['verse', 16], ['build', 8], ['chorus', 16], ['break', 16], ['build', 16], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 5, 2, 6], [0, 6, 5, 6], [5, 3, 0, 4], [0, 3, 5, 6], [0, 2, 5, 6], [0, 4, 5, 3], [3, 5, 0, 6], [5, 6, 0, 4]], chorus: [[5, 3, 0, 6], [0, 5, 3, 6], [5, 6, 0, 0], [0, 5, 3, 4], [3, 5, 0, 6], [5, 2, 3, 0], [0, 6, 3, 4], [5, 6, 4, 0]] } },
  eurodance: { name: 'Eurodance', bpm: [126, 140], def: 132, swing: 50, mode: 'minor', L: 4, sevenths: 0.1, melScale: 'scale', mel: { density: 0.65, len: 1.4, range: [64, 81] }, chordRhythm: 'stab', bass: 'euro',
    sections: [['intro', 8], ['verse', 16], ['prechorus', 8], ['chorus', 16], ['verse', 16], ['prechorus', 8], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 5, 6, 4], [0, 6, 5, 6], [0, 3, 6, 4]], chorus: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 6, 5, 4]] } },
  breakbeat: { name: 'Breakbeat', bpm: [96, 114], def: 104, swing: 50, mode: 'minor', L: 4, sevenths: 0.2, melScale: 'penta', mel: { density: 0.55, len: 1.2, range: [60, 79] }, chordRhythm: 'stab', bass: 'kick',
    sections: [['intro', 8], ['verse', 16], ['build', 8], ['drop', 16], ['break', 8], ['build', 8], ['drop', 16], ['outro', 8]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 6, 5], [0, 3, 0, 3]], chorus: [[0, 6, 5, 6], [0, 0, 3, 4]] } },
  ebm: { name: 'EBM', bpm: [116, 130], def: 122, swing: 50, mode: 'minor', L: 4, sevenths: 0, melScale: 'scale', call: true, mel: { density: 0.45, len: 1.4, range: [60, 76] }, chordRhythm: 'stab', bass: 'ebm',
    sections: [['intro', 8], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 5, 5], [0, 0, 6, 6]], chorus: [[0, 0, 5, 6], [0, 5, 0, 6], [0, 0, 3, 3]] } },
  punk: { name: 'Punk', bpm: [140, 185], def: 176, swing: 50, mode: 'major', L: 4, sevenths: 0, melScale: 'penta', mel: { density: 0.6, len: 1.6, range: [60, 79] }, chordRhythm: 'power', bass: 'pump8',
    sections: [['intro', 4], ['verse', 8], ['chorus', 8], ['verse', 8], ['chorus', 8], ['break', 4], ['chorus', 8], ['outro', 4]],
    progs: { verse: [[0, 3, 4, 3], [0, 4, 5, 3], [0, 0, 3, 4], [0, 5, 3, 4]], chorus: [[3, 4, 0, 0], [5, 3, 0, 4], [0, 4, 3, 3]] } },
  // rock (the Stones, Nirvana): power chords and a driving eighth note bass, kick on 1 and 3, the snare hard on 2 and 4; minor riffs or major anthems
  rock: { name: 'Rock', bpm: [100, 165], def: 124, swing: 50, mode: 'either', L: 4, sevenths: 0, melScale: 'penta', mel: { density: 0.55, len: 1.8, range: [60, 79] }, chordRhythm: 'power', bass: 'pump8',
    sections: [['intro', 8], ['verse', 16], ['chorus', 8], ['verse', 16], ['chorus', 8], ['break', 8], ['chorus', 8], ['outro', 4]],
    progs: { verse: [[0, 3, 2, 5], [0, 0, 6, 3], [0, 6, 3, 0], [0, 4, 0, 4], [0, 2, 3, 3]], chorus: [[3, 4, 0, 0], [5, 6, 0, 0], [0, 6, 3, 4], [3, 0, 4, 4]] } },
  // pop (ABBA, Michael Jackson): a hook that sings, chords that move in four, a clean bass; a disco floor or a tight groove
  pop: { name: 'Pop', bpm: [96, 124], def: 112, swing: 50, mode: 'either', L: 4, sevenths: 0.25, melScale: 'scale', mel: { density: 0.55, len: 2, range: [62, 81] }, chordRhythm: 'pump', bass: 'drive',
    sections: [['intro', 8], ['verse', 16], ['prechorus', 8], ['chorus', 16], ['verse', 16], ['prechorus', 8], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [0, 3, 0, 3], [5, 3, 5, 3]], chorus: [[0, 4, 5, 3], [3, 4, 0, 5], [5, 3, 0, 4], [3, 4, 2, 5]] } }
});
// beat styles any genre can borrow: a funk groove, the disco hat under rock, a latin clave
/* ---------- five more genres: drum and bass, UK garage, dub, synthwave, funk and disco ----------
   Techniques, never anyone's riffs: the two step and the chopped jungle break at 174, the reese and the jump up bass,
   the shuffled two step of garage, the one drop and the deep melodic bass of dub, the gated snare and the 80s arpeggio
   of synthwave, the syncopated sixteenths, the guitar chops and the octave bass of funk and disco. */
Object.assign(E.GENRES, {
  dnb: { name: 'Drum and bass', bpm: [168, 178], def: 174, swing: 50, mode: 'minor', L: 4, sevenths: 0.65, melScale: 'scale', mel: { density: 0.34, len: 2.6, range: [57, 77] }, chordRhythm: 'pad', bass: 'reese',
    sections: [['intro', 16], ['drop', 32], ['break', 16], ['build', 8], ['drop', 32], ['outro', 16]],
    progs: { verse: [[0, 0, 5, 5], [0, 6, 5, 6], [0, 3, 0, 3], [0, 0, 6, 6]], chorus: [[0, 5, 6, 4], [5, 6, 0, 0], [0, 6, 5, 4], [0, 0, 5, 6]] } },
  garage: { name: 'UK garage', bpm: [128, 136], def: 132, swing: 62, mode: 'minor', L: 4, sevenths: 0.8, melScale: 'scale', mel: { density: 0.45, len: 1.4, range: [62, 81] }, chordRhythm: 'housestab', bass: 'garage',
    sections: [['intro', 16], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 5, 3, 4], [0, 3, 0, 3], [0, 6, 5, 6], [5, 3, 0, 4]], chorus: [[5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 0, 5]] } },
  dub: { name: 'Dub', bpm: [66, 84], def: 74, swing: 54, mode: 'minor', L: 4, sevenths: 0.3, melScale: 'penta', mel: { density: 0.3, len: 2.4, range: [60, 79] }, chordRhythm: 'skank', bass: 'dub',
    sections: [['intro', 8], ['verse', 16], ['chorus', 8], ['break', 16], ['verse', 16], ['chorus', 8], ['outro', 8]],
    progs: { verse: [[0, 0, 3, 3], [0, 6, 0, 6], [0, 3, 0, 4], [0, 0, 6, 5]], chorus: [[3, 4, 0, 0], [5, 6, 0, 0], [0, 3, 4, 0]] } },
  synthwave: { name: 'Synthwave', bpm: [84, 118], def: 100, swing: 50, mode: 'minor', L: 4, sevenths: 0.3, melScale: 'scale', mel: { density: 0.5, len: 2.2, range: [64, 84] }, chordRhythm: 'pad', bass: 'drive',
    sections: [['intro', 8], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 5, 2, 6], [0, 6, 5, 6], [5, 3, 0, 4], [0, 3, 5, 4]], chorus: [[5, 3, 0, 4], [0, 5, 3, 6], [3, 4, 5, 5]] } },
  funk: { name: 'Funk and disco', bpm: [100, 124], def: 112, swing: 54, mode: 'either', L: 4, sevenths: 0.8, melScale: 'penta', mel: { density: 0.55, len: 1.4, range: [62, 81] }, chordRhythm: 'chop', bass: 'funk',
    sections: [['intro', 8], ['verse', 16], ['chorus', 8], ['verse', 16], ['chorus', 8], ['break', 8], ['chorus', 8], ['outro', 8]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 3, 3], [0, 3, 0, 3], [0, 6, 0, 6]], chorus: [[3, 4, 0, 0], [3, 3, 0, 0], [5, 3, 4, 0]] } }
});
/* ---------- five more genres: dub techno, minimal techno, ambient, chillout, club ----------
   Techniques, never anyone's tracks: the chord stab and its echoes over a deep sub, the dry clicks and shifting motif of minimal,
   long pads with barely a beat, a laid back beat under warm Rhodes, the Amsterdam club groove with a rolling bass and tribal percussion. */
Object.assign(E.GENRES, {
  dubtechno: { name: 'Dub techno', bpm: [116, 126], def: 120, swing: 52, mode: 'minor', L: 4, sevenths: 0.9, melScale: 'penta', mel: { density: 0.18, len: 3.5, range: [60, 79] }, chordRhythm: 'dubchord', bass: 'dubsub',
    sections: [['intro', 16], ['verse', 16], ['chorus', 32], ['break', 16], ['chorus', 32], ['outro', 16]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 3, 3], [0, 0, 5, 5]], chorus: [[0, 0, 3, 3], [5, 5, 0, 0], [0, 3, 0, 3], [0, 0, 0, 0]] } },
  minimal: { name: 'Minimal techno', bpm: [124, 130], def: 126, swing: 54, mode: 'minor', L: 4, sevenths: 0.4, melScale: 'penta', mel: { density: 0.3, len: 1, range: [60, 76] }, chordRhythm: 'stab', bass: 'minimal',
    sections: [['intro', 16], ['verse', 16], ['chorus', 32], ['break', 16], ['chorus', 32], ['outro', 16]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 0, 3]], chorus: [[0, 0, 3, 3], [0, 0, 6, 6], [0, 0, 0, 0]] } },
  ambient: { name: 'Ambient', bpm: [60, 90], def: 72, swing: 50, mode: 'either', L: 4, sevenths: 0.7, melScale: 'penta', mel: { density: 0.16, len: 6, range: [64, 84] }, chordRhythm: 'pad', bass: 'drone',
    sections: [['intro', 16], ['verse', 16], ['chorus', 16], ['break', 16], ['chorus', 16], ['outro', 16]],
    progs: { verse: [[0, 0, 5, 5], [0, 3, 0, 3], [0, 0, 3, 3]], chorus: [[3, 4, 0, 0], [5, 3, 0, 0], [0, 5, 3, 3]] } },
  chillout: { name: 'Chillout', bpm: [85, 110], def: 96, swing: 56, mode: 'either', L: 4, sevenths: 0.85, melScale: 'scale', mel: { density: 0.35, len: 3, range: [62, 81] }, chordRhythm: 'rhodes', bass: 'long',
    sections: [['intro', 8], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['break', 8], ['chorus', 16], ['outro', 8]],
    progs: { verse: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 6]], chorus: [[3, 4, 0, 5], [5, 3, 0, 4], [3, 0, 4, 5]] } },
  club: { name: 'Club', bpm: [123, 128], def: 125, swing: 56, mode: 'minor', L: 4, sevenths: 0.6, melScale: 'penta', mel: { density: 0.35, len: 1.4, range: [62, 79] }, chordRhythm: 'housestab', bass: 'tech',
    sections: [['intro', 16], ['verse', 16], ['build', 8], ['drop', 32], ['break', 16], ['build', 8], ['drop', 32], ['outro', 16]],
    progs: { verse: [[0, 0, 0, 0], [0, 0, 5, 5], [0, 3, 0, 3]], chorus: [[0, 5, 3, 4], [5, 3, 0, 0], [0, 0, 3, 4]] } }
});
/* ---------- Divine Monday: the signature genre ----------
   Two faces of one groove that always swings: calm sections play a broken beat pulled towards house (the trip hop of Bristol on a dance floor),
   the big ones four on the floor with disco hats (the diva house of the nineties). The same warm organ bass, the same chord colour, a simple
   melody you can sing. Over everything a light: the C at 523 Hz returns in every track, as root, third, fifth or ninth, never the same way twice.
   Before the biggest chorus it teases: the floor falls away, then everything lands at once, a step higher. Even a dark track ends in light. */
Object.assign(E.GENRES, {
  divine: { name: 'Divine Monday', bpm: [107, 135], def: 125, swing: 58, mode: 'either', L: 4, sevenths: 0.85, melScale: 'scale', mel: { density: 0.42, len: 5, range: [62, 84] }, chordRhythm: 'housestab', bass: 'divine',
    sections: [['intro', 16], ['verse', 16], ['chorus', 16], ['verse', 16], ['chorus', 16], ['break', 16], ['build', 8], ['chorus', 32], ['outro', 16]],
    progs: { verse: [[0, 3, 0, 3], [0, 5, 3, 4], [0, 6, 5, 6], [5, 3, 0, 4]], chorus: [[5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 0, 0], [0, 4, 5, 3]] } }
});
// a key in which the light C is at home: its root, third, fifth or ninth
E.divineKey = (seed) => rng(hash(seed, 'divinekey')).pick([{ root: 0, scale: 'major' }, { root: 9, scale: 'minor' }, { root: 0, scale: 'dorian' }, { root: 5, scale: 'major' }, { root: 8, scale: 'major' }, { root: 10, scale: 'major' }, { root: 5, scale: 'minor' }, { root: 0, scale: 'minor' }]);
// the light: the C at 523 Hz (MIDI 72), soft, on a bar whose chord holds a C. Each track picks its own way: a halo, a chime or an echo, at its own moment
E.lightC = function (song, inBar, chord, si) {
  const lift = E.liftOf(song); if (chord && lift && si >= lift.from) chord = { root: (chord.root + lift.by) % 12, q: chord.q }; // after the lift the C has to fit the higher chord
  if (!chord || !E.chordPcs(chord).includes(0)) return [];
  const r = rng(hash(song.seed, 'light')), role = r.pick(['halo', 'chime', 'echo']), at = r.pick([0, 0, 2, 6]), every = r.pick([4, 8]);
  if (role === 'halo') return inBar % every === at % every ? [{ t: 0, d: E.barTicks(song) - 30, p: 72, v: 40 }] : [];
  if (role === 'chime') return inBar % every === 0 ? [{ t: at * E.STEP, d: E.STEP * 6, p: 72, v: 48 }] : [];
  return inBar % 8 === 0 ? [0, 3, 6].map((x, i) => ({ t: (at + x) * E.STEP, d: E.STEP * 2, p: 72, v: 46 - i * 10 })) : [];
};
// the tease sits on the section just before the last chorus
E.teaseAt = (song) => { let li = -1; song.sections.forEach((x, i) => { if (x.type === 'chorus' || x.type === 'drop') li = i; }); return li > 1 ? li - 1 : -1; };
E.GENRES.songwriter = { name: 'Singer songwriter', bpm: [70, 112], def: 92, swing: 54, mode: 'either', L: 4, sevenths: 0.25, melScale: 'scale', mel: { density: 0.42, len: 2.4, range: [60, 79] }, chordRhythm: 'strum', bass: 'folk',
  sections: [['intro', 4], ['verse', 16], ['chorus', 8], ['verse', 16], ['chorus', 8], ['break', 8], ['chorus', 8], ['outro', 4]],
  progs: { verse: [[0, 4, 5, 3], [0, 3, 0, 4], [5, 3, 0, 4], [0, 5, 3, 4]], chorus: [[3, 0, 4, 5], [3, 4, 0, 0], [5, 3, 0, 4], [3, 4, 5, 5]] } };
E.FLAVORS = { genre: 'Genre beat', funk: 'Funk sixteenths', discorock: 'Disco rock', latin: 'Latin', jungle: 'Jungle break' };
const FLAVOR_W = { hiphop: { funk: 0.25 }, newwave: { discorock: 0.1, funk: 0.05 }, free: { funk: 0.15, discorock: 0.1, latin: 0.1 }, triphop: { latin: 0.12 }, house: { discorock: 0.15 }, punk: {}, blues: {}, dnb: { jungle: 0.35 }, garage: {}, dub: {}, synthwave: {}, funk: { discorock: 0.12 }, dubtechno: {}, minimal: {}, ambient: {}, chillout: {}, club: {}, divine: {}, songwriter: {} };
E.flavorOf = function (song) {
  if (!song.arr) return null;
  if (song.flavor) return song.flavor === 'genre' ? null : song.flavor;
  const w = FLAVOR_W[song.genre]; if (!w) return null;
  const r = rng(hash(song.seed, 'flavor', song.genre)); let x = r();
  for (const k in w) { x -= w[k] * 1.5; if (x < 0) return k; }
  return null;
};
// the genre's own drums for the new genres, and the borrowed styles; true when it wrote the beat

// the four on the floor genres: the kick stays, everything around it comes from a pool of patterns per genre,
// so every new beat has its own hats, claps, percussion and rumble (the signature of the genre stays in the weights)
const HAT_P = { h16: (s) => (s % 4 === 2 ? 84 : s % 2 === 0 ? 60 : 42), h16gap: (s) => (s % 4 === 3 ? 0 : s % 4 === 2 ? 84 : s % 2 === 0 ? 60 : 44), h8: (s) => (s % 2 ? 0 : s % 4 === 2 ? 82 : 56), off: (s) => (s % 4 === 2 ? 82 : 0), gallop: (s) => ([0, 2, 3].includes(s % 4) ? (s % 4 === 2 ? 82 : 52) : 0), three: (s) => (s % 3 === 0 ? 70 : 0), soft16: (s) => (s % 2 ? 40 : 0), none: () => 0 };
const OH_P = { off: [2, 6, 10, 14], late: [6, 14], one: [14], ten: [10], none: [], shuffle: [3, 11] };
const CLAP_P = { two4: [[4, 12]], four: [[12]], pick: [[4, 12], [15]], ghosts: [[4, 12], [7, 11]], double: [[4, 12], [13]], drag: [[4, 12], [3, 11]] };
const PERC_P = { rim: [3, 11], late: [7, 15], tri: [2, 10, 14], quad: [3, 6, 11, 14], e5: [0, 3, 6, 10, 13], e3: [3, 9, 14], none: [], shaker: 'shaker' };
const RUMBLE_P = { none: [], off: [2, 6, 10, 14], pre: [14, 15], three: [3, 11], roll: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15] };
const ELEC = {
  house: { hats: { soft16: 3, h8: 2, gallop: 1.5, h16gap: 1, none: 1 }, oh: { off: 6, late: 1, none: 0.5 }, clap: { two4: 4, pick: 2, ghosts: 2, double: 1 }, perc: { shaker: 3, rim: 2, e5: 2, quad: 1.5, tri: 1, late: 1 }, rumble: { none: 6, pre: 1 }, snare: 0.15 },
  acid: { hats: { h16: 3, h16gap: 2, gallop: 2, h8: 1.5, off: 1, three: 1 }, oh: { off: 3, none: 2, late: 1.5, ten: 1 }, clap: { two4: 4, four: 1.5, pick: 1.5, drag: 1, ghosts: 1 }, perc: { rim: 3, late: 2, e3: 2, e5: 1.5, none: 1, tri: 1 }, rumble: { none: 5, off: 1.5, three: 1 }, snare: 0.1 },
  trance: { hats: { soft16: 3, h16: 2, h16gap: 1.5, h8: 1, none: 1 }, oh: { off: 8, late: 0.5 }, clap: { two4: 4, pick: 2, double: 1.5, ghosts: 1 }, perc: { none: 2, rim: 2, late: 2, tri: 1.5, e3: 1 }, rumble: { none: 4, roll: 2, off: 1.5 }, snare: 0.4 },
  eurodance: { hats: { soft16: 2, h8: 2, h16gap: 1.5, none: 1.5 }, oh: { off: 8, late: 0.5 }, clap: { two4: 4, pick: 2, double: 1 }, perc: { none: 2, rim: 2, tri: 1, shaker: 2 }, rumble: { none: 6, pre: 1 }, snare: 1 },
  ebm: { hats: { off: 3, h8: 2, h16: 1.5, gallop: 1, three: 1 }, oh: { none: 3, one: 1.5, ten: 1 }, clap: { two4: 5, drag: 1.5, double: 1 }, perc: { e5: 2, quad: 2, rim: 1.5, e3: 1.5, shaker: 1 }, rumble: { none: 4, three: 1.5, pre: 1 }, snare: 1 }
};
// a kick pattern of k hits spread evenly over n steps, turned by rot: the same law that makes many folk rhythms
const euclidR = (k, n, rot) => { const o = []; for (let i = 0; i < n; i++) if (((i + rot) * k) % n < k) o.push(i); return o; };

// beats from songs made since beat generation 2 get much more room inside the genre: kick figures, generated hats and perc, rides
// acid stands on four on the floor; the 303 does the twisting
const KICK_W = { acid: { floor: 6, push: 2.5, skip: 1 }, house: { floor: 6, push: 1.5, skip: 1 }, trance: { floor: 7, push: 1.2 }, eurodance: { floor: 7, push: 1 }, ebm: { floor: 5, push: 1.5, broken: 1 } };
E.elecBeat2 = function (song, g, p, r) {
  const W = ELEC[g], N = p[0].length, kv = g === 'ebm' ? 122 : 118, kick = pickW(r, KICK_W[g] || { floor: 1 });
  const ks = kick === 'half' ? [0, 8] : kick === 'broken' ? r.pick([[0, 4, 7, 12], [0, 6, 8, 12], [0, 4, 10, 12], [0, 3, 8, 11]]) : [0, 4, 8, 12];
  ks.forEach((s) => setL(p, K, s, kv));
  if (kick === 'push') r.pick([[11], [14], [7], [15], [10], [3, 11], [6]]).forEach((s) => setL(p, K, s, 84 + r.int(20)));
  if (kick === 'skip') setL(p, K, r.pick([2, 6, 10, 14]), 96);
  // hats: half the time from the genre's table, half the time a fresh figure with its own accents
  if (r.chance(0.35)) { const hats = HAT_P[pickW(r, W.hats)]; for (let s = 0; s < N; s++) { const v = hats(s); if (v) setL(p, HH, s, Math.max(30, v + r.int(8) - 4)); } }
  else { const k = r.pick([5, 6, 7, 9, 10, 11, 12, 13]), rot = r.int(16), acc = r.pick([2, 3, 4]), hs = euclidR(k, 16, rot);
    hs.forEach((s, i) => setL(p, HH, s, (i % acc === 0 ? 78 : 46) + r.int(12))); }
  const oh = r.chance(0.7) ? OH_P[pickW(r, W.oh)] : euclidR(r.pick([2, 3]), 16, r.int(16)).filter((s) => !ks.includes(s));
  oh.forEach((s) => { setL(p, OH, s, 80 + r.int(14)); setL(p, HH, s, 0); });
  // clap: mostly the backbeat; acid and ebm may leave it out or move it
  const cw = Object.assign({}, W.clap); if (g === 'ebm') { cw.none = 1.5; cw.four = (cw.four || 0) + 1; }
  const ck = pickW(r, cw), clap = ck === 'none' ? [[]] : CLAP_P[ck], useSnare = r.chance(W.snare);
  clap[0].forEach((s) => { setL(p, CP, s, 98 + r.int(8)); if (useSnare) setL(p, SN, s, g === 'ebm' ? 120 : 108); });
  (clap[1] || []).forEach((s) => setL(p, CP, s, 44 + r.int(16)));
  if (ck === 'none' && r.chance(0.6)) euclidR(r.pick([2, 3, 5]), 16, r.int(16)).forEach((s) => setL(p, SN, s, 58 + r.int(30)));
  // perc: from the table, or a generated figure
  if (r.chance(0.45)) { const perc = PERC_P[pickW(r, W.perc)]; if (perc === 'shaker') { for (let s = 0; s < N; s++) setL(p, PC, s, s % 2 ? 36 + r.int(10) : 50 + r.int(10)); } else perc.forEach((s) => setL(p, PC, s, 62 + r.int(24))); }
  else euclidR(r.pick([3, 4, 5, 7]), 16, r.int(16)).forEach((s) => setL(p, PC, s, 56 + r.int(30)));
  const rumble = RUMBLE_P[pickW(r, kick === 'half' ? Object.assign({}, W.rumble, { roll: 3, off: 2 }) : W.rumble)];
  rumble.forEach((s) => { if (!p[K][s]) setL(p, K2, s, 46 + r.int(16)); });
};
E.elecBeat = function (song, g, p, r) {
  if ((song.beatGen || 1) >= 2) return E.elecBeat2(song, g, p, r);
  const W = ELEC[g], N = p[0].length;
  [0, 4, 8, 12].forEach((s) => setL(p, K, s, g === 'ebm' ? 122 : 118));
  const hats = HAT_P[pickW(r, W.hats)], oh = OH_P[pickW(r, W.oh)], clap = CLAP_P[pickW(r, W.clap)], perc = PERC_P[pickW(r, W.perc)], rumble = RUMBLE_P[pickW(r, W.rumble)];
  for (let s = 0; s < N; s++) { const v = hats(s); if (v && !oh.includes(s)) setL(p, HH, s, Math.max(30, v + r.int(8) - 4)); }
  oh.forEach((s) => setL(p, OH, s, 84 + r.int(10)));
  const useSnare = r.chance(W.snare);
  clap[0].forEach((s) => { setL(p, CP, s, 98 + r.int(8)); if (useSnare) setL(p, SN, s, g === 'ebm' ? 120 : 108); });
  (clap[1] || []).forEach((s) => setL(p, CP, s, 44 + r.int(16)));
  if (perc === 'shaker') { for (let s = 0; s < N; s++) setL(p, PC, s, s % 2 ? 36 + r.int(10) : 50 + r.int(10)); }
  else perc.forEach((s) => setL(p, PC, s, 62 + r.int(24)));
  rumble.forEach((s) => { if (!p[K][s]) setL(p, K2, s, 46 + r.int(16)); });
  if (r.chance(0.25)) setL(p, K, r.pick([14, 15, 7]), 70); // now and then a kick before the next one
};
E.beatFor = function (song, g, p, r, type) {
  const N = p[0].length; if (N !== 16) return false;
  const fl = E.flavorOf(song) || (g === 'funk' ? 'funk' : null), four = () => [0, 4, 8, 12].forEach((s) => setL(p, K, s, 118));
  if (fl === 'jungle') { // a chopped break of our own at full speed: kick and snare around the backbeat, ghost rolls in between
    r.pick([[0, 10], [0, 2, 10], [0, 10, 13], [0, 6, 10]]).forEach((s) => setL(p, K, s, s ? 104 : 120)); setL(p, SN, 4, 118); setL(p, SN, 12, 116);
    const pool = [6, 7, 9, 11, 13, 14, 15]; for (let k = 0, n = 3 + r.int(3); k < n; k++) { const s = r.pick(pool); if (!p[SN][s]) setL(p, SN, s, 34 + r.int(36)); }
    for (let s = 0; s < 16; s++) setL(p, HH, s, s % 4 === 2 ? 80 : s % 2 === 0 ? 62 : 42 + r.int(10));
    if (r.chance(0.6)) setL(p, OH, r.pick([6, 14]), 72); if (r.chance(0.5)) [7, 15].forEach((s) => setL(p, PC, s, 54 + r.int(12)));
    return true;
  }
  if (fl === 'funk') {
    for (let s = 0; s < 16; s++) setL(p, HH, s, s % 4 === 0 ? 86 : s % 2 === 0 ? 70 : 44 + r.int(10));
    r.pick([[0, 7, 10], [0, 3, 10], [0, 6, 10, 11]]).forEach((s) => setL(p, K, s, s ? 100 : 118));
    setL(p, SN, 4, 116); setL(p, SN, 12, 118); r.pick([[6, 9], [7, 14], [9, 15]]).forEach((s) => setL(p, SN, s, 38 + r.int(8)));
    if (r.chance(0.5)) setL(p, OH, 14, 72); return true;
  }
  if (fl === 'discorock') { four(); setL(p, SN, 4, 116); setL(p, SN, 12, 118); for (let s = 0; s < 16; s++) if (s % 4 === 2) setL(p, OH, s, 84); else setL(p, HH, s, s % 4 === 0 ? 76 : 50); return true; }
  if (fl === 'latin') { [0, 6, 8, 14].forEach((s) => setL(p, K, s, s % 8 ? 92 : 112)); [0, 3, 6, 10, 12].forEach((s) => setL(p, PC, s, 78)); for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 62 : 48); setL(p, SN, 12, 84); if (r.chance(0.6)) setL(p, SN, 4, 68); return true; } // the clave groove keeps a backbeat underneath
  if (g === 'rock') { // the rock kit: kick on 1 and 3 with a push, the snare hard on 2 and 4, eighths on the hat or the ride
    setL(p, K, 0, 120); setL(p, K, 8, 112); r.pick([[], [10], [7], [10, 11], [6], [3]]).forEach((s) => setL(p, K, s, 96 + r.int(12)));
    setL(p, SN, 4, 122); setL(p, SN, 12, 124); if (r.chance(0.35)) setL(p, SN, r.pick([7, 15, 14]), 40 + r.int(14));
    const ride = r.chance(0.3); for (let s = 0; s < 16; s += 2) setL(p, ride ? PC : HH, s, s % 4 === 0 ? 88 : 62 + r.int(12));
    if (!ride && r.chance(0.4)) setL(p, OH, 14, 82); return true;
  }
  if (g === 'pop') { // pop: half the songs ride a disco floor (Dancing Queen), half a tight groove (Billie Jean)
    if (rng(hash(song.seed, 'popkit'))() < 0.45) { four(); setL(p, SN, 4, 114); setL(p, SN, 12, 116); setL(p, CP, 4, 80); setL(p, CP, 12, 82); for (let s = 0; s < 16; s++) if (s % 4 === 2) setL(p, OH, s, 80); else if (s % 2 === 0 || r.chance(0.5)) setL(p, HH, s, s % 4 === 0 ? 72 : 50); }
    else { setL(p, K, 0, 118); setL(p, K, 8, 110); if (r.chance(0.5)) setL(p, K, r.pick([10, 6, 14]), 90); setL(p, SN, 4, 118); setL(p, SN, 12, 118);
      const six = r.chance(0.5); for (let s = 0; s < 16; s += six ? 1 : 2) setL(p, HH, s, s % 4 === 0 ? 82 : s % 2 === 0 ? 64 : 44 + r.int(8)); if (r.chance(0.4)) setL(p, PC, r.pick([7, 15]), 56); }
    return true;
  }
  if (['house', 'acid', 'trance', 'eurodance', 'ebm'].includes(g)) { E.elecBeat(song, g, p, r); return true; }
  if (g === 'breakbeat') { // three chopped breaks of our own: kick and snare around the backbeat, ghost snares in between
    const v = r.int(3);
    const kicks = [[0, 10], [0, 2, 10], [0, 6, 10]][v], ghosts = [[7, 9, 15], [6, 11], [14]][v];
    kicks.forEach((s) => setL(p, K, s, s ? 104 : 120)); setL(p, SN, 4, 118); setL(p, SN, 12, 116); ghosts.forEach((s) => setL(p, SN, s, 38 + r.int(14)));
    for (let s = 0; s < 16; s += v === 1 ? 1 : 2) setL(p, HH, s, s % 4 === 0 ? 84 : s % 2 === 0 ? 66 : 46);
    if (r.chance(0.6)) setL(p, OH, v === 2 ? 6 : 14, 74);
    return true;
  }
  if (g === 'ebm') { // the stomp: a kick on every beat, snare and clap together, metal on the offbeats
    [0, 4, 8, 12].forEach((s) => setL(p, K, s, 122)); [4, 12].forEach((s) => { setL(p, SN, s, 120); setL(p, CP, s, 110); });
    [2, 6, 10, 14].forEach((s) => setL(p, HH, s, 74));
    if (r.chance(0.6)) for (let s = 1; s < 16; s += 2) setL(p, PC, s, 40 + r.int(16));
    return true;
  }
  if (g === 'punk') { // fast and straight: the skate beat, a gallop, or the snare on every other eighth
    const v = r.int(3);
    if (v === 0) { [0, 8].forEach((s) => setL(p, K, s, 120)); [4, 12].forEach((s) => setL(p, SN, s, 120)); }
    else if (v === 1) { [0, 6, 8].forEach((s) => setL(p, K, s, s === 6 ? 100 : 120)); [4, 12].forEach((s) => setL(p, SN, s, 120)); }
    else { [0, 8].forEach((s) => setL(p, K, s, 120)); [2, 6, 10, 14].forEach((s) => setL(p, SN, s, 112)); }
    for (let s = 0; s < 16; s += 2) setL(p, r.chance(0.5) ? HH : OH, s, s % 4 === 0 ? 100 : 86);
    return true;
  }
  if (g === 'dnb') { // the two step at full speed: kick on 1 and the and of 3, the snare on 2 and 4, ghosts in between
    r.pick([[0, 10], [0, 10, 11], [0, 7, 10], [0, 10, 14]]).forEach((s) => setL(p, K, s, s ? 108 : 122)); setL(p, SN, 4, 120); setL(p, SN, 12, 120);
    [7, 9, 15].forEach((s) => { if (r.chance(0.35)) setL(p, SN, s, 34 + r.int(16)); });
    const sixteen = r.chance(0.45); for (let s = 0; s < 16; s += sixteen ? 1 : 2) setL(p, HH, s, s % 4 === 2 ? 82 : s % 2 === 0 ? 62 : 40 + r.int(10));
    if (r.chance(0.5)) setL(p, OH, r.pick([6, 14]), 74); if (r.chance(0.5)) for (let s = 1; s < 16; s += 2) setL(p, PC, s, 34 + r.int(12));
    return true;
  }
  if (g === 'garage') { // the shuffled two step: a skippy kick, the clap on 2 and 4, rims and offbeat open hats
    r.pick([[0, 10], [0, 7, 10], [0, 3, 10], [0, 9]]).forEach((s) => setL(p, K, s, s ? 104 : 120)); [4, 12].forEach((s) => setL(p, CP, s, 104));
    r.pick([[7, 15], [3, 11], [7, 13]]).forEach((s) => setL(p, PC, s, 66 + r.int(14)));
    for (let s = 0; s < 16; s++) if (s % 4 !== 2) setL(p, HH, s, s % 2 ? 40 + r.int(12) : 62 + r.int(8));
    (r.chance(0.6) ? [2, 6, 10, 14] : [14]).forEach((s) => setL(p, OH, s, 78 + r.int(8)));
    return true;
  }
  if (g === 'dub') { // the one drop: no kick on 1, kick and rim together on 3; or steppers, a kick on every beat
    if (r.chance(0.35)) { [0, 4, 8, 12].forEach((s) => setL(p, K, s, 112)); setL(p, PC, 8, 104); if (r.chance(0.5)) [4, 12].forEach((s) => setL(p, PC, s, 70)); }
    else { setL(p, K, 8, 118); setL(p, PC, 8, 108); if (r.chance(0.4)) setL(p, SN, 8, 80); }
    for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 70 : 52 + r.int(8));
    if (r.chance(0.5)) setL(p, OH, 14, 70); if (r.chance(0.3)) setL(p, SN, 15, 40);
    return true;
  }
  if (g === 'synthwave') { // the 80s beat: a big gated snare on 2 and 4, straight hats, a steady kick
    r.pick([[0, 8], [0, 8, 10], [0, 6, 8]]).forEach((s) => setL(p, K, s, s % 8 ? 100 : 120)); [4, 12].forEach((s) => setL(p, SN, s, 124)); if (r.chance(0.5)) [4, 12].forEach((s) => setL(p, CP, s, 84));
    const sixteen = r.chance(0.35); for (let s = 0; s < 16; s += sixteen ? 1 : 2) setL(p, HH, s, s % 4 === 0 ? 78 : s % 2 === 0 ? 60 : 42);
    if (r.chance(0.4)) [4, 12].forEach((s) => setL(p, PC, s, 62));
    return true;
  }
  if (g === 'dubtechno') { // dub techno: a soft four on the floor, hats far away, a rim now and then; the chord echoes do the rest
    [0, 4, 8, 12].forEach((s) => setL(p, K, s, 112)); [2, 6, 10, 14].forEach((s) => setL(p, OH, s, 56 + r.int(10)));
    if (r.chance(0.6)) for (let s = 1; s < 16; s += 2) setL(p, HH, s, 30 + r.int(10));
    if (r.chance(0.5)) [4, 12].forEach((s) => setL(p, CP, s, 64 + r.int(10)));
    r.pick([[7], [11], [3, 13], [14]]).forEach((s) => setL(p, PC, s, 50 + r.int(14)));
    return true;
  }
  if (g === 'minimal') { // minimal techno: a dry kick, small clicks and rims that shift, the clap soft or gone
    [0, 4, 8, 12].forEach((s) => setL(p, K, s, 118)); [2, 6, 10, 14].forEach((s) => setL(p, HH, s, 72 + r.int(8)));
    for (let s = 1; s < 16; s += 2) if (r.chance(0.35)) setL(p, HH, s, 28 + r.int(10));
    if (r.chance(0.6)) [4, 12].forEach((s) => setL(p, CP, s, 72 + r.int(10)));
    r.pick([[3, 7, 14], [3, 11], [5, 9, 15], [7, 10, 13]]).forEach((s) => setL(p, PC, s, 56 + r.int(16)));
    if (r.chance(0.4)) setL(p, OH, 14, 60);
    return true;
  }
  if (g === 'ambient') { // ambient: barely a beat, a soft pulse, a few far away sounds
    if (r.chance(0.35)) setL(p, K, 0, 74);
    r.pick([[6], [10], [6, 14], [3, 11]]).forEach((s) => setL(p, PC, s, 34 + r.int(14)));
    if (r.chance(0.4)) [0, 4, 8, 12].forEach((s) => setL(p, HH, s, 26 + r.int(8)));
    return true;
  }
  if (g === 'chillout') { // chillout: a laid back beat, the snare soft on 2 and 4, a shaker, plenty of air
    r.pick([[0, 10], [0, 7, 10], [0, 8, 10]]).forEach((s) => setL(p, K, s, s ? 92 : 108));
    const bk = r.chance(0.5) ? SN : CP; [4, 12].forEach((s) => setL(p, bk, s, 88 + r.int(8)));
    for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 62 : 46 + r.int(8));
    if (r.chance(0.6)) for (let s = 1; s < 16; s += 2) setL(p, PC, s, 26 + r.int(10));
    if (r.chance(0.4)) setL(p, OH, 14, 58);
    return true;
  }
  if (g === 'club') { // Amsterdam club and tech house: four on the floor, the clap on 2 and 4, open hats on the offbeat, shuffled sixteenths and tribal percussion
    [0, 4, 8, 12].forEach((s) => setL(p, K, s, 120)); [4, 12].forEach((s) => setL(p, CP, s, 102));
    [2, 6, 10, 14].forEach((s) => setL(p, OH, s, 80 + r.int(8)));
    for (let s = 0; s < 16; s++) if (s % 4 !== 2) setL(p, HH, s, s % 2 ? 38 + r.int(12) : 56 + r.int(8));
    r.pick([[3, 7, 11, 13], [3, 9, 14], [7, 10, 13, 15], [1, 6, 11]]).forEach((s) => setL(p, PC, s, 58 + r.int(18)));
    return true;
  }
  if (g === 'songwriter') { // singer songwriter: a light kit, brushes or a shaker, the kick on one and three
    r.pick([[0, 8], [0, 10], [0, 7, 8], [0, 8, 11]]).forEach((s) => setL(p, K, s, s ? 88 : 104));
    const bk = r.chance(0.5) ? CP : SN; [4, 12].forEach((s) => setL(p, bk, s, 76 + r.int(10)));
    if (r.chance(0.6)) for (let s = 0; s < 16; s++) setL(p, PC, s, s % 2 ? 26 + r.int(8) : 40 + r.int(8)); else for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 56 : 42 + r.int(8));
    return true;
  }
  if (g === 'divine') { // Divine Monday: two faces of one groove. The calm sections a broken beat pulled towards house, the big ones four on the floor with disco hats
    const big = type === 'chorus' || type === 'drop' || type === 'build' || type === 'prechorus';
    if (big) {
      [0, 4, 8, 12].forEach((s) => setL(p, K, s, 120)); [4, 12].forEach((s) => setL(p, CP, s, 104)); if (r.chance(0.5)) [4, 12].forEach((s) => setL(p, SN, s, 80));
      [2, 6, 10, 14].forEach((s) => setL(p, OH, s, 82 + r.int(8)));
      for (let s = 0; s < 16; s++) if (s % 4 !== 2) setL(p, HH, s, s % 2 ? 36 + r.int(12) : 58 + r.int(8));
      r.pick([[3, 11], [7, 13], [3, 9, 14]]).forEach((s) => setL(p, PC, s, 56 + r.int(16)));
    } else {
      r.pick([[0, 10], [0, 7, 10], [0, 8, 10], [0, 3, 10]]).forEach((s) => setL(p, K, s, s ? 100 : 118)); setL(p, SN, 4, 112); setL(p, SN, 12, 116);
      [7, 9, 15].forEach((s) => { if (r.chance(0.45)) setL(p, SN, s, 32 + r.int(14)); });
      for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 70 : 54 + r.int(10));
      if (r.chance(0.5)) setL(p, OH, 14, 66); if (r.chance(0.6)) for (let s = 1; s < 16; s += 2) setL(p, PC, s, 26 + r.int(10));
      if (r.chance(0.4) && !p[K][8]) setL(p, K2, 8, 70); // a soft house kick on 3 pulls the break towards the floor
    }
    return true;
  }
  return false;
};
// bass styles for the new genres, one bar at a time: o = { add, root, oct, fifth, c, nc, b, r, N, song }
const snapIv = (pcs, root, iv) => { if (pcs.includes((root + iv) % 12)) return iv; for (const d of [1, -1]) if (pcs.includes((root + iv + d + 12) % 12)) return iv + d; return iv; };
// a 303 line: sixteenths with rests, accents and slides (an overlapping note glides into the next one); the same figure keeps returning
E.acidBar = function (song, b, rootPitch, density, seedKey) {
  const r = rng(hash(song.seed, seedKey || 'acid', b % 2)), N = E.meter(song).steps, pcs = E.scalePcs(song.key), rp = ((rootPitch % 12) + 12) % 12;
  const out = [];
  for (let s = 0; s < N; s++) {
    if (s > 0 && !r.chance(density)) continue;
    const iv = s === 0 ? 0 : r.pick([0, 0, 0, 12, 12, 3, 7, 10, 5, -2]);
    const p = rootPitch + snapIv(pcs, rp, ((iv % 12) + 12) % 12) + (iv >= 12 ? 12 : iv < 0 ? -12 : 0);
    const acc = s % 4 === 0 ? r.chance(0.6) : r.chance(0.3), slide = r.chance(0.25);
    out.push({ s, d: slide ? 2 : 1, p, v: acc ? 118 : 74 + r.int(10) });
  }
  return out;
};
E.BASS_STYLES = {
  roll8(o) { // rolling eighths that carry the floor: the root, an octave now and then, a step to the next chord
    for (let s = 0; s < o.N; s += 2) { const ch = s === o.N - 2 && o.nc.root !== o.c.root; o.add(s, 2, ch ? o.fifth : s % 4 === 2 && o.r.chance(0.25) ? o.oct : o.root, s % 4 === 0 ? 104 : 92); }
  },
  upright(o) { // the rolling double bass of drum and bass: long notes that walk through the chord
    const fig = rng(hash(o.song.seed, 'upright')).pick([[[0, 6], [6, 4], [10, 4], [14, 2]], [[0, 4], [4, 4], [8, 6], [14, 2]], [[0, 3], [3, 5], [8, 4], [12, 4]]]);
    const cp = E.chordPcs(o.c), tones = [o.root, pitchNear(cp[1 % cp.length], o.root + 4), o.fifth, pitchNear(cp[cp.length - 1], o.root + 9)];
    fig.forEach(([s, d], k) => { let p = tones[k % tones.length]; if (k === fig.length - 1 && o.nc.root !== o.c.root) { const tg = pitchNear(o.nc.root, o.root); p = tg + (tg > o.root ? -1 : 1); } o.add(s, d, p, k ? 94 : 108); });
  },
  chop(o) { // hip hop: short chopped notes, a figure that stays
    const r = rng(hash(o.song.seed, 'chopbass')), fig = r.pick([[0, 3, 7, 10], [0, 6, 10, 11], [0, 2, 7, 12, 14], [0, 3, 8, 11, 14]]), b7 = pitchNear((o.c.root + 10) % 12, o.root);
    fig.forEach((s, k) => o.add(s, 1, k === 0 ? o.root : o.r.chance(0.25) ? o.oct : o.r.chance(0.2) ? b7 : o.root, k ? 90 : 104));
  },
  dancehall(o) { // dancehall: a busy, singing line that never stops moving
    const r = rng(hash(o.song.seed, 'dancehall')), fig = r.pick([[0, 3, 4, 6, 8, 11, 12, 14], [0, 2, 3, 6, 8, 10, 11, 14], [0, 3, 6, 8, 10, 12, 14]]);
    const seq = [o.root, o.root, o.fifth, o.oct, pitchNear((o.c.root + 10) % 12, o.root + 6), o.fifth, o.root, o.fifth];
    fig.forEach((s, k) => { const nx = k + 1 < fig.length ? fig[k + 1] : o.N; o.add(s, Math.max(1, nx - s - (nx - s > 2 ? 1 : 0)), seq[k % seq.length], s % 4 === 0 ? 104 : 90); });
  },
  folk(o) { // the songwriter's bass: the root, the fifth, a walk into the next chord
    o.add(0, 7, o.root, 100); o.add(8, o.nc.root !== o.c.root ? 5 : 7, o.r.chance(0.3) ? o.oct : o.fifth, 90);
    if (o.nc.root !== o.c.root) { const tg = pitchNear(o.nc.root, o.root); o.add(14, 2, tg + (tg > o.root ? -2 : 2), 84); }
  },
  bluesroot(o) { // the modern blues bass: the root rings, a push into the next chord
    const r = o.r, push = o.nc.root !== o.c.root || r.chance(0.4);
    o.add(0, push ? 10 : 14, o.root, 106);
    if (push) { const tgt = pitchNear(o.nc.root, o.root); o.add(12, 2, r.chance(0.5) ? o.fifth : o.oct, 90); o.add(14, 2, tgt + (tgt > o.root ? -1 : 1), 86); } else o.add(14, 2, o.fifth, 84);
  },
  bluesriff(o) { // one riff the whole band leans on, it follows the chord
    const minor = o.c.q && /m/.test(o.c.q) && !/maj/.test(o.c.q), fig = rng(hash(o.song.seed, 'bluesriff')).pick([
      [[0, 0, 3], [4, 12, 2], [6, 10, 2], [8, 7, 3], [12, 5, 2], [14, 3, 2]],
      [[0, 0, 2], [3, 3, 1], [4, 4, 3], [8, 7, 4], [12, 10, 2], [14, 7, 2]],
      [[0, 0, 6], [6, 0, 2], [10, 7, 2], [12, 10, 2], [14, 12, 2]],
      [[0, 0, 4], [6, 7, 2], [8, 9, 2], [10, 10, 2], [12, 9, 2], [14, 7, 2]]]);
    fig.forEach(([s, iv, d], k) => o.add(s, d, o.root + (iv === 4 && minor ? 3 : iv), k ? 92 : 108));
  },
  space(o) { // room: the one, then silence, and a pickup to the next chord
    o.add(0, 8, o.root, 108);
    if (o.r.chance(0.6)) { const tgt = pitchNear(o.nc.root, o.root); o.add(14, 2, tgt + (o.r.chance(0.5) ? -2 : 2), 84); } else if (o.r.chance(0.5)) o.add(10, 2, o.fifth, 86);
  },
  boogie(o) { const third = o.c.q && /m/.test(o.c.q) && !/maj/.test(o.c.q) ? 3 : 4; [0, third, 7, 9, 10, 9, 7, third].forEach((iv, k) => o.add(k * 2, 2, o.root + iv, k % 2 ? 90 : 104)); },
  acid(o) { E.acidBar(o.song, o.b, o.root, o.type === 'chorus' || o.type === 'drop' ? 0.72 : o.type === 'build' ? 0.8 : 0.55, 'acid' + o.type).forEach((n) => o.add(n.s, n.d, n.p, n.v)); },
  organ(o) { const r = rng(hash(o.song.seed, 'organ')), fig = r.pick([[0, 3, 6, 10, 12], [0, 3, 6, 8, 11, 14], [2, 6, 10, 13], [0, 6, 10, 14]]); fig.forEach((s, k) => o.add(s, 1, k % 2 && r.chance(0.6) ? o.oct : o.root, s % 4 ? 108 : 96)); },
  rolling(o) { for (let s = 0; s < o.N; s++) if (s % 4) o.add(s, 1, s % 4 === 2 && o.r.chance(0.2) ? o.oct : o.root, s % 4 === 2 ? 96 : 82); },
  euro(o) { for (let s = 2; s < o.N; s += 4) o.add(s, 2, (s / 2) % 2 ? o.oct : o.root, 104); if (o.r.chance(0.35)) o.add(o.N - 1, 1, o.fifth, 84); },
  ebm(o) { for (let s = 0; s < o.N; s++) o.add(s, 1, s >= o.N - 2 && o.r.chance(0.3) ? o.oct : o.root, s % 4 === 0 ? 112 : 82); },
  pump8(o) { const ch = o.nc.root !== o.c.root; for (let s = 0; s < o.N; s += 2) o.add(s, 2, s === o.N - 2 && ch && o.r.chance(0.4) ? o.fifth : o.root, s % 4 === 0 ? 108 : 94); },
  reese(o) { // the reese: long and deep, now and then split, it moves with the chord
    if (o.type === 'break' || o.type === 'intro' || !o.r.chance(0.45)) { o.add(0, o.N, o.root, 100); return; }
    const sp = o.r.pick([10, 12, 6]); o.add(0, sp, o.root, 104); o.add(sp, o.N - sp, o.r.chance(0.5) ? o.oct : o.fifth, 92);
  },
  jumpup(o) { // jump up: short stabbing notes that bounce between root and octave, the same figure all song long
    const r = rng(hash(o.song.seed, 'jumpup')), fig = r.pick([[0, 3, 6, 10, 13], [0, 2, 6, 8, 10, 14], [0, 6, 7, 10], [0, 3, 8, 11, 14]]);
    if (o.b === 0) { o.add(0, 6, o.root, 120); fig.filter((s) => s >= 6).forEach((s, k) => o.add(s, k % 3 === 2 ? 2 : 1, k % 2 ? o.root : o.oct, 100)); return; } // every 4 bars a long, deep sub under the stabs
    fig.forEach((s, k) => o.add(s, k % 3 === 2 ? 2 : 1, k % 2 ? o.oct : o.root, s === 0 ? 118 : 100));
  },
  dnbroll(o) { // the liquid roller: syncopated eighths that roll under the two step
    const r = rng(hash(o.song.seed, 'roller')), fig = r.pick([[0, 3, 6, 8, 10, 14], [0, 3, 6, 10, 12], [0, 2, 6, 10, 11, 14]]);
    fig.forEach((s, k) => { const nx = k + 1 < fig.length ? fig[k + 1] : o.N; o.add(s, k === 0 ? nx - s : Math.max(2, nx - s - 1), k === 0 ? o.root : r.pick([o.root, o.root, o.oct, o.fifth]), s === 0 ? 108 : 90); }); // the first note rings on, the rest roll legato
  },
  garage(o) { // the garage sub: a skippy figure that sits between the kicks, root and octave
    const r = rng(hash(o.song.seed, 'garage')), fig = r.pick([[0, 6, 10], [0, 3, 6, 10, 14], [0, 7, 10, 13], [2, 6, 10, 11]]);
    fig.forEach((s, k) => o.add(s, Math.min(3, (k + 1 < fig.length ? fig[k + 1] : o.N) - s), k % 2 && r.chance(0.6) ? o.oct : o.root, s === 0 ? 110 : 96));
  },
  dub(o) { // the dub bass: deep and melodic, a hook that returns, and room to breathe
    const r = rng(hash(o.song.seed, 'dub')), pcs = E.scalePcs(o.song.key), rp = ((o.root % 12) + 12) % 12;
    const hook = r.pick([[[0, 0, 3], [4, 7, 2], [6, 10, 2], [10, 0, 4]], [[0, 0, 4], [6, 3, 2], [8, 5, 2], [12, 7, 3]], [[2, 0, 2], [4, 0, 2], [8, 7, 4], [14, 10, 2]], [[0, 0, 6], [8, 3, 2], [10, 5, 2], [12, 7, 4]]]);
    hook.forEach(([s, iv, d], k) => o.add(s, Math.max(d, (k + 1 < hook.length ? hook[k + 1][0] : o.N) - s), o.root + snapIv(pcs, rp, iv % 12) - (iv > 6 ? 12 : 0), s === 0 ? 110 : 98)); // each note rings into the next
  },
  disco(o) { // the disco octave: root and octave in eighths, a sixteenth pickup now and then
    for (let s = 0; s < o.N; s += 2) o.add(s, 1.5, (s / 2) % 2 ? o.oct : o.root, s % 4 === 0 ? 106 : 94);
    if (o.r.chance(0.35)) o.add(o.N - 1, 1, o.oct, 84);
  },
  divine(o) { // the Divine Monday bass: weight on the one, a long note that leans into the bar, a push into the next chord
    const r = rng(hash(o.song.seed, 'divinebass')), shape = r.pick(['bar', 'push', 'lean', 'roll']), big = o.type === 'chorus' || o.type === 'drop' || o.type === 'build';
    const pick = o.nc.root !== o.c.root ? o.fifth : o.oct;
    if (shape === 'bar' || !big && o.b % 2 === 0) { o.add(0, o.N - 2, o.root, 118); o.add(o.N - 2, 2, pick, 100); return; } // a whole bar, then a push
    if (shape === 'push') { o.add(0, 10, o.root, 120); o.add(10, 4, o.oct, 106); o.add(14, 2, o.root, 98); return; }
    if (shape === 'lean') { o.add(0, 6, o.root, 120); o.add(6, 8, o.root, 108); o.add(14, 2, pick, 100); return; }
    o.add(0, 3, o.root, 120); o.add(3, 3, o.root, 104); o.add(6, 4, o.oct, 110); o.add(10, 6, o.root, 112); // a long, driving roll
  },
  drone(o) { // ambient: a held low note, half a bar on the root and half on the fifth now and then
    if (o.b % 2 === 1 && o.r.chance(0.3)) { o.add(0, 8, o.root, 76); o.add(8, 8, o.fifth, 66); } else o.add(0, o.N, o.root, 76);
  },
  minimal(o) { // minimal: short, dry notes in the gaps of the kick, a figure that hardly changes
    const r = rng(hash(o.song.seed, 'minimal')), fig = r.pick([[2, 7], [3, 10], [2, 6, 11], [3, 8, 14], [6, 14]]);
    fig.forEach((s, k) => o.add(s, 1, k === fig.length - 1 && r.chance(0.4) ? o.oct : o.root, k ? 96 : 106));
  },
  tech(o) { // the tech house roller: offbeat notes that bounce between root and octave, sixteenth pickups that drive it
    const r = rng(hash(o.song.seed, 'tech')), fig = r.pick([[2, 3, 6, 10, 11, 14], [2, 6, 7, 10, 14], [2, 5, 6, 10, 13, 14], [2, 6, 10, 11, 14, 15]]);
    fig.forEach((s) => o.add(s, s % 4 === 2 ? 1.5 : 1, s % 4 === 2 ? o.root : r.pick([o.oct, o.root, o.fifth]), s % 4 === 2 ? 108 : 88));
  },
  dubsub(o) { // the dub techno sub: one long, round note that moves only with the chord
    o.add(0, o.N, o.root, 92);
  },
  funk(o) { // a hook that keeps coming back: syncopated sixteenths, octave pops, the flat seven
    const r = rng(hash(o.song.seed, 'funk')), fig = r.pick([[0, 3, 6, 7, 10, 12, 14], [0, 2, 3, 7, 10, 11, 14], [0, 6, 7, 10, 13]]), pcs = E.scalePcs(o.song.key), rp = ((o.root % 12) + 12) % 12;
    const ivs = fig.map((_, k) => (k ? r.pick([0, 12, 7, 10, 3, 0]) : 0));
    fig.forEach((s, k) => o.add(s, s === 0 ? 2 : 1, o.root + snapIv(pcs, rp, ivs[k] % 12) + (ivs[k] >= 12 ? 12 : 0), s === 0 ? 112 : ivs[k] >= 12 ? 104 : 90));
  }
};
// which bass and chord style a song uses: its genre, or a borrowed one that fits the beat style
const BASS_V = { techno: { offbeat: 5.5, rolling: 3, acid: 1.5 }, house: { organ: 5, euro: 2, funk: 1.5, offbeat: 1.5 }, trance: { rolling: 7, offbeat: 3 }, eurodance: { euro: 7, offbeat: 3 }, acid: { acid: 1 }, breakbeat: { kick: 4, acid: 3, funk: 3 }, ebm: { ebm: 7, pump8: 3 },
  hiphop: { kick: 6, funk: 2.5, long: 1.5 }, triphop: { long: 7, kick: 3 }, newwave: { drive: 6, pump8: 2, funk: 2 }, punk: { pump8: 6, drive: 2.5 }, blues: { walk: 4, boogie: 2.5, bluesroot: 2.5, bluesriff: 2, space: 1.2 }, free: { kick: 4, long: 2, drive: 2, funk: 1, rolling: 1 }, dnb: { reese: 5, dnbroll: 3, jumpup: 2.5 }, garage: { garage: 6, reese: 1.5, organ: 1.5 }, dub: { dub: 7, long: 2 }, synthwave: { drive: 5, pump8: 2.5, rolling: 1.5 }, funk: { funk: 6, walk: 1.5, disco: 1 }, dubtechno: { dubsub: 6, long: 2 }, minimal: { minimal: 6, offbeat: 2 }, ambient: { drone: 7, long: 2 }, chillout: { long: 4, kick: 2, dub: 1.5 }, club: { tech: 6, offbeat: 2, organ: 1 }, divine: { divine: 7, long: 1.5, tech: 1 } };
const CHORD_V = { techno: { stab: 7, arp: 2, pad: 1 }, house: { housestab: 6, pump: 2, arp: 2 }, trance: { arp: 7, pad: 3 }, eurodance: { stab: 5, arp: 3, pump: 2 }, acid: { stab: 5, pad: 2.5, arp: 1.5 }, breakbeat: { stab: 6, power: 2, arp: 2 }, ebm: { stab: 7, arp: 3 },
  hiphop: { half: 6, housestab: 2, arp: 2 }, triphop: { pad: 7, arp: 3 }, newwave: { eighths: 5, pump: 2.5, arp: 2.5 }, punk: { power: 7, pump: 2, stab: 1.5 }, blues: { shuffle: 6, stab: 2, pad: 1.5 }, free: { half: 4, pump: 2, arp: 2, pad: 2 }, dnb: { pad: 4, rhodes: 4, stab: 2 }, garage: { housestab: 4, rhodes: 3, stab: 2 }, dub: { skank: 7, pad: 1.5 }, synthwave: { pad: 5, arp: 4, eighths: 1 }, funk: { chop: 6, housestab: 1.5, pump: 1.5 }, dubtechno: { dubchord: 7, pad: 1.5 }, minimal: { stab: 5, dubchord: 2, pad: 1 }, ambient: { pad: 7, arp: 1.5 }, chillout: { rhodes: 5, pad: 3, arp: 1 }, club: { housestab: 5, stab: 3, dubchord: 1 }, divine: { housestab: 4, rhodes: 3, dubchord: 2, pad: 1.5 } };
// the basses and chords the real tracks taught us: busier, longer, more of them
Object.assign(BASS_V, { rock: { pump8: 5, drive: 2.5, walk: 0.5 }, pop: { drive: 3, funk: 2.5, euro: 1.5, pump8: 1 }, techno: { offbeat: 3, rolling: 4, roll8: 3, acid: 1.5 }, eurodance: { euro: 4, roll8: 4, offbeat: 1 }, hiphop: { kick: 3, chop: 3, funk: 2, long: 1 }, dnb: { reese: 3, dnbroll: 3, jumpup: 2.5, upright: 3 }, dub: { dub: 6, long: 2, dancehall: 1 }, triphop: { long: 3, kick: 3, dub: 2, upright: 1.5 }, chillout: { long: 4, kick: 2, dub: 1.5, funk: 1.5 }, songwriter: { folk: 5, walk: 2, long: 1.5, space: 1 } });
Object.assign(CHORD_V, { rock: { power: 7, pump: 1.5 }, pop: { pump: 3, eighths: 3, stab: 2, pad: 1, arp: 1 } });
Object.assign(CHORD_V, { songwriter: { strum: 6, arp: 2, pad: 1 }, ambient: { pad: 5, arp: 3 } });
E.BASS_NAMES = { auto: 'Machine choice', offbeat: 'Offbeat', rolling: 'Rolling', acid: 'Acid 303', organ: 'Organ', euro: 'Octave offbeat', funk: 'Funk hook', kick: 'With the kick', long: 'Long and deep', drive: 'Driving eighths', pump8: 'Root eighths', ebm: 'Sequencer', walk: 'Walking', boogie: 'Boogie', bluesroot: 'Blues root and push', bluesriff: 'Blues riff', space: 'Space, the one and a pickup', reese: 'Reese, long and deep', jumpup: 'Jump up stabs', dnbroll: 'Liquid roller', garage: 'Garage sub', dub: 'Dub, deep and melodic', disco: 'Disco octaves', drone: 'Drone, held low', minimal: 'Minimal, short and dry', tech: 'Tech house roller', dubsub: 'Dub techno sub', divine: 'Divine Monday, long on the one', roll8: 'Rolling eighths', upright: 'Rolling double bass', chop: 'Chopped and short', dancehall: 'Dancehall, always moving', folk: 'Root and fifth, folk' };
E.CHORD_NAMES = { auto: 'Machine choice', stab: 'Stabs on the offbeat', housestab: 'House piano stabs', arp: 'Arpeggio', pad: 'Long chords', pump: 'Pumping eighths', power: 'Power chords', half: 'Half notes', eighths: 'Eighths', shuffle: 'Shuffle comp', rhodes: 'Rhodes, syncopated', skank: 'Skank on 2 and 4', chop: 'Funk chops', dubchord: 'Dub chord and its echoes', strum: 'Strummed guitar' };
// now and then a genre borrows a part from its neighbours, and a chorus or a break changes how a part plays
E.BORROW = { blues: { bass: { funk: 0.6, long: 0.5 }, chord: { rhodes: 0.8, half: 0.5 } }, techno: { bass: { minimal: 0.6, tech: 0.6 }, chord: { dubchord: 0.8 } }, house: { bass: { tech: 0.6, garage: 0.5 }, chord: { rhodes: 0.8 } }, trance: { bass: { drive: 0.5 }, chord: { stab: 0.8 } }, eurodance: { bass: { pump8: 0.6 }, chord: { housestab: 0.8 } }, hiphop: { bass: { dub: 0.5 }, chord: { rhodes: 1 } }, triphop: { bass: { dub: 0.8 }, chord: { rhodes: 1 } }, newwave: { bass: { euro: 0.5 }, chord: { power: 0.6 } }, synthwave: { bass: { euro: 0.6 }, chord: { pump: 0.8 } }, punk: { bass: { walk: 0.4 }, chord: { eighths: 0.6 } }, breakbeat: { bass: { reese: 0.6 }, chord: { rhodes: 0.6 } }, dnb: { bass: { long: 0.6 }, chord: { arp: 0.6 } }, garage: { bass: { long: 0.5 }, chord: { pad: 0.6 } }, dub: { bass: { walk: 0.3 }, chord: { rhodes: 0.6 } }, funk: { bass: { walk: 0.5 }, chord: { rhodes: 0.8 } }, ebm: { bass: { acid: 0.6 }, chord: { pad: 0.5 } }, acid: { chord: { dubchord: 0.6 } }, minimal: { bass: { tech: 0.8 }, chord: { rhodes: 0.4 } }, dubtechno: { bass: { minimal: 0.6 }, chord: { rhodes: 0.5 } }, ambient: { bass: { dub: 0.4 }, chord: { rhodes: 0.8 } }, chillout: { bass: { walk: 0.4 }, chord: { dubchord: 0.6 } }, club: { bass: { rolling: 0.6, minimal: 0.6 }, chord: { rhodes: 0.5 } }, divine: { bass: { funk: 0.6, walk: 0.3 }, chord: { shuffle: 0.4, chop: 0.6 } }, songwriter: { bass: { walk: 0.5 }, chord: { rhodes: 0.6, half: 0.5 } } };
E.borrowStyle = (song, kind, main) => { const b = (E.BORROW[song.genre] || {})[kind]; if (!b) return main; const r = rng(hash(song.seed, 'borrow', kind)); return r.chance(0.12) ? pickW(r, b) : main; };
E.secStyle = function (song, type, main, W, salt) {
  if (!type || !song.arr || !W || !['chorus', 'drop', 'break', 'prechorus', 'build'].includes(type)) return main;
  const r = rng(hash(song.seed, salt, type)); if (!r.chance(type === 'chorus' || type === 'drop' ? 0.35 : 0.25)) return main;
  const w = Object.assign({}, W); delete w[main]; delete w.acid; return Object.keys(w).length ? pickW(r, w) : main;
};
E.bassStyleOf = (song, type) => {
  const fl = E.flavorOf(song), g = E.GENRES[song.genre];
  if (!song.arr) return g.bass;
  if (song.bassStyle) return song.bassStyle;
  if (fl === 'funk') return 'funk'; if (fl === 'discorock' && song.genre !== 'house') return song.genre === 'funk' ? 'disco' : 'pump8';
  return E.secStyle(song, type, E.borrowStyle(song, 'bass', pickW(rng(hash(song.seed, 'bassstyle', song.genre)), BASS_V[song.genre] || { [g.bass]: 1 })), BASS_V[song.genre], 'secbass');
};
E.chordStyleOf = function (song, type) {
  const g = E.GENRES[song.genre]; if (!song.arr) return g.chordRhythm;
  if (song.chordStyle) return song.chordStyle;
  if (song.genre === 'dub' && E.CHORD_STYLES.skank && type !== 'intro' && type !== 'outro' && type !== 'break') return 'skank'; // dub lives on the skank, the chord on the and
  return E.secStyle(song, type, E.borrowStyle(song, 'chord', pickW(rng(hash(song.seed, 'chordstyle', song.genre)), CHORD_V[song.genre] || { [g.chordRhythm]: 1 })), CHORD_V[song.genre], 'secchord');
};
E.CHORD_STYLES = {
  strum(o) { // a strummed guitar: down on the beat, up in between, one pattern per song
    const pat = rng(hash(o.song.seed, 'strum')).pick([[0, 4, 6, 10, 12, 14], [0, 6, 8, 12, 14], [0, 3, 6, 8, 12, 14], [0, 8], [0, 4, 8, 12]]);
    pat.forEach((s, k) => { const nx = k + 1 < pat.length ? pat[k + 1] : o.N; if (s < o.N) o.add(s, Math.max(1, nx - s), s % 4 === 0 ? 84 : 64); });
  },
  shuffle(o) { // the shuffle comp: a figure per section, now and then another one
    const F = [[[0, 3, 70], [4, 2, 82], [8, 3, 68], [12, 2, 84]], [[0, 2, 78], [6, 2, 72], [10, 2, 76], [14, 2, 80]], [[0, 3, 80], [6, 2, 74]],
      [[0, 2, 80], [2, 1, 60], [4, 2, 84], [6, 1, 60], [8, 2, 78], [10, 1, 60], [12, 2, 84], [14, 1, 60]], [[0, 10, 76], [14, 2, 84]], [[4, 2, 84], [12, 2, 86]]];
    const main = rng(hash(o.song.seed, 'shufcomp', o.type)).int(F.length), fig = o.r.chance(0.2) ? F[o.r.int(F.length)] : F[main];
    fig.forEach(([s, d, v]) => { if (s < o.N) o.add(s, Math.min(d, o.N - s), v); });
  },
  housestab(o) { const r = rng(hash(o.song.seed, 'house')), fig = r.pick([[0, 3, 6, 10, 12], [3, 6, 11, 14], [0, 6, 10], [2, 6, 10, 14], [0, 3, 8, 11, 14]]); fig.forEach((s, k) => o.add(s, 1.5, k ? 86 : 96)); },
  arp(o) { // the chord one note at a time: up, up and down, or a fixed order that keeps turning
    const r = rng(hash(o.song.seed, 'arp')), shape = r.pick(['up', 'updown', 'order']), tones = o.voicing.concat(o.voicing.map((p) => p + 12)).filter((p) => p <= 86);
    const seq = shape === 'up' ? tones : shape === 'updown' ? tones.concat(tones.slice(1, -1).reverse()) : r.pick([[0, 2, 1, 3], [0, 3, 1, 2], [0, 1, 3, 2]]).map((i) => tones[i % tones.length]);
    const step = o.quiet ? 2 : 1;
    for (let s = 0, k = 0; s < o.N; s += step, k++) o.one(s, step, seq[k % seq.length], s % 4 === 0 ? 92 : 74);
  },
  power(o) { const root = (() => { let p = 43; while (((p % 12) + 12) % 12 !== o.c.root) p++; return p; })(), v = [root, root + 7, root + 12]; if (o.quiet) { v.forEach((p) => o.one(0, o.N, p, 84)); return; } for (let s = 0; s < o.N; s += 2) v.forEach((p) => o.one(s, 2, p, s % 4 === 0 ? 108 : 94)); },
  pump(o) { for (let s = 0; s < o.N; s += 2) o.add(s, 2, s % 4 === 0 ? 84 : 70); },
  rhodes(o) { // the liquid Rhodes: rich chords on a syncopated figure that keeps returning
    const r = rng(hash(o.song.seed, 'rhodes')), fig = r.pick([[0, 3, 6, 10], [0, 6, 10, 13], [2, 6, 9, 14], [0, 7, 10]]);
    fig.forEach((s, k) => o.add(s, k === fig.length - 1 ? 3 : 2, k ? 76 : 88));
  },
  skank(o) { // the skank on 2 and 4, an organ bubble on the offbeats
    [4, 12].forEach((s) => o.add(s, 1, 86)); if (rng(hash(o.song.seed, 'bubble'))() < 0.5) [2, 6, 10, 14].forEach((s) => o.add(s, 0.75, 54));
  },
  dubchord(o) { // the dub techno chord: one stab and its echoes, each softer, like a delay that keeps going
    const r = rng(hash(o.song.seed, 'dubchord')), s0 = r.pick([2, 3, 6]), gap = r.pick([3, 3, 6]);
    for (let s = s0, k = 0; s < o.N; s += gap, k++) o.add(s, 1.5, Math.max(30, 88 - k * 16));
  },
  chop(o) { // funk guitar chops: short sixteenth stabs, an accent on the figure
    const r = rng(hash(o.song.seed, 'chop')), fig = r.pick([[2, 6, 7, 10, 14], [0, 3, 6, 10, 11, 14], [2, 5, 6, 10, 13, 14], [0, 2, 6, 8, 10, 14]]);
    fig.forEach((s, k) => o.add(s, 0.5, k % 2 ? 72 : 92));
  }
};
// a form for the whole song, learned from records that tell a story with their arrangement
E.FORMS = { auto: 'Machine choice', classic: 'Classic', quietloud: 'Quiet verse, loud chorus', ballad: 'Ballad: small start, drums later, a lift', twopart: 'Two parts: a bass breakdown, then all in', chant: 'Chant: call and answer' };
const FORM_W = { punk: { classic: 3, quietloud: 3, twopart: 1 }, rock: { classic: 4, quietloud: 3, twopart: 1 }, pop: { classic: 5, ballad: 1 }, triphop: { classic: 4, ballad: 2, quietloud: 1 }, hiphop: { classic: 5, chant: 1, twopart: 1 }, newwave: { classic: 4, twopart: 1.5, ballad: 1, quietloud: 1 }, blues: { classic: 5, ballad: 1 }, techno: { classic: 5, chant: 1, twopart: 1.5 }, house: { classic: 4, twopart: 1 }, acid: { classic: 4, chant: 1, twopart: 1.5, quietloud: 0.5 }, trance: { classic: 4 }, eurodance: { classic: 4 }, breakbeat: { classic: 4, quietloud: 1.5, twopart: 1 }, ebm: { classic: 2, chant: 4 }, free: { classic: 3, quietloud: 1, ballad: 1, twopart: 1, chant: 1 }, dnb: { classic: 4, twopart: 2, quietloud: 1 }, garage: { classic: 4, twopart: 1, chant: 1 }, dub: { classic: 4, twopart: 2.5, ballad: 0.5 }, synthwave: { classic: 4, ballad: 1.5, quietloud: 1 }, funk: { classic: 4, chant: 1.5, twopart: 1.5 }, dubtechno: { classic: 5, twopart: 1 }, minimal: { classic: 5, twopart: 1 }, ambient: { classic: 4, ballad: 2 }, chillout: { classic: 4, ballad: 2, quietloud: 1 }, club: { classic: 5, twopart: 1.5 }, divine: { classic: 5, quietloud: 1 }, songwriter: { classic: 4, ballad: 2, quietloud: 1 } };
E.formOf = function (song) {
  if (!song.arr) return 'classic';
  if (song.form && song.form !== 'auto') return song.form;
  return pickW(rng(hash(song.seed, 'form', song.genre)), FORM_W[song.genre] || FORM_W.free);
};
E.applyForm = function (song, si, plan, o, r) {
  const f = E.formOf(song), sec = song.sections[si], t = sec.type, S = song.sections, next = S[si + 1];
  const big = (x) => x && (x.type === 'chorus' || x.type === 'drop');
  if (f === 'quietloud') { // a whisper, then the wall
    if (t === 'verse' || t === 'prechorus' || t === 'intro') { if (!o.harm) plan.harm = r.chance(0.6) ? 'none' : 'pad'; plan.beatLanes = [K, SN, HH, PC]; plan.boost = -0.2; if (big(next) && !plan.stop) plan.stop = r.chance(0.5) ? 'gift' : 'hit'; }
    if (big(sec)) { if (!o.harm) plan.harm = 'full'; plan.padToo = true; plan.boost = 0.3; }
  } else if (f === 'ballad') { // small start, the drums come in with the first chorus, the last chorus lifts after a breath
    const fc = S.findIndex(big);
    if (fc > 0 && si < fc) { const past = song.sections.slice(0, si).reduce((a, x) => a + x.bars, 0) * E.barTicks(song) / E.PPQ * 60 / song.bpm; if (past < 12) plan.noBeat = true; else plan.beatLanes = [K, HH]; /* a small start, a foot and a hat by the first verse; the full kit waits for the chorus */ if (!o.harm && plan.harm === 'none') plan.harm = 'pad'; }
    const lift = E.liftOf(song); if (lift && si === lift.from - 1) plan.stop = 'gift';
    if (lift && si >= lift.from) plan.boost = 0.15;
  } else if (f === 'twopart') { // halfway the band drops out, the bass plays alone, then everybody comes back harder
    const bi = E.breakdownOf(song);
    if (si === bi) { plan.only = ['bass', 'beat']; if (!o.lead) plan.lead = 'riff'; plan.harm = 'none'; plan.beatLanes = [K, HH, PC]; plan.stop = null; plan.enter = {}; }
    if (bi >= 0 && si > bi) { plan.boost = 0.3; if (!o.harm && big(sec)) { plan.harm = 'full'; plan.padToo = true; } }
  }
  return plan;
};
// the breakdown of a two part song: its break, or the section about two thirds in
E.breakdownOf = function (song) {
  const S = song.sections; let bi = S.findIndex((x, i) => x.type === 'break' && i > 0 && i < S.length - 1);
  if (bi < 0) { bi = Math.min(S.length - 2, Math.max(1, Math.round(S.length * 0.6))); if (S[bi] && (S[bi].type === 'intro' || S[bi].type === 'outro')) bi = -1; }
  return bi;
};
E.callResponse = (song) => !!E.GENRES[song.genre].call || E.formOf(song) === 'chant';

E.GENRE_ORDER = ['blues', 'rock', 'pop', 'hiphop', 'punk', 'newwave', 'house', 'techno', 'acid', 'breakbeat', 'triphop', 'dnb', 'synthwave', 'divine', 'minimal', 'dubtechno', 'club', 'trance', 'eurodance', 'garage', 'ebm', 'chillout', 'ambient', 'dub', 'funk', 'songwriter']; // a walk through time: the order the styles were born
// when each style was born, shown small on the genre cards
E.GENRE_YEAR = { blues: '1920s', rock: '1954', pop: '1963', hiphop: '1973', punk: '1976', newwave: '1978', house: '1984', techno: '1985', acid: '1987', breakbeat: '1990', triphop: '1991', dnb: '1993', synthwave: '2005', funk: '1965', dub: '1968', ambient: '1978', trance: '1990', garage: '1997', ebm: '1981', chillout: '1990', eurodance: '1991', minimal: '1994', dubtechno: '1993', songwriter: '1960s' };
// hidden until their deep upgrade (Nov 2026): they stay in the motor, so old songs open and other machines can still borrow them, they just are not offered
E.HIDDEN_GENRES = ['divine', 'free', 'minimal', 'dubtechno', 'club', 'trance', 'eurodance', 'garage', 'ebm', 'chillout', 'ambient', 'dub', 'funk', 'songwriter'];
E.GENRE_ORDER_FULL = E.GENRE_ORDER.slice();
E.GENRE_ORDER = E.GENRE_ORDER_FULL.filter((g) => !E.HIDDEN_GENRES.includes(g));
E.GENRE_ALL = E.GENRE_ORDER.slice();
E.TYPES = {
  intro: { name: 'Intro', energy: 0.35, color: 'yellow' },
  verse: { name: 'Verse', energy: 0.6, color: 'violet' },
  chorus: { name: 'Chorus', energy: 0.95, color: 'orange' },
  break: { name: 'Break', energy: 0.25, color: 'aqua' },
  build: { name: 'Build', energy: 0.75, color: 'magenta' },
  outro: { name: 'Outro', energy: 0.3, color: 'gray' },
  prechorus: { name: 'Pre chorus', energy: 0.72, color: 'blue' },
  drop: { name: 'Drop', energy: 1, color: 'red' },
  fill: { name: 'Fill', energy: 0.6, color: 'green' }
};
E.TYPE_ORDER = ['intro', 'verse', 'prechorus', 'chorus', 'drop', 'break', 'build', 'fill', 'outro'];
E.ensureTypes = (song) => { for (const p of E.PARTS) if (!song.parts[p]) song.parts[p] = { mode: p === 'answer' ? 'machine' : 'off', lead: false, plugin: 'plain', ujMode: 'instrument', feel: E.defaultFeel(p, song.genre), seed: hash(song.seed, p) }; for (const t of E.TYPE_ORDER) { if (!song.mat[t]) song.mat[t] = {}; for (const p of E.PARTS) if (song.mat[t][p] === undefined) song.mat[t][p] = null; } };

/* ---------- song model ---------- */
E.newSong = function (genre, opts) {
  opts = opts || {};
  const g = E.GENRES[genre] || E.GENRES.triphop;
  const r = rng(opts.seed || E.newSeed());
  let scale = g.mode === 'either' ? (r.chance(0.5) ? 'minor' : 'major') : g.mode;
  const roots = scale === 'minor' ? [9, 4, 2, 7, 0, 5, 11] : [0, 7, 2, 9, 4, 5, 10];
  const song = {
    v: 1, name: opts.name || 'Untitled', genre, meter: '4/4', bpm: g.def, bpmAuto: true, keyAuto: true,
    key: { root: genre === 'blues' ? r.pick([4, 9, 7, 0, 2]) : r.pick(roots), scale }, L: g.L,
    sections: g.sections.map((s, i) => ({ id: 's' + i + '_' + (r.int(1e6)), type: s[0], bars: s[1] })),
    parts: {}, mat: {}, seed: r.int(4294967295)
  };
  if (genre === 'blues' && rng(hash(song.seed, 'minorblues'))() < 0.3) song.key.scale = 'minor';
  if (genre === 'pop') song.key.scale = rng(hash(song.seed, 'popmode'))() < 0.65 ? 'major' : 'minor'; // pop mostly sings in major; now and then a dark groove // now and then a minor blues
  if (genre !== 'divine' && genre !== 'free' && g.bpm) { const tr = rng(hash(song.seed, 'tempo')); if (tr.chance(0.7)) { const x = tr() + tr() - 1; song.bpm = clamp(Math.round(g.def + x * (x < 0 ? g.def - g.bpm[0] : g.bpm[1] - g.def) * 0.8), g.bpm[0], g.bpm[1]); } } // every song its own tempo, near the genre's heart
  if (genre === 'ambient' && rng(hash(song.seed, 'waltz'))() < 0.25) song.meter = '3/4'; // ambient: now and then a slow waltz
  if (genre === 'divine') { song.key = E.divineKey(song.seed); song.bpm = rng(hash(song.seed, 'divinebpm')).pick([107, 125, 125, 127, 127, 135]); } // 107 for the disco strut, 125 and 127 for the floor, 135 when it flies
  for (const p of E.PARTS) song.parts[p] = { mode: 'machine', lead: false, plugin: 'plain', ujMode: p === 'beat' || p === 'bass' || p === 'chords' ? 'player' : 'instrument', feel: E.defaultFeel(p, genre), seed: r.int(4294967295) };
  for (const t of E.TYPE_ORDER) { song.mat[t] = {}; for (const p of E.PARTS) song.mat[t][p] = null; }
  song.arr = 1; song.raw = E.RAW_DEFAULT[genre] != null ? E.RAW_DEFAULT[genre] : 0.4;
  { const own = E.structureFor(song, hash(song.seed, 'struct')); if (own) song.sections = own.map((x, i) => Object.assign(x, { id: 's' + i + '_' + hash(song.seed, i, x.type) })); }
  { const mr = rng(hash(song.seed, 'mode')); // a modal colour now and then: dorian lifts a minor song, mixolydian roughens a major one
    if (song.key.scale === 'minor' && ['techno', 'house', 'hiphop', 'triphop', 'newwave', 'breakbeat', 'acid', 'free'].includes(genre) && mr.chance(0.2)) song.key.scale = 'dorian';
    else if (song.key.scale === 'major' && ['punk', 'newwave', 'free'].includes(genre) && mr.chance(0.2)) song.key.scale = 'mixolydian'; }
  if (song.L === 4 && !(E.STRUCTS[genre] && song.L === 4)) E.flightForm(song.sections, rng(hash(song.seed, 'flight')));
  E.oddLengths(song, rng(hash(song.seed, 'odd')));
  E.briefIntro(song); E.stretchToLength(song); // long enough to travel
  song.beatGen = 2;
  return song;
};
// a track takes its time: techno, acid, drum and bass and house at least five minutes, everything else at least three (his ear, Dec 2026). The groove sections grow by whole
// phrases in turn, so the form stays the same and the music has room to travel
E.MIN_SECONDS = { techno: 300, acid: 300, dnb: 300, house: 300 };
E.trackSeconds = (song) => E.totalBars(song) * E.barTicks(song) / E.PPQ * 60 / song.bpm;
// a slow song counts in seconds: sixteen bars of intro at 74 bpm is almost a minute of waiting
E.briefIntro = function (song) { const x = song.sections[0]; if (!x || x.type !== 'intro' || !E.arrives(song)) return; const one = E.barTicks(song) / E.PPQ * 60 / song.bpm; while (x.bars > 4 && x.bars * one > 30) x.bars -= 4; };
E.stretchToLength = function (song) {
  const want = (E.MIN_SECONDS[song.genre] || 180) + rng(hash(song.seed, 'len'))() * 25, step = song.L === 12 ? 12 : 8;
  const grow = song.sections.filter((x) => ['verse', 'chorus', 'drop'].includes(x.type)), pool = grow.length ? grow : song.sections.filter((x) => !['intro', 'outro', 'fill'].includes(x.type));
  for (let i = 0; pool.length && E.trackSeconds(song) < want && i < 96; i++) pool[i % pool.length].bars += step;
};
// a story that is too short for its genre first lets its big sections grow, then takes one more round (a breath, a run-up, the peak again) before the outro
E.stretchStory = function (song) {
  const want = (E.MIN_SECONDS[song.genre] || 180) + rng(hash(song.seed, 'len'))() * 25, step = song.L === 12 ? 12 : 8, r = rng(hash(song.seed, 'round')), S = song.sections;
  const hot = S.filter((x) => x.type === 'drop' || x.type === 'chorus').pop();
  for (let i = 0; i < 40 && E.trackSeconds(song) < want; i++) {
    const g = S.filter((x) => ['verse', 'chorus', 'drop'].includes(x.type) && x.bars < 32).sort((a, b) => a.bars - b.bars)[0], rounds = S.filter((x) => x.round).length;
    if (g && (i < 3 || rounds >= 6 || r.chance(0.5))) { g.bars += step; continue; }
    if (hot && rounds < 6) { const at = Math.max(1, S.length - (S[S.length - 1].type === 'outro' ? 1 : 0)); S.splice(at, 0, ...[['break', r.pick([1, 2])], ['build', 1], [hot.type, 2]].map(([t, k], j) => ({ id: 'r' + at + j + '_' + hash(song.seed, 'round', i, j), type: t, bars: k * step, round: 1 }))); continue; }
    if (g) g.bars += step; else break; }
  return song;
};
// now and then one section is two bars longer or shorter: an odd length keeps you listening
E.oddLengths = function (song, r) {
  if (song.L !== 4 || !r.chance(0.4)) return song;
  const c = song.sections.filter((x) => x.bars >= 8 && x.type !== 'intro' && x.type !== 'fill' && x.type !== 'outro');
  if (c.length) { const x = r.pick(c); x.bars += r.pick([2, -2]); }
  return song;
};
// a one section song for building from scratch
E.scratchSong = function (genre, opts) {
  const s = E.newSong(genre, opts);
  s.sections = [{ id: 's0_' + E.newSeed(), type: 'verse', bars: s.L === 12 ? 12 : 8 }];
  for (const p of E.PARTS) s.parts[p].mode = p === 'answer' ? 'machine' : 'off'; // the answer comes for free and waits for a melody
  return s;
};
// a fresh structure in the spirit of the genre: intro first, outro last, verses and choruses in between,
// now and then a pre chorus, break, build, drop or fill; lengths in whole patterns
// a structure in the language of each genre: the dice vary it, the genre decides what makes sense
E.STRUCTS = {
  songwriter: (r) => { const o = [['intro', r.pick([4, 8])]], n = 2 + r.int(2); for (let k = 0; k < n; k++) { o.push(['verse', 16], ['chorus', 8]); if (k === n - 2 && r.chance(0.6)) o.push(['break', 8]); } if (r.chance(0.5)) o.push(['chorus', 8]); o.push(['outro', r.pick([4, 8])]); return o; },
  blues: (r) => r.pick([
    [['intro', 12], ['verse', 12], ['verse', 12], ['chorus', 12], ['verse', 12], ['outro', 4]],
    [['intro', 4], ['verse', 12], ['verse', 12], ['chorus', 12], ['break', 12], ['verse', 12], ['chorus', 12], ['outro', 4]],
    [['intro', 12], ['verse', 24], ['chorus', 12], ['break', 12], ['chorus', 24], ['outro', 4]],
    [['intro', 4], ['verse', 12], ['chorus', 12], ['verse', 12], ['chorus', 12], ['chorus', 12], ['outro', 4]],
    [['intro', 12], ['verse', 12], ['chorus', 12], ['verse', 12], ['break', 12], ['chorus', 12], ['outro', 4]],
    [['intro', 4], ['verse', 24], ['break', 12], ['verse', 12], ['chorus', 24], ['outro', 4]]]),
  acid: (r) => { const o = [['intro', r.pick([8, 16])]], n = 2 + r.int(2); for (let k = 0; k < n; k++) { o.push(['build', r.pick([8, 8, 16])], ['drop', r.pick([16, 16, 32])]); if (k < n - 1) o.push(['break', r.pick([8, 16])]); } o.push(['outro', 8]); return o; },
  trance: (r) => { const o = [['intro', 16]]; if (r.chance(0.6)) o.push(['verse', 16]); o.push(['build', r.pick([8, 16])], ['drop', 16], ['break', r.pick([8, 16, 16])], ['build', 16], ['drop', r.pick([16, 32])]); if (r.chance(0.35)) o.push(['break', 8], ['drop', 16]); o.push(['outro', 8]); return o; },
  house: (r) => { const o = [['intro', 16], ['verse', 16], ['chorus', 16]]; if (r.chance(0.5)) o.push(['verse', 16], ['chorus', 16]); o.push(['break', r.pick([8, 16])]); if (r.chance(0.4)) o.push(['build', 8]); o.push(['chorus', 16], ['outro', 8]); return o; },
  eurodance: (r) => { const o = [['intro', 8]]; for (let k = 0; k < 2; k++) { o.push(['verse', 16]); if (r.chance(0.8)) o.push(['prechorus', 8]); o.push(['chorus', 16]); } o.push(['break', 8], ['chorus', 16]); if (r.chance(0.6)) o.push(['chorus', 16]); o.push(['outro', 8]); return o; },
  ebm: (r) => { const o = [['intro', 8]], n = 2 + r.int(2); for (let k = 0; k < n; k++) o.push(['verse', 16], ['chorus', 16]); o.push(['break', 8], ['chorus', 16], ['outro', 8]); return o; },
  breakbeat: (r) => { const o = [['intro', 8], ['verse', 16], ['build', 8], ['drop', 16], ['break', 8], ['build', 8], ['drop', 16]]; if (r.chance(0.3)) o.push(['break', 8], ['drop', 16]); o.push(['outro', 8]); return o; },
  punk: (r) => { const o = [['intro', 4]]; for (let k = 0; k < 2; k++) o.push(['verse', 8], ['chorus', 8]); if (r.chance(0.65)) o.push(['break', r.pick([4, 8])]); o.push(['chorus', 8]); if (r.chance(0.5)) o.push(['chorus', 8]); o.push(['outro', 4]); return o; },
  hiphop: (r) => { const o = [['intro', r.pick([4, 8])]], n = 2 + r.int(2); for (let k = 0; k < n; k++) { o.push(['verse', 16], ['chorus', 8]); if (k === n - 2 && r.chance(0.4)) o.push(['break', 8]); } o.push(['outro', 4]); return o; },
  triphop: (r) => { const o = [['intro', r.pick([8, 16])], ['verse', 16], ['chorus', 8], ['verse', 16], ['break', r.pick([8, 16])], ['chorus', 8]]; if (r.chance(0.4)) o.push(['chorus', 8]); o.push(['outro', 8]); return o; },
  dnb: (r) => { const o = [['intro', r.pick([16, 32])], ['drop', 32], ['break', 16], ['build', 8], ['drop', 32]]; if (r.chance(0.35)) o.push(['break', 8], ['drop', 16]); o.push(['outro', r.pick([16, 32])]); return o; },
  garage: (r) => { const o = [['intro', 16], ['verse', 16], ['chorus', 16]]; if (r.chance(0.6)) o.push(['verse', 16], ['chorus', 16]); o.push(['break', 8], ['chorus', 16], ['outro', 8]); return o; },
  dub: (r) => { const o = [['intro', 8], ['verse', 16], ['chorus', 8], ['break', r.pick([8, 16])], ['verse', 16], ['chorus', 8]]; if (r.chance(0.5)) o.push(['break', 8], ['chorus', 8]); o.push(['outro', 8]); return o; },
  synthwave: (r) => { const o = [['intro', r.pick([8, 16])]]; for (let k = 0; k < 2; k++) o.push(['verse', 16], ['chorus', 16]); o.push(['break', 8], ['chorus', 16], ['outro', 8]); return o; },
  funk: (r) => { const o = [['intro', 8]]; for (let k = 0; k < 2; k++) o.push(['verse', 16], ['chorus', 8]); o.push(['break', 8], ['chorus', 8]); if (r.chance(0.5)) o.push(['chorus', 8]); o.push(['outro', 8]); return o; },
  dubtechno: (r) => { const o = [['intro', r.pick([16, 32])], ['verse', 16], ['chorus', 32], ['break', r.pick([8, 16])], ['chorus', 32]]; if (r.chance(0.4)) o.push(['break', 8], ['chorus', 16]); o.push(['outro', 16]); return o; },
  minimal: (r) => { const o = [['intro', 16], ['verse', 16], ['chorus', 32], ['break', r.pick([8, 16])], ['chorus', 32]]; if (r.chance(0.4)) o.push(['break', 8], ['chorus', 16]); o.push(['outro', 16]); return o; },
  ambient: (r) => { const o = [['intro', 16], ['verse', 16], ['chorus', 16], ['break', r.pick([8, 16])], ['chorus', 16]]; if (r.chance(0.4)) o.push(['verse', 16]); o.push(['outro', 16]); return o; },
  chillout: (r) => { const o = [['intro', 8]]; for (let k = 0; k < 2; k++) o.push(['verse', 16], ['chorus', 16]); o.push(['break', 8], ['chorus', 16], ['outro', 8]); return o; },
  club: (r) => { const o = [['intro', 16], ['verse', 16], ['build', 8], ['drop', 32], ['break', r.pick([8, 16])], ['build', 8], ['drop', 32]]; o.push(['outro', 16]); return o; },
  divine: (r) => { const o = [['intro', r.pick([8, 16])], ['verse', 16], ['chorus', 16]]; if (r.chance(0.6)) o.push(['verse', 16], ['chorus', 16]); o.push(['break', r.pick([8, 16])], ['build', 8], ['chorus', 32], ['outro', r.pick([8, 16])]); return o; },
  rock: (r) => { const o = [['intro', r.pick([4, 8])]], pre = r.chance(0.35); for (let k = 0; k < 2; k++) { o.push(['verse', 16]); if (pre) o.push(['prechorus', 8]); o.push(['chorus', r.pick([8, 8, 16])]); } o.push(['break', r.pick([8, 16])], ['chorus', 8]); if (r.chance(0.5)) o.push(['chorus', 8]); o.push(['outro', r.pick([4, 8])]); return o; },
  pop: (r) => { const o = [['intro', r.pick([4, 8])]]; for (let k = 0; k < 2; k++) { o.push(['verse', 16]); if (r.chance(0.75)) o.push(['prechorus', 8]); o.push(['chorus', 16]); } o.push(['break', 8], ['chorus', 16]); if (r.chance(0.6)) o.push(['chorus', 8]); o.push(['outro', r.pick([4, 8])]); return o; },
  newwave: (r) => { const o = [['intro', 8]], pre = r.chance(0.6); for (let k = 0; k < 2; k++) { o.push(['verse', 16]); if (pre) o.push(['prechorus', r.pick([4, 8])]); o.push(['chorus', 8]); } o.push(['break', 8], ['chorus', 8]); if (r.chance(0.5)) o.push(['chorus', 8]); o.push(['outro', 8]); return o; }
};
/* ---------- flight (Nov 2026): the run-up teases a little longer, and the last chorus or drop gets a second round,
   so the melody, riffing freer every time it comes back, has room to fly before the outro. */
E.flightForm = function (secs, r) {
  const hot = (t) => t === 'chorus' || t === 'drop';
  secs.forEach((x, i) => { const nx = secs[i + 1]; if (nx && hot(nx.type) && (x.type === 'build' || x.type === 'prechorus') && x.bars < 8) x.bars = 8; });
  let li = -1; secs.forEach((x, i) => { if (hot(x.type)) li = i; });
  const total = secs.reduce((a, x) => a + x.bars, 0);
  if (li > 0 && total <= 160 && !(secs[li - 1] && secs[li - 1].type === secs[li].type) && r.chance(0.8)) secs.splice(li + 1, 0, Object.assign({}, secs[li], { id: secs[li].id + 'f' }));
  return secs;
};
E.structureFor = function (song, seed) {
  const f = E.STRUCTS[song.genre]; if (!f || song.L !== 4 && !(song.L === 12 && song.genre === 'blues')) return null;
  const r = rng(seed), secs = f(r).map(([t, b]) => ({ id: 's' + hash(seed, t, Math.random()), type: t, bars: b }));
  if (song.L === 4) E.flightForm(secs, rng(hash(seed, 'flight')));
  if (song.arr) E.oddLengths({ L: song.L, sections: secs }, rng(hash(seed, 'odd')));
  return secs;
};
E.randomStructure = function (song, seed) {
  { const own = E.structureFor(song, seed); if (own) return own; } // the genre's own language
  const r = rng(seed), g = song.genre, L = song.L, U = L === 12 ? 12 : 4;
  const len = (t) => (t === 'fill' ? 1 + r.int(2) : L === 12 && t === 'outro' ? 4 : L === 12 ? 12 * (t === 'verse' || t === 'chorus' ? 1 + r.int(2) : 1) : t === 'prechorus' || t === 'build' ? r.pick([4, 8]) : t === 'outro' ? (L === 12 ? 4 : r.pick([4, 8, 8])) : t === 'intro' ? r.pick([4, 8, 8, 16]) : r.pick([8, 8, 16, 16]));
  const out = [['intro']];
  if (g === 'techno') {
    const rounds = 2 + r.int(2);
    for (let k = 0; k < rounds; k++) { out.push(['build'], ['drop']); if (k < rounds - 1) out.push([r.pick(['break', 'break', 'verse'])]); }
  } else {
    const rounds = 2 + r.int(2), pre = g !== 'blues' && r.chance(0.5);
    for (let k = 0; k < rounds; k++) {
      out.push(['verse']); if (g === 'blues' && r.chance(0.4)) out.push(['verse']);
      if (pre) out.push(['prechorus']);
      out.push(['chorus']);
      if (k === rounds - 2 && r.chance(0.6)) out.push([r.pick(['break', 'break', 'fill'])]);
      else if (r.chance(0.2)) out.push(['fill']);
    }
    if (r.chance(0.3)) out.push(['chorus']);
  }
  out.push(['outro']);
  const secs = out.map(([t]) => ({ id: 's' + hash(seed, t, Math.random()), type: t, bars: Math.max(t === 'fill' ? 1 : t === 'outro' ? 4 : U, len(t)) }));
  if (L === 4) E.flightForm(secs, rng(hash(seed, 'flight')));
  if (song.arr) E.oddLengths({ L: song.L, sections: secs }, rng(hash(seed, 'odd')));
  return secs;
};
// the genre's own structure, keeping the sections you made in front
E.growStructure = function (song) {
  const g = E.GENRES[song.genre];
  const tmpl = g.sections.map((x) => ({ id: 's' + E.newSeed(), type: x[0], bars: x[1] }));
  const have = song.sections.map((x) => x.type);
  const out = song.sections.slice();
  let i = 0;
  for (const t of tmpl) { const k = have.indexOf(t.type); if (k >= 0) { have[k] = null; continue; } out.push(t); i++; }
  // put intro first and outro last
  out.sort((a, b) => (a.type === 'intro' ? -1 : 0) - (b.type === 'intro' ? -1 : 0) || (a.type === 'outro' ? 1 : 0) - (b.type === 'outro' ? 1 : 0));
  song.sections = out;
};
// genre profiles, learned from real tracks: how loose the hands are (ms), how often the eighths swing, the arc of the whole track,
// how busy the middle is, how often the beat drops out for a bar
E.PROFILE = { techno: { ms: 5, arc: 'big', mid: 0.5 }, minimal: { ms: 5, arc: 'plateau', mid: 0.5 }, dubtechno: { ms: 6, arc: 'grow' }, house: { ms: 6, arc: 'plateau', mid: 0.4 }, club: { ms: 6, arc: 'plateau', mid: 0.5 }, acid: { ms: 5, arc: 'big', mid: 0.4 }, trance: { ms: 5, arc: 'big', mid: 0.4 }, eurodance: { ms: 6, arc: 'big', mid: 0.5 }, breakbeat: { ms: 6, arc: 'big', mid: 0.4 }, dnb: { ms: 7, arc: 'big', mid: 0.2 }, garage: { ms: 7, arc: 'plateau', mid: 0.3 }, ebm: { ms: 4, arc: 'plateau', mid: 0.3 }, triphop: { ms: 8, arc: 'grow', shuffle: 0.05 }, chillout: { ms: 7, arc: 'big', shuffle: 0.3 }, ambient: { ms: 8, arc: 'grow' }, hiphop: { ms: 6, arc: 'plateau', shuffle: 0, drop: 0.35 }, dub: { ms: 11, arc: 'plateau' }, newwave: { ms: 9, arc: 'plateau', mid: 0.4 }, synthwave: { ms: 6, arc: 'grow', mid: 0.4 }, funk: { ms: 9, arc: 'plateau', mid: 0.4, shuffle: 0.1 }, punk: { ms: 9, arc: 'plateau', mid: 0.3 }, blues: { ms: 12, arc: 'grow', shuffle: 0.5 }, songwriter: { ms: 12, arc: 'grow', shuffle: 0.25 }, divine: { ms: 7, arc: 'hot', mid: 0.4, shuffle: 0.15 }, free: { ms: 7, arc: 'grow' } };
E.shuffleOf = (song) => song.meter === '4/4' && !!song.arr && rng(hash(song.seed, 'shuffle', song.genre))() < ((E.PROFILE[song.genre] || {}).shuffle || 0);
E.arcOf = (song) => (E.PROFILE[song.genre] || {}).arc || 'grow';
E.arcGain = function (song, gbar) { // the track's arc: a gain per bar, smooth instead of blocks
  const at = E.sectionAt(song, gbar); if (!at) return 1;
  const total = Math.max(1, E.totalBars(song)), x = (gbar + 0.5) / total, t = at.s.type, arc = E.arcOf(song), S = song.sections;
  let lastBig = -1; S.forEach((q, i) => { if (q.type === 'chorus' || q.type === 'drop') lastBig = i; });
  const outroFade = t === 'outro' ? 1 - 0.12 * (at.inBar + 1) / at.s.bars : 1;
  let g = 1;
  if (arc === 'plateau') g = t === 'intro' ? 0.95 : 1;
  else if (arc === 'grow') g = 0.84 + 0.2 * x;
  else if (arc === 'big') { g = x < 0.2 ? 0.82 + 0.9 * x : 1; if (t === 'break') g *= 0.9; }
  else if (arc === 'hot') g = 1.05;
  if (at.i === lastBig) g *= 1.05; // the last big chorus gives a little more
  if (t === 'verse' || t === 'chorus' || t === 'drop') { if (at.s.bars >= 12) g *= 0.95 + 0.09 * at.inBar / (at.s.bars - 1); // a long section leans forward
    if (t !== 'verse') { const bg = E.bigOnes(song); if (bg.length > 1) g *= 0.95 + 0.07 * bg.indexOf(at.i) / (bg.length - 1); } } // and every return stands a step higher
  return g * outroFade;
};
E.defaultFeel = (p, genre) => {
  const base = { beat: { x: 0, y: 0.25 }, bass: { x: 0.15, y: 0.3 }, chords: { x: 0.1, y: 0.35 }, pad: { x: 0.2, y: 0.5 }, melody: { x: -0.05, y: 0.35 }, answer: { x: 0.05, y: 0.4 } }[p];
  const f = Object.assign({}, base);
  if (genre === 'triphop' || genre === 'hiphop') f.x += 0.15;
  if (genre === 'techno') { f.y = Math.max(0.05, f.y - 0.15); }
  const G = { songwriter: [0.1, 0.15], blues: [0.2, 0.15], dub: [0.15, 0.1], funk: [0.05, 0.1], punk: [-0.15, 0.05], divine: [0.05, 0.1], chillout: [0.1, 0.1], garage: [0, 0.05], hiphop: [0, 0.05], triphop: [0, 0.05], ambient: [0.1, 0.1], newwave: [-0.05, 0], ebm: [0, -0.05], acid: [0, -0.05], trance: [0, -0.05], eurodance: [0, -0.05] }[genre]; // every genre plays with its own hands
  if (G) { f.x += G[0]; f.y = clamp(f.y + G[1], 0.05, 1); }
  return f;
};
E.totalBars = (song) => song.sections.reduce((a, s) => a + s.bars, 0);
E.sectionAt = function (song, bar) {
  let b0 = 0;
  for (let i = 0; i < song.sections.length; i++) { const s = song.sections[i]; if (bar < b0 + s.bars) return { i, s, start: b0, inBar: bar - b0 }; b0 += s.bars; }
  return null;
};
E.sectionStart = (song, i) => song.sections.slice(0, i).reduce((a, s) => a + s.bars, 0);
E.scaleSections = function (song, target) {
  target = clamp(Math.round(target), 1, 512);
  if (song.L === 12) { // blues keeps whole 12 bar choruses
    const k = Math.max(1, Math.round(target / 12));
    while (song.sections.length > k) song.sections.splice(Math.max(0, song.sections.length - 2), 1);
    let alt = 0;
    while (song.sections.length < k) song.sections.splice(Math.max(0, song.sections.length - 1), 0, { id: 's' + E.newSeed(), type: (alt++ % 2) ? 'chorus' : 'verse', bars: 12 });
    song.sections.forEach((x) => { x.bars = 12; });
    return;
  }
  const secs = song.sections, n = secs.length, tot = E.totalBars(song); if (!tot) return;
  let unit = song.L === 12 ? 12 : 4;
  if (target < unit * n) unit = Math.max(1, Math.floor(target / n));
  const units = Math.max(n, Math.floor(target / unit));
  const want = secs.map((x) => x.bars / tot * units);
  const got = want.map((w) => Math.max(1, Math.floor(w)));
  let left = units - got.reduce((a, b) => a + b, 0);
  const order = want.map((w, i) => [w - Math.floor(w), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % n) { got[order[k][1]]++; left--; }
  while (left < 0) { let bi = got.indexOf(Math.max(...got)); got[bi]--; left++; }
  secs.forEach((x, i) => { x.bars = got[i] * unit; });
  secs[n - 1].bars += target - got.reduce((a, b) => a + b, 0) * unit;
};

/* ---------- material helpers ---------- */
E.emptyMat = function (part, song) {
  const steps = E.meter(song).steps;
  if (part === 'beat') return { lanes: E.LANES.map(() => new Array(steps).fill(0)) };
  if (part === 'chords') return { bars: new Array(song.L).fill(null) };
  return { notes: [] };
};
E.isEmpty = function (part, m) {
  if (!m) return true;
  if (part === 'beat') return !m.lanes.some((l) => l.some((v) => v > 0));
  if (part === 'chords') return !m.bars.some((c) => c);
  return !m.notes.length;
};
// which section type of a yours part holds the user's main material
E.userSource = function (song, part, type) {
  // only your material for this very section type counts; a type you never touched plays the machine's version, nothing is borrowed
  const m = song.mat[type] && song.mat[type][part];
  if (m && m.src === 'user') return { type, data: m.data, own: true, auto: !!m.auto, lead: !!m.lead };
  return null;
};

/* ---------- chords generation ---------- */
function progFor(song, type, r) {
  const g = E.GENRES[song.genre];
  const pool = (type === 'chorus' || type === 'build' || type === 'drop' || type === 'prechorus') ? g.progs.chorus : g.progs.verse;
  let prog = r.pick(pool);
  if (song.arr && song.genre === 'blues' && song.L === 12) { // a blues is a blues: twelve bars, home, away and back. A minor one often takes the road of The Thrill Is Gone, and now and then a verse stays on one chord like Mannish Boy
    const br = rng(hash(song.seed || 0, 'bluesform')), slow = br(), one = br(); if (song.key.scale === 'minor' && slow < 0.55) prog = [0, 0, 0, 0, 3, 3, 0, 0, 5, 4, 0, type === 'verse' ? 0 : 4]; if (type === 'verse' && one < 0.1) prog = [0]; }
  else if (song.arr && rng(hash(song.seed || 0, type, 'ownprog'))() < 0.45) { const rr = rng(hash(song.seed || 0, type, 'prog')), T = [0, 5, 2], S = [3, 1], Dm = [4, 6], seq = [rr.pick([0, 0, 5, 3])];
    while (seq.length < 4) { const p = seq[seq.length - 1], fn = T.includes(p) ? 'T' : S.includes(p) ? 'S' : 'D'; const nxt = fn === 'T' ? rr.pick(rr.chance(0.7) ? S.concat([5, 2]) : T) : fn === 'S' ? rr.pick(rr.chance(0.6) ? Dm : T.concat(S)) : rr.pick(rr.chance(0.7) ? [0, 5] : S); seq.push(nxt === p ? (nxt + 3) % 7 : nxt); }
    prog = seq; }
  if (song.arr && (type === 'verse' || type === 'break' || type === 'intro') && ['techno', 'triphop', 'hiphop', 'newwave', 'free'].includes(song.genre) && rng(hash(song.seed, 'one', type))() < 0.25) prog = [0]; // one chord for a whole section: the groove does the talking
  if (prog.length !== song.L) { const out = []; for (let i = 0; i < song.L; i++) out.push(prog[i % prog.length]); prog = out; }
  return prog;
}
function chordFromDeg(song, deg, r) {
  const g = E.GENRES[song.genre];
  // in a major key the seventh degree is a tense diminished chord; progressions written for minor use the fifth there
  if (song.key.scale === 'major' && deg === 6) deg = 4;
  if (g.dom && song.key.scale === 'major') {
    const c = E.diatonic(song.key, deg, false); return { root: c.root, q: '7', deg };
  }
  if (g.dom && song.key.scale === 'minor' && deg === 4) return { root: (song.key.root + 7) % 12, q: '7', deg }; // a minor blues: the five stays a dominant seven
  let c = E.diatonic(song.key, deg, r.chance(g.sevenths));
  if (song.genre === 'techno' && deg === 0 && r.chance(0.25)) c = { root: c.root, q: 'sus2', deg: 0 };
  const my = E.MYST[song.genre] || 0;
  if (my && song.key.scale !== 'major') { if (deg === 5 && r.chance(0.12 * my)) return { root: (song.key.root + 1) % 12, q: 'M', deg }; if (deg === 4 && r.chance(0.3 * my)) return { root: (song.key.root + 7) % 12, q: 'M', deg }; } // a dark bII, a tense major V
  if (my && (c.q === 'm' || c.q === 'M') && r.chance(0.25 * my)) c = { root: c.root, q: r.chance(0.5) ? 'sus2' : 'sus4', deg: c.deg }; // sus chords: open, unresolved
  return c;
}
// score a chord against notes in one bar
function chordFit(c, notes, steps, meter) {
  const pcs = E.chordPcs(c); let s = 0;
  for (const n of notes) {
    const w = Math.max(2, n.d || 1) * (meter.strong.includes(n.s % steps) ? 2.2 : meter.medium.includes(n.s % steps) ? 1.4 : 0.7);
    const pc = ((n.p % 12) + 12) % 12;
    if (pc === c.root) s += 1.3 * w; else if (pcs.includes(pc)) s += w; else s -= 0.6 * w;
  }
  return s;
}
const FUNC_PREF = { minor: [1, 0.25, 0.7, 0.75, 0.6, 0.85, 0.8], major: [1, 0.55, 0.45, 0.85, 0.9, 0.8, 0.2] };
E.genChords = function (song, type, ctx, seed) {
  const r = rng(seed);
  const steps = E.meter(song).steps, meter = E.meter(song), L = song.L;
  const bars = new Array(L).fill(null);
  const mel = ctx.melodyUser, bas = ctx.bassUser;
  if (bas && !E.isEmpty('bass', bas)) {
    for (let b = 0; b < L; b++) {
      const ns = bas.notes.filter((n) => Math.floor(n.s / steps) === b).sort((a, c) => a.s - c.s);
      if (!ns.length) { bars[b] = b ? clone(bars[b - 1]) : chordFromDeg(song, 0, r); continue; }
      const pc = ((ns[0].p % 12) + 12) % 12;
      const d = E.degreeOf(song.key, pc);
      if (d >= 0) bars[b] = chordFromDeg(song, d, r);
      else bars[b] = { root: pc, q: 'M', deg: -1 };
    }
    return { bars };
  }
  if (mel && !E.isEmpty('melody', mel)) {
    const pref = FUNC_PREF[song.key.scale] || FUNC_PREF.minor;
    let prev = null;
    for (let b = 0; b < L; b++) {
      const ns = mel.notes.filter((n) => Math.floor(n.s / steps) === b).map((n) => ({ s: n.s - b * steps, d: n.d, p: n.p }));
      // notes that ring into this bar from previous
      for (const n of mel.notes) if (Math.floor(n.s / steps) < b && n.s + n.d > b * steps) ns.push({ s: 0, d: Math.min(n.s + n.d - b * steps, steps), p: n.p });
      let best = null, bs = -1e9;
      for (let d = 0; d < 7; d++) {
        const c = chordFromDeg(song, d, rng(seed + b * 7 + d));
        let s = chordFit(c, ns, steps, meter) + pref[d] * 1.6 + r() * 0.3;
        if (prev && prev.deg === d) s -= (b > 0 && bars[b - 2] && bars[b - 2].deg === d) ? 2.5 : 0.6;
        if (b === 0 && d === 0) s += 1.2;
        if (b === L - 1 && (d === 4 || d === 6 || d === 5)) s += 0.6;
        if (!ns.length && prev && d === prev.deg) s += 1.5;
        if (s > bs) { bs = s; best = c; }
      }
      bars[b] = best; prev = best;
    }
    return { bars };
  }
  const prog = progFor(song, type, r);
  for (let b = 0; b < L; b++) bars[b] = chordFromDeg(song, prog[b], r);
  return { bars };
};

/* ---------- beat generation ---------- */
function setL(p, l, s, v) { if (s >= 0 && s < p[l].length) p[l][s] = v; }
E.genBeat = function (song, type, ctx, seed) {
  const r = rng(seed);
  const m = E.meter(song), N = m.steps;
  const p = E.LANES.map(() => new Array(N).fill(0));
  const g = song.genre;
  if (N === 16) {
    if (E.beatFor(song, g, p, r, type)) { /* a new genre, or a borrowed beat style */ }
    else if (g === 'techno') {
      [0, 4, 8, 12].forEach((s) => setL(p, K, s, 118));
      // one hat style per beat, never all at once: open hats on the offbeat, 16ths, or 8ths
      const hats = r.pick(['offbeat', 'offbeat', 'sixteenths', 'eighths']);
      if (hats === 'offbeat') { [2, 6, 10, 14].forEach((s) => setL(p, OH, s, 88)); if (r.chance(0.4)) [7, 15].forEach((s) => setL(p, HH, s, 40 + r.int(10))); }
      else if (hats === 'sixteenths') { for (let s = 0; s < 16; s++) setL(p, HH, s, s % 4 === 2 ? 78 + r.int(8) : s % 2 === 0 ? 58 + r.int(8) : 40 + r.int(12)); if (r.chance(0.5)) setL(p, OH, 14, 80); }
      else { for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 2 ? 84 : 56 + r.int(10)); if (r.chance(0.5)) setL(p, OH, 6, 78); }
      [4, 12].forEach((s) => setL(p, CP, s, 98));
      [3, 11, 14].forEach((s) => { if (r.chance(0.55)) setL(p, PC, s, 64 + r.int(20)); });
      if (r.chance(0.3)) [3, 7, 11, 15].forEach((s) => setL(p, K2, s, 60 + r.int(16)));
    } else if (g === 'triphop') {
      setL(p, K, 0, 116); setL(p, K, 10, 102); if (r.chance(0.6)) setL(p, K, 7, 82);
      if (r.chance(0)) { setL(p, SN, 8, 116); if (r.chance(0.5)) setL(p, SN, 15, 42); } // half time: the snare on 3, now and then (his references play the backbeat)
      else { setL(p, SN, 4, 108); setL(p, SN, 12, 120); if (r.chance(0.5)) setL(p, SN, 15, 40); } // the usual trip hop backbeat on 2 and 4; measured in Portishead, Massive Attack and DJ Krush, the four lands heavier than the two
      for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 74 : 52 + r.int(10));
      if (r.chance(0.6)) setL(p, OH, 14, 70);
      for (let s = 1; s < 16; s += 2) if (r.chance(0.5)) setL(p, PC, s, 34 + r.int(16));
    } else if (g === 'hiphop') {
      setL(p, K, 0, 120); setL(p, K, 10, 104); if (r.chance(0.7)) setL(p, K, 7, 86); if (r.chance(0.35)) setL(p, K, 3, 78);
      setL(p, SN, 4, 116); setL(p, SN, 12, 118);
      for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 86 : 60 + r.int(12));
      if (r.chance(0.5)) setL(p, HH, 15, 44);
      if (r.chance(0.4)) setL(p, OH, 14, 72);
      if (r.chance(0.5)) setL(p, SN, 11, 40);
    } else if (g === 'newwave') {
      setL(p, K, 0, 118); setL(p, K, 8, 112); if (r.chance(0.6)) setL(p, K, 6, 88);
      setL(p, SN, 4, 116); setL(p, SN, 12, 116); setL(p, CP, 12, 70);
      const sixteen = r.chance(0.4);
      for (let s = 0; s < 16; s += sixteen ? 1 : 2) setL(p, HH, s, s % 4 === 0 ? 84 : s % 2 === 0 ? 66 : 46);
      if (r.chance(0.5)) setL(p, PC, 6, 60);
    } else { // blues shuffle
      setL(p, K, 0, 112); setL(p, K, 8, 104); if (r.chance(0.5)) setL(p, K, 10, 70);
      setL(p, SN, 4, 110); setL(p, SN, 12, 112);
      for (let s = 0; s < 16; s += 2) setL(p, HH, s, s % 4 === 0 ? 80 : 58);
      if (r.chance(0.5)) setL(p, SN, 14, 38);
    }
  } else { // 12 steps: 3/4 or 6/8
    const six = song.meter === '6/8';
    if (g === 'ambient') { if (r.chance(0.5)) setL(p, K, 0, 70); for (let s = 0; s < 12; s += 4) setL(p, HH, s, 28 + r.int(8)); setL(p, PC, 6, 36); } else { // a waltz in ambient stays soft
    setL(p, K, 0, 118); if (six) { setL(p, SN, 6, 112); setL(p, K, 9, r.chance(0.5) ? 84 : 0); } else { setL(p, SN, 4, 108); setL(p, SN, 8, 104); }
    for (let s = 0; s < 12; s += 2) setL(p, HH, s, s === 0 ? 82 : 56 + r.int(14)); }
    if (g === 'techno') { for (let s = 0; s < 12; s += 4) setL(p, K, s, 116); }
  }
  // a second kick in every genre: the doubles and ghost kicks trip hop and hip hop live on
  if (song.arr && N === 16 && !p[K2].some(Boolean)) {
    const r2 = rng(hash(seed, 'k2')), P = { songwriter: 0.2, divine: 0.3, dubtechno: 0.1, minimal: 0.25, ambient: 0, chillout: 0.4, club: 0.3, dnb: 0.25, garage: 0.4, dub: 0.2, synthwave: 0.2, funk: 0.5, breakbeat: 0.6, house: 0.2, punk: 0.3, acid: 0, trance: 0, eurodance: 0, ebm: 0, triphop: 0.8, hiphop: 0.7, newwave: 0.45, blues: 0.3, techno: 0.3, free: 0.5 }[g];
    const figs = { songwriter: [[10], [7]], divine: [[14], [3]], club: [[14], [15]], minimal: [[3], [14]], chillout: [[7], [13]], dnb: [[7], [13]], garage: [[3], [13], [7, 13]], dub: [[14]], synthwave: [[14], [10]], funk: [[3], [13], [9]], breakbeat: [[3], [11], [13]], house: [[14]], punk: [[7]], triphop: [[11], [1], [3, 11], [9, 11], [6]], hiphop: [[3], [9], [15], [6, 9], [3, 15]], newwave: [[14], [10], [2, 14]], blues: [[15], [7]], techno: [[14], [2, 6, 10, 14], [15]] }[g] || [[3], [11]];
    if (r2.chance(P == null ? 0.5 : P)) r2.pick(figs).forEach((s) => { if (!p[K][s] && !(p[SN][s] >= 90)) setL(p, K2, s, (g === 'techno' && s % 4 === 2 ? 52 : 70) + r2.int(20)); });
  }
  // a little colour on the quiet lanes, so a section with only hats and percussion still has choices
  if (N === 16) {
    if (r.chance(0.5)) { const st = 1 + 2 * r.int(8); if (!p[HH][st] && !p[OH][st]) setL(p, HH, st, 36 + r.int(14)); }
    if (g !== 'techno' && r.chance(0.35) && !p[OH].some(Boolean)) setL(p, OH, r.pick([6, 14]), 66 + r.int(10));
    if (r.chance(0.45)) { const st = r.pick([3, 5, 7, 11, 13]); if (!p[PC][st]) setL(p, PC, st, 40 + r.int(20)); }
    if (r.chance(0.3)) { const acc = r.pick([2, 6, 10, 14]); if (p[HH][acc]) p[HH][acc] = Math.min(110, p[HH][acc] + 18); }
  }
  // bend kick to a leading user bass
  if (ctx.bassUser && !E.isEmpty('bass', ctx.bassUser)) {
    const on = new Set(ctx.bassUser.notes.map((n) => n.s % N));
    const kicks = [];
    for (let s = 0; s < N; s++) if (on.has(s) && (m.beatSteps.includes(s) || s % 2 === 0 || r.chance(0.4))) kicks.push(s);
    if (kicks.length) {
      for (let s = 0; s < N; s++) if (p[K][s] && !on.has(s) && s !== 0) p[K][s] = 0;
      for (const s of kicks) if (!p[SN][s] || p[SN][s] < 90) { if (!(p[K][s - 1] || p[K][s + 1]) || m.beatSteps.includes(s)) p[K][s] = Math.max(p[K][s], s === 0 ? 118 : 96); }
      p[K][0] = Math.max(p[K][0], 116);
    }
  }
  return { lanes: p };
};
// lane activity per section type
const BEAT_MASK = {
  intro: { techno: [K, HH, PC, K2], house: [K, HH, OH, PC], acid: [K, HH, OH, PC], trance: [K, HH, OH, PC], eurodance: [K, HH, OH, PC], ebm: [K, HH, PC], def: [HH, PC, OH] },
  verse: { house: [K, K2, CP, HH, OH, PC], acid: [K, CP, HH, OH, PC], trance: [K, CP, HH, OH, PC], eurodance: [K, SN, CP, HH, OH, PC], def: [K, K2, SN, CP, HH, PC] },
  chorus: { def: [K, K2, SN, CP, HH, OH, PC, CR] },
  break: { techno: [HH, PC], def: [HH, PC] },
  build: { house: [K, CP, HH, OH, PC], acid: [K, CP, HH, OH, PC], trance: [K, CP, HH, OH, PC], eurodance: [K, SN, CP, HH, OH, PC], def: [K, SN, CP, HH, PC] },
  outro: { techno: [K, HH, OH, PC], house: [K, HH, OH, PC], acid: [K, HH, OH, PC], trance: [K, HH, OH, PC], eurodance: [K, HH, OH, PC], def: [K, HH, PC] },
  prechorus: { house: [K, CP, HH, OH, PC], acid: [K, CP, HH, OH, PC], trance: [K, CP, HH, OH, PC], eurodance: [K, SN, CP, HH, OH, PC], def: [K, SN, CP, HH, PC] },
  drop: { def: [K, K2, SN, CP, HH, OH, PC, CR] },
  fill: { def: [K, K2, SN, CP, HH, OH, PC] }
};
// an energy curve over the song: calm sections play fewer hats, perc and second kicks; the strongest hits on the beat stay
E.DENSITY = { intro: 0.4, verse: 0.7, prechorus: 0.75, build: 0.7, chorus: 1, drop: 1, break: 0.3, outro: 0.4, fill: 0.8 };
E.shapeDensity = function (song, data, type) {
  const f = E.DENSITY[type] != null ? E.DENSITY[type] : 1, L = data.lanes; if (f >= 1) return data;
  const rank = (s) => (s % 4 === 0 ? 0 : s % 2 === 0 ? 1 : 2);
  for (const li of [HH, OH, PC]) {
    const l = L[li]; if (!l) continue;
    const on = l.map((v, s) => (v ? s : -1)).filter((s) => s >= 0).sort((a, b) => rank(a) - rank(b) || l[b] - l[a] || a - b);
    const keep = on.length ? Math.max(1, Math.round(on.length * f)) : 0;
    on.slice(keep).forEach((s) => { l[s] = 0; });
  }
  if (type !== 'chorus' && type !== 'drop' && !(song.arr && type === 'verse') && L[K2]) L[K2] = L[K2].map(() => 0); // the second kick is a layer for the big moments (and in a new song the verse too)
  return data;
};
// a break keeps a soft pulse: hats from the core, quiet, if almost nothing is left
E.breakPulse = function (song, data, core) {
  const L = data.lanes, N = L[0].length, hits = [HH, OH, PC].reduce((a, li) => a + (L[li] ? L[li].filter(Boolean).length : 0), 0);
  if (hits >= 4) return data;
  const src = [HH, OH].map((li) => core.lanes[li]).find((l) => l && l.filter(Boolean).length >= 4);
  // just the offbeats (4 per bar), soft: a pulse, not a groove
  for (let s = 2; s < N; s += 4) { const v = src && src[s] ? src[s] : 70; if (!L[HH][s] && !L[OH][s]) L[HH][s] = clamp(Math.round(v * 0.6), 28, 56); }
  return data;
};
// the dice for the beat: you asked for a beat, so an intro, break or outro gets a real one (calmer than the chorus), never just hats
E.diceBeat = function (song, core, type, seed) {
  if (type !== 'intro' && type !== 'break' && type !== 'outro') return E.typeBeatFromCore(song, core, type, seed);
  const r = rng(hash(seed, 'dice', type)), N = core.lanes[0].length;
  const four = E.FOUR && E.FOUR.includes(song.genre);
  const electro = four || song.genre === 'breakbeat';
  const recipe = type === 'break' ? pickW(r, electro ? { break: 1, kick: 1, hats: 1 } : { break: 2, kick: 1 }) : pickW(r, electro ? { solo: 1, kick: 1, hats: 1 } : { solo: 3, break: 2, toms: 1 }); // electronic music may open with hats alone: an equal chance, not the only one
  const lanes = recipe === 'hats' ? core.lanes.map((l, li) => (li === HH || li === OH || li === PC ? l.slice() : l.map(() => 0))) : E.introLanes(song, core.lanes, recipe, 1, 2, N, r) || core.lanes.map((l) => l.slice());
  const data = { lanes }; E.shapeDensity(song, data, type);
  if (type === 'break' && lanes[SN]) lanes[SN] = lanes[SN].map((v, s) => (v >= 90 && s !== Math.round(N * 3 / 4) ? 0 : v)); // a break keeps one backbeat: the snare on four
  return data;
};
E.typeBeatFromCore = function (song, core, type, seed) {
  const r = rng(seed);
  if (song.genre === 'divine' && ['verse', 'intro', 'break', 'outro'].includes(type) && core.lanes[0].length === 16) { const p = core.lanes.map((l) => new Array(l.length).fill(0)); E.beatFor(song, 'divine', p, rng(hash(seed, 'calm')), 'verse'); core = { lanes: p }; } // the calm face: a broken beat pulled towards house
  const mask = (BEAT_MASK[type][song.genre] || BEAT_MASK[type].def);
  const out = core.lanes.map((l, i) => mask.includes(i) ? l.slice() : new Array(l.length).fill(0));
  // no open hats allowed here and no closed ones left: the open hats come in as closed hats, so the pulse stays
  if (!mask.includes(OH) && mask.includes(HH) && out[HH].filter(Boolean).length < 4 && core.lanes[OH].some(Boolean)) out[HH] = out[HH].map((v, s) => v || (core.lanes[OH][s] ? Math.round(core.lanes[OH][s] * 0.85) : 0));
  if (type === 'chorus' || type === 'drop') { const N = out[HH].length; for (let s = 1; s < N; s += 2) if (!out[HH][s] && r.chance(0.35) && song.genre !== 'blues') out[HH][s] = 38 + r.int(14); }
  if (type === 'break') for (let s = 0; s < out[HH].length; s++) if (out[HH][s] && s % 4) out[HH][s] = 0;
  if (song.arr && type === 'break' && !out.some((l) => l.some(Boolean))) for (let s = 2; s < out[HH].length; s += 4) out[HH][s] = 52; // a break never goes fully silent: a soft pulse on the offbeats
  return { lanes: out };
};

/* ---------- pad generation: long soft chord tones under everything ---------- */
E.genPad = function (song, type, ctx, seed) {
  const r = rng(seed), N = E.meter(song).steps, L = song.L, e = E.TYPES[type].energy;
  const chords = ctx.chords ? ctx.chords.bars : [];
  const style = type === 'chorus' || type === 'drop' ? r.pick(['hold', 'pulse', 'hold', 'late', 'halfbar']) : r.pick(['hold', 'hold', 'swell', 'breath', 'late']);
  const open = r.chance(0.4), color = song.genre !== 'blues' && r.chance(0.35);
  const notes = []; let prev = null, prevC = null, held = [];
  for (let b = 0; b < L; b++) {
    const c = chords[b]; if (!c || style === 'breath' && b % 4 === 2) { prev = null; prevC = null; held = []; continue; } // breath: the pad rests a bar and comes back
    const same = prevC && prevC.root === c.root && prevC.q === c.q;
    if (same && style !== 'pulse' && style !== 'halfbar') { for (const n of held) n.d += N; prevC = c; continue; } // the same chord rings on
    let v = E.voice(c, prev, 55, 76).slice();
    if (open && v.length >= 3 && v[1] - 12 >= 48) v[1] -= 12;
    if (color) { let p9 = (c.root + 2) % 12; let q = 74; while (q % 12 !== p9) q--; if (!v.includes(q) && q > v[v.length - 1] - 1) v.push(q); }
    const vel = clamp(Math.round(56 + e * 18 + r.int(6)), 40, 90);
    held = [];
    if (style === 'pulse') for (const k of [0, N / 2]) for (const p of v) { const n = { s: b * N + k, d: N / 2, p, v: k ? vel - 6 : vel }; notes.push(n); }
    else if (style === 'late') for (const p of v) { const n = { s: b * N + N / 4, d: N - N / 4, p, v: vel - 2 }; notes.push(n); held.push(n); }
    else if (style === 'halfbar') for (const p of v) notes.push({ s: b * N, d: N / 2, p, v: vel + 2 });
    else for (const p of v) { const n = { s: b * N, d: N, p, v: style === 'swell' ? vel - 8 : vel }; notes.push(n); held.push(n); }
    prev = v; prevC = c;
  }
  return { notes: notes.sort((a, b) => a.s - b.s || a.p - b.p) };
};
// the machine's generator for each part made of notes
// the middle: in the busy genres small chord stabs fill the gaps, one figure per song
E.chordRhythm = function (song, c, prev, r, type, first) {
  const out = E.chordRhythm0(song, c, prev, r, type, first);
  if (!song.arr || !out.length || type === 'intro' || type === 'break' || type === 'outro' || type === 'fill' || E.meter(song).steps !== 16) return out;
  const mr = rng(hash(song.seed, 'mid', song.genre)); if (!(mr() < ((E.PROFILE[song.genre] || {}).mid || 0))) return out;
  const fig = mr.pick([[3, 11], [7, 15], [3, 7, 11, 15], [6, 14], [1, 9], [10, 13]]), big = type === 'chorus' || type === 'drop';
  const t0 = Math.min(...out.map((n) => n.t)), top = out.filter((n) => n.t === t0).map((n) => n.p).sort((a, b) => a - b).slice(-2);
  (big ? fig : fig.slice(0, 1)).forEach((s) => { const t = s * E.STEP; if (out.some((n) => Math.abs(n.t - t) < E.STEP)) return; top.forEach((p) => out.push({ t, d: Math.round(E.STEP * 0.8), p, v: 58 + r.int(8) })); });
  return out.sort((a, b) => a.t - b.t);
};
E.genNotes = (part, song, type, ctx, seed) => (part === 'bass' ? E.genBass : part === 'pad' ? E.genPad : part === 'answer' ? E.genAnswer : E.genMelody)(song, type, ctx, seed);

/* ---------- bass generation ---------- */
function pitchNear(pc, centre) { let best = 0, bd = 99; for (let p = centre - 12; p <= centre + 12; p++) if (((p % 12) + 12) % 12 === pc && Math.abs(p - centre) < bd) { bd = Math.abs(p - centre); best = p; } return best; }
E.genBass = function (song, type, ctx, seed) {
  const r = rng(seed);
  const m = E.meter(song), N = m.steps, L = song.L;
  const chords = ctx.chords; const notes = [];
  const style = E.bassStyleOf(song, type);
  const kick = ctx.beat ? ctx.beat.lanes[K] : null;
  const centre = 38;
  for (let b = 0; b < L; b++) {
    const c = chords.bars[b] || chords.bars[0] || { root: song.key.root, q: 'm' };
    const nc = chords.bars[(b + 1) % L] || c;
    const root = pitchNear(c.root, centre), fifth = root + 7 > 50 ? root - 5 : root + 7, oct = root + 12 <= 52 ? root + 12 : root - 12;
    const add = (s, d, p, v) => { if (s < N) notes.push({ s: b * N + s, d: Math.max(1, Math.min(d, N - s)), p, v }); };
    if (type === 'break' && E.MYST[song.genre] && E.pedalOf(song)) { add(0, N, pitchNear(song.key.root, centre), 78); continue; } // the pedal: one low tone while the chords move above it
    if (E.BASS_STYLES[style]) E.BASS_STYLES[style]({ add, root, oct, fifth, c, nc, b, r, N, song, type });
    else if (style === 'offbeat') {
      for (let s = 2; s < N; s += 4) add(s, 2, r.chance(0.15) ? oct : root, 96 + r.int(10));
      if (r.chance(0.4)) add(N - 1, 1, fifth, 80);
    } else if (style === 'long' || style === 'kick') {
      let hits = [];
      if (kick) for (let s = 0; s < N; s++) if (kick[s] >= 70) hits.push(s);
      if (!hits.length) hits = style === 'long' ? [0, 10] : [0, 7, 10];
      if (!hits.includes(0)) hits.unshift(0);
      hits.forEach((s, i) => {
        const nx = i + 1 < hits.length ? hits[i + 1] : N;
        let p = root;
        if (i > 0 && style === 'kick' && r.chance(0.35)) p = r.chance(0.5) ? oct : fifth;
        if (i === hits.length - 1 && nc.root !== c.root && r.chance(0.5) && nx - s > 2) { add(s, nx - s - 2, p, 98); const ap = pitchNear(nc.root, centre); add(nx - 2, 2, ap + (ap > p ? -2 : 2), 84); return; }
        add(s, Math.max(1, nx - s - (style === 'kick' ? 1 : 0)), p, i === 0 ? 108 : 96);
      });
    } else if (style === 'drive') {
      for (let s = 0; s < N; s += 2) add(s, 2, (s === 6 || s === 14) && r.chance(0.4) ? oct : root, s % 4 === 0 ? 104 : 88);
    } else { // walk, quarter notes
      const sc = E.scalePcs(song.key).concat([(song.key.root + 3) % 12]);
      const pcs = E.chordPcs(c);
      const beats = m.beatSteps;
      beats.forEach((s, i) => {
        let p;
        if (i === 0) p = root;
        else if (i === beats.length - 1) { const tgt = pitchNear(nc.root, root); p = tgt + (r.chance(0.5) ? -1 : 1); }
        else { const pc = pcs[Math.min(i, pcs.length - 1)]; p = pitchNear(pc, root + 4); if (!sc.includes(pc) && !pcs.includes(pc)) p = root + 7; }
        add(s, (beats[i + 1] || N) - s, clamp(p, 28, 55), i === 0 ? 102 : 88);
      });
    }
  }
  if (song.genre === 'divine') { notes.sort((x, y) => x.s - y.s); notes.forEach((n, k) => { let nx = L * N; for (let j = k + 1; j < notes.length; j++) if (notes[j].s > n.s) { nx = notes[j].s; break; } const gap = nx - (n.s + n.d); if (gap >= 2) n.d += Math.round((gap - 1) * 0.6); }); } // Divine Monday: a long note can come anywhere the groove leaves room
  return { notes: notes.map((n) => ({ s: n.s, d: n.d, p: clamp(n.p, 28, 55), v: n.v })) };
};

/* ---------- melody generation ---------- */
function melodyScale(song) {
  const g = E.GENRES[song.genre];
  const key = song.key;
  if (g.melScale === 'penta') return key.scale === 'major' ? [0, 2, 4, 7, 9].map((x) => (x + key.root) % 12) : [0, 3, 5, 7, 10].map((x) => (x + key.root) % 12);
  if (g.melScale === 'blues') return [0, 3, 4, 5, 7, 9, 10].map((x) => (x + key.root) % 12);
  return E.scalePcs(key);
}
E.melodyScale = melodyScale;
function scalePitches(pcs, lo, hi) { const out = []; for (let p = lo; p <= hi; p++) if (pcs.includes(((p % 12) + 12) % 12)) out.push(p); return out; }
function nearestIdx(arr, p) { let bi = 0, bd = 999; arr.forEach((x, i) => { const d = Math.abs(x - p); if (d < bd) { bd = d; bi = i; } }); return bi; }
function motifRhythm(song, r, density, lenAvg) {
  const N = E.meter(song).steps; const m = E.meter(song);
  const rh = []; let s = r.chance(0.3) ? (r.chance(0.5) ? 2 : 1) : 0;
  while (s < N) {
    const strong = m.beatSteps.includes(s);
    if (r() < density + (strong ? 0.2 : -0.1)) {
      let d = Math.max(1, Math.round(lenAvg * (0.5 + r()) ));
      if (d > 2 && d % 2) d++;
      d = Math.min(d, N - s);
      rh.push({ s, d }); s += d + (r.chance(1 - density) ? (r.chance(0.5) ? 2 : 1) : 0);
    } else s += r.chance(0.5) ? 2 : 1;
  }
  if (!rh.length) rh.push({ s: 0, d: Math.min(4, N) });
  return rh;
}
/* ---------- melody recipes: a composer has many ways to invent a tune, so every song picks its own ---------- */
// each recipe gives the moves of a line in scale steps; START says where in the range the line begins
E.RECIPES = ['walk', 'gap', 'arp', 'run', 'rock', 'rep', 'cell', 'pedal', 'fall', 'climb', 'call', 'zig', 'float'];
E.RECIPE_START = { walk: 0, gap: -3, arp: -4, run: -4, rock: 0, rep: 1, cell: -2, pedal: 0, fall: 4, climb: -3, call: -2, zig: -1, float: 0 };
E.recipeOf = function (song, type) {
  const ban = new Set(song.recipeBan || []), all = E.RECIPES.filter((k) => !ban.has(k)), pool = all.length >= 3 ? all : E.RECIPES;
  const main = pool[hash(song.seed || 0, song.genre, 'recipe') % pool.length];
  if (type === 'chorus' || type === 'drop' || type === 'build') return main;
  const rest = pool.filter((k) => k !== main); return rest[hash(song.seed || 0, type, 'recipe2') % rest.length];
};
E.recipeSteps = function (kind, n, r) {
  const out = [], sgn = r.chance(0.5) ? 1 : -1;
  for (let i = 0; i < n; i++) { let st;
    switch (kind) {
      case 'gap': st = i === 0 ? 0 : i === 1 ? (r.chance(0.5) ? 4 : 3) : -1; break;
      case 'arp': st = i === 0 ? 0 : i <= 3 ? 2 : -1; break;
      case 'run': st = i === 0 ? 0 : i < n / 2 + 1 ? 1 : -1; break;
      case 'rock': st = i === 0 ? 0 : i % 2 ? 1 : -1; break;
      case 'rep': st = [0, 0, 1, 0, -1, 0, 0, -2][i % 8]; break;
      case 'cell': st = i === 0 ? 0 : (i % 2 ? 2 : -1) * sgn; break;
      case 'pedal': st = i === 0 ? 0 : (i % 2 ? 1 : -1) * (2 + Math.floor(i / 2)); break;
      case 'fall': st = i === 0 ? 0 : r.chance(0.75) ? -1 : r.chance(0.5) ? -2 : 1; break;
      case 'climb': st = i === 0 ? 0 : [1, 1, -1, 2][i % 4]; break;
      case 'call': st = i === 0 ? 0 : i < n / 2 ? (r.chance(0.7) ? 1 : 2) : (r.chance(0.7) ? -1 : -2); break;
      case 'zig': st = i === 0 ? 0 : i % 2 ? 3 : -2; break;
      case 'float': st = i === 0 ? 0 : r.chance(0.5) ? 1 : -1; break;
      default: st = r.chance(0.65) ? (r.chance(0.5) ? 1 : -1) : (r.chance(0.5) ? 2 : -2) * (r.chance(0.2) ? 2 : 1);
    }
    out.push(st); }
  return out;
};
E.FORMS4 = [['A', 'A', 'A', 'B'], ['A', 'B', 'A', 'C'], ['A', 'A', 'B', 'C'], ['A', 'B', 'C', 'A'], ['A', 'B', 'B', 'A'], ['A', 'B', 'A', 'B'], ['A', 'A', 'B', 'A']];
E.genMelody = function (song, type, ctx, seed) {
  const r = rng(seed);
  const g = E.GENRES[song.genre];
  const m = E.meter(song), N = m.steps, L = song.L;
  if (g.melStyle === 'acid') { // a second 303 line, higher up, answering the bass
    const out = [], [alo, ahi] = g.mel.range;
    for (let b = 0; b < L; b++) { const c = ctx.chords && ctx.chords.bars[b] || { root: song.key.root }; let rp = alo; while (((rp % 12) + 12) % 12 !== c.root) rp++; E.acidBar(song, b + 7, rp, 0.45 + E.TYPES[type].energy * 0.15, 'acidmel').forEach((n) => { if (n.p <= ahi + 12) out.push({ s: b * N + n.s, d: n.d, p: n.p, v: n.v }); }); }
    return { notes: dedupeMono(out) };
  }
  if (E.hypnoOf(song)) return E.genHypno(song, type, ctx, seed);
  if (E.hookOf(song)) return E.genHook(song, type, ctx, seed);
  if (E.singOf(song)) return E.genSing(song, type, ctx, seed);
  const energy = E.TYPES[type].energy;
  const density = clamp(g.mel.density * (0.65 + energy * 0.55), 0.15, 0.9);
  const pcs = melodyScale(song);
  const [lo, hi] = g.mel.range;
  const pool = scalePitches(pcs, lo, hi);
  const chords = ctx.chords;
  const motifLen = L === 12 ? 2 : (r.chance(0.5) ? 1 : 2);
  // build motif (rhythm + contour as scale steps)
  const mot = [];
  for (let b = 0; b < motifLen; b++) motifRhythm(song, r, density, g.mel.len).forEach((x) => mot.push({ s: x.s + b * N, d: x.d }));
  const recipe = song.arr ? E.recipeOf(song, type) : 'walk';
  if (recipe === 'float' && mot.length > 3) { const kept = mot.filter((_, i) => i % 2 === 0); kept.forEach((x, i) => { const nx = i + 1 < kept.length ? kept[i + 1].s : motifLen * N; x.d = Math.max(x.d, Math.min(8, nx - x.s - 1)); }); mot.length = 0; kept.forEach((x) => mot.push(x)); }
  // anchor the phrase: a note on the first beat gives the line a clear start
  if (!mot.some((x) => x.s === 0) && mot.length) { const first = mot[0].s; mot.unshift({ s: 0, d: Math.max(1, Math.min(2, first)) }); }
  let idx = clamp(nearestIdx(pool, (lo + hi) / 2 + r.int(5) - 2) + (E.RECIPE_START[recipe] || 0), 1, pool.length - 2);
  const contour = E.recipeSteps(recipe, mot.length, r);
  const notes = [];
  const form = L === 12 ? ['A', 'A', 'B', 'B', 'A', 'A'] : song.arr ? E.FORMS4[hash(song.seed || 0, type, 'form') % E.FORMS4.length] : (type === 'chorus' ? ['A', 'A', 'A', 'B'] : ['A', 'B', 'A', 'C']);
  const reps = Math.ceil(L / motifLen);
  for (let rep = 0; rep < reps; rep++) {
    const tag = form[rep % form.length];
    let pi = idx + (tag === 'B' ? 2 : tag === 'C' ? -1 : 0);
    mot.forEach((x, i) => {
      const s = rep * motifLen * N + x.s;
      if (s >= L * N) return;
      if (tag !== 'A' && i >= mot.length - 2 && r.chance(0.6)) pi += r.chance(0.5) ? 1 : -1;
      pi += contour[i] * (tag === 'C' ? -1 : 1);
      if (pi < 0) pi = 1; if (pi >= pool.length) pi = pool.length - 2;
      let p = pool[clamp(pi, 0, pool.length - 1)];
      const bar = Math.floor(s / N), inb = s % N;
      const c = chords && chords.bars[bar % L];
      if (c && (m.beatSteps.includes(inb) || x.d >= 4)) {
        const cp = E.chordPcs(c);
        if (!cp.includes(((p % 12) + 12) % 12)) { let best = p, bd = 9; for (let q = p - 4; q <= p + 4; q++) if (cp.includes(((q % 12) + 12) % 12) && Math.abs(q - p) < bd && q >= lo && q <= hi) { bd = Math.abs(q - p); best = q; } p = best; pi = nearestIdx(pool, p); }
      }
      const v = clamp(Math.round(78 + (m.beatSteps.includes(inb) ? 14 : 0) + energy * 10 + r.int(10) - 5), 40, 124);
      notes.push({ s, d: Math.min(x.d, L * N - s), p, v });
    });
  }
  if (L === 4 && notes.length) { const br = rng(hash(seed, 'breathe')); if (br.chance(0.35)) { const rest = br.chance(0.5) ? [3] : [1, 3]; for (let k = notes.length - 1; k >= 0; k--) if (rest.includes(Math.floor(notes[k].s / N) % 4) && notes[k].s % N > 0) notes.splice(k, 1); } } // breathing room: a bar that rests
  // a note before a rest rings on, like a singer holding the end of a line: most in the lyrical genres, little in the tight ones
  const SUS = { songwriter: 0.9, divine: 0.9, dubtechno: 1, ambient: 1, chillout: 0.9, minimal: 0.3, club: 0.4, triphop: 1, dnb: 1, dub: 1, trance: 0.9, synthwave: 0.9, blues: 0.8, newwave: 0.6, house: 0.6, hiphop: 0.6, punk: 0.6, free: 0.6, techno: 0.5, eurodance: 0.5, garage: 0.4, breakbeat: 0.4, funk: 0.3, ebm: 0.3 }[song.genre];
  if (SUS) {
    notes.sort((a, b) => a.s - b.s);
    notes.forEach((n, k) => {
      let nx = L * N; for (let j = k + 1; j < notes.length; j++) if (notes[j].s > n.s) { nx = notes[j].s; break; }
      const gap = nx - (n.s + n.d); if (gap < 2) return;
      const end = gap >= 4 || Math.floor(nx / N) !== Math.floor(n.s / N); // the end of a phrase or of a bar
      const add = Math.min(12, Math.round((gap - 1) * SUS * (end ? 1 : 0.5)));
      if (add > 0) { n.d0 = n.d; n.d += add; }
    });
  }
  // end of loop resolves to a chord tone (root preferred) in chorus
  if (notes.length) {
    const last = notes[notes.length - 1];
    const c = chords && chords.bars[Math.floor(last.s / N) % L];
    if (c && type === 'chorus') last.p = pitchNear(c.root, last.p);
  }
  return { notes: dedupeMono(E.flow(song, 'melody', notes)) };
};
// a line that flows: inside a phrase a note rings until the next one; the rests between phrases stay. The tight genres keep some bite
E.FLOW = { funk: 0.7, acid: 0.6, ebm: 0.65, punk: 0.75, minimal: 0.65, techno: 0.85, breakbeat: 0.85, eurodance: 0.9, house: 0.9, club: 0.85, garage: 0.85 };
E.flow = function (song, part, notes) {
  if (!song.arr || E.GENRES[song.genre].melStyle === 'acid' || !notes || notes.length < 2) return notes;
  const amt = E.streamK(song) >= 0.8 ? 1 : E.FLOW[song.genre] != null ? E.FLOW[song.genre] : 0.97, maxGap = E.streamK(song) >= 0.8 ? 8 : part === 'answer' ? 2 : 4;
  const ns = notes.slice().sort((a, b) => a.s - b.s);
  ns.forEach((n, k) => {
    let nx = null; for (let j = k + 1; j < ns.length; j++) if (ns[j].s > n.s) { nx = ns[j]; break; }
    if (!nx) return; const ioi = nx.s - n.s, gap = ioi - n.d; if (gap <= 0 || gap > maxGap) return;
    const target = nx.p === n.p ? Math.floor(ioi * Math.min(amt, 0.9)) : amt >= 0.95 ? ioi : Math.floor(ioi * amt);
    if (target > n.d) { if (n.d0 == null) n.d0 = n.d; n.d = target; }
  });
  return ns;
};
// full stops where they fit: one or two per song, only into a bigger section
E.stopSlots = function (song) {
  const S = song.sections, c = [];
  S.forEach((x, i) => { const nx = S[i + 1]; if (nx && x.type !== 'fill' && nx.type !== 'fill' && x.bars >= 2 && E.TYPES[nx.type].energy > E.TYPES[x.type].energy + 0.05) c.push(i); });
  const r = rng(hash(song.seed, 'stopslots')); for (let i = c.length - 1; i > 0; i--) { const j = r.int(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  return c.slice(0, 1 + (r.chance(0.35) ? 1 : 0));
};
E.stoptimeSlot = function (song) {
  const c = []; song.sections.forEach((x, i) => { if ((x.type === 'verse' || x.type === 'chorus') && x.bars >= 8) c.push(i); });
  return c.length ? c[rng(hash(song.seed, 'stoptimeslot')).int(c.length)] : -1;
};
// a hook: one theme for the whole song, built on the chords. A rhythm cell, a contour over the chord tones, voice leading from bar to bar,
// A A' A B: the second and fourth bar answer, the phrase ends on the root. In a breakdown the same theme plays slow and big
E.HOOK_P = { trance: 1, eurodance: 0.7, synthwave: 0.35, house: 0.3, divine: 0.3, club: 0.3, techno: 0.2, garage: 0.2, newwave: 0.2 };
E.hookOf = (song) => !!song.arr && E.meter(song).steps === 16 && song.L === 4 && rng(hash(song.seed, 'hook', song.genre))() < (E.HOOK_P[song.genre] || 0);
E.genHook = function (song, type, ctx, seed) {
  const g = E.GENRES[song.genre], N = 16, L = song.L, [lo, hi] = g.mel.range, chords = ctx.chords, energy = E.TYPES[type].energy;
  const R = rng(hash(song.seed, 'hooktheme'));
  const cell = []; for (let tries = 0; tries < 8 && cell.length < 4; tries++) { cell.length = 0; let x = 0; while (x < 16) { cell.push(x); x += R.pick([2, 2, 3, 3, 3, 4, 1, 2]); } } // the rhythm: groups of 2, 3 and 4 sixteenths, every song its own
  const shape = []; { let rr = R.pick([-1, 0, 1, 2]); for (let k = 0; k < cell.length; k++) { shape.push(rr); rr = clamp(rr + R.pick([-1, -1, 1, 1, 0, 2, -2]), -2, 3); } } // the line: a walk over the chord tones
  const scaleP = melodyScale(song), pass = rng(hash(song.seed, 'hookpass'));
  const slow = type === 'break' || type === 'intro' || type === 'outro', centre = (lo + hi) / 2 + 2;
  const notes = []; let prev = null;
  for (let b = 0; b < L; b++) {
    const c = chords && chords.bars[b] || { root: song.key.root, q: song.key.scale === 'major' ? 'M' : 'm' };
    const pcs = E.chordPcs(c), tones = []; for (let p = lo; p <= hi + 5; p++) if (pcs.includes(((p % 12) + 12) % 12)) tones.push(p);
    if (!tones.length) continue;
    const ai = nearestIdx(tones, prev != null ? prev : centre), last = b === L - 1, answer = b % 2 === 1;
    let cl = cell.slice(); if (answer) { cl = cl.filter((s) => s < 7); if (!cl.length) cl = [0]; } // bars 2 and 4 hold after their first half: the answer replies in the room that leaves
    if (slow) cl = cl.filter((s, k) => k % 2 === 0);
    cl.forEach((s, k) => {
      let role = shape[k % shape.length]; if (answer && k >= cl.length - 2) role += 1;
      let p = tones[clamp(ai + role, 0, tones.length - 1)];
      if (last && k === cl.length - 1) p = E.MYST[song.genre] ? pitchNear((c.root + (pass.chance(0.5) ? 7 : 2)) % 12, tones[ai]) : pitchNear(c.root, tones[ai]); // the end of the phrase: on the root, or open on the fifth or the ninth
      else if (s % 4 && pass.chance(0.25)) { const dir = pass.chance(0.5) ? 1 : -1; for (let q = p + dir; Math.abs(q - p) <= 2; q += dir) if (scaleP.includes(((q % 12) + 12) % 12)) { p = q; break; } } // a passing note between the chord tones
      const nx = k + 1 < cl.length ? cl[k + 1] : N;
      notes.push({ s: b * N + s, d: answer && k === cl.length - 1 ? Math.max(2, 8 - s) : Math.max(1, nx - s), p: clamp(p, lo - 2, hi + 5), v: clamp(Math.round(92 + (s === 0 ? 10 : s % 4 ? 4 : 0) + energy * 10 - (slow ? 12 : 0)), 50, 124) });
    });
    prev = tones[ai];
  }
  return { notes: dedupeMono(E.flow(song, 'melody', notes)) };
};
// every New is new: a song's fingerprint (the start of its melody and its chords, relative to the key) is kept for the last 30 songs
// made in this browser; a new song that sounds like one of them is rolled again
E.fingerprint = function (song) {
  const S = song.sections; let si = S.findIndex((x) => x.type === 'chorus' || x.type === 'drop'); if (si < 0) si = S.findIndex((x) => x.type === 'verse'); if (si < 0) si = 0;
  const BT = E.barTicks(song), b0 = S.slice(0, si).reduce((a, x) => a + x.bars, 0) * BT, b1 = b0 + Math.min(4, S[si].bars) * BT, rel = (p) => (((p - song.key.root) % 12) + 12) % 12;
  const mel = E.renderSong(song, 'melody', { polished: true }).filter((n) => n.t >= b0 && n.t < b1).sort((a, b) => a.t - b.t).slice(0, 16).map((n) => rel(n.p) + ':' + Math.round(((n.t - b0) % BT) / E.STEP));
  const ch = []; E.renderSong(song, 'chords', { polished: true }).forEach((n) => { if (n.t < b0 || n.t >= b1) return; const b = Math.floor((n.t - b0) / BT); ch[b] = ch[b] == null ? n.p : Math.min(ch[b], n.p); });
  return { g: song.genre, mel, ch: ch.map((p) => (p == null ? '-' : rel(p))).join(',') };
};
E.fpSimilar = function (a, b) {
  if (!a || !b || a.g !== b.g) return false;
  const n = Math.max(a.mel.length, b.mel.length); if (!n) return a.ch === b.ch && !!a.ch;
  let same = 0; for (let i = 0; i < n; i++) if (a.mel[i] && a.mel[i] === b.mel[i]) same++;
  const o = same / n; return o >= 0.6 || a.ch === b.ch && o >= 0.35;
};
E.freshSong = function (genre, opts) {
  let recent = []; try { recent = JSON.parse(localStorage.getItem(E.recentKey()) || '[]') || []; } catch (e) { recent = []; }
  let pick = null;
  for (let k = 0; k < 12; k++) {
    const sg = E.newSong(genre, opts); let fp = null;
    try { fp = E.fingerprint(sg); } catch (e) { return sg; }
    if (!pick) pick = { sg, fp };
    if (!recent.some((r) => E.fpSimilar(r, fp))) { pick = { sg, fp }; break; }
  }
  recent.push(pick.fp); recent = recent.slice(-30);
  try { localStorage.setItem(E.recentKey(), JSON.stringify(recent)); } catch (e) {}
  return pick.sg;
};
// mystery and hypnosis, for the genres that live on it (trance most, the others milder)
E.recentKey = () => (typeof window !== 'undefined' && window.DMM_UJAM ? 'dmmu-recent-songs' : 'dmm-recent-songs'); // each app family remembers its own recent songs
// the groove machine: only the beat, always yours; keep = an existing groove keeps its hits

/* ---------- surprise me: a genre per layer, a feeling and a story ---------- */
E.SONG_FEELS = {
  energetic: { name: 'Energetic', icon: '', scale: null, bpm: 1.05, raw: 0.5 },
  dark: { name: 'Dark', icon: '', scale: 'minor', bpm: 0.98, raw: 0.45 },
  happy: { name: 'Happy', icon: '☀', scale: 'major', bpm: 1.03, raw: 0.4 },
  dreamy: { name: 'Dreamy', icon: '', scale: 'major', bpm: 0.93, raw: 0.3 },
  melancholy: { name: 'Melancholy', icon: '', scale: 'minor', bpm: 0.94, raw: 0.3 },
  hypnotic: { name: 'Hypnotic', icon: '', scale: 'dorian', bpm: 1, raw: 0.25 },
};
E.SONG_STORIES = {
  radio: { name: 'Radio', icon: '', blurb: 'Verse, chorus, about three minutes', secs: [['intro', 1], ['verse', 2], ['chorus', 2], ['verse', 2], ['chorus', 2], ['break', 1], ['chorus', 2], ['outro', 1]] },
  club: { name: 'Club', icon: '', blurb: 'Long intro, build, drop, DJ outro', secs: [['intro', 4], ['build', 2], ['drop', 4], ['break', 4], ['build', 2], ['drop', 4], ['outro', 4]] },
  burner: { name: 'Slow burner', icon: '', blurb: 'Grows little by little to one big peak', secs: [['intro', 2], ['verse', 4], ['build', 2], ['verse', 2], ['build', 2], ['chorus', 4], ['outro', 2]] },
  journey: { name: 'Journey', icon: '', blurb: 'Calm, a peak, and calm again', secs: [['intro', 4], ['verse', 4], ['build', 2], ['drop', 4], ['break', 4], ['chorus', 2], ['outro', 4]] },
};
E.surpriseSong = function (o) {
  o = o || {};
  const beatG = E.GENRES[o.beat] ? o.beat : 'house';
  const song = E.freshSong(beatG, { name: o.name || 'Untitled' });
  const mel = E.GENRES[o.melody] ? o.melody : beatG, acc = E.GENRES[o.acc] ? o.acc : beatG;
  if (mel !== beatG || acc !== beatG) song.mix = { melody: mel, acc };
  const F = E.SONG_FEELS[o.feel];
  if (F) {
    if (F.scale && beatG !== 'blues' && song.key.scale !== F.scale) song.key.scale = F.scale === 'dorian' && song.key.scale === 'major' ? 'mixolydian' : F.scale;
    const g = E.GENRES[beatG];
    if (g.bpm && beatG !== 'divine') song.bpm = clamp(Math.round(song.bpm * F.bpm), g.bpm[0], g.bpm[1]);
    if (F.raw != null) song.raw = F.raw;
  }
  const S = E.SONG_STORIES[o.story];
  if (S && song.L) {
    const U = song.L, half = U === 12;
    song.sections = S.secs.map(([t, k], i) => ({ id: 's' + i + '_' + hash(song.seed, 'story', i, t), type: t, bars: (half ? Math.max(1, Math.round(k / 2)) : k) * U }));
  }
  E.briefIntro(song); E.stretchStory(song); // a story takes its time too
  if (o.keep && o.keep.parts && o.keep.parts.beat) { // your beat stays: same genre, same ideas, your own material
    song.parts.beat = JSON.parse(JSON.stringify(o.keep.parts.beat));
    for (const t of Object.keys(song.mat)) if (o.keep.mat && o.keep.mat[t] && o.keep.mat[t].beat) song.mat[t].beat = JSON.parse(JSON.stringify(o.keep.mat[t].beat));
  }
  return song;
};
E.makeGroove = function (song, keep) {
  song.dgm = true; if (!song.laneFeel) song.laneFeel = E.LANE_FEEL0();
  for (const p of E.PARTS) if (p !== 'beat') song.parts[p].mode = 'off';
  song.parts.beat.mode = 'yours';
  for (const t of E.TYPE_ORDER) { if (!song.mat[t]) song.mat[t] = {}; const m = song.mat[t].beat; if (!keep || !m || m.src !== 'user') song.mat[t].beat = { src: 'user', data: E.emptyMat('beat', song) }; }
  return song;
};
E.MYST = { trance: 1, techno: 0.6, acid: 0.4, dubtechno: 0.5, minimal: 0.6, chillout: 0.4, divine: 0.4 };
E.hypnoOf = (song) => !!song.arr && E.meter(song).steps === 16 && song.L === 4 && rng(hash(song.seed, 'hypno', song.genre))() < ({ trance: 1, techno: 0.5, acid: 0.3, dubtechno: 0.4, minimal: 0.5, chillout: 0.25, divine: 0.25 }[song.genre] || 0);
E.pedalOf = (song) => !!song.arr && rng(hash(song.seed, 'pedal', song.genre))() < (E.MYST[song.genre] || 0) * 0.8;
E.echoOf = (song) => !!song.arr && rng(hash(song.seed, 'echo', song.genre))() < ({ trance: 0.6, techno: 0.4, dubtechno: 0.8, chillout: 0.5, divine: 0.4, dub: 0.6, ambient: 0.5, triphop: 0.4, minimal: 0.3 }[song.genre] || 0);
// the theme: a cycle of 3, 5, 6 or 7 sixteenths. P is the pedal tone on top, M1 to M3 move with the chords, R is a rest
E.hypnoTheme = function (song) {
  const R = rng(hash(song.seed, 'hypnotheme')), C = R.pick([3, 5, 5, 6, 7]), mc = C <= 3 ? 2 : R.pick([2, 3]);
  const rest = []; for (let k = 1; k <= mc; k++) rest.push('M' + k); while (rest.length < C - 1) rest.push(R.pick(['P', 'R', 'M1', 'M2']));
  for (let i = rest.length - 1; i > 0; i--) { const j = R.int(i + 1); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const third = E.scalePcs(song.key).includes((song.key.root + 3) % 12) ? 3 : 4; return { C, cells: ['P'].concat(rest), mc, pedal: R.pick([0, 7, 0, third]) }; // the third of the song's own scale
};
E.hypnoRank = (cell) => (cell === 'P' ? 0 : cell === 'R' ? -1 : +cell.slice(1));
E.genHypno = function (song, type, ctx, seed) {
  const g = E.GENRES[song.genre], N = 16, L = song.L, [lo, hi] = g.mel.range, th = E.hypnoTheme(song), chords = ctx.chords, energy = E.TYPES[type].energy;
  const pedal = pitchNear((song.key.root + th.pedal) % 12, hi - 3), slow = type === 'break' || !E.trainOf(song) && (type === 'intro' || type === 'outro'), notes = [];
  for (let t = 0; t < L * N; t++) {
    const cell = th.cells[t % th.C]; if (cell === 'R') continue;
    if (slow && t % 4) continue; // the breakdown: the same theme, slow and big
    const b = Math.floor(t / N), c = chords && chords.bars[b] || { root: song.key.root, q: 'm' }, pcs = E.chordPcs(c);
    let p = pedal;
    if (cell !== 'P') { const below = []; for (let q = pedal - 1; q >= pedal - 12; q--) if (pcs.includes(((q % 12) + 12) % 12)) below.push(q); const k = +cell.slice(1) - 1; p = below.length ? below[Math.min(k, below.length - 1)] : pedal - 5; }
    notes.push({ s: t, d: slow ? 4 : 1, p, v: clamp(Math.round(84 + (cell === 'P' ? 6 : 0) + (t % 4 === 0 ? 6 : 0) + energy * 10 - (slow ? 6 : 0)), 50, 120) });
  }
  return { notes: dedupeMono(notes) };
};
// the journey without automation: in an intro or build the motif grows note by note, opens from short to long and from soft to bright,
// and jumps an octave in the last two bars; in a big section one note changes every eight bars; a breakdown swells at its end
E.hypnoJourney = function (song, sec, inBar, notes, N) {
  const th = E.hypnoTheme(song), t = sec.type, x = (inBar + 1) / sec.bars, scale = melodyScale(song);
  const rankOf = (n) => E.hypnoRank(th.cells[((((inBar % song.L) * N + Math.round(n.t / E.STEP)) % th.C) + th.C) % th.C]);
  const grow = t === 'intro' || t === 'build' || t === 'prechorus';
  let out = notes;
  if (grow || t === 'outro' && E.trainOf(song)) { const vis = 1 + Math.floor((grow ? x : 1 - x + 1 / sec.bars) * (th.mc + 1)); out = out.filter((n) => rankOf(n) < vis); } // an outro lets the notes go one by one
  const gate = grow ? 0.3 + 0.7 * x : t === 'break' ? 1 : t === 'verse' ? 0.6 : 0.9;
  const vel = t === 'outro' && E.trainOf(song) ? 1 - 0.45 * x : grow ? 0.6 + 0.45 * x : t === 'break' ? 0.7 + 0.35 * Math.max(0, (x - 0.6) / 0.4) : 1;
  const k = t === 'chorus' || t === 'drop' || t === 'verse' ? Math.floor(inBar / 8) : 0, target = k ? ((k - 1) % th.mc) + 1 : -1;
  return out.map((n) => {
    let p = n.p; if (target > 0 && rankOf(n) === target) { for (let q = p + 1; q <= p + 2; q++) if (scale.includes(((q % 12) + 12) % 12)) { p = q; break; } } // one change at a time
    if (grow && sec.bars >= 4 && inBar >= sec.bars - 2 && p + 12 <= 96) p += 12;
    return Object.assign({}, n, { p, d: Math.max(30, Math.round(n.d * gate)), v: clamp(Math.round(n.v * vel), 20, 127) });
  });
};
// a build rises for every lead in these genres: softer at the start, an octave up in the last two bars
E.buildRise = function (song, sec, inBar, notes) {
  const x = (inBar + 1) / sec.bars;
  return notes.map((n) => Object.assign({}, n, { p: sec.bars >= 4 && inBar >= sec.bars - 2 && n.p + 12 <= 96 ? n.p + 12 : n.p, v: clamp(Math.round(n.v * (0.65 + 0.4 * x)), 20, 127) }));
};
// written echoes: the classic dotted eighth, softer each time, only where the line leaves room
E.echoes = function (notes, BT, held) {
  const s = notes.slice().sort((a, b) => a.t - b.t), out = s.slice(), E3 = E.STEP * 3;
  s.forEach((n, i) => {
    if (n.d < E.STEP * 2 || held && n.d > E.STEP * 3) return; const nx = s[i + 1] ? s[i + 1].t : BT;
    if (nx >= n.t + E3 + E.STEP && n.t + E3 < BT) out.push({ t: n.t + E3, d: Math.min(n.d, E.STEP * 2), p: n.p, v: Math.max(20, Math.round(n.v * 0.45)) });
    if (nx >= n.t + 2 * E3 + E.STEP && n.t + 2 * E3 < BT) out.push({ t: n.t + 2 * E3, d: Math.min(n.d, E.STEP * 2), p: n.p, v: Math.max(16, Math.round(n.v * 0.25)) });
  });
  return out.sort((a, b) => a.t - b.t);
};
// the train: one ride through space and time, for trance and its neighbours
E.TRAIN = { trance: 1, techno: 0.6, minimal: 0.6, dubtechno: 0.7, acid: 0.5, club: 0.6, divine: 0.5 };
E.trainOf = (song) => !!song.arr && !!E.TRAIN[song.genre];
// does a part play in a section, by the machine's own plan
E.partIn = function (song, si, part) {
  const sec = song.sections[si]; if (!sec) return false;
  if (!(ACTIVE[sec.type] || {})[part] && !(part === 'melody' && E.hypnoOf(song)) && !(part === 'bass' && sec.type === 'break' && E.trainOf(song))) return false;
  const A = E.arrangeOf(song, si); if (!A) return true;
  if (A.only && !A.only.includes(part)) return false;
  if (part === 'chords' && (A.harm === 'none' || A.harm === 'pad' || A.harm === 'drone')) return false;
  if (part === 'pad' && (A.harm === 'none' || A.harm === 'stabs' || A.harm === 'full' && !A.padToo)) return false;
  if ((part === 'melody' || part === 'answer') && A.lead === 'chords') return false;
  return true;
};
// a part that comes in grows in over the first bars, a part that leaves fades over the last bars: no blocks
E.trainFade = function (song, si, sec, inBar, part, notes) {
  const R = Math.min(4, Math.floor(sec.bars / 2)); if (R < 1) return notes;
  let g = 1;
  if (si > 0 && inBar < R && !E.partIn(song, si - 1, part)) g = Math.min(g, 0.45 + 0.55 * (inBar + 1) / R);
  if (song.sections[si + 1] && inBar >= sec.bars - R && !E.partIn(song, si + 1, part)) g = Math.min(g, 0.45 + 0.55 * (sec.bars - inBar) / R);
  return g >= 1 ? notes : notes.map((n) => Object.assign({}, n, { v: clamp(Math.round(n.v * g), 20, 127) }));
};
// the second voice: long notes on the chord tones, moving as little as it can, the glue between the sections
E.genLongVoice = function (song, type, ctx, seed) {
  const N = E.meter(song).steps, L = song.L, chords = ctx.chords, r = rng(hash(seed, 'longvoice')), notes = []; let prev = 67 + r.int(4);
  for (let b = 0; b < L; b++) {
    const c = chords && chords.bars[b] || { root: song.key.root, q: 'm' }, pcs = E.chordPcs(c);
    let best = prev, bd = 99; for (let p = 60; p <= 76; p++) if (pcs.includes(p % 12) && Math.abs(p - prev) < bd) { bd = Math.abs(p - prev); best = p; }
    if (r.chance(0.25)) { notes.push({ s: b * N, d: N / 2, p: best, v: 66 }); let q = best; for (let p = best + 1; p <= best + 4; p++) if (pcs.includes(p % 12)) { q = p; break; } notes.push({ s: b * N + N / 2, d: N / 2, p: q, v: 62 }); prev = q; }
    else { const last = notes[notes.length - 1]; if (last && last.p === best && last.s + last.d === b * N) last.d += N; else notes.push({ s: b * N, d: N, p: best, v: 64 + r.int(6) }); prev = best; }
  }
  return { notes };
};
// in a drop of trance the second voice sings the hook, slow and long, over the pulse
E.longHook = function (song, type, ctx, seed) {
  const N = 16, L = song.L, src = (E.genHook(song, type, ctx, seed).notes || []).slice().sort((a, b) => a.s - b.s);
  const keep = src.filter((n, i) => n.s % 4 === 0 || n.d >= 3 || i === 0);
  const out = keep.map((n, i) => { const nx = keep[i + 1], end = nx ? nx.s : L * N; let p = n.p; while (p > 79) p -= 12; while (p < 62) p += 12; return { s: n.s, d: Math.max(2, Math.min(end - n.s, N)), p, v: 66 + ((n.s * 5) % 9) }; });
  return { notes: out };
};
// the stream: everything melts into everything and keeps running, like a mountain brook
E.STREAM = { chillout: 1, ambient: 0.9, dubtechno: 0.6, minimal: 0.5 };
E.streamK = (song) => song.arr ? E.STREAM[song.genre] || 0 : 0;
E.streamOf = (song) => E.streamK(song) > 0;
// soft and even: the loud and the soft move toward the middle
E.STREAM_MID = { melody: 74, answer: 64, bass: 80, chords: 64, pad: 60 };
E.streamCalm = function (song, part, notes) {
  const k = E.streamK(song), mid = E.beachOf(song) ? { melody: 70, answer: 60, bass: 70, chords: 56, pad: 56 }[part] : E.STREAM_MID[part]; if (!k || !mid || !Array.isArray(notes)) return notes;
  const cap = Math.round(108 - 20 * k);
  return notes.map((n) => Object.assign({}, n, { v: clamp(Math.round(mid + (n.v - mid) * (1 - 0.6 * k)), 18, cap) }));
};
// long sounds: a chord is held until the next one, the same chord again is not struck again
E.streamChords = function (notes, BT) {
  const ns = notes.slice().sort((a, b) => a.t - b.t), groups = [];
  ns.forEach((n) => { const g = groups[groups.length - 1]; if (g && n.t - g.t < 20) g.ns.push(n); else groups.push({ t: n.t, ns: [n] }); });
  const key = (g) => g.ns.map((n) => n.p).sort((a, b) => a - b).join(',');
  const kept = []; groups.forEach((g) => { const last = kept[kept.length - 1]; if (last && key(last) === key(g)) return; kept.push(g); });
  const out = []; kept.forEach((g, i) => { const end = i + 1 < kept.length ? kept[i + 1].t : BT; g.ns.forEach((n) => out.push(Object.assign({}, n, { d: Math.max(n.d, g.ns.length === 1 ? Math.min(BT - g.t, BT / 2) : 0, end - g.t - 10) }))); });
  return out;
};
// the beach: soft waves roll up the sand and roll all the way out. Never the same wave twice
E.BEACH = { chillout: 1 };
E.beachOf = (song) => !!song.arr && !!E.BEACH[song.genre];
// the bass: one long round note that arrives a little late or right on time, and sometimes, not always, rolls on to a second note
E.beachBass = function (song, chord, next, BT, r) {
  const S = E.STEP, root = pitchNear(chord.root, 38), pcs = E.chordPcs(chord), v = 62 + r.int(12), out = [];
  const t0 = r.chance(0.3) ? Math.round(S * (0.5 + r() * 1.5)) : 0; // the wave arrives when it arrives
  const roll = r();
  if (roll < 0.5) out.push({ t: t0, d: BT - t0 - 20, p: root, v });
  else {
    const at = Math.round(S * (8 + r.int(6)) + (r.chance(0.5) ? S / 2 : 0)), opts = [];
    pcs.forEach((pc) => { if (pc !== chord.root % 12) opts.push(pitchNear(pc, root + 5)); });
    opts.push(root + 12); if (next) opts.push(pitchNear(next.root, root) + (r.chance(0.5) ? -1 : 1)); // a fifth, an octave, a colour of the chord, or a step toward the next
    const p2 = clamp(opts[r.int(opts.length)], 28, 52);
    out.push({ t: t0, d: at - t0 - 15, p: root, v }); out.push({ t: at, d: BT - at - 20, p: p2, v: Math.max(40, v - 8 - r.int(8)) });
  }
  return out;
};
// the chords: one wave, rolled softly from low to high, held until the bar runs out
E.beachChords = function (song, chord, again, BT, r) {
  const S = E.STEP, pcs = E.chordPcs(chord), ps = []; let p = 55; while (!pcs.includes(((p % 12) + 12) % 12)) p++;
  while (ps.length < 4 && p <= 76) { if (pcs.includes(((p % 12) + 12) % 12)) ps.push(p); p++; }
  if (r.chance(0.35)) { const nine = pitchNear((chord.root + 2) % 12, 72); if (!ps.includes(nine) && nine <= 79) ps.push(nine); } // now and then the colour of a ninth
  const use = again && r.chance(0.4) ? ps.slice(-2) : ps; // the same chord again: sometimes only a ripple on top
  const t0 = r.chance(0.35) ? Math.round(S * r()) : 0, step = Math.round(S * (0.12 + r() * 0.3)), base = (again ? 44 : 52) + r.int(10);
  return use.map((q, i) => { const t = t0 + i * step; return { t, d: BT - t - 15, p: q, v: base + i * 2 + r.int(4) }; });
};
// the river: sounds glide in and out of each other, the beat streams, nothing ticks for the sake of ticking
E.LIQUID = { dnb: 1 };
E.liquidK = (song) => song.arr ? E.LIQUID[song.genre] || 0 : 0;
// the bass of the river: repeats melt into one note, big leaps fold back, and every note runs into the next so the synth glides
E.liquidBass = function (notes, BT, k) {
  const S = E.STEP, out = [];
  notes.slice().sort((a, b) => a.t - b.t).forEach((m) => { const n = Object.assign({}, m), prev = out[out.length - 1];
    if (prev) { if (Math.abs(n.p - prev.p) > 7) { const q = n.p + (n.p > prev.p ? -12 : 12); if (q >= 26 && q <= 55) n.p = q; }
      if (n.p === prev.p && n.t - prev.t <= S * (2 + 2 * k)) return; }
    out.push(n); });
  out.forEach((n, i) => { const nx = out[i + 1], end = nx ? nx.t : BT, gap = end - (n.t + n.d); if (gap > -1 && gap <= S * (1 + 4 * k)) n.d = Math.max(30, end - n.t + (nx && k >= 0.8 ? 40 : -10)); });
  return out.map((n) => Object.assign(n, { v: clamp(Math.round(96 + (n.v - 96) * (1 - 0.5 * k)), 40, 124) }));
};
// drum and bass flavours: the seeds a track grows its loop from (see E.dnbBar)
E.DNB_LOOPS = {
  roller: { A: { k: [0, 10], s: [4, 12], g: [] }, B: { k: [0, 10], s: [4, 12], g: [7] }, C: { k: [0, 10], s: [4, 12], g: [14] } },
  amen: { A: { k: [0, 2, 10], s: [4, 12], g: [7] }, B: { k: [0, 2, 10], s: [4, 12], g: [9] }, C: { k: [0, 2, 10, 11], s: [4, 12], g: [7] } },
  halftime: { A: { k: [0, 3], s: [8], g: [14] }, B: { k: [0, 10], s: [8], g: [6, 15] }, C: { k: [0, 3, 13], s: [8], g: [11] } },
  steppers: { A: { k: [0, 6, 10], s: [4, 12], g: [] }, B: { k: [0, 6, 10, 14], s: [4, 12], g: [] }, C: { k: [0, 10, 14], s: [4, 12], g: [7] } }
};
E.dnbOn = (song) => E.liquidK(song) >= 0.8 && E.meter(song).steps === 16;
E.dnbFlavour = (song) => { const r = rng(hash(song.seed, 'dnbflavour')); return pickW(r, { roller: 6, steppers: 2, amen: 1, halftime: 1 }); }; // mostly the rolling two-step; now and then steppers, an amen chop or a half time roller
// drum and bass starts from a loop as a seed (one flavour per track) and lets it grow: every phrase may move the foot, add or drop a ghost,
// drag into the backbeat or borrow one bar from another flavour for colour; now and then it goes home to the seed. The backbeat stays the anchor
E.dnbBar = function (song, si, inBar) {
  const r = rng(hash(song.seed, 'dnbloop')), fl = E.dnbFlavour(song), L = E.DNB_LOOPS[fl], len = r.chance(0.5) ? 2 : 4, cl = (b) => ({ k: b.k.slice(), s: b.s.slice(), g: b.g.slice() });
  const ph = Math.floor(inBar / 8), home = () => ({ A: cl(L.A), B: cl(L.B), C: cl(L.C) }); let st = home();
  for (let p = 1; p <= ph; p++) { const gr = rng(hash(song.seed, 'dnbgrow', si, p)); if (gr.chance(0.18)) { st = home(); continue; } if (!gr.chance(0.75)) continue;
    const key = gr.pick(['A', 'B', 'C']), b = st[key], what = gr.int(4), free = (x) => x > 0 && x < 16 && !b.k.includes(x) && !b.s.includes(x) && !b.g.includes(x);
    if (what === 0) { const mv = b.k.filter((x) => x !== 0); if (mv.length && gr.chance(0.5)) { const x = gr.pick(mv), to = x + gr.pick([-1, 1, 2]); if (free(to)) b.k[b.k.indexOf(x)] = to; } else { const to = gr.pick([6, 7, 11, 13, 14, 15]); if (free(to) && b.k.length < 5) b.k.push(to); } }
    else if (what === 1) { const to = gr.pick([1, 3, 7, 9, 11, 13, 15]); if (free(to)) b.g.push(to); else if (b.g.length) b.g.splice(gr.int(b.g.length), 1); }
    else if (what === 2) { const to = b.s[b.s.length - 1] - 1; if (free(to)) b.g.push(to); }
    else if (fl !== 'halftime') { const others = Object.keys(E.DNB_LOOPS).filter((x) => x !== fl && x !== 'halftime'), o = E.DNB_LOOPS[gr.pick(others)]; st[key] = cl(gr.pick([o.A, o.B, o.C])); } }
  const pr = rng(hash(song.seed, 'dnbphrase', si, ph)), mode = ph === 0 ? 0 : pr.chance(0.5) ? 0 : 2;
  const order = len === 2 ? ['A', mode === 2 ? 'C' : 'B'] : ['A', 'B', 'A', mode === 2 ? 'B' : 'C'];
  const b = st[order[inBar % len]]; return { k: b.k.slice().sort((x, y) => x - y), s: b.s.slice(), g: b.g.slice() };
};
E.dnbLoop = function (song, si, sec, inBar, lanes, N, type) {
  if (!lanes[K] || !lanes[SN] || !lanes[K].some(Boolean) && !lanes[SN].some(Boolean)) return;
  const b = E.dnbBar(song, si, inBar), soft = type === 'break' || type === 'intro' || type === 'outro' ? 0.82 : 1;
  lanes[K] = lanes[K].map((v, s) => b.k.includes(s) ? Math.round((s === 0 ? 118 : 106) * soft) : 0);
  if (lanes[K2]) lanes[K2].fill(0); if (lanes[CP]) lanes[CP].fill(0); if (lanes[PC]) lanes[PC].fill(0);
  lanes[SN] = lanes[SN].map((v, s) => b.s.includes(s) ? Math.round(112 * soft) : b.g.includes(s) && type !== 'break' ? 36 : 0);
  // the drive: in the heavy parts the hats run in eighths, with soft sixteenths in between and an open hat into the next bar; the break and the intro stay liquid
  if (soft === 1 && lanes[HH]) { // the engine of drum and bass: one steady hat figure for the whole song, loud on the offbeat, soft on the beat, the same every bar so it rolls;
    // the open hat only lifts the end of a phrase, it is not a cymbal on every bar
    const big = type === 'drop' || type === 'chorus', style = rng(hash(song.seed, 'dnbhatstyle')).pick(['shuffle', 'shuffle', 'shuffle', 'gallop', 'eighths']), st = big ? (rng(hash(song.seed, 'dnbhatph', si, Math.floor(inBar / 8))).chance(0.35) ? (style === 'eighths' ? 'shuffle' : 'eighths') : style) : 'eighths';
    lanes[HH] = lanes[HH].map((v, s) => (s % 4 === 2 ? 92 : s % 4 === 0 ? 62 : st === 'shuffle' ? 56 : st === 'gallop' && s % 4 === 3 ? 44 : 0));
    }
  if (lanes[OH] && lanes[HH]) { lanes[OH].fill(0); if (inBar % 8 === 7) { lanes[OH][14] = soft === 1 ? 80 : 64; lanes[HH][14] = 0; lanes[HH][15] = 0; } }
  if (soft === 1) E.dnbBreak(song, si, inBar, lanes, type);
};
// the break: drum and bass is a chopped breakbeat, not a hip hop skeleton played fast. Kicks that jump, the backbeat on 2 and 4, ghost snares all around it, a two-bar phrase that keeps changing
E.dnbBreak = function (song, si, inBar, lanes, type) {
  // the loop stays as the loop table made it: kick on the one and the three-and, the backbeat, exactly the kicks the bass locks to. The break only adds its ghost notes,
  // the same ones every time this place in the phrase comes round, and rolls into the next phrase at the end of it
  const b = E.dnbBar(song, si, inBar), r = rng(hash(song.seed, 'dnbghost', si, Math.floor(inBar / 8), inBar % 2));
  const pool = [7, 9, 15, 3, 13, 11].filter((s) => !b.k.includes(s) && !b.s.includes(s) && !lanes[SN][s]);
  const n = (type === 'drop' || type === 'chorus' ? 2 : 1) + r.int(2); for (let i = 0; i < n && pool.length; i++) { const s = pool.splice(r.int(Math.min(3, pool.length)), 1)[0]; lanes[SN][s] = 30 + r.int(14); }
  if (inBar % 8 === 7 && (type === 'drop' || type === 'chorus')) [13, 14, 15].forEach((s, i) => { if (!b.k.includes(s)) lanes[SN][s] = Math.max(lanes[SN][s], 50 + i * 14); }); // a little roll into the next phrase
};
// the bass and the chords of drum and bass start on the kicks of the loop; the bass glides on to the next kick, the chords are short and soft
E.dnbLock = function (song, si, sec, inBar, part, notes, BT, type, chord) {
  const b = E.dnbBar(song, si, inBar), S = E.STEP, ons = b.k.slice().sort((x, y) => x - y).map((s) => s * S);
  const src = notes.slice().sort((x, y) => x.t - y.t); if (!src.length) return notes;
  if (part === 'bass') { // one long sub on the one; a second note on the kick of the three-and only when the harmony moves there
    const at = (t) => { let n = src[0]; for (const x of src) if (x.t <= t + 30) n = x; return n; }, a = at(0), t2 = ons.find((t) => t >= 8 * S && t <= 11 * S), b2 = t2 != null ? at(t2) : null;
    const first = { t: 0, d: BT - 10, p: a.p, v: clamp(Math.max(a.v, 100), 60, 120) };
    const way = type === 'drop' || type === 'chorus' ? E.dnbBassWay(song, si, inBar) : 'sub';
    if (way !== 'sub') { const pat = E.DNB_WALKS[hash(song.seed, 'dnbwalk') % E.DNB_WALKS.length][inBar % 2], base = a.p > 45 ? a.p - 12 : a.p;
      if (way === 'half') return pat.slice(0, 4).map((iv, i) => ({ t: i * 2 * S, d: i === 3 ? 10 * S - 20 : 2 * S - 20, p: base + iv, v: i === 0 ? 112 : i % 2 ? 88 : 98 })); // walks half a bar, then the note hangs
      return pat.map((iv, i) => ({ t: i * 2 * S, d: 2 * S - 20, p: base + iv, v: i === 0 ? 112 : i % 2 ? 84 : 98 })); } // the drops: a bass that walks in eighths under the break
    if (b2 && (b2.p % 12 !== a.p % 12 || type === 'drop' || type === 'chorus')) { first.d = t2 + 40; /* in the drops the sub speaks again on the second kick: it rolls */ return [first, { t: t2, d: BT - t2 - 10, p: b2.p, v: clamp(b2.v, 70, 115) }]; }
    return [first];
  }
  if (inBar % 2 === 1) return []; // the chords: one soft touch every two bars that rings out, the pad carries the rest
  { const ps = chord ? E.voice(chord, null, 55, 72) : src.filter((n) => n.t - src[0].t < 40).map((n) => n.p); return ps.map((p, i) => ({ t: i * 12, d: BT - 20, p, v: 60 + (i % 3) })); }
  const groups = []; src.forEach((n) => { const g = groups[groups.length - 1]; if (g && n.t - g.t < 40) g.ns.push(n); else groups.push({ t: n.t, ns: [n] }); });
  const at = (t) => { let g = groups[0]; for (const x of groups) if (x.t <= t + 30) g = x; return g; }, long = type === 'break' || type === 'intro' || type === 'outro', out = [];
  ons.forEach((t, i) => { const nx = ons[i + 1] != null ? ons[i + 1] : BT, d = long ? nx - t - 10 : Math.min(S * 3, nx - t - 10); at(t).ns.forEach((n) => out.push({ t, d, p: n.p, v: clamp(i === 0 ? 74 : 66, 40, 100) })); });
  return out;
};
// the hihat is the wind, not a metronome: it keeps one shape for a phrase, the shape walks slowly, its loudness rolls like a wave, and now and then it steps out
E.HATWIND = { dnb: 1, breakbeat: 0.7, garage: 0.5, techno: 0.35, trance: 0.3, minimal: 0.4, dubtechno: 0.4, club: 0.35 };
E.hatWind = function (song, si, sec, inBar, lanes, N, type, fillBar) {
  const k = E.HATWIND[song.genre] || 0; if (!k || !song.arr || N !== 16 || !lanes[HH] || !lanes[HH].some(Boolean)) return;
  const lk = E.liquidK(song), ph = Math.floor(inBar / 8), inPh = inBar % 8, pr = (p) => rng(hash(song.seed, 'wind', si, p)), r = pr(ph);
  const len = 3 + r.int(4), wave = 0.5 + 0.5 * Math.sin(r() * 6.28 + 2 * Math.PI * inBar / len), g = 1 - 0.32 * k * wave;
  const lastPh = ph >= Math.floor((sec.bars - 1) / 8), out = sec.bars >= 16 && !fillBar && type !== 'build' && type !== 'intro' && type !== 'outro' && !lastPh;
  if (lk) {
    let sh = type === 'drop' || type === 'chorus' ? 1 : 2; if (E.dnbOn(song)) sh = type === 'drop' || type === 'chorus' ? 0 : type === 'build' || type === 'verse' ? 1 : 2; // drum and bass: running sixteenths in the drops, eighths on the way up, liquid in the calm else for (let p = 1; p <= ph; p++) { const rp = pr(p); if (!rp.chance(0.45)) sh = clamp(sh + (rp.chance(0.5) ? 1 : -1), 0, 2); }
    const keep = (s) => sh === 0 || (sh === 1 ? s % 2 === 0 : s % 4 === 2), base = (s) => s % 4 === 2 ? 74 : s % 2 === 0 ? 58 : 42;
    lanes[HH] = lanes[HH].map((v, s) => keep(s) ? Math.max(16, Math.round(base(s) * g)) : 0);
    if (out && ph > 0 && inPh >= 4 && inPh < 6 && r.chance(0.35 * lk)) lanes[HH].fill(0); // two bars without: the snare and the bass carry
    if (lanes[SN] && !fillBar && type !== 'build' && !E.dnbOn(song)) { const gs = [7, 10, 14, 15][r.int(4)], had = lanes[SN].some((v, s) => v && v < 80 && s !== 4 && s !== 12);
      lanes[SN] = lanes[SN].map((v, s) => s === 4 || s === 12 ? (v ? Math.max(v, Math.round(96 + 14 * lk)) : v) : v >= 80 ? v : s === gs && had ? 34 : 0); }
  } else {
    lanes[HH] = lanes[HH].map((v) => v ? Math.max(14, Math.round(v * g)) : 0);
    if (out && inPh >= 6 && r.chance(0.6 * k)) lanes[HH].fill(0); // the wind drops before the next phrase
  }
  if (lanes[OH]) lanes[OH] = lanes[OH].map((v) => v ? Math.max(16, Math.round(v * (1 - 0.2 * k * wave))) : 0);
};
// chords that should ring: each chord is held until the next one (up to a length per style), no ticking
E.CHORD_HOLD = { triphop: 16, synthwave: 8, songwriter: 6, divine: 3 };
E.holdChords = function (notes, BT, cap) {
  const ns = notes.slice().sort((a, b) => a.t - b.t), groups = [];
  ns.forEach((n) => { const g = groups[groups.length - 1]; if (g && n.t - g.t < 40) g.ns.push(n); else groups.push({ t: n.t, ns: [n] }); });
  const out = []; groups.forEach((g, i) => { const end = i + 1 < groups.length ? groups[i + 1].t : BT; g.ns.forEach((n) => out.push(Object.assign({}, n, { d: Math.max(n.d, Math.min(end - n.t - 10, g.t + cap * E.STEP - n.t)) }))); });
  return out;
};
// how many times this kind of section came before: a chorus or drop that comes back grows
E.occOf = (song, si) => song.sections.slice(0, si).filter((x) => x.type === song.sections[si].type).length;
// a lead that sings: short lines with a long note in them, a bend into it now and then, and rest between the lines for the answer
E.SING_P = { pop: 0.35, rock: 0.25, blues: 0.85, ambient: 0.35, chillout: 0.3, triphop: 0.3, dnb: 0.3, divine: 0.3, dub: 0.25, synthwave: 0.25, trance: 0.2, dubtechno: 0.25, house: 0.15, garage: 0.15, hiphop: 0.15, newwave: 0.15, funk: 0.12, free: 0.15, techno: 0.1, club: 0.1, minimal: 0.08, eurodance: 0.12, punk: 0.1, breakbeat: 0.1, ebm: 0.06, acid: 0, songwriter: 0.65 };
E.singOf = (song) => !!song.arr && rng(hash(song.seed, 'sing', song.genre))() < (E.SING_P[song.genre] || 0);
E.genSing = function (song, type, ctx, seed) {
  const r = rng(hash(seed, 'sing')), g = E.GENRES[song.genre], m = E.meter(song), N = m.steps, L = song.L;
  const pcs = melodyScale(song), [lo, hi] = g.mel.range, pool = scalePitches(pcs, lo, hi), chords = ctx.chords;
  const energy = E.TYPES[type].energy, blue = g.melScale === 'blues';
  const line = () => { // one sung line: a pickup now and then, two to five notes, the last or one in the middle long
    const k = 3 + r.int(energy > 0.6 ? 4 : 3), out = []; let s = r.chance(0.35) ? -(2 + r.int(2)) : 0; // a pickup starts in the bar before
    const longAt = r.chance(0.6) ? k - 1 : 1 + r.int(Math.max(1, k - 1));
    const moves = song.arr ? E.recipeSteps(E.recipeOf(song, type), k + 1, r) : null;
    let step = moves ? moves[1] : r.chance(0.5) ? 2 : 1;
    for (let i = 0; i < k; i++) {
      const isLong = i === longAt, d = isLong ? r.pick([6, 8, 10, 12]) : r.pick([1, 2, 2, 3]);
      out.push({ s, d, iv: i === 0 ? 0 : step, bend: isLong && r.chance(blue ? 0.55 : 0.3), long: isLong });
      s += d + (isLong ? 0 : r.chance(0.25) ? 1 : 0); step = moves ? moves[i + 2] || 0 : r.chance(0.7) ? -1 : r.chance(0.5) ? -2 : 2;
    }
    return out;
  };
  const A = line(), B = line(), notes = [];
  const lines = L === 12 ? [[0, A], [4, A], [8, B]] : L % 4 === 0 ? Array.from({ length: L / 2 }, (_, k) => [k * 2, k % 2 ? (r.chance(0.5) ? A : B) : A]) : [[0, A]];
  let idx = song.arr ? clamp(nearestIdx(pool, (lo + hi) / 2) + (E.RECIPE_START[E.recipeOf(song, type)] || 0) + r.int(3) - 1, 1, pool.length - 2) : nearestIdx(pool, hi - 4 - r.int(4));
  lines.forEach(([bar, ln], li) => {
    let pi = idx + (ln === B ? 2 : 0) - (li % 2 && L !== 12 ? 1 : 0);
    ln.forEach((x) => {
      const s = bar * N + x.s; if (s < 0 || s >= L * N) return;
      pi = clamp(pi + x.iv, 0, pool.length - 1); let p = pool[pi];
      const c = chords && chords.bars[Math.floor(s / N) % L];
      if (c && x.long) { const cp = E.chordPcs(c); if (!cp.includes(((p % 12) + 12) % 12)) { for (const dd of [-1, 1, -2, 2, -3, 3]) if (cp.includes((((p + dd) % 12) + 12) % 12) && p + dd >= lo && p + dd <= hi) { p += dd; break; } } pi = nearestIdx(pool, p); }
      const v = clamp(Math.round(84 + energy * 12 + (x.long ? 8 : 0) + r.int(8) - 4), 50, 124);
      if (x.bend && s >= 1) { const from = blue && pcs.includes(((p - 1) % 12 + 12) % 12) ? p - 1 : p - 2; notes.push({ s: s - 1, d: 1, p: from, v: v - 14 }); }
      notes.push({ s, d: Math.min(x.d, L * N - s), p, v });
    });
  });
  return { notes: dedupeMono(E.flow(song, 'melody', notes.sort((a, b) => a.s - b.s))) };
};
/* ---------- answer melody: replies to the main melody in its rests ---------- */
// it listens to where the melody breathes and answers there with a turn of the last phrase,
// a third or a sixth lower, in the melody's own scale; with no melody it stays silent
E.genAnswer = function (song, type, ctx, seed) {
  if (E.streamK(song) >= 0.8) return E.genLongVoice(song, type, ctx, seed); // the stream: a voice of long notes over the water
  if (E.hypnoOf(song) && E.trainOf(song)) return song.genre === 'trance' && (type === 'drop' || type === 'chorus') ? E.longHook(song, type, ctx, seed) : E.genLongVoice(song, type, ctx, seed); // over the pulse: a voice of long notes, the hook in the drops
  const r = rng(seed), N = E.meter(song).steps, L = song.L, total = N * L;
  const mel = ctx.melodyOut || ctx.melodyUser;
  const sc = melodyScale(song).slice().sort((a, b) => a - b);
  const [lo, hi] = [55, 79];
  const step = (p, k) => { const pc = ((p % 12) + 12) % 12; let i = sc.indexOf(pc); if (i < 0) { let bd = 99; sc.forEach((q, j) => { const d = Math.abs(q - pc); if (d < bd) { bd = d; i = j; } }); } let oct = Math.floor(p / 12); i += k; while (i < 0) { i += sc.length; oct--; } while (i >= sc.length) { i -= sc.length; oct++; } return oct * 12 + sc[i]; };
  const fit = (p) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
  const e = E.TYPES[type].energy, out = [];
  const shift = r.pick([-2, -2, -4, -5]); // a third below, sometimes a sixth
  const mode = r.pick(['echo', 'echo', 'turn', 'rise']);
  if (mel && mel.notes && mel.notes.length) {
    const ns = mel.notes.slice().sort((a, b) => a.s - b.s);
    const busy = new Array(total).fill(false); for (const n of ns) for (let k = n.s; k < Math.min(total, n.s + Math.min(n.d, n.d0 || n.d)); k++) busy[k] = true; // the melody's rests as it phrased them, before its notes rang on
    // the rests: runs of at least three free steps
    const gaps = []; let g0 = -1;
    for (let k = 0; k <= total; k++) { const free = k < total && !busy[k]; if (free && g0 < 0) g0 = k; if (!free && g0 >= 0) { if (k - g0 >= 3) gaps.push([g0, k]); g0 = -1; } }
    for (const [a, b] of gaps) {
      if (r.chance(0.25 - e * 0.15)) continue; // leave some rests open, more in calm sections
      const before = ns.filter((n) => n.s < a).slice(-3); if (!before.length) continue;
      let phrase = before.map((n) => n.p);
      if (mode === 'turn') phrase = phrase.slice().reverse();
      const len = Math.max(1, Math.min(song.genre === 'divine' ? 8 : 4, Math.floor((b - a) / 2))); // Divine Monday answers with long notes too
      let t = a + (r.chance(0.5) ? 1 : 0);
      for (let k = 0; k < phrase.length && t < b - 1; k++) {
        const d = Math.min(len, b - t - 1); if (d < 1) break;
        let p = fit(step(phrase[k], shift + (mode === 'rise' ? k : 0)));
        out.push({ s: t, d, p, v: clamp(Math.round(62 + e * 16 + r.int(8)), 40, 100) });
        t += d + (r.chance(0.3) ? 1 : 0);
      }
    }
  }
  return { notes: E.flow(song, 'answer', out.sort((x, y) => x.s - y.s)) };
};
function dedupeMono(notes) {
  notes.sort((a, b) => a.s - b.s);
  const out = [];
  for (const n of notes) { const prev = out[out.length - 1]; if (prev && prev.s === n.s) continue; if (prev && prev.s + prev.d > n.s) prev.d = n.s - prev.s; out.push(n); }
  return out.filter((n) => n.d > 0);
}

/* ---------- context & material resolution ---------- */
// returns concrete loop material for every part for a section type, honouring leaders
E.resolveType = function (song, type) {
  const out = {}, ctx = {};
  // style mix: each layer may speak another genre (beat, melody with answer, accompaniment with chords, pad and bass); no mix, no change
  const LAYER = { beat: 'beat', melody: 'melody', answer: 'melody', chords: 'acc', pad: 'acc', bass: 'acc' };
  const G = (part) => { const g = song.mix && song.mix[LAYER[part]]; return g && g !== song.genre && E.GENRES[g] ? Object.assign({}, song, { genre: g }) : song; };
  const P = song.parts;
  const autos = {}, quiet = {}; // autos: untouched copies (keep the machine's habits); quiet: copies that do not lead yet
  const userOf = (part) => { if (P[part].mode !== 'yours') return null; const u = E.userSource(song, part, type); if (u && u.auto) { autos[part] = true; if (!u.lead) quiet[part] = true; } return u ? E.deriveUser(song, part, u, type) : null; };
  const mel = userOf('melody'), bas = userOf('bass'), chu = userOf('chords'), bea = userOf('beat');
  ctx.melodyUser = quiet.melody ? null : mel; ctx.bassUser = quiet.bass ? null : bas; // a copy you have not touched yet does not lead
  const seedOf = (part) => hash(P[part].seed, type, song.genre, song.key.root, song.key.scale, song.L, song.meter);
  // chords
  if (P.chords.mode === 'yours' && chu) {
    out.chords = chu;
    // fill empty chord bars with the machine's chord for that bar, marked f: 1
    if (chu && P.chords.repeat !== false && chu.bars.some(Boolean) && chu.bars.some((c) => !c)) {
      // a genre progression, turned so it continues from your first chord
      const gen = E.genChords(G('chords'), type, {}, seedOf('chords')).bars;
      const first = chu.bars.findIndex(Boolean), mine = chu.bars[first];
      let k = gen.findIndex((c) => c && c.root === mine.root); if (k < 0) k = first;
      const at = (b) => gen[((b - first + k) % gen.length + gen.length) % gen.length];
      out.chords = Object.assign({}, chu, { bars: chu.bars.map((c, b) => c || (at(b) ? Object.assign({}, at(b), { f: 1 }) : null)) });
    }
  }
  else if (P.chords.mode !== 'off') out.chords = E.genChords(G('chords'), type, ctx, seedOf('chords'));
  else out.chords = null;
  ctx.chords = out.chords && !E.isEmpty('chords', out.chords) ? out.chords : E.genChords(G('chords'), type, ctx, seedOf('chords'));
  // your bass and melody: empty bars repeat your first bar, along the chords
  const rep = (part, d) => (d && P[part].repeat !== false && !autos[part] ? E.fillBars(song, part, d, ctx.chords) : d); // an untouched copy is complete already
  const basF = rep('bass', bas), melF = rep('melody', mel);
  ctx.bassUser = quiet.bass ? null : basF; ctx.melodyUser = quiet.melody ? null : melF;
  // beat
  if (P.beat.mode === 'yours' && (bea || song.dgm)) out.beat = bea || E.emptyMat('beat', song); // the groove machine: a section you never touched is empty, the machine only suggests
  else if (P.beat.mode !== 'off') { const core = E.genBeat(G('beat'), 'chorus', ctx, hash(P.beat.seed, song.genre, song.meter, basF && !quiet.bass ? JSON.stringify(basF.notes.map((n) => n.s)) : '')); out.beat = E.typeBeatFromCore(G('beat'), core, type, seedOf('beat')); }
  else out.beat = null;
  ctx.beat = out.beat;
  // bass
  if (P.bass.mode === 'yours' && basF) out.bass = basF;
  else if (P.bass.mode !== 'off') out.bass = E.genBass(G('bass'), type, ctx, seedOf('bass'));
  else out.bass = null;
  // pad: long chord tones; yours or the machine's
  const padU = userOf('pad'), padF = rep('pad', padU);
  if (P.pad.mode === 'yours' && padF) out.pad = padF;
  else if (P.pad.mode !== 'off') out.pad = E.genPad(G('pad'), type, ctx, seedOf('pad'));
  else out.pad = null;
  // melody
  if (P.melody.mode === 'yours' && melF) out.melody = melF;
  else if (P.melody.mode !== 'off') out.melody = E.genMelody(G('melody'), type, ctx, seedOf('melody'));
  else out.melody = null;
  // answer: replies to the melody as it sounds here
  ctx.melodyOut = out.melody;
  if (E.callResponse(song) && out.melody && out.melody.notes && P.melody.mode !== 'yours') { const N2 = E.meter(song).steps; ctx.melodyOut = Object.assign({}, out.melody, { notes: out.melody.notes.filter((n) => Math.floor(n.s / N2) % 2 === 0) }); } // call and answer: the answer hears the melody's empty bars
  const ansU = userOf('answer'), ansF = rep('answer', ansU);
  if (P.answer.mode === 'yours' && ansF) out.answer = ansF;
  else if (P.answer.mode !== 'off') out.answer = E.genAnswer(G('answer'), type, ctx, seedOf('answer'));
  else out.answer = null;
  out.ctxChords = ctx.chords;
  return out;
};
/* ---------- own versions: the first section of a type is the standard, later ones follow it until you change them ---------- */
E.isFirstOfType = (song, i) => !song.sections.slice(0, i).some((x) => x.type === song.sections[i].type);
E.firstOfType = (song, type) => song.sections.findIndex((x) => x.type === type);
// own material of a part in one section, or null when it follows the standard
E.ownOf = (song, sec, part) => (sec && sec.own && sec.own[part] && song.parts[part].mode !== 'off' ? sec.own[part] : null);
// your version of one single bar of one section (b = bar inside the section), or null
E.barOwnOf = (song, sec, part, b) => (sec && sec.barOwn && sec.barOwn[part] && sec.barOwn[part][b] && song.parts[part].mode !== 'off' ? sec.barOwn[part][b] : null);
E.hasBarOwn = (song, sec, part) => !!(sec && sec.barOwn && sec.barOwn[part] && Object.keys(sec.barOwn[part]).some((b) => +b < sec.bars && sec.barOwn[part][b]) && song.parts[part].mode !== 'off');
// is this part the machine's in this section (machine mode, an untouched copy, or a type you never touched)?
E.machineish = (song, sec, part) => { if (E.ownOf(song, sec, part)) return false; const P = song.parts[part]; if (P.mode === 'machine') return true; const m = song.mat[sec.type] && song.mat[sec.type][part]; return P.mode === 'yours' && (!m || m.src !== 'user' || !!m.auto); };
E.hasOwn = (song, sec) => E.PARTS.some((p) => E.ownOf(song, sec, p));
// what one section plays: the standard of its type, with its own parts swapped in
E.resolveSection = function (song, i, base) {
  const sec = song.sections[i]; base = base || E.resolveType(song, sec.type);
  if (!E.hasOwn(song, sec)) return base;
  // the own parts act as yours for this one section, so the machine parts here bend to them
  const t = sec.type, tmp = Object.assign({}, song, { mat: Object.assign({}, song.mat, { [t]: Object.assign({}, song.mat[t]) }), parts: Object.assign({}, song.parts) });
  for (const p of E.PARTS) { const o = E.ownOf(song, sec, p); if (!o) continue; tmp.parts[p] = Object.assign({}, song.parts[p], { mode: 'yours' }); tmp.mat[t][p] = { src: 'user', data: o }; }
  const out = E.resolveType(tmp, t);
  for (const p of E.PARTS) { const o = E.ownOf(song, sec, p); if (o && E.isEmpty(p, o)) out[p] = o; } // emptied on purpose: stays silent
  return out;
};
// a copy of what plays, with echo flags dropped so every note is real
E.solidCopy = function (part, data) {
  const d = clone(data);
  if (d.notes) d.notes.forEach((n) => { delete n.f; });
  if (d.bars) d.bars = d.bars.map((c) => { if (!c) return null; delete c.f; return c; });
  return d;
};
// a light variation: same groove, same key, a few details changed
E.varyMat = function (song, part, data, chords, seed) {
  const r = rng(seed), d = E.solidCopy(part, data), N = E.meter(song).steps;
  if (part === 'beat') {
    const L = d.lanes;
    let n = 0;
    for (let t = 0; t < 12 && n < 3; t++) { const st = 1 + 2 * r.int(Math.floor(N / 2)); if (st >= N) continue; if (L[HH][st]) { if (r.chance(0.5)) { L[HH][st] = 0; n++; } } else if (!L[OH][st]) { L[HH][st] = 32 + r.int(16); n++; } }
    if (r.chance(0.7)) { const free = []; for (let st = 1; st < N; st++) if (!L[SN][st] && !L[CP][st] && !L[K][st] && st % 4 !== 0) free.push(st); if (free.length) L[SN][r.pick(free)] = 40 + r.int(16); }
    if (r.chance(0.5)) { const ks = []; for (let st = 1; st < N; st++) if (L[K][st] && st % 4 !== 0) ks.push(st); if (ks.length) { const a = r.pick(ks), b = a + (r.chance(0.5) ? 2 : -2); if (b > 0 && b < N && !L[K][b] && !(L[SN][b] >= 80)) { L[K][b] = L[K][a]; L[K][a] = 0; } } }
    return d;
  }
  if (part === 'chords') {
    const idx = d.bars.map((c, b) => (c && b > 0 && c.deg >= 0 ? b : -1)).filter((b) => b >= 0);
    if (idx.length) { const b = r.pick(idx), c = d.bars[b]; const sev = /7/.test(c.q); d.bars[b] = Object.assign(E.diatonic(song.key, c.deg, !sev)); }
    return d;
  }
  const scale = E.scalePcs(song.key).slice().sort((a, b) => a - b);
  const step = (p, k) => { const pc = ((p % 12) + 12) % 12; let i = scale.indexOf(pc); if (i < 0) return p; let oct = Math.floor(p / 12); i += k; while (i < 0) { i += scale.length; oct--; } while (i >= scale.length) { i -= scale.length; oct++; } return oct * 12 + scale[i]; };
  const notes = d.notes; if (!notes.length) return d;
  const cands = notes.map((n, k) => k).filter((k) => notes[k].s % N !== 0);
  const want = Math.max(1, Math.round(notes.length * (part === 'bass' ? 0.15 : 0.2)));
  for (let t = 0; t < want && cands.length; t++) { const k = cands.splice(r.int(cands.length), 1)[0]; const n = notes[k]; n.p = step(n.p, r.pick(part === 'bass' ? [-1, 1, 2, -2] : [-1, 1, 2, -2, 1])); }
  if (r.chance(0.5)) { const longs = notes.filter((n) => n.d >= 4); if (longs.length) { const n = r.pick(longs), h2 = Math.floor(n.d / 2); n.d = h2; notes.push({ s: n.s + h2, d: h2, p: part === 'bass' && r.chance(0.5) ? n.p + 12 : step(n.p, r.pick([-1, 1])), v: Math.max(40, n.v - 10) }); } }
  notes.sort((a, b) => a.s - b.s);
  return d;
};
// repeat your first bar: empty bars get a copy of your first filled bar, moved
// along with the chord of each bar; the last bar gets a small turn toward the loop start.
// copied notes carry f: 1 so the editor can show them as echoes.
E.fillBars = function (song, part, data, chords) {
  const N = E.meter(song).steps, L = song.L;
  if (!data || !data.notes || !data.notes.length || L < 2) return data;
  const used = new Array(L).fill(false);
  for (const n of data.notes) for (let b = Math.floor(n.s / N); b <= Math.min(L - 1, Math.floor((n.s + n.d - 1) / N)); b++) used[b] = true;
  const src = used.indexOf(true);
  if (src < 0 || used.every(Boolean)) return data;
  const srcNotes = data.notes.filter((n) => Math.floor(n.s / N) === src);
  const scale = E.scalePcs(song.key).slice().sort((a, b) => a - b);
  const rootOf = (b) => { const c = chords && chords.bars[b]; return c ? c.root : null; };
  const degOf = (pc) => { let bi = 0, bd = 99; scale.forEach((q, i) => { const d = Math.min((pc - q + 12) % 12, (q - pc + 12) % 12); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const stepScale = (p, k) => { // move p by k scale steps
    const pc = ((p % 12) + 12) % 12; if (!scale.includes(pc) || !k) return p;
    let i = scale.indexOf(pc), oct = Math.floor(p / 12), out = p;
    for (let j = 0; j < Math.abs(k); j++) { if (k > 0) { i++; if (i >= scale.length) { i = 0; oct++; } } else { i--; if (i < 0) { i = scale.length - 1; oct--; } } out = oct * 12 + scale[i]; }
    return out;
  };
  const [lo, hi] = part === 'bass' ? [28, 60] : [55, 96];
  const fit = (p) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
  const out = data.notes.slice();
  const r0 = rootOf(src);
  for (let b = 0; b < L; b++) {
    if (used[b]) continue;
    const rb = rootOf(b);
    let moved = srcNotes.map((n) => {
      let p = n.p;
      if (r0 != null && rb != null && rb !== r0) {
        // move by scale steps, so every note stays in the key; take the shortest way
        let k = degOf(rb) - degOf(r0); const len = scale.length; if (k > len / 2) k -= len; if (k < -len / 2) k += len;
        p = scale.includes(((n.p % 12) + 12) % 12) ? stepScale(n.p, k) : n.p + (((rb - r0 + 18) % 12) - 6);
      }
      const s = n.s + (b - src) * N;
      return { s, d: Math.max(1, Math.min(n.d, (b + 1) * N - s)), p: fit(p), v: n.v, f: 1 };
    });
    if (b === L - 1 && moved.length > 1) { // a small turn into the next round
      const last = moved[moved.length - 1], home = rootOf(0);
      if (last.s % N !== 0 && home != null) {
        let target = last.p - (((last.p - home) % 12) + 12) % 12; if (last.p - target > 6) target += 12;
        last.p = fit(part === 'bass' ? stepScale(target, -1) : stepScale(last.p, 1));
      }
    }
    out.push(...moved);
  }
  return Object.assign({}, data, { notes: out.sort((a, b) => a.s - b.s) });
};
// user material shown in another section type: thin it for quiet sections
E.deriveUser = function (song, part, u, type) {
  if (u.own) return u.data;
  const d = clone(u.data);
  const e = E.TYPES[type].energy;
  if (part === 'beat') return E.typeBeatFromCore(song, d, type, hash('derive', type));
  if (part === 'melody' && (type === 'intro' || type === 'outro' || type === 'break')) { d.notes = d.notes.filter((n, i) => i % 2 === 0 || n.d >= 4); }
  if (part === 'bass' && type === 'break') d.notes = d.notes.filter((n) => n.s % E.meter(song).steps === 0);
  return d;
};
// store your own material for a part in a section type
E.setUser = function (song, part, type, data) { song.mat[type][part] = { src: 'user', data }; };

/* ---------- switching genre moves your parts along ---------- */
E.adaptToGenre = function (song, from, to) {
  const gT = E.GENRES[to];
  const oldKey = clone(song.key);
  song.genre = to; song.L = gT.L;
  if (to === 'divine' && song.keyAuto !== false) song.key = E.divineKey(song.seed);
  if (gT.mode !== 'either' && song.key.scale !== gT.mode) {
    song.key.scale = gT.mode;
    if (gT.mode === 'major' && oldKey.scale === 'minor') song.key.root = (oldKey.root + 3) % 12; // relative major
    if (gT.mode === 'minor' && oldKey.scale === 'major') song.key.root = (oldKey.root + 9) % 12; // relative minor
  }
  const N = E.meter(song).steps;
  const mapPitch = (p) => { // same scale degree in the new key
    const oldS = E.scalePcs(oldKey), newS = E.scalePcs(song.key);
    const pc = ((p % 12) + 12) % 12; const d = oldS.indexOf(pc);
    if (d < 0) return p;
    let q = newS[d]; let best = p, bd = 99; for (let x = p - 6; x <= p + 6; x++) if (((x % 12) + 12) % 12 === q && Math.abs(x - p) < bd) { bd = Math.abs(x - p); best = x; }
    return best;
  };
  const sameKey = oldKey.root === song.key.root && oldKey.scale === song.key.scale;
  const slots = [];
  for (const t of E.TYPE_ORDER) for (const p of E.PARTS) { const m = song.mat[t] && song.mat[t][p]; if (m && m.src === 'user') slots.push({ m, p, t }); }
  song.sections.forEach((sec, i) => { if (sec.own) for (const p of E.PARTS) if (sec.own[p]) slots.push({ m: { get data() { return sec.own[p]; }, set data(v) { sec.own[p] = v; } }, p, t: sec.type + i }); });
  for (const { m, p, t } of slots) {
    const d = m.data;
    if (p === 'beat') {
      if (E.isEmpty('beat', d)) continue; // an empty beat stays empty: the new genre only shows in the shadows
      const core = E.genBeat(song, 'chorus', {}, hash('adapt', to, t, song.seed)).lanes;
      const out = core.map((l) => l.slice());
      // keep your kicks that sit on the grid, take the new genre's backbeat and hats
      for (let s2 = 0; s2 < N; s2++) { const v = d.lanes[K][s2]; if (v && !out[K][s2] && !out[K][s2 - 1] && !out[K][s2 + 1] && !(out[SN][s2] >= 90)) out[K][s2] = v; }
      for (let s2 = 0; s2 < N; s2++) { const v = d.lanes[SN][s2]; if (v && v < 70 && !out[SN][s2]) out[SN][s2] = v; }
      out[CR] = d.lanes[CR].slice();
      m.data = { lanes: out };
    } else if (p === 'chords') {
      m.data = { bars: d.bars.map((c) => { if (!c) return null; const deg = c.deg >= 0 ? c.deg : E.degreeOf(oldKey, c.root); if (deg < 0) return c; return chordFromDeg(song, deg, rng(hash(to, deg))); }) };
      if (m.data.bars.length !== song.L) m.data.bars = Array.from({ length: song.L }, (_, i) => m.data.bars[i % m.data.bars.length] || null);
    } else if (!sameKey) {
      m.data = { notes: d.notes.map((n) => Object.assign({}, n, { p: mapPitch(n.p) })) };
    }
  }
};

/* ---------- genre suggestion for Free flow ---------- */
E.suggestGenre = function (song) {
  const res = E.resolveType(song, song.sections.some((x) => x.type === 'chorus') ? 'chorus' : song.sections[0].type);
  const sc = {}, why = {};
  for (const g of E.GENRE_ORDER) { sc[g] = 0; why[g] = []; }
  const add = (g, v, r) => { sc[g] += v; if (r && v > 0) why[g].push(r); };
  const bpm = song.bpm;
  for (const g of E.GENRE_ORDER) { const [lo, hi] = E.GENRES[g].bpm; if (bpm >= lo && bpm <= hi) add(g, 2, Math.round(bpm) + ' bpm sits in its tempo range'); else add(g, -Math.min(3, Math.abs(bpm - (lo + hi) / 2) / 15)); }
  const N = E.meter(song).steps;
  if (res.beat && N === 16) {
    const l = res.beat.lanes;
    if ([0, 4, 8, 12].every((s2) => l[K][s2])) add('techno', 4, 'kick on every beat, four on the floor');
    const back = (l[SN][4] || l[CP][4]) && (l[SN][12] || l[CP][12]);
    if (back) { add('hiphop', 1.5, 'snare on 2 and 4'); add('newwave', 1.5, 'snare on 2 and 4'); add('blues', 1, 'backbeat on 2 and 4'); }
    if ((l[SN][8] || l[CP][8]) && !l[SN][4] && !l[SN][12]) add('triphop', 3.5, 'half time snare on 3');
    if (back && l[K][0] && l[K][10] && !l[K][8] && song.bpm >= 160) add('dnb', 4, 'two step: kick on 1 and the and of 3');
    if (!l[K][0] && l[K][8] && (l[PC][8] || l[SN][8])) add('dub', 4, 'one drop: kick and rim on 3');
    if (back && l[K][0] && l[K][10] && !l[K][8] && song.bpm >= 125 && song.bpm < 140) add('garage', 2.5, 'a skippy two step kick');
    const hats16 = l[HH].filter(Boolean).length >= 12;
    if (hats16) { add('newwave', 1, 'busy straight hihats'); add('techno', 1); }
    if (l[OH].filter((v, s2) => v && s2 % 4 === 2).length >= 3) add('techno', 2, 'open hats on the offbeats');
  }
  const f = song.parts.beat.feel || { x: 0 };
  if (f.x > 0.25) { add('triphop', 1, 'a laid back feel'); add('hiphop', 1, 'a laid back feel'); }
  if (res.chords || res.ctxChords) {
    const bars = (res.chords || res.ctxChords).bars.filter(Boolean);
    const dom = bars.filter((c) => c.q === '7').length / Math.max(1, bars.length);
    const sev = bars.filter((c) => /7|b5/.test(c.q)).length / Math.max(1, bars.length);
    const uniq = new Set(bars.map((c) => c.root + c.q)).size;
    if (dom > 0.6) add('blues', 4, 'dominant seventh chords all the way');
    if (sev > 0.4 && dom < 0.6) { add('hiphop', 1.5, 'warm seventh chords'); add('triphop', 1.5, 'dark seventh chords'); }
    if (uniq <= 2) add('techno', 1.5, 'harmony that hardly moves');
    if (sev < 0.2 && uniq >= 3) add('newwave', 1.5, 'plain triads that move');
  }
  if (song.key.scale === 'minor') { add('triphop', 1, 'a minor key'); add('techno', 0.5); add('hiphop', 0.5); } else { add('newwave', 0.8, 'a major key'); add('blues', 0.8, 'a major key'); }
  if (res.bass) {
    const ns = res.bass.notes; const off = ns.filter((n) => n.s % 4 === 2).length / Math.max(1, ns.length);
    const q = ns.filter((n) => n.s % 4 === 0 && n.d >= 3 && n.d <= 4).length / Math.max(1, ns.length);
    const e8 = ns.filter((n) => n.s % 2 === 0 && n.d <= 2).length / Math.max(1, ns.length);
    if (off > 0.6) add('techno', 2, 'bass on the offbeats');
    if (q > 0.7) add('blues', 2, 'a walking bass');
    if (e8 > 0.7 && off < 0.6) add('newwave', 1.5, 'driving eighth note bass');
  }
  return E.GENRE_ORDER.map((g) => ({ genre: g, score: sc[g], reasons: [...new Set(why[g])].slice(0, 3) })).sort((a, b) => b.score - a.score);
};

/* ---------- arrangement: render one bar ---------- */
const ACTIVE = {
  intro: { beat: 1, bass: 0.5, chords: 1, melody: 0, pad: 1, answer: 0 },
  verse: { beat: 1, bass: 1, chords: 1, melody: 1, pad: 1, answer: 1 },
  chorus: { beat: 1, bass: 1, chords: 1, melody: 1, pad: 1, answer: 1 },
  break: { beat: 1, bass: 0, chords: 1, melody: 0.5, pad: 1, answer: 0.5 },
  build: { beat: 1, bass: 1, chords: 1, melody: 0.5, pad: 1, answer: 0.5 },
  outro: { beat: 1, bass: 0.5, chords: 1, melody: 0, pad: 1, answer: 0 },
  prechorus: { beat: 1, bass: 1, chords: 1, melody: 1, pad: 1, answer: 1 },
  drop: { beat: 1, bass: 1, chords: 1, melody: 1, pad: 1, answer: 1 },
  fill: { beat: 1, bass: 0, chords: 1, melody: 0, pad: 0, answer: 0 }
};
E.partActive = function (song, part, type, inBar, bars) {
  const a = ACTIVE[type][part];
  if (song.parts[part].mode === 'yours') { const u = E.userSource(song, part, type); if (u && u.own && !u.auto) return true; }
  if (E.trainOf(song) && song.parts[part] && song.parts[part].mode === 'machine') { // the train: the thread and the wheels never stop
    if (part === 'melody' && E.hypnoOf(song)) return true;
    if (part === 'answer' && E.hypnoOf(song) && type !== 'intro' && type !== 'outro') return true;
    if (part === 'bass' && type === 'break') return true;
  }
  if (E.streamK(song) >= 0.8 && song.parts[part] && song.parts[part].mode === 'machine' && (part === 'pad' || part === 'bass' && type === 'break')) return true; // the stream never runs dry
  if (E.liquidK(song) >= 0.8 && song.parts[part] && song.parts[part].mode === 'machine' && (part === 'pad' || part === 'bass' && type === 'break' && inBar >= bars / 2)) return true; // the river: the pad always flows, the bass comes back halfway the break
  if (type === 'break' && part === 'bass' && song.arr && E.MYST[song.genre] && E.pedalOf(song) && song.parts.bass.mode === 'machine') return true; // the breakdown keeps a low pedal tone
  if (type === 'break' && part === 'melody' && song.arr && song.genre === 'trance' && song.parts.melody.mode === 'machine') return inBar >= Math.min(4, bars / 2); // the trance breakdown: the theme comes in early
  if (type === 'break' && part === 'bass' && song.arr && E.arcOf(song) === 'plateau' && song.parts.bass.mode === 'machine') return inBar >= bars / 2; // a steady genre never empties the floor
  if (a >= 1) return true; if (a <= 0) return false;
  if (type === 'intro') return inBar >= bars / 2;
  if (type === 'outro') return inBar < bars / 2;
  if (type === 'break' || type === 'build') return inBar >= bars / 2;
  return true;
};
E.partPlaysIn = function (song, sec, part) {
  if (song.parts[part].mode === 'off') return false;
  const choice = sec.play ? sec.play[part] : undefined; if (choice !== undefined) return choice;
  if (E.ownOf(song, sec, part)) return true;
  for (let b = 0; b < sec.bars; b++) if (E.partActive(song, part, sec.type, b, sec.bars)) return true;
  return false;
};
E.swingFor = function (song, part) {
  if (song.swingManual != null) return song.swingManual;
  // the genre's swing, also for parts you made yourself; only a part played in from a file keeps its own timing, the machine's parts keep swinging
  const fromFile = !!song.importBpm && (part ? !!song.parts[part] && song.parts[part].mode === 'yours' : E.PARTS.every((p) => song.parts[p].mode === 'yours' || song.parts[p].mode === 'off'));
  return fromFile ? 50 : E.GENRES[song.genre].swing;
};
// cache resolved types per render pass
E.makeRenderer = function (song) {
  const cache = {}, cacheS = {};
  const resT = (t) => cache[t] || (cache[t] = E.resolveType(song, t));
  // a number asks for one section (own parts included), a name for the standard of a type
  const res = (k) => (typeof k === 'number' ? cacheS[k] || (cacheS[k] = E.resolveSection(song, k, resT(song.sections[k].type))) : resT(k));
  return { res, bar: (part, gbar, opts) => E.renderBar(song, part, gbar, res, opts || {}) };
};
// returns notes [{t,d,p,v,lane?}] with t relative to bar start, in ticks; feel and swing applied
/* ---------- the band plays together: stutters where the genre trips, a bass that grooves with the kick, shared accents, and parts that go into the next section together ---------- */
// [chance in calm sections, chance in hot sections, the gestures that fit]: trip hop trips in the mellow parts, drum and bass in the heavy ones, a ballad hardly at all
E.TRIP = { triphop: [0.3, 0.2, ['echo', 'chop', 'kick2']], dnb: [0.15, 0.5, ['chop', 'echo', 'kick2', 'roll']], breakbeat: [0.25, 0.45, ['chop', 'echo', 'kick2']], hiphop: [0.3, 0.3, ['kick2', 'echo']], dub: [0.45, 0.3, ['echo']], dubtechno: [0.3, 0.2, ['echo']],
  garage: [0.3, 0.4, ['kick2', 'echo', 'chop']], funk: [0.25, 0.35, ['echo', 'kick2']], house: [0.1, 0.25, ['roll', 'echo']], techno: [0.1, 0.3, ['roll', 'kick2']], minimal: [0.2, 0.25, ['echo', 'roll']], acid: [0.1, 0.3, ['roll', 'chop']], ebm: [0.1, 0.25, ['kick2', 'roll']],
  trance: [0.05, 0.25, ['roll']], eurodance: [0.05, 0.2, ['roll']], synthwave: [0.05, 0.15, ['roll', 'echo']], club: [0.1, 0.3, ['roll', 'kick2', 'chop']], newwave: [0.08, 0.15, ['echo']], free: [0.2, 0.3, ['echo', 'kick2', 'chop']], divine: [0.25, 0.35, ['echo', 'chop', 'kick2']],
  chillout: [0.2, 0.1, ['echo']], blues: [0.05, 0.1, ['echo']], punk: [0, 0.08, ['kick2']], songwriter: [0.02, 0.04, ['echo']], ambient: [0, 0, []] };
E.CALM_TYPES = ['intro', 'verse', 'break', 'outro'];
E.stutter = function (song, si, sec, inBar, lanes, N, type) {
  const T = E.TRIP[song.genre]; if (!T || !T[2].length || N !== 16 || (inBar % 4 !== 1 && inBar % 4 !== 3)) return null; // on bar 2 or 4 of a phrase, never all the time
  const r = rng(hash(song.seed, 'stutter', sec.type, inBar % 8)); if (!r.chance(E.CALM_TYPES.includes(type) ? T[0] : T[1])) return null;
  const g = r.pick(T[2]), S = lanes[SN], Kk = lanes[K], H = lanes[HH];
  if (g === 'echo') { const li = [SN, CP].find((x) => lanes[x] && [12, 4, 8].some((s) => lanes[x][s] >= 60)); if (li == null) return null; const E2 = lanes[li], at = [12, 4, 8].find((s) => E2[s] >= 60); const d = r.chance(0.6) ? 1 : 2; if (!E2[at + d] && !Kk[at + d]) E2[at + d] = Math.round(E2[at] * 0.6); if (d === 1 && r.chance(0.4) && at + 2 < N && !E2[at + 2] && !Kk[at + 2]) E2[at + 2] = Math.round(E2[at] * 0.4); } // tsak tsak: the snare answers itself
  else if (g === 'kick2') { const ks = []; for (let s = 1; s < N - 2; s++) if (Kk[s] >= 70 && !Kk[s + 1] && !(S[s + 1] >= 60)) ks.push(s); if (!ks.length) return null; const s = r.pick(ks); Kk[s + 1] = Math.round(Kk[s] * 0.75); } // a double kick
  else if (g === 'roll') { if (!H) return null; for (let s = 12; s < N; s++) H[s] = Math.max(H[s], 40 + (s - 12) * 12); } // the hats stutter into the next bar
  else if (g === 'chop') lanes.forEach((l, li) => { if (li === CR || !l) return; for (let s = 0; s < 4; s++) { if (s === 0 && (li === SN || li === CP) && l[12] >= 80) continue; l[12 + s] = l[8 + s]; } }); // the chop never cuts the backbeat on four // a slice of the break once more: beat three again on beat four
  return g;
};
// [the bass locks to the kick, ghost notes, the turn on bar 4]
E.BASSGROOVE = { triphop: [0.6, 0.35, 0.6], hiphop: [0.7, 0.3, 0.5], dnb: [0.5, 0.15, 0.4], breakbeat: [0.6, 0.3, 0.5], dub: [0.4, 0.2, 0.6], funk: [0.6, 0.45, 0.6], garage: [0.6, 0.3, 0.4], divine: [0.5, 0.3, 0.5], free: [0.5, 0.3, 0.5], songwriter: [0.3, 0, 0.5],
  blues: [0.3, 0.15, 0.5], chillout: [0.4, 0.15, 0.5], newwave: [0.3, 0.1, 0.4], synthwave: [0.2, 0.05, 0.3], house: [0.2, 0.15, 0.3], techno: [0.15, 0.1, 0.25], club: [0.2, 0.15, 0.3], punk: [0.1, 0, 0.3], trance: [0.1, 0, 0.25], eurodance: [0.1, 0, 0.25],
  minimal: [0.2, 0.15, 0.3], acid: [0, 0, 0], ebm: [0.1, 0, 0.2], dubtechno: [0.2, 0.1, 0.3], ambient: [0, 0, 0.2] };
E.PUSH = ['pop', 'funk', 'house', 'newwave', 'eurodance', 'synthwave', 'songwriter', 'garage', 'divine', 'free', 'blues', 'club', 'chillout', 'hiphop', 'triphop', 'dnb', 'breakbeat'];
E._blc = new WeakMap(); E._mlc = new WeakMap();
// how much each genre lets the melody flow like wind: trip hop and ambient most, punk and acid hardly
E.WIND = { triphop: 1, chillout: 1, ambient: 1, dub: 0.9, dubtechno: 0.9, songwriter: 0.9, dnb: 0.8, divine: 0.8, blues: 0.7, synthwave: 0.7, trance: 0.6, house: 0.5, newwave: 0.5, hiphop: 0.5, free: 0.5, garage: 0.4, club: 0.4, eurodance: 0.4, breakbeat: 0.4, techno: 0.3, minimal: 0.3, funk: 0.2, ebm: 0.2, punk: 0.1, acid: 0 };
E.melodyAt = function (song, gbar, res) { if (gbar < 0) return null; let m = E._mlc.get(res); if (!m) { m = {}; E._mlc.set(res, m); } if (!(gbar in m)) { let x = null; try { x = E.renderBar(song, 'melody', gbar, res, {}); } catch (e) { x = null; } m[gbar] = Array.isArray(x) ? x : null; } return m[gbar]; };
E.snapTo = (p, pcs, max) => { for (let d = 0; d <= max; d++) for (const q of [p - d, p + d]) if (pcs.includes(((q % 12) + 12) % 12)) return q; return p; };
E.padPlays = (A) => !!A && (A.harm === 'pad' || A.harm === 'drone' || A.harm === 'full' && !!A.padToo);
E.handover = (song, si, inBar) => !!song.arr && inBar < 2 && si > 0 && (E.arrangeOf(song, si) || {}).harm === 'pad' && ['full', 'stabs'].includes((E.arrangeOf(song, si - 1) || {}).harm);
E.beatLanesAt = function (song, gbar, res) { let m = E._blc.get(res); if (!m) { m = {}; E._blc.set(res, m); } if (!(gbar in m)) { let x = null; try { const o = E.renderBar(song, 'beat', gbar, res, { lanes: true }); x = o && o.lanes ? o.lanes : null; } catch (e) { x = null; } m[gbar] = x; } return m[gbar]; };
/* ---------- voice leading, learned in the Symphony Machine ---------- */
E._vlc = new WeakMap();
E.prevVoicing = function (song, part, gbar, res) {
  if (gbar < 0) return null;
  let m = E._vlc.get(res); if (!m) { m = {}; E._vlc.set(res, m); }
  const k = part + ':' + gbar;
  if (!(k in m)) { m[k] = null; try { E.renderBar(song, part, gbar, res, {}); } catch (e) { /* a bar that cannot render leaves no voicing */ } }
  return m[k];
};
E.bestVoicing = function (ps, prev) {
  const n = ps.length, lo = ps[0] - 5, hi = ps[n - 1], span0 = ps[n - 1] - ps[0];
  const opts = ps.map((p) => { const o = []; for (let q = lo; q <= hi; q++) if ((q - p) % 12 === 0) o.push(q); return o.length ? o : [p]; });
  const mean0 = ps.reduce((a, b) => a + b, 0) / n;
  let best = ps, bc = 1e9;
  const pick = (i, cur) => {
    if (i === n) {
      const v = cur.slice().sort((a, b) => a - b);
      for (let k = 1; k < n; k++) if (v[k] === v[k - 1] || v[k] - v[k - 1] > 12) return;
      if (v[n - 1] - v[0] > Math.max(span0 + 4, 12)) return;
      let c = 0;
      if (prev.length !== n) { for (const q of v) c += Math.min(...prev.map((x) => Math.abs(x - q))); }
      else for (let k = 0; k < n; k++) c += Math.abs(v[k] - prev[k]);
      if (prev.length === n) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const a1 = prev[a], a2 = v[a], b1 = prev[b], b2 = v[b];
        if (a1 === a2 || b1 === b2 || Math.sign(a2 - a1) !== Math.sign(b2 - b1)) continue;
        const i1 = Math.abs(b1 - a1) % 12, i2 = Math.abs(b2 - a2) % 12;
        if (i1 === i2 && (i1 === 0 || i1 === 7)) c += 30;
      }
      c += Math.abs(v.reduce((x, y) => x + y, 0) / n - mean0) * 0.6; // stay in the register the genre chose
      if (c < bc) { bc = c; best = v; }
      return;
    }
    for (const q of opts[i]) { cur.push(q); pick(i + 1, cur); cur.pop(); }
  };
  pick(0, []);
  return best;
};
E.leadVoices = function (song, part, gbar, res, notes) {
  let m = E._vlc.get(res); if (!m) { m = {}; E._vlc.set(res, m); }
  let prev = E.prevVoicing(song, part, gbar - 1, res);
  const groups = new Map();
  notes.forEach((x) => { if (!groups.has(x.t)) groups.set(x.t, []); groups.get(x.t).push(x); });
  const chosen = new Map();
  for (const t of [...groups.keys()].sort((a, b) => a - b)) {
    const g = groups.get(t); if (g.length < 3 || g.length > 6) continue; // single lines and arpeggios keep their own path
    g.sort((a, b) => a.p - b.p);
    const ps = g.map((x) => x.p), sig = ps.map((p) => ((p % 12) + 12) % 12).join(',');
    let v = chosen.get(sig);
    if (!v) { v = prev && prev.length ? E.bestVoicing(ps, prev) : ps; chosen.set(sig, v); }
    g.forEach((x, i) => { x.p = v[i]; });
    prev = v;
  }
  m[part + ':' + gbar] = prev;
  return notes;
};
E.band = function (song, si, sec, inBar, part, notes, res, gbar, N, BT, type, nextSec, isLastOfSec) {
  const ST = E.STEP, lanes = E.beatLanesAt(song, gbar, res), kicks = [], acc = new Set(), r = rng(hash(song.seed, 'band', part, gbar));
  if (lanes) for (let s = 0; s < N; s++) { if ((lanes[K][s] || 0) >= 70) { kicks.push(s); acc.add(s); } if ((lanes[SN][s] || 0) >= 80 || (lanes[CP] && lanes[CP][s] >= 80)) acc.add(s); }
  notes = notes.map((n) => Object.assign({}, n));
  const wind = song.genre === 'dnb' && !E.CALM_TYPES.includes(type) ? 0.35 : E.WIND[song.genre] != null ? E.WIND[song.genre] : 0.4, pos = inBar % 4; // drum and bass: wind in the calm parts, a tighter line over the drops
  const chR = res(si).ctxChords && res(si).ctxChords.bars[inBar % song.L], lft = song.arr && E.liftOf(song), lsh = lft && si >= lft.from ? lft.by : 0, chH = chR ? Object.assign({}, chR, { root: (((chR.root + lsh) % 12) + 12) % 12 }) : null; // the chord of this bar, as it sounds (the last chorus may sit a step higher)
  // the melody is the wind: notes that flow on, a phrase of four bars that rises, peaks and lands, a breath at its end
  if (part === 'melody' && wind > 0) {
    notes.sort((a, b) => a.t - b.t);
    if (pos === 0 && notes.length && notes[0].t >= ST && notes[0].t <= 3 * ST && r.chance(0.5 * wind)) { const f = notes[0]; f.d += f.t; f.t = 0; } // the phrase starts on the one
    if (pos === 2 && notes.length >= 3 && r.chance(0.45 * wind)) { const k = 1 + r.int(notes.length - 2), a = notes[k - 1], b = notes[k]; if (b.t - a.t <= 4 * ST) { a.d = Math.max(a.d, b.t + b.d - a.t); notes.splice(k, 1); } } // two short notes become one long one: the line changes, the gust holds
    notes.forEach((n, k) => { const nx = notes[k + 1], to = nx ? nx.t - 10 : BT - 10, gap = to - (n.t + n.d); if (gap > 0 && (nx ? gap <= 4 * ST : pos !== 3)) n.d += Math.round(gap * wind); }); // legato: it rings into the next note
    if (pos === 3 && wind >= 0.5) { notes = notes.filter((n) => n.t < 12 * ST); notes.forEach((n) => { if (n.t + n.d > 12 * ST) n.d = Math.max(30, 12 * ST - n.t); }); } // the breath at the end of the phrase
    if (notes.length && Math.min(...notes.map((n) => n.p)) < 58 && Math.max(...notes.map((n) => n.p)) + 12 <= 86) notes.forEach((n) => { n.p += 12; }); // a lead does not sink into the bass and the pad: up an octave
    const arc = [0, 4, 7, -5][pos]; notes.forEach((n) => { n.v = clamp(n.v + arc, 20, 127); });
    // locked to the harmony: on the beats and on long notes she sings a note of the chord; bar 3 reaches a step higher, bar 4 lands home
    const cp = chH ? E.chordPcs(chH) : null, sc = melodyScale(song).slice().sort((a, b) => a - b), up = (p) => { let q = p + 1; while (!sc.includes(((q % 12) + 12) % 12)) q++; return q; };
    if (cp && wind >= 0.3) notes.forEach((n) => { const s = Math.round(n.t / ST); if (s % 4 === 0 || n.d >= 4 * ST) n.p = E.snapTo(n.p, cp, 2); });
    if (pos === 2 && notes.length && r.chance(0.6 * wind)) { const top = notes.reduce((a, n) => (n.p > a.p ? n : a), notes[0]); let q = up(top.p); if (cp) { for (let x = top.p + 1; x <= top.p + 5; x++) if (cp.includes(x % 12)) { q = x; break; } } top.p = q; } // the peak: up to the next note of the chord
    if (pos === 3 && cp && notes.length) { const last = notes[notes.length - 1]; last.p = E.snapTo(last.p, [cp[0], cp[1]], 5); }
  }
  // the answer is the scent on the path: it speaks where the melody breathes, with a piece of her own line
  if (part === 'answer' && !(E.streamK(song) >= 0.8 || E.hypnoOf(song) && E.trainOf(song))) { // the long voices over a stream or a pulse keep floating as they are
    const mel = E.melodyAt(song, gbar, res) || [], busy = (t, d) => mel.some((m) => m.t < t + Math.min(d, 2 * ST) && m.t > t - 2 * ST); // only her words count, not the note she holds: he may answer while she holds a long tone
    notes = notes.filter((n) => !busy(n.t, n.d));
    const pcs = melodyScale(song).slice().sort((a, b) => a - b), down = (p, k) => { let q = p; for (let i = 0; i < k; i++) { q--; while (!pcs.includes(((q % 12) + 12) % 12)) q--; } return q; };
    const src = mel.length ? mel : (E.melodyAt(song, gbar - 1, res) || []);
    if (notes.length && src.length) { const tail = src.slice().sort((a, b) => a.t - b.t).slice(-Math.max(2, Math.min(4, notes.length))); notes.forEach((n, k) => { let p = down(tail[k % tail.length].p, 2); while (p - n.p > 6) p -= 12; while (n.p - p > 6) p += 12; n.p = p; }); } // locked to her: the answer sings her last notes back, a third lower, in its own register
    const acp = chH ? E.chordPcs(chH) : null; if (acp) notes.forEach((n) => { if (Math.round(n.t / ST) % 4 === 0) n.p = E.snapTo(n.p, acp, 2); });
    notes.forEach((n) => { const held = mel.filter((m) => m.t < n.t + n.d && m.t + m.d > n.t); if (held.length) { const lo = Math.min(...held.map((m) => m.p)); while (n.p >= lo - 1 && n.p - 12 >= 48) n.p -= 12; } }); // he answers under her, never over her
    if (!notes.length && mel.length && wind > 0) { const last = mel.reduce((a, m) => Math.max(a, m.t), 0) + 2 * ST; if (BT - last >= 4 * ST && r.chance(0.35 + 0.4 * wind)) { const tail = mel.slice(-2); let t = last; tail.forEach((m) => { if (t + 2 * ST <= BT) { notes.push({ t, d: 2 * ST - 10, p: down(m.p, 2), v: Math.round(m.v * 0.7) }); t += 2 * ST; } }); } } // an echo in her breath
  }
  // chords and pad hand over: the chords fade out over two bars while the pad swells in
  if (part === 'chords' && E.handover(song, si, inBar)) notes.forEach((n) => { n.v = Math.round(n.v * (inBar === 0 ? 0.6 : 0.35)); });
  if (part === 'pad' && inBar < 2 && si > 0 && !E.padPlays(E.arrangeOf(song, si - 1))) notes.forEach((n) => { n.v = Math.round(n.v * (inBar === 0 ? 0.7 : 0.85)); });
  const turn = nextSec && isLastOfSec && nextSec.type !== sec.type, cc = res(si).ctxChords, lb = inBar % song.L, ch = cc && cc.bars[lb];
  const nres = turn && song.sections[si + 1] ? res(si + 1) : null, nch = nres && nres.ctxChords ? nres.ctxChords.bars[0] : cc && cc.bars[(lb + 1) % song.L];
  if (part === 'bass' && N === 16) {
    const G = E.BASSGROOVE[song.genre] || [0.3, 0.1, 0.3];
    // with the kick: a held note speaks again where the kick hits
    kicks.forEach((s) => { const t = s * ST; if (notes.some((n) => Math.abs(n.t - t) <= ST)) return; const h = notes.find((n) => n.t < t && n.t + n.d > t + ST); if (h && r.chance(G[0])) { const end = h.t + h.d; h.d = Math.max(30, t - h.t - 10); notes.push({ t, d: end - t, p: h.p, v: Math.max(40, h.v - 6) }); } });
    // ghost notes: short and soft in the gaps
    if (G[1]) { let ng = 0; for (let s = 3; s < N - 1 && ng < 2; s += 2) { const t = s * ST; if (notes.some((n) => n.t <= t + 20 && n.t + n.d > t - 20)) continue; const prev = notes.filter((n) => n.t < t).sort((a, b) => b.t - a.t)[0]; if (prev && r.chance(G[1])) { notes.push({ t, d: Math.round(ST * 0.6), p: r.chance(0.3) && prev.p + 12 <= 55 ? prev.p + 12 : prev.p, v: 42 + r.int(8) }); ng++; } } }
    // the turn on the fourth bar, and the walk into the next section
    if (turn || (inBar % 4 === 3 && r.chance(G[2]))) {
      const tgt = nch ? pitchNear(nch.root, 38) : null, base = ch ? pitchNear(ch.root, 38) : (notes[0] ? notes[0].p : 38);
      if (tgt != null && (turn || tgt % 12 !== base % 12)) { const from = turn ? 12 : 14; notes = notes.filter((n) => n.t < from * ST); notes.forEach((n) => { if (n.t + n.d > from * ST) n.d = Math.max(30, from * ST - n.t - 10); });
        if (turn) notes.push({ t: 12 * ST, d: 2 * ST - 10, p: base + 7 <= 52 ? base + 7 : base - 5, v: 92 });
        notes.push({ t: 14 * ST, d: 2 * ST - 10, p: tgt + (r.chance(0.5) ? -1 : 2), v: 96 }); } // a step into the next root
      else if (!turn) { const last = notes.filter((n) => n.t >= 8 * ST).pop(); if (last) last.p = r.chance(0.5) ? (last.p + 12 <= 55 ? last.p + 12 : last.p - 12) : (last.p + 7 <= 55 ? last.p + 7 : last.p - 5); } // an octave or the fifth
    }
    if (inBar === 0 && si > 0) notes.forEach((n) => { if (n.t < ST) n.v = Math.max(n.v, 112); }); // the new section starts on a firm root
  }
  // the chords push into the next section: the new chord arrives an eighth early
  if (part === 'chords' && turn && nch && ch && (nch.root !== ch.root || nch.q !== ch.q) && E.PUSH.includes(song.genre) && r.chance(0.55)) {
    const at = (N - 2) * ST, v = notes.length ? Math.round(notes.reduce((a, n) => a + n.v, 0) / notes.length) : 80;
    notes = notes.filter((n) => n.t < at); notes.forEach((n) => { if (n.t + n.d > at) n.d = Math.max(30, at - n.t - 10); });
    notes = notes.concat(E.voice(nch, null, 52, 72).map((p) => ({ t: at, d: BT - at - 20, p, v })));
  }
  // the melody takes a breath before a new section
  if (part === 'melody' && turn && r.chance(0.5)) { notes = notes.filter((n) => n.t < BT / 2); notes.forEach((n) => { if (n.t + n.d > BT / 2) n.d = Math.max(30, BT / 2 - n.t - 10); }); }
  // the melody owns the top: chords and pad stay under her, so the ear follows her line and not the top of a chord
  if ((part === 'chords' || part === 'pad') && notes.length) { const mel = E.melodyAt(song, gbar, res); if (mel && mel.length) { const ceil = Math.min(...mel.map((m) => m.p)) - 2, floor = part === 'pad' ? 45 : 48; notes.forEach((n) => { while (n.p > ceil && n.p - 12 >= floor) n.p -= 12; }); const seen = new Set(); notes = notes.filter((n) => { const k = n.t + ':' + n.p; if (seen.has(k)) return false; seen.add(k); return true; }); } }
  // lessons from the Symphony Machine for the lead, as much as the genre sings: a phrase of eight lands home, the four in between stay open (question and answer); the line leans toward its high point; sighs fall softly
  if (part === 'melody' && notes.length && wind >= 0.3 && chH && Q[chH.q]) {
    const ord = notes.slice().sort((a, b) => a.t - b.t), last = ord[ord.length - 1];
    const pcs = Q[chH.q].iv.map((x) => (x + chH.root) % 12);
    if (pos === 3 && r.chance(0.35 + 0.6 * wind)) {
      const want = inBar % 8 === 7 ? [chH.root] : pcs.filter((p) => p !== chH.root);
      const to = E.snapTo(last.p, want, 5); if (Math.abs(to - last.p) <= 5) last.p = to;
    }
    const mx = Math.max(...ord.map((n) => n.p)), k0 = ord.findIndex((n) => n.p === mx), L = ord.length;
    if (L >= 3) ord.forEach((n, k) => { n.v = clamp(Math.round(n.v + (k <= k0 ? 4 * wind * (k0 ? k / k0 : 1) : -5 * wind * (k - k0) / Math.max(1, L - 1 - k0))), 20, 127); });
  }
  if ((part === 'melody' || part === 'answer') && notes.length >= 2 && wind >= 0.5) {
    const ord = notes.slice().sort((a, b) => a.t - b.t);
    for (let k = 0; k + 1 < ord.length; k++) { const a = ord[k], b = ord[k + 1], st = b.p - a.p; if (st < 0 && st >= -2 && a.t % (4 * ST) === 0 && b.t - a.t <= 4 * ST) { a.v = Math.min(127, a.v + 4); b.v = Math.max(20, b.v - 10); b.d = Math.max(40, Math.round(b.d * 0.8)); k++; } }
  }
  // voice leading (from the Symphony Machine): each chord moves to the next by the shortest way, without parallel fifths or octaves; the rhythm stays exactly as it is
  if ((part === 'chords' || part === 'pad') && notes.length) notes = E.leadVoices(song, part, gbar, res, notes);
  // one accent map: everyone leans a little on the kick and the snare, and plays a touch softer in between
  if (acc.size && part !== 'pad') notes.forEach((n) => { const s = Math.round(n.t / ST); if (acc.has(s)) n.v = Math.min(127, n.v + 6); else if (s % 2 === 1) n.v = Math.max(20, n.v - 4); });
  return notes;
};
E.beatAlone = (song) => E.PARTS.every((p) => p === 'beat' || !song.parts[p] || song.parts[p].mode === 'off');
// where a bar stands in its phrase of eight: the same place plays the same way, so a groove loops and the changes land where the ear waits for them
E.phraseKey = (inBar) => { const k = inBar % 8, ph = Math.floor(inBar / 8); return k === 7 ? 'F' + ph : k === 3 ? 'V' + ph : k % 2 ? 'B' : 'A'; };
// how a beat on its own opens, closes and lands, in the language of its genre (drum and bass keeps its own way, untouched)
E.ALONE_IN = { techno: { layers: 3, kick: 3, hatsfirst: 1.5 }, house: { layers: 2, hatsfirst: 2.5, kick: 2, solo: 0.5 }, acid: { kick: 2, layers: 2, hatsfirst: 1, break: 1 }, trance: { layers: 2, kick: 2, hatsfirst: 1.5 },
  breakbeat: { break: 3, solo: 2, toms: 1, layers: 1 }, hiphop: { solo: 3, break: 2, kick: 1, layers: 1, toms: 0.5 }, triphop: { solo: 2, layers: 2, kick: 1.5, break: 1 }, punk: { count: 4, solo: 2 },
  rock: { count: 2.5, solo: 2, toms: 1, layers: 1 }, blues: { count: 2, solo: 2, layers: 1.5 }, newwave: { count: 1.5, layers: 2, solo: 2, kick: 1 }, pop: { layers: 2, solo: 2, count: 1, kick: 1 },
  synthwave: { solo: 2, layers: 2, kick: 1.5, hatsfirst: 1 }, funk: { count: 2, solo: 2, break: 1.5 }, garage: { hatsfirst: 2, layers: 1.5, break: 1, solo: 1 }, ebm: { kick: 3, layers: 1.5, solo: 1 } };
E.ALONE_OUT = { techno: { layers: 3, fade: 1 }, house: { layers: 3, fade: 1 }, acid: { layers: 3, fade: 1 }, trance: { layers: 3, fade: 1 }, minimal: { layers: 3, fade: 1 }, dubtechno: { layers: 2, fade: 2 },
  breakbeat: { full: 2, fade: 2, layers: 1 }, hiphop: { full: 2, fade: 2, layers: 1 }, triphop: { fade: 3, full: 1, layers: 1 }, punk: { full: 4 }, rock: { full: 3, layers: 0.5 }, blues: { full: 3, fade: 1 },
  funk: { full: 3, layers: 0.5 }, newwave: { fade: 2, layers: 1.5, full: 1.5 }, pop: { fade: 2, layers: 1.5, full: 1.5 }, synthwave: { fade: 2.5, layers: 1.5, full: 1 }, garage: { layers: 2, fade: 1.5 }, ebm: { layers: 2, full: 1 } };
E.LAND = { techno: { ride: 3, land: 1 }, house: { ride: 3, land: 1 }, acid: { ride: 2, land: 1 }, trance: { ride: 2, land: 1 }, minimal: { ride: 3, land: 1 }, hiphop: { ride: 2, land: 1, hit: 1 }, triphop: { ride: 2, land: 1, hit: 0.5 },
  breakbeat: { ride: 2, hit: 1, land: 1 }, punk: { hit: 4, land: 1 }, rock: { hit: 3, land: 1 }, blues: { hit: 3, land: 1 }, funk: { hit: 3, land: 1 }, newwave: { hit: 2, land: 1, ride: 1 }, pop: { hit: 2, land: 1.5 }, synthwave: { hit: 1.5, land: 1.5, ride: 1 } };
E.aloneWay = (song, table, salt) => { const w = table[song.genre]; if (!w || song.genre === 'dnb') return null; const r = rng(hash(song.seed, salt)); let tot = 0; for (const k in w) tot += w[k]; let x = r() * tot; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return Object.keys(w)[0]; };
// the parts on top breathe. Each phrase of eight bars the percussion and the second kick choose again: all in, out, half (only every other bar), or in from the turn;
// a sixteenth shaker sometimes thins to eighths. In the club genres the hats change colour per phrase too: closed, open on the offbeat, or just the offbeats.
// Kick, snare and clap never take part, drum and bass keeps its own way, and the calm sections already have their own shape
E.breathe = function (song, si, sec, inBar, lanes, type) {
  if (E.dnbOn(song) || ['intro', 'outro', 'break', 'fill', 'build'].includes(type)) return;
  const occ = song.sections.slice(0, si).filter((x) => x.type === type).length, ph = Math.floor(inBar / 8), k = inBar % 8, last = inBar >= sec.bars - 1;
  for (const li of [PC, K2]) { const L = lanes[li]; if (!L || !L.some(Boolean)) continue;
    const r = rng(hash(song.seed, 'breathe', li, type, occ, ph)), mode = pickW(r, { full: 4, out: 2.5, half: 1.5, late: 1.5, thin: L.filter(Boolean).length >= 8 ? 2 : 0 });
    if (mode === 'out' && !last) L.fill(0);
    else if (mode === 'half' && k % 2 === 1) L.fill(0);
    else if (mode === 'late' && k < 4) L.fill(0);
    else if (mode === 'thin') for (let s = 1; s < 16; s += 2) L[s] = 0; }
  const H = lanes[HH], O = lanes[OH]; if (!H || !O || !H.some(Boolean)) return;
  const r = rng(hash(song.seed, 'hatcolour', type, occ, ph)), big = type === 'chorus' || type === 'drop', hatOut = () => { if (k < 7) { H.fill(0); O.fill(0); } }; // a phrase without hats: kick, snare and the rest carry it, the hat comes back on the turn
  if (E.OFFBEAT_HATS[song.genre]) { const mode = pickW(r, { closed: 4, open: 1.5, bare: 1.5, out: big ? 0 : 1 }); // the club: closed, open on the offbeat, or only the offbeats
    if (mode === 'open') { for (const s of [2, 6, 10, 14]) if (H[s]) { O[s] = Math.max(O[s], Math.round(H[s] * 0.85)); H[s] = 0; } }
    else if (mode === 'bare') for (let s = 0; s < 16; s++) if (s % 4 !== 2) H[s] = 0; 
    if (mode === 'out') hatOut(); }
  else if (E.BAND_HATS.includes(song.genre)) { const mode = pickW(r, { closed: 4, quarters: big ? 0.5 : 1.5, open: big ? 2 : 0.5, out: big ? 0 : 0.5 }); // the band drummer: closed eighths, only the quarters in a quiet phrase, the hats opened up in a big one
    if (mode === 'quarters') for (let s = 0; s < 16; s++) { if (s % 4) H[s] = 0; }
    else if (mode === 'open') for (let s = 0; s < 16; s += 2) if (H[s]) { O[s] = Math.max(O[s], Math.round(H[s] * 0.8)); H[s] = 0; } 
    if (mode === 'out') hatOut(); }
  else { const mode = pickW(r, { closed: 4, eighths: 2, quarters: song.genre === 'hiphop' ? 0 : 1, out: big ? 0.3 : 1 }); // the loop genres: the sixteenths thin to eighths, or the hat keeps only the quarters for a phrase
    if (mode === 'eighths') for (let s = 1; s < 16; s += 2) H[s] = 0;
    else if (mode === 'quarters') for (let s = 0; s < 16; s++) if (s % 4) H[s] = 0; 
    if (mode === 'out') hatOut(); }
};
E.BAND_HATS = ['rock', 'punk', 'pop', 'newwave', 'blues', 'synthwave', 'funk', 'songwriter'];
// together: the drums play as one band, not eight machines. Learned by ear with the house test (Dec 2026):
// 1. the order of importance is kick 1, kick 2, snare, clap, closed hat, open hat, Flex 1, Flex 2 (the XO order, bottom to top; every plugin keeps the same roles).
//    Flex 1 (the percussion and the kit's extra toms, congas and blocks) is a guest: it sneaks in on bar 7 of a phrase, plays bar 8 and lands on the one of the next phrase, then leaves.
// 2. the closed hat breathes too and steps back when the guest comes in; open and light at the start of a phrase, the full motor in the middle.
// 3. every voice takes the gaps the others leave: no hat on top of the kick or the open hat in the club genres, the guest never on top of a strong kick, snare or clap.
// 4. two bars make one sentence: the second bar answers the first with a soft pickup into the backbeat and one extra ghost hat.
// 5. one shared wave of loud and soft over the bar, measured in his reference tracks.
E.SHAPE = {"techno":{"K":[0.95,0.19,0.11,0.32,0.93,0.14,0.09,0.29,0.82,0.17,0.1,0.31,0.83,0.12,0.23,0.16],"S":[0.91,0.21,0.41,0.27,0.83,0.23,0.49,0.81,0.65,0.36,0.29,0.21,0.88,0.29,0.28,0.53],"H":[0.08,0.05,0.98,0.33,0.1,0.05,0.92,0.27,0.06,0.05,0.91,0.31,0.07,0.05,0.99,0.33]},"acid":{"K":[1.0,0.73,0.43,0.43,0.91,0.58,0.4,0.4,0.99,0.65,0.39,0.43,0.84,0.55,0.39,0.42],"S":[0.88,0.76,0.29,0.44,0.83,0.79,0.38,0.46,1.0,0.62,0.35,0.47,0.89,0.69,0.38,0.43],"H":[0.54,0.89,0.5,0.62,0.75,1.0,0.68,0.7,0.58,0.76,0.51,0.68,0.75,0.97,0.67,0.7]},"dnb":{"K":[1.0,0.5,0.45,0.35,0.57,0.39,0.49,0.35,0.44,0.54,0.81,0.45,0.65,0.36,0.64,0.61],"S":[0.6,0.47,0.59,0.62,0.94,0.44,0.45,0.42,0.46,0.62,0.88,0.62,0.87,0.51,0.56,0.67],"H":[0.67,0.51,0.8,0.61,0.85,0.55,0.79,0.67,0.77,0.63,0.88,0.61,0.9,0.55,0.69,0.55]},"house":{"K":[0.96,0.45,0.26,0.28,0.85,0.38,0.23,0.3,0.83,0.31,0.31,0.31,0.75,0.31,0.37,0.25],"S":[0.83,0.26,0.31,0.36,0.95,0.25,0.33,0.38,0.75,0.23,0.36,0.3,0.91,0.23,0.42,0.31],"H":[0.44,0.32,0.89,0.36,0.57,0.33,0.83,0.45,0.45,0.35,0.86,0.33,0.54,0.34,0.81,0.47]},"hiphop":{"K":[0.89,0.4,0.1,0.11,0.18,0.6,0.49,0.16,0.43,0.37,0.61,0.37,0.23,0.25,0.27,0.28],"S":[0.46,0.25,0.28,0.45,0.73,0.47,0.29,0.23,0.42,0.29,0.32,0.5,0.77,0.64,0.26,0.32],"H":[0.44,0.78,0.57,0.55,0.69,0.71,0.43,0.58,0.55,0.53,0.68,0.52,0.76,0.67,0.66,0.57]},"triphop":{"K":[0.97,0.58,0.49,0.45,0.56,0.42,0.37,0.63,0.69,0.56,0.73,0.62,0.32,0.22,0.33,0.67],"S":[0.54,0.59,0.45,0.5,0.79,0.77,0.53,0.52,0.39,0.37,0.43,0.7,0.94,0.56,0.42,0.45],"H":[0.9,0.91,0.67,0.58,0.85,0.84,0.73,0.68,0.53,0.58,0.54,0.69,0.82,0.9,0.72,0.67]},"punk":{"K":[0.95,0.46,0.7,0.52,0.97,0.54,0.72,0.54,0.81,0.51,0.7,0.45,0.97,0.55,0.76,0.48],"S":[0.66,0.42,0.79,0.48,0.68,0.5,0.83,0.47,0.6,0.48,0.9,0.46,0.84,0.47,0.85,0.45],"H":[0.75,0.66,0.68,0.65,0.76,0.41,0.73,0.41,0.77,0.52,0.88,0.48,0.91,0.38,0.71,0.52]},"rock":{"K":[0.95,0.53,0.72,0.55,0.67,0.46,0.75,0.45,0.89,0.41,0.66,0.47,0.66,0.43,0.32,0.49],"S":[0.71,0.47,0.43,0.44,0.91,0.46,0.47,0.34,0.75,0.32,0.36,0.34,0.96,0.38,0.37,0.51],"H":[0.79,0.41,0.63,0.5,0.91,0.36,0.65,0.54,0.91,0.51,0.62,0.45,0.88,0.44,0.64,0.52]},"blues":{"K":[1.0,0.21,0.2,0.23,0.46,0.16,0.33,0.37,0.76,0.24,0.58,0.45,0.58,0.14,0.54,0.32],"S":[0.54,0.18,0.26,0.23,0.84,0.3,0.29,0.23,0.45,0.24,0.34,0.32,1.0,0.26,0.27,0.21],"H":[0.62,0.12,0.29,0.19,1.0,0.3,0.32,0.16,0.64,0.2,0.33,0.24,0.95,0.24,0.28,0.17]},"newwave":{"K":[1.0,0.64,0.45,0.56,0.77,0.65,0.53,0.62,0.93,0.67,0.5,0.6,0.79,0.49,0.51,0.63],"S":[0.63,0.4,0.4,0.5,0.91,0.75,0.45,0.45,0.57,0.42,0.44,0.56,0.99,0.72,0.42,0.49],"H":[0.6,0.5,0.57,0.69,0.8,0.53,0.63,0.5,0.51,0.52,0.63,0.63,0.72,0.65,0.68,0.64]},"pop":{"K":[0.93,0.38,0.29,0.18,0.62,0.44,0.55,0.28,0.84,0.35,0.32,0.18,0.56,0.4,0.78,0.27],"S":[0.54,0.49,0.47,0.38,1.0,0.43,0.55,0.28,0.45,0.64,0.55,0.36,0.96,0.44,0.53,0.27],"H":[0.62,0.51,0.78,0.47,0.85,0.52,0.82,0.41,0.59,0.52,0.76,0.4,0.88,0.44,0.81,0.41]},"breakbeat":{"K":[0.97,0.37,0.26,0.56,0.32,0.26,0.45,0.24,0.93,0.3,0.1,0.42,0.27,0.2,0.29,0.32],"S":[0.59,0.5,0.58,0.6,1.0,0.38,0.41,0.41,0.65,0.48,0.46,0.48,0.92,0.35,0.43,0.41],"H":[0.7,0.55,0.78,0.41,1.0,0.38,0.57,0.51,0.63,0.52,0.78,0.35,0.82,0.33,0.48,0.43]}};
E.TOGETHER_CLUB = ['techno', 'house', 'trance', 'minimal', 'club', 'garage', 'acid', 'eurodance', 'ebm', 'dubtechno'];
E.TOGETHER_LOOP = ['hiphop', 'triphop', 'breakbeat', 'chillout', 'dub', 'divine', 'free', 'ambient'];
E.shapeOf = (g) => E.SHAPE[g] || E.SHAPE[E.TOGETHER_CLUB.includes(g) ? 'house' : E.TOGETHER_LOOP.includes(g) ? 'hiphop' : E.BAND_HATS.includes(g) ? 'rock' : 'house'];
// the plans of the guest and the hat are not chosen from a list: each song throws its own start and then lets it grow phrase by phrase,
// every phrase keeps most of the last one and mutates a little (a later entry, a longer stay, another way in), so a track develops
// like a living thing and no two tracks walk the same road
E.guestPlan = function (song, si, pi) {
  const make = (r) => { const n = r.chance(0.2) ? 0 : r.chance(0.65) ? 1 : 2, ap = [];
    for (let i = 0; i < n; i++) ap.push({ start: pickW(r, { 0: 0.3, 1: 0.4, 2: 0.6, 3: 0.8, 4: 1, 5: 1.2, 6: 1.4, 7: 1 }) | 0, len: 1 + r.int(3), style: r.pick(['sneak', 'full', 'answer', 'sparse', 'full']), mask: r.int(65536) | 0x1010 });
    return { ap, land: r.chance(0.5) }; };
  let plan = make(rng(hash(song.seed, 'gplan', si)));
  for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'gplan', si, p)); if (!r.chance(0.55)) continue; plan = JSON.parse(JSON.stringify(plan));
    const what = r.int(5), a = plan.ap.length ? r.pick(plan.ap) : null;
    if (what === 0 && a) a.start = clamp(a.start + r.pick([-2, -1, 1, 2]), 0, 7); else if (what === 1 && a) a.len = clamp(a.len + r.pick([-1, 1]), 1, 4);
    else if (what === 2 && a) { a.style = r.pick(['sneak', 'full', 'answer', 'sparse']); a.mask = r.int(65536) | 0x1010; } else if (what === 3) plan.land = !plan.land;
    else if (plan.ap.length < 2) plan.ap.push(make(r).ap[0] || { start: 6, len: 2, style: 'sneak', mask: 0x5555 }); else plan.ap.shift(); }
  return plan;
};
E.hatPlan = function (song, si, pi, fam) {
  // in hip hop and trip hop the hats carry the nod: they may thin out, they do not leave
  const lo = fam === 'club' ? 0 : 1, hi = 3, make = (r) => { const out = []; let lv = lo + 1 + r.int(hi - lo); const mv = fam === 'band' ? [-1, 0, 1] : [-1, 0, 0, 0, 1]; for (let b = 0; b < 8; b++) { lv = clamp(lv + r.pick(mv), lo, hi); if (lv === 0 && out[b - 1] === 0) lv = 1; out.push(lv); } return out; };
  let plan = make(rng(hash(song.seed, 'hplan', si)));
  for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'hplan', si, p)); plan = plan.slice(); const n = r.int(3); for (let i = 0; i < n; i++) { const b = r.int(8); plan[b] = clamp(plan[b] + r.pick([-1, 1]), lo, hi); } }
  return plan;
};
// a band drummer has habits of his own, and they grow through the song too: where the hat opens up, where the foot finds an extra spot,
// how many ghost notes the left hand drops in. Each song throws its own and every phrase keeps most and changes a little
E.bandPlan = function (song, si, pi) {
  const make = (r) => ({ oh: r.pick([14, 6, 10, 15, 7, 2]), ohRate: r() * 0.9, kick: r.pick([3, 6, 7, 10, 11, 14]), kRate: r() * 0.7, ghost: r() * 0.9, gsteps: r.pick([[3, 11], [7, 15], [3, 15], [11, 13], [5, 13], [1, 9]]) });
  let plan = make(rng(hash(song.seed, 'bplan', si)));
  for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'bplan', si, p)); if (!r.chance(0.6)) continue; plan = Object.assign({}, plan); const f = make(r), key = r.pick(Object.keys(f)); plan[key] = typeof f[key] === 'number' && key.endsWith('Rate') || key === 'ghost' ? clamp(plan[key] + (r() - 0.5) * 0.4, 0, 0.8) : f[key]; }
  return plan;
};
E.ohPlan = function (song, si, pi) { // the open hat walks its own road too: away, a few, all of them
  const make = (r) => { const out = []; let lv = r.int(3); for (let b = 0; b < 8; b++) { lv = clamp(lv + r.pick([-1, 0, 1]), 0, 2); out.push(lv); } return out; };
  let plan = make(rng(hash(song.seed, 'ohplan', si)));
  for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'ohplan', si, p)); plan = plan.slice(); const n = 1 + r.int(2); for (let i = 0; i < n; i++) { const b = r.int(8); plan[b] = clamp(plan[b] + r.pick([-1, 1]), 0, 2); } }
  return plan;
};
// drum and bass keeps its own loop (approved by ear), and gets the same life on top of it: the guest on the fourth and eighth bar decides
// each phrase again whether it comes and what it keeps, the intro grows its hats, the hat takes a breath before a turn now and then,
// and every voice has a velocity story: the phrase grows towards its turn, a slow tide of its own, the snare leans on the two or the four per song
E.dnbTogether = function (song, si, sec, inBar, lanes, type, nextSec) {
  const N = 16, k = inBar % 8, pi = Math.floor(inBar / 8), turn = inBar === sec.bars - 1 && !!nextSec, H = lanes[HH], P = lanes[PC], KL = lanes[K], S2 = lanes[SN];
  if (P && (k === 3 || k === 7) && !turn && type !== 'break') { const gr = rng(hash(song.seed, 'dnbguest', si, pi, k)); if (!(k === 7 ? gr.chance(0.8) : gr.chance(0.55))) P.fill(0);
    else { const on = P.map((v, s) => (v ? s : -1)).filter((s) => s >= 0); if (on.length > 3) { const drop = gr.int(Math.floor(on.length / 2) + 1); for (let i = 0; i < drop; i++) P[gr.pick(on)] = 0; } } }
  if (H && type === 'intro') { const on = H.map((v, s) => (v ? s : -1)).filter((s) => s >= 0), ord = on.slice(), r0 = rng(hash(song.seed, 'dnbintro')); for (let i = ord.length - 1; i > 0; i--) { const j = r0.int(i + 1); [ord[i], ord[j]] = [ord[j], ord[i]]; }
    const keep = new Set(ord.slice(0, Math.max(2, Math.round(on.length * (0.35 + 0.65 * (inBar + 1) / sec.bars))))); on.forEach((s) => { if (!keep.has(s)) H[s] = 0; }); }
  if (H && k === 7 && !turn && type !== 'break' && type !== 'intro' && rng(hash(song.seed, 'dnbbreath', si, pi)).chance(0.4)) for (let s = 12; s < N; s++) H[s] = 0;
  const far = sec.bars > 1 ? inBar / (sec.bars - 1) : 1, hotd = type === 'drop' || type === 'chorus';
  if (H && hotd && sec.bars >= 16 && inBar < 8 && rng(hash(song.seed, 'dnblean', si)).chance(0.6)) for (let s = 1; s < N; s += 2) H[s] = 0; // the drop enters lean: the soft sixteenths come in with the second phrase
  if (lanes[OH] && hotd && far > 0.7 && !turn && k % 2 === 1 && k !== 7 && rng(hash(song.seed, 'dnbopen', si, pi)).chance(E.isTop(song, si) ? 0.9 : 0.45)) { lanes[OH][14] = 74; if (H) { H[14] = 0; H[15] = 0; } } // and it opens up towards its end
  const tide = (role, amp, per) => smoothNoise(hash(song.seed, 'dtide', role), (si * 64 + inBar) / per) * amp, arc = [0, 0, 1, 1, 2, 3, 4, 2][k] * 1.2 + (hotd ? far * 6 - 3 : 0);
  const fb = rng(hash(song.seed, 'dfoot', si, inBar)), heavy = rng(hash(song.seed, 'dsnare'))() < 0.5 ? 4 : 12, tilt = rng(hash(song.seed, 'dhat', si, pi)).pick([-6, 0, 6]);
  for (let s = 0; s < N; s++) { if (KL[s] >= 80) KL[s] = clamp(Math.round(KL[s] - 6 + arc + tide('k', 4, 5) + fb.int(9) - 4), 78, inBar === 0 && s === 0 ? 124 : 118);
    if (S2[s] >= 90) S2[s] = clamp(Math.round(112 + (s === heavy ? 6 : 0) + arc + tide('s', 5, 6) + fb.int(7) - 3), 96, 124);
    if (H && H[s]) H[s] = clamp(Math.round(H[s] + tide('h', 6, 4) + (s % 4 === 2 ? tilt : s % 2 === 0 ? -tilt / 2 : 0) - (k === 7 ? 4 : 0)), 20, 118); }
};
E.together = function (song, si, sec, inBar, lanes, type, nextSec) {
  const g = song.genre, N = 16; if (type === 'fill') return; if (E.dnbOn(song) || g === 'dnb') { E.dnbTogether(song, si, sec, inBar, lanes, type, nextSec); return; } const groove = !['intro', 'outro', 'break'].includes(type); // the guest rule holds everywhere, the hat and the answer only in the groove
  const fam = E.TOGETHER_CLUB.includes(g) ? 'club' : E.TOGETHER_LOOP.includes(g) ? 'loop' : 'band';
  const k = inBar % 8, turn = inBar === sec.bars - 1 && !!nextSec, H = lanes[HH], O = lanes[OH];
  const strong = (s) => (lanes[K][s] >= 90) || (lanes[SN][s] >= 80) || (lanes[CP] && lanes[CP][s] >= 80);
  // the guests: Flex 1 and every extra kit voice that folds onto it
  const kit = E.kitOf(song), guests = [PC]; if (kit && kit.fold) kit.fold.forEach((f, li) => { if (li >= 8 && f === PC) guests.push(li); });
  const pi = Math.floor(inBar / 8), gp = E.guestPlan(song, si, pi), prevLand = inBar > 0 && k === 0 && E.guestPlan(song, si, pi - 1).land;
  const guestOn = (s) => { if (type === 'intro') return inBar >= sec.bars - 2 && (inBar === sec.bars - 1 || s % 4 === 3); if (prevLand && s < 4) return true; const a = gp.ap.find((x) => k >= x.start && k < x.start + x.len); if (!a) return false;
    return a.style === 'sneak' ? (k > a.start || s % 4 === 1 || s % 4 === 3) : a.style === 'answer' ? s >= 8 : a.style === 'sparse' ? !!(a.mask >> s & 1) : true; };
  let guestPlays = false;
  if (turn && fam !== 'band') for (const li of guests) { const L = lanes[li]; if (L) for (let s = 0; s < 14; s++) L[s] = 0; } // under a fill the guest keeps quiet; in a band fill Flex 1 is the tom
  if (!turn) for (const li of guests) { const L = lanes[li]; if (!L) continue; for (let s = 0; s < N; s++) if (L[s] && (!guestOn(s) || strong(s) && s !== 0)) L[s] = 0; if (L.some(Boolean)) guestPlays = true; }
  // the closed hat breathes with the phrase and makes room for the guest
  if (groove && H && H.some(Boolean) && !turn && type !== 'build') {
    let lv = E.hatPlan(song, si, pi, fam)[k] - (guestPlays ? 1 : 0) + (E.isTop(song, si) && inBar >= sec.bars / 2 ? 1 : 0); lv = clamp(lv, fam === 'club' ? 0 : 1, 3); // the hat walks its own road and steps back while the guest talks
    const keep = lv === 3 ? () => true : lv === 2 ? (s) => s % 2 === 0 : lv === 1 ? (fam === 'club' ? (s) => s % 4 === 2 : (s) => s % 4 === 0 || s % 4 === 2) : () => false;
    for (let s = 0; s < N; s++) if (H[s] && !keep(s)) H[s] = 0;
  }
  if (type === 'intro' && E.arrives(song) && !E.beatAlone(song) && sec.bars >= 4 && inBar >= sec.bars / 2 && !turn && lanes[HH] && lanes[HH].some(Boolean) && !lanes[K].some((v) => v >= 60)) { // the foot comes in halfway the intro: first the one, then its own figure, and the snare looks round the corner
    const fr = rng(hash(song.seed, 'introfoot')), p2 = (inBar - sec.bars / 2) / (sec.bars / 2), figure = fr.pick([[0, 10], [0, 7, 10], [0, 3, 10], [0, 6, 10], [0, 7]]); figure.forEach((s, i) => { if (i === 0 || p2 >= 0.25) lanes[K][s] = Math.round((i ? 78 : 98) + p2 * 14 + fr.int(7)); });
    if (p2 >= 0.5 && lanes[SN] && fr.chance(0.7)) lanes[SN][12] = Math.max(lanes[SN][12] || 0, 84); }
  if (O && O.some(Boolean) && !turn && type !== 'build' && type !== 'break') { // the open hat (F1 on XO) walks its own road, in the intro and the outro too
    if (type === 'intro' || type === 'outro') { // a story, not dice: the intro grows the open hat one hit at a time on the same spots, the outro lets them go again
      const on = O.map((v, s) => (v ? s : -1)).filter((s) => s >= 0), ord = on.slice(), orr0 = rng(hash(song.seed, 'ohstory', g)); for (let i = ord.length - 1; i > 0; i--) { const j = orr0.int(i + 1); [ord[i], ord[j]] = [ord[j], ord[i]]; }
      const p = type === 'intro' ? (inBar + 1) / sec.bars : 1 - inBar / sec.bars, keepN = Math.max(1, Math.round(on.length * p)), kept = new Set(ord.slice(0, keepN)); on.forEach((s) => { if (!kept.has(s)) O[s] = 0; });
    } else {
    const ol = clamp(E.ohPlan(song, si, pi)[k] - (guestPlays ? 1 : 0), fam === 'loop' ? 1 : 0, 2), orr = rng(hash(song.seed, 'ohbar', si, inBar));
    if (ol === 0) O.fill(0); else if (ol === 1) { const on = O.map((v, s) => (v ? s : -1)).filter((s) => s >= 0); const keepN = 1 + orr.int(Math.max(1, Math.ceil(on.length / 2))); const kept = new Set(); while (kept.size < Math.min(keepN, on.length)) kept.add(orr.pick(on)); on.forEach((s) => { if (!kept.has(s)) O[s] = 0; }); }
    if (!O.some(Boolean) && H && !H.some(Boolean)) for (let s = 2; s < N; s += 4) H[s] = 60; } } // never both hats away at once: one keeps the time
  if (groove && fam === 'band' && !turn && type !== 'build') { const bp = E.bandPlan(song, si, pi), br = rng(hash(song.seed, 'bandbar', si, inBar)), S2 = lanes[SN];
    if (O && br.chance(bp.ohRate) && !lanes[K][bp.oh] && !(S2[bp.oh] >= 80)) { O[bp.oh] = Math.max(O[bp.oh] || 0, 70 + br.int(20)); if (H) H[bp.oh] = 0; } // the hat opens where this drummer likes it
    if (br.chance(bp.kRate) && !lanes[K][bp.kick] && !(S2[bp.kick] >= 60) && !lanes[K][bp.kick - 1]) lanes[K][bp.kick] = 84 + br.int(14); // the foot finds its own extra spot
    bp.gsteps.forEach((st) => { if (br.chance(bp.ghost) && !S2[st] && !lanes[K][st]) S2[st] = 28 + br.int(16); }); } // the left hand drops its ghosts
  if (type === 'break') { // the break is a conversation, not a pause with a clap: the hats throw a figure, the next bar answers it changed,
    // the snare or clap answers the hats instead of counting two and four, ghosts grow towards the end, the open hat speaks now and then and the guest talks in between
    const p = sec.bars > 1 ? inBar / (sec.bars - 1) : 1, A = inBar % 2 === 0, tr = rng(hash(song.seed, 'talk', si, Math.floor(inBar / 2))), S2 = lanes[SN], C2 = lanes[CP], P = lanes[PC];
    const free = (s) => s >= 0 && s < N && !lanes[K][s] && !S2[s] && !(C2 && C2[s]);
    if (H) { const pool = [...Array(16).keys()].filter((s) => s % 2 === 0 || tr.chance(0.4)), fig = [], n = 3 + tr.int(3) + Math.round(p * 3); while (fig.length < n && pool.length) fig.push(pool.splice(tr.int(pool.length), 1)[0]);
      const shift = tr.pick([0, 2, 4, 14]); H.fill(0); fig.forEach((s0) => { const s = A ? s0 : (s0 + shift) % 16; if (!A && tr.chance(0.3)) return; H[s] = s % 4 === 2 ? 62 + tr.int(14) : s % 2 ? 32 + tr.int(14) : 46 + tr.int(14); }); }
    const bk = C2 && C2.some((v) => v >= 70) ? C2 : S2, had = bk.some((v) => v >= 70); for (let s = 0; s < N; s++) if (bk[s] >= 70) bk[s] = 0;
    if (had) { if (!A) { const sp = [12, 14, 10, 7, 15].filter(free); if (sp.length) bk[tr.pick(sp)] = 68 + Math.round(p * 30) + tr.int(8); } else if (tr.chance(0.3 + 0.4 * p)) { const sp = [4, 6, 9].filter(free); if (sp.length) bk[tr.pick(sp)] = 54 + tr.int(12); } }
    const gh = Math.round(p * 4 * tr()); for (let i = 0; i < gh; i++) { const st = 1 + 2 * tr.int(8); if (free(st)) S2[st] = 28 + tr.int(16); }
    if (O) { O.fill(0); if (tr.chance(0.5)) { const st = tr.pick([2, 6, 10, 14]); if (!(H && H[st])) O[st] = 68 + tr.int(16); } }
    if (P && tr.chance(0.35 + 0.4 * p)) { const sp = [1, 3, 5, 7, 9, 11, 13, 15].filter((s) => free(s) && !(H && H[s])), m = 1 + tr.int(3); for (let i = 0; i < m && sp.length; i++) P[sp.splice(tr.int(sp.length), 1)[0]] = 40 + tr.int(22); }
  }
  if (groove && fam !== 'band' && sec.bars >= 24 && pi > 0 && k <= 5 && !turn && type !== 'build') { // a long section peels a layer for a phrase now and then, like a DJ: the clap in the club genres, the hats in hip hop and trip hop
    const peel = (p) => p > 0 && rng(hash(song.seed, 'peel', si, p))() < 0.28; if (peel(pi) && !peel(pi - 1)) { if (fam === 'club') { const L = lanes[CP] && lanes[CP].some((v) => v >= 70) ? lanes[CP] : lanes[SN]; for (let s = 0; s < N; s++) if (L[s] >= 70) L[s] = 0; } else { if (lanes[K2]) lanes[K2].fill(0); if (lanes[OH]) lanes[OH].fill(0); if (H) for (let s = 1; s < N; s += 2) H[s] = 0; } } } // hip hop and trip hop peel the extras, never the nod
  if (groove && !turn && H && H.some(Boolean)) { // the hats play, not tick (every genre; drum and bass has its own road): each phrase the hand picks two ways of playing, grown from the last phrase,
    // and they talk with the snare, Flex 1 and Flex 2 (his trip hop test 094: E1 and F1 only ticked)
    const ALL = ['openclose', 'pickup', 'shift', 'answer', 'flex2'], TALK = ['openclose', 'openclose', 'answer', 'flex2'], r0 = rng(hash(song.seed, 'hatplay', si)), orn = [r0.pick(TALK), r0.pick(ALL)]; // one of the two always talks with another voice
    for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'hatplay', si, p)); if (r.chance(0.6)) { const w = r.int(2); orn[w] = r.pick(w === 0 ? TALK : ALL); } }
    const hr = rng(hash(song.seed, 'hatbar', si, inBar)), S2 = lanes[SN], KK = lanes[K], X = lanes[CR], P = lanes[PC];
    for (const o of new Set(orn)) {
      if (o === 'openclose' && O) { const st = hr.pick([6, 14]); if (!KK[st] && !S2[st]) { O[st] = 78 + hr.int(14); H[st] = 0; if (st + 1 < N) H[st + 1] = 0; } } // F1 breathes open on the and before the snare, E1 closes it
      else if (o === 'pickup') { [3, 11, 15, 7].forEach((st) => { if (!H[st] && !KK[st] && !S2[st] && hr.chance(0.5)) H[st] = 40 + hr.int(14); }); } // soft sixteenths that walk into the snare
      else if (o === 'shift') { for (let s = 0; s < N; s++) if (H[s]) H[s] = s % 4 === 2 ? Math.min(118, H[s] + 16) : s % 4 === 0 ? Math.max(30, H[s] - 14) : H[s]; } // the hand leans on the and for a phrase
      else if (o === 'answer' && P && inBar % 2 === 1) { for (let s = 12; s < N; s++) H[s] = 0; [13, 15].forEach((st) => { if (!KK[st] && !S2[st]) P[st] = 56 + hr.int(18); }); } // the hats rest on four, Flex 1 answers
      else if (o === 'flex2' && X && song.parts.beat.plugin === 'xo' && hr.chance(0.5)) { const st = hr.pick([7, 10, 15]); if (!X[st] && !KK[st]) X[st] = 48 + hr.int(16); } } // a soft touch of Flex 2 between the beats (XO only, on other kits that pad is a crash)
    [4, 12].filter((s) => S2[s] >= 80).forEach((s) => { if (H[s - 1]) H[s - 1] = Math.max(28, H[s - 1] - 10); if (s + 2 < N && H[s + 2]) H[s + 2] = Math.min(118, H[s + 2] + 6); }); } // around the snare: softer just before it, a touch louder just after
  // the arc of the track (his trip hop test 097: a good base, and nothing happens, only time passing). Every section has its own kick figure and a
  // returning section grows; the verse is lean and the chorus opens up; into a chorus or a drop the track does something (a stop, a cut, a bar of
  // only kick and snare), each song picks its own and not every time; the intro lets the layers in one by one
  const occ = song.sections.slice(0, si).filter((x) => x.type === type).length;
  if (groove && !turn) { const KK = lanes[K];
    if (fam !== 'club') { const fr = rng(hash(song.seed, 'secfig', type)), spots = [3, 6, 7, 10, 11, 13, 14].filter((s) => !(lanes[SN][s] >= 70) && !(lanes[CP] && lanes[CP][s] >= 70));
      if (type === 'verse') { const extra = KK.map((v, s) => (v && s !== 0 && s !== 8 ? s : -1)).filter((s) => s >= 0); if (extra.length > 1 && fr.chance(0.7)) KK[fr.pick(extra)] = 0; }
      else if (type === 'chorus' || type === 'drop') { const n = 1 + (fr.chance(0.5) ? 1 : 0) + Math.min(occ, 1), ord = spots.slice(); for (let i = ord.length - 1; i > 0; i--) { const j = fr.int(i + 1); [ord[i], ord[j]] = [ord[j], ord[i]]; }
        let added = 0; for (const s of ord) { if (added >= n) break; if (!KK[s] && !KK[s - 1] && !KK[s + 1]) { KK[s] = 96; added++; } } } }
    else if ((type === 'chorus' || type === 'drop') && lanes[K2]) { const fr = rng(hash(song.seed, 'secfig2', type)), pat = fr.pick([[3, 11], [6, 14], [7, 15], [2, 10], [3, 7, 11, 15]]); pat.slice(0, occ ? pat.length : Math.max(1, pat.length - 1)).forEach((s) => { if (!KK[s]) lanes[K2][s] = Math.max(lanes[K2][s] || 0, 70 + fr.int(16)); }); } // four on the floor stays, the chorus brings the second kick
    if (fam === 'club' && (type === 'drop' || type === 'chorus') && pi === 0 && sec.bars > 8) { if (lanes[K2]) lanes[K2].fill(0); if (O) for (let s = 8; s < N; s++) O[s] = 0; if (H && occ === 0) for (let s = 1; s < N; s += 2) H[s] = 0; } // a club drop enters lean for a phrase and then opens up, the first drop leaner than the next
    if (type === 'verse') { if (O && rng(hash(song.seed, 'vlean', si, inBar)).chance(0.6)) O.fill(0); if (lanes[PC] && k !== 6 && k !== 7) lanes[PC].fill(0); }
    if ((type === 'chorus' || type === 'drop') && O && fam !== 'club') [6, 14].forEach((s) => { if (!O[s] && !KK[s] && !(lanes[SN][s] >= 70)) { O[s] = 74; if (H) H[s] = 0; } }); }
  if (groove && !turn && fam !== 'club') { // the kick speaks in sentences (his trip hop test 098: one figure for sixteen bars put him to sleep): the second bar answers the first,
    // bar four and eight of a phrase say something bigger, and the words change from phrase to phrase
    const KK = lanes[K], SNL = lanes[SN], CPL = lanes[CP], free = (s) => s > 0 && s < N && !KK[s] && !(SNL[s] >= 70) && !(CPL && CPL[s] >= 70);
    const kr = rng(hash(song.seed, 'kicksent', si, pi)), ops = ['pick15', 'pick7', 'shift', 'drop', 'double', 'pick3'], say = (op) => {
      const on = KK.map((v, s) => (v && s > 0 ? s : -1)).filter((s) => s >= 0);
      if (op === 'pick15' && free(15)) KK[15] = 90; else if (op === 'pick7' && free(7)) KK[7] = 92; else if (op === 'pick3' && free(3)) KK[3] = 90;
      else if (op === 'shift' && on.length) { const s = on[on.length - 1]; if (free(s + 1)) { KK[s + 1] = KK[s]; KK[s] = 0; } }
      else if (op === 'drop' && on.length > 1) KK[kr.pick(on)] = 0; else if (op === 'double' && on.length) { const s = kr.pick(on); if (free(s + 1)) KK[s + 1] = Math.round(KK[s] * 0.85); } };
    const answer = kr.pick(ops), big = [kr.pick(ops), kr.pick(ops)];
    if (inBar % 2 === 1) say(answer); if (k === 3 || k === 7) big.forEach(say); }
  if (turn && nextSec && (nextSec.type === 'chorus' || nextSec.type === 'drop')) { const mr = rng(hash(song.seed, 'moment', si)), m = mr.pick(['stop', 'stop', 'cut', 'break', 'none']);
    if (m === 'stop') { for (let s = 12; s < N; s++) lanes.forEach((L, li) => { if (L && li !== CR) L[s] = 0; }); if (mr.chance(0.5)) lanes[SN][15] = 100; } // a beat of silence before the one
    else if (m === 'cut') { for (let s = 8; s < N; s++) lanes.forEach((L, li) => { if (L && li !== SN && li !== CP && li !== CR) L[s] = 0; }); } // half a bar of only the snare
    else if (m === 'break') lanes.forEach((L, li) => { if (L && li !== K && li !== SN && li !== CP) L.fill(0); }); } // a bar of only kick and snare
  if (type === 'intro' && fam !== 'club') { const p = (inBar + 1) / sec.bars, ir = rng(hash(song.seed, 'introlayers')), order = [[HH, OH], [K], [SN, CP], [K2, PC]]; if (ir.chance(0.5)) [order[0], order[1]] = [order[1], order[0]];
    order.slice(Math.max(1, Math.ceil(p * 4))).forEach((grp) => grp.forEach((li) => { if (lanes[li]) lanes[li].fill(0); })); }
  // the gaps: one voice per spot
  if (H) for (let s = 0; s < N; s++) { if (H[s] && O && O[s]) H[s] = 0; if (fam === 'club' && H[s] && lanes[K][s] >= 90) H[s] = 0; }
  // the second bar answers the first
  if (groove && fam !== 'band' && inBar % 2 === 1 && (k === 1 || k === 3 || k === 5) && !turn) {
    const r = rng(hash(song.seed, 'answer', g, si, pi)), bk = lanes[CP] && lanes[CP][12] >= 70 ? CP : lanes[SN][12] >= 70 ? SN : -1; // the answer is thrown again every phrase, from the gaps that are really there
    const free = (s) => !lanes[K][s] && !lanes[SN][s] && !(lanes[CP] && lanes[CP][s]);
    if (bk >= 0 && r.chance(0.65)) { const spots = [15, 14, 13, 11, 7, 3].filter(free); if (spots.length) lanes[bk][r.pick(spots)] = 40 + r.int(14); }
    if (H && H.filter(Boolean).length >= 3 && r.chance(0.7)) { const top = Math.max(...H), gs = [1, 3, 5, 7, 9, 11, 13, 15].filter((s) => !H[s] && !lanes[K][s] && !(O && O[s])); if (gs.length) H[r.pick(gs)] = Math.max(22, Math.round(top * (0.4 + r() * 0.2))); }
  }
  // every voice its own world, every track again (no cookie cutter): the genre gives the measured weight of each step, each song draws
  // a hand per voice from it (how deep the soft notes go, where the accents fall, a slow tide of its own), the section sets the level,
  // and the voices listen to each other: when the kick swells the hats and the backbeat give it room, the backbeat lifts into the turn,
  // the hats step back while the guest talks. Full velocity on kick 1 is kept for the landing of a chorus or a drop
  const sh = E.shapeOf(g), lvl = ((E.DENSITY[type] != null ? E.DENSITY[type] : 0.7) - 0.85), /* verse leaner, chorus fuller */ land = inBar === 0 && (type === 'chorus' || type === 'drop');
  const hand = (role) => { const h = rng(hash(song.seed, 'hand', role, g)); return { h, tide: 2 + h.int(6), amp: 3 + h.int(4), depth: h.int(10) }; };
  const tideOf = (role, hd) => smoothNoise(hash(song.seed, 'tide', role), (si * 64 + inBar) / hd.tide) * hd.amp;
  // kick 1: a foot, not a machine. Every bar the foot decides again per beat: strong, medium or soft, the one leans strong, the song tilts the odds,
  // never the same figure for long and never three the same in a row; the tide and the section still carry it. Only a landing hits full
  const KL = lanes[K], kh = hand('kick'), LEANS = [[1, 0.6, 0.85, 0.55], [1, 0.5, 0.7, 0.68], [0.94, 0.7, 1, 0.62], [1, 0.78, 0.82, 0.74], [1, 0.62, 0.92, 0.8]];
  const lean = kh.h.pick(LEANS), top = 110 + kh.h.int(7), kFlow = tideOf('kick', kh), kb = rng(hash(song.seed, 'foot', si, inBar));
  const motif = (() => { const m0 = rng(hash(song.seed, 'footmotif', si)), m = []; for (let b = 0; b < 4; b++) { const w = lean[b], ps = b === 0 ? 0.75 : 0.12 + 0.45 * (w - 0.5), x = m0(); m.push(x < ps ? 2 : x < ps + 0.45 ? 1 : 0); }
    if (m[1] === m[2] && m[2] === m[3]) m[1 + m0.int(3)] = (m[1] + 1 + m0.int(2)) % 3; m[0] = Math.max(m[0], 1);
    for (let p = 1; p <= pi; p++) { const r = rng(hash(song.seed, 'footmotif', si, p)); if (r.chance(0.6)) { const b = 1 + r.int(3); m[b] = (m[b] + 1 + r.int(2)) % 3; } } return m; })(); // the foot's motif for this phrase, grown out of the last one
  const cats = motif.slice(); if (k === 2 || k === 6) { const b = 1 + kb.int(3); cats[b] = (cats[b] + 1 + kb.int(2)) % 3; } if (k === 7 && !turn) cats[3] = Math.max(0, cats[3] - 1); // bar 3 and 7 vary it, the last beat of the phrase takes a breath before the one
  const arc = [0, 0, 1, 1, 2, 3, 4, 2][k] * 1.5; // the phrase grows towards its turn
  for (let s = 0; s < N; s++) { const v = KL[s]; if (!v || v < 80) continue; if (land && s === 0) { KL[s] = 127; continue; }
    const c = s % 4 === 0 ? cats[s / 4] : s % 4 === 2 ? 1 : 0, base = (c === 2 ? top + kb.int(3) : c === 1 ? top - 10 - kb.int(3) : top - 21 - kb.int(4)) + (s % 4 ? kb.int(11) - 5 : 0); // the and leans medium, the sixteenths softer, each kick between the beats its own touch
    KL[s] = clamp(Math.round(base + lvl * 40 + kFlow + arc), 74, 118); }
  // the others: an accent figure per hand, mixed with the genre's measured shape, plus its own tide and what it hears
  const ACC = { // where a hand leans inside one beat (four sixteenths)
    hat: [[1, 0.55, 0.8, 0.6], [0.6, 0.5, 1, 0.55], [0.8, 0.6, 0.7, 1], [1, 0.7, 1, 0.7], [0.7, 0.8, 0.9, 1]],
    back: [[1, 0.5, 0.7, 0.6], [1, 0.6, 0.6, 0.8], [1, 0.45, 0.8, 0.5]],
    open: [[0.7, 0.6, 1, 0.6], [1, 0.6, 0.9, 0.7], [0.8, 0.7, 1, 0.9]],
    guest: [[0.6, 1, 0.7, 0.9], [1, 0.6, 0.9, 0.7], [0.7, 0.8, 1, 0.6]] };
  const voices = [[SN, 'back', 'S'], [CP, 'back', 'S'], [HH, 'hat', 'H'], [OH, 'open', 'H'], [PC, 'guest', 'H'], [K2, 'back', 'K']];
  const backLift = (k === 7 && !turn ? 4 : 0) - kFlow * 0.4, hatRoom = -kFlow * 0.5 - (guestPlays ? 5 : 0);
  for (const [li, role, key] of voices) { const L = lanes[li]; if (!L || !L.some(Boolean)) continue;
    const hd = hand(role + li), acc = hd.h.pick(ACC[role]), gs = sh[key], gmean = gs.reduce((a, b) => a + b, 0) / gs.length || 0.01;
    const depth = (role === 'hat' ? 16 : role === 'back' ? 10 : 12) + hd.depth, tide = tideOf(role + li, hd);
    const hear = role === 'back' ? backLift : role === 'hat' || role === 'open' ? hatRoom : 0;
    const back2or4 = role === 'back' && hd.h.chance(0.5) ? 12 : 4; // some drummers hit the four harder, some the two
    for (let s = 0; s < N; s++) { const v = L[s]; if (!v) continue;
      const w = 0.6 * acc[s % 4] + 0.4 * clamp(gs[s] / gmean / 1.6, 0.3, 1);
      let off = depth * (w - 0.75) + lvl * 30 + tide + hear; if (role === 'back' && s === back2or4 && v >= 80) off += 4;
      const ghost = v < 50 ? 0.35 : 1; L[s] = clamp(Math.round(v + off * ghost), 12, 124); } }
  if (H) { const on = H.map((v, s) => (v >= 35 ? s : -1)).filter((s) => s >= 0); // a flat hat does not make a head nod: where the hats in a bar sit within 35 of each other, the beat gets the accent, the and a little less, the sixteenths whisper
    if (on.length >= 3) { const vs = on.map((s) => H[s]), top = Math.max(...vs); if (top - Math.min(...vs) < 35) on.forEach((s) => { const base = s % 4 === 0 ? top : s % 2 === 0 ? top - 22 : top - 42; H[s] = clamp(Math.round(base * 0.65 + H[s] * 0.35), 30, 124); }); } }
  if (g === 'triphop') { // trip hop goes all in and still breathes: weight on the beats, contrast between them (a head nods on loud against soft),
    // the hats loud on the beat, lighter on the and, whispering on the sixteenths, and the left hand drops a ghost or two around the snare
    const tg = rng(hash(song.seed, 'thghost', si, inBar));
    for (let s = 0; s < N; s++) { if (KL[s] >= 70) KL[s] = clamp(Math.round(KL[s] + (s === 0 ? 6 : 2)), 84, 124); /* weight, and the foot keeps its story */ if (lanes[SN][s] >= 80 || (s === 4 || s === 12) && lanes[SN][s] >= 40) lanes[SN][s] = clamp(Math.round(lanes[SN][s] * 0.4 + 120 * 0.6), 112, 126); // the backbeat is never shy
      if (H && H[s] >= 35) { const base = s % 4 === 0 ? 92 : s % 2 === 0 ? 70 : 44; H[s] = clamp(Math.round(base * 0.7 + H[s] * 0.3 + tg.int(7) - 3), 34, 104); } if (lanes[OH] && lanes[OH][s] >= 35) lanes[OH][s] = Math.max(lanes[OH][s], 80); }
    if (groove && !turn && !lanes[SN].some((v) => v > 0 && v < 60) && tg.chance(0.75)) { const sp = [3, 7, 9, 11, 14, 15].filter((s) => !lanes[SN][s] && !KL[s]); for (let i = 0, n = 1 + tg.int(2); i < n && sp.length; i++) lanes[SN][sp.splice(tg.int(sp.length), 1)[0]] = 30 + tg.int(16); } }
};
// genres whose reference tracks put the hat on the offbeat: how loud the hat on the beat and the sixteenths between may be next to the offbeat (0 = gone)
E.OFFBEAT_HATS = { techno: { beat: 0, six: 0.4 }, house: { beat: 0.45, six: 0.42 }, trance: { beat: 0.3, six: 0.4 }, minimal: { beat: 0, six: 0.4 }, club: { beat: 0.45, six: 0.42 }, garage: { beat: 0.5, six: 0.5 } };
// the beat's own journey, so it never sits still or stands like a wall:
// hats breathe (accents on the beat, soft sixteenths, a few left out, the same way in the same place of the phrase), an open hat lifts the turn of bar 4 and 8;
// a beat on its own builds its intro layer by layer and lets the layers go in the outro; a build grows from thin to full
E.beatJourney = function (song, sec, inBar, lanes, type, nextSec, alone) {
  const N = 16, H = lanes[HH], pk = E.phraseKey(inBar), r = rng(hash(song.seed, 'journey', sec.type, pk)), calm = type === 'intro' || type === 'outro' || type === 'break';
  if (H && !E.dnbOn(song)) { const on = H.filter(Boolean).length; // drum and bass keeps its own steady hat figure
    if (on >= 10) { const out = []; for (let s = 1; s < N; s += 2) if (H[s] && !(lanes[SN][s] >= 80)) out.push(s);
      const big = type === 'drop' || type === 'chorus', drop = on >= 14 ? (big ? 2 : 3) + r.int(big ? 2 : 3) : on >= 12 ? 1 + r.int(2) : on >= 10 && !big ? 1 : 0; for (let k = 0; k < drop && out.length; k++) H[out.splice(r.int(out.length), 1)[0]] = 0; }
    const top = Math.max(...H, 0), offG = E.OFFBEAT_HATS[song.genre]; if (top) for (let s = 0; s < N; s++) if (H[s]) { const w = offG ? (s % 4 === 2 ? 1 : s % 4 === 0 ? offG.beat : offG.six) : (s % 4 === 0 ? 1 : s % 4 === 2 ? 0.84 : 0.5); H[s] = w ? clamp(Math.round(top * w + (r.int(7) - 3)), 22, 127) : 0; } // the weight of the hat: on the beat in rock and pop, on the offbeat in the club genres (measured in his reference tracks)
    if (lanes[OH] && !calm && (pk[0] === 'V' || pk[0] === 'F') && !lanes[OH].some(Boolean) && !(lanes[SN][14] >= 80)) { lanes[OH][14] = 84; H[14] = 0; H[15] = 0; } }
  if (song.genre === 'dnb') { // the avalanche: the break keeps rolling softly, and at the end of a phrase it hits a rock and splinters
    if (type === 'break') { // the break rolls on softly and builds: from halfway a soft half time snare and a ghost, in the last quarter the kick finds its three-and again
      if (H && H.filter(Boolean).length < 6) for (let s = 0; s < N; s++) if (!H[s]) H[s] = s % 4 === 2 ? 58 : s % 2 ? 34 : 44;
      const k = sec.bars ? inBar / sec.bars : 0; lanes[K] = lanes[K].map((v, s) => (s === 0 ? Math.max(v, 84) : s === 10 && k >= 0.75 ? 80 : 0));
      if (k >= 0.5) { lanes[SN][8] = Math.max(lanes[SN][8], 62 + Math.round(30 * (k - 0.5))); if (!lanes[SN][15]) lanes[SN][15] = 34; } }
    if (pk[0] === 'F' && (type === 'drop' || type === 'chorus')) { lanes[K][10] = 124; [11, 12, 13, 14, 15].forEach((s, i) => { lanes[SN][s] = 70 + i * 10; if (H) H[s] = 0; }); } }
  if (song.genre !== 'dnb' && !calm && song.arr && (pk[0] === 'V' || pk[0] === 'F')) { // the turn of the phrase: the parts underneath answer too, the loop bars stay as they are
    const C = lanes[CP], O = lanes[OH], K2l = lanes[K2];
    if (C && C[12] >= 70 && !C[11] && !lanes[K][11] && (pk[0] === 'F' || r.chance(0.5))) C[11] = Math.round(C[12] * 0.5); // the clap drags into the four
    if (O && pk[0] === 'V') { const on = O.map((v, s) => (v ? s : -1)).filter((s) => s >= 0); (on.length >= 3 ? [on[on.length - 1]] : on).forEach((x) => { O[x] = 0; if (H && !H[x]) H[x] = 52; }); } // the open hat closes for a bar: a breath
    if (K2l && pk[0] === 'F') { let i = 0; for (let s = 0; s < N; s++) if (K2l[s]) { if (i % 2) K2l[s] = 0; i++; } } // the second kick rolls half as much into the turn
  }
  E.counterVoice(song, sec, inBar, lanes, type, alone, pk);
  E.twoBarBreak(song, lanes, pk);
  if (type === 'build' && sec.bars >= 4) { const k = inBar / sec.bars; // thin to full
    if (k < 0.5) { for (let s = 1; s < N; s += 2) { if (H) H[s] = 0; if (lanes[SN][s] < 60) lanes[SN][s] = 0; } if (lanes[K2]) lanes[K2].fill(0); }
    else if (H && k >= 0.75) for (let s = 1; s < N; s += 2) if (!H[s]) H[s] = 40 + Math.round(30 * k); }
  if (alone && type === 'verse') { // alone, the verse holds back so the drop can open up: eighth hats, no ghosts, no second kick
    if (H) for (let s = 1; s < N; s += 2) H[s] = 0; lanes[SN] = lanes[SN].map((v) => (v && v < 60 ? 0 : v)); if (lanes[K2]) lanes[K2].fill(0); }
  if (!alone || !(type === 'intro' || type === 'outro') || sec.bars < 4) return;
  const way = E.aloneWay(song, type === 'intro' ? E.ALONE_IN : E.ALONE_OUT, type === 'intro' ? 'alonein' : 'aloneout');
  if (way && way !== 'layers' && way !== 'hatsfirst' && way !== 'fade' && !(way === 'toms' && sec.bars > 8)) return; // a count, straight in, a broken beat, toms, the kick alone; or an outro that plays on to the end
  const k = type === 'intro' ? inBar / sec.bars : 1 - (inBar + 1) / sec.bars; // 0 = barest, towards 1 = almost full
  if (way === 'fade') { const g = 0.45 + 0.55 * Math.max(0, k); lanes.forEach((l) => { for (let s = 0; s < N; s++) if (l[s]) l[s] = Math.max(18, Math.round(l[s] * g)); }); return; } // the groove plays on and fades away
  const snareIn = way === 'hatsfirst' ? 0.75 : 0.5, kickIn = way === 'hatsfirst' ? 0.5 : 0.25; // hats first: the kick waits until halfway
  if (k < snareIn) { lanes[SN] = lanes[SN].map(() => 0); if (lanes[CP]) lanes[CP] = lanes[CP].map(() => 0); }
  else lanes[SN] = lanes[SN].map((v) => (v && v < 60 ? 0 : v)); // the snare comes, the ghosts wait for the drop
  if (k < kickIn) { lanes[K] = lanes[K].map((v, s) => (s === 0 && way !== 'hatsfirst' ? v : 0)); if (lanes[K2]) lanes[K2].fill(0); }
  if (way === 'hatsfirst' && k < kickIn) { const gr = rng(hash(song.seed, 'hatsfirst')); for (const li of [HH, PC]) { const L = lanes[li]; if (!L) continue; const on = L.map((v, s) => (v ? s : -1)).filter((s) => s >= 0); for (let i = on.length - 1; i > 0; i--) { const j = gr.int(i + 1); [on[i], on[j]] = [on[j], on[i]]; } const keep = Math.ceil(on.length * (li === PC ? k / kickIn : 0.3 + 0.7 * k / kickIn)); on.slice(keep).forEach((s) => { L[s] = 0; }); } } // hats first: the hats and the percussion grow bar by bar before the kick comes
  else if (lanes[PC] && k < kickIn) lanes[PC].fill(0);
  if (H && k < snareIn) for (let s = 1; s < N; s += 2) H[s] = 0;
};
// the second hand: a playful counter voice on the perc lane, its own cell per genre (A on bars 1 3 5 7, B on 2 and 6, a turn on 4, a roll into 8);
// soft or half in a verse, full in a drop or chorus, growing through a build, silent in a break. It steps aside for a strong kick or snare
E.COUNTER = { breakbeat: ['..x...x..x....x.', '..x..x...x..x...'], dnb: ['...x..x....x.x..', '...x.x.....x..x.'], hiphop: ['......x.......x.', '...x..x.......x.'], triphop: ['...x.......x....', '...x.....x.x....'],
  funk: ['..x.x..x..x.x..x', '..x..x.x..x..x.x'], house: ['...x..x...x..x..', '...x..x..x...x..'], techno: ['..x..x..x..x..x.', '.x..x..x..x..x..'], minimal: ['..x..x..x..x..x.', '..x..x....x..x..'],
  dubtechno: ['......x.......x.', '......x....x....'], trance: ['...x...x...x...x', '...x...x..x....x'], garage: ['...x..x....x..x.', '...x.....x.x..x.'], ebm: ['x..x..x.x..x..x.', 'x..x..x...x..x..'],
  synthwave: ['......x.......x.', '...x..x.......x.'], newwave: ['......x.......x.', '...x..x....x....'], acid: ['..x..x..x..x..x.', '..x..x..x...x.x.'], eurodance: ['..x...x...x...x.', '..x...x..x....x.'],
  club: ['...x..x...x..x..', '...x..x..x....x.'], chillout: ['...x......x..x..', '...x....x.....x.'], dub: ['......x.....x...', '......x.......x.'], divine: ['...x..x...x.....', '...x.....x..x...'],
  blues: ['......x.......x.', '......x.....x...'], songwriter: ['......x.......x.', '...x..........x.'], free: ['...x......x.....', '...x..x.......x.'] };
E.counterVoice = function (song, sec, inBar, lanes, type, alone, pk) {
  const cells = E.COUNTER[song.genre], P = lanes[PC]; if (!cells || !P || type === 'break' || type === 'fill') return;
  if (E.dnbOn(song) && pk[0] !== 'V' && pk[0] !== 'F') return; // drum and bass: the percussion only answers at the turns of the phrase, it does not tick along every bar
  if (P.filter(Boolean).length > 3) return; // the genre already plays its own percussion here
  let lvl = type === 'drop' || type === 'chorus' ? 1 : type === 'build' ? (inBar / sec.bars >= 0.5 ? 0.8 : 0) : type === 'verse' || type === 'prechorus' ? 0.55 : (type === 'intro' || type === 'outro') && alone ? (type === 'intro' ? inBar / sec.bars : 1 - (inBar + 1) / sec.bars) >= 0.25 ? 0.5 : 0 : 0;
  if (!lvl) return;
  const occ = song.sections.slice(0, song.sections.indexOf(sec)).filter((x) => x.type === sec.type).length, flip = song.arr && song.genre !== 'dnb' && (occ + (type === 'chorus' || type === 'drop' ? 1 : 0)) % 2 === 1; // every other section of a kind turns the two cells round
  const kind = pk[0], cell = ((kind === 'B') !== flip ? cells[1] : cells[0]).split(''), r = rng(hash(song.seed, 'counter', sec.type, pk));
  if (kind === 'V') { const s2 = [13, 15].find((s) => cell[s] === '.'); if (s2 != null) cell[s2] = 'x'; }
  if (kind === 'F') for (let s = 12; s < 16; s++) cell[s] = 'x';
  if (lvl >= 1) { const other = (kind === 'B' ? cells[0] : cells[1]).split(''), add = other.map((c, s) => (c === 'x' && cell[s] === '.' ? s : -1)).filter((s) => s >= 0); if (add.length) cell[add[r.int(add.length)]] = 'x'; } // in the big moments the second hand plays a little more
  const half = lvl < 0.6; let k = 0;
  cell.forEach((c, s) => { if (c !== 'x') return; k++; if (half && k % 2 === 0) return; if (lanes[K][s] >= 80 || lanes[SN][s] >= 80 || lanes[CP] && lanes[CP][s] >= 80) return;
    P[s] = clamp(Math.round((s % 4 === 2 ? 82 : 70) * lvl + (kind === 'F' ? (s - 11) * 6 : 0) + r.int(9) - 4), 26, 112); });
};
// a real break breathes over two bars: in bar two the kick falls a little different, the way a sampled break does
E.TWO_BAR = { breakbeat: 1, dnb: 1, hiphop: 1, triphop: 1, funk: 1 };
E.twoBarBreak = function (song, lanes, pk) {
  if (!E.TWO_BAR[song.genre] || pk !== 'B') return; const Kk = lanes[K], S = lanes[SN], choice = rng(hash(song.seed, 'twobar'))() ;
  if (choice < 0.5) { if (Kk[10] && !Kk[11] && !(S[11] >= 60)) Kk[11] = Math.round(Kk[10] * 0.85); else if (!Kk[7] && !(S[8] >= 80)) Kk[7] = 78; }
  else { if (Kk[10] && !Kk[11] && !(S[11] >= 60)) { Kk[11] = Kk[10]; Kk[10] = 0; } if (!S[15]) S[15] = 46; }
};
// the phoenix bar (step 1): a crash, a kick that restarts off the grid, open hats on the offbeats, the counter voice turned around, a snare run into the next bar.
// Step 2 keeps only the turned counter voice, so the base comes back gently
E.phoenix = function (song, sec, inBar, lanes, step) {
  const N = 16, P = lanes[PC], r = rng(hash(song.seed, 'phoenix', sec.type));
  if (P) { const was = P.slice(); P.fill(0); was.forEach((v, s) => { if (v) { const t = (N - 1 - s + 2) % N; if (!(lanes[K][t] >= 80) && !(lanes[SN][t] >= 80)) P[t] = clamp(v + (step === 1 ? 12 : 4), 30, 118); } });
    if (!was.some(Boolean) && step === 1) [3, 7, 11, 14].forEach((s) => { if (!(lanes[K][s] >= 80) && !(lanes[SN][s] >= 80)) P[s] = 70; }); }
  if (step !== 1) return;
  if (lanes[CR]) lanes[CR][0] = Math.max(lanes[CR][0], 108);
  lanes[K][0] = Math.max(lanes[K][0], 112); const ks = [3, 5, 7].find((s) => !lanes[K][s] && !(lanes[SN][s] >= 60)); if (ks != null && r.chance(0.8)) lanes[K][ks] = 88;
  if (lanes[OH] && lanes[HH]) [2, 6, 10].forEach((s) => { if (!(lanes[SN][s] >= 80)) { lanes[OH][s] = 80; lanes[HH][s] = 0; lanes[HH][s + 1] = 0; } });
  [13, 14, 15].forEach((s, i) => { if (!lanes[SN][s]) lanes[SN][s] = 54 + i * 14; });
};
/* ---------- genre character for the tonal parts ---------- */
// breakbeat: a riff bass with octave jumps, hard minor stabs that grind at a phrase end, a melody that answers the bass instead of talking over it (the argument)
// house: offbeat stabs with sevenths and ninths, a bass bouncing on the offbeat, a melody that leaves room
// synthwave: colour in the chords (add9, sus), arpeggios in the chorus
// hiphop: jazzy sevenths and ninths, a melody that leans off the beat
E.ext = function (c, lo, hi, prev) { if (!c) return null; const minor = Q[c.q] && Q[c.q].iv.includes(3), q = minor ? 'm7' : c.q === '7' ? '7' : 'M7';
  const v = E.voice({ root: c.root, q }, prev || null, lo, hi); let nine = ((c.root + 2) % 12); let p9 = v[v.length - 1]; while (p9 % 12 !== nine) p9++; if (p9 <= hi + 5) v.push(p9); return v; };
// the techno sequence: one short figure that hypnotises because it stays, and travels because every eight bars one thing about it changes:
// a note comes in, a pitch turns, a step falls away. Rhythm, order and the few tones it uses belong to the track
E.SEQ = new Set(['techno']);
E.technoSeq = function (song, si, type, inBar, N) {
  const ST = E.STEP, r = rng(hash(song.seed, 'bells')), minor = song.key.scale !== 'major', big = type === 'chorus' || type === 'drop', root = song.key.root;
  const order = r.pick([[0, 3, 6, 8, 11, 14, 10, 2, 5, 13], [0, 3, 6, 9, 12, 14, 7, 10, 2, 5], [2, 5, 8, 11, 14, 0, 6, 13, 3, 10], [0, 6, 10, 3, 13, 8, 15, 5, 11, 2], [3, 6, 11, 14, 0, 8, 9, 5, 2, 12], [0, 2, 7, 10, 4, 13, 8, 5, 15, 11], [2, 6, 7, 10, 14, 3, 0, 11, 15, 8]]);
  const tones = r.pick(minor ? [[0, 3, 7], [0, 7, 10], [0, 3, 10, 12], [0, 7, 12, 15], [0, 10, 12]] : [[0, 4, 7], [0, 7, 11], [0, 4, 11, 12], [0, 7, 12, 16], [0, 7, 14]]), base = 60 + ((root + 12) % 12), pitch = {}; order.forEach((s, i) => { pitch[s] = i === 0 ? tones[0] : r.pick(tones); });
  // walk the whole track phrase by phrase up to here, so the figure carries its history with it
  let on = order.slice(0, 3), gone = 0; const target = (t) => (t === 'intro' ? 3 : t === 'build' ? 5 : t === 'break' ? 3 : t === 'outro' ? 3 : t === 'verse' ? 5 : 6);
  for (let i = 0; i <= si; i++) { const x = song.sections[i], P = i === si ? Math.floor(inBar / 8) : Math.floor((x.bars - 1) / 8);
    for (let p = 0; p <= P; p++) { const q = rng(hash(song.seed, 'seqstep', i, p)), want = Math.min(8, target(x.type) + (x.type === 'intro' || x.type === 'outro' || x.type === 'break' ? 0 : p) + (E.isTop(song, i) ? 1 : 0));
      if (on.length < want) for (const s of order) { if (on.length >= want || on.length >= 3 && p > 0 && q.chance(0.3)) break; if (!on.includes(s)) on = on.concat([s]); }
      while (on.length > want) on = on.slice(0, -1);
      if (p > 0 || i > 0) { const k = q.int(3); if (k === 0 && on.length > 1) pitch[on[1 + q.int(on.length - 1)]] = q.pick(tones); else if (k === 1 && on.length > 4) { const z = 1 + q.int(on.length - 1), nw = order.filter((s) => !on.includes(s)); if (nw.length) { on = on.slice(); on[z] = q.pick(nw); } } } } }
  const cyc = r.pick([3, 5, 6, 4]), acc = (inBar % 8) * N, turn = inBar % 8 === 7, th = rng(hash(song.seed, 'seqturn', si, Math.floor(inBar / 8)));
  let cell = on.filter((s) => s < N).sort((a, b) => a - b).map((s) => ({ s, p: base + pitch[s] })); if (turn && cell.length > 2) { if (th.chance(0.5)) cell = cell.filter((c) => c.s < 12); else cell[cell.length - 1].p += 12; } // the eighth bar breathes or looks up
  const lv = big ? 0 : type === 'build' ? -4 : -12;
  return cell.map((c) => ({ t: c.s * ST, d: (c.s + inBar) % 5 === 0 ? 2 * ST - 14 : ST - 12, p: c.p > E.MEL_TOP ? c.p - 12 : c.p, v: clamp(82 + lv + ((acc + c.s) % cyc === 0 ? 16 : 0) + (c.s === 0 ? 6 : 0) + Math.round(smoothNoise(hash(song.seed, 'seqtide'), (si * 40 + inBar) / 5) * 7), 40, 118) })); // the accent runs in its own cycle, so the figure leans differently every bar
};
E.FLAVOR = {
  breakbeat(song, part, notes, x) { const { N, BT, chord: c, lb, type } = x, ST = E.STEP; if (!c) return notes;
    const big = type === 'chorus' || type === 'drop' || type === 'verse' || type === 'build';
    if (part === 'bass' && big) { let r = c.root; while (r < 33) r += 12; while (r > 44) r -= 12;
      const cells = lb % 2 ? [[0, 0, 2], [2, 12, 1], [5, 0, 1], [8, 0, 2], [10, 12, 1], [13, 0, 1], [15, 10, 1]] : [[0, 0, 2], [3, 0, 1], [6, 12, 1], [8, 0, 2], [11, 12, 1], [14, 7, 2]];
      return cells.filter(([s]) => s < N).map(([s, iv, d], i) => ({ t: s * ST, d: d * ST - 14, p: r + iv, v: i === 0 || s === 8 ? 116 : 100 })); }
    if (part === 'chords' && big) { const v = E.voice(c, null, 50, 68), at = lb % 2 ? [0, 3, 10] : [0, 6, 10], out = [];
      at.forEach((s, i) => v.forEach((p) => out.push({ t: s * ST, d: ST - 10, p, v: i === 0 ? 104 : 92 })));
      if (lb === song.L - 1) out.push({ t: 14 * ST, d: ST - 10, p: v[0] + 1, v: 88 }, { t: 14 * ST, d: ST - 10, p: v[0] + 6, v: 84 }); // the grind before the turn
      return out; }
    if ((part === 'melody' || part === 'answer') && big) return notes.filter((n) => n.t >= 6 * ST || part === 'answer').map((n) => Object.assign({}, n, { d: Math.min(n.d, 2 * ST - 10), v: Math.min(127, n.v + 12) })); // the melody answers, short and sharp
    return notes; },
  house(song, part, notes, x) { const { N, chord: c, lb, type } = x, ST = E.STEP; if (!c) return notes; const big = type === 'chorus' || type === 'drop';
    if (part === 'chords') { const v = E.ext(c, 55, 72); if (!v) return notes; const at = big ? [2, 6, 10, 14] : [2, 10]; if (big && lb === song.L - 1) at.push(15);
      const out = []; at.filter((s) => s < N).forEach((s) => v.forEach((p) => out.push({ t: s * ST, d: Math.round(ST * 1.4), p, v: s % 8 === 2 ? 94 : 84 }))); return out; }
    if (part === 'bass') { let r = c.root; while (r < 33) r += 12; while (r > 44) r -= 12; return [2, 6, 10, 14].filter((s) => s < N).map((s) => ({ t: s * ST, d: Math.round(ST * 1.5), p: r + (s === 6 || s === 14 ? 12 : 0), v: s === 2 || s === 10 ? 108 : 96 })); }
    if (part === 'melody' && !big) return lb % 2 ? [] : notes.filter((n, i) => i % 2 === 0); // room to breathe
    return notes; },
  synthwave(song, part, notes, x) { const { N, chord: c, lb, type } = x, ST = E.STEP; if (!c || part !== 'chords') return notes; const big = type === 'chorus' || type === 'drop';
    const v = E.voice(c, null, 52, 72); let p9 = v[v.length - 1]; while (p9 % 12 !== (c.root + 2) % 12) p9++; const col = lb === song.L - 1 ? E.voice({ root: c.root, q: 'sus4' }, null, 52, 72) : v.concat(p9 <= 77 ? [p9] : []);
    if (big) { const out = []; for (let s = 0; s < N; s += 2) { const p = col[(s / 2) % col.length]; out.push({ t: s * ST, d: 2 * ST - 12, p, v: s % 4 === 0 ? 88 : 74 }); } return out.concat(notes.filter((n) => n.p < 52 || false)); }
    return notes.length ? (() => { const d = Math.max(...notes.map((n) => n.d)), t0 = Math.min(...notes.map((n) => n.t)), vel = notes[0].v; return col.map((p) => ({ t: t0, d, p, v: vel })); })() : notes; },
  hiphop(song, part, notes, x) { const { chord: c, pk, lb, type } = x, ST = E.STEP; if (!c) return notes; const big = type === 'chorus' || type === 'drop'; // the words lead: the music is a loop around them, sparse and subtle
    if (part === 'chords') { const v = E.ext(c, 52, 68); if (!v) return notes; if (!big && lb % 2) return []; return (big ? [0, 10] : [0]).flatMap((s) => v.slice(0, 3).map((p) => ({ t: s * ST, d: 2 * ST - 10, p, v: big ? 70 : 60 }))); } // a sample stab, not a band
    if (part === 'pad') return big ? notes.map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.6) })) : [];
    if (part === 'answer') return big ? notes.map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.8) })) : []; // the verse belongs to the rapper
    if (part === 'bass') return notes.map((n) => { let p = n.p; while (p < 36) p += 12; while (p > 48) p -= 12; return Object.assign({}, n, { p, d: Math.min(n.d, 2 * ST - 10) }); }); // a punchy bass in the low mids, no rumble: the voice needs the room
    if (part === 'melody') { const r = rng(hash(song.seed, 'lean', pk, part)); const loop = notes.filter((n) => n.t < 8 * ST); // a short riff that loops, like the sample in Gravel Pit
      const two = loop.concat(loop.map((n) => Object.assign({}, n, { t: n.t + 8 * ST }))); return two.map((n) => { const lean = Math.round(n.t / ST) % 4 === 0 && n.t > 0 && r.chance(0.3); return Object.assign({}, n, { t: n.t + (lean ? ST : 0), d: Math.max(ST - 10, Math.min(n.d, 3 * ST) - (lean ? ST : 0)), v: Math.round(n.v * (big ? 0.85 : 0.7)) }); }); }
    return notes; },
  // acid (Nugfeering, Still Raving): one chord for ages, the 303 line is the song: sixteenths of root, octave, fifth, seventh and third, accents and slides, a hypnotic loop
  acid(song, part, notes, x) { const { N, lb, type, inBar } = x, ST = E.STEP, big = type === 'chorus' || type === 'drop', root = song.key.root;
    if (part === 'bass') { let r = root; while (r < 33) r += 12; while (r > 44) r -= 12; const R = rng(hash(song.seed, 'tb303', type === 'build' ? 'chorus' : type)), iv = [0, 0, 12, 7, 10, 3, 0, 5, 12, 0, 15, 7], out = [];
      const A2 = rng(hash(song.seed, 'tb303acc', type, Math.floor(inBar / 8))); // the accents move every phrase: the line keeps pushing
      for (let st = 0; st < N; st++) { if (st % 4 !== 0 && R.chance(0.07)) continue; const p = r + R.pick(iv), acc = st % 4 === 0 ? A2.chance(0.75) : A2.chance(0.38), slide = R.chance(0.24); out.push({ t: st * ST, d: slide ? ST + 26 : ST - 16, p, v: acc ? 124 : 92 }); }
      return out; }
    if (part === 'chords') { const v = E.voice({ root, q: song.key.scale === 'major' ? 'M' : 'm7' }, null, 52, 70); if (!big) return lb === 0 ? v.map((p) => ({ t: 0, d: ST * 2, p, v: 70 })) : []; return [2, 7, 10].flatMap((s, i) => v.map((p) => ({ t: s * ST, d: ST - 10, p, v: i === 0 ? 96 : 84 }))); } // rave stabs in the drop
    if (part === 'pad') return big ? [{ t: 0, d: x.BT - 30, p: 48 + ((root + 12 - 48 % 12) % 12), v: 52 }] : [];
    if (part === 'melody' && big) { let r = root; while (r < 45) r += 12; while (r > 56) r -= 12; const R = rng(hash(song.seed, 'tb303', 'chorus')), iv = [0, 0, 12, 7, 10, 3, 0, 5, 12, 0, 15, 7], out = []; for (let st = 0; st < N; st++) { if (st % 4 !== 0 && R.chance(0.07)) continue; out.push({ t: st * ST, d: ST - 16, p: r + R.pick(iv), v: st % 4 === 0 ? 100 : 80 }); } return out; } // the 303 doubled an octave up: the drop stands like a wall
    if (part === 'melody' || part === 'answer') { if (!big) return []; const home = (song.key.scale === 'major' ? [0, 4, 7] : [0, 3, 7]).map((iv) => (root + iv) % 12); return notes.filter((n, i) => i % 2 === 0).map((n) => { let p = n.p, d = 99; for (const pc of home) for (const o of [-12, 0, 12]) { const q = n.p - (((n.p - pc) % 12) + 12) % 12 + o; if (Math.abs(q - n.p) < Math.abs(d)) d = q - n.p; } return Object.assign({}, n, { p: n.p + d }); }); } // only the home chord: the 303 keeps the floor
    return notes; },
  // techno (The Bells, Crispy Bacon): no chord changes at all; a rolling one note bass, a short sequence that grows a note every phrase, everything pulling towards one point
  techno(song, part, notes, x) { const { N, type, inBar } = x, ST = E.STEP, big = type === 'chorus' || type === 'drop', root = song.key.root, minor = song.key.scale !== 'major';
    if (part === 'bass') { let r = root; while (r < 33) r += 12; while (r > 43) r -= 12; const fig = rng(hash(song.seed, 'techbass')).pick([[2, 3, 6, 7, 10, 11, 14, 15], [2, 3, 6, 7, 10, 11, 14, 15], [2, 3, 6, 10, 11, 14], [2, 6, 7, 10, 14, 15], [3, 6, 7, 11, 14], [2, 5, 6, 10, 13, 14]]); return fig.filter((s) => s < N).map((s) => ({ t: s * ST, d: ST - 16, p: r, v: s % 4 === 2 ? 104 : 82 })); } // every track its own roll
    if (part === 'chords') { if (!big) return []; const v = E.voice({ root, q: minor ? 'm7' : 'M7' }, null, 52, 68); return rng(hash(song.seed, 'techstab')).pick([[3, 11], [3, 11], [3, 10], [6, 14], [3, 6, 11], [7, 10]]).flatMap((s) => v.map((p) => ({ t: s * ST, d: ST, p, v: 62 }))); } // a dub stab, no progression, every track its own place
    if (part === 'melody') return E.technoSeq(song, x.si, type, inBar, N);
    if (part === 'pad') return big ? [{ t: 0, d: x.BT - 30, p: 48 + ((root + 12 - 48 % 12) % 12), v: 48 }] : [];
    if (part === 'answer') return [];
    return notes; },
  // trip hop (Unfinished Sympathy, Roads): slow harmony, a chord holds two bars like strings, a deep dub bass with long notes, a melody that leaves air
  triphop(song, part, notes, x) { const { chord: c, lb, BT } = x, ST = E.STEP; if (!c) return notes;
    if (part === 'chords') { if (lb % 2) return []; const v = E.ext(c, 50, 68); return v ? v.map((p) => ({ t: 0, d: 2 * BT - 40, p, v: 62 })) : notes; }
    if (part === 'pad') { if (lb % 2) return []; const v = E.voice(c, null, 55, 74); return v.map((p) => ({ t: 0, d: 2 * BT - 40, p, v: 52 })); }
    if (part === 'bass') { let r = c.root; while (r < 31) r += 12; while (r > 43) r -= 12; return [{ t: 0, d: 6 * ST, p: r, v: 104 }, { t: 10 * ST, d: 4 * ST, p: r + (lb % 2 ? 7 : 12), v: 88 }]; }
    if (part === 'melody' || part === 'answer') return notes.filter((n, i) => i % 3 !== 2).map((n) => Object.assign({}, n, { d: Math.max(n.d, 2 * ST) }));
    return notes; },
  // drum and bass (Walking Wounded, King of the Beats): long sub notes under the break, liquid chords that hold, hard or soft
  dnb(song, part, notes, x) { const { chord: c, lb, BT } = x, ST = E.STEP; if (!c) return notes;
    if (part === 'bass') { let r = c.root; while (r < 31) r += 12; while (r > 42) r -= 12; const k = x.inBar % 8;
      if (k === 7) return [{ t: 0, d: 3 * ST, p: r, v: 124 }, { t: 6 * ST, d: ST, p: r + 12, v: 110 }, { t: 7 * ST, d: ST, p: r + 7, v: 104 }, { t: 10 * ST, d: 2 * ST, p: r, v: 120 }]; // the rock: it hits, it splinters
      const cell = lb % 2 ? [[0, 0, 3], [3, 0, 2], [6, 7, 2], [8, 0, 3], [11, 12, 2], [14, 10, 2]] : [[0, 0, 3], [3, 0, 3], [6, 12, 2], [8, 0, 2], [10, 7, 3], [13, 0, 3]];
      return cell.map(([st, iv, d], i) => ({ t: st * ST, d: d * ST - 16, p: r + iv, v: i === 0 ? 116 : 100 })); } // the avalanche keeps rolling
    if (part === 'chords') { const v = E.ext(c, 52, 72); return v ? v.map((p) => ({ t: 0, d: BT - 30, p, v: 66 })) : notes; }
    return notes; },
  // blues (The Thrill Is Gone, Mannish Boy): dominant sevenths, a walking boogie bass, blue notes bent from below, space between the phrases
  blues(song, part, notes, x) { const { chord: c, lb } = x, ST = E.STEP; if (!c) return notes;
    if (part === 'chords') { const v = E.voice(song.key.scale === 'major' ? { root: c.root, q: '7' } : c, null, 50, 68); /* a minor blues stays minor, like the pad and like The Thrill Is Gone */ const ts = [...new Set(notes.map((n) => n.t))]; return (ts.length ? ts : [0, 8 * ST]).flatMap((t) => v.map((p) => ({ t, d: ST * 2, p, v: 76 }))); }
    if (part === 'bass') { let r = c.root; while (r < 33) r += 12; while (r > 44) r -= 12; return [0, 4, 7, 9, 10, 9, 7, 4].map((iv, i) => ({ t: i * 2 * ST, d: 2 * ST - 20, p: r + iv, v: i % 2 ? 82 : 98 })); }
    if (part === 'melody' || part === 'answer') { const R = rng(hash(song.seed, 'bend', lb, part)), out = []; const keep = lb % 2 ? notes.filter((n) => n.t < 8 * ST) : notes; // play, then leave space
      keep.forEach((n) => { if (n.d >= 2 * ST && R.chance(0.45)) out.push({ t: Math.max(0, n.t - 30), d: 40, p: n.p - 1, v: Math.round(n.v * 0.8) }); out.push(n); }); return out; }
    return notes; },
  // punk (Anarchy in the UK, Blitzkrieg Bop): power chords in straight downstroke eighths, a root bass hammering with them, a chant of three notes, few chord changes
  punk(song, part, notes, x) { const { chord: c, bars, lb } = x, ST = E.STEP; const cc = bars && bars[lb - (lb % 2)] || c; if (!cc) return notes;
    if (part === 'chords') { let r = cc.root; while (r < 45) r += 12; while (r > 56) r -= 12; const out = []; for (let s = 0; s < 16; s += 2) [r, r + 7, r + 12].forEach((p) => out.push({ t: s * ST, d: 2 * ST - 24, p, v: s % 4 === 0 ? 116 : 104 })); return out; }
    if (part === 'bass') { let r = cc.root; while (r < 33) r += 12; while (r > 44) r -= 12; const out = []; for (let s = 0; s < 16; s += 2) out.push({ t: s * ST, d: 2 * ST - 24, p: r, v: s % 4 === 0 ? 112 : 100 }); return out; }
    if (part === 'melody' || part === 'answer') { if (!notes.length) return notes; const lo = Math.min(...notes.map((n) => n.p)); return notes.filter((n) => Math.round(n.t / ST) % 2 === 0).map((n) => { let p = n.p; while (p > lo + 7) p -= 12; return Object.assign({}, n, { p, v: Math.min(127, n.v + 14) }); }); }
    return notes; },
  // new wave (Fade to Grey, Don't Go): designed and straight, a sequenced octave bass in eighths, mysterious minor colour, an arpeggio in the big moments
  newwave(song, part, notes, x) { const { chord: c, lb, type, N } = x, ST = E.STEP, big = type === 'chorus' || type === 'drop'; if (!c) return notes;
    if (part === 'bass') { let r = c.root; while (r < 33) r += 12; while (r > 44) r -= 12; const out = []; for (let s = 0; s < N; s += 2) out.push({ t: s * ST, d: 2 * ST - 30, p: r + (s % 8 === 4 || s % 8 === 6 ? 12 : 0), v: s % 4 === 0 ? 106 : 90 }); return out; }
    if (part === 'chords') { const v = E.voice(c, null, 52, 72); let p9 = v[v.length - 1]; while (p9 % 12 !== (c.root + 2) % 12) p9++; const col = v.concat(p9 <= 77 ? [p9] : []);
      if (big) { const out = []; for (let s = 0; s < N; s++) out.push({ t: s * ST, d: ST - 14, p: col[s % col.length] + (s % 8 >= 4 ? 12 : 0), v: s % 4 === 0 ? 86 : 70 }); return out; }
      return col.map((p) => ({ t: 0, d: x.BT - 30, p, v: 70 })); }
    return notes; }
};
// timing per genre, after the feel: hiphop swings like an MPC and lays back (snare and bass late, a kick now and then drunk), house swings lightly, breakbeat bites
E.flavorTime = function (song, part, notes, sec, inBar) {
  const g = song.genre; if (!song.arr || !notes.length || !(g === 'hiphop' || g === 'house' || g === 'breakbeat' || g === 'triphop' || g === 'blues' || g === 'punk' || g === 'newwave')) return notes; const ST = E.STEP;
  if (g === 'newwave') return notes.map((n) => { const q = Math.round(n.t / ST) * ST; return Math.abs(n.t - q) > 8 ? Object.assign({}, n, { t: q + (n.t > q ? 6 : -6) }) : n; }); // designed: straight, machine tight
  if (g === 'punk') { if (part !== 'beat') return notes.map((n) => Object.assign({}, n, { v: Math.min(127, n.v + 10) })); const out = notes.map((n) => (n.lane === K ? Object.assign({}, n, { v: Math.min(127, n.v + 8) }) : n.lane === SN || n.lane === CR ? Object.assign({}, n, { v: Math.min(127, n.v + 18) }) : n.lane === HH || n.lane === OH ? Object.assign({}, n, { v: clamp(n.v + 16, 60, 127) }) /* loud, and the beat still louder than the and */ : n)); if ((sec.type === 'chorus' || sec.type === 'drop') && inBar % 2 === 0 && !out.some((n) => n.lane === CR && n.t < 30)) out.push({ t: 0, d: ST, lane: CR, v: 118 }); return out; } // loud on purpose, a crash every other bar in the chorus
  if (g === 'blues') return notes.map((n) => { const st = Math.round(n.t / ST); return st % 4 === 2 ? Object.assign({}, n, { t: n.t + 72 }) : st % 2 === 1 ? Object.assign({}, n, { t: n.t + 40 }) : n; }); // the shuffle: the offbeat waits for the triplet
  if (g === 'triphop') return notes.map((n) => { const st = Math.round(n.t / ST); let t = n.t; if (part === 'beat' && n.lane === SN && n.v >= 70) t += 6; return t === n.t ? n : Object.assign({}, n, { t }); }); // Bristol leans, it does not drag: his references are nearly straight (0 to 3 ms swing), the weight does the work
  if (g === 'breakbeat') return part === 'beat' ? notes.map((n) => (n.lane === SN && n.v >= 80 ? Object.assign({}, n, { v: Math.min(127, n.v + 14) }) : n)) : notes;
  const sw = g === 'hiphop' ? 14 : 9, pk = E.phraseKey(inBar); // hip hop: together with the feel's own swing the late sixteenth lands near 62 to 38, the MPC swing; it used to be swung twice and smeared // hiphop: the late sixteenth of a real boom bap (about 65 to 35)
  if (g === 'hiphop' && part === 'beat') { const r = rng(hash(song.seed, 'hhair', sec.type, pk)); notes = notes.filter((n) => !(n.lane === HH && Math.round(n.t / ST) % 2 === 1 && r.chance(0.7))).map((n) => (n.lane === HH || n.lane === OH ? Object.assign({}, n, { v: Math.max(18, n.v - 20) }) : n)); } // fewer, softer hats: the air is for the words; softer by the same step, so loud and soft stay apart
  return notes.map((n) => { const st = Math.round(n.t / ST); let t = n.t + (st % 2 === 1 ? sw : 0);
    if (g === 'hiphop') { if (part === 'beat' && n.lane === SN && n.v >= 70) t += 16; if (part === 'bass') t += 12; if (part === 'beat' && n.lane === K && pk === 'B' && st === 10) t += 40; }
    return t === n.t ? n : Object.assign({}, n, { t }); });
};
E.renderBar = function (song, part, gbar, res, opts) {
  const at = E.sectionAt(song, gbar); if (!at) return [];
  const { s: sec, inBar, i: si } = at;
  const type = sec.type, m = E.meter(song), N = m.steps, BT = N * E.STEP;
  if (song.parts[part].mode === 'off') return [];
  const total = E.totalBars(song);
  const lastBar = gbar === total - 1;
  // a bar you changed on its own plays exactly as you made it
  const bo = E.barOwnOf(song, sec, part, inBar);
  const mat = bo || res(si)[part];
  if (!mat || E.isEmpty(part, mat)) return [];
  // your choice per section wins: a part switched off here stays silent, switched on always plays
  const choice = sec.play ? sec.play[part] : undefined;
  if (choice === false) return [];
  // material you made for this one section always plays there
  if (!bo && choice !== true && !E.ownOf(song, sec, part) && !E.partActive(song, part, type, inBar, sec.bars) && !lastBar) return [];
  const lb = inBar % song.L;
  const r = part === 'beat' ? rng(hash(song.seed, part, sec.type, E.phraseKey(inBar))) : rng(hash(song.seed, part, gbar)); // the beat's dice follow the phrase, not the bar
  const nextSec = song.sections[si + 1];
  const isLastOfSec = inBar === sec.bars - 1;
  let notes = [];
  // the arrangement of this section: layers, harmony, who leads, how it ends (new songs; the machine's parts only)
  const A = song.arr && !bo && !lastBar ? E.arrangeOf(song, si) : null;
  const alone = part === 'beat' && E.beatAlone(song); // a beat on its own (the groove machines): nobody else carries the silent bars, so it travels by its own layers instead
  const mach = !!A && choice !== true && E.machineish(song, sec, part) && !alone && song.genre !== 'punk' && !((song.genre === 'acid' || song.genre === 'dnb') && type === 'intro'); // punk does not build up: everybody in, from bar one; acid and drum and bass roll from the first bar
  const endK = song.arr && !lastBar && !bo ? E.endingOf(song, si, inBar) : null;
  if (mach && ((A.enter[part] || 0) > inBar || A.exit[part] != null && inBar >= A.exit[part])) return opts.lanes ? { lanes: mat.lanes.map((l) => l.map(() => 0)) } : [];
  if (mach && (A.only && !A.only.includes(part) || part === 'beat' && A.noBeat || A.drumsUntil && inBar < A.drumsUntil && part !== 'beat')) return opts.lanes ? { lanes: mat.lanes.map((l) => l.map(() => 0)) } : [];
  if (mach && part === 'beat' && A.beatDrop && A.beatDrop.includes(inBar)) return opts.lanes ? { lanes: mat.lanes.map((l) => l.map(() => 0)) } : []; // the beat drops out, the bass carries on
  const stopTime = mach && A.stoptime && inBar < A.stoptime; // the form: drums later in a ballad, the bass alone in a breakdown
  const padOn = song.parts.pad.mode !== 'off';
  if (mach && part === 'chords' && (A.harm === 'none' || (A.harm === 'pad' || A.harm === 'drone') && padOn) && !E.handover(song, si, inBar)) return []; // the chords hand over to the pad over two bars, not in one go
  if (mach && part === 'pad' && (A.harm === 'none' || A.harm === 'stabs' || A.harm === 'full' && !A.padToo && song.parts.chords.mode !== 'off')) return [];
  if (mach && (part === 'melody' || part === 'answer') && A.lead === 'chords') return [];
  if (mach && part === 'answer' && A.lead === 'riff') return [];
  if (part !== 'beat' && A && choice !== true && E.machineish(song, sec, part) && E.travelOut(song, si, inBar, part)) return []; // the band travels: this voice rests here and comes back
  if (mach && part === 'melody' && lb % 2 === 1 && song.L >= 2 && E.callResponse(song) && song.genre !== 'hiphop') return []; // hiphop loops like a sample: nobody waits for anybody // call and answer: the melody calls, the answer fills the bar after
  if (part === 'beat') {
    let lanes = mat.lanes.map((l) => l.slice());
    E.muteLanes(sec, inBar, lanes); // the lane mixer: lanes you switched off in this bar stay silent
    if (bo) { // your own bar: no fills or touches on top
      if (opts.lanes) return { lanes };
      lanes.forEach((l, li) => l.forEach((v, s) => { if (v > 0) notes.push({ t: s * E.STEP, d: E.STEP, lane: li, v }); }));
      return E.applyFeel(song, part, notes, gbar, opts);
    }
    const machine = E.machineish(song, sec, 'beat'); // the machine's own material (or an untouched copy) keeps its touches
    let shaped = false;
    if (mach && type === 'intro' && A.recipe && A.recipe !== 'hats') { const core = res('chorus').beat; const nl = core && E.introLanes(song, core.lanes, A.recipe, inBar, sec.bars, N, rng(hash(song.seed, 'intro', sec.id))); if (nl) { lanes = nl; E.muteLanes(sec, inBar, lanes); shaped = true; } }
    if (machine && alone && (type === 'intro' || type === 'outro') && sec.bars >= 4) { const core = (res('drop') || {}).beat || (res('chorus') || {}).beat; if (core && core.lanes && !E.isEmpty('beat', core)) { lanes = core.lanes.map((l) => l.slice());
        const way = type === 'intro' ? E.aloneWay(song, E.ALONE_IN, 'alonein') : null; // the genre's own way in: a count, straight in, a broken beat, toms, the kick alone, or layer by layer
        if (way && way !== 'layers' && way !== 'hatsfirst' && !(way === 'toms' && sec.bars > 8)) { const nl = E.introLanes(song, core.lanes, way, inBar, sec.bars, N, rng(hash(song.seed, 'intro', sec.id))); if (nl) lanes = nl; }
        E.muteLanes(sec, inBar, lanes); shaped = true; } } // alone, the intro is the drop's beat, built up layer by layer
    if (machine && !shaped) { // the machine follows the energy of the song: calm sections thinner, a break keeps a soft pulse and the kick comes back at its end
      if (song.genre !== 'punk') E.shapeDensity(song, { lanes }, type);
      if (type === 'break') { E.breakPulse(song, { lanes }, { lanes: mat.lanes });
        if (song.arr && song.genre !== 'dnb' && sec.bars >= 4 && N === 16 && inBar < sec.bars - 2) { const core = ((res('drop') || {}).beat || (res('chorus') || {}).beat || mat), br = rng(hash(song.seed, 'breakgrow', sec.id)), adds = []; // the break grows: each bar a little more of the song's own groove
          for (const li of [HH, PC, OH]) if (core.lanes && core.lanes[li]) core.lanes[li].forEach((v, st) => { if (v && !lanes[li][st]) adds.push([li, st, v]); });
          for (let i = adds.length - 1; i > 0; i--) { const j = br.int(i + 1); [adds[i], adds[j]] = [adds[j], adds[i]]; }
          adds.slice(0, Math.round(adds.length * inBar / (sec.bars - 2))).forEach(([li, st, v]) => { lanes[li][st] = Math.round(v * (0.5 + 0.4 * inBar / sec.bars)); }); } if (nextSec && sec.bars >= 4 && inBar >= sec.bars - 2 && !E.dnbOn(song)) { const last = inBar === sec.bars - 1; (last ? [0, N / 4, N / 2, 3 * N / 4] : [0, N / 2]).forEach((x) => { lanes[K][x] = Math.max(lanes[K][x], last ? 96 : 78); }); } }
    }
    if (lastBar) { // ending: one clean hit on the one, in the genre's way
      let land = machine && song.arr ? E.aloneWay(song, E.LAND, 'land') : null; if (land === 'ride' && !alone) land = 'land';
      const ln = mat.lanes.map((l) => l.map(() => 0)); ln[K][0] = 118; if (ln[CR]) ln[CR][0] = 100;
      if (land === 'hit') { ln[SN][0] = 116; } // the whole band hits the one
      if (land === 'ride') { lanes.forEach((l, li) => { if (li === CR) return; for (let s = 1; s < N / 2; s++) if (l[s]) ln[li][s] = Math.round(l[s] * 0.85); }); } // the groove rides out half a bar, then it stops
      if (opts.lanes) return { lanes: ln };
      const out = []; ln.forEach((l, li) => l.forEach((v, st) => { if (v) out.push({ t: st * E.STEP, d: E.STEP * (li === CR ? 2 : 1), lane: li, v }); }));
      return E.applyFeel(song, part, out, gbar, opts);
    }
    if (song.touches && !machine && inBar > 0 && type !== 'break') E.touchBar(lanes, r, N, song.kickVar, inBar, type); // bar 1 stays the base as you wrote it
    if (machine && type !== 'break') {
      // small per-bar variation, keep the core recognizable
      if (lb % 2 === 1) { const hx = rng(hash(song.seed, 'hatx', sec.id, Math.floor(inBar / 8))); if (hx.chance(0.5)) { const s = 2 + hx.int(N - 3); if (!lanes[HH][s] && s % 2 === 1) lanes[HH][s] = 34 + hx.int(14); } } // the extra hat is the phrase's, so the groove loops
      if (lb === song.L - 1 && r.chance(0.5)) { const cands = [6, 10, 14].filter((s) => s < N && !lanes[K][s] && !lanes[K][s - 1] && !lanes[K][s + 1] && !(lanes[SN][s] >= 90)); if (cands.length) lanes[K][r.pick(cands)] = 82; }
    }
    // a long section moves on every 8 bars, like a DJ or a drummer would: phrase 1 is the base, every next phrase plays it a little different and ends in a short fill
    if (machine && !shaped && sec.bars >= 12 && song.genre !== 'ambient' && type !== 'break' && type !== 'fill' && N === 16) {
      const ph = Math.floor(inBar / 8), pr = rng(hash(song.seed, 'phrase', sec.id, ph));
      if (ph > 0) E.phraseVary(lanes, pr, N, ph);
      if (inBar % 8 === 7 && inBar < sec.bars - 2 && (!song.arr || rng(hash(song.seed, 'pfillon', sec.id, ph))() < 0.65)) E.phraseFill(lanes, rng(hash(song.seed, 'pfill', sec.id, ph)), N, song.genre); // not every phrase ends in a fill
    }
    if (inBar === 0 && (type === 'chorus' || type === 'drop' || type === 'build' && song.genre === 'techno') && lanes[CR]) lanes[CR][0] = 104;
    else if (lanes[CR] && machine) lanes[CR] = lanes[CR].map(() => 0);
    // groove: ghost notes, soft snares around the backbeat
    if (E.grooveOf(song, sec).ghosts) { const g = rng(hash('ghost', song.seed, sec.type, E.phraseKey(inBar))); for (let s2 = 1; s2 < N; s2++) { if (lanes[SN][s2] || lanes[CP][s2] || s2 % 2 === 0) continue; const near = lanes[SN][s2 + 1] >= 80 || lanes[SN][s2 - 1] >= 80 || lanes[CP][s2 + 1] >= 80; if (near ? g.chance(0.7) : g.chance(0.18)) lanes[SN][s2] = 30 + g.int(10); } }
    // the fill you chose into the next section (auto: the machine's own, only before a new kind of section)
    const dflt = song.dgm ? 'none' : 'auto'; // the groove machine adds nothing by itself: a fill only where you choose one
    let fk = isLastOfSec && nextSec ? sec.fill || dflt : dflt;
    if (fk === 'auto' && endK && machine) fk = endK; // the machine's own stop into what comes next
    if (fk !== 'auto' && fk !== 'none') { if (fk === 'hit' || fk === 'half' || !sec.fill && E.STOPS.includes(fk)) E.stopLanes(lanes, fk, N); else E.applyFill(song, lanes, fk, N, r); }
    if (inBar === 0 && sec !== song.sections[0]) { const prev = song.sections[si - 1]; if (prev && (prev.fill === 'gift' || prev.fill === 'crash' || prev.fill === 'hit' || song.arr && !prev.fill && !song.dgm && (E.arrangeOf(song, si - 1) || {}).stop === 'gift') && lanes[CR]) lanes[CR][0] = 110;
      // a build lands with a crash on the one of the chorus or the drop (the machine's own songs)
      else if (prev && machine && song.arr && !song.dgm && !prev.fill && (prev.type === 'build' || prev.type === 'prechorus') && (type === 'chorus' || type === 'drop') && lanes[CR] && song.genre !== 'ambient') lanes[CR][0] = Math.max(lanes[CR][0], 104); }
    if (fk === 'auto' && song.genre !== 'ambient' && (type === 'fill' || isLastOfSec && nextSec && nextSec.type !== sec.type && nextSec.type !== 'fill') && song.parts.beat.mode !== 'off' && type !== 'break') {
      const st = Math.floor(N / 2);
      const fl = song.genre === 'techno' ? CP : SN;
      if (N === 16 && song.arr && !song.dgm && !E.dnbOn(song)) E.humanFill(song, lanes, N, r, type, type === 'fill' || type === 'build' || !!(nextSec && (nextSec.type === 'chorus' || nextSec.type === 'drop')));
      else for (let s = st; s < N; s++) { const v = clamp(48 + Math.round((s - st) / (N - st) * 60) + r.int(8), 30, 120); if (s % (song.genre === 'techno' || type === 'build' ? 1 : 2) === 0 || s >= N - 2) lanes[fl][s] = Math.max(lanes[fl][s], v); }
      if (!(N === 16 && song.arr && !song.dgm && !E.dnbOn(song))) for (let s = st; s < N; s++) if (lanes[K][s] && s !== st) lanes[K][s] = 0; // the drummer's fill places its own foot
      if (nextSec && (nextSec.type === 'chorus' || nextSec.type === 'drop' || nextSec.type === 'break')) { lanes[OH][N - 1] = 0; lanes[HH][N - 1] = 0; }
    }
    // the rising roll on the last bars of a build: played, not printed (learned in the Journey Machine). In 4/4 it leapfrogs over
    // snare, perc and clap with accents on the beat, ghost notes, flams and a breathing hand, thirty seconds only at the very end;
    // other metres keep the straight roll
    const playedRoll = (type === 'build' || type === 'prechorus') && machine && N === 16 && sec.bars - inBar <= 2;
    if ((type === 'build' || type === 'prechorus') && machine && !playedRoll) { // rising roll on the last bars
      const left = sec.bars - inBar;
      if (left <= 2) for (let s = 0; s < N; s += (left === 1 ? 1 : 2)) lanes[SN][s] = Math.max(lanes[SN][s], 50 + Math.round(s / N * 50));
    }
    if (E.kitOf(song) && (machine || !lanes.slice(8).some((l) => l && l.some((v) => v > 0)))) E.bmRoles(song, sec, inBar, lanes, N, type, fk === 'auto' ? (type === 'fill' || isLastOfSec && !!nextSec && nextSec.type !== sec.type && nextSec.type !== 'fill') && type !== 'break' : fk !== 'none' && !E.STOPS.includes(fk) && isLastOfSec && !!nextSec);
    if (mach && A.beatLanes) lanes.forEach((l, li) => { if (!A.beatLanes.includes(li) && li !== CR) l.fill(0); }); // a quiet verse plays only the bones of the beat
    if (machine && E.streamOf(song)) { const k = E.streamK(song); [[HH, 0.35], [OH, 0.3], [K, 0.15], [SN, 0.2], [CP, 0.2]].forEach(([li, a]) => { if (lanes[li]) lanes[li] = lanes[li].map((v) => v ? Math.max(12, Math.round(v * (1 - a * k))) : 0); }); if (k >= 0.8 && N === 16 && lanes[HH]) for (let s = 1; s < N; s += 2) lanes[HH][s] = 0; if (E.beachOf(song) && N === 16) { const rk = rng(hash(song.seed, 'beachkick', si, inBar)), keep3 = rk.chance(0.55); if (lanes[K]) lanes[K] = lanes[K].map((v, s) => s === 0 || s === 8 && keep3 ? v : 0); if (lanes[K2]) lanes[K2].fill(0); [[HH, 0.8], [OH, 0.7], [SN, 0.75], [CP, 0.75], [PC, 0.8]].forEach(([li, a]) => { if (lanes[li]) lanes[li] = lanes[li].map((v) => v ? Math.max(10, Math.round(v * a)) : 0); }); } } // the stream: the beat carries, it does not push
    if (machine && E.dnbOn(song) && !(mach && A && A.beatLanes) && !(isLastOfSec && nextSec) && !(sec.bars >= 12 && inBar % 8 === 7 && inBar < sec.bars - 2) && !(type === 'build' && sec.bars - inBar <= 2)) E.dnbLoop(song, si, sec, inBar, lanes, N, type);
    if (machine && song.genre === 'triphop' && N === 16 && lanes[SN]) lanes[SN] = lanes[SN].map((v, s) => (s === 4 || s === 8 || s === 12) && v >= 60 ? Math.max(v, 106) : v); // the trip hop snare is fat
    if (machine && song.genre === 'minimal' && N === 16 && lanes[CP] && lanes[SN] && lanes[K] && lanes[K].some(Boolean) && ['verse', 'chorus', 'drop', 'build'].includes(type) && !lanes[SN][4] && !lanes[CP][4] && !lanes[SN][12] && !lanes[CP][12]) { lanes[CP][4] = 58; lanes[CP][12] = 64; } // a light clap on two and four
    if (machine && E.HATWIND[song.genre] && !E.dnbOn(song)) E.hatWind(song, si, sec, inBar, lanes, N, type, isLastOfSec && !!nextSec && nextSec.type !== sec.type); // drum and bass: the hats stay as loud as the loop, they do not swell bar by bar
    if (machine && type === 'break' && E.trainOf(song) && N === 16 && lanes[HH] && !lanes[HH].some(Boolean)) for (let s = 2; s < N; s += 4) lanes[HH][s] = 34 + ((s * 7 + inBar) % 10); // the wheels keep turning in the break, softly
    if (machine && song.arr && !isLastOfSec && type !== 'break' && type !== 'fill' && !stopTime && !(sec.bars >= 12 && inBar % 8 === 7)) E.stutter(song, si, sec, inBar, lanes, N, type); // a little stutter where the genre trips
    E.laneFxApply(song, sec, inBar, lanes, N);
    if (machine && N === 16) E.beatJourney(song, sec, inBar, lanes, type, nextSec, alone);
    if (machine && N === 16 && song.arr) E.breathe(song, si, sec, inBar, lanes, type);
    if (machine && N === 16 && song.arr) E.together(song, si, sec, inBar, lanes, type, nextSec); // the drums play as one band (before the phoenix, so it compares like with like)
    if (machine && N === 16 && !opts.noPhoenix && gbar >= 2 && !['break', 'build', 'fill', 'outro'].includes(type)) { // the phoenix: after a silence the beat comes back reinvented, fresh but familiar, then settles into its base
      const cnt = (b) => { try { const x = E.renderBar(song, 'beat', b, res, { lanes: true, noPhoenix: true }); return x && x.lanes ? x.lanes.reduce((t, l, li) => t + (l && li <= CP ? l.filter(Boolean).length : 0), 0) : 0; } catch (e) { return 99; } }; // the phoenix listens to kick, snare and clap: a hat or a guest that breathes is not a silence
      const here = lanes.reduce((t, l, li) => t + (l && li <= CP ? l.filter(Boolean).length : 0), 0), p1 = cnt(gbar - 1);
      const phx = (ib) => p1 <= here * 0.35 || rng(hash(song.seed, 'phx', si, Math.floor(Math.max(0, ib) / 8)))() < 0.4; // a comeback is an event, not a clock: after a real silence always, after a short gap only now and then
      if (here >= 5 && p1 < here * 0.65 && p1 <= here - 4) { if (phx(inBar)) E.phoenix(song, sec, inBar, lanes, 1); }
      else if (here >= 5 && !(p1 < here * 0.65 && p1 <= here - 4)) { const p2 = cnt(gbar - 2); if (p2 < here * 0.65 && p2 <= here - 4 && (p2 <= here * 0.35 || rng(hash(song.seed, 'phx', si, Math.floor(Math.max(0, inBar - 1) / 8)))() < 0.4)) E.phoenix(song, sec, inBar, lanes, 2); }
    }
    if (stopTime) E.stopLanes(lanes, 'hit', N); // stop time: one hit per bar
    if (E.STOPS.includes(fk)) { if (fk === 'hit' || fk === 'half' || !sec.fill) E.stopLanes(lanes, fk, N); else E.applyFill(song, lanes, fk, N, r); } // a stop stays a stop, whatever the mixer adds
    E.muteLanes(sec, inBar, lanes);
    if (opts.lanes) return { lanes }; // the grid asks what this bar really plays
    lanes.forEach((l, li) => l.forEach((v, s) => { if (v > 0) notes.push({ t: s * E.STEP, d: E.STEP, lane: li, v }); }));
    if (playedRoll) notes.push(...E.playedRoll(song, gbar, sec.bars - inBar === 1, N));
    if (machine && N === 16 && (type === 'build' || type === 'prechorus') && isLastOfSec && nextSec && (nextSec.type === 'drop' || nextSec.type === 'chorus')) notes = notes.filter((n) => n.t < (N - 1) * E.STEP - 6); // one breath of silence, then the drop hits
    // (the extra late trip hop snare is gone: four layers of leaning back made it timid)
    if (machine && song.arr && E.dnbOn(song) && !E.CALM_TYPES.includes(type)) notes.forEach((n) => { if (Math.round(n.t / E.STEP) % 2 === 1) n.t += 12; }); // the break swings a little, like a sampled break
  } else if (lastBar && !bo) { // ending: everyone lands together on the one
    let home = res(si).ctxChords && res(si).ctxChords.bars[0] || { root: song.key.root, q: song.key.scale === 'major' ? 'M' : 'm' };
    if (song.genre === 'divine') home = { root: song.key.root, q: 'M' }; // home, and in light: even a dark track ends on a major chord
    if (part === 'chords') notes = E.voice(home, null, 52, 72).map((p) => ({ t: 0, d: BT - 30, p, v: 78 }));
    else if (part === 'pad') notes = E.voice(home, null, 55, 76).map((p) => ({ t: 0, d: BT - 30, p, v: 64 }));
    else if (part === 'bass') notes = [{ t: 0, d: BT - 30, p: pitchNear(home.root, 38), v: 104 }];
    else { const lastMel = mat.notes.length ? mat.notes[mat.notes.length - 1].p : 72; notes = [{ t: 0, d: BT - 30, p: pitchNear(home.root, lastMel), v: 96 }]; }
  } else if (part === 'chords') {
    const c = mat.bars[lb];
    if (!c) return [];
    notes = E.chordRhythm(song, c, res(si).prevVoicing, r, type, inBar === 0);
  } else {
    for (const n of mat.notes) {
      const nb = Math.floor(n.s / N);
      if (nb !== lb) continue;
      notes.push({ t: (n.s % N) * E.STEP, d: Math.max(30, n.d * E.STEP - 12), p: n.p, v: n.v });
    }
    if (!bo && part === 'bass' && type === 'build' && E.machineish(song, sec, 'bass') && sec.bars - inBar <= 1) notes = notes.filter((n) => n.t < BT / 2);
    // a chord you changed in this one bar: the machine's pad and bass follow it there
    const cbo = !bo && (part === 'pad' || part === 'bass') && E.barOwnOf(song, sec, 'chords', inBar);
    if (cbo && notes.length && E.machineish(song, sec, part)) {
      const oc = res(si).ctxChords && res(si).ctxChords.bars[lb], nc = cbo.bars[lb];
      if (oc && nc && (oc.root !== nc.root || oc.q !== nc.q)) {
        if (part === 'pad') { const v = notes[0].v; notes = E.voice(nc, null, 55, 76).map((p) => ({ t: 0, d: BT - 30, p, v })); }
        else { let d = ((nc.root - oc.root) % 12 + 12) % 12; if (d > 6) d -= 12; notes = notes.map((n) => Object.assign({}, n, { p: n.p + d })); }
      }
    }
  }
  if (mach && part !== 'beat') {
    if (part === 'chords' && A.harm === 'stabs') notes = E.stabNotes(song, notes, si, lb, N);
    else if (part === 'chords' && A.harm === 'drone') notes = E.droneBar(song, lb, BT, A.line, 48);
    else if (part === 'pad' && A.harm === 'drone') notes = E.droneBar(song, lb, BT, A.line, 50);
    else if (part === 'bass' && A.lead === 'riff' && notes.length) notes = E.riffBar(song, type, res(si).ctxChords && res(si).ctxChords.bars[lb], lb, BT, N, A.harm === 'drone' || A.harm === 'none');
    else if (part === 'melody' && A.lead === 'riff') notes = notes.filter((n, k) => k % 2 === 0 || n.t % (E.STEP * 4) === 0 || n.d >= E.STEP * 4); // the riff talks, the melody leaves room
  }
  if (part !== 'beat' && !lastBar && !bo && E.machineish(song, sec, part)) notes = E.partEnergy(part, notes, type, N);
  if (part !== 'beat' && !lastBar && !bo && E.machineish(song, sec, part) && !(sec.laneFx && sec.laneFx[part])) notes = E.repeatVary(song, si, part, notes, inBar, N);
  if (part !== 'beat') { if (E.partIsOff(sec, inBar, part)) return []; if (!lastBar && !bo) notes = E.partFxApply(song, sec, inBar, part, notes, N); }
  if (part !== 'beat' && endK && E.STOPS.includes(endK) && song.arr && E.machineish(song, sec, part)) notes = E.stopNotes(part, notes, endK, BT); // the band stops with the drums
  if (part !== 'beat' && song.arr) { const lift = E.liftOf(song); if (lift && si >= lift.from) notes = notes.map((n) => Object.assign({}, n, { p: n.p + lift.by })); } // the last chorus a step higher
  if (part !== 'beat' && stopTime) notes = E.stopNotes(part, notes, 'hit', BT); // stop time: the band hits the one with the drums
  if (song.arr && song.raw && !bo && !lastBar) notes = E.rawNotes(song, part, notes, type + ':' + (part === 'beat' ? E.phraseKey(inBar) : inBar) + ':' + sec.bars, N, BT, isLastOfSec && !!nextSec && (!!endK || !!sec.fill && sec.fill !== 'auto' && sec.fill !== 'none'), A && A.boost);
  if (mach && part === 'melody' && A.grow && notes.length && (A.grow >= 2 || song.sections.map((x) => x.type).lastIndexOf(sec.type) === si) && !['blues', 'songwriter', 'hiphop', 'punk', 'ambient', 'dub', 'triphop', 'acid', 'dubtechno', 'minimal'].includes(song.genre)) notes = notes.concat(notes.map((n) => Object.assign({}, n, { p: n.p + 12, v: Math.round(n.v * 0.7) })).filter((n) => n.p <= 96)); // the last big chorus: the lead doubled an octave up
  if (mach && part === 'melody' && notes.length) { // the journey and the echoes
    if (E.hypnoOf(song)) notes = E.hypnoJourney(song, sec, inBar, notes, N);
    if (E.hypnoOf(song) && E.streamK(song) >= 0.8) { notes = notes.slice().sort((a, b) => a.t - b.t); notes.forEach((n, i) => { const nx = notes[i + 1]; n.d = Math.max(n.d, (nx ? nx.t : BT) - n.t - 8); }); } // a ripple, not a tick
    else if (type === 'build' && E.MYST[song.genre]) notes = E.buildRise(song, sec, inBar, notes);
    if (E.echoOf(song) && !(E.hypnoOf(song) && type !== 'break' && type !== 'intro' && type !== 'outro')) notes = E.echoes(notes, BT, E.streamK(song) >= 0.8);
  }
  if (mach && part === 'chords' && notes.length && E.dnbOn(song) && !lastBar && !bo) notes = E.dnbLock(song, si, sec, inBar, 'chords', notes, BT, type, res(si).ctxChords && res(si).ctxChords.bars[lb]); // drum and bass: the chords hit with the kicks
  else if (mach && part === 'chords' && notes.length && E.streamK(song) >= 0.8) notes = E.streamChords(notes, BT); // the stream: long chords, no stabs
  else if (mach && part === 'chords' && notes.length && song.arr && E.CHORD_HOLD[song.genre]) notes = E.holdChords(notes, BT, E.CHORD_HOLD[song.genre]);
  if (mach && part !== 'beat' && notes.length && (E.streamOf(song) || E.liquidK(song) >= 0.8) && !E.trainOf(song)) notes = E.trainFade(song, si, sec, inBar, part, notes);
  if (mach && part !== 'beat' && notes.length && E.trainOf(song)) { notes = E.trainFade(song, si, sec, inBar, part, notes); if (part === 'bass' && type === 'break') notes = notes.map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.75) })); }
  if (part === 'bass' && !bo && !lastBar && notes.length) notes = E.bassGuard(song, si, notes, res(si).ctxChords && res(si).ctxChords.bars[lb], N, BT); // the bass stays the foundation, whatever varies on top
  if (mach && part === 'bass' && notes.length && E.liquidK(song) && !lastBar && !bo) { notes = E.dnbOn(song) ? E.dnbLock(song, si, sec, inBar, 'bass', notes, BT, type) : E.liquidBass(notes, BT, E.liquidK(song)); if (type === 'break') notes = notes.map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.7) })); } // the river's bass glides
  if (mach && E.beachOf(song) && (part === 'bass' || part === 'chords') && notes.length && res(si).ctxChords) { // the beach: waves, not patterns
    const cb = res(si).ctxChords.bars, ch = cb[lb], rb = rng(hash(song.seed, 'beach', part, si, inBar));
    if (ch) notes = part === 'bass' ? E.beachBass(song, ch, cb[(lb + 1) % song.L], BT, rb) : E.beachChords(song, ch, inBar > 0 && cb[(lb + song.L - 1) % song.L] && cb[(lb + song.L - 1) % song.L].root === ch.root && cb[(lb + song.L - 1) % song.L].q === ch.q, BT, rb);
  }
  if (mach && E.beachOf(song) && part !== 'beat' && notes.length) { const br = rng(hash(song.seed, 'breath', si)), len = 2 + br.int(3), ph = br() * Math.PI, g = 0.9 + 0.1 * Math.sin(ph + Math.PI * 2 * inBar / len); notes = notes.map((n) => Object.assign({}, n, { v: clamp(Math.round(n.v * g), 16, 127) })); } // everything breathes together, a slow uneven breath
  if (song.genre === 'divine' && part !== 'beat' && part !== 'pad' && !bo) notes = notes.map((n) => Object.assign({}, n, { v: Math.min(127, Math.round(n.v * 1.12 + 4)) })); // Divine Monday plays with a bit more bite
  if (part === 'pad' && song.genre === 'divine' && !bo && !lastBar && song.parts.pad.mode !== 'off' && !(E.partIsOff && E.partIsOff(sec, inBar, part))) notes = notes.concat(E.lightC(song, inBar, res(si).ctxChords && res(si).ctxChords.bars[lb], si));
  if (part !== 'beat' && (notes.length || part === 'answer') && song.arr && !bo && !lastBar && E.machineish(song, sec, part) && !stopTime) notes = E.band(song, si, sec, inBar, part, notes, res, gbar, N, BT, type, nextSec, isLastOfSec);
  if (part !== 'beat' && E.FLAVOR[song.genre] && !bo && !lastBar && song.arr && E.machineish(song, sec, part) && notes.length && (!['intro', 'break', 'outro'].includes(type) || (song.genre === 'acid' || song.genre === 'techno') && type !== 'break' || song.genre === 'techno' && part === 'melody')) { try { notes = E.FLAVOR[song.genre](song, part, notes, { type, inBar, lb, N, BT, si, chord: res(si).ctxChords && res(si).ctxChords.bars[lb], bars: res(si).ctxChords && res(si).ctxChords.bars, pk: E.phraseKey(inBar) }) || notes; } catch (e) { /* the plain version stays */ } } // each genre its own character
  if (opts.preFeel) return notes;
  if (part !== 'beat' && !opts.noHook && !(part === 'melody' && E.SEQ.has(song.genre)) && !bo && !lastBar && song.arr && E.machineish(song, sec, part) && !E.streamOf(song) && !E.beachOf(song) && notes.length) { // the hook: the same place plays the same music, so it can be remembered
    const ref = E.hookRef(song, gbar, part);
    if (ref !== gbar) { let rn = null; try { rn = E.renderBar(song, part, ref, res, Object.assign({}, opts, { noHook: true, preFeel: true })); } catch (e) { rn = null; }
      if (rn && rn.length) { const lift = E.liftOf(song), rsi = E.sectionAt(song, ref).i; notes = rn.map((n) => Object.assign({}, n, { p: n.p + (lift && si >= lift.from && rsi < lift.from && n.p != null && part !== 'beat' ? lift.by : 0) })); } } }
  if (part === 'melody' && !opts.noHook && !bo && !lastBar && notes.length && (type === 'chorus' || type === 'drop') && E.machineish(song, sec, part)) { const up = E.chorusUp(song, res); if (up) notes = notes.map((n) => Object.assign({}, n, { p: n.p + up })); } // the chorus always lifts
  const felt = E.flavorTime(song, part, E.applyFeel(song, part, notes, gbar, opts), sec, inBar);
  return mach && part !== 'beat' && E.streamOf(song) ? E.streamCalm(song, part, felt) : felt;
};
// which bar a tonal part copies, so a hook comes back: a chorus or drop plays like the first one; chords, bass and pad in a verse play like the first verse;
// inside a section bars 5 to 7 of a phrase play like bars 1 to 3 and the next phrase like the first. The last bar of a phrase and of a section stays its own: the ending, the answer
E.hookRef = function (song, gbar, part) {
  for (let guard = 0; guard < 6; guard++) { const at = E.sectionAt(song, gbar); if (!at) return gbar; const { s: sec, inBar, i: si } = at, k = inBar % 8, twelve = song.genre === 'blues' && song.L === 12;
    if (twelve ? inBar % 12 === 11 || inBar === sec.bars - 1 : k === 7 || inBar === sec.bars - 1) return gbar;
    const cross = sec.type === 'chorus' || sec.type === 'drop' || (sec.type === 'verse' && part !== 'melody' && part !== 'answer');
    if (cross) { const fi = song.sections.findIndex((x) => x.type === sec.type); if (fi >= 0 && fi < si && song.sections[fi].bars > inBar && !(inBar === song.sections[fi].bars - 1)) { gbar = E.sectionStart(song, fi) + inBar; continue; } }
    if (twelve) { if (inBar >= 12) { gbar -= 12; continue; } return gbar; } // a blues counts to twelve: copying eight bars back lost the form
    if (inBar >= 8) { gbar -= 8; continue; }
    if (k >= 4) { gbar -= 4; continue; }
    return gbar; }
  return gbar;
};
// the chorus melody sits higher than the verse; if the machine wrote it lower or level, it goes up an octave (when it stays singable)
E.chorusUp = function (song, res) {
  const v = (res('verse') || {}).melody, c = (res('chorus') || {}).melody || (res('drop') || {}).melody; if (!v || !c || !v.notes || !c.notes || !v.notes.length || !c.notes.length) return 0;
  const avg = (m) => m.notes.reduce((a, n) => a + n.p, 0) / m.notes.length, hi = Math.max(...c.notes.map((n) => n.p));
  if (avg(c) >= avg(v) + 2) return 0;
  return hi + 12 <= 88 ? 12 : 0; // an octave keeps every note in the key
};
// the foundation: one bass note at a time, and the root on the one (styles that live on the offbeat keep their offbeat)
E.OFFBEAT_BASS = ['offbeat', 'rolling', 'euro', 'minimal', 'tech', 'organ', 'garage', 'acid'];
E.bassMono = function (notes, style) { // one note at a time; a 303 keeps its slides, they are overlapping notes on purpose
  notes = notes.slice().sort((a, b) => a.t - b.t || b.v - a.v); if (style === 'acid') return notes;
  if (style === 'glide') { const mono = []; for (const n of notes) { const prev = mono[mono.length - 1]; if (prev && Math.abs(prev.t - n.t) < 30) continue; if (prev) { const gap = n.t - (prev.t + prev.d); if (gap >= 0 && gap <= E.STEP || gap < -40) prev.d = Math.max(30, n.t - prev.t + 40); } mono.push(Object.assign({}, n)); } return mono; }
  const mono = []; for (const n of notes) { const prev = mono[mono.length - 1]; if (prev && Math.abs(prev.t - n.t) < 30) continue; if (prev && prev.t + prev.d > n.t - 10) prev.d = Math.max(30, n.t - prev.t - 10); mono.push(Object.assign({}, n)); }
  return mono.filter((n) => n.d >= 30);
};
E.bassGuard = function (song, si, notes, chord, N, BT) {
  const style = E.bassStyleOf ? E.bassStyleOf(song, song.sections[si] && song.sections[si].type) : '';
  notes = E.bassMono(notes, style);
  if (chord && notes.length && !E.OFFBEAT_BASS.includes(style) && !notes.some((n) => n.t < E.STEP)) {
    const lift = E.liftOf ? E.liftOf(song) : null, root = (chord.root + (lift && si >= lift.from ? lift.by : 0)) % 12, first = notes[0];
    const p = pitchNear(root, first.p);
    if (first.t >= E.STEP * 2) notes.unshift({ t: 0, d: Math.max(30, first.t - 10), p, v: Math.max(first.v, 96) }); else { const t0 = first.t; first.t = 0; first.d += t0; }
  }
  return notes;
};
// a drummer's small changes from bar to bar, on top of your base. Not coin flips over the whole bar:
// ghost notes sit in the pockets around the backbeat (a pickup just before it, an echo just after),
// rise into the hit they lead to, never land on a kick, and there are more of them in busier sections and at the end of a phrase
function shuf(r, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
E.phraseVary = function (lanes, r, N, ph) {
  const has = (li) => lanes[li] && lanes[li].some(Boolean);
  const free = (s) => !lanes[K][s] && !(lanes[SN][s] >= 80) && !(lanes[CP][s] >= 80);
  const ways = [
    () => { if (!has(HH)) return false; for (let s = 1; s < N; s += 2) if (!lanes[HH][s] && !lanes[OH][s] && lanes[HH][s - 1] && r.chance(0.6)) lanes[HH][s] = 30 + r.int(12); return true; }, // busier hats
    () => { let n = 0; for (const s of [N / 2 - 2, N - 2]) if (lanes[HH][s] && !lanes[OH][s]) { lanes[OH][s] = Math.max(60, lanes[HH][s]); lanes[HH][s] = 0; n++; } return n > 0; }, // hats open up
    () => { const back = []; for (let s = 1; s < N; s++) if (lanes[SN][s] >= 80 || lanes[CP][s] >= 80) back.push(s); let n = 0; for (const b of back) for (const s of [b - 1, b + 3]) if (s > 0 && s < N && s % 2 === 1 && free(s) && !lanes[SN][s] && r.chance(0.55)) { lanes[SN][s] = 30 + r.int(10); n++; } return n > 0; }, // ghost snares
    () => { let n = 0; for (const s of shuf(r, [3, 7, 11, 13, 15]).slice(0, 2)) if (!lanes[PC][s] && free(s)) { lanes[PC][s] = 46 + r.int(18); n++; } return n > 0; }, // a percussion answer
    () => { if (!has(HH)) return false; for (let s = 0; s < N; s += 4) if (lanes[HH][s]) lanes[HH][s] = Math.min(110, lanes[HH][s] + 16); for (let s = 2; s < N; s += 4) if (lanes[HH][s]) lanes[HH][s] = Math.max(30, lanes[HH][s] - 14); return true; } // the hat accent moves
  ];
  const order = shuf(r, ways.map((w, i) => i));
  let done = 0; for (const i of order) { if (done >= (ph > 1 ? 2 : 1)) break; if (ways[i]()) done++; }
};
E.phraseFill = function (lanes, r, N, g) {
  const fl = g === 'techno' ? CP : SN, kind = r.pick(['roll', 'flam', 'drop']), st = N - 4;
  if (kind === 'roll') { const fig = r.pick([[[12, 62], [13, 38], [14, 74], [15, 92]], [[12, 70], [14, 80], [15, 96]], [[13, 40], [14, 78], [15, 94]], [[11, 44], [12, 74], [14, 90]]]); fig.forEach(([s, v]) => { lanes[fl][s] = Math.max(lanes[fl][s], clamp(v + (s % 2 ? -5 : 2) + r.int(7) - 3, 26, 120)); }); } // a short phrase fill: two hands, ghost and accent, not a ramp
  else if (kind === 'flam') { lanes[fl][N - 3] = Math.max(lanes[fl][N - 3], 70 + r.int(10)); lanes[fl][N - 1] = Math.max(lanes[fl][N - 1], 88 + r.int(10)); lanes[OH][N - 2] = Math.max(lanes[OH][N - 2], 72); lanes[HH][N - 2] = 0; }
  else { for (let s = st; s < N; s++) lanes[K][s] = 0; lanes[fl][N - 2] = Math.max(lanes[fl][N - 2], 74 + r.int(10)); lanes[fl][N - 1] = Math.max(lanes[fl][N - 1], 90 + r.int(10)); }
  for (let s = st + 1; s < N; s++) if (lanes[K][s] && kind !== 'drop' && lanes[fl][s] >= 70) lanes[K][s] = 0;
};
E.touchBar = function (lanes, r, N, kickVar, inBar, type) {
  const energy = E.DENSITY[type] != null ? E.DENSITY[type] : 0.7;
  const back = []; for (let s = 1; s < N; s++) if (lanes[SN][s] >= 80 || lanes[CP][s] >= 80) back.push(s);
  const free = (s) => s > 0 && s < N && !lanes[SN][s] && !lanes[CP][s] && !lanes[K][s];
  if (back.length) {
    const pockets = [];
    for (const b of back) { pockets.push({ s: b - 1, w: 1, v: 44 }); pockets.push({ s: b + 1, w: 0.55, v: 32 }); } // pickup into the hit, echo after it
    pockets.push({ s: N - 1, w: inBar % 4 === 3 ? 1 : 0.35, v: 46 }); // the last 16th leads into the next bar, most at a phrase end
    const want = Math.max(0, Math.round(energy * 2 + (inBar % 4 === 3 ? 1 : 0) - (r.chance(0.35) ? 1 : 0)));
    const cand = pockets.filter((p) => free(p.s));
    for (let k = 0; k < want && cand.length; k++) {
      const tot = cand.reduce((a, p) => a + p.w, 0); let x = r() * tot, i = 0; for (; i < cand.length - 1; i++) { x -= cand[i].w; if (x <= 0) break; }
      const p = cand.splice(i, 1)[0]; lanes[SN][p.s] = p.v + r.int(6);
    }
  }
  // the hats breathe: now and then one soft in-between hat, or one dropped
  const odd = []; for (let s = 1; s < N; s += 2) odd.push(s);
  if (r.chance(0.3 + 0.3 * energy)) { const s = r.pick(odd); if (!lanes[HH][s] && !lanes[OH][s] && lanes[HH].some(Boolean)) lanes[HH][s] = 30 + r.int(14); }
  if (r.chance(0.3)) { const hs = odd.filter((s) => lanes[HH][s] && lanes[HH][s] < 90); if (hs.length) lanes[HH][r.pick(hs)] = 0; }
  // an open hat at the end of a phrase
  if (inBar % 4 === 3 && r.chance(0.5)) { const s = r.pick([N - 2, Math.floor(N / 2) - 2].filter((x) => x > 0)); if (lanes[HH][s] && !lanes[OH][s]) { lanes[OH][s] = lanes[HH][s]; lanes[HH][s] = 0; } }
  if (kickVar && inBar % 2 === 1 && r.chance(0.55)) { const cands = [3, 6, 7, 10, 11, 14].filter((s) => s < N && !lanes[K][s] && !lanes[K][s - 1] && !lanes[K][s + 1] && !(lanes[SN][s] >= 90)); if (cands.length) lanes[K][r.pick(cands)] = 70 + r.int(20); }
};
// per drum, through the section: sec.laneFx[lane] = {
//   rnd: seed, kind: what the variation does, amt: 1 subtle, 2 medium, 3 wild, every: 1, 2, 4 or 'cr' (call 3 bars, response 5),
//   prog: how it grows, from/to: only these bars of the section (0 based, inclusive) }
E.PROGS = { none: 'No progression', in: 'In: thin to full', out: 'Out: full to thin', swell: 'Swell: softer to louder', fade: 'Fade: louder to softer', stair: '2 steps up, 1 back', wave: 'Wave: up, down, up', walk: 'Accent walks', open: 'Opens: closed to open hat', end16: 'Ends in 16ths', endout: 'Drops out at the end' };
E.VARKINDS = { mix: 'Mixed', ghost: 'Ghost notes', shift: 'Shift', thin: 'Thin out', accent: 'Accents', roll: 'Rolls and flams', displace: 'Displace', euclid: 'Euclid', swap: 'Swap drum' };
E.EVERY = { 1: 'every bar', 2: 'every 2 bars', 4: 'every 4 bars', cr: 'call 3, answer 5' };
E.SWAP_TO = [1, 0, 3, 2, 6, 4, 4, 5]; // kick<>kick 2, snare<>clap, hihat>perc, open hat>hihat, perc>hihat, crash>open hat
function euclid(k, n, rot) { const o = new Array(n).fill(0); if (k <= 0) return o; for (let i = 0; i < n; i++) if (Math.floor((i + 1) * k / n) !== Math.floor(i * k / n)) o[(i + rot) % n] = 1; return o; }
E.varyLane = function (lanes, li, kind, amt, r, N) {
  const l = lanes[li], top = Math.max(...l) || 90;
  // rhythm respect: the kick on the one and the backbeat (beats 2 and 4) are never taken away or moved
  const prot = li === K ? [0] : (li === SN || li === CP) && N % 4 === 0 ? [N / 4, N * 3 / 4] : [], keep = prot.filter((s) => l[s]).map((s) => [s, l[s]]);
  const on = () => l.map((v, s) => (v ? s : -1)).filter((s) => s >= 0 && !prot.includes(s));
  E.varyLaneRaw(lanes, li, kind, amt, r, N, l, top, on);
  if (kind !== 'swap') keep.forEach(([s, v]) => { l[s] = Math.max(l[s], v); });
};
E.varyLaneRaw = function (lanes, li, kind, amt, r, N, l, top, on) {
  const okK = (s) => !(li === K && lanes[SN][s] >= 90); // never a kick on a hard snare
  const ops = amt >= 3 ? 3 + r.int(2) : amt === 2 ? 2 : r.chance(0.75) ? 1 : 0;
  if (kind === 'displace') { const k = amt >= 3 ? 1 + r.int(3) : 1, d = r.chance(0.5) ? k : N - k, c = l.slice(); for (let s = 0; s < N; s++) l[(s + d) % N] = c[s]; return; }
  if (kind === 'euclid') { const n0 = on().length || 3, k = clamp(n0 + r.int(2 * amt + 1) - amt, 1, N - 1), e = euclid(k, N, r.int(N)); const v = Math.round(l.filter(Boolean).reduce((a, x) => a + x, 0) / Math.max(1, l.filter(Boolean).length)) || 90; for (let s = 0; s < N; s++) l[s] = e[s] && okK(s) ? v : 0; return; }
  if (kind === 'swap') { const to = lanes[E.SWAP_TO[li]]; if (!to) return; const ss = l.map((v, x) => (v ? x : -1)).filter((x) => x >= 0), take = amt >= 3 ? ss : ss.filter(() => r.chance(amt === 2 ? 0.6 : 0.35)); for (const s of take) { to[s] = Math.max(to[s], l[s]); l[s] = 0; } return; }
  if (kind === 'accent') { const ss = on(); ss.forEach((s) => { l[s] = clamp(Math.round(l[s] * (r.chance(0.3 + 0.1 * amt) ? 1.25 : 0.62 + 0.1 * (3 - amt))), 20, 124); }); return; }
  for (let i = 0; i < ops; i++) {
    const k = kind === 'mix' ? r.pick(['ghost', 'shift', 'thin', 'roll']) : kind;
    const odd = []; for (let s = 1; s < N; s += 2) if (!l[s] && okK(s)) odd.push(s);
    if (k === 'ghost' && odd.length) l[r.pick(odd)] = Math.max(24, Math.round(top * (0.32 + 0.06 * r.int(3))));
    else if (k === 'thin') { const w = on().filter((s) => (amt >= 3 ? s !== 0 : s % 4 !== 0)); if (w.length > (amt >= 3 ? 0 : 1)) l[r.pick(w)] = 0; }
    else if (k === 'shift') { const w = on().filter((s) => s % 4 !== 0); if (w.length) { const s = r.pick(w), t = s + r.pick([-1, 1]); if (t > 0 && t < N && !l[t] && okK(t)) { l[t] = l[s]; l[s] = 0; } } }
    else if (k === 'roll') { const w = on().filter((s) => s + 1 < N && !l[s + 1] && okK(s + 1)); if (w.length) { const s = r.pick(w); l[s + 1] = Math.round(l[s] * 0.7); if (amt >= 3 && s + 2 < N && !l[s + 2] && okK(s + 2)) l[s + 2] = Math.round(l[s] * 0.85); } }
  }
};
E.FOUR = ['techno', 'house', 'acid', 'trance', 'eurodance', 'ebm'];
E.laneFxApply = function (song, sec, b, lanes, N) {
  const fx = sec.laneFx; if (!fx) return;
  for (const key of Object.keys(fx)) {
    const li = +key, l = lanes[li]; let f = fx[key]; if (!f || !l) continue;
    if (song.arr && li === K && E.FOUR.includes(song.genre)) { // four on the floor stays on the grid everywhere: the mixer may add to the kick, never move it; in the main sections it never thins it either
      f = Object.assign({}, f, { kind: f.kind && /shift|displace|euclid|thin|mix|swap/.test(f.kind) ? 'ghost' : f.kind });
      if (['verse', 'chorus', 'drop', 'prechorus'].includes(sec.type) && ['in', 'out', 'stair', 'wave', 'walk'].includes(f.prog)) f.prog = 'none';
    }
    if (song.arr && sec.type === 'outro' && f.prog === 'in') f = Object.assign({}, f, { prog: 'out' }); // an outro thins out toward the end, it does not grow
    const from = f.from != null ? clamp(f.from, 0, sec.bars - 1) : 0, to = f.to != null ? clamp(f.to, from, sec.bars - 1) : sec.bars - 1;
    if (b < from || b > to) continue; // only the bars you chose
    const span = Math.max(1, to - from), k = b - from;
    if (f.rnd && b > 0) { // the variation; bar 1 stays your base
      const ev = f.every || 1, cr = ev === 'cr';
      const hit = cr ? k % 8 >= 3 : ev === 2 ? k % 2 === 1 : ev === 4 ? k % 4 === 3 : true;
      if (hit) E.varyLane(lanes, li, f.kind || 'mix', f.amt || 1, rng(hash('lanefx', f.rnd, li, cr ? Math.floor(k / 8) : b)), N); // call and response: the answer is one phrase
    }
    if (f.prog && f.prog !== 'none') {
      const stair = (x) => x - 2 * Math.floor(x / 3), smax = Math.max(1, stair(span), stair(Math.max(0, span - 1)));
      const p = f.prog === 'stair' ? stair(k) / smax : f.prog === 'wave' ? 0.5 - 0.5 * Math.cos(k / span * Math.PI * 3) : k / span;
      const keepBy = (keep) => { const on = l.map((v, s) => (v ? s : -1)).filter((s) => s >= 0).sort((a, c) => (a % 4 === 0 ? 0 : a % 2 === 0 ? 1 : 2) - (c % 4 === 0 ? 0 : c % 2 === 0 ? 1 : 2) || l[c] - l[a] || a - c); const n = Math.max(on.length ? 1 : 0, Math.ceil(on.length * keep)); on.slice(n).forEach((s) => { l[s] = 0; }); };
      if (f.prog === 'in' || f.prog === 'stair' || f.prog === 'wave') keepBy(0.25 + 0.75 * p);
      else if (f.prog === 'out') keepBy(1 - 0.75 * p);
      else if (f.prog === 'swell' || f.prog === 'fade') { const g = f.prog === 'swell' ? 0.45 + 0.55 * p : 1 - 0.55 * p; l.forEach((v, s) => { if (v) l[s] = clamp(Math.round(v * g), 12, 127); }); }
      else if (f.prog === 'walk') { const on = l.map((v, s) => (v ? s : -1)).filter((s) => s >= 0); if (on.length) { const acc = on[k % on.length]; on.forEach((s) => { l[s] = s === acc ? clamp(Math.round(l[s] * 1.3), 20, 124) : clamp(Math.round(l[s] * 0.7), 14, 127); }); } }
      else if (f.prog === 'open') { const o = lanes[OH]; if (o) { const on = l.map((v, s) => (v ? s : -1)).filter((s) => s >= 0 && s % 4 !== 0).sort((a, c) => (a % 4 === 2 ? 0 : 1) - (c % 4 === 2 ? 0 : 1) || a - c); const n = Math.round(on.length * p); /* the offbeats open first */ on.slice(0, n).forEach((s) => { o[s] = Math.max(o[s], l[s]); l[s] = 0; }); } }
      else if (f.prog === 'end16' && b >= to - 1) { const v = Math.max(...l) || 90; for (let s = 0; s < N; s++) if (!l[s] && (b === to || s >= N / 2) && !(li === K && lanes[SN][s] >= 90)) l[s] = clamp(Math.round(v * (0.5 + 0.5 * s / N)), 20, 124); }
      else if (f.prog === 'endout' && b >= to - 1) l.fill(0);
    }
  }
};
// the lane mixer: sec.laneOff[bar] is a bit mask of lanes switched off in that bar
E.laneIsOff = (sec, b, li) => !!(sec && sec.laneOff && (sec.laneOff[b] || 0) & (1 << li));
E.muteLanes = (sec, b, lanes) => { const m = sec && sec.laneOff && sec.laneOff[b]; if (m) lanes.forEach((l, li) => { if (m & (1 << li)) l.fill(0); }); };

// phase C: the machine's bass, chords, melody and answer follow the energy of the song too.
// Calm sections keep the notes on the strong beats and play softer; the pad only gets softer. Your own parts stay exactly as you made them.
E.partEnergy = function (part, notes, type, N) {
  const d = E.DENSITY[type] != null ? E.DENSITY[type] : 1; if (d >= 1 || !notes.length) return notes;
  const keep = 0.5 + 0.5 * d, soft = 0.75 + 0.25 * d, ST = E.STEP;
  let out = notes.map((n) => Object.assign({}, n, { v: clamp(Math.round(n.v * soft), 10, 127) }));
  if (part === 'pad') return out;
  const rank = (t) => { const s2 = Math.round(t / ST); return s2 % 4 === 0 ? (s2 === 0 ? -1 : 0) : s2 % 2 === 0 ? 1 : 2; };
  const times = [...new Set(out.map((n) => n.t))].sort((a, b) => rank(a) - rank(b) || a - b);
  const n = Math.max(1, Math.round(times.length * keep)), kept = new Set(times.slice(0, n));
  out = out.filter((x) => kept.has(x.t));
  if (part === 'bass' || part === 'melody' || part === 'answer') { const ts = [...kept].sort((a, b) => a - b); out.forEach((x) => { const nx = ts.find((t) => t > x.t); const end = nx != null ? nx : N * ST; if (x.d < end - x.t - 10 && d < 0.5) x.d = Math.min(end - x.t - 10, x.d * 2); }); } // what stays rings a little longer
  return out;
};
// a section that comes back (Chorus 2, Verse 2) breathes a little: the machine's bass and answer vary lightly,
// the melody only in the last bar of a phrase, so the hook stays recognizable. Your own parts and anything you set in the mixer stay as they are.
E.repeatVary = function (song, si, part, notes, inBar, N) {
  if (!notes.length || !['bass', 'melody', 'answer'].includes(part)) return notes;
  const type = song.sections[si].type; let k = 0; for (let i = 0; i < si; i++) if (song.sections[i].type === type) k++;
  if (!k) return notes; // the first one is the original
  const hit = part === 'melody' ? inBar % 4 === 3 : part === 'bass' ? inBar % 2 === 1 : inBar % 2 === 0;
  if (!hit) return notes;
  const r = rng(hash('again', song.seed, part, si, inBar));
  const kind = part === 'bass' ? r.pick(['octave', 'repeat', 'octave']) : part === 'melody' ? r.pick(['repeat', 'octave']) : 'mix';
  return E.varyPart(part, notes.map((n) => Object.assign({}, n)), kind, 1, r, N);
};
/* the mixer for the other parts: sec.laneFx[part] with the same fields, sec.laneOff bit 8 and up per part */
E.MIX_PARTS = ['bass', 'chords', 'pad', 'melody', 'answer'];
E.mixBit = (key) => (typeof key === 'number' || /^\d+$/.test(key) ? +key : 8 + E.MIX_PARTS.indexOf(key));
E.partIsOff = (sec, b, part) => E.laneIsOff(sec, b, E.mixBit(part));
E.PVARKINDS = { mix: 'Mixed', thin: 'Thin out', octave: 'Octave jumps', shift: 'Shift', accent: 'Accents', repeat: 'Repeat notes', stab: 'Short stabs', hold: 'Hold longer', displace: 'Displace' };
E.PPROGS = { none: 'No progression', in: 'In: thin to full', out: 'Out: full to thin', swell: 'Swell: softer to louder', fade: 'Fade: louder to softer', stair: '2 steps up, 1 back', wave: 'Wave: up, down, up', walk: 'Accent walks', endout: 'Drops out at the end' };
E.PART_RANGE = { bass: [28, 60], chords: [45, 84], pad: [45, 84], melody: [55, 96], answer: [55, 96] };
// notes sounding together (a chord) move as one event; the event on the one is never taken away or moved
function noteEvents(notes) { const m = new Map(); for (const n of notes) { if (!m.has(n.t)) m.set(n.t, []); m.get(n.t).push(n); } return [...m.entries()].sort((a, c) => a[0] - c[0]).map(([t, ns]) => ({ t, ns })); }
E.varyPart = function (part, notes, kind, amt, r, N) {
  const ST = E.STEP, BT = N * ST, rg = E.PART_RANGE[part] || [36, 96];
  let ev = noteEvents(notes); if (!ev.length) return notes;
  const free = () => ev.filter((e) => e.t > 0);
  const ops = amt >= 3 ? 3 + r.int(2) : amt === 2 ? 2 : r.chance(0.75) ? 1 : 0;
  const taken = (t) => ev.some((e) => Math.abs(e.t - t) < ST / 2);
  if (kind === 'displace') { const k = (amt >= 3 ? 1 + r.int(2) : 1) * 2 * ST, d = r.chance(0.5) ? k : -k; for (const e of free()) { let t = e.t + d; if (t <= 0 || t >= BT) continue; e.ns.forEach((n) => { n.t = t; n.d = Math.min(n.d, BT - t - 10); }); e.t = t; } }
  else if (kind === 'accent') { for (const e of ev) { const up = r.chance(0.3 + 0.1 * amt); e.ns.forEach((n) => { n.v = clamp(Math.round(n.v * (up ? 1.22 : 0.68 + 0.08 * (3 - amt))), 20, 124); }); } }
  else if (kind === 'stab') { const pick = amt >= 3 ? ev : ev.filter(() => r.chance(amt === 2 ? 0.6 : 0.35)); pick.forEach((e) => e.ns.forEach((n) => { n.d = Math.min(n.d, ST * 2 - 10); })); }
  else if (kind === 'hold') { ev.forEach((e, i) => { if (amt < 3 && !r.chance(amt === 2 ? 0.7 : 0.4)) return; const end = i + 1 < ev.length ? ev[i + 1].t : BT; e.ns.forEach((n) => { n.d = Math.max(n.d, end - e.t - 10); }); }); }
  else for (let i = 0; i < ops; i++) {
    const k = kind === 'mix' ? r.pick(part === 'chords' || part === 'pad' ? ['thin', 'stab', 'accent'] : ['octave', 'shift', 'repeat', 'thin']) : kind;
    if (k === 'thin') { const w = free(); if (w.length > 1) { const e = r.pick(w); ev = ev.filter((x) => x !== e); } }
    else if (k === 'octave') { const w = part === 'chords' || part === 'pad' ? ev : free(); if (w.length) { const e = r.pick(w), up = r.chance(0.5) ? 12 : -12; const okd = (d) => e.ns.every((n) => n.p + d >= rg[0] && n.p + d <= rg[1]); const d = okd(up) ? up : okd(-up) ? -up : 0; e.ns.forEach((n) => { n.p += d; }); } }
    else if (k === 'shift') { const w = free(); if (w.length) { const e = r.pick(w), t = e.t + r.pick([-1, 1]) * ST; if (t > 0 && t < BT && !taken(t)) { e.ns.forEach((n) => { n.t = t; n.d = Math.min(n.d, BT - t - 10); }); e.t = t; } } }
    else if (k === 'repeat') { const w = ev.filter((e) => e.ns[0].d >= ST * 2 - 12); if (w.length) { const e = r.pick(w), half = Math.max(ST, Math.round(e.ns[0].d / 2 / ST) * ST), t = e.t + half; if (t < BT && !taken(t)) { const add = e.ns.map((n) => ({ t, d: Math.max(30, n.d - half), p: n.p, v: Math.round(n.v * 0.82) })); e.ns.forEach((n) => { n.d = half - 10; }); ev.push({ t, ns: add }); ev.sort((a, c) => a.t - c.t); } } }
  }
  return ev.flatMap((e) => e.ns);
};
E.partFxApply = function (song, sec, b, part, notes, N) {
  const f = sec.laneFx && sec.laneFx[part]; if (!f || !notes.length) return notes;
  const from = f.from != null ? clamp(f.from, 0, sec.bars - 1) : 0, to = f.to != null ? clamp(f.to, from, sec.bars - 1) : sec.bars - 1;
  if (b < from || b > to) return notes;
  const span = Math.max(1, to - from), k = b - from;
  notes = notes.map((n) => Object.assign({}, n));
  if (f.rnd && b > 0) { const ev = f.every || 1, cr = ev === 'cr'; const hit = cr ? k % 8 >= 3 : ev === 2 ? k % 2 === 1 : ev === 4 ? k % 4 === 3 : true; if (hit) notes = E.varyPart(part, notes, f.kind || 'mix', f.amt || 1, rng(hash('partfx', f.rnd, part, cr ? Math.floor(k / 8) : b)), N); }
  if (f.prog && f.prog !== 'none') {
    const stair = (x) => x - 2 * Math.floor(x / 3), smax = Math.max(1, stair(span), stair(Math.max(0, span - 1)));
    const p = f.prog === 'stair' ? stair(k) / smax : f.prog === 'wave' ? 0.5 - 0.5 * Math.cos(k / span * Math.PI * 3) : k / span;
    const ST = E.STEP, w = (t) => { const s = Math.round(t / ST); return s % 4 === 0 ? 0 : s % 2 === 0 ? 1 : 2; };
    const keepBy = (keep) => { const ev = noteEvents(notes).sort((a, c) => w(a.t) - w(c.t) || a.t - c.t); const n = Math.max(ev.length ? 1 : 0, Math.ceil(ev.length * keep)); const out = new Set(ev.slice(n)); notes = ev.filter((e) => !out.has(e)).flatMap((e) => e.ns); };
    if (f.prog === 'in' || f.prog === 'stair' || f.prog === 'wave') keepBy(0.25 + 0.75 * p);
    else if (f.prog === 'out') keepBy(1 - 0.75 * p);
    else if (f.prog === 'swell' || f.prog === 'fade') { const g = f.prog === 'swell' ? 0.45 + 0.55 * p : 1 - 0.55 * p; notes.forEach((n) => { n.v = clamp(Math.round(n.v * g), 12, 127); }); }
    else if (f.prog === 'walk') { const ev = noteEvents(notes); if (ev.length) { const acc = ev[k % ev.length]; ev.forEach((e) => e.ns.forEach((n) => { n.v = clamp(Math.round(n.v * (e === acc ? 1.3 : 0.72)), 14, 127); })); } }
    else if (f.prog === 'endout' && b >= to - 1) notes = [];
  }
  return notes;
};
// a chosen fill on the last bar of a section
// a fill the way a drummer plays it (learned by ear, Dec 2026: the printed ramps sounded like a machine).
// Two hands: the leading hand a little louder, the other one lighter; accents on the start of each group (3+3+2, or by the beat),
// ghost notes in between, it grows towards the end and often leaves the last sixteenth open for a breath before the one.
// The figure comes from the genre's own vocabulary: club rolls on the snare or clap, band fills walk from the snare to the tom (Flex 1),
// the kick plays along on the accents; hip hop and the other loop genres only sketch a fill with a few ghosts and a stab
E.FILL_WORDS = {
  club: [[[8, 'a'], [10, 'n'], [12, 'n'], [13, 'g'], [14, 'n'], [15, 'a']], [[8, 'a'], [9, 'g'], [11, 'a'], [12, 'g'], [14, 'a'], [15, 'n']], [[11, 'g'], [12, 'a'], [13, 'g'], [14, 'n'], [15, 'a']],
    [[8, 'n'], [9, 'g'], [10, 'g'], [11, 'n'], [12, 'n'], [13, 'g'], [14, 'a']], [[12, 'f'], [14, 'n'], [15, 'a']], [[4, 'g'], [6, 'n'], [8, 'n'], [10, 'n'], [11, 'g'], [12, 'a'], [13, 'g'], [14, 'n'], [15, 'a']]],
  band: [[[8, 'a', 0], [9, 'g', 0], [10, 'n', 0], [11, 'g', 0], [12, 'a', 1], [13, 'n', 1], [14, 'a', 1], [15, 'n', 1]], [[8, 'a', 0], [9, 'g', 0], [10, 'g', 0], [11, 'a', 1], [12, 'g', 1], [13, 'g', 1], [14, 'a', 0]],
    [[8, 'n', 0], [10, 'n', 0], [12, 'a', 1], [14, 'a', 1], [15, 'n', 0]], [[12, 'g', 0], [13, 'n', 0], [14, 'a', 0], [15, 'a', 1]], [[10, 'a', 0], [11, 'g', 0], [12, 'n', 1], [13, 'g', 1], [14, 'a', 1]],
    [[4, 'g', 0], [6, 'n', 0], [8, 'a', 0], [9, 'g', 0], [10, 'n', 1], [11, 'g', 1], [12, 'a', 1], [13, 'n', 1], [14, 'a', 0], [15, 'a', 0]]],
  loop: [[[13, 'g'], [14, 'a'], [15, 'g']], [[11, 'g'], [14, 'a']], [[10, 'g'], [12, 'n'], [15, 'a']], [[7, 'g'], [11, 'g'], [13, 'n'], [14, 'a']]]
};
E.humanFill = function (song, lanes, N, r, type, big) {
  const g = song.genre, fam = E.TOGETHER_CLUB.includes(g) ? 'club' : E.TOGETHER_LOOP.includes(g) ? 'loop' : 'band';
  let words = E.FILL_WORDS[fam]; if (!big) words = words.filter((w) => w[0][0] >= 8); if (type === 'build' && fam !== 'band') words = [E.FILL_WORDS.club[3], E.FILL_WORDS.club[5]];
  const w = r.pick(words), fl = g === 'techno' || g === 'minimal' ? CP : SN, tom = lanes[PC] ? PC : SN, first = w[0][0], span = Math.max(1, N - 1 - first);
  const breath = fam !== 'band' && w[w.length - 1][0] === N - 1 && r.chance(0.3); // sometimes the last sixteenth stays open
  for (let s = first + 1; s < N; s++) { if (fam === 'band' || s >= 12) { if (lanes[HH]) lanes[HH][s] = 0; if (lanes[OH]) lanes[OH][s] = 0; } if (fam !== 'club' || s >= 12) { lanes[K][s] = 0; if (lanes[K2]) lanes[K2][s] = 0; } }
  w.forEach(([s, kind, drum], i) => {
    if (breath && i === w.length - 1) return;
    const p = (s - first) / span, hand = s % 2 ? -7 : 3, lane = fam === 'band' && drum ? tom : fl;
    let v = kind === 'g' ? 34 + 14 * p : 60 + 42 * p + (kind === 'a' ? 14 : 0); v += hand + r.int(7) - 3;
    lanes[lane][s] = Math.max(lanes[lane][s] || 0, clamp(Math.round(v), 26, 124));
    if (kind === 'f' && s > 0) lanes[lane][s - 1] = Math.max(lanes[lane][s - 1] || 0, clamp(Math.round(v * 0.45), 20, 70)); // a flam: the soft hand just before
    if (fam === 'band' && kind === 'a' && s !== first && r.chance(0.6)) lanes[K][s] = Math.max(lanes[K][s], 96); // the foot goes with the accents
    if (fam === 'loop' && kind === 'a' && s >= 12) lanes[K][s] = 0;
  });
  if (fam === 'band') lanes[K][first] = Math.max(lanes[K][first], 104);
};
E.FILLS = { auto: 'Machine fill', none: 'No fill', roll: 'Snare roll', build: 'Build-up roll', drop: 'Kick drops out', stop: 'Stop on the last beat', gift: 'Gift: silence, then crash', crash: 'Crash into next', hit: 'Hit, then silence', half: 'Half time' };
E.applyFill = function (song, lanes, kind, N, r) {
  const half = Math.floor(N / 2), q = Math.floor(N * 3 / 4);
  if (kind === 'roll' && N === 16 && song.arr && !song.dgm) E.humanFill(song, lanes, N, r, 'roll', true);
  else if (kind === 'roll') { for (let s = half; s < N; s++) if (s % 2 === 0 || s >= N - 2) lanes[SN][s] = Math.max(lanes[SN][s], clamp(56 + Math.round((s - half) / (N - half) * 56), 30, 118)); for (let s = half + 1; s < N; s++) lanes[K][s] = 0; }
  else if (kind === 'build') { for (let s = 0; s < N; s++) lanes[SN][s] = Math.max(lanes[SN][s], clamp(40 + Math.round(s / N * 80), 30, 122)); }
  else if (kind === 'drop') { lanes[K] = lanes[K].map(() => 0); if (lanes[K2]) lanes[K2] = lanes[K2].map(() => 0); }
  else if (kind === 'stop') { lanes.forEach((l) => { for (let s = q; s < N; s++) l[s] = 0; }); }
  else if (kind === 'gift') { lanes.forEach((l) => { for (let s = half; s < N; s++) l[s] = 0; }); }
};
/* ---------- arrangement: space, contrast, layers and edge (new songs only: song.arr) ----------
   Learned from records that breathe: one element leads and the rest makes room (Björk, Portishead),
   harmony is a choice per section, not a carpet (full chords, stabs, a pad, a drone or nothing at all),
   parts enter and leave in layers (Talking Heads), the band stops, hits and slams back in (Beastie Boys),
   an odd length or a lift in the last chorus keeps you awake (Kate Bush). */
E.HARMS = { auto: 'Machine choice', full: 'Full chords', stabs: 'Stabs', pad: 'Only the pad', drone: 'Drone', none: 'No harmony' };
E.LEADS = { auto: 'Machine choice', melody: 'Melody leads', riff: 'Bass riff leads', chords: 'Chords lead' };
E.INTROS = { auto: 'Machine choice', hats: 'Hats first', solo: 'Drums alone', kick: 'Kick alone', break: 'Breakbeat', toms: 'Toms', silent: 'Silence, then drums', count: 'Count in on the hats' };
const pickW = (r, w) => { const ks = Object.keys(w).filter((k) => w[k] > 0), tot = ks.reduce((a, k) => a + w[k], 0); let x = r() * tot; for (const k of ks) { x -= w[k]; if (x <= 0) return k; } return ks[ks.length - 1]; };
E.pickW = pickW;
const HARM_W = {
  intro: { none: 3, pad: 3, drone: 2, stabs: 1, full: 1 }, verse: { full: 2.5, stabs: 2.5, pad: 2, drone: 1.5, none: 1.5 },
  prechorus: { full: 4, pad: 3, stabs: 3 }, chorus: { full: 5.5, stabs: 2.5, pad: 2 }, drop: { full: 4, stabs: 4, none: 2 },
  break: { drone: 3.5, pad: 3.5, none: 2, stabs: 1 }, build: { stabs: 4, none: 3, full: 3 }, outro: { pad: 4, drone: 3, full: 2, none: 1 }, fill: { full: 1 }
};
const HARM_G = { rock: { full: 3.5, stabs: 1, pad: 0.2, drone: 0.3, none: 0.4 }, pop: { full: 2.5, pad: 1.4, stabs: 1, drone: 0.2, none: 0.2 }, house: { stabs: 1.5, full: 1.3, drone: 0.6 }, acid: { none: 1.8, drone: 1.4, stabs: 1.2, full: 0.5, pad: 0.6 }, trance: { pad: 1.5, full: 1.3, none: 0.6 }, eurodance: { stabs: 1.5, full: 1.4, drone: 0.5 }, breakbeat: { stabs: 1.6, none: 1.4, full: 0.7 }, ebm: { none: 2, drone: 1.5, stabs: 1.2, full: 0.4, pad: 0.5 }, punk: { full: 4, stabs: 0.6, pad: 0, drone: 0.2, none: 0.6 }, techno: { stabs: 1.6, none: 1.5, drone: 1.4, full: 0.6, pad: 0.8 }, triphop: { drone: 1.6, pad: 1.4, none: 1.1, stabs: 0.8 }, hiphop: { stabs: 1.6, none: 1.4, full: 0.8 }, newwave: { full: 1.3, pad: 1.3, drone: 0.7 }, blues: { full: 3, stabs: 1.4, drone: 0, pad: 0.3, none: 0.4 }, dnb: { pad: 1.5, drone: 1.3, stabs: 0.5, none: 0.8 }, garage: { stabs: 1.6, full: 1.2, pad: 0.8 }, dub: { stabs: 0.3, none: 1.5, drone: 0.8, full: 1.4 }, synthwave: { pad: 1.6, full: 1.4, drone: 0.6 }, funk: { full: 1.6, stabs: 1.6, none: 0.6, pad: 0.4 }, dubtechno: { full: 2, drone: 1, stabs: 0.2, none: 0.5, pad: 0.8 }, minimal: { none: 1.8, stabs: 1.5, drone: 1, full: 0.6, pad: 0.4 }, ambient: { pad: 2.5, drone: 1.5, full: 1, stabs: 0, none: 0.3 }, chillout: { full: 1.5, pad: 1.5, stabs: 0.4, none: 0.4 }, club: { stabs: 1.6, full: 1.2, none: 1, drone: 0.6 }, divine: { full: 1.4, pad: 1.3, stabs: 1.2, drone: 0.6, none: 0.4 }, songwriter: { full: 2.5, pad: 0.6, stabs: 0.3, none: 0.3, drone: 0 } };
const LEAD_W = { rock: { melody: 5, riff: 3, chords: 1.2 }, pop: { melody: 7, riff: 1, chords: 0.6 }, techno: { melody: 4, riff: 2, chords: 1 }, triphop: { melody: 6, riff: 1.5, chords: 1 }, hiphop: { melody: 4, riff: 2, chords: 1.2 }, newwave: { melody: 5, riff: 1.5, chords: 1 }, blues: { melody: 7, riff: 0.6, chords: 1 }, free: { melody: 5, riff: 1.5, chords: 1 }, house: { melody: 5, riff: 1, chords: 2 }, acid: { melody: 2, riff: 4, chords: 0.5 }, trance: { melody: 6, riff: 1, chords: 1.5 }, eurodance: { melody: 6, riff: 1, chords: 1 }, breakbeat: { melody: 3, riff: 3, chords: 1 }, ebm: { melody: 3, riff: 4, chords: 0.5 }, punk: { melody: 5, riff: 1, chords: 2 }, dnb: { melody: 3, riff: 3, chords: 1 }, garage: { melody: 4, riff: 2, chords: 1.5 }, dub: { melody: 3, riff: 3, chords: 1 }, synthwave: { melody: 6, riff: 1.5, chords: 1 }, funk: { melody: 3, riff: 3, chords: 2 }, dubtechno: { melody: 1, riff: 1, chords: 5 }, minimal: { melody: 2, riff: 4, chords: 2 }, ambient: { melody: 5, riff: 0.3, chords: 2 }, chillout: { melody: 5, riff: 1, chords: 1.5 }, club: { melody: 2, riff: 4, chords: 2 }, divine: { melody: 5, riff: 2, chords: 1.5 }, songwriter: { melody: 7, riff: 0.5, chords: 0.8 } };
const INTRO_W = { divine: { kick: 3, hats: 2, solo: 1 }, dubtechno: { kick: 3, hats: 2, silent: 1 }, minimal: { kick: 3, hats: 2 }, ambient: { solo: 2, silent: 3 }, chillout: { solo: 2, hats: 1.5, silent: 1 }, club: { kick: 3, hats: 2, break: 1 }, dnb: { break: 3, hats: 2, solo: 1.5, silent: 1 }, garage: { hats: 2.5, kick: 1.5, solo: 1, break: 1, silent: 1 }, dub: { solo: 3, silent: 1.5, hats: 1 }, synthwave: { solo: 2.5, hats: 1.5, kick: 1.5, silent: 1 }, funk: { count: 2, solo: 2, break: 1.5, hats: 1, silent: 1 }, punk: { count: 4, solo: 2, silent: 1 }, newwave: { count: 1.5, hats: 2, solo: 2, break: 1, kick: 1, silent: 1 }, blues: { count: 2, solo: 2, hats: 2, silent: 1 }, hiphop: { solo: 3, break: 2, hats: 1.5, kick: 1, silent: 1, toms: 0.5 }, ebm: { kick: 3, break: 1, solo: 1, silent: 1 }, house: { hats: 2, kick: 2.5, solo: 1, break: 1, silent: 1 }, acid: { kick: 2, break: 2, hats: 1.5, silent: 1 }, trance: { kick: 2.5, hats: 2, silent: 1, break: 1 }, eurodance: { kick: 2, solo: 2, silent: 1 }, breakbeat: { break: 3, solo: 2, silent: 1, toms: 1 }, techno: { kick: 4, hats: 2.5, break: 1, silent: 1, toms: 0.5 }, def: { hats: 2.5, solo: 2.5, break: 2, kick: 1, toms: 1, silent: 1 }, songwriter: { solo: 3, silent: 1, count: 0.5 } };
const STOP_P = { rock: 0.55, pop: 0.35, punk: 0.6, breakbeat: 0.6, ebm: 0.5, house: 0.45, acid: 0.4, trance: 0.4, eurodance: 0.5, techno: 0.45, triphop: 0.5, hiphop: 0.6, newwave: 0.5, blues: 0.35, free: 0.5, dnb: 0.5, garage: 0.45, dub: 0.55, synthwave: 0.4, funk: 0.6, dubtechno: 0.1, minimal: 0.2, ambient: 0, chillout: 0.25, club: 0.4, divine: 0.35, songwriter: 0.25 };
// the played roll, one bar of it: the hand moves over three drums, louder towards the end, a little late and early like a drummer
E.playedRoll = function (song, gbar, last, N) {
  const R = rng(hash(song.seed, 'roll', gbar)), out = [], LANES = [SN, PC, CP], ST = E.STEP, BAR = N * ST, beat = ST * 4;
  const step = last ? ST / 2 : ST, start = last ? 0.5 : 0;
  if (last) { // the climax is played, not fired: sixteenths that swell over three drums, drags on beat three, then heavy accents with the foot and a flam into the one
    for (let s = 0; s < 12; s++) { const t = s * ST, lane = LANES[Math.floor(s / 4) % 3], acc = s % 4 === 0 || s % 4 === 3 && s >= 8, v = (acc ? 80 : 58) + s * 3 + (s % 2 ? -6 : 0) + R.int(7) - 3;
      out.push({ t: Math.max(0, t + Math.round((R() - 0.5) * 8)), d: 40, lane, v: Math.round(clamp(v, 20, 118)) });
      if (s >= 8 && s % 2 === 1 && R() < 0.7) out.push({ t: t + Math.round(ST / 2), d: 30, lane, v: Math.round(clamp(v * 0.55, 20, 80)) }); } // the drags
    [[12, SN, 116, true], [13, PC, 96, false], [14, SN, 122, true], [15, CP, 110, false]].forEach(([s, lane, v, foot]) => { const t = s * ST; if (s === 14) out.push({ t: Math.max(0, t - 22), d: 30, lane, v: 52 }); out.push({ t, d: 50, lane, v: clamp(v + R.int(5) - 2, 60, 126) }); if (foot) out.push({ t, d: 50, lane: K, v: 108 + R.int(8) }); });
    return out; }
  for (let t = 0; t < BAR; t += (last && t >= BAR / 2 ? step : ST * (last ? 1 : 2))) {
    const pr = start + (t / BAR) * 0.5, turn = Math.floor(t / (last ? beat / 2 : beat)), lane = LANES[turn % 3], onBeat = t % beat === 0;
    const wave = 0.85 + 0.15 * Math.sin(t / BAR * Math.PI);
    let v = (onBeat ? 16 : -6) + (44 + 66 * pr) * wave; if (!onBeat && R() < 0.3) v *= 0.55;
    const jit = Math.round((R() - 0.5) * 12);
    out.push({ t: Math.max(0, t + jit), d: 40, lane, v: Math.round(clamp(v, 10, 124)) });
    if (onBeat && R() < 0.12) out.push({ t: Math.max(0, t + jit - 20), d: 30, lane, v: Math.round(clamp(v * 0.45, 8, 90)) }); // a flam
    if (pr > 0.75 && turn % 2 && R() < 0.5) out.push({ t: Math.min(BAR - 10, t + step / 2 + jit), d: 30, lane: LANES[(turn + 1) % 3], v: Math.round(clamp(v * 0.7, 8, 110)) }); // they answer each other
  }
  return out;
};
E.STOPS = ['stop', 'gift', 'hit', 'drop', 'half']; // fills that stop the whole band, not only the drums
// the plan of one section: who leads, what the harmony does, how it ends, who comes in when
E.arrangeOf = function (song, si, salt) {
  if (!song.arr) return null;
  const sec = song.sections[si]; if (!sec) return null;
  const t = sec.type, g = song.genre, r = rng(salt ? hash(song.seed, 'arr', sec.id, t, g, salt) : hash(song.seed, 'arr', sec.id, t, g)), o = sec.arr || {};
  const hw = Object.assign({}, HARM_W[t] || HARM_W.verse); const gm = HARM_G[g] || {}; for (const k in hw) hw[k] *= gm[k] != null ? gm[k] : 1;
  const plan = {};
  plan.harm = o.harm && o.harm !== 'auto' ? o.harm : pickW(r, hw);
  plan.padToo = plan.harm === 'full' && (t === 'chorus' || t === 'drop') && r.chance(0.35);
  const lw = Object.assign({}, LEAD_W[g] || LEAD_W.free); if (t === 'intro' || t === 'outro' || t === 'break' || t === 'fill') { lw.riff *= 0.4; lw.chords = 0; }
  plan.lead = o.lead && o.lead !== 'auto' ? o.lead : pickW(r, lw);
  if (!(o.lead && o.lead !== 'auto') && plan.lead === 'chords' && si === song.sections.findIndex((x) => ['verse', 'prechorus', 'chorus', 'drop'].includes(x.type))) plan.lead = 'melody'; // the tune is there from the first verse
  if (plan.lead === 'chords' && (plan.harm === 'none' || plan.harm === 'drone')) plan.harm = 'stabs';
  plan.line = plan.harm === 'drone' && song.key.scale !== 'major' && r.chance(0.55); // the falling line inside the drone
  const next = song.sections[si + 1], up = next && E.TYPES[next.type].energy > E.TYPES[t].energy + 0.05;
  plan.stop = next && t !== 'fill' && next.type !== 'fill' && sec.bars >= 2 && (up ? E.stopSlots(song).includes(si) && r.chance(Math.min(0.85, (STOP_P[g] || 0.5) * 1.4)) : r.chance(0.06)) ? (up ? pickW(r, { gift: 3, hit: 2.5, drop: 2, stop: 1.5, half: 1.5 }) : pickW(r, { half: 2, drop: 1 })) : null;
  // layers: parts come in one by one in a long opening, and leave one by one in a long ending
  plan.enter = {}; plan.exit = {};
  const firstOf = E.isFirstOfType(song, si), step = sec.bars >= 16 ? 4 : 2;
  if (sec.bars >= 8 && (t === 'intro' && r.chance(0.75) || t === 'verse' && firstOf && si <= 2 && r.chance(0.45) || t === 'build' && r.chance(0.4) || t === 'break' && r.chance(0.35))) {
    let order = r.chance(0.5) ? ['beat', 'bass', 'harm', 'melody'] : r.chance(0.5) ? ['bass', 'beat', 'harm', 'melody'] : ['harm', 'beat', 'bass', 'melody'];
    if (t === 'intro') order.pop(); // the melody waits for the verse
    // only what really plays here takes a turn, so the opening bars are never empty
    order = order.filter((p) => p === 'harm' ? plan.harm !== 'none' : p === 'melody' ? (ACTIVE[t] || {}).melody >= 1 && plan.lead !== 'chords' : p === 'bass' ? (ACTIVE[t] || {}).bass >= 1 && song.parts.bass.mode !== 'off' : song.parts.beat.mode !== 'off');
    order.forEach((p, k) => { const b = Math.min(sec.bars - 2, k * step, p === 'melody' ? step : 99); for (const q of p === 'harm' ? ['chords', 'pad'] : p === 'melody' ? ['melody', 'answer'] : [p]) plan.enter[q] = b; });
  }
  if (t === 'outro' && sec.bars >= 8 && r.chance(0.6)) ['melody', 'harm', 'bass'].forEach((p, k) => { const b = Math.max(1, sec.bars - (k + 1) * step); for (const q of p === 'harm' ? ['chords', 'pad'] : p === 'melody' ? ['melody', 'answer'] : [p]) plan.exit[q] = b; });
  if (t === 'intro') {
    plan.recipe = o.intro && o.intro !== 'auto' ? o.intro : pickW(r, INTRO_W[g] || INTRO_W.def);
    if (plan.recipe === 'silent' && !o.harm) plan.harm = r.chance(0.5) ? 'pad' : 'drone'; // silence on the drums: something else holds the room
    if (plan.harm === 'none' && plan.recipe === 'silent') plan.recipe = 'solo';
    if (plan.recipe === 'silent') { delete plan.enter.beat; delete plan.enter.chords; delete plan.enter.pad; }
  }
  E.applyForm(song, si, plan, o, r);
  if (E.streamK(song) >= 0.8) { // the stream: nothing stops, the pad always flows under it, the melody runs on
    plan.stop = null;
    if (plan.harm === 'stabs' || plan.harm === 'none') plan.harm = 'full';
    if (plan.harm === 'full') plan.padToo = true;
    if (!(o.lead && o.lead !== 'auto') && plan.lead === 'chords' && t !== 'intro' && t !== 'outro') plan.lead = 'melody';
    ['melody', 'answer', 'pad', 'chords'].forEach((p) => { delete plan.enter[p]; delete plan.exit[p]; });
  }
  if (E.trainOf(song)) { // the train: a stop is at most one bar without the kick; the thread leads everywhere and is never layered in or out
    if (plan.stop === 'gift' || plan.stop === 'hit' || plan.stop === 'stop') plan.stop = 'drop';
    if (E.hypnoOf(song)) { if (!(o.lead && o.lead !== 'auto') && plan.lead === 'chords') plan.lead = 'melody'; delete plan.enter.melody; delete plan.exit.melody; delete plan.exit.answer; }
  }
  if ((g === 'dubtechno' || g === 'club') && (t === 'intro' || t === 'outro') && plan.harm === 'none' && sec.bars >= 12 && !o.harm) { plan.harm = 'pad'; if (t === 'intro') plan.enter.pad = Math.min(8, Math.floor(sec.bars / 2)); else plan.exit.pad = Math.max(Math.ceil(sec.bars / 2), sec.bars - 8); } // half the DJ intro is drums, then the room fills
  if (E.liquidK(song) >= 0.8) { // the river: harmony under everything, nothing switches on or off at once
    if (!o.harm && (plan.harm === 'stabs' || plan.harm === 'none' || plan.harm === 'pad')) plan.harm = 'full';
    if (plan.harm === 'full') plan.padToo = true;
    if (plan.only) ['pad', 'chords'].forEach((p) => { if (!plan.only.includes(p)) plan.only = plan.only.concat([p]); });
    ['pad', 'chords'].forEach((p) => { delete plan.enter[p]; delete plan.exit[p]; });
  }
  if (g === 'trance' && t === 'break') { if (!o.harm) { plan.harm = 'full'; plan.padToo = true; } if (!(o.lead && o.lead !== 'auto')) plan.lead = 'melody'; } // the breakdown is the big moment: chords, pad and the theme
  if ((t === 'chorus' || t === 'drop') && E.hookOf(song) && plan.lead === 'chords' && !(o.lead && o.lead !== 'auto')) plan.lead = 'melody'; // a song with a hook sings it in every big section
  if ((t === 'chorus' || t === 'drop') && song.arr) { const k = E.occOf(song, si); plan.grow = k; if (k >= 1 && plan.harm === 'full' && !o.harm) plan.padToo = true; } // a chorus that comes back grows
  { const pr = rng(hash(song.seed, 'bdrop', sec.id)), dp = (E.PROFILE[g] || {}).drop || 0;
    if (dp && (t === 'verse' || t === 'chorus') && sec.bars >= 8 && !plan.only && !plan.noBeat && !plan.stoptime && pr.chance(dp)) { plan.beatDrop = []; for (let b = 7; b < sec.bars - 1; b += 8) if (pr.chance(0.6) || !plan.beatDrop.length) plan.beatDrop.push(b); }
    if (g === 'divine' && t === 'intro' && pr.chance(0.6)) plan.enter = {}; } // Divine starts hot: everybody from the first bar
  { const st = { funk: 0.3, blues: 0.35, punk: 0.25, newwave: 0.18, hiphop: 0.15, breakbeat: 0.15, free: 0.12, house: 0.08, eurodance: 0.08 }[g] || 0;
    if ((t === 'verse' || t === 'chorus') && sec.bars >= 8 && !plan.noBeat && !plan.only && !Object.keys(plan.enter).length && si === E.stoptimeSlot(song) && !E.trainOf(song) && !E.streamOf(song) && r.chance(st)) plan.stoptime = sec.bars >= 12 ? 4 : 2; // stop time: one hit per bar, then the groove comes back
    const db = { dnb: 0.3, garage: 0.15, dub: 0.25, funk: 0.2, hiphop: 0.25, breakbeat: 0.3, triphop: 0.15, newwave: 0.12, punk: 0.15, techno: 0.12, house: 0.12, free: 0.15 }[g] || 0.08;
    if (!plan.stoptime && (t === 'verse' || t === 'chorus' || t === 'drop') && !E.isFirstOfType(song, si) && sec.bars >= 8 && !plan.only && !plan.noBeat && !Object.keys(plan.enter).length && r.chance(db) && !E.trainOf(song) && !E.streamOf(song)) plan.drumsUntil = 2; // the drums alone for two bars, then everybody slams back in
  }
  if (plan.lead === 'chords' && (plan.harm === 'none' || plan.harm === 'drone')) plan.lead = 'melody';
  if (plan.lead === 'chords' && plan.harm === 'pad') plan.harm = 'full'; // the chords lead: they really play
  if (plan.recipe === 'silent' && plan.harm === 'none') plan.harm = 'pad'; // drums wait: something else holds the room
  if (plan.noBeat && plan.stop === 'hit') plan.stop = 'gift';
  if (g === 'acid' && song.arr) { // acid breathes: the drop hits with kick and 303, the lead comes later and leaves early; the break really breaks down
    if (t === 'drop' && sec.bars >= 16 && !(o.lead && o.lead !== 'auto')) {
      const L = sec.bars >= 32 ? 8 : 4; plan.enter.beat = 0; plan.enter.bass = 0;
      plan.enter.melody = plan.enter.answer = Math.max(plan.enter.melody || 0, L);
      if (plan.harm === 'full' || plan.padToo) plan.enter.pad = Math.max(plan.enter.pad || 0, sec.bars >= 32 ? 16 : 8);
      if (sec.bars >= 32) plan.exit.melody = plan.exit.answer = sec.bars - 8; // whole phrases: the lead leaves 8 bars before the end
    }
    if (t === 'break' && sec.bars >= 8) { plan.enter.bass = 0; plan.enter.beat = sec.bars - (sec.bars >= 16 ? 4 : 2); if (plan.harm === 'none' && !o.harm) plan.harm = 'pad'; plan.stop = null; }
  }
  if (E.isTop(song, si) && g !== 'punk' && E.streamK(song) < 0.8) { // the last big one is the top of the song: everybody is in
    if (!o.harm && ['pad', 'drone', 'none'].includes(plan.harm)) plan.harm = 'full'; if (plan.harm === 'full') plan.padToo = true;
    if (!(o.lead && o.lead !== 'auto') && plan.lead === 'chords') plan.lead = 'melody'; }
  if (E.arrives(song)) { // a band arrives: seconds count, not bars. At 74 bpm a layer every four bars is half a minute of waiting
    const prev = song.sections[si - 1], secs = (b) => b * E.barTicks(song) / E.PPQ * 60 / song.bpm, firstV = t === 'verse' && E.isFirstOfType(song, si);
    if (t === 'intro') { if (!o.harm && (plan.harm === 'none' || plan.recipe === 'hats' && plan.harm === 'stabs')) plan.harm = r.chance(0.6) ? 'pad' : 'drone'; for (const q of Object.keys(plan.enter)) while (plan.enter[q] > 2 && secs(plan.enter[q]) > 14) plan.enter[q] -= 2; } // something holds the room from the start
    else if (prev && prev.type === 'intro') { delete plan.enter.beat; delete plan.enter.bass; for (const q of ['chords', 'pad', 'melody', 'answer']) if (plan.enter[q] > 4) plan.enter[q] = 4; } // the intro built it up already: the groove stands
    if ((t === 'chorus' || t === 'drop') && plan.lead === 'chords' && !(o.lead && o.lead !== 'auto')) plan.lead = 'melody'; // a chorus sings
    if (firstV && !o.harm && plan.harm === 'none' && !plan.only) { plan.harm = r.chance(0.5) ? 'pad' : r.chance(0.5) ? 'stabs' : 'drone'; } // the first verse shows the colour of the song; later ones may go bare
    if (t === 'outro' && Object.keys(plan.exit).length) { const e = r.pick([0, 1, 2]); plan.exit = {}; const m = sec.bars - 2; if (e !== 1) plan.exit.bass = m; if (e === 1) plan.exit.chords = plan.exit.pad = m; if (!o.harm && plan.harm === 'none') plan.harm = 'pad'; } // it ends together, not with a lonely kick
  }
  { // entries only for what really plays here, and the first one starts right away
    const silent = (q) => (q === 'chords' || q === 'pad') && plan.harm === 'none' || q === 'beat' && plan.noBeat || plan.only && !plan.only.includes(q);
    for (const q of Object.keys(plan.enter)) if (silent(q)) delete plan.enter[q];
    const first = Math.min(...Object.values(plan.enter)); if (isFinite(first) && first > 0) for (const q in plan.enter) plan.enter[q] -= first;
  }
  return plan;
};
// the fill or stop into the next section: yours, or the machine's plan (the groove machine plans nothing by itself)
E.endingOf = function (song, si, inBar) {
  const sec = song.sections[si], next = song.sections[si + 1]; if (!next) return null;
  const k = sec.fill && sec.fill !== 'auto' ? sec.fill : null;
  if (k) return k === 'half' ? (inBar >= sec.bars - 1 ? k : null) : inBar === sec.bars - 1 ? k : null;
  if (song.dgm) return null;
  if (song.genre === 'divine' && song.arr && si === E.teaseAt(song)) return inBar === sec.bars - 1 ? 'gift' : null;
  const A = E.arrangeOf(song, si); if (!A || !A.stop) return null;
  return inBar === sec.bars - 1 ? A.stop : null;
};
// a stop on the beat
E.stopLanes = function (lanes, kind, N) {
  const half = Math.floor(N / 2), q = Math.floor(N * 3 / 4);
  if (kind === 'hit') { lanes.forEach((l, li) => { for (let s = 1; s < N; s++) l[s] = 0; }); lanes[K][0] = Math.max(lanes[K][0], 120); if (lanes[CR]) lanes[CR][0] = 108; }
  else if (kind === 'gift') { lanes.forEach((l) => { for (let s = half; s < N; s++) l[s] = 0; }); lanes[SN][N - 1] = 104; } // silence, then a pickup into the next one
  else if (kind === 'stop') lanes.forEach((l) => { for (let s = q; s < N; s++) l[s] = 0; });
  else if (kind === 'drop') { lanes[K] = lanes[K].map(() => 0); if (lanes[K2]) lanes[K2] = lanes[K2].map(() => 0); }
  else if (kind === 'half') { // half time: kick on the one, snare on the three, the hats breathe
    lanes[K] = lanes[K].map((v, s) => (s === 0 ? Math.max(v, 116) : s === Math.round(N * 5 / 8) && v ? v : 0));
    if (lanes[K2]) lanes[K2] = lanes[K2].map(() => 0);
    lanes[SN] = lanes[SN].map((v, s) => (s === half ? 118 : v && v < 60 ? v : 0)); lanes[CP] = lanes[CP].map((v, s) => (s === half ? v : 0));
    lanes[HH] = lanes[HH].map((v, s) => (s % 4 === 0 ? v || 70 : 0)); lanes[OH] = lanes[OH].map((v, s) => (s === N - 2 ? v : 0));
  }
  return lanes;
};
// the same stop for the band
E.stopNotes = function (part, notes, kind, BT) {
  if (kind === 'hit') return notes.filter((n) => n.t < E.STEP).map((n) => Object.assign({}, n, { d: Math.min(n.d, E.STEP * 2) }));
  if (kind === 'gift') return notes.filter((n) => n.t < BT / 2).map((n) => Object.assign({}, n, { d: Math.min(n.d, BT / 2 - n.t - 10) }));
  if (kind === 'stop') return notes.filter((n) => n.t < BT * 3 / 4).map((n) => Object.assign({}, n, { d: Math.min(n.d, BT * 3 / 4 - n.t - 10) }));
  if (kind === 'drop') return part === 'bass' ? [] : notes;
  return notes;
};
// an intro for the drums, from the full beat of the song
E.introLanes = function (song, core, recipe, inBar, bars, N, r) {
  const L = core.map((l) => l.slice()), z = () => new Array(N).fill(0), out = core.map(() => z());
  if (recipe === 'solo') return L;
  if (recipe === 'count') { if (inBar > 0) return L; for (let s = 0; s < N; s += N / 4) out[HH][s] = s ? 96 : 110; return out; } // one, two, three, four, and the band is in
  if (recipe === 'silent') { if (inBar < Math.floor(bars / 2)) return out; if (inBar === Math.floor(bars / 2) && out[CR]) L[CR][0] = 110; return L; }
  if (recipe === 'kick') { out[K] = L[K].slice(); if (inBar >= bars / 2) out[HH] = L[HH].map((v, s) => (s % 4 === 2 ? v || 60 : 0)); return out; }
  if (recipe === 'toms') { // a rolling tom figure on the perc lane, kick underneath
    const fig = r.pick([[0, 3, 6, 8, 10, 12, 14], [0, 2, 3, 6, 8, 11, 14], [0, 3, 7, 10, 12, 13, 14, 15]]);
    fig.forEach((s, k) => { if (s < N) out[PC][s] = 70 + (k % 3 === 0 ? 30 : 10); }); out[K][0] = 112; if (N > 8) out[K][N / 2] = 96; return out;
  }
  if (recipe === 'break') { // a broken version of the beat: no four on the floor, a breakbeat around the backbeat
    const kicks = r.pick([[0, 7, 10], [0, 6, 10, 11], [0, 3, 10], [0, 10, 13]]);
    kicks.forEach((s) => { if (s < N) out[K][s] = s === 0 ? 118 : 96; });
    const back = song.genre === 'triphop' ? [N / 2] : [N / 4, 3 * N / 4]; back.forEach((s) => { out[SN][s] = 112; });
    if (r.chance(0.6)) out[SN][N - 1] = 48; if (r.chance(0.5)) out[SN][Math.round(N * 7 / 16)] = 40;
    for (let s = 0; s < N; s += 2) out[HH][s] = s % 4 === 0 ? 80 : 58;
    if (L[OH].some(Boolean) && r.chance(0.5)) out[OH][N - 2] = 70;
    return out;
  }
  return null; // hats: the type's own intro mask
};
// a bass riff that leads: one figure that keeps coming back (seeded per kind of section, so every chorus has the same riff)
E.riffBar = function (song, type, chord, lb, BT, N, ownKey) {
  const r = rng(hash(song.seed, 'riff', type, song.genre));
  const LONG = N === 16 && E.bassStyleOf(song) !== 'jumpup' && { dnb: [[0, 10], [0, 6, 10], [0, 12], [0, 8, 12], [0, 6]], dub: [[0, 6, 10], [0, 10], [0, 4, 10]], hiphop: [[0, 10], [0, 7, 10], [0, 3, 10], [0, 10, 14]], triphop: [[0, 10], [0, 8], [0, 6, 10]], garage: [[0, 6, 10], [0, 3, 6, 10, 14], [0, 7, 10, 13]], synthwave: [[0, 2, 4, 6, 8, 10, 12, 14]], dubtechno: [[0], [0, 8]], ambient: [[0], [0, 8]], chillout: [[0, 10], [0, 6, 10]], divine: [[0, 10], [0, 6, 10], [0, 3, 10, 14]] }[song.genre]; // a leading bass in the shape of its genre: a reese, a dub line, an 808, the garage skip, synthwave eighths
  const fig = LONG ? r.pick(LONG) : r.pick(N === 16 ? [[0, 3, 6, 8, 11, 14], [0, 2, 3, 6, 7, 10, 12, 14], [0, 3, 6, 9, 12], [0, 3, 5, 8, 10, 13], [0, 6, 8, 10, 14], [0, 1, 4, 7, 8, 11, 14]] : [[0, 3, 6, 9], [0, 2, 5, 8, 10]]);
  const pcs = E.scalePcs(song.key), root = ownKey ? song.key.root : chord ? chord.root : song.key.root;
  const deg = (iv) => { const target = (root + iv) % 12; if (pcs.includes(target)) return iv; for (const d of [1, -1, 2, -2]) if (pcs.includes((root + iv + d + 12) % 12)) return iv + d; return iv; };
  const ivs = fig.map((_, k) => (k === 0 ? 0 : r.pick([0, 0, 0, 12, 7, 10, 3, 5, 12])));
  const base = (() => { let p = 36; while (((p % 12) + 12) % 12 !== root) p++; return p > 43 ? p - 12 : p; })();
  return fig.map((s, k) => ({ t: s * E.STEP, d: Math.max(60, ((fig[k + 1] != null ? fig[k + 1] : N) - s) * E.STEP - 20), p: base + deg(ivs[k]), v: k === 0 ? 112 : 88 + r.int(14) }));
};
// a drone: root and fifth held, a falling inner line when it is minor (the line every spy film and Portishead love)
E.droneBar = function (song, lb, BT, line, lo) {
  const root = song.key.root; let p = lo || 48; while (((p % 12) + 12) % 12 !== root) p++;
  const out = [{ t: 0, d: BT - 30, p, v: 62 }, { t: 0, d: BT - 30, p: p + 7, v: 56 }];
  if (line) out.push({ t: 0, d: BT - 30, p: p + 12 - Math.min(3, lb), v: 58 }); else out.push({ t: 0, d: BT - 30, p: p + 12, v: 50 });
  return out;
};
// stabs: the chord as short hits in a figure, like a horn section
E.stabNotes = function (song, notes, si, lb, N) {
  if (!notes.length) return notes;
  const r = rng(hash(song.seed, 'stab', song.sections[si].type, song.genre));
  const fig = r.pick(N === 16 ? [[0, 6, 10], [2, 6, 10, 14], [0, 3, 8, 11], [0, 10], [0, 7, 10, 13], [4, 12], [0, 3, 6]] : [[0, 6], [0, 4, 8]]);
  const t0 = Math.min(...notes.map((n) => n.t)); let voice = [...new Set(notes.filter((n) => n.t === t0).map((n) => n.p))]; if (voice.length < 2) voice = [...new Set(notes.map((n) => n.p))].sort((a, b) => a - b).slice(0, 4);
  const out = []; fig.forEach((s, k) => voice.forEach((p) => out.push({ t: s * E.STEP, d: E.STEP + 40, p, v: k === 0 ? 96 : 84 })));
  return out;
};
// a lift: the last chorus (and what follows) a step higher, when the song has more than one
E.liftOf = function (song) {
  if (!song.arr || song.noLift) return null;
  if (song.genre === 'triphop') return null; // a loop does not change gear
  const P = E.formOf(song) === 'ballad' || song.genre === 'divine' ? 1 : ({ synthwave: 0.35, funk: 0.15, garage: 0.1, triphop: 0.2, hiphop: 0.15, newwave: 0.3, free: 0.2, eurodance: 0.4, house: 0.15, trance: 0.45 }[song.genre] || 0);
  if (!P) return null;
  const r = rng(hash(song.seed, 'lift', song.genre)); if (!r.chance(P)) return null;
  let li = -1; song.sections.forEach((x, i) => { if (x.type === 'chorus' || x.type === 'drop') li = i; });
  if (li < 1 || song.sections.filter((x) => x.type === song.sections[li].type).length < 2) return null;
  return { from: li, by: r.pick([1, 2, 2]) };
};
// raw: harder accents, pushes, a sharper edge. 0 is as smooth as before
E.RAW_DEFAULT = { rock: 0.8, pop: 0.3, punk: 1, ebm: 0.7, breakbeat: 0.8, acid: 0.6, house: 0.45, trance: 0.4, eurodance: 0.45, techno: 0.5, triphop: 0.45, hiphop: 0.55, newwave: 0.4, blues: 0.35, free: 0.4, dnb: 0.55, garage: 0.45, dub: 0.35, synthwave: 0.35, funk: 0.55, dubtechno: 0.3, minimal: 0.35, ambient: 0.15, chillout: 0.3, club: 0.45, divine: 0.45, songwriter: 0.3 };
E.rawNotes = function (song, part, notes, gbar, N, BT, still, boost) {
  const x = clamp((song.raw || 0) + (boost || 0), 0, 1); if (!x || !notes.length) return notes;
  const r = rng(hash(song.seed, 'raw', part, gbar));
  const span = 1 + 0.75 * x;
  const keepKick = part === 'beat' && song.arr && !song.dgm; // kick 1 keeps the breathing it got from 'together': raw only sharpens it a little, otherwise every kick piles up at full velocity
  let out = notes.map((n) => Object.assign({}, n, { v: keepKick && ((n.lane === K || n.lane === SN || n.lane === CP) && n.v >= 80 || (n.lane === HH || n.lane === OH) && n.v >= 30) ? clamp(Math.round(n.v + 4 * x), 1, 127) : clamp(Math.round(68 + (n.v - 68) * span + (n.v >= 100 ? 10 * x : 0)), Math.min(n.v, 22), 127) })); // soft stays audible: never below 22 unless it was softer to begin with
  if (still || E.dnbOn && E.dnbOn(song)) return out.sort((a, b) => a.t - b.t); // a fill or a stop stays exactly as it is, only the accents get sharper; drum and bass keeps its loop and its long notes
  if (part === 'beat') {
    const has = (lane, s) => out.some((n) => n.lane === lane && Math.abs(n.t - s * E.STEP) < 5);
    if (N === 16 && out.some((n) => n.lane === K) && r.chance(0.45 * x)) { const s = r.pick([3, 7, 11, 14]); if (!has(K, s) && !has(K, s - 1) && !has(K, s + 1) && !has(SN, s)) out.push({ t: s * E.STEP, d: E.STEP, lane: K, v: 92 }); }
    if (N === 16 && r.chance(0.35 * x)) { const back = out.filter((n) => (n.lane === SN || n.lane === CP) && n.v >= 90); if (back.length) { const b = r.pick(back); if (b.t >= E.STEP) out.push({ t: b.t - E.STEP, d: E.STEP, lane: SN, v: 52 }); } }
  } else if (part === 'bass') {
    if (r.chance(0.45 * x)) out = out.map((n) => (Math.abs(n.t - BT / 2) < 5 ? Object.assign({}, n, { t: n.t - E.STEP, d: n.d + E.STEP }) : n)); // a push before the three
    if (r.chance(0.3 * x)) { const off = out.filter((n) => (n.t / E.STEP) % 2 === 1); if (off.length) { const n = r.pick(off); n.p += 12; } }
    out = out.map((n) => (n.d > E.STEP * 3 && r.chance(0.5 * x) ? Object.assign({}, n, { d: Math.max(E.STEP * 2, Math.round(n.d * (1 - 0.45 * x))) }) : n));
  } else if (part === 'chords') {
    out = out.map((n) => (n.d < BT * 0.9 ? Object.assign({}, n, { d: Math.max(40, Math.round(n.d * (1 - 0.5 * x))) }) : n));
  } else if (part === 'melody' || part === 'answer') {
    if (r.chance(0.3 * x)) { const strong = out.filter((n) => n.t >= E.STEP && n.t % (E.STEP * 4) === 0 && n.d >= E.STEP * 2); if (strong.length) { const n = r.pick(strong); out.push({ t: n.t - E.STEP / 2, d: E.STEP / 2 - 10, p: n.p - 1, v: Math.max(30, n.v - 22) }); } } // a grace note a half step below
  }
  return out.sort((a, b) => a.t - b.t);
};

E.chordRhythm0 = function (song, c, prev, r, type, first) {
  const N = E.meter(song).steps, BT = N * E.STEP;
  const voicing = E.voice(c, null, 52, 72);
  const out = [];
  const style = E.chordStyleOf(song, type);
  const add = (s, d, v) => voicing.forEach((p) => out.push({ t: s * E.STEP, d: Math.max(30, d * E.STEP - 10), p, v }));
  const quiet = type === 'intro' || type === 'break' || type === 'outro';
  if (E.CHORD_STYLES[style] && !(quiet && style !== 'arp' && style !== 'power')) { E.CHORD_STYLES[style]({ song, c, r, type, N, voicing, quiet, add, one: (s, d, p, v) => out.push({ t: s * E.STEP, d: Math.max(30, Math.round(d * E.STEP) - 10), p, v }) }); return out; }
  if (style === 'pad' || quiet) add(0, N, quiet ? 64 : 72);
  else if (style === 'stab') { for (let s = 2; s < N; s += 4) add(s, 1, 82); if (r.chance(0.4)) add(N - 3, 1, 70); }
  else if (style === 'half') { add(0, N / 2, 80); add(N / 2, N / 2, 72); }
  else if (style === 'eighths') { for (let s = 0; s < N; s += 2) add(s, 2, s % 4 === 0 ? 82 : 68); }
  else { // shuffle comp on the backbeats
    add(0, 3, 70); add(4, 2, 82); add(8, 3, 68); add(12, 2, 84);
  }
  return out;
};

/* ---------- feel: swing, timing, velocity ---------- */
// groove personalities per section: swing, where each drum sits against the grid (ms, + is late), how loose, ghost notes
// lanes: 0 kick, 1 kick 2, 2 snare, 3 clap, 4 hihat, 5 open hat, 6 perc, 7 crash
E.GROOVES = {
  genre: { name: 'Genre feel' },
  straight: { name: 'Straight', swing: 50 },
  dilla: { name: 'Dilla, lazy', swing: 55, shift: [0, 0, 22, 18, -6, -4, 8, 0], loose: 0.55 },
  ghosts: { name: 'Ghost notes', swing: 53, ghosts: true },
  shuffle: { name: 'Chicago shuffle', swing: 66 },
  pushed: { name: 'Pushed, ahead', swing: 52, shift: [-8, -8, -10, -10, -12, -10, -8, 0] },
  laidback: { name: 'Laid back', swing: 56, shift: [4, 4, 20, 16, 8, 8, 10, 0] }
};
E.grooveOf = (song, sec) => (sec && sec.groove && E.GROOVES[sec.groove]) || E.GROOVES.genre;
E.LANE_FEEL0 = () => E.LANES.map(() => ({ swing: true, shift: 0 }));
// feel like a drummer, not like noise:
//  drift: the time breathes slowly across the bar (smooth value noise, one point per beat, eased in between),
//  weight: a heavier hit lands a fraction later, a light one a fraction earlier (up to about 3 ms),
//  a small rest of per-note looseness on top. All seeded, so the same groove always plays the same.
/* ---------- humanize: players, not a grid (new songs; Feel tight switches it off) ----------
   the hihat hands, phrases that swell, chords strummed and rolled, lengths that breathe,
   a melody that sings toward its peak, the pocket between bass, snare and hats, and now and then a small slip */
E.POCKET = { rock: { bass: -1, snare: 2, hats: -2 }, pop: { bass: 1, hats: -2 }, hiphop: { bass: 8, snare: 10, hats: -2 }, triphop: { bass: 8, snare: 5, hats: 0 }, blues: { bass: 6, snare: 8 }, newwave: { bass: 2, hats: -2 }, punk: { bass: -3, snare: -4, hats: -3 }, house: { bass: 3, hats: -3 }, techno: { bass: 2, hats: -2 }, acid: { bass: 1 }, trance: { hats: -2 }, eurodance: { bass: 2 }, breakbeat: { snare: 4, hats: -2 }, ebm: {}, free: { bass: 4, snare: 5 }, dnb: { hats: -2 }, garage: { bass: 3, snare: 4 }, dub: { bass: 8, snare: 6, hats: 2 }, synthwave: { hats: -1 }, funk: { bass: 3, snare: 4, hats: -2 }, dubtechno: { hats: 2 }, minimal: { hats: -1 }, ambient: {}, chillout: { bass: 6, snare: 6, hats: 2 }, club: { bass: 2, hats: -2 }, divine: { bass: 4, snare: 4, hats: -1 }, songwriter: { bass: 5, snare: 6, hats: 2 } };
const STRUM = ['rock', 'punk', 'newwave', 'blues', 'free', 'songwriter'];
E.humanize = function (song, part, notes, gbar, f, tpms) {
  const h = clamp((f && f.y || 0) * 2, 0, 1); if (!h || !notes.length) return notes;
  const r = rng(hash('human', song.seed, part, gbar)), at = E.sectionAt(song, gbar), BT = E.barTicks(song);
  const ms = (x) => Math.round(x * tpms), pk = E.POCKET[song.genre] || {};
  // phrase dynamics: every four bars swell a little, and lean into a chorus or drop
  let lift = 0;
  if (at) { lift = [0, 1, 2, 4][at.inBar % 4] * h; const nx = song.sections[at.i + 1]; if (nx && (nx.type === 'chorus' || nx.type === 'drop') && at.inBar >= at.s.bars - 2) lift += 5 * h; }
  let out = notes.map((n) => Object.assign({}, n, { v: n.v + lift }));
  if (part === 'beat') {
    out = out.map((n) => {
      const st = Math.round(n.t / E.STEP) % 16, o = Object.assign({}, n);
      if (n.lane === HH || n.lane === OH) { o.v += (st % 4 === 0 ? 5 : st % 2 === 0 ? -2 : -7) * h; if (st % 2) o.t += ms(3 * h); o.t += ms((pk.hats || 0) * h); if (r.chance(0.05 * h)) o.t -= ms(6); } // the hands: strong, weak, and the off hand a hair late
      if (n.lane === SN || n.lane === CP) o.t += ms((pk.snare || 0) * h * (n.v >= 80 ? 1 : 0.5));
      return o;
    });
    const flams = out.filter((n) => n.lane === SN && n.v >= 90 && r.chance(0.07 * h)); // a flam now and then
    flams.forEach((n) => out.push({ t: Math.max(0, n.t - ms(18)), d: E.STEP, lane: SN, v: Math.round(n.v * 0.45) }));
  } else {
    if (part === 'bass') out = out.map((n) => Object.assign({}, n, { t: n.t + ms((pk.bass || 0) * h) }));
    if (part === 'bass' || part === 'chords') out = out.map((n) => Object.assign({}, n, { d: Math.max(30, Math.round(n.d * (1 + (r() * 2 - 1) * 0.18 * h))) })); // lengths that breathe
    if (part === 'chords' || part === 'pad') { // strum or roll: the notes of a chord never land at exactly the same time
      const guitar = part === 'chords' && (STRUM.includes(song.genre) || E.PLUGINS[song.parts.chords.plugin] && E.PLUGINS[song.parts.chords.plugin].family === 'guitar');
      const groups = new Map(); out.forEach((n) => { const k = n.t; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); });
      for (const [t, g] of groups) {
        if (g.length < 2) continue; g.sort((a, b) => a.p - b.p);
        const up = guitar && Math.round(t / E.STEP) % 4 === 2, span = part === 'pad' ? 10 : guitar ? 16 : 7; // guitar: down on the beat, up on the offbeat
        (up ? g.slice().reverse() : g).forEach((n, k) => { n.t += ms(k * span / g.length * h); });
        g[g.length - 1].v += Math.round(6 * h); // the top voice sings a little louder
      }
    }
    if (part === 'melody' || part === 'answer') { // a line that sings: louder toward its peak, softer as it ends, now and then a push
      const avg = out.reduce((a, n) => a + n.p, 0) / out.length;
      const dyn = hash('dyn', song.seed, part);
      out = out.map((n, k) => Object.assign({}, n, { v: n.v + Math.round(((n.p - avg) / 12) * 8 * h) - (k === out.length - 1 ? Math.round(6 * h) : 0) + Math.round(smoothNoise(dyn, (gbar * BT + n.t) / E.PPQ / 4) * 10 * h) + (n.d >= E.STEP * 4 ? Math.round(6 * h) : 0) })); // phrases swell and fall, a long note sings out
      out = out.map((n) => (n.t > 0 && n.t % (E.STEP * 4) === 0 && r.chance(0.15 * h) ? Object.assign({}, n, { t: n.t - E.STEP / 2, d: n.d + E.STEP / 2 }) : n));
    }
  }
  return out.map((n) => Object.assign(n, { v: clamp(Math.round(n.v), 20, 127), t: gbar === 0 && n.t < 0 ? 0 : n.t })).sort((a, b) => a.t - b.t);
};
function smoothNoise(seed, x) { const i = Math.floor(x), f = x - i, a = rng(hash(seed, i))() * 2 - 1, b = rng(hash(seed, i + 1))() * 2 - 1, u = (1 - Math.cos(f * Math.PI)) / 2; return a + (b - a) * u; }
E.applyFeel = function (song, part, notes, gbar, opts) {
  if (opts.raw) return notes;
  const f = song.parts[part].feel || { x: 0, y: 0 };
  const at = part === 'beat' ? E.sectionAt(song, gbar) : null, gr = at ? E.grooveOf(song, at.s) : null, lf = part === 'beat' && song.laneFeel;
  let sw = gr && gr.swing != null ? gr.swing : E.swingFor(song, part);
  const shufOn = E.shuffleOf(song); if (E.GENRES[song.genre].shuffle && !shufOn && song.swingManual == null) sw = Math.min(sw, 54); // a straight blues plays straight
  const shuf = shufOn && sw > 50, sa = Math.max(0.8, clamp((sw - 50) / 16.7, 0, 1)); // a shuffle swings the eighths onto the triplet
  const shufT = (t) => { const b = Math.floor(t / E.PPQ) * E.PPQ, u = t - b, h2 = E.PPQ / 2, tr = E.PPQ * 2 / 3, m2 = u <= h2 ? u * tr / h2 : tr + (u - h2) * (E.PPQ - tr) / h2; return b + Math.round(u + (m2 - u) * sa); };
  const tpms = (song.bpm / 60) * E.PPQ / 1000; // ticks per ms
  const r = rng(hash('feel', song.seed, part, gbar));
  const loose = Math.max(f.y, gr && gr.loose || 0), BT = E.meter(song).steps * E.STEP;
  const tSeed = hash('drift', song.seed, part), vSeed = hash('push', song.seed, part);
  const ag = !opts.raw && !song.dgm && song.arr && song.parts[part] && song.parts[part].mode === 'machine' ? E.arcGain(song, gbar) : 1; // the arc of the track
  const tight = part === 'beat' && E.isBM(song); // Beatmaker plays tight: swing and your lane shifts stay, the random drift goes
  const out = notes.map((n) => {
    let t = n.t, dd = n.d;
    const st = Math.round(n.t / E.STEP);
    const L = n.lane != null && lf ? lf[n.lane] : null;
    if (shuf && !(L && L.swing === false)) { t = shufT(n.t); dd = Math.max(30, shufT(n.t + n.d) - t); }
    else if (sw > 50 && st % 2 === 1 && Math.abs(n.t - st * E.STEP) < 2 && !(L && L.swing === false)) t += Math.round(((sw - 50) / 50) * E.STEP);
    const shift = (f.x * 22 + (gr && gr.shift && n.lane != null ? gr.shift[n.lane] || 0 : 0) + (L ? L.shift || 0 : 0)) * tpms; // laid back is positive
    const beat = (gbar * BT + n.t) / E.PPQ;
    const lms = (E.PROFILE[song.genre] || {}).ms || 7, lk = clamp(0.6 + loose * 1.6, 0.5, 1.6);
    const drift = song.dgm ? smoothNoise(tSeed, beat) * loose * 16 : smoothNoise(tSeed, beat) * lms * 1.5 * lk; // ms, slow; every genre its own hands
    const weight = ((n.v - 80) / 47) * 4 * (0.35 + loose); // ms, heavy is late
    const habitual = part === 'beat' && song.arr && !song.dgm && !E.dnbOn(song); // the beat keeps its habits: the same push and pull in the same place every bar, the dice only a little
    const rest = (r() * 2 - 1) * (song.dgm ? loose * 7 : lms * 1.3 * lk) * (habitual ? 0.35 : 1); // ms, a little life per note
    const pk = habitual ? E.POCKET[song.genre] || {} : null, habit = !pk ? 0 : (n.lane === SN || n.lane === CP) && n.v >= 80 ? Math.max(3, pk.snare || 0) : n.lane === HH && st % 2 === 1 && !E.TOGETHER_CLUB.includes(song.genre) ? 6 : n.lane === PC && st % 2 === 1 && !E.TOGETHER_CLUB.includes(song.genre) ? 5 : n.lane === OH ? -2 : 0; // the clap leans back, the off hand is a hair late, the open hat pushes
    t = Math.round(t + shift + (tight ? 0 : ((habitual ? drift * 0.6 : drift) + weight + rest + habit) * tpms)); if (gbar === 0 && t < 0) t = 0;
    const push = smoothNoise(vSeed, beat / 2) * f.y * 10 + (r() * 2 - 1) * f.y * 4; // velocity swells slowly too
    const vv = habitual ? Math.min(n.v * (1 + (ag - 1) * 0.4) + push * 0.5, n.lane === K && n.v < 127 ? 121 : 127) : n.v * ag + push; // late in the track the arc lifts gently and keeps the soft and loud kicks apart
    return Object.assign({}, n, { t, d: dd, v: clamp(Math.round(vv), 1, 127) });
  });
  return song.arr && !tight ? E.humanize(song, part, out, gbar, f, tpms) : out; // new songs: played by people
};

/* ---------- polish (theory check + mix ready) ---------- */
const RANGE = { bass: [28, 55], chords: [48, 74], pad: [50, 80], melody: [60, 86], answer: [55, 84] };
const VEL = { beat: [40, 122], bass: [72, 112], chords: [56, 92], pad: [48, 82], melody: [70, 116], answer: [56, 96] };
E.polishMaterial = function (song, part, mat, chords) {
  if (!mat || part === 'beat') return mat;
  const d = clone(mat);
  if (part === 'chords') return d;
  const N = E.meter(song).steps;
  const pcs = part === 'melody' || part === 'answer' ? melodyScale(song).concat(E.scalePcs(song.key)) : E.scalePcs(song.key);
  const [lo, hi] = RANGE[part];
  d.notes.forEach((n) => {
    const pc = ((n.p % 12) + 12) % 12;
    if (!pcs.includes(pc)) { const up = pcs.includes((pc + 1) % 12); n.p += up ? 1 : -1; }
    if (part === 'melody' && chords) {
      const c = chords.bars[Math.floor(n.s / N) % song.L];
      const strong = E.meter(song).beatSteps.includes(n.s % N);
      if (c && strong && n.d >= 3) { const cp = E.chordPcs(c); if (!cp.includes(((n.p % 12) + 12) % 12)) { for (const dd of [1, -1, 2, -2]) if (cp.includes((((n.p + dd) % 12) + 12) % 12)) { n.p += dd; break; } } }
    }
  });
  // register: move by whole octaves so the line keeps its shape
  if (d.notes.length) {
    const avg = d.notes.reduce((a, n) => a + n.p, 0) / d.notes.length;
    const mid = (lo + hi) / 2; let sh = Math.round((mid - avg) / 12) * 12;
    d.notes.forEach((n) => { n.p += sh; while (n.p < lo) n.p += 12; while (n.p > hi) n.p -= 12; });
  }
  const [vl, vh] = VEL[part];
  if (d.notes.length) {
    const vs = d.notes.map((n) => n.v); const mn = Math.min(...vs), mx = Math.max(...vs);
    d.notes.forEach((n) => { n.v = mx === mn ? Math.round((vl + vh) / 2) : Math.round(vl + (n.v - mn) / (mx - mn) * (vh - vl)); });
  }
  return d;
};

/* ---------- full song render (export / tests) ---------- */
E.renderSong = function (song, part, opts) { // the band plays, then the soul layer decides who may stay
  const o = opts || {}, xs = E.renderSong0(song, part, opts); if (o.raw || o.inner || E.ENSEMBLE === false || song.parts[part] && song.parts[part].mode === 'yours' || !(E.soulOn(song) || song.arr && song.genre === 'triphop')) return xs;
  const s2 = o.polished ? E.polishedSong(song) : song, out = E.soul(xs, s2, part, E.makeRenderer(s2), song, o, xs.hop); return part === 'bass' && song.genre !== 'acid' ? E.bassMono(out, E.liquidK(s2) >= 0.8 ? 'glide' : E.bassStyleOf ? E.bassStyleOf(s2) : '') : out;
};
E.renderSong0 = function (song, part, opts) {
  opts = opts || {};
  const s2 = opts.polished ? E.polishedSong(song) : song;
  const R = E.makeRenderer(s2);
  const BT = E.barTicks(s2), total = E.totalBars(s2);
  const out = [];
  for (let b = 0; b < total; b++) for (const n of R.bar(part, b, opts)) out.push(Object.assign({}, n, { t: n.t + b * BT }));
  out.forEach((n) => { if (n.t < 0) n.t = 0; });
  const own = song.parts[part] && song.parts[part].mode === 'yours';
  if (part === 'bass' && !own && !opts.raw && !E.FREE_BASS.has((E.GENRES[s2.genre] || {}).bass)) { const chordPc = (b) => { let xs = []; try { xs = R.bar('chords', b, {}).concat(R.bar('pad', b, {})).filter((n) => !n.ks && n.p > 11); } catch (e) { /* no harmony here */ } if (!xs.length) return null; const pcs = new Set(xs.map((n) => n.p % 12)); return { low: xs.reduce((a, n) => (n.p < a.p ? n : a)).p % 12, pcs }; };
    const pk = E.bassPocket(out, s2, chordPc); out.length = 0; pk.forEach((n) => out.push(n)); }
  if ((part === 'melody' || part === 'answer') && !own && !opts.raw) E.foldLeaps(out, (E.GENRES[s2.genre].mel || {}).range || [55, 84]);
  const seq = part === 'melody' && E.SEQ.has(s2.genre) && song.arr; // a sequence stays a sequence: nobody rewrites it bar by bar
  if ((part === 'melody' || part === 'answer') && !own && !opts.raw && E.freshen && !seq) { const chordAt = (b) => { try { const xs = R.bar('chords', b, {}).concat(R.bar('pad', b, {})).filter((n) => !n.ks && n.p > 11); return new Set(xs.map((n) => n.p % 12)); } catch (e) { return new Set(); } };
    const fr = E.freshen(out, s2, part, chordAt); out.length = 0; fr.forEach((n) => out.push(n)); }
  if ((part === 'melody' || part === 'answer') && !own && !opts.raw && E.singLine && !seq) { const sung = E.singLine(out, s2, part); out.length = 0; sung.forEach((n) => out.push(n)); }
  if ((part === 'melody' || part === 'answer') && song.voice && !opts.raw) { const kept = E.voiceRoom(out, s2, part); out.length = 0; kept.forEach((n) => out.push(n)); }
  if (part === 'bass' && !own && !opts.raw && E.bassApproach) { const ap = E.bassApproach(out, s2); out.length = 0; ap.forEach((n) => out.push(n)); }
  if (!own && !opts.raw && !opts.inner && E.ENSEMBLE !== false) {
    const put = (xs) => { const c = xs.slice(); out.length = 0; c.forEach((n) => out.push(n)); };
    if (part === 'beat') { const hk = E.hopKick(out, s2); put(hk.notes); out.hop = hk.bars; }
    const hear = E.HOP.has(s2.genre) ? E.hopEar(s2, R) : E.beatEar(s2, R), sung = (xs) => { let y = xs; if (E.SEQ.has(s2.genre)) return y; if (!song.voice) { y = E.riffOnHook(y, s2); y = E.hookHome(y, s2); y = E.foreshadow(y, s2); } return E.melodyLift(y, s2, 'melody', R); }; // the melody as it really sounds: the answer and the chords listen to that one
    if (part === 'melody') put(sung(out)); else if (part === 'answer') put(E.melodyLift(out, s2, part, R));
    if (part === 'answer') { let mel = []; try { mel = E.renderSong(song, 'melody', Object.assign({}, opts, { inner: true })); mel = sung(mel); } catch (e) { mel = []; } put(E.answerGaps(out, s2, mel)); }
    if (part === 'pad' && !out.length && song.parts.chords && song.parts.chords.mode !== 'off') put(E.padFromChords(s2, R));
    if (part === 'chords' || part === 'pad') { let mel = []; try { mel = E.renderSong(song, 'melody', Object.assign({}, opts, { inner: true })); mel = sung(mel); } catch (e) { mel = []; } put(E.harmonyRoom(out, s2, part, mel)); }
    if (part === 'bass') { put(E.bassListen(E.bassGroove(out, s2, R), s2, hear)); put(E.bassHand(out, s2, R, hear)); }
    if (part !== 'beat' && part !== 'pad') put(E.swingTogether(out, s2, part, hear)); if (part === 'bass') put(E.staysGone(E.bassSlides(out, s2), s2));
    if (s2.genre === 'acid' && part === 'bass') put(E.acidBass(out, s2, R)); if (s2.genre === 'acid' && part === 'melody') put(E.acidLead(out, s2, R));
    if (s2.genre === 'blues' && part === 'bass') put(E.bluesBass(out, s2, R, hear));
    if (s2.genre === 'blues' && part === 'answer') { let mel = []; try { mel = E.renderSong(song, 'melody', opts); } catch (e) { mel = []; } put(E.bluesLicks(out, s2, R, hear, mel)); }
  }
  if (part === 'bass' && E.bassMono && !(song.parts.bass && song.parts.bass.mode === 'yours')) return E.bassMono(out, E.liquidK(s2) >= 0.8 ? 'glide' : E.bassStyleOf ? E.bassStyleOf(s2) : ''); // across bar lines too
  return out;
};
/* ---------- a song that develops: a bar heard before comes back changed (a sequence, a mirror, a new ending, another rhythm),
   and figures from songs it already gave you (song.avoid) are changed the first time; so every song tells its own story ---------- */
E.barSig = (ns, t0) => ns.map((n) => Math.round((n.t - t0) / 30) + ':' + (n.p - ns[0].p)).join(' ');
E.freshen = function (notes, song, part, chordAt) {
  const BT = E.barTicks(song), U = E.STEP, sc = E.SCALES[song.key.scale] || E.SCALES.minor, root = song.key.root, beat = E.PPQ;
  const inK = (p) => sc.includes(((p - root) % 12 + 12) % 12), step = (p, k) => { let q = p; const dir = Math.sign(k); for (let i = 0; i < Math.abs(k); i++) { q += dir; while (!inK(q)) q += dir; } return q; };
  let h = hash((song.parts[part] || {}).seed || 0, song.seed || 0, part, 'fresh'); const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x6D2B79F5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const ks = notes.filter((n) => n.ks), ns = notes.filter((n) => !n.ks).map((n) => Object.assign({}, n)).sort((a, b) => a.t - b.t);
  const avoid = new Set(song.avoid || []), seen = {}, bars = new Map();
  for (const n of ns) { const b = Math.floor((n.t + U / 2) / BT); (bars.get(b) || bars.set(b, []).get(b)).push(n); }
  const fit = (n, b) => { const pcs = chordAt ? chordAt(b) : null; const strong = (n.t % beat) < 30 || n.d >= beat; if (strong && pcs && pcs.size) { for (let d = 0; d < 6; d++) { if (pcs.has(((n.p + d) % 12 + 12) % 12)) { n.p += d; return; } if (pcs.has(((n.p - d) % 12 + 12) % 12)) { n.p -= d; return; } } } if (!inK(n.p)) n.p = step(n.p, 1); };
  const OPS = ['seq', 'mirror', 'tail', 'rhythm', 'seq', 'tail'];
  const keep = [];
  for (const [b, bn] of [...bars.entries()].sort((a, c) => a[0] - c[0])) {
    const sig = E.barSig(bn, b * BT), k = seen[sig] = (seen[sig] || 0) + 1, fromBefore = avoid.has(sig);
    if (bn.length < 2 || (!fromBefore && (k <= 2 || rnd() < 0.25))) { keep.push(...bn); continue; }
    const op = OPS[(k + Math.floor(rnd() * OPS.length)) % OPS.length], first = bn[0].p;
    if (op === 'seq') { const by = rnd() < 0.5 ? 1 : -1; for (const n of bn) n.p = step(n.p, by * (rnd() < 0.7 ? 1 : 2)); }
    else if (op === 'mirror') { for (const n of bn) n.p = first - (n.p - first); }
    else if (op === 'tail') { const tail = bn.slice(Math.max(1, Math.ceil(bn.length / 2))); const dir = rnd() < 0.5 ? 1 : -1; tail.forEach((n, i) => { n.p = step(n.p, dir * (i + 1)); }); }
    else { // rhythm: two short neighbours merge, or the longest note splits
      const i = bn.findIndex((n, j) => j + 1 < bn.length && n.d <= beat / 2 && bn[j + 1].d <= beat / 2);
      if (i >= 0 && rnd() < 0.5) { bn[i].d = bn[i + 1].t + bn[i + 1].d - bn[i].t; bn.splice(i + 1, 1); }
      else { const L = bn.reduce((a, n) => (n.d > a.d ? n : a)); if (L.d >= beat) { const half = Math.round(L.d / 2 / U) * U; bn.push({ t: L.t + half, d: L.d - half, v: Math.max(1, L.v - 8), p: step(L.p, rnd() < 0.5 ? 1 : -1) }); L.d = half; } } }
    while (Math.max(...bn.map((n) => n.p)) > 96) bn.forEach((n) => { n.p -= 12; }); while (Math.min(...bn.map((n) => n.p)) < 36) bn.forEach((n) => { n.p += 12; });
    bn.forEach((n) => fit(n, b)); keep.push(...bn);
  }
  return keep.sort((a, b) => a.t - b.t).concat(ks);
};
E.songSigs = (notes, song) => { const BT = E.barTicks(song), bars = new Map(); for (const n of notes) { if (n.ks) continue; const b = Math.floor((n.t + E.STEP / 2) / BT); (bars.get(b) || bars.set(b, []).get(b)).push(n); } return [...bars.entries()].filter(([, v]) => v.length >= 2).map(([b, v]) => E.barSig(v.sort((x, y) => x.t - y.t), b * BT)); };
/* ---------- a line that sings: every song its own kind of melody; leaps get passing notes, repeated notes a neighbour ---------- */
E.LINE_KINDS = ['sing', 'hook', 'leap', 'low'];
E.RECIPE_LINE = { gap: 'leap', arp: 'leap', zig: 'leap', pedal: 'leap', rep: 'hook', cell: 'hook', run: 'sing', fall: 'sing', climb: 'sing', rock: 'sing', call: 'sing', float: 'low' };
E.lineKind = (song) => song.lineKind || (song.arr && E.recipeOf && E.RECIPE_LINE[E.recipeOf(song, 'chorus')]) || E.LINE_KINDS[hash((song.parts.melody || {}).seed || song.name || 0, song.genre, 'line') % E.LINE_KINDS.length];
E.singLine = function (notes, song, part) {
  const kind = E.lineKind(song), sc = E.SCALES[song.key.scale] || E.SCALES.minor, root = song.key.root, U = E.STEP;
  const inK = (p) => sc.includes(((p - root) % 12 + 12) % 12), step = (p, dir) => { let q = p + dir; while (!inK(q)) q += dir; return q; };
  let h = hash((song.parts[part] || {}).seed || 0, part, 'sing'); const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x6D2B79F5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const pFill = ({ sing: 0.8, hook: 0.35, leap: 0.15, low: 0.55 }[kind]) * (part === 'answer' ? 0.6 : 1), pNb = { sing: 0.55, hook: 0.15, leap: 0.1, low: 0.4 }[kind];
  const ks = notes.filter((n) => n.ks), ns = notes.filter((n) => !n.ks).map((n) => Object.assign({}, n)).sort((a, b) => a.t - b.t), add = [];
  // the little arch that turns up everywhere (up a step, up a third, back down, down a step) takes another road
  for (let i = 0; i + 4 < ns.length; i++) { const d = [1, 2, 3, 4].map((k) => ns[i + k].p - ns[i + k - 1].p);
    if (!(d[0] >= 1 && d[0] <= 2 && d[1] >= 3 && d[1] <= 4 && d[2] <= -3 && d[2] >= -4 && d[3] <= -1 && d[3] >= -2)) continue;
    if (rnd() < 0.5) { ns[i + 2].p = step(ns[i + 2].p, 1); ns[i + 3].p = step(ns[i + 3].p, 1); } else ns[i + 3].p = ns[i + 2].p; i += 4; }
  for (let i = 0; i + 1 < ns.length; i++) { const n = ns[i], nx = ns[i + 1], gap = nx.t - n.t, d = nx.p - n.p, ad = Math.abs(d);
    if (gap < 2 * U || gap > 16 * U) continue;
    if (ad >= 3 && ad <= 7 && rnd() < pFill) { const pass = []; let q = n.p; for (;;) { q = step(q, Math.sign(d)); if (d > 0 ? q >= nx.p : q <= nx.p) break; pass.push(q); }
      const slots = Math.min(pass.length, Math.floor(gap / U) - 1, 3); if (slots < 1) continue; const unit = Math.max(U, Math.min(2 * U, Math.floor(gap / (slots + 1) / U) * U)), use = pass.slice(pass.length - slots);
      n.d = Math.min(n.d, gap - slots * unit); use.forEach((p, k) => add.push({ t: nx.t - (slots - k) * unit, d: unit - 10, v: Math.max(1, n.v - 10 - k * 2), p, pass: true }));
    } else if (ad === 0 && rnd() < pNb) { const half = Math.floor(gap / 2 / U) * U; if (half < U) continue; n.d = Math.min(n.d, half);
      add.push({ t: n.t + half, d: Math.min(half, gap - half) - 10, v: Math.max(1, n.v - 8), p: step(n.p, rnd() < 0.6 ? 1 : -1), pass: true }); } }
  let out = ns.concat(add).sort((a, b) => a.t - b.t);
  if (kind === 'low' && part === 'melody' && out.length) { const med = out.map((n) => n.p).sort((a, b) => a - b)[out.length >> 1]; if (med >= 74) out.forEach((n) => { if (n.p - 12 >= 55) n.p -= 12; }); }
  if (kind === 'hook') { const BT = E.barTicks(song); out.forEach((n) => { const o = n.t % BT; n.v = Math.max(1, Math.min(127, n.v + (o % (4 * U) === 0 ? 10 : o % (2 * U) === 0 ? 0 : -8))); }); }
  return out.concat(ks);
};
/* ---------- the bass walks into a new chord: a long note before a bigger move gets an approach note ---------- */
E.GRID_BASS = new Set(['offbeat', 'acid', 'rolling', 'euro', 'ebm', 'organ', 'reese', 'garage']);
E.bassApproach = function (notes, song) {
  if (E.GRID_BASS.has((E.GENRES[song.genre] || {}).bass)) return notes.slice();
  const sc = E.SCALES[song.key.scale] || E.SCALES.minor, root = song.key.root, U = E.STEP, BT = E.barTicks(song);
  const inK = (p) => sc.includes(((p - root) % 12 + 12) % 12), step = (p, dir) => { let q = p + dir; while (!inK(q)) q += dir; return q; };
  let h = hash((song.parts.bass || {}).seed || 0, 'walk'); const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x6D2B79F5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const ks = notes.filter((n) => n.ks), ns = notes.filter((n) => !n.ks).map((n) => Object.assign({}, n)).sort((a, b) => a.t - b.t), add = [];
  for (let i = 0; i + 1 < ns.length; i++) { const a = ns[i], b = ns[i + 1]; if (b.t % BT !== 0 || b.t - a.t < 6 * U || a.d < 4 * U || Math.abs(b.p - a.p) < 3 || rnd() > 0.45) continue;
    const t = b.t - 2 * U; a.d = Math.min(a.d, t - a.t - 10); add.push({ t, d: 2 * U - 10, v: Math.max(1, b.v - 14), p: step(b.p, b.p > a.p ? -1 : 1), pass: true }); }
  return ns.concat(add).sort((a, b) => a.t - b.t).concat(ks);
};
E.polishedSong = function (song) {
  const s = clone(song);
  for (const t of E.TYPE_ORDER) {
    const res = E.resolveType(s, t);
    for (const p of E.NOTE_PARTS) { const m = s.mat[t][p]; if (m && m.src === 'user') m.data = E.polishMaterial(s, p, m.data, res.ctxChords); }
  }
  s.sections.forEach((sec, i) => { if (!sec.own) return; const r2 = E.resolveSection(song, i); for (const p of E.NOTE_PARTS) if (sec.own[p]) sec.own[p] = E.polishMaterial(s, p, sec.own[p], r2.ctxChords); });
  return s;
};

/* ---------- shadows: what the machine would suggest next ---------- */
E.shadows = function (song, part, type, data, seedBump, ctxRes) {
  ctxRes = ctxRes || E.resolveType(song, type);
  const ctx = { chords: ctxRes.ctxChords, beat: ctxRes.beat, melodyOut: ctxRes.melody, melodyUser: part === 'melody' ? null : ctxRes.melody, bassUser: part === 'bass' ? null : (song.parts.bass.mode === 'yours' ? ctxRes.bass : null) };
  const seed = hash(song.parts[part].seed, type, 'shadow', seedBump || 0);
  const N = E.meter(song).steps;
  if (part === 'beat') {
    const sug = E.typeBeatFromCore(song, E.genBeat(song, 'chorus', ctx, seed), type === 'break' ? 'verse' : type, seed);
    const out = [];
    const used = data ? data.lanes : E.emptyMat('beat', song).lanes;
    const hasAny = used.some((l) => l.some((v) => v));
    sug.lanes.forEach((l, li) => l.forEach((v, s) => {
      if (!v || used[li][s]) return;
      if (li === K && (used[K][s - 1] || used[K][s + 1])) return;
      if (li === K && used[SN][s] >= 90) return;
      if (hasAny && li < 8 && !used[li].some((x) => x) && li !== HH && li !== K && li !== SN) return; // keep it calm: lanes you already use
      out.push({ lane: li, s, v });
    }));
    const kit = E.kitOf(song), extra = [];
    if (kit && N >= 8) { // the full kit: suggestions on the extra lanes too, in the roles they play
      const L2 = sug.lanes.map((l) => l.slice()); E.bmRoles(song, { bars: 8 }, 5, L2, N, type === 'break' ? 'verse' : type, false);
      L2.forEach((l, li) => { if (li < 8 || li >= kit.names.length) return; l.forEach((v, s) => { if (v && !(used[li] && used[li][s])) extra.push({ lane: li, s, v }); }); });
    }
    return out.slice(0, 10).concat(extra.slice(0, 8));
  }
  if (part === 'chords') {
    const bars = data ? data.bars : new Array(song.L).fill(null);
    const empty = bars.findIndex((c) => !c);
    if (empty < 0) return [];
    const prev = bars[empty - 1] || null;
    const g = E.genChords(song, type, ctx, seed);
    const cand = [g.bars[empty]];
    const pref = song.key.scale === 'major' ? { 0: [3, 4, 5], 3: [4, 0, 1], 4: [0, 5], 5: [3, 1, 4], 1: [4], 2: [5, 3], 6: [0] } : { 0: [5, 3, 6], 5: [6, 2, 3], 6: [0, 2], 2: [5, 6], 3: [4, 0, 6], 4: [0, 5], 1: [4] };
    const pd = prev && prev.deg >= 0 ? prev.deg : null;
    if (pd != null) for (const d of pref[pd] || []) { const c = chordFromDeg(song, d, rng(seed + d)); if (!cand.some((x) => x && x.deg === c.deg)) cand.push(c); }
    return cand.filter(Boolean).slice(0, 2).map((c) => ({ bar: empty, chord: c }));
  }
  // melodic: continue after the last note you placed, using the machine's own line as a guide
  const notes = data ? data.notes : [];
  const gen = E.genNotes(part, song, type, ctx, seed);
  const lastEnd = notes.length ? Math.max(...notes.map((n) => n.s + n.d)) : 0;
  let cand = gen.notes.filter((n) => n.s >= lastEnd);
  if (notes.length && (part === 'melody' || part === 'answer')) {
    // follow your register: move suggestions near your last note
    const lp = notes[notes.length - 1].p; const sc = melodyScale(song);
    cand = cand.map((n) => { let p = n.p; while (p - lp > 7) p -= 12; while (lp - p > 7) p += 12; if (!sc.includes(((p % 12) + 12) % 12)) p += 1; return Object.assign({}, n, { p }); });
  }
  if (part === 'pad') { const s0 = cand.length ? cand[0].s : -1; return cand.filter((n) => n.s === s0); } // one whole chord as a suggestion
  return cand.slice(0, part === 'bass' ? 4 : 3);
};

/* ---------- theory hints ---------- */
E.hintChord = function (song, prev, c) {
  if (!c) return '';
  const nm = E.chordName(c), rn = E.roman(song.key, c);
  if (!prev) return nm + (rn ? ' is chord ' + rn + ' in ' + E.keyName(song.key) + '.' : ' sits outside the key: a bold colour.');
  const a = E.chordPcs(prev), b = E.chordPcs(c);
  const common = a.filter((x) => b.includes(x)).length;
  const pn = E.chordName(prev);
  if (prev.root === c.root && prev.q === c.q) return 'Same chord again: it keeps the ground still.';
  if (common >= 2) return pn + ' to ' + nm + ': ' + common + ' notes stay the same, so the step feels soft.';
  if (common === 1) return pn + ' to ' + nm + ': one shared note, a clear but smooth move.';
  if (rn === 'V' || rn === 'v' || rn === 'VII') return pn + ' to ' + nm + ': tension that wants to go home.';
  return pn + ' to ' + nm + ': no shared notes, a bold jump.';
};
E.hintNote = function (song, chords, part, n) {
  if (!n) return '';
  const N = E.meter(song).steps;
  const name = E.pcName(n.p);
  if (!E.inScale(song.key, n.p) && !((part === 'melody' || part === 'answer') && melodyScale(song).includes(((n.p % 12) + 12) % 12))) return name + ' is outside ' + E.keyName(song.key) + ': spicy. The polished version moves it into the key.';
  const c = chords && chords.bars[Math.floor(n.s / N) % song.L];
  if (!c) return name + ' fits the key.';
  const cp = E.chordPcs(c);
  const pc = ((n.p % 12) + 12) % 12;
  if (pc === c.root) return name + ' is the root of ' + E.chordName(c) + ': the most stable note here.';
  if (cp.includes(pc)) return name + ' is a chord note of ' + E.chordName(c) + ': it sounds settled.';
  return name + ' is not in ' + E.chordName(c) + ': a little tension that likes to move a step.';
};
E.hintBeat = function (song, data) {
  if (!data) return '';
  const l = data.lanes, N = E.meter(song).steps;
  const kicks = l[K].map((v, s) => v ? s : -1).filter((s) => s >= 0);
  const snares = l[SN].concat([]).map((v, s) => (v || l[CP][s]) ? s : -1).filter((s) => s >= 0);
  if (N === 16 && [0, 4, 8, 12].every((s) => l[K][s])) return 'Kick on every beat: four on the floor, the heart of techno and house.';
  if (N === 16 && snares.includes(4) && snares.includes(12)) return 'Snare on 2 and 4: the backbeat that makes heads nod.';
  if (N === 16 && snares.includes(8) && !snares.includes(4)) return 'Snare only on 3: a half time feel, slow and heavy.';
  if (kicks.length === 0) return 'No kick yet: start with one on the first step.';
  return 'Shapes far from the centre hit harder. Drag one outward to make it louder.';
};

/* ---------- UJAM and drum masks ---------- */
// note numbers use the C3 = 60 naming that UJAM and Studio One show on screen
const nn = (name) => { const m = /^([A-G]#?)(-?\d)$/.exec(name); return NOTE.indexOf(m[1]) + (parseInt(m[2], 10) + 2) * 12; };
E.nn = nn;
E.noteLabel = (p) => NOTE[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 2);
const VG = { family: 'guitar', ks: { style: nn('D#1'), open: nn('A#2'), half: nn('G#2'), muted: nn('F#2'), dead: nn('D#2') }, /* Instrument mode key switches, from the UJAM manuals of Silk 2, Iron 2 and Cinedream: D#1 Trigger Mode On, so the notes sound by themselves (C#1 is Trigger Mode Off and makes the guitar silent), A#2 Open, G#2 Half Muted, F#2 Muted, D#2 Dead Notes */ play: [nn('C3'), nn('C6')], roles: { intro: nn('E0'), verse: nn('C2'), chorus: nn('E2'), build: nn('G2'), break: null, outro: nn('E0'), fill: null, end: nn('B2') }, zones: [['common', nn('C0'), nn('B1')], ['style', nn('C2'), nn('B2')], ['play', nn('C3'), nn('C6')]], silence: nn('C0') };
/* every Beatmaker 3 title shares one keyboard layout, every Usynth title shares one too: a title only names the file */
E.BM_TITLES = ['BERSERK', 'BOUNCE', 'CHROMED', 'CIRCUITS', 'COZY', 'EDEN', 'GLOOM', 'GLORY', 'HUSTLE', 'HYPE', 'IDOL', 'KANDY', 'KAYA', 'NEMESIS', 'RICO', 'VICE', 'VOID'];
E.US_TITLES = ['2080', 'BOUNCE', 'CARAMEL', 'CORE', 'DELUXE', 'DRIVE', 'DUST', 'EUPHORIA', 'FLUID', 'GLAM', 'PIXEL', 'STRANGER', 'TURBO-XT', 'VORTEX', 'WEBCORE'];
/* Beatmaker 3 loops on the black keys: C#1 Intro, D#1 Fill, F#1 Verse, G#1 Verse, A#1 Fill, C#2 Chorus, D#2 Chorus, F#2 Break, G#2 Special, A#2 Ending */
E.BM_LOOPS = { intro: [42], verse: [42, 44], prechorus: [44], build: [44], chorus: [49, 51], drop: [51, 49], break: [54, 56], outro: [42], fills: [39, 46], ending: 58, introHit: 37 }; // a second break plays the Special part
E.PLUGINS = {
  plain: { name: 'Plain MIDI', parts: ['bass', 'chords', 'pad', 'melody', 'answer'] },
  gm: { name: 'Plain MIDI (GM drums)', parts: ['beat'], drums: [36, 35, 38, 39, 42, 46, 37, 49] },
  xo: { name: 'XLN XO', parts: ['beat'], drums: [36, 37, 38, 39, 40, 41, 42, 43] },
  impact: { name: 'Impact XT', parts: ['beat'], drums: [36, 37, 38, 39, 40, 41, 42, 43] },
  tekno: { name: 'BABY Audio Tekno', parts: ['beat'], drums: [36, 37, 38, 45, 40, 42, 46, 53] },
  tr909: { name: 'Roland TR-909', parts: ['beat'], drums: [36, 35, 38, 39, 42, 46, 37, 49] }, /* TR-909 Software Rhythm Composer manual: BD 35/36, RS 37, SD 38, CP 39, CH 42, OH 46, LT 41, MT 45, HT 48, CC 49, RC 51. Notes 24 to 33 switch variations and start or stop its sequencer: never sent */
  beatmaker: { name: 'UJAM Beatmaker 3', parts: ['beat'], drums: [36, 38, 40, 43, 45, 48, 52, 59], titles: E.BM_TITLES, loops: E.BM_LOOPS }, /* v3 white keys: Kick 1, Kick 2, Snare 1, Snare 3/Clap, HH 1, HH 3, Perc, Cymbal 1. black keys are loops, never used */
  vdrummer: { name: 'UJAM Virtual Drummer', parts: ['beat'], drums: [36, 41, 38, 40, 42, 46, 37, 49] }, /* Legend, Brute and the rest: Kick, Tom Lo 1 for kick 2, Snare, Snare Rim for the clap (no clap except HOT), HH Close, HH Open, Sidestick for perc, Crash 1 */
  ezdrummer: { name: 'Toontrack EZdrummer 3', parts: ['beat'], drums: [36, 36, 38, 40, 42, 46, 37, 49] }, /* Toontrack default map, GM based: Kick, Kick, Snare, Snare Rimshot for the clap (acoustic kits have no clap), HH Closed, HH Open, Sidestick for perc, Crash */
  playbeat: { name: 'Audiomodern Playbeat 4', parts: ['beat'], drums: [36, 37, 38, 39, 40, 41, 42, 43] }, /* trigger keyboard, lowest octave: one key per channel 1 to 8 */
  playbeat: { name: 'Audiomodern Playbeat 4', parts: ['beat'], drums: [36, 37, 38, 39, 40, 41, 42, 43] }, /* 8 channels C1 to G1 */
  beatmaker2: { name: 'UJAM Beatmaker 2 (old)', parts: ['beat'], drums: [36, 37, 38, 39, 42, 46, 47, 49] }, /* v2 instrument keys */
  silk2: Object.assign({ name: 'Virtual Guitarist Silk 2', parts: ['chords', 'melody', 'bass', 'pad', 'answer'] }, clone(VG)),
  iron2: Object.assign({ name: 'Virtual Guitarist Iron 2', parts: ['chords', 'melody', 'bass', 'pad', 'answer'] }, clone(VG)),
  cinedream: Object.assign({ name: 'Virtual Guitarist Cinedream', parts: ['chords', 'melody', 'bass', 'pad', 'answer'] }, clone(VG)),
  carbon: { name: 'Virtual Guitarist Carbon', family: 'guitar', ks: { style: nn('D#2'), open: nn('C3'), half: nn('A2'), muted: nn('G2'), dead: nn('F2') }, /* Instrument articulations, read from the plugin: D#2 Legato on, Short to Long on F2 G2 A2 B2 C3; long notes open up a chorus, medium in a verse, short in a break */ parts: ['chords', 'melody', 'bass', 'pad', 'answer'], play: [nn('C4'), nn('C7')], roles: { intro: nn('E1'), verse: nn('C3'), chorus: nn('E3'), build: nn('F#1'), break: null, outro: nn('E1'), fill: null, end: nn('C#1') }, zones: [['common', nn('C1'), nn('B2')], ['style', nn('C3'), nn('B3')], ['play', nn('C4'), nn('C7')]], silence: nn('C1'), endHold: true },
  royal: { name: 'Virtual Bassist Royal', family: 'bass', inst: [nn('C1'), nn('D#3')], /* Instrument mode plays from C1, the G string tops out at D#3 */ parts: ['bass', 'melody', 'chords', 'pad', 'answer'], play: [nn('C3'), nn('C5')], roles: { intro: nn('C#2'), verse: nn('C2'), chorus: nn('E2'), build: nn('G2'), break: null, outro: nn('E0'), fill: nn('F#2'), end: nn('B2') }, zones: [['common', nn('C0'), nn('B1')], ['style', nn('C2'), nn('B2')], ['play', nn('C3'), nn('C5')]], silence: nn('C0') },
  slap: { name: 'Virtual Bassist Slap', family: 'bass', inst: [nn('D1'), nn('D#4')], hold: { finger: nn('A-1'), slap: nn('B-1') }, /* Instrument mode D1 to D#4; A-1 Finger and B-1 Slap override while held */ parts: ['bass', 'melody', 'chords', 'pad', 'answer'], play: [nn('C3'), nn('C5')], roles: { intro: nn('C#2'), verse: nn('C2'), chorus: nn('E2'), build: nn('G2'), break: null, outro: nn('E0'), fill: nn('F#2'), end: nn('B2') }, zones: [['common', nn('C0'), nn('B1')], ['style', nn('C2'), nn('B2')], ['play', nn('C3'), nn('C5')]], silence: nn('C0') },
  subcraft: { name: 'UJAM Subcraft', family: 'bass', parts: ['bass', 'melody', 'chords', 'pad', 'answer'], play: [nn('C3'), nn('C4')], inst: [nn('A2'), nn('A4')], roles: { intro: nn('C2'), verse: nn('D2'), build: nn('D2'), chorus: nn('E2'), drop: nn('E2'), break: nn('C2'), outro: nn('C2'), fill: nn('C#2'), end: nn('C2') }, zones: [['loops', nn('C2'), nn('D#2')], ['pitch', nn('F2'), nn('G#2')], ['play', nn('A2'), nn('C5')]] }, /* read from the plugin screen: C2 D2 E2 Loop 1 to 3 (busier going up), C#2 Loop 4 the fill, D#2 Stop, F2 F#2 G2 pitch drops, G#2 kick, notes from A2 */
  score: { name: 'Virtual Pianist Score', family: 'piano', parts: ['chords', 'pad', 'melody', 'answer', 'bass'], play: [nn('C3'), nn('C6')], inst: [nn('C2'), nn('C6')], roles: { intro: nn('D1'), verse: nn('E1'), prechorus: nn('F1'), build: nn('G1'), chorus: nn('A1'), drop: nn('A1'), break: nn('C1'), outro: nn('D1'), fill: nn('F#1'), end: nn('D1') }, zones: [['control', nn('C1'), nn('B1')], ['play', nn('C2'), nn('C6')]] }, /* Player control octave, read from the plugin: C1 to A1 Intensity 1 to 6, C#1 Low Chord, D#1 High Chord, F#1 G#1 A#1 Fill 1 to 3, B1 Stop; chords from C2 */
  usynth: { name: 'Usynth', titles: E.US_TITLES, family: 'synth', parts: ['chords', 'pad', 'melody', 'answer', 'bass'], play: [nn('C2'), nn('C6')], roles: null, zones: [['patterns', nn('C1'), nn('B1')], ['play', nn('C2'), nn('C6')]], noPlayer: true }
};
E.pluginsFor = (part) => Object.keys(E.PLUGINS).filter((k) => E.PLUGINS[k].parts.includes(part));
E.isUjam = (k) => !!(E.PLUGINS[k] && E.PLUGINS[k].family);
// fold a line into a range by whole octaves, keeping its shape
/* ---------- the orchestra, one instrument at a time: BBC Symphony Orchestra Discover and Berlin Free Orchestra ----------
   Any instrument can play any part (a piccolo bass is allowed): the notes move by octaves into the instrument's own range,
   a solo instrument plays one line (the top, or the bottom for a bass), a section a few notes, a keyboard or harp the whole chord.
   BBC: long and short by key switch (the lowest keys), dynamics on CC1. Berlin: its own default articulation, dynamics on CC1. */
E.ORCH_LIBS = { bbc: 'BBC Discover', berlin: 'Berlin Free Orchestra' };
E.ORCH_INST = {
  bbc: [['vln1', 'Violins 1', 55, 100, 3, 1], ['vln2', 'Violins 2', 55, 96, 3, 1], ['vla', 'Violas', 48, 88, 3, 1], ['vc', 'Celli', 36, 76, 3, 1], ['cb', 'Basses', 28, 60, 2, 1],
    ['picc', 'Piccolo', 74, 108, 1, 1], ['fl', 'Flutes a3', 60, 96, 3, 1], ['ob', 'Oboes a3', 58, 91, 3, 1], ['cl', 'Clarinets a3', 50, 91, 3, 1], ['bn', 'Bassoons a3', 34, 75, 3, 1],
    ['hn', 'Horns a4', 41, 77, 4, 1], ['tp', 'Trumpets a3', 54, 82, 3, 1], ['tbn', 'Tenor Trombones a3', 40, 72, 3, 1], ['btbn', 'Bass Trombones', 34, 67, 2, 1], ['tuba', 'Tuba', 28, 58, 1, 1],
    ['harp', 'Harp', 24, 103, 6, 0], ['cel', 'Celeste', 60, 108, 6, 0], ['timp', 'Timpani', 40, 57, 1, 0], ['mar', 'Marimba', 45, 96, 4, 0], ['xyl', 'Xylophone', 65, 108, 2, 0],
    ['glock', 'Glockenspiel', 79, 108, 2, 0], ['bells', 'Tubular Bells', 60, 77, 2, 0], ['pno', 'Piano', 21, 108, 8, 0]],
  berlin: [['vln1', 'Violins a8 (1st)', 55, 100, 3, 0], ['vln2', 'Violins a8 (2nd)', 55, 96, 3, 0], ['vla', 'Violas a5', 48, 88, 3, 0], ['vc', 'Celli a5', 36, 76, 3, 0], ['cb', 'Basses a4', 28, 60, 2, 0],
    ['ww', 'Woodwind ensemble', 48, 96, 4, 0], ['picc', 'Solo piccolo flute', 74, 108, 1, 0], ['fl', 'Solo flute', 60, 96, 1, 0], ['ob', 'Solo oboe', 58, 91, 1, 0], ['eh', 'Solo English horn', 52, 81, 1, 0],
    ['cl', 'Solo clarinet', 50, 91, 1, 0], ['bcl', 'Solo bass clarinet', 34, 77, 1, 0], ['bn', 'Solo bassoon', 34, 75, 1, 0], ['cbn', 'Solo contrabassoon', 22, 53, 1, 0],
    ['br', 'Brass ensemble', 34, 82, 4, 0], ['tps', 'Trumpets a3', 54, 82, 3, 0], ['hns', 'French horns a4', 41, 77, 4, 0], ['tbns', 'Trombones a3', 40, 72, 3, 0],
    ['tp', 'Solo trumpet', 54, 82, 1, 0], ['hn', 'Solo French horn', 41, 77, 1, 0], ['tbn', 'Solo trombone', 40, 72, 1, 0], ['tuba', 'Solo tuba', 28, 58, 1, 0],
    ['timp', 'Timpani', 40, 57, 1, 0], ['bells', 'Tubular bells', 60, 77, 2, 0], ['glock', 'Glockenspiel', 79, 108, 2, 0], ['vib', 'Vibraphone', 53, 89, 4, 0], ['mar', 'Marimba', 45, 96, 4, 0], ['xyl', 'Xylophone', 65, 108, 2, 0]] };
for (const lib in E.ORCH_INST) for (const [id, name, lo, hi, poly, ks] of E.ORCH_INST[lib])
  E.PLUGINS[lib + '_' + id] = { name: E.ORCH_LIBS[lib] + ': ' + name, parts: ['bass', 'chords', 'pad', 'melody', 'answer'], orch: lib, inst: { id, name, lo, hi, poly, ks: !!ks } };
E.orchLine = function (song, part, notes, pl) {
  const I = pl.inst, low = part === 'bass', groups = [], out = [], cc = [{ t: 0, c: 11, v: 110 }]; let art = null;
  const fold = (p) => { while (p < I.lo) p += 12; while (p > I.hi) p -= 12; return p < I.lo ? I.lo : p; };
  notes.filter((n) => n.p != null && !n.ks).slice().sort((a, b) => a.t - b.t || a.p - b.p).forEach((n) => { const g = groups[groups.length - 1]; if (g && n.t - g.t < 30) g.n.push(n); else groups.push({ t: n.t, n: [n] }); });
  for (const g of groups) { const ps = g.n.map((n) => n.p).sort((a, b) => a - b), pick = low ? ps.slice(0, I.poly) : ps.slice(-I.poly), d = Math.max(...g.n.map((n) => n.d)), v = Math.round(g.n.reduce((a, n) => a + n.v, 0) / g.n.length);
    const played = [...new Set(pick.map(fold))];
    if (I.ks) { const a = d >= E.PPQ * 0.75 ? 0 : 1; if (a !== art) { art = a; out.push({ t: Math.max(0, g.t - 10), d: 10, p: a, v: 100 }); } }
    cc.push({ t: Math.max(0, g.t - 2), c: 1, v: Math.max(30, Math.min(127, 34 + Math.round(v * 0.7))) });
    played.forEach((p) => out.push({ t: g.t, d: Math.max(30, d), p, v })); }
  out.cc = cc; return out;
};
function foldInto(notes, lo, hi) {
  if (!notes.length) return notes;
  const ps = notes.map((n) => n.p); const mn = Math.min(...ps), mx = Math.max(...ps);
  let sh = 0;
  if (mx - mn <= hi - lo) { while (mn + sh < lo) sh += 12; while (mx + sh > hi) sh -= 12; if (mn + sh < lo) sh += 12; }
  else { const mid = (lo + hi) / 2; sh = Math.round((mid - (mn + mx) / 2) / 12) * 12; }
  return notes.map((n) => { let p = n.p + sh; while (p < lo) p += 12; while (p > hi) p -= 12; return Object.assign({}, n, { p }); });
}
E.foldInto = foldInto;
// apply a mask to rendered notes (absolute ticks) for a part
// Beatmaker Player: one held loop key per stretch where the beat plays, a fill before each new section, the ending on the last bar
E.beatLoops = function (song, notes, L) {
  const BT = E.barTicks(song), total = E.totalBars(song), on = new Array(total).fill(false);
  notes.forEach((n) => { const b = Math.floor(n.t / BT); if (b >= 0 && b < total) on[b] = true; });
  const out = [], seen = {}; let held = null, b0 = 0, last = L.verse[0], nf = 0, intro = false;
  const release = (t) => { if (held) { out.push({ t: held.t, d: Math.max(30, t - held.t - 5), p: held.p, v: 100 }); held = null; } };
  song.sections.forEach((s, i) => {
    const k = seen[s.type] || 0; seen[s.type] = k + 1;
    const arr = L[s.type], key = arr ? arr[k % arr.length] : last, next = song.sections[i + 1];
    for (let j = 0; j < s.bars; j++) {
      const b = b0 + j, t0 = b * BT;
      if (b === total - 1) { release(t0); if (on[b]) out.push({ t: t0, d: BT - 5, p: L.ending, v: 100 }); continue; }
      if (!on[b]) { release(t0); continue; }
      const ALT = { 42: 44, 44: 42, 49: 51, 51: 49, 54: 56, 56: 54 }, half = s.bars >= 16 ? Math.floor(s.bars / 8) * 4 : 99; // a long section switches to its sister loop halfway
      const want = j >= half && ALT[key] ? ALT[key] : key;
      if (!held || held.p !== want) { release(t0); held = { p: want, t: t0 }; }
      if (s.type === 'intro' && !intro && L.introHit) { out.push({ t: t0, d: 120, p: L.introHit, v: 100 }); intro = true; } // the Intro part once, then the held loop takes over
      const fill = s.type === 'fill' ? j === 0 : (j === s.bars - 1 && next && next.type !== s.type);
      if (!fill && s.bars >= 12 && j % 8 === 7 && j < s.bars - 2 && s.type !== 'break') out.push({ t: t0, d: 120, p: L.fills[nf++ % L.fills.length], v: 100 }); // a fill at the end of every 8 bar phrase
      if (fill) out.push({ t: t0, d: 120, p: L.fills[nf++ % L.fills.length], v: 100 });
    }
    last = key; b0 += s.bars;
  });
  release(total * BT);
  return out.sort((x, y) => x.t - y.t || x.p - y.p);
};
/* Beatmaker 3 pads per title, read from the plugin: 16 white keys C1 to D3. The keys are the same in every title, the sounds under them are not */
E.BM_KEYS = [36, 38, 40, 41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 62];
E.BM_PADS = {
  BERSERK: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,FX,Perc 1,Perc 2,Cym 1,Cym 2',
  BOUNCE: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  CHROMED: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Perc 1,Tom H,FX,Perc 2,Perc 3,Cym 1,Cym 2',
  CIRCUITS: 'Kck,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Tamb,Perc 1,Perc 2,Cym 1,Cym 2',
  COZY: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Acc L,Acc M,Acc H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  DOPE: 'Kck 1,Kck 2,Sn 1,Sn 2,Perc,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,Vox,FX 1,FX 2,Cym 1,Cym 2',
  EDEN: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,FX 1,FX 2,HH 4,Cym 1,Cym 2',
  GLOOM: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Acc L,Acc M,Acc H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  GLORY: 'Kck,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,HH 1 L,HH 2 L,HH HO,Bass,Perc 1,Perc 2,Cym 1,Cym 2',
  HUSTLE: 'Kck 1,Kck 2,Sn 1,Sn 2,Sn 3,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,Bass,FX,Cym 1,Cym 2,Cym 3',
  HYPE: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,FX,HH O,Tom L,Tom H,Perc 1,Perc 2,Perc 3,Perc 4,Cym 1,Cym 2',
  IDOL: 'Kck,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  KANDY: 'Kck,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  KAYA: 'Kck 1,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  NEMESIS: 'Kck 1,Kck 2,Sn 1,Sn 2,Perc 1,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,Vox 1,Vox 2,Perc 2,Cym 1,Cym 2',
  RICO: 'Kck 1,Kck 2,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Perc 1,Perc 2,Perc 3,Cym 1,Cym 2',
  VICE: 'Kck,Acc,Sn 1,Sn 2,Clap,HH 1,HH 2,HH O,Tom L,Tom M,Tom H,Tamb,Perc 1,Perc 2,Cym 1,Cym 2',
  VOID: 'Kck 1,Kck 2,Sn 1,Sn 2,Sn 3,HH 1,HH 2,HH 3,Tom L,Tom M,Tom H,FX 1,FX 2,Cym 1,Cym 2,Cym 3'
};
E.bmPads = (title) => (E.BM_PADS[title] || '').split(',').filter(Boolean);
// each machine lane on the pad that sounds like it in this title; with no title, the pads most titles share
E.bmMap = function (title) {
  const P = E.bmPads(title); if (P.length !== 16) return [36, 38, 40, 43, 45, 48, 57, 60];
  const at = function () { for (const nm of arguments) { const i = P.indexOf(nm); if (i >= 0) return E.BM_KEYS[i]; } return null; };
  return [36, 38, 40, at('Clap', 'Sn 3', 'Sn 2'), 45, at('HH O', 'HH 3', 'HH 2'), at('Perc 1', 'Perc', 'Tamb', 'Perc 2', 'HH 4', 'Acc M', 'Tom M'), at('Cym 1')];
};
E.BM_NAMES0 = { 36: 'Kick', 38: 'Kick 2', 40: 'Sn 1', 41: 'Sn 2', 43: 'Clap', 45: 'HH 1', 47: 'HH 2', 48: 'HH O', 50: 'Tom L', 52: 'Tom M', 53: 'Tom H', 55: 'Perc 1', 57: 'Perc 2', 59: 'Perc 3', 60: 'Cym 1', 62: 'Cym 2' };
// which of the 8 machine lanes a pad sounds most like: where it lands in a plugin with 8 slots
E.foldName = (nm) => (/^(Kck 2|Kick 2|Acc)$/.test(nm) ? K2 : /^(Kck|Kick|Bass)/.test(nm) ? K : /^Sn/.test(nm) ? SN : /^Clap/.test(nm) ? CP : /^HH (O|HO)/.test(nm) ? OH : /^HH/.test(nm) ? HH : /^Cym/.test(nm) ? CR : PC);
E.bmLayout = function (title) {
  const P = E.bmPads(title), base = E.bmMap(title), extra = E.BM_KEYS.filter((k) => !base.includes(k)).slice(0, 8);
  for (let i = 0; extra.length < 8; i++) if (!extra.includes(E.BM_KEYS[i])) extra.push(E.BM_KEYS[i]);
  const keys = base.concat(extra), names = keys.map((k) => (P.length === 16 ? P[E.BM_KEYS.indexOf(k)] : E.BM_NAMES0[k]));
  return { keys, names, fold: names.map((nm, li) => (li < 8 ? li : E.foldName(nm))) };
};
// Beatmaker hits: every lane on its pad; the tiny timing drift is pulled onto the grid so the kit plays tight, swing stays
E.bm808 = () => 0; // the note the 808 plays with its Bass Tune in the middle, set once by ear (0 = C)
E.bmHits = function (song, notes, title) {
  const lay = E.bmLayout(title), keys = lay.keys, S = E.STEP, seen = {};
  const out = notes.map((n) => ({ t: n.t, d: n.d, v: n.v, p: keys[n.lane] })); // tight already: the feel leaves out the drift for Beatmaker
  const hits = out.filter((n) => { const k = n.t + '_' + n.p; if (seen[k]) { seen[k].v = Math.max(seen[k].v, n.v); return false; } seen[k] = n; return true; });
  // the 808: the very low keys D-1 to D0 tune it a semitone a key; it follows the chord of each bar it plays in
  const bi = lay.names.indexOf('Bass'), bk = bi >= 0 ? keys[bi] : null, tune = [];
  if (bk != null && hits.some((n) => n.p === bk)) {
    const BT = E.barTicks(song), R = E.makeRenderer(song); let last = null;
    const rootAt = (b) => { const at = E.sectionAt(song, b); if (!at) return null; const res = R.res(at.i); const ch = res.chords && !E.isEmpty('chords', res.chords) ? res.chords : res.ctxChords; const c = ch && ch.bars[at.inBar % song.L]; return c ? c.root : null; };
    const bars = [...new Set(hits.filter((n) => n.p === bk).map((n) => Math.floor(n.t / BT)))].sort((a, b) => a - b);
    for (const b of bars) { const r = rootAt(b); if (r == null) continue; let o = ((r - (E.bm808() || 0)) % 12 + 12) % 12; if (o > 6) o -= 12; const p = 20 + o; if (p === last) continue; last = p; tune.push({ t: Math.max(0, b * BT - 20), d: Math.max(30, BT - 40), p, v: 100 }); }
  }
  return tune.concat(hits).sort((x, y) => x.t - y.t || x.p - y.p);
};
// Virtual Drummer and Tekno: every sound of the kit on its own lane. Lanes 1 to 8 stay where they were.
// [name, key, role (the Beatmaker name whose job it takes), fold (which of the 8 lanes it sounds most like)]
E.KITS = {
  vdrummer: { base: ['Kick', 'Kick 2 (Tom Lo 1)', 'Snare', 'Snare Rim', 'HH Close', 'HH Open', 'Sidestick', 'Crash 1'],
    extra: [['HH Pedal', 44, 'HH 2', HH], ['HH Half', 54, 'Perc 3', OH], ['Tom Hi', 45, 'Tom H', PC], ['Tom Lo 2', 43, 'Tom M', PC], ['Tom Lo 1', 41, 'Tom L', PC], ['Ride', 51, 'Cym 2', CR], ['Ride Bell', 53, 'Perc 2', PC], ['Crash 2', 57, 'FX', CR]] },
  tr909: { base: ['Bass Drum', 'Bass Drum 2', 'Snare Drum', 'Hand Clap', 'Closed HiHat', 'Open HiHat', 'Rim Shot', 'Crash'],
    extra: [['Low Tom', 41, 'Tom L', PC], ['Mid Tom', 45, 'Tom M', PC], ['High Tom', 48, 'Tom H', PC], ['Ride', 51, 'Cym 2', CR]] },
  tekno: { base: ['kick a', 'kick b', 'snare a', 'clap', 'hat a', 'hat op', 'rimshot', 'crash'],
    extra: [['snare b', 39, 'Sn 2', SN], ['hat b', 41, 'HH 2', HH], ['tom l', 43, 'Tom L', PC], ['tom h', 44, 'Tom H', PC], ['conga l', 47, 'Perc 2', PC], ['conga h', 48, 'Perc 3', PC], ['ride', 49, 'Cym 2', CR], ['tonal', 50, '', PC], ['cowbell', 51, '', PC], ['block', 52, '', PC]] }
};
// the lanes of a plugin with a full kit: names, keys, roles and folds; null for a plugin with 8 slots
E.kitLayout = function (plugin, title) {
  const pl = E.PLUGINS[plugin] || {};
  if (pl.loops) { const l = E.bmLayout(title); return { keys: l.keys, names: l.names, roles: l.names, fold: l.fold }; }
  const k = E.KITS[plugin]; if (!k || !pl.drums) return null;
  return { keys: pl.drums.concat(k.extra.map((x) => x[1])), names: k.base.concat(k.extra.map((x) => x[0])), roles: k.base.concat(k.extra.map((x) => x[2])), fold: [0, 1, 2, 3, 4, 5, 6, 7].concat(k.extra.map((x) => x[3])) };
};
E.kitOf = (song) => E.kitLayout(song.parts.beat.plugin, E.titleOf ? E.titleOf('beat', song.parts.beat.plugin) : '');
E.isBM = (song) => !!(E.PLUGINS[song.parts.beat.plugin] || {}).loops;
// Beatmaker's 16 pads in their own roles, learned from a hand made Beatmaker beat: soft ghost snares, HH 2 as a soft accent,
// percussion as colour, a ride in the second half of a long chorus, toms only in the fill. Only on the machine's own material
E.bmRoles = function (song, sec, inBar, lanes, N, type, fill) {
  const kit = E.kitOf(song); if (!kit) return; const nm = kit.roles;
  while (lanes.length < kit.names.length) lanes.push(new Array(N).fill(0));
  if (N < 8) return;
  const at = function () { for (const x of arguments) { const i = nm.indexOf(x); if (i >= 0) return i; } return -1; };
  const put = (li, s, v) => { if (li >= 0 && s >= 0 && s < N && !lanes[li][s]) lanes[li][s] = v; };
  const q = (x) => Math.min(N - 1, Math.round(N * x / 16)); // a place in a 16 step bar, scaled to this metre
  const busy = type === 'verse' || type === 'chorus' || type === 'drop' || type === 'prechorus', big = type === 'chorus' || type === 'drop';
  const back = N === 16 ? lanes[SN][4] >= 80 || lanes[SN][12] >= 80 || lanes[CP][4] >= 80 || lanes[CP][12] >= 80 : lanes[SN].some((v) => v >= 80) || lanes[CP].some((v) => v >= 80);
  if (E.isBM(song)) {
  if (back && !fill && type !== 'intro' && type !== 'break') { const g = at('Sn 2'); if (g !== SN) { if (!lanes[SN][q(7)] && !lanes[K][q(7)]) put(g, q(7), 44); if (!lanes[SN][N - 1]) put(g, N - 1, 40); } }
  const even = lanes[HH].filter((v, s) => v && s % 2 === 0).length >= N / 4;
  if (even && !fill) { const h2 = at('HH 2'); if (!lanes[HH][q(3)]) put(h2, q(3), 48); if (!lanes[HH][q(11)]) put(h2, q(11), 48); }
  if (busy && !fill) { put(at('Perc 2'), q(13), 70); if (inBar % 2 === 1) put(at('Perc 3'), q(5), 60); }
  if (big && sec.bars >= 8 && inBar >= sec.bars / 2 && !fill) { const rd = at('Cym 2'); for (const s of E.meter(song).beatSteps) put(rd, s, s === 0 ? 84 : 62); }
  if (big && inBar === 0 && !fill) put(at('Vox 1', 'Vox', 'FX 1', 'FX'), 0, 96); // a voice or an effect opens the chorus
  } else { // on a drum kit the extra sounds are guests: they come when something happens, never on the same place in every bar of every song
    const si = song.sections.indexOf(sec), last = inBar === sec.bars - 1, played = ['rock', 'pop', 'blues', 'punk', 'newwave', 'breakbeat', 'dnb', 'funk', 'songwriter', 'triphop', 'hiphop'].includes(song.genre), silent = !lanes[HH].some(Boolean) && !lanes[OH].some(Boolean);
    if (played && !fill && silent && busy && lanes[K].some(Boolean) && N === 16) { put(at('HH 2'), 4, 46); put(at('HH 2'), 12, 50); } // the foot keeps time while the hands rest
    if (busy && !fill && sec.bars >= 8 && inBar === sec.bars - 2 && N === 16 && !lanes[OH][14]) put(at('Perc 3'), 14, 72); // the hat opens a little: something is coming
    if (big && si >= 0 && E.isTop(song, si) && played && !['hiphop', 'triphop'].includes(song.genre) && inBar >= sec.bars / 2 && !fill && !last && N === 16) { const rd = at('Cym 2'), h = rng(hash(song.seed, 'ride')), w = h.pick([[0, 2, 4, 6, 8, 10, 12, 14], [0, 4, 6, 8, 12, 14], [0, 2, 4, 8, 10, 12]]); if (rd >= 0) { lanes[HH].fill(0); w.forEach((s, i) => put(rd, s, (s % 8 === 4 ? 88 : s % 4 === 0 ? 78 : 62) + (hash(song.seed, 'rv', inBar % 2, s) % 9) - 4)); } } // the ride is for the biggest part only, and there it takes over from the hat
    if (big && si >= 0 && E.isTop(song, si) && inBar === 0 && !fill) put(at('FX'), 0, 98);
  }
  const bass = at('Bass'); // the 808 of GLORY and HUSTLE plays with the kick, from the verse on
  if (bass >= 0 && busy) lanes[K].forEach((v, s) => { if (v >= 70) put(bass, s, Math.max(60, v - 6)); });
  if (fill) {
    const tH = at('Tom H', 'Acc H'), tM = at('Tom M', 'Acc M'), tL = at('Tom L', 'Acc L'); if (tH < 0 || tL < 0) return;
    const h0 = Math.floor(N / 2), span = N - 2 - h0, toms = [tH, tM >= 0 ? tM : tH, tL];
    [SN, CP].forEach((fl) => { for (let s = h0; s < N - 2; s++) if (lanes[fl][s]) { const t = toms[Math.min(2, Math.floor((s - h0) * 3 / span))]; lanes[t][s] = Math.max(lanes[t][s], lanes[fl][s]); lanes[fl][s] = 0; } });
    for (let s = h0; s < N; s++) { lanes[HH][s] = 0; lanes[OH][s] = 0; }
  }
};
E.applyMask = function (song, part, notes, pluginKey, settings) {
  settings = settings || {};
  const pl = E.PLUGINS[pluginKey] || E.PLUGINS.plain;
  if (pl.orch && pl.inst && part !== 'beat') return E.orchLine(song, part, notes, pl);
  const oct = (settings.octave || 0) * 12;
  if (part === 'beat' && pl.loops && settings.mode === 'player') return E.beatLoops(song, notes, pl.loops);
  if (part === 'beat' && pl.loops) return E.bmHits(song, notes, settings.title != null ? settings.title : (E.titleOf ? E.titleOf('beat', pluginKey) : ''));
  if (part === 'beat' && E.KITS[pluginKey] && pl.drums) { const kit = E.kitLayout(pluginKey), bmf = E.bmLayout(E.titleOf ? E.titleOf('beat', 'beatmaker') : '').fold; return notes.map((n) => ({ t: n.t, d: n.d, v: n.v, p: n.lane < kit.keys.length ? kit.keys[n.lane] : pl.drums[bmf[n.lane] || 0] })); }
  if (part === 'beat') { const map = pl.drums || E.PLUGINS.gm.drums; let fold = null; const lane = (li) => (li < 8 ? li : (fold = fold || E.bmLayout(E.titleOf ? E.titleOf('beat', 'beatmaker') : '').fold)[li]); return notes.map((n) => ({ t: n.t, d: n.d, v: n.v, p: map[lane(n.lane)] })); }
  if (!pl.family) return notes.map((n) => ({ t: n.t, d: n.d, v: n.v, p: n.p }));
  const mode = pl.noPlayer ? 'instrument' : (settings.mode || 'player');
  const lo = pl.play[0] + oct, hi = pl.play[1] + oct;
  if (mode === 'instrument') {
    const ilo = pl.inst ? pl.inst[0] + oct : lo, ihi = pl.inst ? pl.inst[1] + oct : hi; // a bass in Instrument mode has its own, lower range
    const played = foldInto(notes.map((n) => ({ t: n.t, d: n.d, v: n.v, p: n.p })), ilo, Math.min(ihi, ilo + 36));
    if (pl.hold) { // technique keys that work while held: finger in quiet sections, slap where it lifts; a single line stays fingered
      const BTh = E.barTicks(song), HOLD = { chorus: 'slap', drop: 'slap', outro: 'slap' }, single = part === 'melody' || part === 'answer'; let b0 = 0; const hs = [];
      for (const s of song.sections) { const k = single ? 'finger' : (HOLD[s.type] || 'finger'); const t = Math.max(0, b0 * BTh - 30); hs.push({ t, d: (b0 + s.bars) * BTh - 90 - t, p: pl.hold[k], v: 100 }); b0 += s.bars; }
      return hs.concat(played).sort((x, y) => x.t - y.t);
    }
    if (!pl.ks) return played;
    // the plugin's key switches per section: half muted and tight in verses, open in choruses, muted in a break; a melody stays open
    const BT = E.barTicks(song), ks = pl.ks, single = part === 'melody' || part === 'answer';
    const ART = { intro: 'half', verse: 'half', prechorus: 'half', build: 'half', chorus: 'open', drop: 'open', break: 'muted', outro: 'open' };
    const sw = [{ t: 0, d: 30, p: ks.style, v: 100 }]; let cur = null, b0 = 0;
    for (const s of song.sections) { const a = single ? 'open' : (s.type === 'fill' ? cur : (ART[s.type] || 'open')); if (a && a !== cur) { sw.push({ t: Math.max(0, b0 * BT - 30), d: 30, p: ks[a], v: 100 }); cur = a; } b0 += s.bars; }
    return sw.concat(played).sort((x, y) => x.t - y.t);
  }
  // player mode: the plugin plays its own phrases. we send chord notes per bar plus one held phrase key per stretch
  const BT = E.barTicks(song), total = E.totalBars(song);
  const R = E.makeRenderer(song);
  const roles = Object.assign({}, pl.roles, (settings.roles || {})[pluginKey] || {});
  const out = [];
  let held = null; // { key, t, v }
  const release = (t) => { if (held) { out.push({ t: held.t, d: Math.max(30, t - held.t - 5), p: held.key + oct, v: held.v }); held = null; } };
  const sounds = new Array(total).fill(false); // the bars where the part really plays, after the arrangement had its say
  notes.forEach((n) => { for (let b = Math.max(0, Math.floor(n.t / BT)); b <= Math.min(total - 1, Math.floor((n.t + Math.max(1, n.d) - 1) / BT)); b++) sounds[b] = true; });
  for (let b = 0; b < total; b++) {
    const at = E.sectionAt(song, b); const type = at.s.type;
    const choice = at.s.play ? at.s.play[part] : undefined; // same rule as renderBar: your choice per section, then own material, then the type
    const active = song.parts[part].mode !== 'off' && choice !== false && (choice === true || E.ownOf(song, at.s, part) || E.partActive(song, part, type, at.inBar, at.s.bars));
    const res = R.res(at.i);
    const chords = res.chords && !E.isEmpty('chords', res.chords) ? res.chords : res.ctxChords;
    const c = chords && chords.bars[at.inBar % song.L];
    const t0 = b * BT;
    if (b === total - 1) {
      release(t0);
      if (roles.end != null && c) { out.push({ t: t0, d: BT, p: roles.end + oct, v: 100 }); (pl.family === 'bass' ? [lo + c.root] : E.voice(c, null, lo, lo + 14)).forEach((p) => out.push({ t: t0, d: BT, p, v: 96 })); }
      continue;
    }
    if (!active || !c || !sounds[b]) { release(t0); continue; }
    let key = roles[type];
    if (key == null) key = { prechorus: roles.build, drop: roles.chorus, fill: roles.fill != null ? roles.fill : roles.build }[type];
    if (key == null) key = roles.verse;
    if (roles.fill != null && at.inBar === at.s.bars - 1 && song.sections[at.i + 1] && song.sections[at.i + 1].type !== type) key = roles.fill;
    const vel = clamp(Math.round(70 + E.TYPES[type].energy * 45), 40, 120);
    if (!held || held.key !== key || at.inBar === 0) { release(t0); held = { key, t: t0, v: vel }; }
    const notesC = pl.family === 'bass' ? [lo + c.root] : E.voice(c, null, lo, lo + 14);
    notesC.forEach((p) => out.push({ t: t0, d: BT - 5, p, v: vel }));
  }
  release(total * BT);
  return out;
};

/* ---------- MIDI write ---------- */
function vlq(n) { const b = [n & 0x7f]; n >>= 7; while (n) { b.unshift((n & 0x7f) | 0x80); n >>= 7; } return b; }
function str(s) { const o = []; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o.push(c < 128 ? c : 63); } return o; }
E.COPYRIGHT = '\u00a9 ' + new Date().getFullYear() + ' Divine Monday';
E.COPYRIGHT_MIDI = 'Copyright ' + new Date().getFullYear() + ' Divine Monday';
// one key, one note at a time: when a note starts again before the same note ended, the first one ends just before it
// (a DAW pairs every note on with a note off, and a doubled note would cut the wrong one short); the same note twice at once plays once, the louder
const oneAtATime = (notes) => { const out = notes.filter(Boolean).map((n) => Object.assign({}, n)).sort((a, b) => a.t - b.t || b.v - a.v), last = {}, keep = [];
  for (const n of out) { const k = Math.round(n.p) + (n.ks ? 1000 : 0), pv = last[k];
    if (pv && Math.round(n.t) <= Math.round(pv.t)) continue;
    if (pv && Math.round(pv.t) + Math.max(1, Math.round(pv.d)) > Math.round(n.t)) pv.d = Math.max(1, Math.round(n.t) - Math.round(pv.t) - 1);
    last[k] = n; keep.push(n); }
  return keep; };
E.writeMidi = function (tracks, meta) {
  // tracks: [{name, channel, notes:[{t,d,p,v}], markers?:[{t,text}]}]
  const PPQ = E.PPQ;
  const chunks = [];
  const hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length + 1, (PPQ >> 8) & 255, PPQ & 255];
  // conductor track
  const ev0 = [];
  const tempo = Math.round(60000000 / meta.bpm);
  const m = E.METERS[meta.meter] || E.METERS['4/4'];
  const den = { 4: 2, 8: 3 }[m.den];
  const cev = [{ t: 0, b: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] }, { t: 0, b: [0xff, 0x58, 4, m.num, den, m.den === 8 ? 12 : 24, 8] }];
  if (meta.title) cev.unshift({ t: 0, b: [0xff, 0x03].concat(vlq(str(meta.title).length), str(meta.title)) });
  const cr = str(meta.copyright || E.COPYRIGHT_MIDI); cev.unshift({ t: 0, b: [0xff, 0x02].concat(vlq(cr.length), cr) });
  (meta.markers || []).forEach((mk) => { const s = str(mk.text); cev.push({ t: mk.t, b: [0xff, 0x06].concat(vlq(s.length), s) }); });
  chunks.push(trackBytes(cev));
  for (const tr of tracks) {
    const ev = [];
    const nm = str(tr.name || 'Track');
    ev.push({ t: 0, b: [0xff, 0x03].concat(vlq(nm.length), nm) });
    const ch = (tr.channel || 0) & 15;
    for (const c of tr.cc || (tr.notes && tr.notes.cc) || []) ev.push({ t: Math.max(0, Math.round(c.t)), b: [0xb0 | ch, c.c & 127, clamp(Math.round(c.v), 0, 127)], o: 0 }); // controllers, for the orchestra: articulation and dynamics
    for (const n of oneAtATime(tr.notes)) {
      const p = clamp(Math.round(n.p), 0, 127), v = clamp(Math.round(n.v), 1, 127), t = Math.max(0, Math.round(n.t)), d = Math.max(1, Math.round(n.d));
      ev.push({ t, b: [0x90 | ch, p, v], o: 1 });
      ev.push({ t: t + d, b: [0x80 | ch, p, 0], o: 0 });
    }
    chunks.push(trackBytes(ev));
  }
  let len = hdr.length; chunks.forEach((c) => len += c.length);
  const out = new Uint8Array(len); out.set(hdr, 0); let o = hdr.length; chunks.forEach((c) => { out.set(c, o); o += c.length; });
  return out;
};
// Beat file, only the beat: one track (MIDI type 0) with tempo, meter and the drum notes, no song markers. Chosen once, kept in the browser.
E.beatOnly = () => { try { return localStorage.getItem('dm_beat_only') === '1'; } catch (e) { return false; } };
(function () { const full = E.writeMidi;
  E.writeMidi = function (tracks, meta) {
    if (!(tracks.length === 1 && ((tracks[0].channel || 0) & 15) === 9 && E.beatOnly())) return full(tracks, meta);
    const PPQ = E.PPQ, tempo = Math.round(60000000 / meta.bpm), m = E.METERS[meta.meter] || E.METERS['4/4'], den = { 4: 2, 8: 3 }[m.den], tr = tracks[0], nm = str(tr.name || 'Beat');
    const ev = [{ t: 0, b: [0xff, 0x03].concat(vlq(nm.length), nm) }, { t: 0, b: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] }, { t: 0, b: [0xff, 0x58, 4, m.num, den, m.den === 8 ? 12 : 24, 8] }];
    for (const n of oneAtATime(tr.notes)) { const p = clamp(Math.round(n.p), 0, 127), v = clamp(Math.round(n.v), 1, 127), t = Math.max(0, Math.round(n.t)), d = Math.max(1, Math.round(n.d)); ev.push({ t, b: [0x99, p, v], o: 1 }); ev.push({ t: t + d, b: [0x89, p, 0], o: 0 }); }
    const c = trackBytes(ev), hdr = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 255, PPQ & 255], out = new Uint8Array(hdr.length + c.length); out.set(hdr, 0); out.set(c, hdr.length); return out; }; })();
// the choice sits next to the beat's plugin picker, in every app that has one
(function () { if (typeof document === 'undefined') return;
  const add = () => { for (const s of document.querySelectorAll('select[aria-label^="Beat "]')) { if (s.dataset.bo) continue; s.dataset.bo = '1';
    const l = document.createElement('label'); l.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin:6px 0 0 8px;font-size:12px;white-space:nowrap;cursor:pointer'; l.title = 'One MIDI track with only the drum notes, no song markers';
    const c = document.createElement('input'); c.type = 'checkbox'; c.dataset.bo = '1'; c.checked = E.beatOnly();
    c.onchange = () => { try { localStorage.setItem('dm_beat_only', c.checked ? '1' : '0'); } catch (e) {} document.querySelectorAll('input[data-bo]').forEach((o) => { o.checked = c.checked; }); };
    l.append(c, document.createTextNode('Beat file: only the beat')); s.insertAdjacentElement('afterend', l); } };
  const go = () => { add(); new MutationObserver(add).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); })();
function trackBytes(ev) {
  ev.sort((a, b) => a.t - b.t || ((a.o == null ? -1 : a.o) - (b.o == null ? -1 : b.o)));
  const body = []; let last = 0;
  for (const e of ev) { const dt = e.t - last; last = e.t; const v = vlq(dt); for (const x of v) body.push(x); for (const x of e.b) body.push(x); }
  body.push(0, 0xff, 0x2f, 0);
  const L = body.length; const out = new Uint8Array(8 + L);
  out.set([0x4d, 0x54, 0x72, 0x6b, (L >>> 24) & 255, (L >>> 16) & 255, (L >>> 8) & 255, L & 255], 0);
  out.set(body, 8); return out;
}

/* ---------- MIDI read ---------- */
E.parseMidi = function (buf) {
  const d = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let p = 0;
  const rd = (n) => { let v = 0; for (let i = 0; i < n; i++) v = (v << 8) | d[p++]; return v >>> 0; };
  const rv = () => { let v = 0, b; do { b = d[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < d.length); return v; };
  if (rd(4) !== 0x4d546864) throw new Error('This is not a MIDI file.');
  const hl = rd(4), fmt = rd(2), nt = rd(2), div = rd(2); p += hl - 6;
  if (div & 0x8000) throw new Error('This MIDI uses SMPTE timing, which is not supported.');
  const tracks = []; let bpm = null, meter = null; const markers = [];
  for (let t = 0; t < nt && p < d.length; t++) {
    if (rd(4) !== 0x4d54726b) break;
    const len = rd(4), end = p + len; let tick = 0, rs = 0; const on = {}; const notes = []; let name = '';
    while (p < end) {
      tick += rv();
      let st = d[p];
      if (st & 0x80) { p++; if (st < 0xf0) rs = st; } else st = rs;
      if (st === 0xff) { const ty = d[p++]; const l = rv(); const data = d.slice(p, p + l); p += l;
        if (ty === 0x51 && bpm == null) bpm = 60000000 / ((data[0] << 16) | (data[1] << 8) | data[2]);
        else if (ty === 0x58 && !meter) meter = data[0] + '/' + Math.pow(2, data[1]);
        else if (ty === 0x03 && !name) name = String.fromCharCode.apply(null, data);
        else if (ty === 0x06) markers.push({ t: tick, text: String.fromCharCode.apply(null, data) });
        continue; }
      if (st === 0xf0 || st === 0xf7) { const l = rv(); p += l; continue; }
      const ty = st & 0xf0, ch = st & 15;
      if (ty === 0x90 || ty === 0x80) { const n = d[p++], v = d[p++]; const k = ch * 128 + n;
        if (ty === 0x90 && v > 0) { (on[k] = on[k] || []).push({ t: tick, v }); }
        else if (on[k] && on[k].length) { const s = on[k].shift(); notes.push({ t: s.t, d: Math.max(1, tick - s.t), p: n, v: s.v, ch }); } }
      else if (ty === 0xc0 || ty === 0xd0) p += 1; else p += 2;
    }
    for (const k in on) for (const s of on[k]) notes.push({ t: s.t, d: div / 4, p: k % 128, v: s.v, ch: Math.floor(k / 128) });
    p = end;
    tracks.push({ name, notes: notes.map((n) => Object.assign(n, { t: n.t * E.PPQ / div, d: n.d * E.PPQ / div })) });
  }
  return { fmt, tracks, bpm, meter, markers };
};
// classify a set of notes into a part
E.classify = function (notes) {
  if (!notes.length) return null;
  const drumCh = notes.filter((n) => n.ch === 9).length / notes.length;
  if (drumCh > 0.5) return 'beat';
  const ps = notes.map((n) => n.p); const avg = ps.reduce((a, b) => a + b, 0) / ps.length;
  // polyphony: share of notes that start together with another note
  const byT = {}; notes.forEach((n) => { const k = Math.round(n.t / 30); byT[k] = (byT[k] || 0) + 1; });
  const poly = notes.filter((n) => byT[Math.round(n.t / 30)] >= 3).length / notes.length;
  const drumish = notes.every((n) => n.p >= 35 && n.p <= 59) && new Set(ps).size <= 10 && notes.filter((n) => [36, 38, 42, 46, 40, 37, 39].includes(n.p)).length / notes.length > 0.6 && notes.reduce((a, n) => a + n.d, 0) / notes.length < 200;
  if (drumish) return 'beat';
  if (poly > 0.5) return 'chords';
  if (avg < 52) return 'bass';
  return 'melody';
};
// convert notes (ticks) to loop material for a part
E.notesToMat = function (song, part, notes, opts) {
  opts = opts || {};
  const N = E.meter(song).steps, L = song.L, span = L * N;
  const offset = opts.offsetBars ? opts.offsetBars * N : 0;
  if (part === 'beat') {
    const map = opts.drumMap || {};
    const m = E.emptyMat('beat', song);
    const gmLane = (p) => { if (map[p] != null) return map[p]; if (p === 35 || p === 36) return p === 35 ? K2 : K; if (p === 38 || p === 40) return SN; if (p === 39) return CP; if (p === 42 || p === 44) return HH; if (p === 46) return OH; if (p === 49 || p === 57 || p === 51) return CR; return PC; };
    // fold the first bars into one core bar, strongest hit wins
    for (const n of notes) { const s = Math.round(n.t / E.STEP); if (s < offset || s >= offset + span) continue; const st = (s - offset) % N; const ln = gmLane(n.p); m.lanes[ln][st] = Math.max(m.lanes[ln][st], n.v); }
    return m;
  }
  if (part === 'chords') {
    const m = E.emptyMat('chords', song);
    for (let b = 0; b < L; b++) {
      const t0 = (offset + b * N) * E.STEP, t1 = t0 + N * E.STEP;
      const ns = notes.filter((n) => n.t < t1 && n.t + n.d > t0).map((n) => ({ s: Math.max(0, Math.round((n.t - t0) / E.STEP)), d: Math.max(1, Math.round((Math.min(n.t + n.d, t1) - Math.max(n.t, t0)) / E.STEP)), p: n.p }));
      m.bars[b] = E.chordFromNotes(ns, song);
    }
    return m;
  }
  const m = { notes: [] };
  for (const n of notes) { const s = Math.round(n.t / E.STEP) - offset; if (s < 0 || s >= span) continue; m.notes.push({ s, d: clamp(Math.round(n.d / E.STEP), 1, span - s), p: n.p, v: n.v || 96 }); }
  m.notes = dedupeMono(m.notes);
  return m;
};
E.chordFromNotes = function (ns, song) {
  if (!ns.length) return null;
  const w = new Array(12).fill(0); let lowest = 999, lowPc = 0;
  ns.forEach((n) => { const pc = ((n.p % 12) + 12) % 12; w[pc] += n.d; if (n.p < lowest) { lowest = n.p; lowPc = pc; } });
  let best = null, bs = -1e9;
  for (let r = 0; r < 12; r++) for (const q of ['M', 'm', '7', 'm7', 'M7', 'dim', 'sus2', 'sus4']) {
    const iv = Q[q].iv.map((x) => (x + r) % 12);
    let s = 0; for (let pc = 0; pc < 12; pc++) s += iv.includes(pc) ? w[pc] : -w[pc] * 0.8;
    s -= iv.length * 0.15; if (r === lowPc) s += 0.6; if (q === 'M' || q === 'm') s += 0.3;
    if (s > bs) { bs = s; best = { root: r, q }; }
  }
  const d = song ? E.degreeOf(song.key, best.root) : -1; best.deg = d;
  return best;
};

/* ---------- WAV analysis ---------- */
// minimal FFT
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j]; const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } }
}
E.analyzeAudio = function (x, sr, kind, hintBpm) {
  // x: Float32Array mono
  const FS = 1024, HOP = 512;
  const nF = Math.max(0, Math.floor((x.length - FS) / HOP));
  const win = new Float32Array(FS); for (let i = 0; i < FS; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FS);
  const re = new Float32Array(FS), im = new Float32Array(FS);
  const bin = sr / FS;
  const bands = { low: [], mid: [], high: [] }, flux = [], chroma = [];
  let prevMag = new Float32Array(FS / 2);
  for (let f = 0; f < nF; f++) {
    const o = f * HOP;
    for (let i = 0; i < FS; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; }
    fft(re, im);
    let lo = 0, mi = 0, hi = 0, fl = 0; const ch = new Float32Array(12);
    for (let k = 1; k < FS / 2; k++) {
      const mag = Math.hypot(re[k], im[k]); const fr = k * bin;
      if (fr < 150) lo += mag; else if (fr < 2500) mi += mag; else if (fr > 5000) hi += mag;
      const df = mag - prevMag[k]; if (df > 0) fl += df; prevMag[k] = mag;
      if (fr > 55 && fr < 2000) { const midi = 69 + 12 * Math.log2(fr / 440); ch[((Math.round(midi) % 12) + 12) % 12] += mag * mag; }
    }
    bands.low.push(lo); bands.mid.push(mi); bands.high.push(hi); flux.push(fl); chroma.push(ch);
  }
  const fps = sr / HOP;
  // onset detection
  const thr = (arr, i, w) => { let s = 0, c = 0; for (let j = Math.max(0, i - w); j < Math.min(arr.length, i + w); j++) { s += arr[j]; c++; } return s / (c || 1); };
  const onsets = [];
  const en = bands.low.map((v, i) => v + bands.mid[i] + bands.high[i]);
  const gap = kind === 'beat' ? 0.06 : 0.1;
  for (let i = 1; i < flux.length - 1; i++) {
    if (!(flux[i] > flux[i - 1] && flux[i] >= flux[i + 1] && flux[i] > thr(flux, i, 8) * 1.5)) continue;
    if (onsets.length && i - onsets[onsets.length - 1] <= fps * gap) continue;
    if (kind !== 'beat' && !(en[Math.min(i + 1, en.length - 1)] > 1.25 * (en[Math.max(0, i - 3)] || 0) + 1e-6)) continue;
    onsets.push(i);
  }
  // tempo from onset autocorrelation
  let bpm = hintBpm || 0;
  if (!bpm) {
    let best = 0, bl = 0;
    for (let b = 70; b <= 180; b += 0.5) { const lag = fps * 60 / b; let s = 0; for (let i = 0; i + lag < flux.length; i++) { const j = i + lag, j0 = Math.floor(j), fr = j - j0; s += flux[i] * (flux[j0] * (1 - fr) + (flux[j0 + 1] || 0) * fr); } if (s > best) { best = s; bl = b; } }
    bpm = Math.round(bl);
  }
  const stepSec = 60 / bpm / 4;
  // grid offset: align to the strongest onset near the start
  const first = onsets.length ? onsets[0] / fps : 0;
  const notes = [];
  if (kind === 'beat') {
    const maxL = Math.max(...bands.low, 1), maxH = Math.max(...bands.high, 1), maxM = Math.max(...bands.mid, 1);
    for (const i of onsets) {
      const j = Math.min(i + 1, bands.low.length - 1);
      const lo = Math.max(bands.low[i], bands.low[j]) / maxL, mi = Math.max(bands.mid[i], bands.mid[j]) / maxM, hi = Math.max(bands.high[i], bands.high[j]) / maxH;
      const loRise = (bands.low[j] - (bands.low[i - 2] || 0)) / maxL;
      const hiRise = (bands.high[i] - (bands.high[i - 2] || 0)) / maxH;
      const t = (i / fps - first);
      const vel = clamp(Math.round(50 + 70 * Math.max(lo, mi, hi)), 30, 127);
      const start = Math.max(0, Math.round(t / stepSec)) * E.STEP;
      if (lo > 0.45 && loRise > 0.18) notes.push({ t: start, d: E.STEP, p: 36, v: vel });
      if (mi > 0.45 && hi > 0.3 && lo < 0.7) notes.push({ t: start, d: E.STEP, p: 38, v: vel });
      else if (hi > 0.25 && hiRise > 0.15 && lo < 0.35) notes.push({ t: start, d: E.STEP, p: 42, v: clamp(vel - 15, 30, 110) });
    }
  } else if (kind === 'chords') {
    const fpb = Math.round(stepSec * 16 * fps);
    for (let b = 0; b * fpb < chroma.length; b++) {
      const w = new Array(12).fill(0);
      for (let i = b * fpb; i < Math.min(chroma.length, (b + 1) * fpb); i++) for (let k = 0; k < 12; k++) w[k] += chroma[i][k];
      const mx = Math.max(...w) || 1; const ns = [];
      w.forEach((v, k) => { if (v / mx > 0.45) ns.push({ s: 0, d: 16 * (v / mx), p: 60 + k }); });
      const c = E.chordFromNotes(ns, null);
      if (c) E.voice(c, null, 52, 72).forEach((p) => notes.push({ t: b * 16 * E.STEP, d: 16 * E.STEP - 20, p, v: 80 }));
    }
  } else { // monophonic pitch per onset segment
    for (let k = 0; k < onsets.length; k++) {
      const a = onsets[k] * HOP, bnd = (k + 1 < onsets.length ? onsets[k + 1] : nF) * HOP;
      const seg = x.subarray(a + Math.round(0.02 * sr), Math.min(bnd, a + Math.round(0.25 * sr)));
      const f0 = yin(seg, sr, kind === 'bass' ? 35 : 80, kind === 'bass' ? 400 : 1200);
      if (!f0) continue;
      const p = Math.round(69 + 12 * Math.log2(f0 / 440));
      const t = onsets[k] / fps - first;
      const start = Math.max(0, Math.round(t / stepSec)) * E.STEP;
      const dur = Math.max(1, Math.round((bnd - a) / sr / stepSec)) * E.STEP;
      notes.push({ t: start, d: dur, p, v: 96 });
    }
  }
  return { bpm, notes };
};
function yin(x, sr, fmin, fmax) {
  const tauMax = Math.floor(sr / fmin), tauMin = Math.max(2, Math.floor(sr / fmax));
  const W = Math.min(x.length - tauMax - 1, 2048);
  if (W < 256) return 0;
  let e = 0; for (let i = 0; i < W; i++) e += x[i] * x[i]; if (e / W < 1e-5) return 0;
  const dd = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1; tau++) { let s = 0; for (let i = 0; i < W; i++) { const df = x[i] - x[i + tau]; s += df * df; } dd[tau] = s; }
  const cm = new Float32Array(tauMax + 2); cm[0] = 1; let run = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) { run += dd[tau]; cm[tau] = run ? dd[tau] * tau / run : 1; }
  let tau = 0;
  for (let t = tauMin; t <= tauMax; t++) if (cm[t] < 0.15) { while (t + 1 <= tauMax && cm[t + 1] < cm[t]) t++; tau = t; break; }
  if (!tau) return 0;
  const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1]; const den = a + c - 2 * b;
  const off = den ? 0.5 * (a - c) / den : 0;
  return sr / (tau + off);
}

/* ---------- the living orchestra: the voices listen to each other ----------
   no faders: the life is in the notes. One voice asks a short question, another answers in the silence after it, upside down;
   a third holds and lets a note hang over the chord change before it sighs down a step (a suspension); the celli walk against
   the violins; every repeat changes one small thing; the strings rest while the lead sings, and fall silent before a big return.
   o: { bars, barTicks, ppq, beats, chordAt(b) -> pitch classes, bassAt(b) -> pitch class, texAt(b) -> soft|verse|answer|contrast|build|full|break|outro,
        energyAt(b) -> 0..1, tonic, minor, motif: { degrees, rhythm (beats) } or null, ids, ranges: { id: [lo, hi] }, seed, leadAt(b) -> true while the lead sings (optional) }
   returns { id: { notes: [{ t, dur, m, v, art }], dyn: [{ t, v }] } }, art is long, short, pizz or trem; dyn is one calm CC1 value per part */
E.orchestra = function (o) {
  const P = o.ppq, BT = o.barTicks, NB = o.beats || 4, NBARS = o.bars, seed = o.seed || 1, R = rng(hash(seed, 'orchestra'));
  const sc = (o.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => (x + (o.tonic || 0)) % 12);
  const pcOf = (p) => ((p % 12) + 12) % 12, out = {}; o.ids.forEach((id) => { if (o.ranges[id]) out[id] = { notes: [], dyn: [] }; });
  const has = (id) => !!(id && out[id]), rg = (id) => o.ranges[id];
  const CH = []; let lastC = [0, 2, 4].map((d) => sc[d]);
  for (let b = 0; b < NBARS; b++) { const c = o.chordAt(b); if (c && c.length) lastC = c; CH[b] = lastC; }
  const chord = (b) => CH[Math.max(0, Math.min(NBARS - 1, b))] || lastC, live = (b) => { const c = o.chordAt(b); return !!(c && c.length); };
  const push = (id, t, dur, m, v, art) => { const b = Math.floor(t / BT); if (!has(id) || m == null || b >= NBARS || !live(b)) return;
    out[id].notes.push({ t: Math.round(t), dur: Math.max(40, Math.round(Math.min(dur, NBARS * BT - t))), m, v: clamp(Math.round(v), 20, 118), art: art || 'long' }); };
  const scaleIn = (id) => { const [lo, hi] = rg(id), s = []; for (let p = lo; p <= hi; p++) if (sc.includes(pcOf(p))) s.push(p); return s; };
  const step = (id, m, n) => { const s = scaleIn(id); let i = s.indexOf(m); if (i < 0) { i = 0; s.forEach((x, j) => { if (Math.abs(x - m) < Math.abs(s[i] - m)) i = j; }); } return s[Math.max(0, Math.min(s.length - 1, i + n))]; };
  const tones = (id, b) => { const [lo, hi] = rg(id), c = chord(b), r = []; for (let p = lo; p <= hi; p++) if (c.includes(pcOf(p))) r.push(p); return r; };
  const nearest = (id, b, prev, avoid) => { const c = tones(id, b); if (!c.length) return prev; if (prev == null) return c[c.length >> 1];
    const cost = (x) => Math.abs(x - prev) + (avoid && (x - prev) * avoid > 0 ? 3 : 0); return c.slice().sort((x, y) => cost(x) - cost(y) || x - y)[0]; };
  const rootAt = (b) => { const bp = o.bassAt(b); return bp != null ? bp : chord(b)[0]; };

  // question cells: rhythm in beats, contour in steps of the scale; the record's own motif becomes the first one
  const CELLS = [[[1.5, 0.5, 1, 1, 2], [0, 1, 2, 1, 0]], [[1, 1, 0.5, 0.5, 1, 2], [0, -1, 0, 1, 2, 1]], [[2, 1, 1, 2], [0, 2, 1, 0]],
    [[0.5, 0.5, 1, 2, 1, 1], [0, 1, 2, 3, 2, 1]], [[1, 0.5, 0.5, 2, 2], [0, 1, 0, -1, 0]]];
  const mo = o.motif && o.motif.degrees && o.motif.degrees.length >= 3 ? o.motif : null;
  if (mo) { const rh = [], ct = []; let sum = 0;
    for (let i = 0; i < mo.degrees.length && i < 6 && sum < 6; i++) { const d = clamp(Math.round((mo.rhythm[i] || 1) * 2) / 2, 0.5, 2); rh.push(d); ct.push(mo.degrees[i] - mo.degrees[0]); sum += d; }
    if (rh.length >= 3) CELLS[0] = [rh, ct]; }
  const vary = (cell, k) => { let rh = cell[0].slice(), ct = cell[1].slice(); const r = rng(hash(seed, 'vary' + k)), kind = Math.floor(r() * 4);
    if (kind === 0) rh = rh.slice(0, -1).reverse().concat(rh.slice(-1));                       // the rhythm backwards, the landing kept
    else if (kind === 1) { const i = 1 + Math.floor(r() * (ct.length - 1)); ct[i] += r() < 0.5 ? -1 : 1; } // a neighbour tone
    else if (kind === 2) { rh = [0.5].concat(rh); ct = [null].concat(ct); rh[rh.length - 1] = Math.max(0.5, rh[rh.length - 1] - 0.5); } // starts later
    else { let i = 0; ct.forEach((c, j) => { if (c > ct[i]) i = j; }); ct[i] += 1; }             // the peak reaches higher
    return [rh, ct]; };
  const phrase = (id, start, cell, k, anchor, base, invert, thin) => { if (!has(id)) return anchor;
    const [rh, ct] = vary(cell, k), n = rh.length, peak = Math.max(...ct.filter((c) => c != null)); let t = start, m = anchor;
    for (let i = 0; i < n; i++) { const d = rh[i], c = ct[i]; if (c == null || (thin && d < 1)) { t += d * P; continue; }
      m = step(id, anchor, invert ? -c : c); if (i === n - 1) m = nearest(id, Math.floor(t / BT), m);
      const arc = Math.sin(Math.PI * (i + 0.5) / n);
      push(id, t, d * P * (d < 2 ? 0.92 : 0.98), m, base - 6 + arc * 14 + (c === peak ? 5 : 0) - (i === n - 1 ? 6 : 0) + (R() * 6 - 3), 'long'); t += d * P; }
    return m; };
  // a held voice: it keeps a shared tone, takes the nearest tone of a new chord, moves against another voice, and lets a note hang
  const lastDir = (id, b) => { if (!has(id)) return 0; const ns = out[id].notes.filter((n) => n.t >= (b - 1) * BT && n.t < (b + 1) * BT); return ns.length > 1 ? ns[ns.length - 1].m - ns[0].m : 0; };
  const hold = (id, b0, b1, base, prev, against, art) => { if (!has(id)) return prev; let m = prev;
    for (let b = b0; b < b1; b++) { const nw = chord(b), t = b * BT;
      if (m != null && b > b0 && !nw.includes(pcOf(m)) && nw.some((x) => [1, 2].includes(pcOf(m - x))) && R() < 0.8) {
        let res = step(id, m, -1); if (!nw.includes(pcOf(res))) res = nearest(id, b, res); const h = Math.floor(NB / 2) * P;
        push(id, t, h, m, base + 8, art); push(id, t + h, BT - h, res, base - 4, art); m = res; continue; }   // leans in, sighs out
      if (m != null && b > b0 && nw.includes(pcOf(m)) && R() < 0.55) { push(id, t, R() < 0.4 ? BT - P : BT, m, base - 2, art); continue; }
      const d = against && b > b0 ? (lastDir(against, b) < 0 ? 1 : -1) : 0;
      m = nearest(id, b, m, d ? -d : 0); push(id, t, BT - 20, m, base + (R() * 6 - 3), art); }
    return m; };
  // the celli walk: the root, then a step against the violins or a fifth that leads on
  const walk = (b0, b1, base, prev, upper) => { const id = 'vc'; if (!has(id)) return prev; let m = prev; const [lo, hi] = rg(id), h = Math.floor(NB / 2) * P;
    for (let b = b0; b < b1; b++) { const root = rootAt(b), nxt = rootAt(b + 1); const cand = []; for (let p = lo; p <= hi; p++) if (pcOf(p) === root) cand.push(p);
      if (!cand.length) continue; const r = cand.sort((x, y) => Math.abs(x - (m == null ? (lo + hi) / 2 : m)) - Math.abs(y - (m == null ? (lo + hi) / 2 : m)))[0];
      push(id, b * BT, h - 30, r, base + 4 + (R() * 6 - 3)); const up = upper ? lastDir(upper, b) : 0;
      if (R() < 0.5) { const tg = []; for (let x = r - 2; x <= r + 2; x++) if (x !== r && sc.includes(pcOf(x)) && pcOf(x) !== nxt && x >= lo && x <= hi) tg.push(x);
        tg.sort((x, y) => ((x - r) * up <= 0 ? 0 : 1) - ((y - r) * up <= 0 ? 0 : 1) || Math.abs(x - r) - Math.abs(y - r));
        push(id, b * BT + h, BT - h - 30, tg.length ? tg[0] : r, base - 2 + (R() * 6 - 3)); }
      else { const f = r + 7 <= hi ? r + 7 : r - 5; push(id, b * BT + h, P - 20, f, base - 4); if (h + P < BT) push(id, b * BT + h + P, BT - h - P - 20, step(id, f, up > 0 ? -1 : 1), base - 6); }
      m = r; }
    return m; };
  const roots = (id, b0, b1, base) => { if (!has(id)) return; const [lo, hi] = rg(id); for (let b = b0; b < b1; b++) { let p = lo; while (pcOf(p) !== rootAt(b) && p < lo + 12) p++; if (p + 12 <= hi && p < lo + 5) p += 12; push(id, b * BT, BT - 20, p, base); } };
  const eighths = (id, b0, b1, base, rise, pitch) => { if (!has(id)) return; for (let b = b0; b < b1; b++) { const m = pitch(b); for (let q = 0; q < NB * 2; q++) push(id, b * BT + q * P / 2, P / 2 - 40, m, base + rise(b, q) * (q % 2 ? 0.85 : 1), 'short'); } };

  const top = has('vln1') ? 'vln1' : 'vln2', second = has('vln1') && has('vln2') ? 'vln2' : null, mid = 'vla', low = 'vc', ANS = Math.round(NB * 1.5) * P;
  const last = {}; const nr = (id, b) => (last[id] != null ? last[id] : has(id) ? nearest(id, b, null) : null);
  const runs = []; for (let b = 0; b < NBARS; b++) { const X = o.texAt(b), r = runs[runs.length - 1]; if (r && r.X === X) r.z = b + 1; else runs.push({ X, a: b, z: b + 1 }); }
  const seen = {}; let k = 0;
  runs.forEach((run, ri) => { const X = run.X, occ = (seen[X] = (seen[X] || 0) + 1), L = run.z - run.a, nPh = Math.ceil(L / 4), e = clamp(o.energyAt(run.a), 0, 1), base = 40 + 40 * e;
    Object.keys(out).forEach((id) => out[id].dyn.push({ t: run.a * BT, v: clamp(Math.round(48 + 50 * e), 20, 127) }));   // one calm value per part, no fader rides
    for (let ph = 0, p0 = run.a; p0 < run.z; ph++, p0 += 4) { const p1 = Math.min(run.z, p0 + 4), rep = ph % 4; k++;
      let singing = false; if (o.leadAt) for (let b = p0; b < p1; b++) if (o.leadAt(b)) singing = true;
      if (X === 'soft') {
        last[low] = hold(low, p0, p1, base - 6 + Math.min(ph, 2) * 2, nr(low, p0));
        if (ph >= 1) last[mid] = hold(mid, p0, p1, base - 6, nr(mid, p0), low);
        if (ph >= 2 && ph === nPh - 1 && !singing) { last[top] = phrase(top, p0 * BT, CELLS[0], k, nearest(top, p0, last[top]), base, false, true);
          last[mid] = phrase(mid, p0 * BT + ANS, CELLS[0], k + 50, nearest(mid, p0 + 1, last[mid]), base - 4, true); }
        else if (ph >= 2) last[top] = hold(top, p0 + 2, p1, base - 8, nr(top, p0));
        if (ph % 2 === 0 && has('hn')) push('hn', p0 * BT, BT * 2 - 20, nearest('hn', p0, last.hn), base - 14), last.hn = nearest('hn', p0, last.hn);
      } else if (X === 'verse' || X === 'answer') {
        const swap = X === 'answer' || occ % 2 === 0, [caller, answerer, holder] = swap ? [top, mid, low] : [mid, low, top];
        const cell = CELLS[(swap ? [3, 0, 3, 4] : [1, 4, 1, 2])[rep]];
        roots('cb', p0, p1, base - 14);
        if (ph === 0 && occ === 1 && X === 'verse') { last[low] = phrase(low, p0 * BT, cell, k, nearest(low, p0, last[low]), base); last[low] = hold(low, p0 + 2, p1, base - 4, last[low]); continue; }
        if (singing) { [low, mid, top].forEach((id) => { last[id] = hold(id, p0, p1, base - 10, nr(id, p0)); }); continue; }
        last[caller] = phrase(caller, p0 * BT, cell, k, nearest(caller, p0, last[caller]), base);
        last[answerer] = phrase(answerer, p0 * BT + ANS, cell, k + 100, nearest(answerer, p0 + 1, last[answerer]), base - 4, true);
        if (rep % 2 === 1) last[holder] = hold(holder, p0, p1, base - 8, nr(holder, p0), caller);
        else if (holder !== low) last[holder] = hold(holder, p0 + 2, p1, base - 10, nr(holder, p0));
        else last[low] = walk(p0, p1, base - 8, last[low], null);
        if (second && rep % 2 === 1) last[second] = hold(second, p0, p1, base - 12, nr(second, p0), top);
      } else if (X === 'contrast') {
        if (ph % 2 === 1 && !singing) last[top] = phrase(top, p0 * BT, CELLS[2], k, nearest(top, p0, last[top]), base - 2);
        else last[top] = hold(top, p0, p1, base - 6, nr(top, p0), low, 'trem');
        last[mid] = hold(mid, p0, p1, base - 8, nr(mid, p0), top, 'trem'); if (second) last[second] = hold(second, p0, p1, base - 10, nr(second, p0), mid);
        last[low] = walk(p0, p1, base - 8, last[low], top); roots('cb', p0, p1, base - 12);
        if (has('hn')) { last.hn = nearest('hn', p0, last.hn); push('hn', p0 * BT, BT * 2 - 20, last.hn, base - 10); }
      } else if (X === 'build') {
        const grow = (b, q) => -10 + 22 * ((b - run.a) * NB * 2 + q) / Math.max(1, L * NB * 2);   // a crescendo written into every note
        eighths(low, p0, p1, base, grow, (b) => { last[low] = nearest(low, b, last[low] != null ? last[low] : rg(low)[0] + 5); return last[low]; });
        eighths(mid, p0, p1, base - 4, grow, (b) => { last[mid] = nearest(mid, b, nr(mid, b)); return last[mid]; });
        last[top] = hold(top, p0, p1, base - 4, nr(top, p0), low); if (second) last[second] = hold(second, p0, p1, base - 8, nr(second, p0), top);
        roots('cb', p0, p1, base - 8);
        if (p1 === run.z && has(top)) { let m = last[top]; const t = (p1 - 1) * BT + Math.floor(NB / 2) * P; for (let i = 0; i < 4; i++) { m = step(top, m, 1); push(top, t + i * P / 2, P / 2 - 20, m, base + 2 + i * 3); } last[top] = m; }
      } else if (X === 'full') {
        const cell = CELLS[[0, 2, 4, 0][rep]];
        last[low] = walk(p0, p1, base - 4, last[low], top); roots('cb', p0, p1, base - 8);
        last[top] = phrase(top, p0 * BT, cell, k, nearest(top, p0, last[top] != null ? last[top] : rg(top)[0] + 8), base - (singing ? 6 : 0), false, singing);
        last[mid] = phrase(mid, p0 * BT + ANS, cell, k + 200, nearest(mid, p0 + 1, nr(mid, p0)), base - 4, true);
        last[mid] = hold(mid, p0 + 3, p1, base - 6, last[mid]);
        if (second) last[second] = hold(second, p0, p1, base - 6, nr(second, p0), top);
        if (has('hn') && ph % 2 === 0) { last.hn = nearest('hn', p0, last.hn); push('hn', p0 * BT, BT * 2 - 20, last.hn, base - 8); }
        if (rep === 3 && p1 - p0 === 4 && has(top)) { let m = last[top]; const t = (p1 - 1) * BT + Math.floor(NB / 2) * P; for (let i = 0; i < 4; i++) { m = step(top, m, 1); push(top, t + i * P / 2, P / 2 - 20, m, base + 2 + i * 3); } last[top] = m; }
      } else if (X === 'break') {
        if (L >= 8) { const half = run.a + Math.floor(L / 2), quiet = run.z - 2;   // half almost silent, then a breath in, then two bars of silence
          if (p1 <= half) { if (p1 === half || p1 + 4 > half) last[mid] = hold(mid, p0, p1, base, nr(mid, p0)); }
          else { last[top] = hold(top, p0, Math.min(p1, quiet), base, nr(top, p0)); last[low] = hold(low, Math.min(p0 + 2, quiet), Math.min(p1, quiet), base - 4, nr(low, p0));
            if (p1 >= quiet) last[mid] = hold(mid, Math.max(p0, quiet - 2), Math.min(p1, quiet), base, nr(mid, p0)); } }
        else { last[top] = hold(top, p0, p1, base - 6, nr(top, p0)); last[mid] = hold(mid, p0, p1, base - 6, nr(mid, p0)); last[low] = hold(low, p0 + 2, p1, base - 8, nr(low, p0)); }
      } else { // outro: thinner and thinner, the celli take it home
        if (ph < nPh - 1) { last[mid] = hold(mid, p0, p1, base, nr(mid, p0)); last[low] = hold(low, p0, p1, base - 2, nr(low, p0)); roots('cb', p0, p1, base - 12);
          if (ph === 0) last[top] = phrase(top, p0 * BT, CELLS[2], k, nearest(top, p0, last[top]), base - 4); }
        else { last[low] = hold(low, p0, p1 - 1, base - 6, nr(low, p0));
          if (has(low) && ri === runs.length - 1) { const [lo] = rg(low); let p = lo; while (pcOf(p) !== (o.tonic || 0) % 12) p++; push(low, (p1 - 1) * BT, BT - 60, p, base - 10); }
          else last[low] = hold(low, p1 - 1, p1, base - 8, last[low]); }
      }
    } });

  // nobody climbs over the voice above at the same moment; held notes of the same pitch tie over the bar line
  [['vln2', 'vln1'], ['vla', 'vln2'], ['vc', 'vla']].forEach(([id, up]) => { if (!has(id) || !has(up) || (id === 'vla' && up === 'vln2' && second == null && top !== 'vln2')) return;
    out[id].notes.forEach((n) => { const u = out[up].notes.find((x) => x.t <= n.t && n.t < x.t + x.dur); if (u && n.m > u.m && n.m - 12 >= rg(id)[0]) n.m -= 12; }); });
  Object.keys(out).forEach((id) => { const ns = out[id].notes.sort((a, b) => a.t - b.t), keep = [];
    ns.forEach((n) => { const l = keep[keep.length - 1]; if (l && l.art === n.art && n.art !== 'short' && l.m === n.m && l.t + l.dur >= n.t - 40 && n.t % BT === 0 && l.dur >= BT - 60) { l.dur = n.t + n.dur - l.t; return; } keep.push(n); });
    out[id].notes = keep; });
  return out;
};

/* ---------- one MIDI for the whole song: the parts of a delivery merged into one multi-track file (format 1) ----------
   the first file without notes (the Structure, with tempo and markers) becomes the conductor track; every track with notes follows */
E.mergeMidi = function (datas) {
  const files = [];
  datas.forEach((raw) => { const d = raw instanceof Uint8Array ? raw : new Uint8Array(raw); if (d.length < 14 || d[0] !== 0x4D || d[1] !== 0x54 || d[2] !== 0x68 || d[3] !== 0x64) return;
    const ppq = (d[12] << 8) | d[13], tracks = []; let i = 8 + ((d[4] << 24 | d[5] << 16 | d[6] << 8 | d[7]) >>> 0);
    while (i + 8 <= d.length) { const len = (d[i + 4] << 24 | d[i + 5] << 16 | d[i + 6] << 8 | d[i + 7]) >>> 0, isTrk = d[i] === 0x4D && d[i + 1] === 0x54 && d[i + 2] === 0x72 && d[i + 3] === 0x6B;
      if (isTrk) { const body = d.subarray(i + 8, i + 8 + len); let j = 0, run = 0, notes = false;
        const vlq = () => { let v = 0, b; do { b = body[j++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && j < body.length); return v; };
        while (j < body.length && !notes) { vlq(); const b = body[j];
          if (b === 0xFF) { j += 2; j += vlq(); continue; } if (b === 0xF0 || b === 0xF7) { j++; j += vlq(); continue; }
          if (b & 0x80) { run = b; j++; } const st = run & 0xF0; if (st === 0x90 && body[j + 1] > 0) notes = true; j += (st === 0xC0 || st === 0xD0) ? 1 : 2; }
        tracks.push({ chunk: d.subarray(i, i + 8 + len), notes }); }
      i += 8 + len; }
    files.push({ ppq, tracks }); });
  if (!files.length) return new Uint8Array(0);
  const ppq = files[0].ppq, all = files.filter((f) => f.ppq === ppq);
  let cond = null; for (const f of all) { const t = f.tracks.find((x) => !x.notes); if (t && (!cond || f.tracks.every((x) => !x.notes))) { cond = t; if (f.tracks.every((x) => !x.notes)) break; } }
  const out = (cond ? [cond] : []).concat(...all.map((f) => f.tracks.filter((t) => t.notes)));
  const size = 14 + out.reduce((a, t) => a + t.chunk.length, 0), r = new Uint8Array(size);
  r.set([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, out.length >> 8, out.length & 255, ppq >> 8, ppq & 255]); let at = 14; out.forEach((t) => { r.set(t.chunk, at); at += t.chunk.length; });
  return r;
};

/* ---------- the bass pocket: a bass line you can sing along with ----------
   every kind of section (verse, chorus, drop...) keeps one 2-bar riff, the first one it plays, and repeats it through every
   section of that kind, moved to the root of each bar; only the last bar of each 8 keeps the engine's own turn */
// bass styles that already move by their own law keep it: a walking bass, punk eighths, a reese, a dub line, a drone, a folk bass
E.FREE_BASS = new Set(['walk', 'pump8', 'reese', 'dub', 'drone', 'folk']);
E.bassPocket = function (notes, song, chordPc) {
  if (!notes.length) return notes; const BT = E.barTicks(song), by = {}, type = []; let b0 = 0;
  song.sections.forEach((sec) => { for (let k = 0; k < sec.bars; k++) type[b0 + k] = { t: sec.type, i: k }; b0 += sec.bars; });
  notes.forEach((n) => { const b = Math.floor(n.t / BT); (by[b] = by[b] || []).push(n); });
  const rootOf = (xs, b) => { const d = xs.filter((n) => n.t - b * BT < BT / 16).sort((x, y) => x.t - y.t || x.p - y.p); return d.length ? d[0].p : xs.reduce((a, n) => (n.p < a ? n.p : a), 999); };
  const sc = new Set((song.key.scale === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).map((x) => (x + song.key.root) % 12)), inKey = (p) => sc.has(((p % 12) + 12) % 12);
  const riffs = {}, out = [];
  for (let b = 0; b < b0; b++) { const xs = by[b]; if (!xs || !type[b]) continue; const T = type[b].t, i = type[b].i;
    if (!riffs[T] && i % 8 === 0 && by[b + 1] && type[b + 1] && type[b + 1].t === T) riffs[T] = [b, b + 1].map((x) => { const r = rootOf(by[x], x); return by[x].map((n) => Object.assign({}, n, { t: n.t - x * BT, rel: n.p - r })); });
    const R = riffs[T];
    if (!R || i % 8 === 7) { xs.forEach((n) => out.push(n)); continue; }
    let root = rootOf(xs, b); const ch = chordPc ? chordPc(b) : null, cpc = ch ? ch.low : null; if (cpc != null && ((root % 12) + 12) % 12 !== cpc) { const cand = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6].map((d) => root + d).filter((p) => ((p % 12) + 12) % 12 === cpc); if (cand.length) root = cand[0]; }
    const lo = Math.min(...xs.map((n) => n.p)) - 5, hi = Math.max(...xs.map((n) => n.p)) + 5;
    const keyed = xs.every((n) => inKey(n.p));
    R[i % 2].forEach((n) => { let p = root + n.rel; if (keyed && !inKey(p)) p = inKey(p - 1) ? p - 1 : p + 1; while (p > hi && p - 12 >= lo) p -= 12; while (p < lo) p += 12; if (ch && n.t < BT / 16 && !ch.pcs.has(((p % 12) + 12) % 12)) { const f = [0, -1, 1, -2, 2, -3, 3].map((d) => p + d).find((x) => ch.pcs.has(((x % 12) + 12) % 12)); if (f != null) p = f; } // the one always lands on the chord
      const m = Object.assign({}, n, { t: n.t + b * BT, p }); delete m.rel; out.push(m); }); }
  for (const k of Object.keys(by)) if (+k >= b0) by[k].forEach((n) => out.push(n));
  return out.sort((x, y) => x.t - y.t);
};
/* a melody that leaps further than a sixth within two beats folds that note by an octave towards the one before, when it fits its range */
E.foldLeaps = function (notes, range) {
  const ns = notes.filter((n) => !n.ks).sort((a, b) => a.t - b.t);
  for (let i = 1; i < ns.length; i++) { const a = ns[i - 1], n = ns[i]; if (n.t - a.t > E.PPQ * 2) continue; let p = n.p;
    while (p - a.p > 9 && p - 12 >= range[0] - 2) p -= 12; while (a.p - p > 9 && p + 12 <= range[1] + 2) p += 12; n.p = p; }
  return notes;
};

/* ---------- room for a voice, the way a band plays around a singer ----------
   the singer owns the verses, prechoruses and choruses; there the melody rests and the answer only speaks in the singer's
   breaths: the second half of the 4th bar of every 4, an octave lower and softer;
   which breaths it takes differs per kind of section (seeded), so it never answers like a machine. Intro, build, drop, break
   and outro are the band's own: there the melody and the answer play as written, the hook before she comes in. */
E.VOCAL_TYPES = new Set(['verse', 'prechorus', 'chorus']);
E.voiceRoom = function (notes, song, part) {
  const BT = E.barTicks(song), beat = BT / (E.meter(song).beats || 4), info = []; let b0 = 0;
  song.sections.forEach((sec) => { for (let k = 0; k < sec.bars; k++) info[b0 + k] = { t: sec.type, i: k }; b0 += sec.bars; });
  const R = rng(hash(song.seed || 1, 'voice-room', part)), pick = {};
  const wants = (T, i) => { if (!pick[T]) { const r = R(); pick[T] = T === 'chorus' ? (r < 0.5 ? [3, 7] : [3, 5, 7]) : T === 'prechorus' ? [3, 7] : r < 0.4 ? [3, 7] : r < 0.75 ? [7] : [3]; } return pick[T].includes(i % 8); };
  // the hook before she comes in: an intro without a melody gets the first 4 bars of the chorus melody at its end
  const tease = [];
  // under the singer the melody becomes a countermelody: its own notes on the strong beats, long (a whole bar in a verse,
  // half bars in a chorus), below the voice and soft, so it never fights her rhythm
  if (part === 'melody') { const ns = notes.filter((n) => !n.ks).sort((a, b) => a.t - b.t), half = 2 * beat;
    for (let b = 0; b < b0; b++) { const x = info[b]; if (!x || !E.VOCAL_TYPES.has(x.t)) continue; const step = x.t === 'chorus' ? half : BT, vel = x.t === 'chorus' ? 0.7 : x.t === 'prechorus' ? 0.62 : 0.55;
      for (let t = b * BT; t < (b + 1) * BT - 1; t += step) { const src = ns.find((n) => n.t >= t - beat / 4 && n.t < t + step) || ns.filter((n) => n.t < t).pop(); if (!src) continue;
        let p = src.p; while (p > 64) p -= 12; while (p < 50) p += 12; const last = tease[tease.length - 1];
        if (last && last.p === p && last.t + last.d >= t - 2) { last.d += step; continue; }
        tease.push({ t, d: step - 10, p, v: Math.round(src.v * vel) }); } } }
  if (part === 'melody') { let ia = -1, ib = -1, ca = -1; b0 = 0; song.sections.forEach((sec) => { if (sec.type === 'intro' && ia < 0) { ia = b0; ib = b0 + sec.bars; } if (sec.type === 'chorus' && ca < 0) ca = b0; b0 += sec.bars; });
    if (ia >= 0 && ca >= 0 && ib - ia >= 4 && !notes.some((n) => n.t >= ia * BT && n.t < ib * BT)) notes.filter((n) => !n.ks && n.t >= ca * BT && n.t < (ca + 4) * BT).forEach((n) => tease.push(Object.assign({}, n, { t: n.t - ca * BT + (ib - 4) * BT, v: Math.round(n.v * 0.8) }))); }
  return tease.concat(notes.filter((n) => { if (n.ks) return true; const b = Math.floor(n.t / BT), x = info[b]; if (!x || !E.VOCAL_TYPES.has(x.t)) return true;
    if (part === 'melody') return false; // replaced by the countermelody below
    const pos = n.t - b * BT; return wants(x.t, x.i) && pos >= 2 * beat; }))
    .map((n) => { if (n.ks) return n; const b = Math.floor(n.t / BT), x = info[b]; if (!x || !E.VOCAL_TYPES.has(x.t)) return n;
      let p = n.p; while (p > 69) p -= 12; return Object.assign({}, n, { p, v: Math.round(n.v * 0.85), d: Math.min(n.d, (b + 1) * BT - n.t) }); });
};



/* ---------- the star riffs: once the hook has been heard, the melody plays with it the way a singer or a lead does live:
   a note jumps an octave, a note stutters in sixteenths, a note comes a sixteenth early, a low pedal answers between the
   hook notes. The first time a section comes it is plain; each return riffs more, and harder where the energy is high.
   The first note of every bar keeps its pitch, so the hook stays recognisable. Seeded, so a song stays itself. */
E.riffOnHook = function (notes, song) {
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), info = [], seen = {}; let b0 = 0;
  song.sections.forEach((sec) => { seen[sec.type] = (seen[sec.type] || 0) + 1; for (let k = 0; k < sec.bars; k++) info[b0 + k] = { type: sec.type, n: seen[sec.type], k }; b0 += sec.bars; });
  const sc = E.SCALES[song.key.scale] || E.SCALES.minor, root = song.key.root;
  const r = rng(hash(song.seed, 'riff'));
  let ped = 60; while (((ped - root) % 12 + 12) % 12 !== 7) ped++; if (ped > 66) ped -= 12; // the fifth, low in the melody's room
  const inSc = (q) => sc.includes((((q - root) % 12) + 12) % 12), stepSc = (q, d) => { let z = q; for (let j = 0; j < Math.abs(d); j++) { z += Math.sign(d); let g = 0; while (!inSc(z) && g++ < 3) z += Math.sign(d); } return Math.min(z, E.MEL_TOP); };
  const byBar = {}; for (const n of notes) if (!n.ks) (byBar[Math.floor(n.t / BT)] = byBar[Math.floor(n.t / BT)] || []).push(n);
  const out = notes.filter((n) => n.ks);
  for (let b = 0; b < total; b++) { const ns = (byBar[b] || []).sort((a, c) => a.t - c.t); if (!ns.length) continue; const x = info[b];
    const en = (E.TYPES[x.type] || {}).energy || 0.5, amt = Math.min(1, (x.n <= 1 ? 0.45 : x.n === 2 ? 0.7 : 0.9) * (0.4 + 0.6 * en) * (x.type === 'chorus' || x.type === 'drop' ? 1 : 0.7)) * (E.HOOK_HOME[song.genre] ? (x.n <= 1 ? 0.15 : 0.6) : 1);
    if (amt <= 0 || (x.k % 4) === 3 && r.chance(0.5)) { ns.forEach((n) => out.push(n)); continue; }
    ns.forEach((n, i) => { const keep = i === 0; let y = Object.assign({}, n);
      if (!keep && r.chance(0.3 * amt)) { const up = y.p + 12 <= E.MEL_TOP, dn = y.p - 12 >= 55; if (up && (!dn || r.chance(0.6))) y.p += 12; else if (dn) y.p -= 12; }
      if (!keep && y.t % (S * 4) && r.chance(0.22 * amt)) y.p = stepSc(y.p, r.pick([-2, -1, 1, 2]));
      else if (!keep && r.chance(0.12 * amt)) { const ob = byBar[b + r.pick([-2, -1, 1, 2])]; if (ob && ob.length) y.p = ob[Math.min(i, ob.length - 1)].p; }
      if (!keep && r.chance(0.18 * amt) && y.t - S > b * BT && !ns.some((m) => m !== n && Math.abs(m.t - (y.t - S)) < S / 2)) y.t -= S;
      if (y.d >= 3 * S && r.chance(0.28 * amt)) { const k = 2 + r.int(2); for (let j = 0; j < k; j++) out.push(Object.assign({}, y, { t: y.t + j * S, d: S - 15, v: Math.round(y.v * (j ? 0.85 : 1)) })); }
      else out.push(y);
      const nx = ns[i + 1], gapS = nx ? nx.t - (n.t + n.d) : (b + 1) * BT - (n.t + n.d);
      if (gapS >= 2 * S && r.chance(0.35 * amt)) out.push({ t: n.t + n.d + (gapS >= 3 * S ? S : 0), d: S - 15, p: ped, v: Math.round(n.v * 0.8) }); }); }
  out.sort((a, c) => a.t - c.t);
  return out.filter((n, i) => !(i && !n.ks && out[i - 1].t === n.t && out[i - 1].p === n.p));
};

/* ---------- echoes from the future: in the run-up to a chorus or drop, the melody that is coming is already in the air;
   a fragment of one to three of its notes, soft, at the same place in the bar, now and then, and more often the closer the
   arrival gets. So a song builds mood and its sections are no concrete boxes. Only where the melody leaves room. */
E.foreshadow = function (notes, song) {
  const BT = E.barTicks(song), r = rng(hash(song.seed, 'foreshadow')), secs = []; let b0 = 0;
  song.sections.forEach((sec) => { secs.push({ type: sec.type, from: b0, to: b0 + sec.bars }); b0 += sec.bars; });
  const mel = notes.filter((n) => !n.ks), out = notes.slice(), adds = [];
  const busy = (a, b) => mel.concat(adds).some((m) => m.t < b && a < m.t + m.d);
  secs.forEach((tg, i) => { if (!(tg.type === 'chorus' || tg.type === 'drop')) return;
    const src = mel.filter((n) => n.t >= tg.from * BT && n.t < Math.min(tg.to, tg.from + 4) * BT); if (src.length < 3) return;
    let a = tg.from; for (let j = i - 1; j >= 0 && secs[j].type !== 'chorus' && secs[j].type !== 'drop' && tg.from - secs[j].from <= 16; j--) a = secs[j].from;
    const span = tg.from - a; if (span < 2) return;
    for (let b = a; b < tg.from; b++) { const close = (b - a + 1) / span, p = 0.16 + 0.6 * close * close; if (!r.chance(p)) continue;
      const sb = tg.from + ((b - a) % 4), frag = src.filter((n) => Math.floor(n.t / BT) === sb); if (!frag.length) continue;
      const k = r.int(frag.length), len = 1 + r.int(Math.min(3, frag.length - k)), pick = frag.slice(k, k + len);
      const shift = (b - sb) * BT, ys = pick.map((n) => ({ t: n.t + shift, d: Math.min(n.d, BT / 2), p: n.p > 76 ? n.p - 12 : n.p, v: Math.round(n.v * (0.42 + 0.25 * close)) }));
      if (ys.some((y) => busy(y.t, y.t + y.d))) continue; ys.forEach((y) => adds.push(y)); } });
  return out.concat(adds).sort((x, y) => x.t - y.t);
};
/* ---------- the band listens (Nov 2026): every part knows where the others are ----------
   registers: bass below, chords and pad in the middle, the melody on top and never shrill (up to C6);
   the melody lands on a chord tone on the strong beats (a lean now and then stays, it is colour);
   the answer speaks in the melody's breaths; the harmony steps aside where the melody is busy;
   the bass keeps one core groove and lets it live: a pickup into every new phrase and section, a ghost, an octave pop,
   and in the genres that lock it sits with the kick; the pad is never missing. Seeded, so a song stays itself. */
E.MEL_TOP = 84;
E.LOCK_BASS = new Set(['hiphop', 'triphop', 'breakbeat', 'dnb', 'rock', 'pop', 'punk', 'blues', 'newwave', 'synthwave', 'funk']);
E.harmonyAt = function (R, b) { let xs = []; try { xs = R.bar('chords', b, {}).concat(R.bar('pad', b, {})).filter((n) => !n.ks && n.p > 11); } catch (e) { xs = []; } return xs; };
E.melodyLift = function (notes, song, part, R) {
  const BT = E.barTicks(song), beat = BT / (E.meter(song).beats || 4), r = rng(hash(song.seed, 'lift', part));
  const top = part === 'answer' ? E.MEL_TOP - 3 : E.MEL_TOP, cache = {};
  const pcsAt = (t) => { const b = Math.floor(t / BT); if (!cache[b]) cache[b] = E.harmonyAt(R, b).map((n) => ({ t: n.t + b * BT, d: n.d, p: n.p })); const tt = t; const on = cache[b].filter((n) => n.t <= tt + 30 && tt < n.t + n.d); return new Set((on.length ? on : cache[b]).map((n) => n.p % 12)); };
  const out = notes.map((n) => Object.assign({}, n));
  for (const n of out) { if (n.ks) continue; while (n.p > top) n.p -= 12;
    const pos = ((n.t % BT) + BT) % BT, strong = Math.abs(pos % beat) < 40 || Math.abs(pos % beat - beat) < 40;
    if (!strong || n.d < beat / 2) continue;
    const pcs = pcsAt(n.t); if (!pcs.size || pcs.has(n.p % 12) || r.chance(0.22)) continue;
    let best = null; for (const dlt of [1, -1, 2, -2]) { const q = n.p + dlt; if (pcs.has(((q % 12) + 12) % 12) && q <= top) { best = q; break; } }
    if (best != null) n.p = best; }
  return out;
};
E.answerGaps = function (notes, song, mel) {
  if (!mel || !mel.length) return notes;
  const BT = E.barTicks(song), beat = BT / (E.meter(song).beats || 4), r = rng(hash(song.seed, 'answer-gaps'));
  const busy = (a, b) => mel.some((m) => !m.ks && m.t < b && a < m.t + m.d);
  const out = [];
  for (const n of notes) { if (n.ks) { out.push(n); continue; }
    if (!busy(n.t, n.t + Math.min(n.d, beat))) { out.push(n); continue; }
    const b = Math.floor(n.t / BT); let moved = null;
    for (let t = Math.ceil(n.t / (beat / 2)) * (beat / 2); t < (b + 1) * BT; t += beat / 2) if (!busy(t, t + beat / 2)) { moved = t; break; }
    if (moved != null) { let d = n.d; while (d > beat / 2 && busy(moved, moved + d)) d -= beat / 4; out.push(Object.assign({}, n, { t: moved, d: Math.max(beat / 4, d) })); }
    else if (r.chance(0.25)) out.push(Object.assign({}, n, { v: Math.round(n.v * 0.7) })); }
  out.sort((a, b) => a.t - b.t);
  return out.filter((n, i) => !(i && !n.ks && out[i - 1].t === n.t && out[i - 1].p === n.p));
};
E.harmonyRoom = function (notes, song, part, mel) {
  if (!mel || !mel.length) return notes;
  const BT = E.barTicks(song), lowB = {}, cnt = {};
  for (const m of mel) { if (m.ks) continue; const b = Math.floor(m.t / BT); lowB[b] = Math.min(lowB[b] == null ? 999 : lowB[b], m.p); cnt[b] = (cnt[b] || 0) + 1; }
  const out = [];
  for (const n of notes) { if (n.ks) { out.push(n); continue; } const b = Math.floor(n.t / BT), lo = lowB[b]; const x = Object.assign({}, n);
    if (lo != null) { while (x.p >= lo - 1 && x.p - 12 >= 48) x.p -= 12; }
    if ((cnt[b] || 0) >= 7) { x.v = Math.round(x.v * 0.85); const pos = ((x.t % BT) + BT) % BT; const st = Math.round(pos / E.STEP); if (part === 'chords' && pos > 60 && st % 4 !== 0 && (hash(song.seed, b, st) % 3 === 0)) continue; } // the whole chord steps aside, never one note of it
    out.push(x); }
  const seen = new Set(); return out.filter((n) => { const k = n.t + ':' + n.p; if (seen.has(k)) return false; seen.add(k); return true; });
};
E.padFromChords = function (song, R) {
  const BT = E.barTicks(song), total = E.totalBars(song), out = [];
  for (let b = 0; b < total; b++) { const at = E.sectionAt(song, b); if (!at) continue; const en = (E.TYPES[at.s.type] || {}).energy || 0.5; if (en < 0.3 || b % 2) continue;
    let xs = []; try { xs = R.bar('chords', b, {}).filter((n) => !n.ks && n.p > 11); } catch (e) { xs = []; } if (!xs.length) continue;
    const pcs = [...new Set(xs.slice().sort((a, c) => a.t - c.t).map((n) => n.p % 12))].slice(0, 4);
    let p0 = 55; const ps = pcs.map((pc) => { let p = p0; while (p % 12 !== pc) p++; return p; }).sort((a, c) => a - c);
    ps.forEach((p) => out.push({ t: b * BT, d: 2 * BT - 40, p, v: Math.round(44 + 20 * en) })); }
  return out;
};
/* ---------- the band travels, listens and comes home (Dec 2026, his audit: the drums live, now everybody has to hear them) ----------
   travel: in a long section voices leave and come back at uneven moments, and the first big section saves something for the last one;
   the ear of the bass: it hears the foot of its own bar and plays with it, answers just after it, or leaves room; the same foot gets
   the same reply, so it becomes a language, and every song has its own temper; the hook comes home: a chorus that returns sings the
   same tune, what is new is added around it; one swing: everybody leans on the off sixteenths like the drummer does */
E.bigOnes = (song) => song.sections.map((x, i) => i).filter((i) => song.sections[i].type === 'chorus' || song.sections[i].type === 'drop');
E.arrives = (song) => !!song.arr && song.genre !== 'punk' && song.genre !== 'dnb' && !E.TOGETHER_CLUB.includes(song.genre) && E.streamK(song) < 0.8;
E.isTop = (song, si) => { if (!song.arr) return false; const b = E.bigOnes(song); return b.length > 1 && b[b.length - 1] === si; };
E._trv = new WeakMap();
E.travelPlan = function (song) {
  const sig = song.seed + '|' + song.genre + '|' + song.sections.map((x) => x.id + x.type + x.bars).join() + '|' + E.PARTS.map((p) => (song.parts[p] || {}).mode).join();
  const had = E._trv.get(song); if (had && had.sig === sig) return had.plan;
  const plan = {}, g = song.genre, big = E.bigOnes(song), club = E.TOGETHER_CLUB.includes(g) || g === 'dnb', punk = g === 'punk';
  const saver = rng(hash(song.seed, 'saved'));
  if (E.SEQ.has(g)) song.sections.forEach((sec, si) => { if (!['intro', 'break', 'outro', 'build'].includes(sec.type) || sec.bars < 8) return; const r = rng(hash(song.seed, 'thread', sec.id)), q = Math.max(2, Math.round(sec.bars / 4 / 2) * 2);
    const from = sec.type === 'intro' ? r.pick([q, 2 * q, 2 * q]) : sec.type === 'break' ? r.pick([0, q, 2 * q]) : 0, to = sec.type === 'outro' ? r.pick([q, 2 * q, 2 * q]) : sec.type === 'break' && from === 0 ? sec.bars - r.pick([0, q]) : sec.type === 'build' ? sec.bars - r.pick([0, 1, 2]) : sec.bars;
    plan[si] = Array.from({ length: sec.bars }, (_, b) => (b < from || b >= to ? ['melody'] : [])); });
  song.sections.forEach((sec, si) => {
    if (!['verse', 'chorus', 'drop'].includes(sec.type) || E.streamK(song) >= 0.8) return;
    const hot = sec.type !== 'verse', top = E.isTop(song, si), r = rng(hash(song.seed, 'travel', sec.id, g)), A = E.arrangeOf(song, si) || {};
    const here = ['chords', 'pad', 'melody', 'answer', 'bass'].filter((p) => song.parts[p] && song.parts[p].mode === 'machine' && E.partIn(song, si, p));
    const out = Array.from({ length: sec.bars }, () => []);
    // the first big section keeps one voice in its pocket, so the last one has something to give
    let saved = null; if (hot && big.length > 1 && si === big[0] && !punk) { const c = ['answer', 'pad', 'chords'].filter((p) => here.includes(p) && !(g === 'dnb' && p === 'pad') && !(p === 'chords' && !here.includes('pad')) && !(p === 'chords' && A.lead === 'chords')); if (c.length && here.length > 2) saved = saver.pick(c); }
    if (sec.bars >= 12 && !A.stoptime) {
      const lens = []; let rest = sec.bars; while (rest > 0) { let L = r.pick(punk ? [4, 4, 8] : sec.bars >= 24 ? [4, 8, 8, 12] : [4, 4, 8]); if (rest - L < 4) L = rest; lens.push(L); rest -= L; }
      if (lens.length === 1) { const h = Math.max(4, Math.floor(sec.bars / 8) * 4); lens.splice(0, 1, h, sec.bars - h); }
      const full = (o) => here.filter((p) => p !== 'answer' && !o.includes(p)).length >= (hot ? (['blues', 'breakbeat', 'acid', 'triphop', 'hiphop'].includes(g) ? 3 : 2) : club ? 1 : 2); // never an empty room: the answer does not count, it speaks only now and then
      let b = 0, before = 'x';
      lens.forEach((L, c) => {
        const last = c === lens.length - 1, first = c === 0;
        const pool = here.filter((p) => p !== saved && !(p === 'bass' && (first || last || L > 4 || E.LOCK_BASS.has(g) && !hot && r.chance(0.5))) && !(p === 'melody' && first && hot && !club) && !(p === 'pad' && g === 'dnb') && !(p === 'melody' && punk) && !(p === 'chords' && punk && first));
        const make = () => { const n = last && hot || top && (club && g !== 'acid' && sec.bars >= 24 ? b >= sec.bars / 2 : !first || L > 4) ? 0 : +E.pickW(r, first ? { 0: 0.3, 1: 0.5, 2: 0.2 } : { 0: 0.25, 1: 0.55, 2: 0.2 }), q = pool.slice(), o = []; while (o.length < n && q.length) { const x = q.splice(r.int(q.length), 1)[0]; if (full(o.concat([x, saved]))) o.push(x); } return o; };
        let o = make(); for (let t = 0; t < 6 && o.slice().sort().join() === before; t++) o = make();
        if (o.slice().sort().join() === before && !(last && hot) && !(top && (!club || b >= sec.bars / 2))) { const c = pool.filter((p) => full([p, saved])); o = o.length ? [] : c.length ? [r.pick(c)] : []; }
        if (E.arrives(song) && (first && (si < 3 && sec.type === 'verse' && E.isFirstOfType(song, si)) || Object.values(A.enter || {}).some((e) => e >= b))) o = o.filter((p) => p !== 'bass' && p !== 'chords' && p !== 'pad'); // nobody leaves while the band is still coming in
        before = o.slice().sort().join(); for (let k = 0; k < L && b < sec.bars; k++, b++) out[b] = o.slice(); });
    }
    if (saved && !top) out.forEach((o) => { if (!o.includes(saved)) o.push(saved); });
    plan[si] = out;
  });
  E._trv.set(song, { sig, plan }); return plan;
};
E.travelOut = (song, si, inBar, part) => { const p = E.travelPlan(song)[si]; return !!(p && p[inBar] && p[inBar].includes(part)); };
// drum and bass: the bass of the drop is not one line for 32 bars; it walks, sings one long sub, or walks half a bar and lets the note hang
E.dnbBassWay = function (song, si, inBar) {
  const ph = Math.floor(inBar / 8), sec = song.sections[si], last = ph === Math.floor((sec.bars - 1) / 8), r = rng(hash(song.seed, 'dnbway', si, ph));
  if (last && E.isTop(song, si)) return 'walk';
  return E.pickW(r, ph === 0 ? { walk: 4, half: 3, sub: 2.5 } : { walk: 5, half: 3, sub: 1.5 });
};
E.DNB_WALKS = [[[0, 0, 12, 0, 7, 0, 10, 7], [0, 12, 0, 7, 0, 5, 7, 10]], [[0, 0, 7, 0, 12, 0, 7, 10], [0, 7, 0, 12, 0, 10, 7, 5]], [[0, 12, 0, 0, 10, 0, 7, 12], [0, 0, 7, 10, 0, 12, 7, 0]], [[0, 0, 0, 7, 0, 12, 10, 7], [0, 0, 12, 7, 0, 0, 5, 7]]];

// how much each genre plays with the kick, answers it or leaves room, and how often it reacts at all
E.BASS_EAR = { triphop: [3, 3, 2, 0.8], hiphop: [4, 2.5, 1.5, 0.8], breakbeat: [4, 3, 1, 0.8], rock: [5, 1.5, 1, 0.65], pop: [4.5, 1.5, 1.5, 0.65], punk: [4, 0.6, 0.4, 0.4], newwave: [4, 2, 1, 0.55], synthwave: [3.5, 1.5, 1, 0.5], dnb: [4, 1.5, 1.2, 0.6], funk: [4, 3, 1, 0.7], songwriter: [3, 1, 2, 0.5], divine: [3, 2, 1.5, 0.6], free: [3, 2, 1.5, 0.6], house: 'club', techno: 'club', club: 'club', minimal: 'club' };
E.beatEar = function (song, R) { const m = {}; return (b) => { if (b in m) return m[b]; let x = []; try { x = R.bar('beat', b, {}); } catch (e) { x = []; } return (m[b] = x); }; };
E.bassListen = function (notes, song, hear) {
  const ear = E.BASS_EAR[song.genre]; if (!ear || !song.arr || E.meter(song).steps !== 16 || E.shuffleOf(song) || !notes.length) return notes;
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), out = notes.map((n) => Object.assign({}, n)), adds = [], gone = new Set();
  const tr = rng(hash(song.seed, 'ear', song.genre)), temper = ear === 'club' ? null : { with: ear[0] * (0.4 + 1.6 * tr()), answer: ear[1] * (0.4 + 1.6 * tr()), room: ear[2] * (0.4 + 1.6 * tr()) }, stopAtSnare = tr() * 0.6;
  const own = { step: tr.pick([7, 13, 15, 9, 5]), bars: tr.pick([[1], [3], [1, 3], [3, 7], [1, 5, 7]]), up: tr.chance(0.4), rest: tr.pick([7, 11, 15, 3]) };
  const by = {}; out.forEach((n) => { if (!n.ks) { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); } });
  for (let b = 0; b < total - 1; b++) { const ns = (by[b] || []).sort((x, y) => x.t - y.t); if (!ns.length) continue;
    const at = E.sectionAt(song, b); if (!at || !E.machineish(song, at.s, 'bass') || E.barOwnOf(song, at.s, 'bass', at.inBar)) continue;
    const beat = hear(b), T0 = b * BT, st = (n) => Math.round((n.t - T0) / S), type = at.s.type, end = at.inBar === at.s.bars - 1, hi = end ? 12 : 16; // the walk into the next section stays as it is
    const kicks = beat.filter((n) => n.lane === K && n.v >= 70).map((n) => ({ s: Math.round(n.t / S), t: n.t, v: n.v })).filter((x) => x.s >= 0 && x.s < 16).sort((x, y) => x.s - y.s); if (!kicks.length) continue;
    const ks = new Set(kicks.map((x) => x.s)), sn = new Set(beat.filter((n) => (n.lane === SN || n.lane === CP) && n.v >= 90).map((n) => Math.round(n.t / S)));
    const live = () => ns.filter((n) => !gone.has(n)), on = (s) => live().some((n) => st(n) === s), free = (s) => s > 0 && s < hi && !on(s);
    if (ear === 'club') { if (type === 'intro' || type === 'break' || type === 'outro') continue; const k = at.inBar % 8;
      // four on the floor: no lock to win there; every song has its own little pickup, and where the kick misses a beat the bass drops into the hole
      const hole = [4, 8, 12].find((s) => !ks.has(s) && free(s)); const ref = ns[ns.length - 1];
      if (hole != null && hole < hi) { const nn = { t: T0 + hole * S, d: S - 10, p: Math.min(...ns.map((n) => n.p)), v: 102 }; adds.push(nn); }
      if (song.genre === 'techno') { if (k === 3 || k === 7) { const x = live().find((n) => st(n) === own.rest); if (x && live().length > 4) gone.add(x); } }
      else if (own.bars.includes(k) && free(own.step) && !ks.has(own.step)) adds.push({ t: T0 + own.step * S, d: S - 14, p: own.up && ref.p + 12 <= 55 ? ref.p + 12 : ref.p, v: 78 });
      continue; }
    const mode = E.pickW(rng(hash(song.seed, 'earmode', type, Math.floor(at.inBar / 4) % 4)), temper), p = ear[3], fig = kicks.map((x) => x.s).join('.'), r = rng(hash(song.seed, 'earbar', type, fig, at.inBar % 2)); let added = 0;
    if (mode === 'room' && at.inBar % 2 === 1 && ns.length > 2) { live().forEach((n) => { if (st(n) > 0 && !ks.has(st(n)) && live().length > 2 && r.chance(0.5)) gone.add(n); }); const l = live(); l.forEach((n, i) => { const nx = l[i + 1] ? l[i + 1].t : T0 + BT; n.d = Math.max(n.d, Math.min(nx - n.t - 20, 5 * S)); }); }
    for (const x of kicks) { if (x.s === 0 || x.s >= hi || !r.chance(mode === 'room' ? p * 0.6 : p)) continue;
      if (mode === 'answer' && added < 2) { const to = [x.s + 2, x.s + 1, x.s + 3].find((s) => free(s) && !ks.has(s) && !sn.has(s)); if (to == null) continue;
        const c = live().filter((n) => st(n) > 0 && Math.abs(st(n) - to) <= 3).sort((a, d) => Math.abs(st(a) - to) - Math.abs(st(d) - to))[0];
        if (c && !(ks.has(st(c)) && r.chance(0.5))) { c.t = T0 + to * S; c.d = Math.min(c.d, 3 * S); } else { const pr = live().filter((n) => st(n) < to).pop() || ns[0], nn = { t: T0 + to * S, d: Math.round(S * 1.5), p: pr.p, v: Math.round(pr.v * 0.86) }; ns.push(nn); adds.push(nn); }
        added++; continue; }
      if (on(x.s)) continue;
      const c = live().filter((n) => st(n) > 0 && !ks.has(st(n)) && Math.abs(st(n) - x.s) <= 3).sort((a, d) => Math.abs(st(a) - x.s) - Math.abs(st(d) - x.s))[0];
      if (c) { c.t = T0 + x.t; continue; } // the nearest loose note steps onto the foot
      if (added < 2) { const held = live().filter((n) => n.t < T0 + x.t - S && n.t + n.d > T0 + x.t + S)[0], pr = held || live().filter((n) => st(n) < x.s).pop() || ns[0]; let d = Math.round(S * 1.7);
        if (held) { const e = held.t + held.d; held.d = T0 + x.t - held.t - 12; d = e - (T0 + x.t); } const nn = { t: T0 + x.t, d, p: pr.p, v: clamp(Math.round(pr.v * 0.92), 40, 120) }; ns.push(nn); adds.push(nn); added++; } }
    live().forEach((n) => { const x = kicks.find((q) => q.s === st(n)); if (x) n.v = clamp(Math.round(n.v + clamp((x.v - 102) * 0.35, -9, 7)), 30, 124); // a heavy foot, a heavy note
      const s2 = [...sn].find((s) => s * S + T0 > n.t + 1.4 * S && s * S + T0 < n.t + n.d - S / 2); if (s2 != null && rng(hash(song.seed, 'earsnare', type, fig, st(n)))() < stopAtSnare) n.d = Math.max(60, T0 + s2 * S - n.t - 24); }); } // now and then it stops for the snare
  const all = out.filter((n) => !gone.has(n)).concat(adds).sort((a, c) => a.t - c.t), res = [];
  for (const n of all) { const pv = res[res.length - 1]; if (pv && !n.ks && !pv.ks && Math.abs(pv.t - n.t) < 30) continue; if (pv && !pv.ks && !n.ks && pv.t + pv.d > n.t && E.liquidK(song) < 0.8) pv.d = Math.max(30, n.t - pv.t - 8); res.push(n); }
  return res;
};
// how much of a returning chorus is the same tune: a pop hook nearly all of it, a blues singer half. Techno and acid grow their own sequence and stay out
E.HOOK_HOME = { pop: 1, rock: 1, punk: 1, newwave: 1, synthwave: 0.95, house: 0.95, hiphop: 0.95, dnb: 0.85, breakbeat: 0.85, triphop: 0.8, blues: 0.55, techno: 0, acid: 0 };
E.hookHome = function (notes, song) {
  const keep = E.HOOK_HOME[song.genre] != null ? E.HOOK_HOME[song.genre] : 0.85; if (!keep || !song.arr || song.voice || E.streamK(song) >= 0.8) return notes;
  const BT = E.barTicks(song), S = E.STEP, U = song.L === 12 ? 12 : 8, lift = E.liftOf(song), by = {}; notes.forEach((n) => { if (n.ks) return; const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  for (const T of ['chorus', 'drop']) { const secs = song.sections.map((x, i) => i).filter((i) => song.sections[i].type === T); if (!secs.length) continue; const theme = {};
    const up = (si) => (lift && si >= lift.from ? lift.by : 0);
    secs.forEach((si, n) => { const a = E.sectionStart(song, si), sec = song.sections[si];
      for (let k = 0; k < sec.bars; k++) { const b = a + k, j = k % U, x = by[b]; if (!x || !x.length || !E.machineish(song, sec, 'melody') || E.barOwnOf(song, sec, 'melody', k)) continue;
        if (!theme[j]) { theme[j] = x.map((q) => Object.assign({}, q, { t: q.t - b * BT, p: q.p - up(si) })); continue; }
        const r = rng(hash(song.seed, 'home', T, n, k)); if (k === sec.bars - 1 || j === U - 1 && r.chance(0.6) || j === 3 && U === 8 && r.chance(0.25) || !r.chance(keep)) continue; // the ends of the phrases stay free: there she may say it differently
        const mv = (xs) => xs.reduce((s, q) => s + q.v, 0) / xs.length, g = clamp(mv(x) / mv(theme[j]), 0.85, 1.15), y = theme[j].map((q) => Object.assign({}, q, { t: q.t + b * BT, p: q.p + up(si), v: clamp(Math.round(q.v * g), 20, 124) }));
        if (r.chance(Math.min(0.5, 0.12 + 0.14 * n))) { // what is new comes on top: an echo in the breath, a pickup, a soft octave under the peak
          const o = y.slice().sort((p, q) => p.t - q.t), l = o[o.length - 1], room = (b + 1) * BT - (l.t + l.d), what = r.pick(['echo', 'pick', 'octave']);
          if (what === 'echo' && room >= 3 * S) y.push({ t: l.t + l.d + S, d: S * 2 - 10, p: l.p, v: Math.round(l.v * 0.62) }); else if (what === 'pick' && o[0].t - b * BT >= 2 * S) y.push({ t: o[0].t - S, d: S - 12, p: o[0].p, v: Math.round(o[0].v * 0.7) });
          else if (what === 'octave') { const q = o.reduce((m, z) => (z.p > m.p ? z : m)); if (q.p - 12 >= 55) y.push(Object.assign({}, q, { p: q.p - 12, v: Math.round(q.v * 0.6) })); } }
        by[b] = y; } }); }
  return notes.filter((n) => n.ks).concat(Object.values(by).flat()).sort((a, b) => a.t - b.t);
};
// one swing: the off sixteenths of every part lean as far as the drummer leans
E.swingTogether = function (notes, song, part, hear) {
  if (!song.arr || song.swingManual != null || E.shuffleOf(song) || E.meter(song).steps !== 16 || !notes.length) return notes;
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), xs = [], mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  for (let b = 0, n = 0; b < total && n < 24; b++) { const at = E.sectionAt(song, b); if (!at || !['verse', 'chorus', 'drop'].includes(at.s.type)) continue; n++; hear(b).forEach((q) => { const s = Math.round(q.t / S); if (s % 2 === 1 && (q.lane === HH || q.lane === K || q.lane === SN && q.v >= 25)) xs.push(q.t - s * S); }); }
  const off = (n) => n.t - Math.round(n.t / S) * S, odd = notes.filter((n) => !n.ks && Math.abs(Math.round(n.t / S)) % 2 === 1 && Math.abs(off(n)) < 50); if (xs.length < 12 || odd.length < 4) return notes;
  const by = (mean(xs) - mean(odd.map(off))) * 0.9; if (Math.abs(by) < 7 || Math.abs(by) > 45) return notes; // a hair apart is how people play
  const hit = new Set(odd); const res = notes.map((n) => (hit.has(n) ? Object.assign({}, n, { t: Math.round(n.t + by), d: Math.max(30, Math.round(n.d - (by > 0 ? by : 0))) }) : n)); return res.sort((a, b) => a.t - b.t);
};
/* ---------- the Divine Monday blues (Dec 2026, his ear on blues 028: "a gritty smooth yeah") ----------
   the bass is a hand with dirt under its nails: a home figure per song that hangs, teases and slides from the flat third into the third, muted ticks
   nobody hears and everybody feels, silences that may last, a small answer every fourth bar and then home again. It walks into the next chord, leans
   with the foot and sits a hair behind the beat. The old boogie passes by now and then in a chorus, it no longer runs the shop.
   Cells are written on the triplet: [place 0 to 11, degree, length in triplets, how]: g a muted tick, s slides in from a half step below, a jumps out; T is the third of the chord */
E.BLUES_HOME = [
  [[0, 0, 3.6], [4, 0, 0.5, 'g'], [5, 0, 0.9], [6, 'T', 2.6, 's'], [11, 7, 0.9]],
  [[0, 0, 4.5], [6, 10, 1.8], [8, 7, 0.9], [10, 0, 0.5, 'g']],
  [[0, 0, 1.8], [2, 0, 0.5, 'g'], [3, 12, 1.8], [5, 10, 0.9], [6, 7, 3.2], [11, -2, 0.9]],
  [[0, 0, 4.6], [5, -2, 0.9], [6, 0, 3], [10, 0, 0.5, 'g'], [11, 7, 0.9]],
  [[0, 0, 2.8], [3, 0, 0.5, 'g'], [5, 12, 1.6, 'a'], [8, 10, 0.9], [9, 7, 2]],
  [[0, 0, 2.6], [5, 7, 0.9], [6, 9, 1.6], [8, 10, 2.4, 's']],
  [[0, 0, 6.5], [8, -5, 0.9], [9, -2, 1.6], [11, -2, 0.5, 'g']],
  [[0, 0, 1.4], [2, 0, 0.9], [3, 'T', 2.2, 's'], [6, 7, 0.9], [7, 7, 0.5, 'g'], [8, 10, 2.2]],
  [[2, 0, 0.5, 'g'], [3, 0, 2.4], [6, 'T', 1.6, 's'], [8, 5, 0.9], [9, 7, 2.4]].map((x) => x).concat([[0, 0, 1.6]]).sort((a, b) => a[0] - b[0])
];
E.BLUES_DRIVE = [ // the choruses move: more notes, never all of them equally loud
  [[0, 0, 1.7], [2, 0, 0.9], [3, 'T', 1.7, 's'], [5, 7, 0.9], [6, 9, 1.7], [8, 10, 0.9, 'a'], [9, 7, 1.7], [11, 0, 0.5, 'g']],
  [[0, 0, 1.7], [2, 7, 0.9], [3, 12, 1.4, 'a'], [5, 10, 0.9], [6, 7, 1.7], [8, 0, 0.5, 'g'], [9, 'T', 1.6, 's'], [11, 7, 0.9]],
  [[0, 0, 2.6], [3, 0, 0.5, 'g'], [4, 0, 0.5, 'g'], [5, 7, 0.9], [6, 10, 1.7, 'a'], [8, 9, 0.9], [9, 7, 1.7], [11, 'T', 0.9, 's']],
  [[0, 0, 1.7], [2, 'T', 0.9], [3, 7, 1.7], [5, 9, 0.9], [6, 10, 1.7], [8, 9, 0.9], [9, 7, 1.7], [11, 'T', 0.9]] // the old boogie
];
E.BLUES_TALK = [
  [[0, 0, 1.8], [3, 12, 0.9, 'a'], [4, 10, 0.9], [5, 7, 0.9], [6, 6, 0.9], [7, 5, 0.9], [8, 3, 0.9], [9, 0, 2.4]],
  [[0, 0, 3], [5, 3, 0.9], [6, 'T', 1.6, 's'], [8, 7, 0.9], [9, 10, 1.6, 'a'], [11, 12, 0.9]],
  [[0, 0, 1.2, 'a'], [8, 5, 0.9], [9, 6, 0.9], [10, 7, 1.8, 'a']], // it stops, looks at you, and answers
  [[0, 0, 3.6], [5, 10, 0.5, 'g'], [6, 10, 0.8, 'a'], [7, 10, 0.5, 'g'], [8, 9, 0.9], [9, 7, 2.6]],
  [[0, 0, 1.6], [2, 0, 0.5, 'g'], [3, 0, 0.5, 'g'], [5, 12, 2.8, 's'], [8, 10, 0.9], [9, 7, 0.9], [10, 6, 0.9], [11, 5, 0.9]],
  [[0, 0, 5], [9, 3, 0.9], [10, 'T', 0.9], [11, 7, 0.9]]
];
E.BLUES_TURN = [[[0, 0, 1.7], [3, 10, 1.6], [5, 9, 0.9], [6, 8, 1.6], [8, 7, 2.8, 'a']], [[0, 0, 1.7], [3, 'T', 1.6, 's'], [5, 5, 0.9], [6, 6, 1.6], [8, 7, 2.6, 'a']], [[0, 0, 3], [6, 12, 0.9, 'a'], [7, 10, 0.9], [8, 7, 0.9], [9, 5, 1.8]]];
// where the drummer puts the late eighth of the shuffle in this song (ticks inside the beat)
E.shuffleSpot = (song, hear) => { const xs = []; for (let b = 0, n = 0; b < E.totalBars(song) && n < 16; b++) { const at = E.sectionAt(song, b); if (!at || !['verse', 'chorus'].includes(at.s.type)) continue; n++; hear(b).forEach((q) => { const f = ((q.t % E.PPQ) + E.PPQ) % E.PPQ; if ((q.lane === HH || q.lane === K) && f > 250 && f < 400) xs.push(f); }); } return xs.length >= 8 ? clamp(xs.sort((a, b) => a - b)[xs.length >> 1], 290, 370) : 320; };
E.minorish = (c) => !!(c && /^m/.test(c.q) && !/^maj/i.test(c.q) || c && c.q === 'dim');
E.bluesBass = function (notes, song, R, hear) {
  if (!song.arr || song.bassStyle || E.meter(song).steps !== 16 || !notes.length) return notes;
  const BT = E.barTicks(song), Q4 = E.PPQ, total = E.totalBars(song), late = E.shuffleSpot(song, hear), sub = [0, late / 2, late], pos = (p) => Math.floor(p / 3) * Q4 + sub[p % 3], tpms = song.bpm / 60 * Q4 / 1000;
  const h = rng(hash(song.seed, 'blueshand')), mix = (a) => a.map((x) => [h(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), homes = mix(E.BLUES_HOME), drive = mix(E.BLUES_DRIVE.slice(0, 3)), talk = mix(E.BLUES_TALK), lay = 7 + h() * 9, dirt = 0.55 + h() * 0.4, boogie = h.chance(0.45);
  const by = {}, out = notes.filter((n) => n.ks); notes.forEach((n) => { if (!n.ks) { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); } });
  const root = (c) => { let r = c.root; while (r < 33) r += 12; while (r > 44) r -= 12; return r; };
  for (let b = 0; b < total; b++) { const old = by[b]; if (!old || !old.length) continue; const at = E.sectionAt(song, b), sec = at && at.s, k = at ? at.inBar : 0, si = at ? at.i : 0;
    const ctx = at && R.res(si).ctxChords, c = ctx && ctx.bars[k % song.L]; if (!c || b === total - 1 || !E.machineish(song, sec, 'bass') || E.barOwnOf(song, sec, 'bass', k) || E.barOwnOf(song, sec, 'chords', k)) { out.push(...old); continue; }
    const type = sec.type, hot = type === 'chorus' || type === 'drop', calm = type === 'intro' || type === 'break' || type === 'outro', nxAt = E.sectionAt(song, b + 1), nb = nxAt && R.res(nxAt.i).ctxChords, nc = nb ? nb.bars[nxAt.inBar % song.L] : c, occ = E.occOf(song, si), ph = Math.floor(k / 4), q = k % 4, r = rng(hash(song.seed, 'bluesbar', si, k)), pr = rng(hash(song.seed, 'bluesphrase', type, occ, ph));
    // the phrase: home, its brother, home, and an answer; the second time a verse comes one of the two has changed
    const A = homes[(hot ? 3 : 0) + (occ > 0 && !hot ? occ % 2 : 0)], B2 = homes[(hot ? 4 : 2) + (ph % 3 === 2 && !hot ? 3 : 0)];
    let cell; if (k % 12 === 11 && !calm) cell = E.BLUES_TURN[(hash(song.seed, 'turn') + occ + Math.floor(k / 12)) % E.BLUES_TURN.length];
    else if (type === 'break') cell = q === 3 ? talk[(ph + 2) % talk.length] : q === 1 ? [[0, 0, 7]] : E.BLUES_HOME[6];
    else if (calm) cell = q === 3 ? B2 : q % 2 ? [[0, 0, 5.5], [11, 7, 0.9]] : [[0, 0, 8]];
    else if (q === 3) cell = talk[(ph + occ * 2 + (hot ? 3 : 0)) % talk.length];
    else if (hot) cell = boogie && ph % 3 === 1 ? E.BLUES_DRIVE[3] : q === 1 && pr.chance(0.5) ? A : drive[(ph + occ) % 3 === 2 && q === 1 ? 1 : q % 2 ? 1 : 0];
    else cell = q % 2 ? B2 : A;
    const low = root(c), third = E.minorish(c) ? 3 : 4, moves = nc.root !== c.root; let ev = cell.map(([p, d, l, how]) => ({ p, d: d === 'T' ? third : d, l, how, slideFrom: 1 }));
    if (E.minorish(c)) ev.forEach((x) => { if (x.d === 9) x.d = 10; }); if (/M7/.test(c.q)) ev.forEach((x) => { if (x.d === 10 || x.d === -2) x.d -= 1; }); if (c.q === 'dim' || c.q === 'm7b5') ev.forEach((x) => { if (x.d === 7) x.d = 6; if (x.d === -5) x.d = -6; }); // no bright sixth in a minor blues
    if (moves) { const to = (() => { let z = root(nc); while (z - low > 7) z -= 12; while (low - z > 7) z += 12; return z - low; })(), way = r.pick(to > 0 ? [[-2, -1], [-1], [-3, -2, -1], [-2, -1]] : [[2, 1], [1], [-1], [3, 2, 1]]); const from = way.length === 3 ? 9 : way.length === 2 ? 9 : 11; // sneaking up on the next chord
      ev = ev.filter((x) => x.p < from); ev.forEach((x) => { if (x.p + x.l > from) x.l = Math.max(0.5, from - x.p - 0.1); }); way.forEach((w2, i) => ev.push({ p: way.length === 3 ? 9 + i : way.length === 2 ? (i ? 11 : 9) : 11, d: to + w2, l: way.length === 2 && !i ? 1.7 : 0.9, how: i === way.length - 1 && r.chance(0.3) ? 'a' : '' })); }
    const kicks = hear(b).filter((n) => n.lane === K && n.v >= 70).map((n) => n.t); // it leans with the foot: a kick nobody answers gets a short push now and then
    kicks.forEach((t) => { const p = [...Array(12).keys()].find((x) => Math.abs(pos(x) - t) < 50); if (p == null || p === 0 || ev.some((x) => Math.abs(x.p - p) < 1 || x.how !== 'g' && x.p < p && x.p + x.l > p + 1.5)) return; if (r.chance(hot ? 0.55 : 0.3)) ev.push({ p, d: 0, l: 0.8, how: '' }); });
    ev = ev.filter((x) => x.how !== 'g' || r.chance(dirt)).sort((a, z) => a.p - z.p);
    const g = E.arcGain(song, b), sw = (hot ? 97 : calm ? 80 : 89) + occ * 2 + [0, -2, 1, 4][q]; let xs = [];
    ev.forEach((x, i) => { const nx = ev[i + 1], end = nx ? pos(nx.p) : BT; let t = pos(x.p), p = low + x.d; while (p > 55) p -= 12; while (p < 28) p += 12;
      const kick = kicks.some((z) => Math.abs(z - t) < 40), v = x.how === 'g' ? 30 + r.int(12) : clamp(Math.round((sw + (x.p === 0 ? 9 : x.p % 3 === 0 ? 2 : -5) + (x.how === 'a' ? 17 : 0) + (kick ? 4 : 0) + r.int(9) - 4) * g), 48, 124), d = Math.min(x.l * 160, end - t - 6);
      const off = (x.how === 'a' ? lay * 0.3 : x.how === 'g' ? lay * 0.5 : x.p === 0 ? lay * 0.7 : lay) * tpms + (r() - 0.5) * 7 * tpms; t = Math.max(0, Math.round(t + off));
      if (x.how === 's') xs.push({ t: Math.max(0, t - E.GRACE(song)), d: Math.max(35, Math.round(44 * tpms)), p: p - 1, v: Math.round(v * 0.78) }); // the slide: the half step below melts into it
      xs.push({ t, d: Math.max(40, Math.round(x.how === 'g' ? 45 : d)), p, v }); });
    const A2 = E.arrangeOf(song, si), endK = E.endingOf(song, si, k); if (A2 && A2.stoptime && k < A2.stoptime) xs = E.stopNotes('bass', xs, 'hit', BT); else if (endK && E.STOPS.includes(endK)) xs = E.stopNotes('bass', xs, endK, BT);
    xs.forEach((n) => out.push(Object.assign(n, { t: n.t + b * BT }))); }
  const res = out.sort((a, z) => a.t - z.t); for (let i = 0; i < res.length - 1; i++) if (!res[i].ks && !res[i + 1].ks && res[i].t + res[i].d > res[i + 1].t - 4) res[i].d = Math.max(30, res[i + 1].t - res[i].t - 4);
  return res;
};
// the guitar answers where the singer would breathe: the end of every four bars of a verse. Say it, say it again with another ending, then say something else
E.BLUES_LICKS = [
  [[2, 10, 0.9], [3, 12, 1.8, 'b'], [5, 10, 0.9], [6, 7, 0.9], [7, 5, 0.9], [8, 3, 0.9], [9, 0, 2.6]], [[0, 12, 0.9], [1, 15, 1.8, 'b'], [3, 12, 0.9], [4, 10, 0.9], [5, 12, 4]],
  [[3, 7, 0.9], [4, 6, 0.9], [5, 5, 0.9], [6, 3, 1.8, 'b'], [8, 0, 3.4]], [[2, 15, 0.8, 'b'], [3, 15, 0.9], [4, 12, 0.9], [5, 10, 1.8], [7, 12, 3.5]], [[4, 10, 0.9], [5, 12, 5, 'b']],
  [[3, 3, 0.9], [4, 5, 0.9], [5, 7, 2.6, 'b'], [8, 10, 0.9], [9, 7, 2.4]], [[0, 7, 0.9], [2, 10, 0.9], [3, 12, 0.9], [5, 12, 0.6], [6, 15, 2.8, 'b'], [9, 12, 2.5]]];
E.bluesLicks = function (notes, song, R, hear, mel) {
  if (!song.arr || song.voice || E.meter(song).steps !== 16 || song.parts.melody.mode === 'yours') return notes;
  const BT = E.barTicks(song), Q4 = E.PPQ, late = E.shuffleSpot(song, hear), sub = [0, late / 2, late], pos = (p) => Math.floor(p / 3) * Q4 + sub[p % 3], tpms = song.bpm / 60 * Q4 / 1000, h = rng(hash(song.seed, 'licks')), order = E.BLUES_LICKS.map((x) => [h(), x]).sort((a, z) => a[0] - z[0]).map((x) => x[1]);
  let tonic = song.key.root; while (tonic < 58) tonic += 12; while (tonic > 67) tonic -= 12; const sung = {}, have = {}, out = notes.slice(); mel.forEach((n) => { for (let b = Math.floor((n.t + 45) / BT); b <= Math.floor((n.t + n.d - 60) / BT); b++) sung[b] = (sung[b] || 0) + 1; }); notes.forEach((n) => { if (!n.ks) have[Math.floor((n.t + 45) / BT)] = 1; });
  song.sections.forEach((sec, si) => { if (sec.type !== 'verse' || !E.machineish(song, sec, 'answer') || sec.play && sec.play.answer === false) return; const a = E.sectionStart(song, si), occ = E.occOf(song, si);
    for (let k = 3; k < sec.bars; k += 4) { const b = a + k, r = rng(hash(song.seed, 'lick', si, k)); if (sung[b] || have[b] || E.barOwnOf(song, sec, 'answer', k) || E.endingOf(song, si, k) || !r.chance(0.86)) continue;
      const line = Math.floor(k / 4) % 3, turn = Math.floor(k / 12) + occ, src = order[(line === 2 ? 1 + turn * 2 : turn * 2) % order.length], ctx = R.res(si).ctxChords, c = ctx && ctx.bars[k % song.L], pcs = c ? E.chordPcs(c) : null;
      src.forEach(([p, d, l, how], i) => { const last = i === src.length - 1; let q = tonic + d; if (last && pcs) { if (line === 1) q = E.snapTo(q + 3, pcs, 4); else q = E.snapTo(q, pcs, 2); } while (q > 82) q -= 12; const t = Math.round(a * BT + k * BT + pos(p) + (9 + r() * 8) * tpms), v = clamp(76 + (how ? 9 : 0) + (last ? 4 : 0) + (p % 3 === 0 ? 4 : -3) + r.int(9) - 4 + (line === 2 ? 4 : 0), 45, 108);
        if (how === 'b') out.push({ t: t - Math.round(52 * tpms), d: Math.round(50 * tpms), p: q - 1, v: Math.round(v * 0.76) }); // bent up into the note
        out.push({ t, d: Math.max(50, Math.round(l * 160 - 8)), p: q, v }); }); } });
  return out.sort((x, y) => x.t - y.t);
};
/* ---------- soul: one hero, few voices, change with a reason, one secret, one silence, from a simmer to a boil ----------
   (Dec 25 2026, his raw words on house 041: "this is not house, this is mediocre tinkering in the margin", and: "more mystery, minimal is sometimes maximal, more spirited, human everywhere,
   give it all the Nina Simone spirit"). Counted that night: 8 to 10 voices at once in every chorus, and hardly a bar in which nothing changed. So this layer mostly takes away.
   A loop is found once and then left alone, with the same touch and the same timing every time, the way a player who believes in it plays it. Something only turns in the bar before
   something happens. Every genre has its own hero and its own order of who may come in; every song shuffles the rest of the cast. Bars, lanes and sections he made or set himself pass untouched.
   v and b: who stands first in a verse and in a big part; n: how many voices in a verse, the first big part and the last one; beat, mel, chord, bass: how long the loop is (0 leaves the part as it is);
   turn: every how many bars a played band may look up; secret: line = a voice heard once, tone = the hero finds one new note, alone = the hero by itself for a moment; cut: from which sixteenth the silence falls */
E.SOUL = {
  house: { hero: 'bass', v: ['bass', 'K', 'S', 'H'], b: ['bass', 'K', 'H', 'S'], rest: ['chords', 'melody', 'P', 'pad'], n: [4, 5, 7], beat: 2, mel: 4, chord: 4, bass: 4, turn: 0, secret: ['line'], cut: [8, 8, 0, 12], bare: 1 },
  techno: { hero: 'melody', sizzle: 0.5, v: ['K', 'bass', 'H', 'melody'], b: ['melody', 'K', 'bass', 'H'], rest: ['S', 'P', 'chords', 'pad'], n: [4, 5, 6], beat: 2, mel: 4, chord: 4, bass: 4, turn: 0, secret: ['tone', 'tone', 'line'], cut: [8, 0, 12], bare: 1 },
  acid: { hero: 'bass', sizzle: 0.65, v: ['bass', 'K', 'H'], b: ['bass', 'K', 'H'], rest: ['S', 'P', 'melody', 'chords'], n: [3, 4, 6], beat: 2, mel: 0, chord: 4, bass: 0, turn: 0, secret: ['alone', 'line'], cut: [8, 0, 12], bare: 1 },
  breakbeat: { hero: 'beat', v: ['K', 'S', 'H', 'bass'], b: ['K', 'S', 'H', 'bass'], rest: ['chords', 'melody', 'P', 'pad'], n: [5, 6, 7], beat: 2, mel: 4, chord: 4, bass: 4, turn: 8, secret: ['line', 'alone'], cut: [8, 12] },
  dnb: { hero: 'beat', hats: 'own', v: ['K', 'S', 'H', 'bass'], b: ['K', 'S', 'H', 'bass'], rest: ['pad', 'melody', 'chords', 'P'], n: [5, 5, 7], beat: 4, mel: 8, chord: 4, bass: 8, turn: 8, secret: ['line'], cut: [8, 0, 12] },
  hiphop: { hero: 'chords', v: ['K', 'S', 'chords', 'bass'], b: ['K', 'S', 'bass', 'chords'], rest: ['H', 'melody', 'P', 'pad'], n: [5, 6, 7], beat: 2, mel: 4, chord: 4, bass: 4, turn: 4, secret: ['line'], cut: [8, 12], drop: 1 },
  newwave: { hero: 'melody', v: ['K', 'S', 'bass', 'H', 'chords'], b: ['melody', 'K', 'S', 'bass', 'H'], rest: ['chords', 'pad', 'P'], n: [5, 6, 7], beat: 2, mel: 4, chord: 4, bass: 4, turn: 4, secret: ['line'], cut: [8, 12] },
  synthwave: { hero: 'chords', v: ['chords', 'K', 'S', 'bass'], b: ['chords', 'K', 'S', 'bass', 'melody'], rest: ['pad', 'H', 'P'], n: [4, 6, 8], beat: 2, mel: 8, chord: 4, bass: 4, turn: 8, secret: ['line'], cut: [8, 12] },
  pop: { hero: 'melody', v: ['melody', 'K', 'S', 'bass', 'chords'], b: ['melody', 'K', 'S', 'bass', 'H', 'chords'], rest: ['pad', 'P', 'answer'], n: [5, 7, 9], beat: 2, mel: 8, chord: 4, bass: 4, turn: 8, secret: ['line'], cut: [8, 12] },
  rock: { hero: 'chords', breath: 0, v: ['K', 'S', 'bass', 'melody', 'H'], b: ['chords', 'K', 'S', 'bass', 'H', 'melody'], rest: ['answer', 'pad'], n: [4, 6, 7], beat: 4, mel: 8, chord: 4, bass: 4, turn: 8, secret: ['alone'], cut: [8, 12], quiet: 0.84 },
  punk: { hero: 'chords', breath: 0, v: ['K', 'S', 'chords', 'bass', 'H'], b: ['K', 'S', 'chords', 'bass', 'H', 'melody'], rest: [], n: [5, 6, 6], beat: 2, mel: 8, chord: 4, bass: 4, turn: 8, secret: ['alone'], cut: [12, 8] },
  blues: { hero: 'bass', breath: 0, v: ['bass', 'K', 'S', 'H', 'melody', 'answer'], b: ['bass', 'K', 'S', 'H', 'melody', 'answer'], rest: ['chords', 'pad'], n: [6, 7, 8], beat: 4, mel: 0, chord: 0, bass: 0, turn: 12, secret: ['alone'], cut: [6], talk: 1 }
};
/* one part listening to another: the same question about the same song is answered once (read only; the last few answers are kept) */
E.soulEar = function (orig, part, opts) { const key = part + '|' + E.ENSEMBLE + '|' + (opts && opts.polished ? 1 : 0) + '|' + JSON.stringify(orig), c = E.soulEar.kept = E.soulEar.kept || []; const hit = c.find((x) => x[0] === key); if (hit) return hit[1]; const xs = E.renderSong(orig, part, Object.assign({}, opts, { inner2: 1 })); c.unshift([key, xs]); if (c.length > 6) c.pop(); return xs; };
E.soulOn = (song) => !!(song && song.arr && !song.noSoul && !song.dgm && E.SOUL[song.genre] && song.meter === '4/4' && E.meter(song).steps === 16);
// a section he set by hand, a bar he drew, a lane or part he switched off: hands off
E.soulPass = (song, sec, k, part) => !E.machineish(song, sec, part) || !!E.barOwnOf(song, sec, part, k) || !!(sec.laneOff && sec.laneOff[k]) || !!(sec.arr && Object.keys(sec.arr).some((q) => sec.arr[q] && sec.arr[q] !== 'auto'));
E.soulPlan = function (song) {
  const C = E.SOUL[song.genre], S = song.sections, big = E.bigOnes(song), top = big.length ? big[big.length - 1] : -1, r = rng(hash(song.seed, 'soul', song.genre)), mode = (p) => (['bass', 'chords', 'pad', 'melody', 'answer'].includes(p) ? song.parts[p] && song.parts[p].mode !== 'off' : song.parts.beat.mode !== 'off');
  const rest = C.rest.map((x, i) => [r() + i * 0.22, x]).sort((a, z) => a[0] - z[0]).map((x) => x[1]), order = (first) => first.concat(rest.filter((x) => !first.includes(x))).filter(mode), total = E.totalBars(song), bars = [], U = song.L === 12 ? 12 : 8;
  let b0 = 0; const starts = []; S.forEach((sec, i) => { starts[i] = b0; const isBig = big.includes(i), kind = isBig ? 'big' : sec.type === 'verse' || sec.type === 'prechorus' ? 'verse' : 'calm', at = big.indexOf(i), P = Math.max(1, Math.round(sec.bars / U)), firstV = sec.type === 'verse' && E.occOf(song, i) === 0;
    const who = order(isBig ? C.b : C.v), nB = kind === 'verse' ? C.n[0] + (firstV ? 0 : 1) : big.length > 1 ? Math.round(C.n[1] + (C.n[2] - C.n[1]) * at / (big.length - 1)) : C.n[2], n = Math.min(who.length, nB);
    const rh = rng(hash(song.seed, 'hatbreath', i)), airy = kind !== 'calm' && P >= 3 && C.breath !== 0 && rh() < 0.7 ? 1 + rh.int(Math.max(1, P - 2)) : -1;
    for (let k = 0; k < sec.bars; k++) { const ph = Math.min(P - 1, Math.floor(k / U)); let m = n, sw = false; if (kind !== 'calm' && P > 1) { if (ph === 0 && !(isBig && i === top)) m = Math.max(3, n - 1); if (P >= 3 && ph === P - 1 && i === top) m = Math.min(who.length, n + 1); if (P >= 4 && ph === P - 2 && who.length > n) sw = true; }
      const cast = kind === 'calm' ? null : new Set(who.slice(0, m)); if (cast && sw && who[m]) { cast.delete(who[m - 1]); cast.add(who[m]); } if (cast && ph === airy && cast.has('H') && (P >= 4 || k % U < U / 2)) cast.delete('H');
      bars.push({ b: b0 + k, i, k, sec, kind, ph, P, cast, big: isBig, top: i === top, last: k === sec.bars - 1, turn: false, ev: 0, heat: kind === 'big' ? 0.55 + 0.45 * (big.length > 1 ? (at + (k / sec.bars) * 0.6) / (big.length - 0.4) : k / sec.bars) : kind === 'verse' ? 0.34 + 0.1 * k / sec.bars + (firstV ? 0 : 0.08) : 0.4 }); }
    b0 += sec.bars; });
  // the secret: once in the song, late
  const kinds = C.secret, kind = r.pick(kinds); let secret = null; if (top >= 0) { const sec = S[top], P = Math.max(1, Math.round(sec.bars / 8)), brk = S.map((x, i) => i).filter((i) => S[i].type === 'break' && i < top && S[i].bars >= 8).pop();
    if (kind === 'line' && mode('answer')) secret = brk != null && r() < 0.4 ? { kind, from: starts[brk] + S[brk].bars - 8, bars: 8 } : sec.bars >= 12 ? { kind, from: starts[top] + (P >= 3 ? 8 * Math.floor(P / 2) : sec.bars >= 16 ? 8 : 4), bars: sec.bars >= 16 ? 8 : 4 } : { kind, from: starts[top], bars: Math.min(8, sec.bars) };
    else if (kind === 'tone') secret = { kind, from: starts[top] + 8 * Math.floor(P / 2), bars: sec.bars - 8 * Math.floor(P / 2) };
    else if (kind === 'alone' && sec.bars >= 8) { const k0 = P >= 2 ? U * (Math.max(1, P - 1)) : 4, len = song.genre === 'punk' || song.genre === 'blues' || sec.bars < 12 ? 2 : 4; if (k0 + len < sec.bars) secret = { kind, from: starts[top] + k0, bars: len }; } }
  if (secret && secret.kind === 'alone') for (let b = secret.from; b < secret.from + secret.bars; b++) if (bars[b] && bars[b].cast) { bars[b].cast = new Set([C.hero === 'beat' ? 'K' : C.hero].concat(C.hero === 'beat' ? ['S'] : [])); bars[b].alone = true; }
  // a bar turns only when the next one brings or loses somebody, when a part ends, or when a played band looks up
  bars.forEach((x, b) => { const y = bars[b + 1]; if (!y) return; let w = 0; if (x.cast && y.cast && x.i === y.i) { y.cast.forEach((q) => { if (!x.cast.has(q)) w += 1.4; }); x.cast.forEach((q) => { if (!y.cast.has(q)) w += 1.2; }); } x.ev = w; x.turn = x.last || w > 0 || !!(C.turn && x.k % C.turn === C.turn - 1); });
  // one silence, right before the biggest part
  let cut = null; if (top > 0) { const b = starts[top] - 1, from = r.pick(C.cut); if (bars[b] && S[bars[b].i].bars >= 4) cut = { b, from }; }
  return { C, bars, big, top, starts, secret, cut, total, U, lift: E.liftOf ? E.liftOf(song) : null };
};
E.HOLDCAT = (song) => { const kit = E.kitOf ? E.kitOf(song) : null, f = kit ? kit.fold : null; return (l) => { const x = l > 7 ? (f && f[l] != null ? f[l] : PC) : l; return x <= K2 ? 'K' : x === SN || x === CP ? 'S' : x === HH || x === OH ? 'H' : x === PC ? 'P' : l > 7 && kit && /ride/i.test(kit.names[l] || '') ? 'H' : 'C'; }; };
E.SOULWHO = ['H', 'bass', 'chords', 'melody', 'pad', 'P', 'S', 'K'];
// find the loop that is most itself and leave it alone
E.soulHold = function (notes, song, R, plan, part, H, cat, keep) {
  const BT = E.barTicks(song), L = song.L, by = {}, sig = {}; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const lift = (i) => (part !== 'beat' && plan.lift && i >= plan.lift.from ? plan.lift.by : 0), pitched = part !== 'beat'; if (pitched) H = Math.max(H, L); while (pitched && H % L) H++;
  const chords = {}, ck = (i) => (chords[i] = chords[i] || (() => { if (!pitched) return ''; try { const x = R.res(i).ctxChords; return x && x.bars ? x.bars.map((c) => (c ? c.root + c.q : '-')).join() : ''; } catch (e) { return ''; } })());
  const key = (x) => x.kind + (x.kind === 'calm' || !x.big ? x.sec.type : '') + (pitched ? ck(x.i) : x.top && x.k >= x.sec.bars / 2 ? 'boil' : ''), S = (b) => (sig[b] != null ? sig[b] : (sig[b] = by[b] ? by[b].map((n) => Math.round((n.t - b * BT) / 60) + ':' + (n.lane != null ? n.lane : n.p - lift(plan.bars[b].i))).sort().join() : ''));
  const groups = {}; plan.bars.forEach((x) => { if (x.k % H || x.k + H > x.sec.bars) return; if (E.soulPass(song, x.sec, x.k, part)) return; (groups[key(x)] = groups[key(x)] || []).push(x.b); });
  const best = {}, other = {}, hero = part === plan.C.hero; for (const g of Object.keys(groups)) { const w = groups[g], cnt = {}; w.forEach((b) => { for (let j = 0; j < H; j++) { const q = j + '|' + S(b + j); cnt[q] = (cnt[q] || 0) + 1; } });
    let top = null, bs = -1; w.forEach((b, o) => { let s = 0, have = 0; for (let j = 0; j < H; j++) { const y = S(b + j); if (y) { have++; s += cnt[j + '|' + y] * (plan.bars[b + j].turn ? 0.5 : 1); } } const body = Math.min(1, [...Array(H).keys()].reduce((a, j) => a + (by[b + j] || []).length, 0) / H / 4); s = have >= H / 2 ? (s + have * 0.5) * (part === 'beat' && cat.now === 'H' ? 0.35 + 0.65 * body : 1) - o * 0.01 : have * 0.1; if (s > bs) { bs = s; top = b; } }); if (top != null && bs > 0) { best[g] = top; const sTop = [...Array(H).keys()].map((j) => S(top + j)).join('/'); let t2 = null, b2 = -1; w.forEach((b) => { const x = [...Array(H).keys()].map((j) => S(b + j)); if (x.join('/') === sTop || x.filter(Boolean).length < H / 2 || plan.bars[b + H - 1].turn && H < 8) return; const sc = x.reduce((a, y, j) => a + (y ? cnt[j + '|' + y] : 0), 0); if (sc > b2) { b2 = sc; t2 = b; } }); if (t2 != null) other[g] = t2; } }
  const out = []; plan.bars.forEach((x) => { const b = x.b, own = by[b] || []; if (E.soulPass(song, x.sec, x.k, part)) { out.push(...own); return; } const again = !hero && x.kind !== 'calm' && E.occOf(song, x.i) % 2 === 1 && other[key(x)] != null && (hash(song.seed, 'again', x.i) % 5 === E.SOULWHO.indexOf(part === 'beat' ? cat.now || 'H' : part) % 5), src = again ? other[key(x)] : best[key(x)], held = src != null ? (by[src + (x.k % H)] || []) : null;
    if (keep && keep(x, own)) { out.push(...own); return; } if (x.kind === 'calm' && (pitched || !own.length || x.sec.type === 'build' || x.sec.type === 'break')) { out.push(...own); return; } /* an intro keeps its own way of coming in */ if (src == null || (x.turn && own.length)) { out.push(...own); return; }
    const d = (b - src - (x.k % H)) * BT, up = pitched ? lift(x.i) - lift(plan.bars[src].i) : 0; held.forEach((n) => out.push(Object.assign({}, n, { t: n.t + d }, up && n.p != null && !n.ks ? { p: n.p + up } : null))); });
  return out;
};
/* a hat that says next to nothing cannot carry a room: when the loop is nearly empty, the song gets one offbeat hand of its own, the same one all night (some songs stay bare on purpose) */
E.soulSizzle = function (ns, song, plan, cat) { const r = rng(hash(song.seed, 'sizzle')); if (!plan.C.sizzle || r() >= plan.C.sizzle) return ns; const BT = E.barTicks(song), hand = r.pick([[[2, 1], [6, 1], [10, 1], [14, 1]], [[2, 0], [6, 0], [10, 0], [14, 1]], [[2, 0], [6, 1], [10, 0], [14, 1]], [[6, 1], [14, 1]], [[2, 1], [10, 1], [13, 0]], [[2, 0], [5, 0], [6, 1], [10, 0], [14, 1]]]), touch = hand.map((x) => (x[1] ? 82 : 66) + r.int(12)), late = 4 + r.int(9), by = {}; ns.forEach((n) => { if (cat(n.lane) !== 'H') return; const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); }); const out = [], gone = new Set();
  plan.bars.forEach((x) => { if (x.kind === 'calm' || !x.cast || !x.cast.has('H') || E.soulPass(song, x.sec, x.k, 'beat')) return; const own = by[x.b] || [], solid = own.filter((n) => n.v >= 50); if (solid.length >= 3) return; const busy = own.filter((n) => n.v < 50).length; own.forEach((n) => { if (n.v >= 50 || busy > 5) gone.add(n); }); const taken = new Set(own.filter((n) => !gone.has(n)).map((n) => Math.round((n.t - x.b * BT) / E.STEP))); hand.forEach((h, i) => { if (x.last && h[0] > 9) return; if (taken.has(h[0])) own.filter((n) => Math.round((n.t - x.b * BT) / E.STEP) === h[0]).forEach((n) => gone.add(n)); out.push({ t: x.b * BT + h[0] * E.STEP + late, lane: h[1] ? OH : HH, v: touch[i] }); }); });
  return gone.size || out.length ? ns.filter((n) => !gone.has(n)).concat(out) : ns; };
E.soulCast = (notes, song, plan, part, who) => { const BT = E.barTicks(song); return notes.filter((n) => { const x = plan.bars[Math.floor((n.t + 45) / BT)]; if (!x || !x.cast || E.soulPass(song, x.sec, x.k, part)) return true; const w = who(n); return w === 'C' ? x.k === 0 && !x.alone : x.cast.has(w); }); };
E.soulHeat = (notes, song, plan, part) => { const BT = E.barTicks(song), C = plan.C; return notes.map((n) => { const x = plan.bars[Math.floor((n.t + 45) / BT)]; if (!x || n.ks || E.soulPass(song, x.sec, x.k, part)) return n; let g = 0.9 + 0.17 * x.heat; if (C.quiet && x.kind === 'verse') g *= C.quiet; if (part === C.hero && x.kind !== 'calm') g *= 1.03; return Object.assign({}, n, { v: clamp(Math.round(n.v * g), 18, 126) }); }); };
E.soulCut = function (notes, song, plan) { const c = plan.cut; if (!c) return notes; const x = plan.bars[c.b]; if (E.PARTS.some((p) => song.parts[p].mode !== 'off' && E.soulPass(song, x.sec, x.k, p))) return notes; const BT = E.barTicks(song), a = c.b * BT + c.from * E.STEP - 20, z = (c.b + 1) * BT - 45; return notes.filter((n) => n.ks || !(n.t >= a && n.t < z)).map((n) => (!n.ks && n.t < a && n.t + n.d > a ? Object.assign({}, n, { d: Math.max(30, a - n.t) }) : n)); };
// the chords as they are at a bar, lift included
E.soulChord = (song, R, plan, b) => { const x = plan.bars[b]; if (!x) return null; let c = null; try { const y = R.res(x.i).ctxChords; c = y && y.bars[x.k % song.L]; } catch (e) { c = null; } if (!c) return null; const up = plan.lift && x.i >= plan.lift.from ? plan.lift.by : 0; return { root: (c.root + up) % 12, pcs: E.chordPcs(c).map((p) => (p + up) % 12), minor: E.minorish(c), up }; };
E.soulKey = (song, up) => { const sc = E.SCALES[song.key.scale] || E.SCALES.minor; return (p) => sc.includes((((p - song.key.root - (up || 0)) % 12) + 12) % 12); };
// the secret line: one slow voice above everything, a question and an answer, and gone again
E.secretLine = function (song, R, plan) {
  const s = plan.secret, out = []; if (!s || s.kind !== 'line') return out; const BT = E.barTicks(song), ST = E.STEP, r = rng(hash(song.seed, 'secret')), cell = r.pick([[[0, 11], [4, 11]], [[2, 9], [0, 14]], [[0, 7, 10, 5], [2, 13]], [[6, 9], [0, 7, 8, 7]], [[0, 14], [6, 5, 12, 3]]]), arch = r.pick([[0, 1, 2, -1], [0, 2, -1, -1], [0, -1, 2, 1], [0, 1, -2, 1]]); let p = 76 + r.int(5);
  for (let q = 0; q < s.bars; q++) { const b = s.from + q, c = E.soulChord(song, R, plan, b), x = plan.bars[b]; if (!c || !x || E.soulPass(song, x.sec, x.k, 'answer')) continue; const near = (from, dir) => { const xs = []; for (let k = 69; k <= 88; k++) if (c.pcs.includes(k % 12)) xs.push(k); xs.sort((a, z) => Math.abs(a - from) - Math.abs(z - from)); return (dir ? xs.find((k) => (k - from) * dir > 0) : xs[0]) || xs[0]; };
    p = near(p, arch[q % 4] === 0 ? 0 : Math.sign(arch[q % 4])); if (Math.abs(arch[q % 4]) > 1) p = near(p, Math.sign(arch[q % 4])); if (q === s.bars - 1) { let e = p; while (e % 12 !== c.root) e--; p = e < 67 ? e + 12 : e; }
    const y = cell[q % 2]; for (let j = 0; j < y.length; j += 2) out.push({ t: b * BT + y[j] * ST + 6, d: y[j + 1] * ST - 20, p: j ? near(p, r() < 0.5 ? 1 : -1) : p, v: 60 + Math.round(12 * q / s.bars) + (j ? -6 : 0) }); }
  return out;
};
// techno: the motif finds one tone it did not have before, always on the same place
E.secretTone = function (notes, song, plan) {
  const s = plan.secret; if (!s || s.kind !== 'tone' || !notes.length) return notes; const BT = E.barTicks(song), had = new Set(notes.map((n) => n.p % 12)), inK = E.soulKey(song, 0), r = rng(hash(song.seed, 'newtone')), root = song.key.root, cand = [3, 10, 7, 5, 8, 2, 9, 4].map((x) => (root + x) % 12).filter((pc) => !had.has(pc) && inK(pc)); if (!cand.length) return notes;
  const pc = cand[r() < 0.6 ? 0 : r.int(Math.min(3, cand.length))], cnt = {}; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); if (b < s.from) return; const q = b % 2 * 16 + Math.round((n.t - b * BT) / E.STEP); cnt[q] = (cnt[q] || 0) + 1; }); const spots = Object.keys(cnt).map(Number).filter((q) => q % 16 && q >= 8).sort((a, z) => cnt[z] - cnt[a]).slice(0, 4); if (!spots.length) return notes; const spot = r.pick(spots);
  return notes.map((n) => { const b = Math.floor((n.t + 45) / BT); if (b < s.from || b >= s.from + s.bars || b % 2 * 16 + Math.round((n.t - b * BT) / E.STEP) !== spot) return n; let p = n.p; for (let k = 0; k < 7; k++) { if ((n.p + k) % 12 === pc) { p = n.p + k; break; } if ((n.p - k) % 12 === pc) { p = n.p - k; break; } } return Object.assign({}, n, { p, v: Math.min(124, n.v + 6) }); });
};
// bass and chords as two hands that talk: a stab that falls together with the bass moves into the nearest hole
E.TWO_HANDS = new Set(['techno', 'hiphop', 'breakbeat', 'dnb', 'pop']);
E.soulAnswer = function (notes, song, plan, bass) {
  const BT = E.barTicks(song), ST = E.STEP, on = {}, by = {}; bass.forEach((n) => { if (n.ks || n.v <= 45 || n.d < 70) return; const b = Math.floor((n.t + 45) / BT); (on[b] = on[b] || new Set()).add(Math.round((n.t - b * BT) / ST)); }); notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); }); const out = [];
  for (const q of Object.keys(by)) { const b = +q, x = plan.bars[b], ns = by[b]; if (!x || x.kind === 'calm' || !on[b] || E.soulPass(song, x.sec, x.k, 'chords')) { out.push(...ns); continue; } const hit = {}; ns.forEach((n) => { const s = Math.round((n.t - b * BT) / ST); (hit[s] = hit[s] || []).push(n); }); const used = new Set(Object.keys(hit).map(Number)); let say = 0;
    for (const s of Object.keys(hit).map(Number).sort((a, z) => a - z)) { const g = hit[s], long = Math.max(...g.map((n) => n.d)) >= 6 * ST; let to = s; if (!long && on[b].has(s)) { const c = [1, -1, 2, -2, 3].map((d) => s + d).filter((d) => d > 0 && d < 16 && !on[b].has(d) && !used.has(d)); if (c.length) { to = c[0]; used.add(to); } } if (!long && say >= 3) continue; say++; g.forEach((n) => out.push(to === s ? n : Object.assign({}, n, { t: n.t + (to - s) * ST, d: Math.min(n.d, 2 * ST - 20) }))); } }
  return out;
};
/* a break without drums may be quiet, never dead: where nobody plays, one chord of the song keeps glowing, two bars at a time */
E.soulGlow = function (ns, song, part, R, plan, orig, opts) {
  const who = ['pad', 'chords', 'melody'].find((p) => song.parts[p] && song.parts[p].mode !== 'off'); if (part !== who || !ns.some((n) => !n.ks) || who === 'melody') return ns; const BT = E.barTicks(song), brk = plan.bars.filter((x) => x.sec.type === 'break' && !E.soulPass(song, x.sec, x.k, part)); if (!brk.length) return ns;
  const full = new Set(), mark = (xs) => xs.forEach((n) => { if (!n.ks) for (let b = Math.floor((n.t + 45) / BT); b <= Math.floor((n.t + n.d - BT / 4) / BT) || b === Math.floor((n.t + 45) / BT); b++) full.add(b); }); mark(ns); if (brk.every((x) => full.has(x.b))) return ns; ['bass', 'chords', 'melody', 'answer'].forEach((p) => { if (p !== part && song.parts[p] && song.parts[p].mode !== 'off') try { mark(E.soulEar(orig, p, opts)); } catch (e) { /* a part that cannot play is a part that is silent */ } });
  const ps = ns.filter((n) => !n.ks).map((n) => n.p).sort((a, z) => a - z), lo = ps[Math.floor(ps.length * 0.1)], hi = Math.max(lo + 11, ps[Math.floor(ps.length * 0.9)]), v = Math.round(ns.filter((n) => !n.ks).reduce((a, n) => a + n.v, 0) / ps.length * 0.72), out = ns.slice(); let last = null;
  brk.forEach((x) => { if (full.has(x.b)) return; const c = E.soulChord(song, R, plan, x.b); if (!c) return; const nx = plan.bars[x.b + 1], two = nx && nx.sec === x.sec && !full.has(x.b + 1), c2 = two ? E.soulChord(song, R, plan, x.b + 1) : null, same = c2 && c2.pcs.join() === c.pcs.join(), mid = last != null ? last : (lo + hi) / 2, pick = []; c.pcs.slice(0, 4).forEach((pc) => { let best = null; for (let p = lo; p <= hi; p++) if (p % 12 === pc && !pick.includes(p) && (best == null || Math.abs(p - mid) < Math.abs(best - mid))) best = p; if (best != null) pick.push(best); }); if (!pick.length) return;
    pick.sort((a, z) => a - z); last = pick.reduce((a, p) => a + p, 0) / pick.length; pick.forEach((p, i) => out.push({ t: x.b * BT + i * 9, d: (same ? 2 : 1) * BT - 60 - i * 9, p, v: clamp(v - i * 2 + (x.k % 4 === 0 ? 5 : 0), 24, 100) })); if (same) full.add(x.b + 1); });
  return out;
};
/* a song never opens on nothing: an intro bar in which nobody plays gets the first thing this beat has to say, softly (the kick in machine music, the hat or the kick elsewhere) */
E.soulOpen = function (ns, song, plan, cat, orig, opts) {
  if (E.soulOpen.busy) return ns; const BT = E.barTicks(song), by = {}; ns.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); }); const intro = plan.bars.filter((x) => x.sec.type === 'intro' && !by[x.b] && !E.soulPass(song, x.sec, x.k, 'beat')); if (!intro.length) return ns; const full = new Set(); E.soulOpen.busy = true;
  try { ['bass', 'chords', 'pad', 'melody', 'answer'].forEach((p) => { if (song.parts[p] && song.parts[p].mode !== 'off') E.soulEar(orig, p, opts).forEach((n) => { if (!n.ks) for (let b = Math.floor((n.t + 45) / BT); b <= Math.floor((n.t + n.d - 1) / BT); b++) full.add(b); }); }); } catch (e) { return ns; } finally { E.soulOpen.busy = false; }
  const dead = intro.filter((x) => !full.has(x.b)); if (!dead.length) return ns; const want = plan.C.bare ? ['K'] : ['H', 'K'], src = want.map((w) => plan.bars.find((x) => !x.turn && (by[x.b] || []).filter((n) => cat(n.lane) === w).length >= 2)).map((x, i) => x && [x.b, want[i]]).find(Boolean); if (!src) return ns; const cell = by[src[0]].filter((n) => cat(n.lane) === src[1]);
  return ns.concat(...dead.map((x, i) => cell.map((n) => Object.assign({}, n, { t: Math.max(0, n.t + (x.b - src[0]) * BT), v: clamp(Math.round(n.v * (plan.C.bare ? 0.86 : 0.62 + 0.05 * Math.min(4, i))), 20, 118) })))); };
E.soul = function (notes, song, part, R, orig, opts, hops) {
  if (song.genre === 'triphop') return part === 'beat' ? E.snareComes(notes, song) : notes; if (!E.soulOn(song)) return notes;
  const plan = E.soulPlan(song), C = plan.C, BT = E.barTicks(song); let ns = notes; if (part === 'beat') { if (!ns.length) return ns; const cat = E.HOLDCAT(song), cats = ['K', 'S', 'H', 'P', 'C'];
    if (song.genre === 'blues') ns = E.bluesDrums(ns, song, plan, cat); if (song.genre === 'house') ns = E.houseBeat(ns, song, plan, cat); else ns = cats.reduce((o, c) => { const x = ns.filter((n) => cat(n.lane) === c); if (c === 'C') return o.concat(x); cat.now = c; if (c === 'H' && C.hats === 'own') return o.concat(x); return o.concat(E.soulHold(x, song, R, plan, 'beat', C.beat, cat, c === 'K' && hops ? (y) => hops.has(y.b) : null)); }, []);
    if (C.sizzle) ns = E.soulSizzle(ns, song, plan, cat);
    const plays = {}; ns.forEach((n) => { const b = Math.floor((n.t + 45) / BT); if (cat(n.lane) === 'K' || cat(n.lane) === 'S' && n.v >= 80) plays[b] = (plays[b] || 0) + 1; }); ns = ns.filter((n) => { const b = Math.floor((n.t + 45) / BT), x = plan.bars[b]; if (!x || x.sec.type !== 'break' || E.soulPass(song, x.sec, x.k, 'beat')) return true; if (C.bare) return x.k >= x.sec.bars - 2 && (cat(n.lane) === 'K' || cat(n.lane) === 'S' && n.v >= 60); return plays[b] >= 2 || cat(n.lane) === 'C'; }); // the break is really empty: only the last two bars start walking again
    ns = E.soulCast(ns, song, plan, 'beat', (n) => cat(n.lane)); if (C.drop) ns = E.beatDrops(ns, song, plan); if (!opts.inner2) ns = E.soulOpen(ns, song, plan, cat, orig, opts); }
  else if (part === 'answer') { if (!C.talk && !(plan.C.rest.includes('answer') || C.b.includes('answer'))) ns = ns.filter((n) => { const x = plan.bars[Math.floor((n.t + 45) / BT)]; return n.ks || !!x && E.soulPass(song, x.sec, x.k, part); }); else ns = E.soulCast(ns, song, plan, part, () => 'answer'); if (plan.secret && plan.secret.kind === 'line') { const a = plan.secret.from * BT, z = a + plan.secret.bars * BT; ns = ns.filter((n) => n.t < a - 45 || n.t >= z).concat(E.secretLine(song, R, plan)); } }
  else { if (song.genre === 'house' && part === 'bass') ns = E.houseBass(ns, song, R, plan); else if (song.genre === 'house' && part === 'chords') ns = E.houseChords(ns, song, R, plan); else if (song.genre === 'synthwave' && part === 'chords') ns = E.arpHero(ns, song, R, plan); else { const H = part === 'bass' ? C.bass : part === 'melody' ? C.mel : C.chord; if (H) ns = E.soulHold(ns, song, R, plan, part, H); if (part === 'chords' && E.TWO_HANDS.has(song.genre)) { let bs = []; try { bs = E.soulEar(orig, 'bass', opts); } catch (e) { bs = []; } ns = E.soulAnswer(ns, song, plan, bs); } }
    if (part === 'melody') ns = E.secretTone(ns, song, plan); ns = E.soulCast(ns, song, plan, part, () => part); if (song.genre === 'house') ns = E.houseSwing(ns, song, plan, part); if (!opts.inner2) ns = E.soulGlow(ns, song, part, R, plan, orig, opts); }
  ns = E.soulCut(E.soulHeat(ns, song, plan, part), song, plan).map((n) => (n.t < 0 ? Object.assign({}, n, { t: 0 }) : n)); return ns.sort((a, z) => a.t - z.t);
};
/* ---------- house, from the ground up: an organ bass that believes in itself, a hat that carries, chords that answer in the holes ----------
   in the spirit of the records he named (Throw, Feel What You Want, Go), never a copy: every song invents its own riff */
E.HOUSE_FEET = [[0, 3, 6, 10, 14], [2, 3, 6, 10, 11, 14], [0, 3, 6, 9, 11, 14], [2, 5, 6, 10, 13, 14], [0, 2, 3, 7, 10, 14], [3, 6, 7, 10, 14, 15], [0, 3, 7, 10, 11, 14], [2, 6, 7, 10, 14], [0, 3, 6, 7, 11, 14], [2, 3, 7, 10, 13], [0, 6, 7, 10, 11, 14], [3, 6, 9, 10, 14]];
E.houseSw = (song) => rng(hash(song.seed, 'housesw')).pick([6, 10, 14, 18, 22]);
E.houseRiff = function (song) {
  const r = rng(hash(song.seed, 'organ')), a = r.int(E.HOUSE_FEET.length), A = E.HOUSE_FEET[a], B = E.HOUSE_FEET[(a + 1 + r.int(E.HOUSE_FEET.length - 1)) % E.HOUSE_FEET.length], col = r.pick([10, 10, 7, 'T', 5]), pop = 1 + r.int(A.length - 1), tail = r.pick([[7, 10], [10, 12], [5, 7], [-2, 0], ['T', 5], [12, 10]]);
  const say = (steps, second) => steps.map((s, i) => { const lastTwo = i - (steps.length - 2), nx = steps[i + 1] != null ? steps[i + 1] : 16; let d = i === pop ? 12 : i === (pop + 2) % A.length && i ? col : 0; if (second && lastTwo >= 0) d = tail[lastTwo]; return [s, d, nx - s >= 3 && (i === 0 || i === steps.length - 1 || s % 4 === 2) ? 1.7 : 0.8]; });
  const b2 = A.filter((s) => s < 8).concat(B.filter((s) => s >= 8)), one = say(A, false), two = say(b2, true), end = b2.filter((s) => s < 10).concat([11, 13, 14, 15].slice(0, 3)); return [one, two, one, say(end, true)];
};
E.houseBass = function (notes, song, R, plan) {
  if (song.bassStyle || !notes.length) return E.soulHold(notes, song, R, plan, 'bass', 4); const BT = E.barTicks(song), ST = E.STEP, sw = E.houseSw(song), riff = E.houseRiff(song), r = rng(hash(song.seed, 'organpedal')), by = {}, out = []; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const want = r() < 0.45, tonic = {}; song.sections.forEach((s, i) => { let n = 0; for (let k = 0; k < song.L; k++) { const c = E.soulChord(song, R, plan, plan.starts[i] + Math.min(k, s.bars - 1)); if (c && c.pcs.includes((song.key.root + c.up) % 12)) n++; } tonic[i] = want && n >= song.L * 0.7; }); // one deep note under moving chords, when the chords can carry it
  plan.bars.forEach((x) => { const own = by[x.b] || []; if (E.soulPass(song, x.sec, x.k, 'bass')) { out.push(...own); return; } const brk = x.sec.type === 'break'; if (brk && x.k < x.sec.bars / 2) return; /* the hero is gone, and then it comes back alone */ if (!brk && x.sec.type !== 'build' && x.kind === 'calm' && !own.length || x.last && x.kind === 'calm' && x.sec.type === 'outro') { out.push(...own); return; } const c = E.soulChord(song, R, plan, x.b); if (!c) { out.push(...own); return; }
    const root = tonic[x.i] ? (song.key.root + c.up) % 12 : c.root, inK = E.soulKey(song, c.up), low = 33 + ((root - 33) % 12 + 12) % 12, minor = tonic[x.i] ? song.key.scale !== 'major' && song.key.scale !== 'mixolydian' : c.minor, deg = (d) => { let p = low + (d === 'T' ? (minor ? 3 : 4) : d); if (!inK(p) && !c.pcs.includes(((p % 12) + 12) % 12)) p = inK(p - 1) ? p - 1 : p + 1; return p < 28 ? p + 12 : p; };
    const first = plan.bars.find((y) => y.kind === 'verse' || y.big), ask = first && x.b < first.b + 8 && (x.kind === 'calm' || x.i === first.i && x.sec.bars >= 16), bar = riff[x.k % 4].filter(([s]) => !ask || s < 8); /* at first only the question; the answer comes after eight bars */ bar.forEach(([s, d, l]) => { out.push({ t: x.b * BT + s * ST + (s % 2 ? sw : 0) + 2, d: Math.round(l * ST), p: deg(d), v: clamp((s % 4 === 2 ? 106 : s % 2 ? 94 : 98) + (d === 12 ? 6 : 0) - (x.kind === 'calm' ? 12 : 0), 40, 120) }); }); });
  return out;
};
E.houseChords = function (notes, song, R, plan) {
  if (song.chordStyle || !notes.length) return E.soulHold(notes, song, R, plan, 'chords', 4); const BT = E.barTicks(song), ST = E.STEP, sw = E.houseSw(song), riff = E.houseRiff(song), r = rng(hash(song.seed, 'stabs')), by = {}, out = []; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const holes = (bar, n) => { const bs = new Set(bar.map((z) => z[0])), free = [2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15].filter((s) => !bs.has(s)).map((s) => [r() + (s % 2 ? 0 : 0.15) + (bs.has(s - 1) ? 0 : 0.2), s]).sort((a, z) => a[0] - z[0]).map((z) => z[1]), got = []; free.forEach((s) => { if (got.length < n && got.every((q) => Math.abs(q - s) >= 3)) got.push(s); }); return got.sort((a, z) => a - z); };
  const one = holes(riff[0], r.pick([2, 3])), two = holes(riff[1], 2), at = [one, two, one, holes(riff[3], 2)], long = r() < 0.4; let mid = 63;
  plan.bars.forEach((x) => { const own = by[x.b] || []; if (x.kind === 'calm' || E.soulPass(song, x.sec, x.k, 'chords')) { out.push(...own); return; } const c = E.soulChord(song, R, plan, x.b); if (!c) return; if (x.k % 4 === 0) mid = 63; const pcs = (c.pcs.length > 3 ? c.pcs.filter((p) => p !== c.root) : c.pcs).slice(0, 4), ps = pcs.map((pc) => { let p = mid - 5; while (p % 12 !== pc) p++; return p; }).sort((a, z) => a - z); mid = clamp(Math.round(ps.reduce((a, p) => a + p, 0) / ps.length), 60, 67);
    at[x.k % 4].forEach((s, j) => ps.forEach((p, q) => out.push({ t: x.b * BT + s * ST + (s % 2 ? sw : 0) + q * 2, d: Math.round((long && j === at[x.k % 4].length - 1 ? 2.6 : 1.1) * ST), p, v: (j ? 82 : 92) - q * 2 }))); });
  return out;
};
E.houseSwing = (notes, song, plan, part) => { const sw = E.houseSw(song), BT = E.barTicks(song); return notes.map((n) => { const x = plan.bars[Math.floor((n.t + 45) / BT)]; if (x && E.soulPass(song, x.sec, x.k, part)) return n; const s = Math.round(n.t / E.STEP), o = n.t - s * E.STEP; return s % 2 && Math.abs(o - sw) < 40 && Math.abs(o) < 40 ? Object.assign({}, n, { t: s * E.STEP + sw + Math.round((o - 7) * 0.3) }) : n; }); };
E.houseBeat = function (notes, song, plan, cat) {
  const BT = E.barTicks(song), ST = E.STEP, sw = E.houseSw(song), r = rng(hash(song.seed, 'housekit')), by = {}, out = []; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const jit = {}, J = (lane, s) => (jit[lane + '.' + s] != null ? jit[lane + '.' + s] : (jit[lane + '.' + s] = r.int(7) - 3)), kv = r.pick([[112, 104, 109, 105], [110, 106, 112, 104], [114, 105, 108, 107]]), ov = r.pick([[92, 84, 94, 87], [88, 94, 86, 95], [94, 86, 90, 84]]), closed = r.pick([[3, 7, 11, 15], [1, 3, 5, 7, 9, 11, 13, 15], [3, 5, 11, 13], [1, 7, 9, 15], [3, 7, 9, 11, 15]]), ghost = r.pick([[7], [15], [9], [7, 15], [3, 9]]);
  const perc = r.pick([[[3, 6, 10], [2, 5, 11, 14]], [[0, 3, 7, 10], [3, 6, 10, 13]], [[5, 7, 13], [5, 7, 10, 15]], [[2, 7, 9, 14], [2, 7, 11]], [[3, 11, 14], [3, 6, 11, 13]], [[7, 10, 15], [2, 7, 10, 13]]]), fill = r.pick(['roll', 'kickout', 'open']);
  plan.bars.forEach((x) => { const own = by[x.b] || [], ty = x.sec.type; if (E.soulPass(song, x.sec, x.k, 'beat') || ty === 'fill') { out.push(...own); return; } const T0 = x.b * BT, hit = (lane, s, v) => out.push({ t: Math.max(0, T0 + s * ST + (s % 2 ? sw : 0) + J(lane, s)), d: 60, lane, v }), half = x.k < x.sec.bars / 2, only = ty === 'intro' ? (half ? ['K'] : ['K', 'H']) : ty === 'outro' ? (half ? ['K', 'H', 'S'] : ['K']) : null, may = (c) => !only || only.includes(c), end = x.last && plan.bars[x.b + 1];
    if (ty === 'outro' && x.last && !plan.bars[x.b + 1]) { hit(K, 0, 110); return; }
    if (ty === 'break') { if (x.k === x.sec.bars - 1 && x.sec.bars >= 4) [8, 10, 12, 13, 14, 15].forEach((s, i) => hit(SN, s, 44 + i * 9)); return; } /* the break is empty; only the last half bar rolls back in */
    if (ty === 'build') { const left = x.sec.bars - x.k; if (left > 1) [0, 4, 8, 12].forEach((s, i) => hit(K, s, kv[i] - 6)); (left > 4 ? [4, 12] : left > 2 ? [0, 4, 8, 12] : left > 1 ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 2, 4, 6, 8, 9, 10, 11]).forEach((s, i, a) => hit(left > 4 ? CP : SN, s, Math.round((left > 4 ? 88 : 60 + 5 * (6 - Math.min(left, 6))) + 20 * i / a.length))); if (left <= 6 && left > 1) [2, 6, 10, 14].forEach((s, i) => hit(OH, s, ov[i] - 8)); return; }
    if (may('K')) [0, 4, 8, 12].forEach((s, i) => { if (end && fill === 'kickout' && s >= 8 || end && s === 12) return; hit(K, s, kv[i]); });
    if (may('H')) { [2, 6, 10, 14].forEach((s, i) => hit(OH, s, ov[i])); if (x.heat > 0.6 || x.kind === 'verse' && x.ph > 0) closed.forEach((s, i) => hit(HH, s, i % 2 ? 38 : 46)); }
    if (may('S')) { hit(CP, 4, 104); hit(SN, 4, 74); if (!end || fill !== 'roll') { hit(CP, 12, 108); hit(SN, 12, 78); } if (x.kind !== 'calm') ghost.forEach((s) => hit(SN, s, 32)); if (end && fill === 'roll') [12, 13, 14, 15].forEach((s, i) => hit(SN, s, 62 + i * 13)); if (end && fill !== 'roll') hit(SN, 15, 72); }
    if (may('P') && !only) perc[x.k % 2].forEach((s, i) => hit(PC, s, i % 2 ? 60 : 74));
    if (x.k === 0 && x.big) hit(CR, 0, x.top ? 112 : 104); });
  return E.hopKick(out.sort((a, z) => a.t - z.t), song).notes;
};
/* ---------- synthwave: the arpeggio is the hero, one pattern that never doubts ---------- */
E.arpHero = function (notes, song, R, plan) {
  if (song.chordStyle || !notes.length) return E.soulHold(notes, song, R, plan, 'chords', 4); const BT = E.barTicks(song), ST = E.STEP, r = rng(hash(song.seed, 'arphero')), by = {}, out = []; notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const way = r.pick([[0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [0, 1, 2, 4, 3, 2], [0, 3, 1, 4, 2, 3], [0, 2, 4, 2, 1, 3], [0, 0, 2, 3, 1, 4]]), on = r.pick([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 3, 5, 6, 8, 10, 11, 13, 14], [0, 3, 6, 8, 11, 14], [0, 1, 3, 4, 6, 7, 9, 10, 12, 14]]), low = 57 + r.int(4), acc = r.pick([4, 3, 6]);
  plan.bars.forEach((x) => { const own = by[x.b] || []; if (E.soulPass(song, x.sec, x.k, 'chords')) { out.push(...own); return; } if (x.kind === 'calm' && !own.length || x.sec.type === 'outro' && x.last) { out.push(...own); return; } const c = E.soulChord(song, R, plan, x.b); if (!c) { out.push(...own); return; } const lad = []; for (let p = low; lad.length < 5 && p < low + 30; p++) if (c.pcs.includes(p % 12)) lad.push(p);
    on.forEach((s, i) => out.push({ t: x.b * BT + s * ST, d: Math.round(((on[i + 1] || 16) - s > 1 ? 1.4 : 0.85) * ST), p: lad[way[i % way.length] % lad.length], v: (i % acc === 0 ? 84 : 64) - (x.kind === 'calm' ? 8 : 0) })); });
  return out;
};
/* ---------- blues: the drummer cleans up. The bass he loves is not touched, nor the hard shuffle under it ----------
   nothing falls just in front of the beat any more except a whispered ghost, and the cymbal carries the long and the short */
E.bluesDrums = function (notes, song, plan, cat) {
  const Q4 = E.PPQ, BT = E.barTicks(song), kit = E.kitOf(song), ride = kit ? kit.names.findIndex((n) => /^ride$/i.test(n)) : -1, r = rng(hash(song.seed, 'cymbal')), spot = notes.filter((n) => n.lane === HH || n.lane === K).map((n) => ((n.t % Q4) + Q4) % Q4).filter((f) => f > 250 && f < 400).sort((a, z) => a - z), late = spot.length >= 8 ? spot[spot.length >> 1] : 0; if (!late || !E.shuffleOf(song)) return notes;
  const way = r.pick(['shuffle', 'shuffle', 'jazz', 'shuffle']), seen = new Set(), out = []; notes.slice().sort((a, z) => a.t - z.t).forEach((n) => { const x = plan.bars[Math.floor((n.t + 45) / BT)]; if (!x || E.soulPass(song, x.sec, x.k, 'beat')) { out.push(n); return; } const c = cat(n.lane), f = ((n.t % Q4) + Q4) % Q4, q = n.t - f; let t = n.t; if (f > 410 && f < 456 && !(c === 'S' && n.v < 46)) t = q + late; else if (f > 100 && f < 250) t = q + Math.round(late / 2) + (f - Math.round(late / 2)) * 0.2 | 0; const id = Math.round(t / 20) + '.' + n.lane; if (t !== n.t && seen.has(id)) return; seen.add(id);
    if (c === 'H' && x.kind !== 'calm' && !x.turn) return; out.push(t === n.t ? n : Object.assign({}, n, { t })); });
  plan.bars.forEach((x) => { if (x.kind === 'calm' || x.turn || E.soulPass(song, x.sec, x.k, 'beat')) return; if (!notes.some((n) => Math.floor((n.t + 45) / BT) === x.b && cat(n.lane) === 'S' && n.v >= 60)) return; const lane = ride >= 0 && x.big && (x.top || x.ph > 0) ? ride : HH; for (let q = 0; q < 4; q++) { out.push({ t: x.b * BT + q * Q4 + (q % 2 ? 3 : 0), d: 60, lane, v: q % 2 ? 84 : 76 }); if (way === 'shuffle' || q % 2) out.push({ t: x.b * BT + q * Q4 + late, d: 60, lane, v: 56 + (q === 3 ? 6 : 0) }); } });
  return out;
};
/* ---------- hip hop: now and then the beat falls away and the loop hangs in the air ---------- */
E.beatDrops = function (notes, song, plan) { const BT = E.barTicks(song), gone = {}; song.sections.forEach((s, i) => { const x0 = plan.starts[i]; if (!plan.bars[x0] || plan.bars[x0].kind === 'calm' || s.bars < 8) return; const r = rng(hash(song.seed, 'drop', i)); if (r() < 0.65) gone[x0 + (s.bars >= 16 && r() < 0.5 ? 15 : 7)] = r.pick([8, 8, 4, 12]); }); return notes.filter((n) => { const b = Math.floor((n.t + 45) / BT), x = plan.bars[b]; return gone[b] == null || E.soulPass(song, x.sec, x.k, 'beat') || (n.t - b * BT) / E.STEP < gone[b] - 0.3 || n.lane === CR; }); };
/* ---------- trip hop he approved: the groove is not touched. Only a snare that would come after forty seconds comes a little sooner ---------- */
E.snareComes = function (notes, song) {
  if (!song.arr || song.meter !== '4/4' || (song.parts.beat && song.parts.beat.mode === 'yours')) return notes; const BT = E.barTicks(song), ST = E.STEP, sec = 240 / song.bpm, by = {}, main = (n, b) => (n.lane === SN || n.lane === CP) && n.v >= 80 && [4, 12].includes(Math.round((n.t - b * BT) / ST)); notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); });
  const total = E.totalBars(song); let first = -1; for (let b = 0; b < total && first < 0; b++) if ((by[b] || []).some((n) => main(n, b))) first = b; if (first < 0 || first * sec <= 40) return notes; const model = (by[first] || []).filter((n) => main(n, first)), add = [];
  let from = -1; for (let b = 0; b < first; b++) { const at = E.sectionAt(song, b); if (at && at.s.type === 'verse' && at.inBar % 4 === 0 && b * sec >= 18) { from = b; break; } } if (from < 0) return notes;
  for (let b = from; b < first; b++) { const at = E.sectionAt(song, b); if (!at || at.s.type !== 'verse' || E.soulPass(song, at.s, at.inBar, 'beat') || !(by[b] || []).some((n) => n.lane === K)) continue; model.forEach((n) => add.push(Object.assign({}, n, { t: n.t + (b - first) * BT, v: n.v - 8 }))); }
  return notes.concat(add).sort((a, z) => a.t - z.t);
};
/* ---------- the hop tells the story (Dec 2026, his ear: "under 25 percent, and those hops must have an effect on the story, not fill a quota") ----------
   techno, house and acid pound straight on. The hop is a character with one small figure of its own per song. It only shows up when something is about to happen: a voice
   comes in or leaves, a new part opens. The first time it is one kick, further on it grows, and in the last phrase of the biggest part it finally dances.
   The bass answers it, and the bar it leads to lands harder. A song in which little happens has few hops, and that is right */
E.HOP = new Set(['techno', 'house', 'acid']);
E.hopKick = function (notes, song) {
  const none = { notes, bars: new Set() }, own = song.parts.beat && song.parts.beat.mode === 'yours'; if (!E.HOP.has(song.genre) || !song.arr || own || E.meter(song).steps !== 16 || !notes.length) return none;
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), kick = {}, lanes = {}, r = rng(hash(song.seed, 'hopper')), st = (n, b) => Math.round((n.t - b * BT) / S);
  notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); if (n.lane <= 1) (kick[b] = kick[b] || []).push(n); else (lanes[b] = lanes[b] || new Set()).add(n.lane); });
  const four = (b) => { const on = new Set((kick[b] || []).map((n) => st(n, b))); return [0, 4, 8, 12].every((x) => on.has(x)); }, mine = {}; // the bars we may touch: four on the floor, made by the machine, not the fill at the end of a part
  for (let b = 0; b < total; b++) { const at = E.sectionAt(song, b); if (at && at.s.type !== 'break' && four(b) && !E.barOwnOf(song, at.s, 'beat', at.inBar)) mine[b] = at; }
  // its figure: the extra kicks this song already liked best, the last one first, so it can grow forwards
  const like = {}, proto = {}; for (const b of Object.keys(mine)) kick[b].forEach((n) => { const s = st(n, +b); if (s % 4 && s < 16) { like[s] = (like[s] || 0) + (n.lane === 0 ? 2 : 1); const p = proto[s]; if (!p || n.lane < p.n.lane || (n.lane === p.n.lane && n.v > p.n.v)) proto[s] = { n, off: n.t - +b * BT }; } });
  let fig = Object.keys(like).map(Number).sort((x, y) => like[y] - like[x]).slice(0, 3); const spare = r.pick([[14, 10, 7], [14, 11, 6], [10, 14, 3], [15, 11, 6]]); for (const s of spare) if (fig.length < 3 && !fig.some((x) => Math.abs(x - s) < 2)) fig.push(s); fig = fig.sort((x, y) => y - x); if (fig[0] < 8) fig.unshift(14);
  // where something happens: compare the four bars before a corner with the four after it
  const out = (b) => { const at = E.sectionAt(song, b); return at ? new Set(['bass', 'chords', 'pad', 'melody', 'answer'].filter((p) => E.travelOut(song, at.i, at.inBar, p))) : new Set(); }, kit = (a, z) => { const m = {}; for (let b = a; b < z; b++) (lanes[b] || []).forEach((l) => (m[l] = (m[l] || 0) + 1)); return new Set(Object.keys(m).filter((l) => m[l] > 1)); };
  const big = E.bigOnes(song), top = big[big.length - 1], ev = [];
  const soul = E.soulOn(song) ? E.soulPlan(song) : null; if (soul) soul.bars.forEach((x) => { if (x.ev > 0 && !x.last && x.kind !== 'calm' && mine[x.b]) ev.push({ b: x.b, w: x.ev, i: x.i }); });
  else for (let b = 3; b < total - 1; b++) { const at = mine[b], nx = E.sectionAt(song, b + 1); if (!at || !nx || at.s.type === 'intro' || at.s.type === 'outro' || at.i !== nx.i || (at.inBar + 1) % 4) continue; // the end of a part has its own fill
    const x = out(b), y = out(b + 1), k = kit(b - 3, b + 1), l = kit(b + 1, b + 5); let w = 0; x.forEach((p) => { if (!y.has(p)) w += p === 'melody' || p === 'bass' ? 2 : 1.4; }); y.forEach((p) => { if (!x.has(p)) w += 0.9; }); l.forEach((q) => { if (!k.has(q)) w += 0.6; }); k.forEach((q) => { if (!l.has(q)) w += 0.4; });
    if ((at.inBar + 1) % 8) w -= 0.5; if (w >= 1) ev.push({ b, w, i: at.i }); }
  const hop = {}, len = Object.keys(mine).length; // how far along the story each hop is decides how big it is
  ev.forEach((e) => { const x = e.b / total; hop[e.b] = { grow: e.i === top || x > 0.7 ? 3 : x > 0.38 ? 2 : 1, w: e.w }; if (e.w >= 2.6 && x > 0.38 && mine[e.b - 1]) hop[e.b - 1] = { grow: 1, w: e.w - 1 }; });
  if (top != null) { const s = song.sections[top], a = song.sections.slice(0, top).reduce((q, x) => q + x.bars, 0), n = s.bars >= 24 ? 8 : 4; for (let k = s.bars - n; k < s.bars - 1; k++) if (mine[a + k]) hop[a + k] = { grow: k % 2 ? 3 : 2, w: 9 }; } // the one time it may dance
  const list = Object.keys(hop).map(Number).sort((x, y) => hop[y].w - hop[x].w), cap = Math.floor(len * 0.2); list.slice(cap).forEach((b) => delete hop[b]);
  const drop = new Set(), adds = [], bars = new Set(Object.keys(hop).map(Number)); let res = notes.map((n) => n);
  for (const k of Object.keys(mine)) { const b = +k, at = mine[b]; if (at.inBar === at.s.bars - 1) continue; kick[b].forEach((n) => { if (st(n, b) % 4) drop.add(n); }); const H = hop[b]; if (!H) continue;
    const base = kick[b].find((n) => st(n, b) === 0), steps = fig.slice(0, H.grow); steps.forEach((s, i) => { const p = proto[s], v = clamp(Math.round(base.v * [0.86, 0.78, 0.7][i]) + r.int(7) - 3, 58, 118); adds.push(Object.assign({}, p && i ? p.n : base, { t: b * BT + (p ? p.off : s * S + (base.t - b * BT)), v })); }); /* the first word of the hop always belongs to the big kick, on any drum plugin */ }
  const land = new Set(); bars.forEach((b) => { if (!bars.has(b + 1)) (kick[b + 1] || []).forEach((n) => { if (st(n, b + 1) === 0) land.add(n); }); });
  res = res.filter((n) => !drop.has(n)).map((n) => (land.has(n) ? Object.assign({}, n, { v: Math.min(127, n.v + 9) }) : n)).concat(adds).sort((x, y) => x.t - y.t);
  return { notes: res, bars };
};
// who has said goodbye in the outro stays gone: no lost bar of bass on the way out
E.staysGone = function (notes, song) { if (!E.HOP.has(song.genre) || !song.arr) return notes; const BT = E.barTicks(song), at = (n) => Math.floor((n.t + 45) / BT), on = new Set(notes.filter((n) => !n.ks).map(at)), gone = new Set(), total = E.totalBars(song); let b0 = 0;
  song.sections.forEach((z) => { if (z.type === 'outro') for (let k = 2; k < z.bars - 1; k++) { const b = b0 + k; if (on.has(b) && !on.has(b - 1) && !on.has(b - 2) && !on.has(b + 1) && b < total - 1 && !E.barOwnOf(song, z, 'bass', k)) gone.add(b); } b0 += z.bars; }); return gone.size ? notes.filter((n) => n.ks || !gone.has(at(n))) : notes; };
// the drummer as the other players hear him in these genres: with the kick as it is really played
E.hopEar = function (song, R) { const BT = E.barTicks(song); let m = null; const get = () => { if (m) return m; const all = []; for (let b = 0; b < E.totalBars(song); b++) { let xs = []; try { xs = R.bar('beat', b, {}); } catch (e) { xs = []; } xs.forEach((n) => all.push(Object.assign({}, n, { t: Math.max(0, n.t + b * BT) }))); } const h = E.hopKick(all, song), by = {}; h.notes.forEach((n) => { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(Object.assign({}, n, { t: n.t - b * BT })); }); return (m = { by, bars: h.bars }); }; const f = (b) => get().by[b] || []; f.hops = () => get().bars; return f; };
/* ---------- the hand in every genre (Dec 2026, his word on the blues bass: "die bas is nu echt lekker, dat lekkere moet ook in de andere genres") ----------
   what made the blues bass tasty, measured, and given to every genre in its own language: a true root under the chord, a reply in the fourth bar, a slide out of the
   half step below, muted ticks nobody hears and everybody feels, a breath where the line would run on, and one coloured note that turns a pattern into a loop.
   A played bass gets fingers, a machine gets glides and replies and no fingers. The rhythm that makes heads nod stays what it was.
   root: how often the bar stands on the root of its chord, say: how often the fourth bar replies, slide and tick per bar, breath, tint: a coloured note in a line that has only one */
E.HAND = {
  funk: { say: 'groove', p: 0.85, root: 0.9, slide: 0.42, tick: 0.8, breath: 0.1, tint: 0 }, hiphop: { say: 'groove', p: 0.7, root: 0.85, slide: 0.34, tick: 0.5, breath: 0, tint: 0 },
  breakbeat: { say: 'groove', p: 0.7, root: 0.85, slide: 0.28, tick: 0.4, breath: 0.1, tint: 0 }, garage: { say: 'groove', p: 0.7, root: 0.85, slide: 0.36, tick: 0.4, breath: 0.1, tint: 0.2 },
  pop: { say: 'song', p: 0.6, root: 0.92, slide: 0.28, tick: 0.3, breath: 0.15, tint: 0.2 }, rock: { say: 'song', p: 0.6, root: 0.95, slide: 0.28, tick: 0.3, breath: 0.35, tint: 0 },
  newwave: { say: 'song', p: 0.6, root: 0.9, slide: 0.18, tick: 0.12, breath: 0.3, tint: 0.5 }, punk: { say: 'song', p: 0.6, root: 0.96, slide: 0.16, tick: 0, breath: 0.25, tint: 0.35 },
  songwriter: { say: 'song', p: 0.6, root: 1, slide: 0.36, tick: 0.3, breath: 0.15, tint: 0 }, divine: { say: 'song', p: 0.6, root: 0.85, slide: 0.28, tick: 0.25, breath: 0.4, tint: 0.2 },
  triphop: { say: 'deep', p: 0.5, root: 0.7, slide: 0.3, tick: 0.3, breath: 0, tint: 0 }, dub: { say: 'deep', p: 0.55, root: 1, slide: 0.26, tick: 0.25, breath: 0.25, tint: 0 },
  chillout: { say: 'deep', p: 0.55, root: 0.85, slide: 0.32, tick: 0.25, breath: 0.35, tint: 0.2 }, ambient: { say: 'deep', p: 0.2, root: 1, slide: 0.1, tick: 0, breath: 0, tint: 0 },
  dubtechno: { say: 'deep', p: 0.4, root: 0.5, slide: 0.16, tick: 0, breath: 0.25, tint: 0.35 }, house: { say: 'club', p: 0.65, root: 0.88, slide: 0.24, tick: 0.3, breath: 0, tint: 0.7 },
  club: { say: 'club', p: 0.6, root: 0.85, slide: 0.22, tick: 0.3, breath: 0, tint: 0.4 }, minimal: { say: 'club', p: 0.45, root: 0.5, slide: 0.16, tick: 0, breath: 0.1, tint: 0.3 },
  techno: { say: 'club', p: 0.4, root: 0, slide: 0.1, tick: 0, breath: 0, tint: 0.4 }, trance: { say: 'drive', p: 0.45, root: 0.95, slide: 0.06, tick: 0, breath: 0.1, tint: 0.3 },
  eurodance: { say: 'drive', p: 0.5, root: 0.92, slide: 0.06, tick: 0, breath: 0.15, tint: 0.2 }, ebm: { say: 'drive', p: 0.5, root: 0.85, slide: 0, tick: 0, breath: 0.4, tint: 0.2 },
  synthwave: { say: 'drive', p: 0.55, root: 0.92, slide: 0.16, tick: 0, breath: 0.3, tint: 0.2 }, dnb: { say: 'drive', p: 0.4, root: 1, slide: 0.34, tick: 0, breath: 0.45, tint: 0 }, free: { say: 'song', p: 0.5, root: 0.8, slide: 0.25, tick: 0.2, breath: 0.2, tint: 0.2 }
};
// the replies, in sixteenths from the middle of the bar: [step, degree, length, how]; g a muted tick, s slides in, a jumps out, T is the third of the chord
E.HAND_SAY = {
  groove: [[[8, 0, 1.2], [10, 12, 1, 'a'], [11, 10, 1], [13, 7, 2, 's']], [[8, 'T', 1.6, 's'], [10, 5, 1], [11, 7, 1.5, 'a'], [14, 10, 1.4]], [[10, 7, 1], [11, 10, 1], [12, 12, 2.6, 's']], [[8, 0, 0.4, 'g'], [9, 0, 1], [11, 12, 1.4, 'a'], [13, 10, 1], [14, 7, 1.6]], [[7, 10, 1], [8, 12, 1.4, 'a'], [11, 7, 1], [12, 'T', 1.8, 's'], [14, 0, 1.4]]],
  song: [[[8, 0, 1.8], [10, 'T', 1.8, 's'], [12, 5, 1.8], [14, 7, 1.8]], [[8, 7, 1.8], [10, 5, 1.8], [12, 'T', 3.2, 's']], [[8, 0, 2.7], [11, 7, 0.9], [12, 9, 1.8, 's'], [14, 7, 1.8]], [[8, 12, 1.8, 'a'], [10, 10, 1.8], [12, 7, 3.2]], [[8, 0, 1.8], [10, 0, 0.9], [11, 'T', 0.9], [12, 7, 3, 's']]],
  deep: [[[10, 0, 0.4, 'g'], [11, 7, 1], [12, 10, 3, 's']], [[8, 'T', 2.6, 's'], [11, 0, 3.4]], [[9, 0, 0.4, 'g'], [10, 12, 1.5, 'a'], [12, 10, 1], [13, 7, 2.4]], [[8, 0, 2.6], [12, -5, 1.6], [14, -2, 1.6]], [[11, 5, 1], [12, 7, 3.2, 's']]],
  club: [[[10, 12, 1], [11, 10, 1], [14, 7, 1.4]], [[9, 0, 0.9], [10, 'T', 1.4, 's'], [14, 7, 1.3, 'a']], [[10, 0, 1], [11, 7, 1], [13, 10, 0.9], [14, 12, 1.3, 'a']], [[10, 0, 1.3], [13, 7, 0.9], [14, 10, 1.4, 's']], [[10, 7, 1.3], [14, 5, 1], [15, 'T', 0.9]]],
  drive: [[[8, 0, 0.9], [10, 12, 0.9, 'a'], [11, 0, 0.9], [12, 10, 0.9], [14, 7, 1.4]], [[8, 'T', 1.6, 's'], [10, 'T', 0.9], [12, 5, 1.6], [14, 7, 1.4]], [[8, 12, 1.4], [10, 7, 0.9], [11, 12, 0.9], [14, 10, 1.4, 'a']], [[9, 0, 0.9], [10, 7, 1.4], [13, 10, 0.9], [14, 12, 1.4, 's']], [[8, 0, 1.4], [10, 3, 1.4], [12, 7, 0.9], [13, 5, 0.9], [14, 'T', 1.4]]]
};
E.bassHand = function (notes, song, R, hear) {
  const H = E.HAND[song.genre]; if (!H || !song.arr || song.bassStyle || E.meter(song).steps !== 16 || !notes.length) return notes;
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), L = E.liftOf ? E.liftOf(song) : null, sc = E.SCALES[song.key.scale] || E.SCALES.minor;
  const h = rng(hash(song.seed, 'hand')), says = E.HAND_SAY[H.say].map((x) => [h(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 4), much = 0.7 + h() * 0.6, tintAt = 1 + h.int(3), hole = h.pick([6, 10, 11, 14, 7]);
  const out = notes.map((n) => Object.assign({}, n)), by = {}, adds = [], gone = new Set(); out.forEach((n) => { if (!n.ks) { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); } });
  for (const b of Object.keys(by)) by[b].sort((x, y) => x.t - y.t); const lows = out.filter((n) => !n.ks).map((n) => n.p).sort((a, z) => a - z), floor = Math.max(28, lows[Math.floor(lows.length * 0.05)] - 3), ceil = Math.max(floor + 14, lows[Math.floor(lows.length * 0.95)] + 4), firstOf = {}, moved = {};
  const at = (b) => E.sectionAt(song, b), info = (b) => { const a = at(b); if (!a || !by[b] || b >= total - 1 || !E.machineish(song, a.s, 'bass') || E.barOwnOf(song, a.s, 'bass', a.inBar) || E.barOwnOf(song, a.s, 'chords', a.inBar)) return null; const x = R.res(a.i).ctxChords, c = x && x.bars[a.inBar % song.L]; if (!c) return null; const by12 = L && a.i >= L.from ? L.by : 0;
    return { a, root: (c.root + by12) % 12, pcs: new Set(E.chordPcs(c).map((p) => (p + by12) % 12)), third: E.minorish(c) ? 3 : 4, inKey: (p) => sc.includes((((p - song.key.root - by12) % 12) + 12) % 12) }; };
  const heard = (b) => { let xs = []; try { xs = R.bar('chords', b, {}).concat(R.bar('pad', b, {})).filter((n) => !n.ks && n.p > 11); } catch (e) { xs = []; } return xs.length ? new Set(xs.map((n) => ((n.p % 12) + 12) % 12)) : null; }; // what really sounds has the last word
  const pc = (p) => ((p % 12) + 12) % 12, st = (n, b) => Math.round((n.t - b * BT) / S);
  // 1. a true root under the chord: the whole bar moves with it, so the figure stays the figure
  if (H.root) for (let b = 0; b < total - 1; b++) { const ns = by[b], I = ns && info(b); if (!I) continue; const f = ns.find((n) => n.v > 45) || ns[0]; firstOf[b] = f.p; const real = pc(f.p) === I.root ? null : heard(b); if (pc(f.p) === I.root || (real && !real.has(I.root)) || !rng(hash(song.seed, 'handroot', I.a.s.type, I.a.inBar % 8)).chance(H.root)) continue;
    let d = pc(I.root - f.p); if (d > 6 || (d > 0 && f.p + d > ceil)) d -= 12; if (f.p + d < floor) d += 12; moved[b] = d; const keyed = ns.every((n) => I.inKey(n.p)); ns.forEach((n) => { let p = n.p + d; const s = st(n, b); if (n !== f && (s % 4 === 0 || n.d >= 2 * S) && !I.pcs.has(pc(p))) { const q = [-1, 1, -2, 2].map((x) => p + x).find((x) => I.pcs.has(pc(x))); if (q != null) p = q; } else if (keyed && !I.inKey(p)) p = I.inKey(p - 1) ? p - 1 : p + 1; while (p > ceil + 7) p -= 12; while (p < 28) p += 12; n.p = p; }); }
  // a bar that starts on its root and then hangs on one other tone all the way: the pedal comes along to the root
  if (H.root) for (let b = 0; b < total - 1; b++) { const ns = by[b], I = ns && ns.length > 4 && info(b); if (!I) continue; const f = ns.find((n) => n.v > 45) || ns[0], rest = ns.filter((n) => n !== f && st(n, b) < 14); if (pc(f.p) !== I.root || rest.length < 4) continue; const w = pc(rest[0].p); if (w === I.root || rest.filter((n) => pc(n.p) === w).length < rest.length * 0.8) continue; ns.forEach((n) => { if (n !== f && pc(n.p) === w) { let d = pc(I.root - n.p); if (d > 6) d -= 12; if (n.p + d < floor) d += 12; n.p += d; } }); }
  // a step that was leading into the next bar still leads there
  for (const k of Object.keys(moved)) { const b = +k, old = firstOf[b], pv = by[b - 1]; if (!pv) continue; const nw = (by[b].find((n) => n.v > 45) || by[b][0]).p; pv.filter((n) => st(n, b - 1) >= 14).forEach((n) => { const was = n.p - (moved[b - 1] || 0) - old; if (was && Math.abs(was) <= 3) n.p = nw + was; }); }
  for (let b = 0; b < total - 1; b++) { const ns = by[b], I = ns && info(b); if (!I) continue; const { a } = I, real = heard(b), type = a.s.type, k = a.inBar, q = k % 4, ph = Math.floor(k / 4), hot = type === 'chorus' || type === 'drop', calm = type === 'intro' || type === 'break' || type === 'outro', last = k === a.s.bars - 1, occ = E.occOf(song, a.i), T0 = b * BT; if (calm || E.endingOf(song, a.i, k)) continue; const A = E.arrangeOf(song, a.i); if (A && A.stoptime && k < A.stoptime) continue;
    const f = ns.find((n) => n.v > 45) || ns[0], live = () => ns.filter((n) => !gone.has(n)).sort((x, y) => x.t - y.t), on = (s) => live().some((n) => st(n, b) === s), beat = hear(b), kicks = new Set(beat.filter((n) => n.lane === K && n.v >= 70).map((n) => Math.round(n.t / S))), sn = new Set(beat.filter((n) => (n.lane === SN || n.lane === CP) && n.v >= 90).map((n) => Math.round(n.t / S)));
    let low = f.p - pc(f.p - I.root); if (low < 28) low += 12; const deg = (d) => { let p = low + (d === 'T' ? I.third : d); if (!I.inKey(p) && !I.pcs.has(pc(p))) p = I.inKey(p - 1) ? p - 1 : p + 1; while (p > Math.max(ceil, low + 12)) p -= 12; while (p < 28) p += 12; if (real && d !== 5 && !real.has(pc(p)) && !I.pcs.has(pc(p)) && real.has(pc(p + 1)) && real.has(pc(p - 1)) === false) p += 1; return p; }, r = rng(hash(song.seed, 'handbar', type, occ, k % 16)), v0 = live().reduce((x, n) => x + n.v, 0) / ns.length;
    // 2. the reply: the last bar of four stops repeating and says something back; the way out of a section stays the way out
    const fits = !real || real.has(I.root); if (q === 3 && fits && !last && live().length > 1 && ((hear.hops && hear.hops().has(b)) || rng(hash(song.seed, 'handsay', type, occ, ph)).chance(H.p))) { const onBeat = [b, b - 1, b - 2].some((x) => (by[x] || []).some((n) => st(n, x) % 4 === 0)), end = on(15) ? (on(14) ? 14 : 15) : 16;
      const fit = (c) => c.reduce((x, [s]) => x + (kicks.has(s) ? 1 : 0) - (sn.has(s) ? 0.5 : 0), 0) / c.length, two = [says[(ph + occ) % says.length], says[(ph + occ + 1) % says.length]], cell = two[fit(two[1]) > fit(two[0]) + 0.2 ? 1 : 0].filter(([s]) => s < end && (onBeat || s % 4)), from = cell.length ? cell[0][0] : 16;
      if (cell.length > 1) { ns.forEach((n) => { const s = st(n, b); if (s >= Math.min(8, from) && s < end) gone.add(n); else if (s < from && n.t + n.d > T0 + from * S - 20) n.d = Math.max(60, T0 + from * S - 30 - n.t); });
        cell.forEach(([s, d, l, how], i) => { const to = cell[i + 1] ? cell[i + 1][0] : end; const nn = { t: T0 + s * S, d: how === 'g' ? 45 : Math.round(Math.min(l, to - s) * S - 12), p: deg(how === 'g' ? 0 : d), v: how === 'g' ? 34 + r.int(8) : clamp(Math.round(v0 + (how === 'a' ? 12 : s % 4 === 0 ? 2 : -5) + r.int(7) - 3), 50, 124) }; if (how === 's' && H.slide >= 0.1) nn.sl = 1; ns.push(nn); adds.push(nn); }); } }
    else {
      // 3. one coloured note in a line that knows only one: always the same spot, so it becomes a loop
      if (H.tint && (q === 1 || q === 3) && !last) { const l = live(), one = new Set(l.map((n) => pc(n.p))).size < 2, x = l[l.length - tintAt]; if (one && l.length > 2 && x && x !== f && rng(hash(song.seed, 'handtint', type, occ)).chance(H.tint)) { const w = rng(hash(song.seed, 'handcol', type, q)).pick([7, 10, 12, 'T', 5, 7]); x.p = deg(w); } }
      // 4. a breath: a line that runs on without looking up opens one hole, a long note lets go earlier
      if (H.breath && q % 2 === 1 && !last && rng(hash(song.seed, 'handair', type, occ, ph % 2)).chance(H.breath * much)) { const l = live(); if (l.length >= 6) { const x = l.find((n) => st(n, b) === hole) || l.find((n) => n !== f && st(n, b) % 4 && st(n, b) < 14); if (x) gone.add(x); } else { const x = l.slice().sort((y, z) => z.d - y.d)[0]; if (x && x.d >= 5 * S) x.d = Math.round(x.d - 2 * S); } } }
    // 5. muted ticks, in front of a note that follows a silence
    if (H.tick && r.chance(H.tick * much)) { const l = live(), c = l.filter((n, i) => i && !n.sl && n.v > 45 && n.t - l[i - 1].t >= 2 * S - 20 && !sn.has(st(n, b) - 1)); if (c.length) { const n = r.pick(c), i = l.indexOf(n), pr = l[i - 1], t = T0 + (st(n, b) - 1) * S; if (t > pr.t + 60) { pr.d = Math.min(pr.d, Math.max(60, t - pr.t - 30)); const g = { t, d: 45, p: pr.p, v: 31 + r.int(11) }; ns.push(g); adds.push(g); } } }
    // 6. the slide: a note that matters is reached from the half step below
    if (H.slide && !live().some((n) => n.sl) && rng(hash(song.seed, 'handslide', type, occ % 2, k % 8)).chance(H.slide * much)) { const l = live(), c = l.filter((n, i) => i && n.v > 60 && n.d >= S * 0.9 && n.t - l[i - 1].t >= S * 1.5 && n.p !== l[i - 1].p + 1); if (c.length) { const best = c.filter((n) => n.p !== f.p); (best.length ? best : c)[rng(hash(song.seed, 'handslideat', type, k % 4)).int((best.length ? best : c).length)].sl = 1; } }
  }
  const res = out.concat(adds).filter((n) => !gone.has(n)).sort((x, y) => x.t - y.t); for (let i = 0; i < res.length - 1; i++) if (!res[i].ks && !res[i + 1].ks && res[i].t + res[i].d > res[i + 1].t && res[i + 1].t - res[i].t > 30 && (adds.includes(res[i]) || adds.includes(res[i + 1]))) res[i].d = res[i + 1].t - res[i].t - 10;
  return res;
};
// the slide itself, once everybody stands on the drummer's sixteenths: a short half step below that melts into the note
E.GRACE = (song) => Math.max(34, Math.round(46 * song.bpm / 60 * E.PPQ / 1000));
E.bassSlides = function (notes, song) { const g = E.GRACE(song), adds = [], ns = notes.slice().sort((x, y) => x.t - y.t); ns.forEach((n, i) => { if (!n.sl) return; const pr = ns[i - 1]; delete n.sl; if (n.p <= 28 || n.t < g || (pr && !pr.ks && n.t - g - pr.t < 60)) return; if (pr && !pr.ks && pr.t + pr.d > n.t - g - 4) pr.d = Math.max(40, n.t - g - 6 - pr.t); adds.push({ t: n.t - g, d: g - 2, p: n.p - 1, v: Math.max(46, Math.round(n.v * 0.76)) }); }); return ns.concat(adds).sort((x, y) => x.t - y.t); };
/* ---------- the 303 that pulls you in (Dec 2026, his acid 030: sixteen notes in every bar, all equally loud, and a second line talking through it) ----------
   a pattern lives by its holes: eight to eleven steps, a few tones, two or three accents, slides that tie two steps together. It stays, and every eight bars one
   thing turns: a pitch, a hole, an accent. The fourth bar looks round the corner, the eighth runs. The second 303 speaks in the holes of the first */
E.acidPattern = function (song, si, ph) { // the pattern as it stands in this phrase of this section, with its history
  const r = rng(hash(song.seed, 'acid303')), minor = song.key.scale !== 'major', key = si + ':' + ph, had = song.sections.map((x) => x.type + x.bars).join() + key;
  const tones = r.pick(minor ? [[0, 0, 12, 3, 10], [0, 0, 12, 7, 10], [0, 0, 12, 15, 1], [0, 0, 12, 5, 3], [0, 0, 7, 10, 12, 13]] : [[0, 0, 12, 4, 10], [0, 0, 12, 7, 9], [0, 0, 12, 7, 10]]);
  const holes = r.pick([[2, 5, 9, 12, 15], [1, 4, 7, 11, 13], [3, 6, 8, 11, 14], [1, 5, 6, 10, 13], [2, 4, 7, 10, 12, 15], [3, 5, 9, 11, 14], [1, 3, 8, 9, 13], [4, 7, 8, 12, 15]]);
  const step = [...Array(16).keys()].map((s) => ({ on: !holes.includes(s), iv: s === 0 ? 0 : r.pick(tones), acc: false, sl: false })); const on = () => step.map((x, i) => (x.on ? i : -1)).filter((i) => i >= 0);
  { const c = on().filter((i) => i % 4 !== 0); for (let i = 0; i < 3 && c.length; i++) step[c.splice(r.int(c.length), 1)[0]].acc = true; const t = on().filter((i) => step[i + 1] && step[i + 1].on); for (let i = 0; i < 2 + r.int(2) && t.length; i++) step[t.splice(r.int(t.length), 1)[0]].sl = true; }
  // no stuttering on one colour: three the same in a row is only allowed on the home note, and a line has at least three colours
  const col = tones.filter((t) => t % 12), tidy = () => { const o = on(); for (let i = 2; i < o.length; i++) { const [a, b, c] = [o[i - 2], o[i - 1], o[i]].map((x) => step[x].iv); if (a === b && b === c && c % 12) step[o[i]].iv = 0; } };
  { const o = on().filter((x) => x > 0), kinds = () => new Set(on().map((x) => step[x].iv)).size; for (let i = 0; i < 12 && kinds() < 3; i++) step[r.pick(o)].iv = r.pick(col.concat([12])); tidy(); }
  const home = JSON.stringify(step), top = song.sections.reduce((a, x, i) => (x.type === 'drop' || x.type === 'chorus' ? i : a), -1);
  // every eight bars something you can hear turns: a hole opens, a hole fills, a tone moves. Accents and slides walk along with it
  for (let i = 0; i <= si; i++) { const P = i === si ? ph : Math.floor((song.sections[i].bars - 1) / 8), st = song.sections[i].type, still = st === 'intro' || st === 'break' || st === 'outro';
    if (i === top && top > 0 && song.sections.slice(0, top).some((x) => x.type === st)) JSON.parse(home).forEach((z, k) => Object.assign(step[k], z)); // the last drop comes home to the first line
    for (let p = 0; p <= P; p++) { if ((!i && !p) || (i === top && !p) || (still && p)) continue; const q = rng(hash(song.seed, 'acidturn', i, p)), a = on().filter((x) => x > 0), off = step.map((x, j) => (x.on ? -1 : j)).filter((j) => j > 0);
      const move = () => { const x = q.pick(a), was = step[x].iv, c = tones.concat(col).filter((t) => t !== was); step[x].iv = q.pick(c); };
      const n = a.length + 1, w = q(); if (n > 10 || (n > 8 && w < 0.34)) { step[q.pick(a)].on = false; if (q() < 0.5) move(); } else if (n < 9 || w < 0.67) { const j = q.pick(off); step[j].on = true; step[j].iv = q.pick(col); step[j].acc = q() < 0.4; } else { move(); move(); }
      if (q() < 0.6) { const c = on().filter((x) => step[x].acc), d = on().filter((x) => x > 0 && !step[x].acc); if (c.length > 2) step[q.pick(c)].acc = false; if (d.length) step[q.pick(d)].acc = true; } else { const c = on().filter((x) => step[x].sl), t = on().filter((x) => step[x + 1] && step[x + 1].on && !step[x].sl); if (c.length > 2) step[q.pick(c)].sl = false; if (t.length) step[q.pick(t)].sl = true; }
      tidy(); } }
  return { step, tones };
};
E.acidRoot = (song) => { let r = song.key.root; while (r < 33) r += 12; while (r > 44) r -= 12; return r; };
// the bar as it sounds: [step, interval, accent, slide]
E.acidBarNow = function (song, si, k) {
  const sec = song.sections[si], type = sec.type, ph = Math.floor(k / 8), { step, tones } = E.acidPattern(song, si, ph), hot = type === 'drop' || type === 'chorus', r = hot ? rng(hash(song.seed, 'acidbar', si, ph, k % 8)) : rng(hash(song.seed, 'acidbar', type, k % 8)), left = sec.bars - k;
  let x = step.map((z, s) => ({ s, on: z.on, iv: z.iv, acc: z.acc, sl: z.sl }));
  if (type === 'intro' || type === 'break' || type === 'outro') { const keep = type === 'break' ? 6 : 5 + (type === 'intro' ? Math.round(4 * k / Math.max(1, sec.bars)) : 0), ord = [0, 3, 10, 6, 14, 8, 11, 2, 13, 5, 7, 9]; let n = 0; const good = new Set(); ord.forEach((s) => { if (x[s].on && n < keep) { good.add(s); n++; } }); x.forEach((z) => { if (!good.has(z.s)) z.on = false; if (type !== 'intro') z.acc = false; }); } // it undresses
  if (type === 'build') { const p = k / Math.max(1, sec.bars - 1); x.forEach((z) => { if (!z.on && z.s % 2 && p > 0.6 && r() < (p - 0.6) * 1.6) { z.on = true; z.iv = 0; } }); if (left <= 2) x.forEach((z) => { z.iv += z.iv < 12 && z.s >= 8 ? 12 : 0; }); } // tighter and higher towards the drop
  if (hot && E.isTop(song, si)) { let add = 2; x.forEach((z) => { if (add && !z.on && z.s % 4 === 3) { z.on = true; z.iv = 12; add--; } }); }
  if (hot && k % 4 === 3) { const s = r.pick([10, 11, 13, 14]); x[s].on = true; x[s].iv = r.pick(tones.filter((t) => t > 0)); x[s].acc = true; x[s].sl = s < 15; if (s < 15) x[s + 1].on = true; } // the fourth bar looks round the corner
  if (hot && k % 8 === 7) { const w = r(); if (w < 0.4) x.forEach((z) => { if (z.s >= 12) z.on = false; }); else if (w < 0.6) x.forEach((z) => { if (z.s >= 8 && z.s < 12) z.on = false; }); else [12, 13, 14, 15].forEach((s, i) => { x[s].on = true; x[s].iv = [0, 12, tones[tones.length - 1], 12][i]; x[s].acc = i === 1 || i === 3; x[s].sl = i === 2; }); } // the eighth holds its breath, or runs
  return x.filter((z) => z.on);
};
E.acidNotes = (song, si, k, base, vel) => { const ST = E.STEP, x = E.acidBarNow(song, si, k), on = new Set(x.map((z) => z.s)), g = rng(hash(song.seed, 'acidvel', si, k)); return x.map((z) => { const sl = z.sl && on.has(z.s + 1); let p = base + z.iv; while (p > 60) p -= 12; return { t: z.s * ST, d: sl ? ST + 30 : z.acc ? ST - 10 : ST - 34, p, v: clamp(Math.round((z.acc ? 122 : 82 + (z.s === 0 ? 8 : 0)) * vel) + g.int(7) - 3, 40, 127) }; }); };
E.acidBass = function (notes, song, R) {
  if (!song.arr || song.bassStyle || E.meter(song).steps !== 16 || !notes.length) return notes; const BT = E.barTicks(song), total = E.totalBars(song), base = E.acidRoot(song), by = {}, out = notes.filter((n) => n.ks);
  notes.forEach((n) => { if (!n.ks) { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); } });
  for (let b = 0; b < total; b++) { if (!by[b]) continue; const at = E.sectionAt(song, b); if (!at || b === total - 1 || !E.machineish(song, at.s, 'bass') || E.barOwnOf(song, at.s, 'bass', at.inBar)) { out.push(...by[b]); continue; }
    const t = at.s.type, p = at.s.bars > 1 ? at.inBar / (at.s.bars - 1) : 1, vel = t === 'intro' ? 0.8 + 0.15 * p : t === 'outro' ? 0.95 - 0.2 * p : t === 'break' ? 0.82 : 0.94 + 0.06 * p; let xs = E.acidNotes(song, at.i, at.inBar, base, vel); const endK = E.endingOf(song, at.i, at.inBar); if (endK && E.STOPS.includes(endK)) xs = E.stopNotes('bass', xs, endK, BT); xs.forEach((n) => out.push(Object.assign(n, { t: n.t + b * BT }))); }
  return out.sort((a, z) => a.t - z.t);
};
// the second 303: in the holes of the first, as an answer in the last two bars of four, or for a moment the same line an octave up
E.acidLead = function (notes, song, R) {
  if (!song.arr || song.voice || E.meter(song).steps !== 16 || !notes.length) return notes; const BT = E.barTicks(song), ST = E.STEP, base = E.acidRoot(song) + 24, by = {}, out = notes.filter((n) => n.ks);
  notes.forEach((n) => { if (!n.ks) { const b = Math.floor((n.t + 45) / BT); (by[b] = by[b] || []).push(n); } });
  for (const key of Object.keys(by)) { const b = +key, at = E.sectionAt(song, b); if (!at || !['drop', 'chorus'].includes(at.s.type) || b === E.totalBars(song) - 1 || !E.machineish(song, at.s, 'melody') || E.barOwnOf(song, at.s, 'melody', at.inBar)) { out.push(...by[b]); continue; }
    const k = at.inBar, ph = Math.floor(k / 8), last = ph === Math.floor((at.s.bars - 1) / 8), way = last && E.isTop(song, at.i) ? 'double' : E.pickW(rng(hash(song.seed, 'acidlead', at.i, ph)), { holes: 4, answer: 4, double: 1 }), low = E.acidBarNow(song, at.i, k), busy = new Set(low.map((z) => z.s)), { tones } = E.acidPattern(song, at.i, ph), q = rng(hash(song.seed, 'acidhook', at.i, Math.floor(ph / 2))); let xs = [];
    if (way === 'double') xs = low.filter((z) => z.acc || z.s % 4 !== 1).map((z) => ({ s: z.s, iv: z.iv % 12, acc: z.acc, sl: z.sl }));
    else { const own = [...Array(16).keys()].filter((s) => !busy.has(s) && s > 0), pool = way === 'answer' ? own.concat([6, 8, 11, 14].filter((s) => !own.includes(s))) : own; const n = way === 'answer' ? 5 : 4; for (let i = 0; i < n && pool.length; i++) { const s = pool.splice(q.int(pool.length), 1)[0]; xs.push({ s, iv: q.pick(tones.concat([7])), acc: i === 0, sl: i === 1 }); } if (way === 'answer' && k % 4 < 2) xs = []; else if (k % 4 === 3 && xs.length > 2) xs[xs.length - 1].iv += 12; }
    xs.sort((a, z) => a.s - z.s).forEach((z, i) => { const nx = xs[i + 1] ? xs[i + 1].s : 16, len = way === 'double' ? 1 : Math.min(nx - z.s, z.sl ? 3 : z.acc ? 2 : 1); let p = base + z.iv; while (p > 84) p -= 12; out.push({ t: b * BT + z.s * ST, d: len * ST - 18, p, v: (z.acc ? 108 : 78) - (way === 'double' ? 10 : 0) }); }); }
  return out.sort((a, z) => a.t - z.t);
};
E.bassGroove = function (notes, song, R) {
  const g = (E.GENRES[song.genre] || {}).bass; if (E.FREE_BASS.has(g) || song.genre === 'acid') return notes;
  const BT = E.barTicks(song), S = E.STEP, total = E.totalBars(song), r = rng(hash(song.seed, 'bass-groove'));
  let out = notes.map((n) => Object.assign({}, n));
  // sit with the kick
  if (E.LOCK_BASS.has(song.genre)) { for (let b = 0; b < total; b++) { let ks = []; try { ks = R.bar('beat', b, {}).filter((n) => n.lane === 0 || n.lane === 1).map((n) => n.t + b * BT); } catch (e) { ks = []; }
    if (!ks.length) continue; for (const n of out) { if (n.ks || Math.floor(n.t / BT) !== b) continue; let best = null; for (const k of ks) if (Math.abs(k - n.t) <= S * 0.6 && (best == null || Math.abs(k - n.t) < Math.abs(best - n.t))) best = k; if (best != null) n.t = best; } } }
  const byBar = {}; for (const n of out) if (!n.ks) (byBar[Math.floor(n.t / BT)] = byBar[Math.floor(n.t / BT)] || []).push(n);
  const adds = [];
  for (let b = 0; b < total - 1; b++) { const ns = (byBar[b] || []).sort((a, c) => a.t - c.t), nx = (byBar[b + 1] || []).sort((a, c) => a.t - c.t); if (!ns.length) continue;
    const at = E.sectionAt(song, b), at2 = E.sectionAt(song, b + 1); if (!at) continue;
    const newSec = at2 && at2.i !== at.i, phraseEnd = (at.inBar % 4) === 3, last = ns[ns.length - 1];
    // a pickup into the next phrase or section: two sixteenths walking to the next root
    if ((newSec || (phraseEnd && r.chance(0.6))) && nx.length) { const target = nx[0].p, endT = (b + 1) * BT; if (last.t + last.d > endT - 2 * S) last.d = Math.max(S - 10, endT - 2 * S - last.t - 10);
      if (last.t < endT - 2 * S) { const step = target > last.p ? -1 : 1, sc = E.SCALES[song.key.scale] || E.SCALES.minor, inSc = (p) => sc.includes((((p - song.key.root) % 12) + 12) % 12);
        let a = target + step; while (!inSc(a)) a += step; const v = Math.round((last.v || 96) * 0.82);
        adds.push({ t: endT - 2 * S, d: S - 12, p: a + (r.chance(0.3) ? -step * 0 : 0), v }, { t: endT - S, d: S - 12, p: target + (target - a > 0 ? -1 : 1), v: v + 6 }); } }
    // a ghost now and then: the note before repeats softly
    else if (r.chance(0.22) && ns.length >= 2) { const i = 1 + r.int(ns.length - 1), n = ns[i], t = n.t - S; if (t > ns[i - 1].t + S / 2 && !ns.some((m) => Math.abs(m.t - t) < S / 2)) adds.push({ t, d: S - 20, p: ns[i - 1].p, v: Math.round(n.v * 0.55) }); }
    // an octave pop at the end of an eight bar phrase
    if ((at.inBar % 8) === 7 && r.chance(0.5) && ns.length) { const n = ns[ns.length - 1]; if (n.p + 12 <= 60) { n.p += 12; n.v = Math.min(127, n.v + 6); } } }
  out = out.concat(adds).sort((a, c) => a.t - c.t);
  for (let i = 0; i < out.length - 1; i++) if (!out[i].ks && out[i].t + out[i].d > out[i + 1].t) out[i].d = Math.max(30, out[i + 1].t - out[i].t - 8);
  return out;
};
root.DMM = E;
if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Resample (its brain is called Dig): dig through a crate of tracks that never existed, put the needle down, take the sample as MIDI.
   (Dec 25 2026.) A sample is a window onto something bigger. So nothing here writes a loop: a whole track plays first
   (the Music Studio engine makes it, or it is his own MIDI, WAV or MP3), and the window cuts a piece out of it, with the notes that
   were already ringing when the needle came down and the ones that are cut off at the end.
   The machine looks for the places people sample from: open bars where few play, a hook, a bass and a beat, the turn before the next part,
   the drummer alone. Then two moves: shake (other notes, same harmony) and chop (the same notes, cut up and laid down in another order).
   No AI: fixed music rules and a seeded dice. */
(function (root) {
  'use strict';
  const make = function (E) {
    const Dig = {}, PPQ = 480, S16 = 120, S8 = 240;
    const PARTS = Dig.PARTS = ['melody', 'answer', 'chords', 'pad', 'bass', 'beat'], PITCHED = PARTS.slice(0, 5);
    const K = 0, K2 = 1, SN = 2, CP = 3, HH = 4, OH = 5, PC = 6, CR = 7;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mod = (a, n) => ((a % n) + n) % n;
    const hash = (...xs) => { let h = 2166136261; const s = xs.join('|'); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
    const rng = (seed) => { let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r.int = (n) => Math.floor(r() * n); r.pick = (xs) => xs[Math.floor(r() * xs.length)]; r.w = (xs) => { let s = xs.reduce((q, x) => q + x[1], 0) * r(); for (const x of xs) { s -= x[1]; if (s < 0) return x[0]; } return xs[xs.length - 1][0]; }; return r; };
    const sum = (xs) => xs.reduce((a, b) => a + b, 0);
    Dig.rng = rng; Dig.hash = hash;

    /* ---------- the crate ---------- */
    Dig.CRATE = [['funk', 'Funk and disco'], ['blues', 'Blues'], ['dub', 'Dub'], ['pop', 'Pop'], ['triphop', 'Trip hop'], ['newwave', 'New wave'], ['songwriter', 'Singer songwriter'], ['rock', 'Rock'], ['hiphop', 'Hip hop'], ['synthwave', 'Synthwave'],
      ['punk', 'Punk'], ['breakbeat', 'Breakbeat'], ['house', 'House'], ['techno', 'Techno'], ['acid', 'Acid'], ['dnb', 'Drum and bass'], ['chillout', 'Chillout'], ['ambient', 'Ambient']];

    // a whole track from the Studio engine, as plain notes per part
    /* ---------- one groove per record ----------
       (Dec 26 2026, his verdict on a bassist who played another line in every bar: "flinke zooitje, erger dan het was". Measured against the tracks he approved: there the bass lies on its root for 70 to 97 percent of the time, and the kick stands on the same two places in every bar.) So a groove is one thing that stays: the one, and one other place where bass and kick meet. Which place that is, and what the bass does there, is what makes one record different from the next */
    const STEADY = new Set(['triphop', 'hiphop', 'chillout']);
    Dig.newCell = function (r) { const at = r.pick([7, 7, 7, 10, 10, 6, 6, 8, 11, 3]), late = at < 9 && r() < 0.5 ? r.pick([10, 11, 13, 14].filter((q) => q - at > 2)) : at === 10 && r() < 0.35 ? 13 : at === 3 ? r.pick([8, 10]) : 0; return { at, late, up: r.pick([12, 12, 12, 0, 0, 7]), low: r.pick([0, 0, -2, 7]), kick: [0, at].concat(late && r() < 0.6 ? [late] : []) }; };
    /* lay the cell under the chords: the root long, the meeting place, and once in four bars a step to what comes */
    Dig.layCell = function (cell, c) { const { scale, root, bars, low, v, old, skip } = c, out = [], near = (pc) => { let p = pc; while (p < low - 6) p += 12; return p; }, inKey = (p) => scale.has(mod(p, 12)), snap = (p) => { for (const d of [0, -1, 1, -2, 2]) if (inKey(p + d)) return p + d; return p; };
      for (const b of bars) { if (skip && skip(b)) { out.push(...(old[b] || [])); continue; } const ro = near(root(b)), t = b * BT4, odd = b % 2, put = (q, p, d, g) => out.push({ t: t + q * S16, d: Math.round(d * S16), p, v: Math.max(34, Math.min(120, Math.round(v * g))) }), end = cell.late || 16, turn = b % 4 === 3; put(0, ro, Math.min(cell.at - 0.6, 6), 1.08); let hi = cell.up === 7 ? snap(ro + 7) : ro + cell.up; if (hi > low + 14) hi -= 12; put(cell.at, hi, Math.min(end - cell.at - 0.3, 3.8), 0.92); if (cell.late && (odd || cell.late < 12)) put(cell.late, cell.low ? snap(ro + cell.low) : ro, Math.min(15.7 - cell.late, 1.8), 0.8);
        if (turn && cell.at < 12) { const nx = near(root(b + 1) == null ? root(b) : root(b + 1)), s = nx - ro, step = Math.abs(s) > 2 && Math.abs(s) < 8 ? snap(nx - Math.sign(s) * 2) : snap(nx - 2); if (!cell.late || cell.late < 13) put(14, step, 1.8, 0.78); } }
      return out; };
    const BT4 = 1920;
    function hook(parts, c) { const { genre, seed, BT, key, ch, up } = c, bass = parts.bass; if (!STEADY.has(genre) || BT !== 1920 || bass.length < 16) return; const r = rng(hash(seed, 'cell')); if (r() < 0.45) return; /* many a record of the Studio has its groove already */ const by = {}; bass.forEach((n) => { const b = Math.floor((n.t + 40) / BT); (by[b] = by[b] || []).push(n); }); const bs = Object.keys(by).map(Number), S = E.SCALES[key.scale] || E.SCALES.minor, low = bass.map((n) => n.p).sort((a, z) => a - z)[bass.length >> 1], v = bass.map((n) => n.v).sort((a, z) => a - z)[bass.length >> 1], cl = Dig.newCell(r), root = (b) => (ch[b] ? ch[b].root : by[b] ? mod(by[b][0].p, 12) : null);
      parts.bass = Dig.layCell(cl, { scale: new Set(S.map((x) => mod(x + key.root + (up[0] || 0), 12))), root, bars: bs, low, v, old: by, skip: (b) => b % 8 === 7 || by[b].length < 2 && b % 2 === 1 }).sort((a, z) => a.t - z.t); parts.beat = Dig.steadyKick(parts.beat, cl.kick, (b) => !by[b] || b % 8 === 7); }
    /* the kick stands. It keeps its place, bar after bar, and only the last bar of a phrase may say something extra */
    Dig.steadyKick = function (beat, places, skip) { const by = {}, out = []; beat.forEach((n) => { const b = Math.floor((n.t + 40) / BT4); if (n.lane < 2) (by[b] = by[b] || []).push(n); else out.push(n); }); for (const k in by) { const b = +k, ks = by[k], sl = (n) => Math.round((n.t - b * BT4) / S16), on = new Set(ks.map(sl)); if (skip(b) || ks.length < 2 || [0, 4, 8, 12].every((q) => on.has(q))) { out.push(...ks); continue; } const want = typeof places === 'function' ? places(b) : places, loud = ks.map((n) => n.v).sort((a, z) => a - z)[ks.length >> 1], main = ks[0].lane, off = ks[0].t - (b * BT4 + sl(ks[0]) * S16); want.forEach((q) => { const own = ks.find((n) => sl(n) === q); out.push(own || { t: Math.max(0, b * BT4 + q * S16 + off), d: 60, lane: main, v: Math.max(48, Math.min(122, Math.round(loud * (q ? 0.94 : 1.04)))) }); }); if (b % 4 === 3) { const extra = ks.filter((n) => !want.includes(sl(n)) && sl(n) > 8 && sl(n) !== 12)[0]; if (extra) out.push(extra); } } return out.sort((a, z) => a.t - z.t); };

    Dig.hook = hook;
    Dig.record = function (genre, seed) {
      const song = E.newSong(genre, { seed }), BT = E.barTicks(song), bars = E.totalBars(song), R = E.makeRenderer(song), lift = E.liftOf ? E.liftOf(song) : null, parts = {}, ch = [], up = [];
      for (const p of PARTS) { parts[p] = []; if (!song.parts[p] || song.parts[p].mode === 'off') continue; song.parts[p].plugin = p === 'beat' ? 'xo' : 'plain'; }
      for (const p of PARTS) { if (!song.parts[p] || song.parts[p].mode === 'off') continue; let xs = []; try { xs = E.renderSong(song, p, { polished: true }); } catch (e) { xs = []; }
        parts[p] = xs.filter((n) => !n.ks && n.v > 0).map((n) => (p === 'beat' ? { t: Math.max(0, Math.round(n.t)), d: 60, lane: n.lane < 8 ? n.lane : PC, v: n.v } : { t: Math.max(0, Math.round(n.t)), d: Math.max(20, Math.round(n.d)), p: Math.round(n.p), v: n.v })).sort((a, z) => a.t - z.t); }
      let b0 = 0; const sections = song.sections.map((s, i) => { const x = { type: s.type, bars: s.bars, start: b0 }; for (let k = 0; k < s.bars; k++) { const u = lift && i >= lift.from ? lift.by : 0; let c = null; try { const y = R.res(i).ctxChords; c = y && y.bars[k % song.L]; } catch (e) { c = null; } ch.push(c ? { root: mod(c.root + u, 12), q: c.q, pcs: E.chordPcs(c).map((q) => mod(q + u, 12)) } : null); up.push(u); } b0 += s.bars; return x; });
      hook(parts, { genre, seed, BT, bars, key: song.key, ch, up });
      return { kind: 'studio', genre, seed, name: '', bpm: song.bpm, meter: song.meter, BT, bars, key: { root: song.key.root, scale: song.key.scale }, parts, sections, ch, up };
    };

    /* ---------- where to put the needle ---------- */
    Dig.KIND = { open: 'Open bars: there is room here', hook: 'The hook', riff: 'Bass and beat', turn: 'The turn into the next part', full: 'Everybody at once', drums: 'The drummer alone' };
    const inWin = (xs, a, z) => { let lo = 0, hi = xs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m].t < a) lo = m + 1; else hi = m; } const out = []; for (let i = lo; i < xs.length && xs[i].t < z; i++) out.push(xs[i]); return out; };
    Dig.look = function (rec, a, len) {
      const f = { n: {}, voices: [], beat: 0, ch: 0 }; for (const p of PARTS) { const xs = inWin(rec.parts[p], a - 30, a + len - 30); f.n[p] = xs.length; if (p === 'beat') f.beat = xs.length; else if (xs.length || rec.parts[p].some((n) => n.t < a && n.t + n.d > a + len / 2)) f.voices.push(p); }
      const b0 = Math.round(a / rec.BT), nb = Math.max(1, Math.round(len / rec.BT)), roots = new Set(); for (let b = b0; b < b0 + nb; b++) if (rec.ch[b]) roots.add(rec.ch[b].root + ':' + rec.ch[b].pcs.join()); f.ch = roots.size; f.bars = nb;
      const m = inWin(rec.parts.melody, a - 30, a + len - 30).concat(inWin(rec.parts.answer, a - 30, a + len - 30)); f.tones = new Set(m.map((n) => n.p)).size; f.mel = m.length; f.low = new Set(inWin(rec.parts.bass, a - 30, a + len - 30).map((n) => n.p)).size; f.ev = new Set([].concat(...PITCHED.map((p) => inWin(rec.parts[p], a - 30, a + len - 30).map((n) => p[0] + Math.round(n.t / S16))))).size; return f;
    };
    Dig.spots = function (rec, bars, seed) {
      const r = rng(hash(rec.seed || rec.name, 'spots', bars, seed || 0)), BT = rec.BT, len = bars * BT, by = {}; const add = (kind, b, s, off) => { (by[kind] = by[kind] || []).push({ kind, start: b * BT + (off || 0), s: s + r() * 2.2 }); };
      const secs = rec.sections.length ? rec.sections : [{ type: 'verse', bars: rec.bars, start: 0 }];
      for (const sec of secs) { const end = sec.start + sec.bars; for (let b = sec.start; b + bars <= end; b++) { const k = b - sec.start, f = Dig.look(rec, b * BT, len), nv = f.voices.length, grid = k % Math.min(4, Math.max(1, bars)) ? -1.2 : 0, db = f.beat / bars;
          const harm = f.n.chords + f.n.pad > 0 || f.voices.includes('pad') || f.voices.includes('chords'); if (!nv && !f.beat) continue;
          const ev = f.ev / bars, pull = Math.min(7, ev) * 0.4 + Math.min(4, f.ch) * 0.9 + Math.min(6, f.tones) * 0.55 + Math.min(4, f.low) * 0.45; // something has to happen in it: an empty bar is no find
          if (harm && nv >= 1 && nv <= 3 && ev >= 2) add('open', b, 2 + pull - (nv === 1 ? 1.5 : 0) - Math.min(3, db * 0.14) + grid);
          if (f.mel >= 3 * Math.sqrt(bars) && f.tones >= 3 && harm) add('hook', b, 2.5 + pull - Math.max(0, nv - 3) * 0.7 + grid, r() < 0.3 ? r.pick([-S8, -PPQ]) : 0);
          if (f.n.bass >= 2 * bars && nv <= 2 && db >= 3) add('riff', b, 4 + Math.min(8, f.n.bass / bars) * 0.4 - (nv - 1) + grid);
          if (nv >= 4 && db >= 4) add('full', b, 4 + nv * 0.5 + Math.min(3, f.ch) * 0.7 + (sec.type === 'chorus' || sec.type === 'drop' ? 1.5 : 0) + grid);
          if (db >= 5 && nv <= 0) add('drums', b, 5 + Math.min(12, db) * 0.2 + grid);
          if (b + bars === end && end < rec.bars && (nv >= 1 || db >= 4)) add('turn', b, 5 + Math.min(3, f.ch) * 0.6 + r()); } }
      const order = r() < 0.55 ? ['open', 'hook', 'riff', 'turn', 'open', 'full', 'drums'] : ['hook', 'open', 'turn', 'riff', 'open', 'full', 'drums'], used = [], out = [], far = (x) => used.every((u) => Math.abs(u - x.start) >= len * 0.9); for (const k in by) by[k].sort((a, z) => z.s - a.s);
      for (let round = 0; round < 6; round++) for (const k of order) { const i = (by[k] || []).findIndex(far); if (i < 0) continue; const x = by[k].splice(i, 1)[0]; if (x.start < 0) x.start = 0; if (x.start + len > rec.bars * BT) continue; used.push(x.start); out.push(x); }
      if (!out.length) out.push({ kind: 'full', start: 0, s: 0 }); return out;
    };

    /* ---------- the cut: what rings in rings in, what is cut off is cut off ---------- */
    Dig.cut = function (rec, start, len) {
      const parts = {}; for (const p of PARTS) { const out = []; for (const n of rec.parts[p]) { if (n.t >= start + len - 30) break; const e = n.t + n.d; if (n.t >= start - 30) out.push(Object.assign({}, n, { t: Math.max(0, n.t - start), d: Math.max(20, Math.min(e, start + len) - Math.max(n.t, start)) })); else if (p !== 'beat' && e > start + 90) out.push(Object.assign({}, n, { t: 0, d: Math.min(e, start + len) - start, v: Math.max(20, Math.round(n.v * 0.74)), ring: 1 })); } parts[p] = out; }
      return { parts, map: [{ at: 0, from: start, len }], len, BT: rec.BT };
    };
    // which moment of the record is heard at this moment of the sample
    const srcAt = (st, t) => { for (const m of st.map) if (t >= m.at && t < m.at + m.len) return m.from + (t - m.at); return st.map.length ? st.map[0].from + mod(t, st.len) : t; };
    const chordAt = (rec, st, t) => { const b = clamp(Math.floor((srcAt(st, t) + 20) / rec.BT), 0, rec.bars - 1); for (let q = b; q >= 0 && q > b - 8; q--) if (rec.ch[q]) return rec.ch[q]; return rec.ch.find(Boolean) || { root: rec.key.root, pcs: [0, 3, 7].map((x) => mod(rec.key.root + x, 12)) }; };
    const scaleAt = (rec, st, t) => { const b = clamp(Math.floor((srcAt(st, t) + 20) / rec.BT), 0, rec.bars - 1), sc = E.SCALES[rec.key.scale] || E.SCALES.minor, u = rec.up ? rec.up[b] || 0 : 0; return new Set(sc.map((x) => mod(x + rec.key.root + u, 12))); };
    Dig.chordAt = chordAt;
    const near = (p, ok, lo, hi, dir) => { let best = null; for (let d = 0; d <= 12; d++) for (const s of dir ? [dir, -dir] : [1, -1]) { const q = p + s * d; if (q >= lo && q <= hi && ok(mod(q, 12))) { if (best == null) best = q; return best; } } return p; };

    /* ---------- shake: other notes, the same harmony ----------
       every choice hangs on the place in the bar, so what changes in bar one changes in bar two as well: it stays one idea; the last bar may say it differently */
    Dig.shake = function (rec, st, locks, amount, seed) {
      const a = clamp(amount, 0, 1), out = { parts: {}, map: st.map, len: st.len, BT: st.BT }, BT = st.BT, nb = Math.max(1, Math.round(st.len / BT)), last = nb - 1;
      const dice = (part) => { const own = (t) => { const b = Math.floor((t + 30) / BT); return nb > 1 && b === last ? 'end' : 'all'; }; const f = (t, q) => { const pos = Math.round(mod(t + 30, BT) / S16); const g = hash(seed, part, own(t) === 'end' && hash(seed, part, 'ownend', pos) % 100 < 45 ? 'end' : 'all', pos, q); return rng(g)(); }; f.pick = (t, q, xs) => xs[Math.floor(f(t, q) * xs.length)]; return f; };
      for (const p of PARTS) { const ns = st.parts[p]; if (locks && locks[p] || !ns.length) { out.parts[p] = ns; continue; } let xs = p === 'beat' ? shakeBeat(st, ns, a, dice(p), seed) : p === 'bass' ? shakeBass(rec, st, ns, a, dice(p)) : p === 'chords' || p === 'pad' ? shakeChords(rec, st, ns, a, dice(p), p, seed) : shakeLine(rec, st, ns, a, dice(p), p, seed); xs = xs.filter((n) => n && n.t >= 0 && n.t < st.len - 20).sort((x, y) => x.t - y.t); xs.forEach((n) => { n.d = Math.max(30, Math.min(n.d, st.len - n.t)); }); out.parts[p] = xs.length ? xs : ns; }
      return settle(rec, out, locks);
    };
    const mono = (xs) => { xs.sort((a, z) => a.t - z.t || z.v - a.v); const out = []; for (const n of xs) { const y = out[out.length - 1]; if (y && n.t - y.t < 40) continue; if (y && y.t + y.d > n.t - 6) y.d = Math.max(30, n.t - y.t - 6); out.push(n); } return out; };
    function shakeBass(rec, st, ns, a, r) {
      const BT = st.BT, lo = Math.max(26, Math.min(...ns.map((n) => n.p)) - 5), hi = Math.min(58, Math.max(...ns.map((n) => n.p)) + 5), taken = new Set(ns.map((n) => Math.round(n.t / S16))), xs = [];
      ns.forEach((n, i) => { const pos = mod(Math.round(n.t / S16), BT / S16), strong = pos === 0 || pos === 8, c = chordAt(rec, st, n.t), sc = scaleAt(rec, st, n.t), nx = ns[i + 1], m = Object.assign({}, n);
        if (!strong && r(n.t, 'drop') < 0.2 * a) return;
        if (!strong && r(n.t, 'move') < 0.45 * a) { const d = r(n.t, 'dir') < 0.5 ? -S16 : S16, s = Math.round((n.t + d) / S16); if (!taken.has(s) && s > 0 && (s * S16) % BT) { taken.delete(Math.round(n.t / S16)); taken.add(s); m.t += d; } }
        if (strong ? r(n.t, 'tone') < 0.16 * a : r(n.t, 'tone') < 0.75 * a) { const nc = nx ? chordAt(rec, st, nx.t) : c; if (!strong && nx && nx.t - n.t <= S8 + 30 && r(n.t, 'lead') < 0.35) m.p = near(nx.p + (r(n.t, 'side') < 0.5 ? -1 : 2), (pc) => sc.has(pc) || pc === mod(nx.p - 1, 12), lo, hi); else { const iv = r.pick(n.t, 'iv', [0, 0, 0, 7, 7, 12, 12, 't', 't', 's']); const pc = iv === 't' ? c.pcs[1 % c.pcs.length] : iv === 's' ? c.pcs[3] != null ? c.pcs[3] : mod(c.root + 10, 12) : mod(c.root + iv, 12), base = iv === 12 ? n.p + 7 : n.p; if (sc.has(pc) || c.pcs.includes(pc)) m.p = near(base, (q) => q === pc, lo, hi); } void nc; }
        if (r(n.t, 'len') < 0.4 * a) m.d = r(n.t, 'short') < 0.6 ? Math.max(60, Math.round(n.d * 0.45)) : Math.round(n.d * 1.6);
        xs.push(m);
        if (strong && n.t > 0 && r(n.t, 'pick') < 0.4 * a) { const s = Math.round(n.t / S16) - 1; if (!taken.has(s)) { taken.add(s); xs.push({ t: n.t - S16, d: 90, p: near(m.p + (r(n.t, 'pside') < 0.5 ? -2 : -5), (q) => sc.has(q), lo, hi), v: Math.round(n.v * 0.66) }); } } });
      return mono(xs);
    }
    const groups = (ns) => { const gs = []; for (const n of ns.slice().sort((x, y) => x.t - y.t || x.p - y.p)) { const g = gs[gs.length - 1]; if (g && n.t - g.t < 45) g.n.push(n); else gs.push({ t: n.t, n: [n] }); } return gs; };
    function shakeChords(rec, st, ns, a, r, part, seed) {
      const lo = Math.min(...ns.map((n) => n.p)) - 4, hi = Math.max(...ns.map((n) => n.p)) + 4, xs = [], gs = groups(ns), dir = hash(seed, part, 'way') % 2 ? 1 : -1; let first = true;
      gs.forEach((g, i) => { const c = chordAt(rec, st, g.t), sc = scaleAt(rec, st, g.t), nx = gs[i + 1], ring = g.n.some((n) => n.ring); let ps = g.n.map((n) => n.p); const D = Math.max(...g.n.map((n) => n.d)), v = Math.round(sum(g.n.map((n) => n.v)) / g.n.length);
        if (!first && part === 'chords' && r(g.t, 'drop') < 0.16 * a) return; first = false;
        if (ps.length >= 2 && r(g.t, 'inv') < 0.85 * a) { const k = 1 + (r(g.t, 'k') < 0.4 * a ? 1 : 0); for (let q = 0; q < k; q++) { ps.sort((x, y) => x - y); if (dir > 0 && ps[0] + 12 <= hi) ps[0] += 12; else if (ps[ps.length - 1] - 12 >= lo) ps[ps.length - 1] -= 12; } }
        if (ps.length >= 3 && r(g.t, 'colour') < 0.6 * a) { const cand = [2, 9, 10, 5].map((x) => mod(c.root + x, 12)).filter((pc) => sc.has(pc) && !c.pcs.some((q) => mod(pc - q, 12) === 1 || mod(q - pc, 12) === 1 && q !== c.root)); if (cand.length) { const pc = r.pick(g.t, 'cpc', cand), j = ps.findIndex((p) => mod(p - c.root, 12) === 7), k = j >= 0 ? j : ps.length - 1; ps[k] = near(ps[k], (q) => q === pc, lo, hi); } }
        ps = [...new Set(ps)]; let t = g.t; if (part === 'chords' && !ring && r(g.t, 'move') < 0.5 * a) { const d = r.pick(g.t, 'by', [-S16, S16, S8, -S8]); if (t + d > 0 && (!nx || t + d < nx.t - 60) && t + d < st.len - S16) t += d; }
        const room = (nx ? nx.t : st.len) - t; let d = Math.min(D, Math.max(60, room)); if (part === 'chords' && r(g.t, 'len') < 0.45 * a) d = r(g.t, 'short') < 0.55 ? Math.max(80, Math.min(d, S8)) : Math.min(room, Math.round(D * 1.8));
        const say = (tt, dd, vv, qs) => qs.forEach((p, q) => xs.push({ t: tt + (g.n[q % g.n.length].t - g.t), d: dd, p, v: clamp(vv + (g.n[q % g.n.length].v - v), 20, 124) }));
        if (part === 'pad' && D >= PPQ * 2 && r(g.t, 'sus') < 0.45 * a) { const h = Math.round(d / 2 / S8) * S8, third = ps.findIndex((p) => [3, 4].includes(mod(p - c.root, 12))); if (third >= 0 && h > S8) { const q = ps.slice(); q[third] = near(q[third], (pc) => pc === mod(c.root + 5, 12) || pc === mod(c.root + 2, 12), lo, hi); say(t, h - 10, v, q); say(t + h, d - h, v - 4, ps); return; } }
        say(t, d, v, ps); if (part === 'chords' && r(g.t, 'echo') < 0.4 * a && room > PPQ) { const e = r.pick(g.t, 'eby', [S16 * 3, S8, S16 * 2, S16 * 3]); say(t + e, Math.min(110, room - e), Math.round(v * 0.68), ps.slice(-3)); xs.filter((n) => n.t < t + e && n.t + n.d > t + e && n.t >= t - 40).forEach((n) => { n.d = t + e - n.t - 8; }); } });
      return xs;
    }
    function shakeLine(rec, st, ns, a, r, part, seed) {
      const BT = st.BT, lo = Math.min(...ns.map((n) => n.p)) - 4, hi = Math.max(...ns.map((n) => n.p)) + 5, g = rng(hash(seed, part, 'line')), xs = ns.map((n) => Object.assign({}, n)), frag = PPQ * 2, sc0 = scaleAt(rec, st, 0);
      const step = (p, k, sc) => { let q = p; for (let i = 0; i < Math.abs(k); i++) { do { q += Math.sign(k); } while (!sc.has(mod(q, 12)) && Math.abs(q - p) < 24); } return q; };
      const ways = {}; for (let f = 0; f * frag < st.len; f++) { const kf = nb2(f, st, frag); ways[f] = ways[kf] && f !== kf && g() < 0.6 ? ways[kf] : g() < 0.25 + 0.7 * a ? g.w([['turn', 3], ['up', 2], ['down', 2], ['back', 2], ['same', 1.5], ['call', 1.5]]) : 'same'; }
      const byF = {}; xs.forEach((n) => { const f = Math.floor((n.t + 30) / frag); (byF[f] = byF[f] || []).push(n); });
      for (const f of Object.keys(byF)) { const q = byF[f], way = ways[f] || 'same', o = q.map((n) => n.p), piv = o[0]; q.forEach((n, i) => { const sc = scaleAt(rec, st, n.t); if (way === 'turn') n.p = piv - (o[i] - piv); else if (way === 'up') n.p = step(o[i], 2, sc); else if (way === 'down') n.p = step(o[i], -2, sc); else if (way === 'back') n.p = o[o.length - 1 - i]; else if (way === 'call') n.p = i % 2 ? step(o[0], i > 2 ? 1 : 2, sc) : o[0]; }); }
      const taken = new Set(xs.map((n) => Math.round(n.t / S16))), out = [];
      xs.forEach((n) => { const pos = mod(Math.round(n.t / S16), BT / S16), strong = pos % 4 === 0, c = chordAt(rec, st, n.t), sc = scaleAt(rec, st, n.t); if (!strong && xs.length > 3 && r(n.t, 'drop') < 0.26 * a) return;
        if (!strong && r(n.t, 'move') < 0.4 * a) { const d = r(n.t, 'dir') < 0.5 ? -S16 : S16, s = Math.round((n.t + d) / S16); if (!taken.has(s) && s > 0) { taken.add(s); n.t += d; } }
        while (n.p > hi) n.p -= 12; while (n.p < lo) n.p += 12; n.p = strong || n.d >= PPQ ? near(n.p, (pc) => c.pcs.includes(pc), lo - 3, hi + 3) : sc.has(mod(n.p, 12)) ? n.p : near(n.p, (pc) => sc.has(pc), lo - 3, hi + 3);
        if (r(n.t, 'len') < 0.3 * a) n.d = r(n.t, 'short') < 0.5 ? Math.max(60, Math.round(n.d * 0.5)) : Math.round(n.d * 1.7); out.push(n);
        if (n.d >= PPQ * 1.5 && r(n.t, 'grace') < 0.4 * a) { const p2 = near(n.p + (r(n.t, 'gs') < 0.5 ? 2 : -2), (pc) => sc.has(pc), lo - 3, hi + 3); out.push({ t: n.t + PPQ, d: Math.min(S8, n.d - PPQ), p: p2, v: Math.round(n.v * 0.8) }); n.d = PPQ - 8; } });
      void sc0; return mono(out);
    }
    const nb2 = (f, st, frag) => { const per = Math.max(1, Math.round(st.BT / frag)); return f >= per ? f % per : f; }; // the same place in the first bar
    function shakeBeat(st, ns, a, r, seed) {
      const BT = st.BT, N = BT / S16, g = rng(hash(seed, 'beat')), has = {}, at = (t) => Math.round(t / S16); ns.forEach((n) => { has[n.lane + ':' + at(n.t)] = n; }); const loud = new Set(ns.filter((n) => (n.lane === SN || n.lane === CP) && n.v >= 78).map((n) => at(n.t))), out = [];
      const hatWay = g() < 0.35 + 0.5 * a ? g.pick(['thin', 'push', 'open', 'double', 'same']) : 'same', rot = g() < 0.6 * a ? g.pick([1, 2, 3, -1, -2]) : 0, offs = {}; ns.forEach((n) => { const o = n.t - at(n.t) * S16, k = at(n.t) % 2; (offs[k] = offs[k] || []).push(o); }); const swing = offs[1] ? Math.round(sum(offs[1]) / offs[1].length) : 0;
      ns.forEach((n) => { const s = at(n.t), pos = mod(s, N), m = Object.assign({}, n), kick = n.lane === K || n.lane === K2; if (n.lane === CR) { if (s === 0) out.push(m); return; }
        if (kick && pos !== 0) { if (r(n.t, 'kdrop') < 0.16 * a) return; if (pos % 4 && r(n.t, 'kmove') < 0.65 * a) { const d = r.pick(n.t, 'kby', [-1, 1, 2, -2]), s2 = s + d; if (s2 > 0 && mod(s2, N) && !loud.has(s2) && !has[n.lane + ':' + s2]) { delete has[n.lane + ':' + s]; has[n.lane + ':' + s2] = m; m.t = s2 * S16 + (mod(s2, 2) ? swing : 0); } } }
        if (n.lane === SN && n.v < 60 && r(n.t, 'gmove') < 0.5 * a) { const s2 = s + (r(n.t, 'gd') < 0.5 ? -1 : 1); if (!loud.has(s2) && !has[SN + ':' + s2]) m.t = s2 * S16 + (mod(s2, 2) ? swing : 0); }
        if (n.lane === HH || n.lane === OH) { if (hatWay === 'thin' && pos % 4 === 0 && n.lane === HH) return; if (hatWay === 'push' && pos % 4 === 0) m.v = Math.round(m.v * 0.62); if (hatWay === 'push' && pos % 4 === 2) m.v = Math.min(112, Math.round(m.v * 1.2)); if (hatWay === 'open' && n.lane === HH && pos === [6, 10, 14][hash(seed, 'op') % 3]) m.lane = OH; }
        if (n.lane === PC && rot) { const b = Math.floor(s / N), q = mod(pos + rot, N), s2 = b * N + q; m.t = s2 * S16 + (q % 2 ? swing : 0); }
        out.push(m); });
      for (let b = 0; b * BT < st.len; b++) { const T = b * BT; if (ns.some((n) => n.lane === K || n.lane === K2)) [6, 7, 10, 11, 14].forEach((s) => { const t = T + s * S16; if (r(t, 'kadd') < 0.16 * a && ![-1, 0, 1].some((d) => has[K + ':' + (b * N + s + d)] || has[K2 + ':' + (b * N + s + d)] || loud.has(b * N + s + d))) { has[K + ':' + (b * N + s)] = 1; out.push({ t: t + (s % 2 ? swing : 0), d: 60, lane: K, v: 78 + Math.round(r(t, 'kv') * 18) }); } });
        if (loud.size) [3, 7, 9, 15].forEach((s) => { const t = T + s * S16; if (r(t, 'ghost') < 0.3 * a && !has[SN + ':' + (b * N + s)] && !loud.has(b * N + s)) out.push({ t: t + swing, d: 60, lane: SN, v: 28 + Math.round(r(t, 'gv') * 16) }); });
        if (hatWay === 'double' && ns.some((n) => n.lane === HH)) { const beat = hash(seed, 'dbl') % 4; [1, 3].forEach((q) => { const s = beat * 4 + q; if (s < N && !has[HH + ':' + (b * N + s)]) out.push({ t: T + s * S16 + swing, d: 60, lane: HH, v: 40 + q * 4 }); }); } }
      const seen = new Set(); return out.filter((n) => { const k = n.lane + ':' + at(n.t); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    // two voices a half step apart on a held note are a mistake, not a colour: the one that may move steps onto the chord
    function settle(rec, st, locks) {
      const all = []; for (const p of PITCHED) st.parts[p].forEach((n) => all.push({ p, n })); const ov = (x, y) => Math.min(x.n.t + x.n.d, y.n.t + y.n.d) - Math.max(x.n.t, y.n.t);
      for (let i = 0; i < all.length; i++) for (let j = 0; j < all.length; j++) { const x = all[i], y = all[j]; if (i === j || x.p === y.p || (locks && locks[x.p]) || ov(x, y) < 170) continue; const d = mod(x.n.p - y.n.p, 12); if (d !== 1 && d !== 11) continue; const c = chordAt(rec, st, x.n.t); if (c.pcs.includes(mod(x.n.p, 12)) && !c.pcs.includes(mod(y.n.p, 12)) && !(locks && locks[y.p])) continue; const q = near(x.n.p, (pc) => c.pcs.includes(pc) && mod(pc - y.n.p, 12) !== 1 && mod(y.n.p - pc, 12) !== 1, x.n.p - 7, x.n.p + 7); if (q !== x.n.p) { st.parts[x.p] = st.parts[x.p].map((n) => (n === x.n ? (x.n = Object.assign({}, n, { p: q })) : n)); } }
      return st;
    }

    /* ---------- chop: cut it up like a pad player and lay the pieces down in another order ----------
       a piece starts where a note starts, plays on until the next piece cuts it off, and the phrase comes back with another ending */
    const piece = (st, from, dur, at, parts, out) => { for (const p of parts) for (const n of st.parts[p]) { const e = n.t + n.d; if (n.t >= from - 30 && n.t < from + dur - 20) out[p].push(Object.assign({}, n, { t: at + Math.max(0, n.t - from), d: Math.max(20, Math.min(e, from + dur) - Math.max(n.t, from)) })); else if (p !== 'beat' && n.t < from - 30 && e > from + 90) out[p].push(Object.assign({}, n, { t: at, d: Math.min(e, from + dur) - from, v: Math.max(20, Math.round(n.v * 0.8)) })); } };
    Dig.chop = function (rec, st, locks, amount, seed) {
      const r = rng(hash(seed, 'chop')), a = clamp(amount, 0, 1), len = st.len, BT = st.BT, U = S8, per = Math.round(BT / U), nb = Math.max(1, Math.round(len / BT)), free = PARTS.filter((p) => !(locks && locks[p]) && st.parts[p].length), pitched = free.filter((p) => p !== 'beat'); if (!free.length) return st;
      const withBeat = free.includes('beat') && (!pitched.length || a >= 0.7), parts = pitched.concat(withBeat ? ['beat'] : []), out = {}; for (const p of PARTS) out[p] = parts.includes(p) ? [] : st.parts[p];
      const on = {}; for (const p of parts) for (const n of st.parts[p]) { if (n.ring) continue; const s = Math.round(n.t / U) * U; if (Math.abs(n.t - s) > 62 || s >= len) continue; on[s] = (on[s] || 0) + n.v * (p === 'beat' ? 0.35 : 1); } const starts = Object.keys(on).map(Number); if (starts.length < 2) return Dig.shake(rec, st, locks, Math.max(0.5, a), seed);
      const top = Math.max(...starts.map((s) => on[s])), cand = starts.map((s) => ({ s, w: on[s] / top + (s % BT === 0 ? 0.35 : s % PPQ === 0 ? 0.15 : 0) + r() * 0.5 })).sort((x, y) => y.w - x.w), pal = []; for (const c of cand) { if (pal.length >= 3 + Math.round(a * 2)) break; if (pal.every((q) => Math.abs(q - c.s) >= PPQ || r() < 0.2 && Math.abs(q - c.s) >= U)) pal.push(c.s); } if (pal.length < 2) cand.slice(0, 3).forEach((c) => { if (!pal.includes(c.s)) pal.push(c.s); });
      const W = [10, 1.2, 4.5, 6, 4, 3, 6, 2.6, 5, 1.2, 4, 5], bar = (n, must0) => { const hs = new Set(must0 ? [0] : [r.pick([1, 0, 0])]); let guard = 0; while (hs.size < n && guard++ < 40) { const s = r.w([...Array(per).keys()].map((i) => [i, W[i % 8] || 1])); if (![...hs].some((q) => q === s)) hs.add(s); } return [...hs].sort((x, y) => x - y); };
      const nH = 2 + r.int(3) + (a > 0.6 ? 1 : 0), A = bar(nH, true), words = A.map((_, i) => (i === 0 ? 0 : r.w(pal.map((_, k) => [k, k === 0 ? 2.2 : 2 / (1 + k * 0.4)])))), B = A.slice(0, Math.max(1, A.length - 1)).concat(bar(2, false).filter((s) => s > (A[A.length - 2] || 0) && !A.slice(0, -1).includes(s))), wordsB = B.map((s, i) => (A[i] === s && i < A.length - 1 ? words[i] : 1 + r.int(Math.max(1, pal.length - 1)))), hits = [];
      for (let b = 0; b < nb; b++) { const isB = nb > 1 && (b % 2 === 1 || b === nb - 1), hs = isB ? B : A, ws = isB ? wordsB : words; hs.forEach((s, i) => { const at = b * BT + s * U; if (at < len) hits.push({ at, from: pal[ws[i] % pal.length] }); }); } if (r() < 0.22 && nb > 1) hits.push({ at: len - U, from: pal[0], pick: 1 });
      hits.sort((x, y) => x.at - y.at); const map = [], stut = r() < 0.3 + 0.3 * a ? r.int(hits.length) : -1; hits.forEach((h, i) => { const nx = hits[i + 1] ? hits[i + 1].at : len; let dur = Math.min(nx - h.at, len - h.from, BT); if (dur < 60) return; if (i > 0 && r() < 0.18 + 0.12 * a && dur > U * 2) dur = r.pick([U, U * 2]); if (i === stut && dur >= U * 2) { const q = r() < 0.5 ? U : S16, k = Math.min(3, Math.floor(dur / q) - 1); for (let j = 0; j < k; j++) { piece(st, h.from, q, h.at + j * q, parts, out); map.push({ at: h.at + j * q, from: h.from, len: q }); } h = { at: h.at + k * q, from: h.from }; dur -= k * q; } piece(st, h.from, dur, h.at, parts, out); map.push({ at: h.at, from: h.from, len: dur }); });
      for (const p of parts) { out[p].sort((x, y) => x.t - y.t); if (!out[p].length) out[p] = []; }
      // the map keeps pointing at the record itself, also after chopping a chop
      const real = []; map.sort((x, y) => x.at - y.at).forEach((m) => { let t = m.from, left = m.len, at = m.at; while (left > 0) { const g = st.map.find((q) => t >= q.at && t < q.at + q.len); if (!g) { real.push({ at, from: st.map[0].from + mod(t, st.len), len: left }); break; } const k = Math.min(left, g.at + g.len - t); real.push({ at, from: g.from + (t - g.at), len: k }); t += k; at += k; left -= k; } });
      return { parts: out, map: real, len, BT, hits: map };
    };

    /* ---------- to MIDI, for the plugin he picked ---------- */
    Dig.shift = (rec, key, turn) => { let k = 0; if (key != null) { k = mod(key - rec.key.root, 12); if (k > 6) k -= 12; } return k + (turn || 0); };
    Dig.heard = function (st, semis) { const parts = {}; for (const p of PARTS) parts[p] = p === 'beat' || !semis ? st.parts[p] : st.parts[p].map((n) => { let q = n.p + semis; while (q > 108) q -= 12; while (q < 21) q += 12; return Object.assign({}, n, { p: q }); }); return { parts, map: st.map, len: st.len, BT: st.BT }; };
    // a stand-in song, so the plugin masks of the engine know key, meter and length
    Dig.standIn = function (rec, st, o) { const g = E.GENRES[rec.genre] ? rec.genre : 'pop', s = E.newSong(g, { seed: 11 }); s.meter = E.METERS[rec.meter] ? rec.meter : '4/4'; s.bpm = o.bpm; s.key = { root: mod(rec.key.root + o.semis, 12), scale: rec.key.scale }; s.sections = [{ id: 'dig', type: 'verse', bars: Math.max(1, Math.round(st.len / rec.BT)) }]; for (const p of PARTS) if (s.parts[p]) s.parts[p].plugin = o.plugins[p] || (p === 'beat' ? 'xo' : 'plain'); return s; };
    Dig.midi = function (rec, st, o) { // o: {bpm, semis, plugins, off, title, names}
      const h = Dig.heard(st, o.semis), song = Dig.standIn(rec, st, o), files = []; for (const p of ['beat', 'bass', 'chords', 'pad', 'melody', 'answer']) { if (o.off && o.off[p] || !h.parts[p].length) continue; const plug = song.parts[p].plugin, ns = h.parts[p].map((n) => Object.assign({}, n)), xs = E.applyMask(song, p, ns, plug, { octave: 0, roles: {}, mode: 'instrument', title: o.titles ? o.titles[p] || '' : '' }), kept = xs.filter((n) => n.t < st.len).map((n) => Object.assign({}, n, { d: Math.min(n.d, st.len - n.t) })); if (xs.cc) kept.cc = xs.cc;
        const nm = { beat: 'Beat', bass: 'Bass', chords: 'Chords', pad: 'Pad', melody: 'Melody', answer: 'Answer' }[p] + (plug !== 'plain' && plug !== 'gm' ? ' for ' + E.PLUGINS[plug].name : ''); files.push({ part: p, name: nm, data: E.writeMidi([{ name: nm, channel: p === 'beat' ? 9 : 0, notes: kept }], { bpm: o.bpm, meter: song.meter, title: (o.title || 'Sample') + ' ' + nm }) }); }
      return files;
    };

    /* ---------- his own MIDI becomes a record ---------- */
    const RE = [['beat', /\b(beat|drums?|perc\w*|kit)\b/i], ['bass', /\bbass\b/i], ['pad', /\b(pad|strings?|choir)\b/i], ['chords', /\b(chords?|keys|piano|organ|guitar|gtr|stab)\b/i], ['answer', /\b(answer|counter|pluck|arp)\b/i], ['melody', /\b(melod\w*|lead|vocal|voice|riff|theme)\b/i]];
    const laneMap = function (name, ns) { const P = E.PLUGINS, flat = (name || '').toLowerCase().replace(/[^a-z0-9]/g, ''), keys = Object.keys(P).filter((k) => P[k].drums), nm = (k) => P[k].name.toLowerCase().replace(/[^a-z0-9]/g, ''); const full = (k) => { const m = {}, kit = E.kitLayout(k, ''); P[k].drums.forEach((p, i) => { if (m[p] == null) m[p] = i; }); if (kit && kit.keys) kit.keys.forEach((p, i) => { if (m[p] == null) m[p] = kit.fold[i]; }); return m; };
      let pk = keys.filter((k) => k !== 'gm' && flat.includes(nm(k))).sort((a, z) => nm(z).length - nm(a).length)[0]; const GM = { 35: K, 36: K, 38: SN, 40: SN, 37: PC, 39: CP, 42: HH, 44: HH, 46: OH, 49: CR, 57: CR, 51: HH, 53: HH, 59: HH }; if (pk) return full(pk);
      const set = new Set(ns.map((n) => n.p)), xo = [36, 37, 38, 39, 40, 41, 42, 43]; if ([...set].every((p) => xo.includes(p)) && (set.has(40) || set.has(41)) && !set.has(46)) return full('xo'); return GM; };
    // one track that holds a whole piano or a whole song: the floor is the bass, the top line the melody, the rest the chords
    Dig.split = function (ns) { const out = { bass: [], chords: [], melody: [] }, gs = groups(ns), tops = [], ps = ns.map((n) => n.p).sort((a, z) => a - z), wide = ps[ps.length - 1] - ps[0] >= 22; if (!wide) return { chords: ns }; for (const g of gs) { const q = g.n.slice().sort((a, z) => a.p - z.p); let lo = 0, hi = q.length; if (q[0].p <= 52 && (q.length === 1 || q[1].p - q[0].p >= 4 || q[0].p <= 45)) { out.bass.push(q[0]); lo = 1; } if (hi - lo >= 1 && q[hi - 1].p >= 64 && (hi - lo === 1 || q[hi - 1].p - q[hi - 2].p >= 3)) { out.melody.push(q[hi - 1]); hi--; } for (let i = lo; i < hi; i++) out.chords.push(q[i]); } void tops; return out; };
    Dig.keyOf = (ns) => { const k = ns.length ? E.detectKey(ns.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v }))) : null; return k ? { root: k.root, scale: E.SCALES[k.scale] ? k.scale : 'minor' } : { root: 9, scale: 'minor' }; };
    Dig.chordsOf = function (parts, bars, BT, key) { const ch = []; for (let b = 0; b < bars; b++) { const w = []; for (const [p, g] of [['chords', 1], ['pad', 1], ['bass', 0.8], ['melody', 0.35], ['answer', 0.3]]) for (const n of inWin2(parts[p] || [], b * BT, (b + 1) * BT)) w.push({ s: Math.max(0, n.t - b * BT) / S16, d: g * (Math.min(n.t + n.d, (b + 1) * BT) - Math.max(n.t, b * BT)) / S16, p: n.p }); let c = null; try { c = w.length ? E.chordFromNotes(w, { key }) : null; } catch (e) { c = null; } if (c && key) { /* a bass that only says root and fifth leaves the third to the key: G and D in G minor is no G major */ const S = E.SCALES[key.scale] || E.SCALES.minor, has = (x) => w.some((n) => mod(n.p, 12) === mod(c.root + x, 12)), inKey = (x) => S.includes(mod(c.root + x - key.root, 12)); if (!has(3) && !has(4) && inKey(3) !== inKey(4)) { const q = inKey(3) ? 'm' : 'M'; if (E.chordPcs(c).includes(mod(c.root + (inKey(3) ? 4 : 3), 12))) c = Object.assign({}, c, { q }); } } ch.push(c ? { root: c.root, q: c.q, pcs: E.chordPcs(c) } : null); } return ch; };
    const inWin2 = (xs, a, z) => xs.filter((n) => n.t < z - 30 && n.t + n.d > a + 30);
    Dig.fromMidi = function (buf, name) {
      const mid = E.parseMidi(buf), parts = {}; for (const p of PARTS) parts[p] = []; let tr = mid.tracks.filter((t) => t.notes.length); if (!tr.length) throw new Error('There are no notes in this MIDI.');
      if (tr.length === 1) { const chs = [...new Set(tr[0].notes.map((n) => n.ch))]; if (chs.length > 1) tr = chs.map((c) => ({ name: c === 9 ? 'Drums' : tr[0].name, notes: tr[0].notes.filter((n) => n.ch === c) })); }
      if (tr.some((t) => /instrument/i.test(t.name)) || tr.some((t) => !/player/i.test(t.name))) tr = tr.filter((t) => !/\bplayer\b/i.test(t.name)); // phrase keys are no notes
      const fileBeat = /_beat_|drum/i.test(name), pit = tr.filter((t) => !t.notes.every((n) => n.ch === 9)); for (const t of tr) { const label = (t.name || '').replace(/\bfor .*$/i, ''); let ns = t.notes.map((n) => ({ t: Math.round(n.t), d: Math.max(20, Math.round(n.d)), p: n.p, v: n.v || 90, ch: n.ch })), to = null;
        if (ns.every((n) => n.ch === 9) || fileBeat && tr.length === 1) to = 'beat'; if (!to) { const m = RE.map((q) => [q[0], label.search(q[1])]).filter((q) => q[1] >= 0).sort((q, z) => q[1] - z[1])[0]; if (m && !(m[0] === 'beat' && ns.some((n) => n.d > PPQ))) to = m[0]; } if (!to) to = E.classify(ns) || 'melody';
        if (to === 'beat') { const m = laneMap((t.name || '') + ' ' + name, ns); parts.beat.push(...ns.map((n) => ({ t: n.t, d: 60, lane: m[n.p] != null ? m[n.p] : PC, v: n.v }))); continue; }
        ns = ns.filter((n) => n.p >= 24).map(({ t: q, d, p, v }) => ({ t: q, d, p, v })); if (!ns.length) continue;
        if (pit.length === 1) { const gs = groups(ns); if (gs.filter((g) => g.n.length >= 2).length > gs.length * 0.25) { const s = Dig.split(ns); for (const k in s) parts[k].push(...s[k]); continue; } }
        if (parts[to].length) { const alt = { chords: 'pad', pad: 'chords', melody: 'answer', answer: 'melody', bass: 'bass' }[to]; to = parts[alt].length ? to : alt; } parts[to].push(...ns); }
      for (const p of PARTS) parts[p].sort((a, z) => a.t - z.t); const all = [].concat(...PITCHED.map((p) => parts[p])), meter = E.METERS[mid.meter] ? mid.meter : '4/4', BT = meter === '3/4' || meter === '6/8' ? 1440 : 1920, end = Math.max(...PARTS.map((p) => Math.max(0, ...parts[p].map((n) => n.t + (p === 'beat' ? 60 : n.d))))), bars = Math.max(1, Math.ceil((end - 60) / BT)), km = name.match(/_([A-G])(s|b)?(m)?_\d+\.midi?$/i), key = km ? { root: mod({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[km[1].toUpperCase()] + (km[2] === 's' ? 1 : km[2] === 'b' ? -1 : 0), 12), scale: km[3] ? 'minor' : 'major' } : Dig.keyOf(all.length ? all : [{ t: 0, d: 480, p: 57, v: 80 }]);
      const TY = /^(intro|verse|prechorus|chorus|build|drop|break|outro|bridge)/i, mk = (mid.markers || []).map((m) => ({ b: Math.round(m.t * PPQ / PPQ / BT), type: (TY.exec(m.text || '') || [])[1] })).filter((m) => m.type && m.b < bars), sections = mk.length > 1 ? mk.map((m, i) => ({ type: m.type.toLowerCase(), start: m.b, bars: (i + 1 < mk.length ? mk[i + 1].b : bars) - m.b })).filter((x) => x.bars > 0) : [{ type: 'verse', bars, start: 0 }];
      return { kind: 'midi', genre: guess(name, mid.bpm || 120), seed: hash(name, bars, all.length), name: clean(name), bpm: Math.round((mid.bpm || 120) * 10) / 10, meter, BT, bars, key, parts, sections, ch: Dig.chordsOf(parts, bars, BT, key), up: [] };
    };
    const clean = (n) => n.replace(/\.[a-z0-9]+$/i, '').replace(/^DM_/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 44) || 'My record';
    const guess = (name, bpm) => { const f = name.toLowerCase().replace(/[^a-z]/g, ''); const g = Dig.CRATE.find(([k, nm]) => f.includes(nm.toLowerCase().replace(/[^a-z]/g, '')) || f.includes(k)); return g ? g[0] : bpm < 82 ? 'triphop' : bpm < 100 ? 'hiphop' : bpm < 118 ? 'pop' : bpm < 130 ? 'house' : bpm < 150 ? 'techno' : 'dnb'; };
    Dig.clean = clean; Dig.guess = guess;
    return Dig;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = make; else root.Dig = make(root.DMM);
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Choir Machine engine.
   Composes for a two-group sample choir on one keyboard (like Soundiron Olympus Micro):
   the low keys are the men, the high keys the women, the keys in between sing with both.
   Rules come from choir practice and music theory: ranges, breathing, stepwise lines,
   no parallel fifths or octaves where the style forbids them, suspensions that resolve down,
   vowels that follow height and strength. One MIDI file, notes plus a swell curve (CC1) and markers. */
(function (root) {
  'use strict';
  const PPQ = 480;
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const mk = (r) => ({ f: r, pick: (a) => a[Math.floor(r() * a.length)], chance: (p) => r() < p, int: (a, b) => a + Math.floor(r() * (b - a + 1)),
    w: (o) => { const ks = Object.keys(o).filter((k) => o[k] > 0), tot = ks.reduce((s, k) => s + o[k], 0); let x = r() * tot; for (const k of ks) { x -= o[k]; if (x <= 0) return k; } return ks[ks.length - 1]; } });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const MODES = { ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] };
  const MODE_NAMES = { ionian: 'major', dorian: 'Dorian', phrygian: 'Phrygian', lydian: 'Lydian', mixolydian: 'Mixolydian', aeolian: 'minor' };
  const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  // Studio One and Kontakt name middle C (60) C3
  const noteName = (p) => NOTE[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 2);

  const STYLES = {
    gregorian: { name: 'Gregorian', nuances: { unison: 'Unison', drone: 'With a drone', antiphon: 'Antiphon: men and women take turns' }, spirits: ['chant', 'hildegard'] },
    polyphony: { name: 'Renaissance', nuances: { woven: 'Woven voices', canon: 'Canon', pure: 'Pure and still' }, spirits: ['palestrina', 'monteverdi'] },
    baroque: { name: 'Baroque', nuances: { chorale: 'Chorale', festive: 'Festive', fugue: 'Fugue' }, spirits: ['bach', 'handel', 'mozart'] },
    film: { name: 'Film', nuances: { epic: 'Epic', haunting: 'Haunting', minimal: 'Minimal', trailer: 'Trailer' }, spirits: ['faure', 'part', 'whitacre', 'orff'] },
    gospel: { name: 'Gospel', nuances: { spiritual: 'Spiritual', ballad: 'Ballad', shout: 'Shout' }, spirits: ['gospel'] }
  };
  const SPIRITS = {
    chant: { name: 'The monks', engine: 'chant', modes: ['dorian', 'phrygian', 'mixolydian', 'aeolian'], bpm: [66, 80], harm: 'modal' },
    hildegard: { name: 'Hildegard von Bingen', engine: 'chant', wide: true, modes: ['dorian', 'mixolydian', 'aeolian'], bpm: [60, 72], harm: 'modal' },
    palestrina: { name: 'Palestrina', engine: 'poly', modes: ['ionian', 'dorian', 'aeolian', 'mixolydian'], bpm: [60, 72], rate: 2, harm: 'modal', rules: true },
    monteverdi: { name: 'Monteverdi', engine: 'contrast', modes: ['dorian', 'ionian', 'aeolian'], bpm: [66, 84], rate: 2, harm: 'modal', rules: true },
    bach: { name: 'Bach', engine: 'chorale', modes: ['ionian', 'aeolian'], bpm: [60, 76], rate: 1, harm: 'func', rules: true },
    handel: { name: 'Handel', engine: 'block', modes: ['ionian', 'aeolian'], bpm: [84, 104], rate: 2, harm: 'func', rules: true },
    mozart: { name: 'Mozart', engine: 'melody', modes: ['ionian', 'aeolian'], bpm: [76, 96], rate: 4, harm: 'func', rules: true },
    faure: { name: 'Fauré', engine: 'melody', modes: ['ionian', 'aeolian', 'lydian'], bpm: [56, 70], rate: 4, harm: 'faure', soft: true },
    part: { name: 'Arvo Pärt', engine: 'tint', modes: ['aeolian', 'ionian', 'dorian'], bpm: [52, 66] },
    whitacre: { name: 'Eric Whitacre', engine: 'cluster', modes: ['ionian', 'lydian', 'aeolian'], bpm: [46, 60], rate: 8, harm: 'cluster' },
    orff: { name: 'Carl Orff', engine: 'ostinato', modes: ['aeolian', 'phrygian'], bpm: [110, 138], harm: 'ostinato' },
    gospel: { name: 'Gospel choir', engine: 'gospel', modes: ['ionian', 'mixolydian', 'ionian', 'aeolian'], bpm: [74, 100], rate: 2, harm: 'gospel' }
  };
  // a nuance that is a technique decides the engine; the others only colour it
  const NUANCE_ENGINE = { unison: 'chant', drone: 'chant', antiphon: 'chant', canon: 'canon', fugue: 'fugue', chorale: 'chorale', festive: 'block', minimal: 'tint' };
  const FORMS = {
    hymn: { name: 'Hymn', secs: [['Verse 1', 'A', 2, 0.55], ['Verse 2', 'A', 2, 0.65], ['Verse 3', 'A', 2, 0.8], ['Amen', 'coda', 1, 0.5]] },
    motet: { name: 'Motet', secs: [['Opening', 'A', 2, 0.5], ['Middle', 'B', 2, 0.65], ['Return', 'A', 2, 0.72], ['Close', 'coda', 1, 0.6]] },
    chorale: { name: 'Chorale', secs: [['Phrases 1 and 2', 'A', 2, 0.6], ['Phrases 3 and 4', 'A', 2, 0.65], ['Phrases 5 and 6', 'B', 2, 0.72], ['Last phrase', 'coda', 1, 0.6]] },
    kyrie: { name: 'Kyrie', secs: [['Kyrie', 'A', 2, 0.6], ['Christe', 'B', 2, 0.5], ['Kyrie', 'A', 2, 0.78], ['Eleison', 'coda', 1, 0.5]] },
    agnus: { name: 'Agnus Dei', secs: [['Agnus Dei I', 'A', 2, 0.45], ['Agnus Dei II', 'A', 2, 0.6], ['Dona nobis pacem', 'B', 2, 0.78], ['Pacem', 'coda', 1, 0.4]] },
    requiem: { name: 'Requiem', secs: [['Introit', 'A', 2, 0.35], ['Rising', 'B', 2, 0.6], ['Lacrimosa', 'climax', 2, 0.92], ['Rest', 'coda', 2, 0.3]] },
    aria: { name: 'Aria with choir', secs: [['Choir', 'A', 1, 0.45], ['Aria', 'solo', 2, 0.55], ['Chorus', 'B', 2, 0.8], ['Aria', 'solo', 2, 0.6], ['Chorus', 'B', 2, 0.86], ['Coda', 'coda', 1, 0.5]] },
    anthem: { name: 'Anthem', secs: [['Verse', 'A', 2, 0.6], ['Verse', 'A', 2, 0.7], ['Build', 'B', 2, 0.8], ['Anthem', 'climax', 2, 1], ['Final', 'coda', 1, 0.85]] },
    lullaby: { name: 'Lullaby', meter: 3, secs: [['Hush', 'A', 2, 0.35], ['Hush', 'A', 2, 0.4], ['Middle', 'B', 1, 0.45], ['Sleep', 'coda', 2, 0.25]] }
  };
  const ROLES = {
    pray: { name: 'Pray', modes: ['dorian', 'ionian', 'mixolydian'], tempo: 1, dyn: 0.85 },
    mourn: { name: 'Mourn', modes: ['aeolian', 'phrygian', 'dorian'], tempo: 0.86, dyn: 0.75 },
    celebrate: { name: 'Celebrate', modes: ['ionian', 'mixolydian', 'lydian'], tempo: 1.12, dyn: 1.1 },
    threaten: { name: 'Threaten', modes: ['phrygian', 'aeolian'], tempo: 1, dyn: 1.1 },
    comfort: { name: 'Comfort', modes: ['ionian', 'lydian', 'aeolian'], tempo: 0.9, dyn: 0.75 }
  };
  const TEXTURES = { together: 'Together', callresponse: 'Call and response', echo: 'Echo', menlead: 'Men lead', womenlead: 'Women lead', middle: 'The middle leads' };
  const SOLOS = { none: 'No solo', women: 'Women solo, men hum OO underneath', men: 'Men solo, women hum OO above' };
  // the keyboard of the plugin: men below, both in the middle, women above (Olympus Micro: C1 to D#2, E2 to G#3, A3 to C5)
  const ZONES = { menLo: 36, menHi: 51, womenLo: 69, womenHi: 84 };

  // names from the five word wheels of the Divine Monday name oracle (the same wheels as the Studios and the lyric oracle)
  const NW = {"W1":["Silent","Velvet","Cosmic","Hollow","Distant","Quiet","Secret","Hidden","Gentle","Tender","Dusty","Misty","Foggy","Hazy","Smoky","Dreamy","Sleepy","Lonely","Ancient","Faded","Fragile","Frozen","Silky","Satin","Woolen","Feathered","Mossy","Sandy","Salty","Sunken","Drowned","Buried","Forgotten","Haunted","Sacred","Holy","Divine","Pagan","Mystic","Mythic","Lunar","Solar","Stellar","Astral","Celestial","Orbital","Nocturnal","Twilight","Moonlit","Starlit","Candlelit","Lamplit","Shadowed","Veiled","Masked","Muted","Whispered","Soft","Warm","Cold","Cool","Icy","Frosty","Humid","Tropical","Arctic","Polar","Desert","Coastal","Oceanic","Tidal","Rainy","Stormy","Windy","Cloudy","Sunny","Shady","Dim","Pale","Hazed","Ghostly","Spectral","Phantom","Elusive","Endless","Infinite","Eternal","Timeless","Ageless","Vintage","Antique","Rustic","Wooden","Paper","Canvas","Leather","Linen","Cotton","Porcelain","Marble","Granite","Stone","Concrete","Rusted","Tarnished","Weathered","Worn","Broken","Cracked","Shattered","Scattered","Tangled","Woven","Knotted","Folded","Crumpled","Polished","Lacquered","Gilded","Plated","Enameled","Frosted","Clouded","Blurred","Grainy","Noisy","Static","Analog","Vinyl","Tape","Hollowed","Echoing","Resonant","Sonic","Tonal","Modal","Harmonic","Melodic","Lyrical","Poetic","Romantic","Wistful","Nostalgic","Melancholy","Somber","Solemn","Serene","Tranquil","Placid","Calm","Still","Peaceful","Mellow","Lazy","Idle","Hypnotic","Floating","Weightless","Airy","Ethereal","Bodiless","Formless","Shapeless","Nameless","Faceless","Wordless","Soundless","Restless","Sleepless","Homeless","Careless","Fearless","Reckless","Lawless","Boundless","Bottomless","Starless","Sunless","Moonless","Tideless","Windless","Painless","Gracious","Graceful","Elegant","Noble","Royal","Regal","Imperial","Majestic","Grand","Humble","Modest","Simple","Pure","Clean","Clear","Bright","Luminous","Radiant","Glowing","Shining","Gleaming","Glimmering","Shimmering","Sparkling","Twinkling","Flickering","Fading","Waning","Waxing","Rising","Setting","Falling","Drifting","Wandering","Lost","Found","Chosen","Blessed","Cursed","Wicked","Gothic","Baroque","Rococo","Victorian","Futurist","Retro","Modern","Atomic","Quantum","Digital","Virtual","Synthetic","Plastic","Chrome","Mirrored","Liquid","Molten","Smoldering","Ashen","Charred","Gossamer","Lucid","Sunlit","Ornate","Velveteen","Opaline","Wintry","Dreamlike"],"W2":["Kinetic","Fluid","Linear","Rapid","Swift","Quick","Fast","Slow","Steady","Stable","Shaky","Wobbly","Jittery","Nervous","Frantic","Manic","Hyper","Electric","Magnetic","Dynamic","Pulsing","Throbbing","Thumping","Pounding","Rolling","Spinning","Turning","Twisting","Swirling","Whirling","Looping","Cycling","Rotating","Orbiting","Bouncing","Jumping","Leaping","Skipping","Hopping","Dancing","Swinging","Swaying","Rocking","Shaking","Rattling","Stomping","Marching","Running","Racing","Rushing","Chasing","Hunting","Climbing","Soaring","Flying","Gliding","Sliding","Slipping","Rippling","Flowing","Streaming","Pouring","Flooding","Surging","Crashing","Breaking","Bursting","Exploding","Erupting","Igniting","Burning","Blazing","Flaming","Firing","Charging","Driving","Pushing","Pulling","Lifting","Dropping","Sinking","Diving","Plunging","Tumbling","Spiraling","Ascending","Descending","Accelerating","Bending","Stretching","Expanding","Shrinking","Unfolding","Opening","Closing","Breathing","Beating","Ticking","Clicking","Snapping","Popping","Cracking","Buzzing","Humming","Droning","Ringing","Chiming","Clanging","Booming","Roaring","Howling","Screaming","Shouting","Calling","Singing","Chanting","Grooving","Funky","Jazzy","Bluesy","Soulful","Punchy","Snappy","Crisp","Tight","Loose","Sloppy","Lean","Heavy","Light","Dense","Sparse","Thick","Thin","Wide","Narrow","Deep","Shallow","High","Low","Loud","Raw","Rough","Smooth","Sharp","Blunt","Hard","Tough","Solid","Brittle","Elastic","Rubber","Bouncy","Agile","Nimble","Lithe","Fleet","Brisk","Lively","Vivid","Vibrant","Wild","Feral","Savage","Fierce","Bold","Brave","Daring","Furious","Angry","Hungry","Thirsty","Greedy","Eager","Hasty","Urgent","Pressing","Relentless","Tireless","Unstoppable","Overdriven","Distorted","Saturated","Compressed","Amplified","Boosted","Pumped","Juiced","Wired","Charged","Loaded","Primed","Locked","Synced","Phased","Shifted","Displaced","Detuned","Pitched","Bent","Warped","Skewed","Tilted","Angled","Crooked","Zigzag","Jagged","Staggered","Stuttered","Stammered","Glitched","Fractured","Splintered","Shredded","Chopped","Sliced","Diced","Cut","Spliced","Mixed","Blended","Fused","Merged","Bonded","Linked","Chained","Coupled","Paired","Doubled","Tripled","Layered","Stacked","Piled","Packed","Crowded","Swarming","Teeming","Bustling","Hustling","Busy","Awake","Alert","Alive","Living","Pulsating","Radiating","Vibrating","Oscillating","Resonating","Modulating","Alternating","Repeating","Recurring","Returning","Reversing","Inverted","Flipped","Rotated","Translated","Scaled","Stretched","Quantized","Shuffled","Syncopated","Offbeat","Upbeat","Downbeat","Backbeat","Polyrhythmic","Strutting","Swaggering","Prowling","Stalking","Creeping","Crawling","Lurking","Sneaking","Rambling","Roaming","Roving","Travelling","Journeying","Voyaging","Sailing","Cruising","Coasting","Freewheeling","Barreling","Hurtling","Careening","Rocketing","Launching","Blasting","Thundering","Rumbling","Grinding","Churning","Pumping","Hammering","Drilling"],"W3":["Crimson","Scarlet","Ruby","Cherry","Rose","Coral","Salmon","Peach","Apricot","Amber","Honey","Golden","Gold","Saffron","Mustard","Lemon","Lime","Olive","Moss","Jade","Emerald","Mint","Sage","Forest","Pine","Teal","Cyan","Aqua","Turquoise","Azure","Cobalt","Sapphire","Navy","Indigo","Ultramarine","Violet","Purple","Lilac","Lavender","Mauve","Plum","Orchid","Magenta","Fuchsia","Pink","Blush","Ivory","Cream","Pearl","Silver","Platinum","Steel","Iron","Copper","Bronze","Brass","Rust","Ochre","Umber","Sienna","Sepia","Tan","Beige","Khaki","Taupe","Ash","Smoke","Charcoal","Graphite","Onyx","Obsidian","Ebony","Jet","Ink","Black","White","Grey","Gray","Snow","Chalk","Bone","Milk","Neon","Ultraviolet","Infrared","Fluorescent","Pastel","Matte","Glossy","Metallic","Iridescent","Opal","Prism","Spectrum","Rainbow","Holographic","Sunset","Sunrise","Dusk","Dawn","Midnight","Noon","Evening","Morning","Autumn","Winter","Summer","Spring","Harvest","Ember","Flame","Fire","Ice","Frost","Storm","Thunder","Lightning","Rain","Cloud","Mist","Fog","Haze","Shadow","Dark","Hot","Burnt","Smoked","Toasted","Roasted","Baked","Sunburnt","Rosewood","Mahogany","Walnut","Cedar","Oak","Birch","Bamboo","Coffee","Cocoa","Chocolate","Caramel","Vanilla","Cinnamon","Ginger","Pepper","Paprika","Tangerine","Orange","Citrus","Grape","Berry","Wine","Burgundy","Claret","Maroon","Garnet","Topaz","Citrine","Quartz","Diamond","Crystal","Glass","Amethyst","Tourmaline","Malachite","Lapis","Celadon","Vermilion","Carmine","Cadmium","Cinnabar","Woad","Henna","Kohl","Tar","Oil","Petrol","Velour","Suede","Denim","Tweed","Silk","Lace","Gauze","Acid","Toxic","Radioactive","Nuclear","Plasma","Laser","Tropic","Jungle","Savanna","Tundra","Ocean","Sea","River","Lake","Harbor","Island","Coastline","Canyon","Valley","Mountain","Alpine","Glacier","Volcanic","Lava","Magma","Sulfur","Mercury","Nickel","Zinc","Tin","Lead","Titanium","Uranium","Moonstone","Sunstone","Bloodstone","Firestone","Starstone","Skyline","Highland","Lowland","Northern","Southern","Eastern","Western","Inner","Outer","Upper","Lower","First","Last","Second","Third","Final","Early","Late","Lucky","Dear","Sweet","Bitter","Sour","Spicy","Free","Lone","Twin","Double","Single","Half","Full","Empty","Open","Closed"],"W4":["Echo","Grid","Mirror","Window","Door","Gate","Bridge","Tower","Wall","Arch","Dome","Pillar","Column","Stair","Ladder","Corridor","Hallway","Tunnel","Cave","Chamber","Vault","Cellar","Attic","Balcony","Terrace","Garden","Courtyard","Plaza","Square","Circle","Spiral","Helix","Cube","Sphere","Cone","Pyramid","Lens","Frame","Panel","Tile","Brick","Block","Beam","Wire","Cable","Chain","Rope","Thread","Ribbon","Strip","Band","Ring","Loop","Knot","Web","Net","Mesh","Lattice","Matrix","Array","Pattern","Mosaic","Collage","Fresco","Portrait","Sketch","Outline","Silhouette","Contour","Profile","Shape","Figure","Form","Body","Shell","Husk","Seed","Root","Branch","Leaf","Petal","Stem","Thorn","Vine","Tree","Field","Meadow","Hill","Peak","Ridge","Cliff","Shore","Beach","Dune","Reef","Wave","Tide","Current","Stream","Creek","Brook","Pond","Lagoon","Bay","Gulf","Strait","Channel","Canal","Harbour","Pier","Dock","Lighthouse","Beacon","Lantern","Candle","Torch","Flare","Spark","Star","Comet","Meteor","Planet","Moon","Sun","Galaxy","Nebula","Orbit","Satellite","Rocket","Station","Engine","Motor","Turbine","Piston","Gear","Wheel","Lever","Pulley","Hinge","Valve","Pipe","Tube","Hose","Pump","Tank","Barrel","Drum","Bell","Gong","Cymbal","Horn","Flute","Harp","Lyre","Organ","Piano","Violin","Cello","Guitar","Banjo","Bass","Synth","Sampler","Sequencer","Oscillator","Filter","Mixer","Speaker","Amplifier","Radio","Antenna","Receiver","Transmitter","Dial","Switch","Button","Knob","Fader","Slider","Meter","Gauge","Clock","Watch","Compass","Map","Atlas","Globe","Chart","Diagram","Blueprint","Model","Sculpture","Statue","Monument","Temple","Shrine","Altar","Chapel","Cathedral","Palace","Castle","Fortress","Citadel","Market","Bazaar","Arcade","Gallery","Museum","Library","Archive","Theater","Cinema","Studio","Stage","Arena","Stadium","Circus","Carnival","Parade","Motel","Hotel","Diner","Cafe","Bar","Club","Lounge","Ballroom","Disco","Garage","Warehouse","Factory","Foundry","Workshop","Mill","Farm","Ranch","Prairie","Oasis","Mirage","Horizon","Highway","Avenue","Boulevard","Street","Alley","Lane","Road","Path","Trail","Track","Rail","Railway","Platform","Terminal","Airport","Runway","Hangar","Cockpit","Cabin","Capsule","Pod","Module","Unit","Cell","Atom","Molecule","Fossil","Relic","Totem","Mask","Crown","Throne","Sword","Shield","Arrow","Anchor","Sail","Mast","Hull","Raft","Canoe","Ship","Boat","Ferry","Submarine","Train","Tram","Bus","Taxi","Bicycle","Skateboard","Kite","Balloon","Feather","Wing","Claw","Fang","Tail","Eye","Hand","Heart","Vein"],"W5":["Drift","Phase","Flux","Pulse","Signal","Frequency","Wavelength","Amplitude","Resonance","Harmony","Melody","Rhythm","Tempo","Groove","Swing","Shuffle","Cadence","Chord","Scale","Mode","Key","Tone","Timbre","Noise","Silence","Feedback","Delay","Reverb","Chorus","Flanger","Tremolo","Vibrato","Sustain","Decay","Release","Attack","Envelope","Gain","Drive","Fuzz","Overtone","Undertone","Fundamental","Interval","Octave","Unison","Dissonance","Tension","Balance","Symmetry","Gravity","Momentum","Inertia","Velocity","Motion","Friction","Pressure","Density","Entropy","Energy","Power","Force","Charge","Voltage","Circuit","Logic","Code","Algorithm","Protocol","Sequence","Series","Cycle","Iteration","Recursion","Fractal","Chaos","Order","System","Network","Structure","Process","Function","Variable","Constant","Equation","Formula","Theorem","Paradox","Theory","Hypothesis","Dimension","Plane","Vector","Axis","Angle","Curve","Arc","Line","Point","Vertex","Node","Edge","Border","Boundary","Limit","Threshold","Margin","Distance","Depth","Height","Width","Length","Volume","Mass","Weight","Measure","Ratio","Proportion","Fraction","Digit","Number","Zero","Infinity","Origin","Genesis","Exodus","Omen","Oracle","Prophecy","Destiny","Fate","Fortune","Chance","Luck","Hazard","Risk","Promise","Oath","Vow","Pact","Treaty","Accord","Truce","Rebellion","Revolution","Evolution","Mutation","Transition","Transformation","Metamorphosis","Rebirth","Renaissance","Revival","Awakening","Dream","Vision","Illusion","Memory","Reverie","Nostalgia","Longing","Desire","Passion","Devotion","Rapture","Bliss","Euphoria","Trance","Hypnosis","Meditation","Prayer","Ritual","Ceremony","Mystery","Riddle","Enigma","Cipher","Glyph","Rune","Symbol","Sign","Token","Whisper","Rumor","Story","Legend","Myth","Fable","Saga","Chronicle","Anthem","Hymn","Ballad","Lullaby","Serenade","Requiem","Elegy","Ode","Sonnet","Verse","Refrain","Motif","Theme","Variation","Fugue","Canon","Prelude","Interlude","Overture","Finale","Encore","Coda","Epilogue","Prologue","Chapter","Episode","Moment","Instant","Season","Era","Epoch","Age","Century","Decade","Hour","Minute","Daybreak","Nightfall","Eclipse","Solstice","Equinox","Zenith","Apex","Summit","Abyss","Void","Vacuum","Ether","Aura","Halo","Spirit","Soul","Ghost","Shade","Specter","Presence","Absence","Departure","Arrival","Return","Escape","Exile","Journey","Voyage","Odyssey","Quest","Mission","Expedition","Pilgrimage","Passage","Crossing","Migration","Flight","Fall","Rise","Ascent","Descent","Collapse","Surrender","Victory","Glory","Honor","Grace","Mercy","Freedom","Liberty","Justice","Wisdom","Truth","Faith","Hope","Love","Joy","Fear","Rage","Grief","Sorrow","Comfort","Shelter","Refuge","Haven","Sanctuary","Paradise","Utopia","Nowhere","Elsewhere","Somewhere","Anywhere"],"PREP":["Through","Under","Beyond","Into","On","Across","Inside","Above","Below","Behind","Over","Beneath","Within","After","Before","Past","Toward","Around","Along","Against","Among","Beside","Upon","Amid"]};
  const makeName = (seed) => { const R = mk(rng(seed ^ 0x5bd1e995)), A = NW.W1.concat(NW.W2), M = NW.W3, N = NW.W4.concat(NW.W5), q = R.f();
    let n = q < 0.4 ? R.pick(A) + ' ' + R.pick(N) : q < 0.55 ? R.pick(M) + ' ' + R.pick(N) : R.pick(A) + ' ' + R.pick(M) + ' ' + R.pick(N);
    const t = R.f(); if (t < 0.16) n = R.pick(NW.PREP) + ' the ' + n; else if (t < 0.3) n = (R.f() < 0.5 ? 'The' : /^[AEIOU]/.test(n) ? 'An' : 'A') + ' ' + n; return n; };

  // ---------- harmony ----------
  function Key(tonic, mode) {
    const sc = MODES[mode], pcs = sc.map((x) => (tonic + x) % 12);
    const deg = (d) => ((d % 7) + 7) % 7;
    const quality = (d) => { const a = sc[deg(d)], b = sc[deg(d + 2)] + (deg(d + 2) < deg(d) ? 12 : 0), c = sc[deg(d + 4)] + (deg(d + 4) < deg(d) ? 12 : 0); const t = (b - a + 12) % 12, f = (c - a + 12) % 12; return t === 3 && f === 6 ? 'dim' : t === 4 && f === 8 ? 'aug' : t === 4 ? 'maj' : 'min'; };
    const chord = (c) => { // pitch classes of a chord {d, ext, raise}
      let out = [0, 2, 4].map((k) => pcs[deg(c.d + k)]);
      if (c.raise) out[1] = (out[1] + 1) % 12; // the raised leading note in a minor dominant
      if (c.ext === 'add2') out.push(pcs[deg(c.d + 1)]);
      if (c.ext === '7') out.push(pcs[deg(c.d + 6)]);
      if (c.ext === 'sus') out = [out[0], pcs[deg(c.d + 3)], out[2]];
      return out;
    };
    const inScale = (p) => pcs.includes(((p % 12) + 12) % 12);
    const step = (p, dir) => { let q = p + dir; while (!inScale(q)) q += dir; return q; };
    const snap = (p) => { if (inScale(p)) return p; return inScale(p - 1) ? p - 1 : p + 1; };
    return { tonic, mode, sc, pcs, deg, quality, chord, inScale, step, snap };
  }
  const minorish = (mode) => ['aeolian', 'dorian', 'phrygian'].includes(mode);

  function phraseChords(R, K, harm, nBeats, rate, kind, cadence, first) {
    // a chord every `rate` beats; the last chord carries the cadence
    const n = Math.max(2, Math.round(nBeats / rate)), out = [];
    const ok = (d) => K.quality(d) !== 'dim' && K.quality(d) !== 'aug';
    if (harm === 'gospel') { // church progressions with sevenths and added notes; the Amen at the end
      const loops = [[0, 3, 0, 4], [0, 5, 1, 4], [0, 3, 5, 4], [3, 0, 1, 4], [0, 2, 3, 4]], loop = R.pick(loops);
      for (let i = 0; i < n; i++) { let d = loop[i % loop.length]; if (i === n - 1) d = cadence === 'half' ? 4 : 0; else if (i === n - 2 && cadence === 'plagal') d = 3; else if (i === n - 2 && cadence !== 'half') d = 4;
        const c = { d: ok(d) ? d : 0 }; c.ext = d === 4 ? '7' : d === 1 || d === 5 ? '7' : R.chance(0.6) ? 'add2' : null; if (minorish(K.mode) && d === 4) c.raise = true; out.push(c); }
    } else if (harm === 'ostinato') { const loop = minorish(K.mode) ? [0, 5, 6, 0] : [0, 3, 4, 0]; for (let i = 0; i < n; i++) out.push({ d: loop[i % 4] }); }
    else if (harm === 'cluster') { const pool = [0, 3, 5, 4, 1].filter(ok); for (let i = 0; i < n; i++) out.push({ d: i === 0 && first ? 0 : i === n - 1 ? 0 : R.pick(pool), ext: R.chance(0.7) ? 'add2' : 'sus' }); }
    else if (harm === 'func' || harm === 'faure') {
      const minor = minorish(K.mode), T = [0, 5, 2].filter(ok), S = [3, 1].filter(ok), D = [4];
      let fn = 'T', d = kind === 'B' ? R.pick([5, 3]) : 0;
      for (let i = 0; i < n; i++) {
        const last = i === n - 1, pen = i === n - 2;
        if (last) d = cadence === 'half' ? 4 : 0;
        else if (pen) d = cadence === 'half' ? R.pick(S.concat([0])) : cadence === 'plagal' ? 3 : 4;
        else if (i > 0) { fn = fn === 'T' ? R.pick(['T', 'S', 'S', 'D']) : fn === 'S' ? R.pick(['D', 'D', 'T']) : 'T'; d = R.pick(fn === 'T' ? T : fn === 'S' ? S : D); if (out.length && out[out.length - 1].d === d) d = R.pick(fn === 'T' ? T : S); }
        const c = { d };
        if (minor && d === 4) c.raise = true;
        if (harm === 'faure' && !last && R.chance(0.35)) c.ext = R.pick(['add2', '7']);
        if (harm === 'func' && pen && d === 4 && R.chance(0.4)) c.ext = '7';
        out.push(c);
      }
    } else { // modal: roots move by fourth, fifth or third; cadences of the church modes
      const cad = { aeolian: [6, 0], dorian: [6, 0], phrygian: [1, 0], mixolydian: [6, 0], ionian: [4, 0], lydian: [1, 0] }[K.mode] || [4, 0];
      let d = kind === 'B' ? R.pick([3, 5, 2].filter(ok)) : 0;
      for (let i = 0; i < n; i++) {
        if (i === n - 1) d = cadence === 'half' ? cad[0] : 0;
        else if (i === n - 2 && cadence !== 'half') d = cad[0];
        else if (i > 0) { let tries = 0; do { d = K.deg(d + R.pick([3, 4, -2, 2, 5, 1])); tries++; } while ((!ok(d) || (out.length && out[out.length - 1].d === d)) && tries < 20); }
        out.push({ d: ok(d) ? d : 0 });
      }
    }
    const base = nBeats / n; return out.map((c, i) => Object.assign(c, { beats: i === n - 1 ? nBeats - base * (n - 1) : base }));
  }

  // ---------- voicing: every voice in its range, smooth lines, no forbidden parallels ----------
  function rangesFor(Z, who) {
    if (who === 'men') return { T: [Z.menLo + 5, Z.menHi], B: [Z.menLo, Z.menHi - 5] };
    if (who === 'women') return { S: [Z.womenLo + 3, Z.womenHi], A: [Z.womenLo, Z.womenHi - 5] };
    return { B: [Z.menLo, Z.menHi + 4], T: [Z.menLo + 8, Z.womenLo - 4], A: [Z.menHi + 3, Z.womenLo + 5], S: [Z.womenLo - 3, Z.womenHi] };
  }
  function voiceChords(chords, K, ranges, rules, prev, target) {
    const order = ['B', 'T', 'A', 'S'].filter((v) => ranges[v]);
    const res = [];
    for (let ci = 0; ci < chords.length; ci++) {
      const pcs = K.chord(chords[ci]), root = pcs[0];
      const cand = {};
      for (const v of order) { cand[v] = []; for (let p = ranges[v][0]; p <= ranges[v][1]; p++) if (pcs.includes(p % 12)) cand[v].push(p); }
      let best = null, bestS = 1e9;
      const pick = {};
      const rec = (i) => {
        if (i === order.length) {
          const vs = order.map((v) => pick[v]);
          let s = 0; const got = new Set(vs.map((p) => p % 12));
          if (!got.has(root)) s += 60; if (!got.has(pcs[1])) s += 40; if (order.length >= 3 && pcs.length > 3 && !got.has(pcs[3])) s += 4;
          if (pick[order[0]] % 12 !== root) s += order.length >= 3 ? 14 : 6; // root in the lowest voice
          if (order.length === 4 && vs.filter((p) => p % 12 === pcs[1]).length > 1) s += 8; // do not double the third
          for (let k = 0; k < order.length; k++) {
            const v = order[k], p = pick[v];
            if (prev && prev[v] != null) { const m = Math.abs(p - prev[v]); s += m * (v === 'B' ? 0.4 : v === 'S' ? 0.7 : 1); if (m > 7) s += (m - 7) * (v === 'B' ? 1 : 5); if (m === 6) s += 12; }
            if (k > 0 && v !== 'T' && pick[order[k - 1]] && p - pick[order[k - 1]] > 12) s += 25;
          }
          if (target && target[ci] != null && pick.S != null) s += Math.abs(pick.S - target[ci]) * 0.8;
          if (target && target[ci] != null && pick.S == null && pick.T != null && !ranges.B) s += Math.abs(pick.T - (target[ci] - 24)) * 0.4;
          if (rules && prev) for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length; b++) {
            const va = order[a], vb = order[b]; if (prev[va] == null || prev[vb] == null) continue;
            const i1 = (prev[vb] - prev[va]) % 12, i2 = (pick[vb] - pick[va]) % 12, ma = pick[va] - prev[va], mb = pick[vb] - prev[vb];
            if ((i1 === 7 || i1 === 0) && i1 === i2 && ma !== 0 && Math.sign(ma) === Math.sign(mb)) s += 80; // parallel fifths and octaves
          }
          if (s < bestS) { bestS = s; best = Object.assign({}, pick); }
          return;
        }
        const v = order[i], lo = i ? pick[order[i - 1]] : -1;
        for (const p of cand[v]) { if (p <= lo) continue; pick[v] = p; rec(i + 1); }
        delete pick[v];
      };
      rec(0);
      if (!best) { best = {}; let lo = 0; for (const v of order) { const c = cand[v].find((p) => p > lo) || ranges[v][0]; best[v] = c; lo = c; } }
      res.push(best); prev = best;
    }
    return res;
  }

  // ---------- the composition ----------
  function compose(o) {
    o = Object.assign({ style: 'baroque', nuance: '', spirit: '', form: 'hymn', role: 'pray', men: true, women: true, texture: 'together', solo: 'none', vowel: 'auto', seconds: 0, seed: 1, zones: ZONES }, o || {});
    const R = mk(rng(o.seed)), Z = Object.assign({}, ZONES, o.zones || {});
    const ST = STYLES[o.style] || STYLES.baroque; const nuance = ST.nuances[o.nuance] ? o.nuance : Object.keys(ST.nuances)[0];
    const spiritKey = ST.spirits.includes(o.spirit) ? o.spirit : ST.spirits[0], SP = SPIRITS[spiritKey];
    let engine = NUANCE_ENGINE[nuance] || SP.engine; if (o.style === 'gregorian') engine = 'chant';
    const FM = FORMS[o.form] || FORMS.hymn, RO = ROLES[o.role] || ROLES.pray;
    const who = o.men && o.women ? 'both' : o.men ? 'men' : o.women ? 'women' : 'both';
    let modes = SP.modes.filter((m) => RO.modes.includes(m)); if (!modes.length) modes = SP.modes;
    const mode = R.pick(modes), K = Key(R.pick([2, 4, 5, 7, 9, 0]), mode);
    const meter = FM.meter || 4, rules = !!SP.rules && engine !== 'chant';
    const trailer = nuance === 'trailer', haunting = nuance === 'haunting', epic = nuance === 'epic', pure = nuance === 'pure';
    let bpm = Math.round((SP.bpm[0] + R.f() * (SP.bpm[1] - SP.bpm[0])) * RO.tempo * (pure || haunting ? 0.9 : 1) * (nuance === 'ballad' ? 0.8 : nuance === 'shout' ? 1.3 : 1));
    const phraseBars = engine === 'chorale' ? 2 : engine === 'chant' ? 0 : FM.name === 'Lullaby' ? 4 : 4;
    const dynMul = RO.dyn * (SP.soft || haunting ? 0.78 : 1) * (epic ? 1.15 : 1);

    // phrases per section, stretched or shrunk to the asked length
    let mult = 1, out = null;
    for (let tries = 0; tries < 6; tries++) {
      out = build(mult);
      if (!o.seconds) break;
      const sec = out.beats * 60 / bpm, want = o.seconds;
      if (Math.abs(sec - want) / want < 0.02) break;
      const nb = out.beats * 60 / want, lo = SP.bpm[0] * 0.78, hi = SP.bpm[1] * 1.25;
      if (nb >= lo && nb <= hi) { bpm = Math.round(nb * 10) / 10; break; }
      mult *= want / sec; bpm = clamp(bpm, lo, hi);
    }
    out.bpm = bpm; out.seconds = Math.round(out.beats * 60 / bpm);
    return out;

    function build(mult) {
      const R2 = mk(rng(o.seed * 7 + 3));
      const notes = [], markers = [], cc = [], plan = [];
      let beat = 0;
      const secs = FM.secs.map(([label, kind, ph, dyn], i) => ({ label, kind, phrases: Math.max(1, Math.round(ph * mult)), dyn: clamp(trailer ? 0.25 + 0.75 * i / (FM.secs.length - 1) : dyn * dynMul, 0.15, 1) }));
      const nPh = secs.reduce((s, x) => s + x.phrases, 0); let phIdx = 0;
      secs.forEach((sec, si) => {
        const secStart = beat; const before = notes.length;
        for (let k = 0; k < sec.phrases; k++) {
          const last = k === sec.phrases - 1, finalPhrase = si === secs.length - 1 && last;
          const ctx = { si, sec, k, last, finalPhrase, idx: phIdx++, nPh, first: si === 0 && k === 0 };
          const mask = phraseMask(ctx);
          const len = engine === 'chant' ? chantPhrase(beat, ctx, mask) : partPhrase(beat, ctx, mask);
          plan.push({ start: beat, beats: len, dyn: sec.dyn, mask });
          // the swell: rise to two thirds of the phrase, fall to the breath
          for (let b = 0; b < len; b += 0.5) { const x = b / len, arch = Math.sin(Math.PI * Math.min(1, x * 0.75 + 0.12)); cc.push({ t: Math.round((beat + b) * PPQ), v: clamp(Math.round(24 + 100 * sec.dyn * (0.55 + 0.45 * arch)), 1, 127) }); }
          beat += len;
        }
        const sn = notes.slice(before);
        const mv = sn.some((n) => ['B', 'T'].includes(n.voice)), wv = sn.some((n) => ['S', 'A'].includes(n.voice));
        sec.men = mv && who !== 'women'; sec.women = wv && who !== 'men'; sec.start = secStart; sec.beats = beat - secStart;
        markers.push({ t: Math.round(secStart * PPQ), text: sec.label + ' · ' + (sec.men && sec.women ? 'Men and women' : sec.men ? 'Men' : 'Women') });
      });
      return finish(notes, cc, markers, secs, beat, plan);

      // who sings this phrase
      function phraseMask(ctx) {
        let men = who !== 'women', women = who !== 'men';
        if (who === 'both' && !ctx.finalPhrase) {
          if (o.texture === 'callresponse' || o.texture === 'echo') { if (ctx.idx % 2 === 0) women = false; else men = false; }
          if (o.nuance === 'antiphon') { if (ctx.idx % 2 === 0) women = false; else men = false; }
        }
        if (trailer && who === 'both' && ctx.si === 0) women = false; // the trailer starts low and alone
        return { men, women };
      }
      function add(p, t, d, v, voice, lead) { if (d <= 0.05) return; notes.push({ p: Math.round(p), t: Math.round(t * PPQ), d: Math.round(d * PPQ), v: clamp(v, 0.05, 1), voice, lead: !!lead }); }

      // ---------- chant: one free line, a drone, or two groups taking turns ----------
      function chantPhrase(b0, ctx, mask) {
        const wide = SP.wide, fin = K.tonic, recite = K.mode === 'phrygian' ? 5 : 4; // reciting tone: the fifth degree, the sixth in Phrygian
        // where the line sits: everyone in the middle, or one group in its own keys
        let lo, hi;
        if (mask.men && mask.women && nuance !== 'drone') { lo = Z.menHi + 1; hi = Z.womenLo - 1; }
        else if (mask.men && !mask.women) { lo = Z.menLo + 3; hi = Z.menHi; }
        else { lo = Z.womenLo; hi = Z.womenHi - 2; }
        if (nuance === 'drone' && mask.men && mask.women) { lo = Z.womenLo; hi = Z.womenHi - 2; }
        let f0 = lo + ((fin - lo) % 12 + 12) % 12; if (f0 + 9 > hi && f0 - 12 >= lo - 2) f0 -= 12;
        const sd = (s) => { let p = f0, k = 0; const dir = Math.sign(s); while (k !== s) { p = K.step(p, dir || 1); k += dir; } return p; };
        const top = wide ? 9 : 6, line = [];
        // intonation, recitation, flex, cadence on the final (or on the reciting tone halfway)
        const startS = R2.pick([0, -1, 0, 2]); line.push(startS); for (let s = startS + 1; s <= recite; s += R2.pick([1, 1, 2])) line.push(Math.min(s, recite));
        if (line[line.length - 1] !== recite) line.push(recite);
        const rec = R2.int(2, wide ? 3 : 5); for (let i = 0; i < rec; i++) line.push(R2.chance(0.2) ? recite + 1 : recite);
        const peak = Math.min(top, recite + R2.int(1, wide ? 4 : 2)); for (let s = recite + 1; s <= peak; s++) line.push(s);
        const end = ctx.last || ctx.finalPhrase ? 0 : R2.pick([0, 2, recite]); for (let s = line[line.length - 1] - 1; s >= end; s--) { line.push(s); if (wide && R2.chance(0.3)) { line.push(s + 1); line.push(s); } }
        let b = b0; const unit = 0.5;
        line.forEach((s, i) => {
          const lastN = i === line.length - 1, p = clamp(sd(s), lo, hi);
          const d = lastN ? (ctx.finalPhrase ? 4 : 2) : (i === 0 || s === peak) ? unit * 2 : R2.pick([unit, unit, unit * 2]);
          add(p, b, lastN ? d - 0.5 : d, 0.6 + 0.2 * Math.sin(Math.PI * i / line.length), 'S', true);
          b += d;
        });
        b += 0.5; // breath
        if (nuance === 'drone' && (mask.men || who === 'both')) { const dp = Z.menLo + ((fin - Z.menLo) % 12 + 12) % 12; add(dp, b0, b - b0 - 0.5, 0.55, 'B'); if (dp + 7 <= Z.menHi) add(dp + 7, b0, b - b0 - 0.5, 0.45, 'T'); }
        return Math.ceil((b - b0) * 2) / 2;
      }

      // ---------- everything with harmony ----------
      function partPhrase(b0, ctx, mask) {
        const bars = engine === 'tint' ? 4 : phraseBars, nBeats = bars * meter;
        const rate = engine === 'chorale' ? 1 : engine === 'cluster' || haunting ? 8 : SP.rate || 2;
        const cadence = ctx.finalPhrase || ctx.last ? (ctx.sec.kind === 'B' && !ctx.finalPhrase ? 'half' : 'full') : R2.pick(['half', 'full', 'half', ctx.sec.kind === 'coda' ? 'plagal' : 'full']);
        const harm = engine === 'cluster' ? 'cluster' : engine === 'ostinato' ? 'ostinato' : SP.harm || 'func';
        const chords = engine === 'tint' ? [{ d: 0, beats: nBeats }] : phraseChords(R2, K, harm, nBeats, Math.min(rate, nBeats), ctx.sec.kind, cadence, ctx.first);
        const grp = mask.men && mask.women ? 'both' : mask.men ? 'men' : 'women';
        const ranges = rangesFor(Z, grp);
        const lead = grp === 'men' ? 'T' : grp === 'women' ? 'S' : o.texture === 'menlead' ? 'T' : o.texture === 'middle' ? 'A' : 'S';
        const soloSec = ctx.sec.kind === 'solo' || (o.solo !== 'none' && ctx.sec.kind !== 'B' && ctx.sec.kind !== 'climax');
        const solo = soloSec && grp === 'both' ? (o.solo === 'men' ? 'men' : 'women') : null;
        const climax = ctx.sec.kind === 'climax' ? 4 : ctx.sec.kind === 'B' ? 2 : 0;
        const nt = chords.length, mid = ranges.S ? (ranges.S[0] + ranges.S[1]) / 2 : 0;
        const target = ranges.S ? chords.map((c, i) => Math.round(mid - 2 + climax + 6 * Math.sin(Math.PI * Math.min(1, (i + 0.5) / nt * 0.8 + 0.1)) - (i === nt - 1 ? 3 : 0))) : chords.map(() => null);
        const V = voiceChords(chords, K, ranges, rules, partPhrase.prev && partPhrase.prevGrp === grp ? partPhrase.prev : null, target);
        partPhrase.prev = V[V.length - 1]; partPhrase.prevGrp = grp;
        const order = Object.keys(ranges); const starts = []; let acc = b0; chords.forEach((c) => { starts.push(acc); acc += c.beats; });
        const end = b0 + nBeats, breath = 0.5;
        const vel = (i, v, isLead) => 0.55 + (isLead ? 0.12 : 0) + 0.12 * Math.sin(Math.PI * (i + 0.5) / nt) + (v === 'B' ? 0.03 : 0);
        const offAt = (i) => starts[i] + chords[i].beats >= end - 0.001 ? chords[i].beats - breath : chords[i].beats;

        if (engine === 'tint') { // Pärt: one group sings a stepwise melody, the other only the notes of the tonic triad
          const mv = solo === 'men' || lead === 'T' ? 'men' : 'women';
          const mr = mv === 'men' ? (grp === 'both' ? [Z.menLo + 6, Z.menHi + 6] : ranges.T) : (grp === 'both' ? [Z.womenLo, Z.womenHi - 4] : ranges.S);
          let p = mr[0] + ((K.tonic - mr[0]) % 12 + 12) % 12; if (p + 5 > mr[1]) p -= 12;
          const n = 3 + (ctx.idx % 4), dir = ctx.idx % 2 ? -1 : 1, seq = [p]; let q = p;
          for (let i = 1; i < n; i++) { q = K.step(q, dir); seq.push(q); } for (let i = 0; i < n - 1; i++) { q = K.step(q, -dir); seq.push(q); }
          const d = nBeats / seq.length, triad = K.chord({ d: 0 });
          seq.forEach((m, i) => {
            const last = i === seq.length - 1, len = last ? d - breath : d;
            const mm = clamp(m, mr[0], mr[1]); add(mm, b0 + i * d, len, 0.5 + 0.15 * Math.sin(Math.PI * i / seq.length), mv === 'men' ? 'T' : 'S', true);
            if (grp !== 'both' && !(grp === 'women' && mv === 'women') && !(grp === 'men' && mv === 'men')) return;
            let t = mm + (mv === 'women' ? -1 : 1); while (!triad.includes(((t % 12) + 12) % 12)) t += mv === 'women' ? -1 : 1; // the nearest triad note below (or above for men)
            if (grp === 'both') { if (mv === 'women') { while (t > Z.womenLo - 1) t -= 12; } else { while (t < Z.menHi + 1) t += 12; } }
            else { t = mv === 'women' ? (t < ranges.A[0] ? t + 12 : t) : (t > ranges.T[1] ? t - 12 : t); }
            add(t, b0 + i * d, len, 0.42, mv === 'women' ? 'A' : 'S');
          });
          return nBeats;
        }
        if (engine === 'ostinato') { // Orff: a hammered rhythm in octaves, chords on the downbeats at the big moments
          const pats = [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 1, 1], [1, 1, 0.5, 0.5, 1]], pat = pats[ctx.si % pats.length];
          chords.forEach((c, i) => {
            const pcs = K.chord(c); let b = starts[i]; const off = offAt(i); let k = 0;
            for (const du of (meter === 3 ? [1, 1, 1] : pat)) { if (b - starts[i] >= off - 0.01) break; const len = Math.min(du, off - (b - starts[i]));
              const pc = pcs[k % 2 === 0 ? 0 : (k % 4 === 1 ? 2 : 1)]; const acc2 = k === 0 ? 0.18 : 0;
              if (mask.men) { const lo = grp === 'both' ? Z.menLo + 6 : ranges.T[0] - 5; let q = lo + ((pc - lo) % 12 + 12) % 12; if (grp !== 'both' && q > ranges.T[1]) q -= 12; add(q, b, len * 0.92, 0.72 + acc2, 'T', true); }
              if (mask.women) { const lo = grp === 'both' ? Z.womenLo : ranges.S[0] - 3; let q = lo + ((pc - lo) % 12 + 12) % 12; if (q > Z.womenHi) q -= 12; if (q < Z.womenLo) q += 12; add(q, b, len * 0.92, 0.72 + acc2, 'S', true); }
              b += len; k++; }
            if (ctx.sec.kind === 'climax' || ctx.finalPhrase) for (const v of order) if (v !== 'S' && v !== 'T') add(V[i][v], starts[i], off, 0.7, v);
          });
          return nBeats;
        }
        const rhythmOf = (D) => D >= 4 ? R2.pick([[4], [2, 2], [2, 1, 1], [3, 1], [1, 1, 2]]) : D >= 3 ? R2.pick([[3], [2, 1], [1, 1, 1]]) : D >= 2 ? R2.pick([[2], [1, 1], [1.5, 0.5]]) : R2.pick([[1], [0.5, 0.5], [1]]);
        const melodic = (v, ornate, isLead, from, to) => { // a singing line: chord tone on the beat, steps toward the next one
          for (let i = from || 0; i < (to == null ? nt : to); i++) {
            const off = offAt(i), p0 = V[i][v], p1 = i + 1 < nt ? V[i + 1][v] : p0;
            let rh = rhythmOf(off); if (!ornate) rh = [off]; const tot = rh.reduce((a, x) => a + x, 0); rh = rh.map((x) => x * off / tot);
            let p = p0, b = starts[i];
            const rg = ranges[v] || [0, 127];
            rh.forEach((du, k) => { if (k > 0) { const dir = Math.sign(p1 - p) || (R2.chance(0.5) ? 1 : -1); let q = K.step(p, dir); if (q < rg[0] || q > rg[1]) q = K.step(p, -dir); p = q; } add(p, b, du, vel(i, v, isLead), v, isLead); b += du; });
          }
        };
        const sustained = (v, soft, from, to) => { // long notes; a note that stays the same is held, not repeated
          const top = to == null ? nt : to; let i = from || 0; while (i < top) { let j = i; while (j + 1 < top && V[j + 1][v] === V[i][v]) j++; const dur = starts[j] + offAt(j) - starts[i]; add(V[i][v], starts[i], dur, vel(i, v) - (soft ? 0.18 : 0), v); i = j + 1; }
        };
        const blockRh = (D) => engine === 'block' ? (D >= 2 ? R2.pick([[1.5, 0.5], [1, 1], [0.75, 0.25, 1], [2]]) : [D]) : [D];
        const block = (v) => { // everyone on the same rhythm; the chorale adds passing notes between chord tones a third apart
          for (let i = 0; i < nt; i++) {
            const off = offAt(i), p0 = V[i][v], p1 = i + 1 < nt ? V[i + 1][v] : null; let rh = blockRh(off); const tot = rh.reduce((a, x) => a + x, 0); rh = rh.map((x) => x * off / tot);
            if (engine === 'chorale' && p1 != null && Math.abs(p1 - p0) >= 3 && Math.abs(p1 - p0) <= 4 && off >= 1 && v !== 'S' && R2.chance(0.45)) { add(p0, starts[i], off / 2, vel(i, v), v); add(K.step(p0, Math.sign(p1 - p0)), starts[i] + off / 2, off / 2, vel(i, v) - 0.05, v); continue; }
            let b = starts[i]; rh.forEach((du) => { add(p0, b, du, vel(i, v, v === lead) + (b === starts[i] ? 0.05 : 0), v, v === lead); b += du; });
          }
        };
        const poly = (v, entry) => { // independent lines: passing notes, suspensions that resolve down, staggered entries
          for (let i = 0; i < nt; i++) {
            if (starts[i] < entry - 0.001) continue;
            const off = offAt(i), p0 = V[i][v], p1 = i + 1 < nt ? V[i + 1][v] : null, prevP = i > 0 ? V[i - 1][v] : null;
            if (!pure && v !== 'B' && prevP != null && prevP - p0 >= 1 && prevP - p0 <= 2 && off >= 2 && starts[i] - 0.001 > entry && R2.chance(0.4)) { add(prevP, starts[i], off / 2, vel(i, v) + 0.05, v); add(p0, starts[i] + off / 2, off / 2, vel(i, v) - 0.05, v); continue; }
            if (!pure && p1 != null && Math.abs(p1 - p0) >= 3 && Math.abs(p1 - p0) <= 4 && off >= 2 && R2.chance(0.45)) { add(p0, starts[i], off / 2, vel(i, v), v); add(K.step(p0, Math.sign(p1 - p0)), starts[i] + off / 2, off / 2, vel(i, v) - 0.05, v); continue; }
            add(p0, starts[i], off, vel(i, v), v);
          }
        };
        const clusterV = () => { // Whitacre: notes a second apart that open slowly, entering from the bottom up
          chords.forEach((c, i) => {
            const pcs = K.chord(c), off = offAt(i), all = [];
            for (const v of order) { const base = V[i][v]; all.push([v, base]); const extra = pcs.find((pc) => ((base + 1) % 12 === pc || (base + 2) % 12 === pc)); if (extra != null && v !== 'B') { const q = base + ((extra - base) % 12 + 12) % 12; if (q <= (ranges[v] || [0, 127])[1]) all.push([v, q]); } }
            all.sort((a, b) => a[1] - b[1]).forEach(([v, p], k) => { const delay = i === 0 ? k * 0.5 : 0; add(p, starts[i] + delay, off - delay, vel(i, v) - 0.05, v); });
          });
        };
        if (engine === 'cluster') { clusterV(); return nBeats; }
        if (engine === 'gospel') { // a leader calls, the choir answers with rhythm; the ballad hums, the shout never stops
          const ballad = nuance === 'ballad', shout = nuance === 'shout', half = b0 + nBeats / 2;
          const lv = grp === 'men' ? 'T' : grp === 'women' ? 'S' : ctx.idx % 3 === 1 ? 'T' : 'S';
          const callTo = shout || ctx.finalPhrase ? 0 : Math.max(1, starts.findIndex((st) => st >= half - 0.001));
          if (callTo > 0) { melodic(lv, true, true, 0, callTo); const f = notes.find((n) => n.voice === lv && n.lead && n.t === Math.round(b0 * PPQ)); if (f && R2.chance(0.7)) { notes.push(Object.assign({}, f, { p: f.p - 1, d: Math.round(PPQ / 4) })); f.t += Math.round(PPQ / 4); f.d -= Math.round(PPQ / 4); }
            if (ballad || R2.chance(0.4)) for (const v of order) if (v !== lv) sustained(v, true, 0, callTo); }
          const pats = (D) => D >= 3.5 ? R2.pick([[1.5, 1.5, 1], [0.5, 1, 0.5, 2], [1, 0.5, 1, 1.5], [1.5, 0.5, 2]]) : D >= 1.5 ? R2.pick([[0.75, 0.75, 0.5], [1.5, 0.5], [0.5, 1, 0.5], [1, 1]]) : [D];
          for (let i = callTo; i < nt; i++) { const off = offAt(i), lastC = i === nt - 1; let rh = ballad && !ctx.finalPhrase ? [off] : lastC ? [off] : pats(off); const tot = rh.reduce((a, x) => a + x, 0); rh = rh.map((x) => x * off / tot);
            for (const v of order) { let b = starts[i]; rh.forEach((du, k) => { add(V[i][v], b, k === rh.length - 1 ? du : du * 0.82, vel(i, v, v === lv) + (k === 0 ? 0.08 : 0) + (shout ? 0.1 : 0), v, v === lv); b += du; }); } }
          if (ctx.finalPhrase && ranges.S) { const top = V[nt - 1].S, pcs = K.chord(chords[nt - 1]); let up = top + 1; while (!pcs.includes(up % 12)) up++; if (up <= ranges.S[1]) add(up, starts[nt - 1] + 0.5, offAt(nt - 1) - 0.5, 0.95, 'S', true); }
          return nBeats;
        }
        if (solo) { // one group sings free and ornamented, the other hums the chords softly
          const sv = solo === 'men' ? 'T' : 'S', hum = solo === 'men' ? ['A', 'S'] : ['T', 'B'];
          melodic(sv, true, true); hum.forEach((v) => sustained(v, true)); return nBeats;
        }
        if (engine === 'canon' && grp === 'both') { // the women lead, the men follow a bar later, an octave or two down
          melodic('S', true, true);
          const lead2 = notes.filter((n) => n.voice === 'S' && n.t >= b0 * PPQ && n.t < end * PPQ).map((n) => Object.assign({}, n));
          let prevF = null; for (const n of lead2) { const nb = n.t / PPQ + meter; if (nb >= end - 0.25) continue; let p = n.p - 24; while (p < ranges.T[0]) p += 12; while (p > ranges.T[1]) p -= 12; if (prevF != null) { if (p - prevF > 7 && p - 12 >= ranges.T[0]) p -= 12; else if (prevF - p > 7 && p + 12 <= ranges.T[1]) p += 12; }
            const ci = Math.max(0, starts.findIndex((s, i) => nb >= s && nb < s + chords[i].beats)); const pcs = K.chord(chords[ci]);
            if ((nb - b0) % 1 < 0.01 && !pcs.includes(p % 12)) { let q = p; for (let k = 1; k < 3; k++) { if (pcs.includes((p - k + 120) % 12)) { q = p - k; break; } if (pcs.includes((p + k) % 12)) { q = p + k; break; } } p = q; }
            if (prevF != null && Math.abs(p - prevF) > 12) { const q = p + (p > prevF ? -12 : 12); if (q >= ranges.T[0] - 2 && q <= ranges.T[1]) p = q; }
            add(p, nb, Math.min(n.d / PPQ, end - 0.5 - nb), n.v - 0.05, 'T', true); prevF = p; }
          sustained('B', true); return nBeats;
        }
        if (engine === 'poly' || engine === 'fugue' || engine === 'contrast' && ctx.sec.kind !== 'climax' && ctx.k % 2 === 0) {
          const ent = {}; const stag = engine === 'fugue' ? 2 * meter : meter;
          const seq = engine === 'fugue' ? ['T', 'A', 'B', 'S'] : ['S', 'A', 'T', 'B'];
          seq.filter((v) => order.includes(v)).forEach((v, k) => { ent[v] = ctx.first || (engine === 'fugue' && ctx.k === 0) ? b0 + k * stag : b0; });
          for (const v of order) if (ent[v] < end - meter) poly(v, Math.min(ent[v], end - meter)); else poly(v, end - meter);
          return nBeats;
        }
        if (engine === 'chorale' || engine === 'block' || engine === 'contrast') { for (const v of order) block(v); return nBeats; }
        // melody on top (Mozart, Fauré, epic, haunting): the lead sings, the others sustain
        melodic(lead, true, true);
        if (epic && grp === 'both' && lead === 'S') { const ln = notes.filter((n) => n.voice === 'S' && n.lead && n.t >= b0 * PPQ).map((n) => Object.assign({}, n)); for (const n of ln) { let p = n.p - 12; while (p > ranges.T[1]) p -= 12; while (p < ranges.T[0]) p += 12; notes.push(Object.assign(n, { p, voice: 'T' })); } }
        for (const v of order) if (v !== lead && !(epic && v === 'T' && lead === 'S' && grp === 'both')) sustained(v, o.texture !== 'together' && grp === 'both');
        return nBeats;
      }
    }

    function finish(notes, cc, markers, secs, beats, plan) {
      // velocity: the section's strength, the phrase arch, the lead a little louder
      for (const n of notes) { const pl = plan.find((x) => n.t >= x.start * PPQ && n.t < (x.start + x.beats) * PPQ) || plan[plan.length - 1]; n.vel = clamp(Math.round(18 + 105 * pl.dyn * n.v + (n.lead ? 6 : 0)), 12, 124); }
      // one key, one sound: the same pitch in two voices becomes one note
      notes.sort((a, b) => a.p - b.p || a.t - b.t);
      const merged = []; for (const n of notes) { const m = merged.length && merged[merged.length - 1]; if (m && m.p === n.p && n.t < m.t + m.d) { m.d = Math.max(m.d, n.t + n.d - m.t); m.vel = Math.max(m.vel, n.vel); m.lead = m.lead || n.lead; continue; } merged.push(Object.assign({}, n)); }
      merged.sort((a, b) => a.t - b.t || a.p - b.p);
      // a repeated key needs a tiny gap or the sampler swallows it
      const byP = {}; for (const n of merged) { const q = byP[n.p]; if (q && q.t + q.d > n.t - 20) q.d = Math.max(30, n.t - 20 - q.t); byP[n.p] = n; }
      // legato: if only one note sounds at a time, the notes overlap a little inside a phrase so the plugin glides
      let poly = 1; const ev = []; for (const n of merged) { ev.push([n.t, 1], [n.t + n.d, -1]); } ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let cur = 0; for (const [, d] of ev) { cur += d; poly = Math.max(poly, cur); }
      const legato = poly <= 1;
      if (legato) for (let i = 0; i + 1 < merged.length; i++) { const a = merged[i], b = merged[i + 1]; const gap = b.t - (a.t + a.d); if (gap >= 0 && gap < PPQ / 4 && a.p !== b.p) a.d = b.t - a.t + 30; }
      // human: every voice has its own small lean (basses a hair late, the lead a hair early), every note a little scatter,
      // and no two notes the same strength; legato keeps its glide, a repeated key keeps its gap
      const H = mk(rng(o.seed * 13 + 5)), lean = {}, sh = (n) => { const k = n.voice || 'x'; if (lean[k] == null) lean[k] = H.int(-12, 12) + (/^B|men/i.test(k) ? 6 : 0); return lean[k] + H.int(-10, 10) - (n.lead ? 8 : 0); };
      const moves = merged.map((n) => (n.t === 0 ? 0 : sh(n)));
      if (legato) { for (let i = 0; i < merged.length; i++) { const a = merged[i], end = a.t + a.d, nx = merged[i + 1]; a.t = Math.max(0, a.t + moves[i]); const ov = nx && end > nx.t; a.d = Math.max(40, (ov ? nx.t + moves[i + 1] + 30 : end + H.int(-15, 10)) - a.t); } }
      else { for (let i = 0; i < merged.length; i++) { const a = merged[i], end = a.t + a.d; a.t = Math.max(0, a.t + moves[i]); a.d = Math.max(40, end + H.int(-25, 15) - a.t); } merged.sort((a, b) => a.t - b.t || a.p - b.p); const byP2 = {}; for (const n of merged) { const q = byP2[n.p]; if (q && q.t + q.d > n.t - 20) q.d = Math.max(30, n.t - 20 - q.t); byP2[n.p] = n; } }
      for (const n of merged) n.vel = clamp(n.vel + H.int(-6, 6) + ((n.t % (PPQ * meter)) < 40 ? 4 : 0), 10, 126);
      const strip = secs.map((s) => ({ label: s.label, start: s.start, beats: s.beats, men: s.men, women: s.women }));
      const desc = SP.name + ' · ' + ST.nuances[nuance] + ' · ' + FM.name + ' · ' + NOTE[K.tonic] + ' ' + MODE_NAMES[K.mode];
      return { notes: merged.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.vel, voice: n.voice })), cc, markers, beats, meter, key: NOTE[K.tonic] + ' ' + MODE_NAMES[K.mode], mode: K.mode, tonic: K.tonic, style: o.style, nuance, spirit: spiritKey, engine, form: o.form, role: o.role, who, strip, playMode: legato ? 'legato' : 'keys', maxPoly: poly, desc, zones: Z, rules };
    }
  }

  // ---------- MIDI: one track, format 0 ----------
  function toMidi(res, name) {
    const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
    const str = (s) => Array.from(unescape(encodeURIComponent(s))).map((c) => c.charCodeAt(0));
    const ev = [];
    const meta = (t, type, data) => ev.push({ t, o: 0, b: [0xff, type].concat(vlq(data.length), data) });
    meta(0, 0x03, str(name || 'Divine Choir')); meta(0, 0x02, str('Divine Monday'));
    for (const tp of (res.tempos || [{ t: 0, us: Math.round(60000000 / res.bpm) }])) { const us = tp.us; meta(tp.t, 0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]); }
    meta(0, 0x58, [res.meter, Math.round(Math.log2(res.meterDen || 4)), 24, 8]);
    for (const m of res.markers) meta(m.t, 0x06, str(m.text));
    let lastCc = -1; for (const c of res.cc) { if (c.v === lastCc) continue; ev.push({ t: c.t, o: 1, b: [0xb0, 1, c.v] }); lastCc = c.v; }
    for (const n of res.notes) { ev.push({ t: n.t, o: 3, b: [0x90, n.p, n.v] }); ev.push({ t: n.t + n.d, o: 2, b: [0x80, n.p, 0] }); }
    ev.sort((a, b) => a.t - b.t || a.o - b.o);
    const trk = []; let last = 0; for (const e of ev) { trk.push(...vlq(e.t - last), ...e.b); last = e.t; } trk.push(0, 0xff, 0x2f, 0);
    const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 255, PPQ & 255];
    const tl = trk.length; return new Uint8Array(head.concat([0x4d, 0x54, 0x72, 0x6b, (tl >>> 24) & 255, (tl >>> 16) & 255, (tl >>> 8) & 255, tl & 255], trk));
  }

  // ---------- the machine decides: a style and who sings in, a whole piece out ----------
  function auto(style, men, women, seed) {
    const R = mk(rng((seed ^ 0x9e3779b9) >>> 0)), both = men && women;
    const P = {
      gregorian: () => ({ nuance: both ? R.pick(['unison', 'drone', 'antiphon', 'antiphon']) : R.pick(['unison', 'drone']), spirit: women && !men ? 'hildegard' : R.pick(['chant', 'chant', 'hildegard']), form: R.pick(['kyrie', 'agnus', 'hymn', 'requiem']), role: R.pick(['pray', 'mourn', 'pray', 'comfort']) }),
      polyphony: () => ({ nuance: both ? R.pick(['woven', 'canon', 'pure', 'woven']) : R.pick(['woven', 'pure']), spirit: R.pick(['palestrina', 'palestrina', 'monteverdi']), form: R.pick(['motet', 'kyrie', 'agnus', 'hymn']), role: R.pick(['pray', 'comfort', 'mourn', 'celebrate']) }),
      baroque: () => { const nu = R.pick(['chorale', 'festive', 'fugue']); return { nuance: nu, spirit: nu === 'chorale' ? R.pick(['bach', 'bach', 'mozart']) : nu === 'festive' ? R.pick(['handel', 'handel', 'mozart']) : R.pick(['bach', 'handel']), form: nu === 'chorale' ? R.pick(['chorale', 'hymn', 'requiem']) : nu === 'festive' ? R.pick(['anthem', 'hymn', 'aria']) : R.pick(['kyrie', 'motet']), role: nu === 'festive' ? 'celebrate' : R.pick(['pray', 'mourn', 'comfort', 'celebrate']) }; },
      film: () => { const nu = R.pick(['epic', 'haunting', 'minimal', 'trailer', 'epic', 'haunting']); return { nuance: nu, spirit: nu === 'minimal' ? 'part' : nu === 'trailer' ? R.pick(['orff', 'whitacre']) : nu === 'epic' ? R.pick(['whitacre', 'faure', 'orff']) : R.pick(['faure', 'whitacre', 'part']), form: nu === 'trailer' || nu === 'epic' ? R.pick(['anthem', 'requiem', 'motet']) : R.pick(['requiem', 'lullaby', 'agnus', 'motet', 'aria']), role: nu === 'trailer' ? 'threaten' : nu === 'haunting' ? R.pick(['mourn', 'threaten', 'comfort']) : R.pick(['celebrate', 'mourn', 'pray', 'comfort']) }; },
      gospel: () => { const nu = R.pick(['spiritual', 'ballad', 'shout']); return { nuance: nu, spirit: 'gospel', form: nu === 'ballad' ? R.pick(['hymn', 'aria', 'lullaby']) : R.pick(['anthem', 'hymn', 'aria']), role: nu === 'ballad' ? R.pick(['comfort', 'pray']) : 'celebrate' }; }
    };
    const st = STYLES[style] ? style : 'baroque', o = P[st]();
    o.style = st; o.men = men; o.women = women; o.vowel = 'auto'; o.seed = Math.floor(R.f() * 1e9) + 1;
    o.texture = both ? R.pick(['together', 'together', 'callresponse', 'echo', 'menlead', 'womenlead', 'middle']) : 'together';
    if (st === 'gospel' || st === 'gregorian') o.texture = 'together';
    o.solo = o.form === 'aria' ? (both ? R.pick(['women', 'men']) : 'none') : both && R.chance(0.1) && st !== 'gregorian' ? R.pick(['women', 'men']) : 'none';
    return o;
  }

  // ---------- a random choir: every choice made for you ----------
  function surprise(seed) {
    const R = mk(rng(seed ^ 0x2545f491));
    const style = R.pick(Object.keys(STYLES)), ST = STYLES[style];
    const nuance = R.pick(Object.keys(ST.nuances)), spirit = R.pick(ST.spirits);
    const form = R.pick(style === 'baroque' ? ['chorale', 'hymn', 'anthem', 'kyrie', 'aria'] : style === 'gregorian' ? ['kyrie', 'agnus', 'hymn', 'requiem'] : Object.keys(FORMS));
    const both = R.chance(0.75), men = both || R.chance(0.5);
    return { style, nuance, spirit, form, role: R.pick(Object.keys(ROLES)), men, women: both || !men, texture: R.pick(Object.keys(TEXTURES)), solo: form === 'aria' ? R.pick(['women', 'men']) : R.chance(0.15) ? R.pick(['women', 'men']) : 'none', vowel: 'auto', seed: Math.floor(R.f() * 1e9) + 1 };
  }

  const API = { PPQ, STYLES, SPIRITS, FORMS, ROLES, TEXTURES, SOLOS, ZONES, compose, auto, toMidi, surprise, makeName, noteName, Key, voiceChords };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Choir = API;
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Riff · engine
   Drop a bass or melody line; a player riffs on it for as many bars as you like. The same player as Anthem Live:
   phrase after phrase it listens to what just sounded and makes a move, it rides the groove, it never plays the same
   phrase twice in a row, and it stays true to the notes it was given. */
(function (root) {
  const PPQ = 480, C = root.Choir || (typeof require !== 'undefined' ? require('../../choir/src/choir-engine.js') : null);
  const rng = (seed) => { let h = seed >>> 0 || 1; return () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x6D2B79F5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; };
  const clampV = (v) => Math.max(8, Math.min(127, Math.round(v)));
  const SCALES = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 10], [0, 3, 5, 7, 10], [0, 2, 4, 7, 9]];

  // ---------- reading the file: the line with the most notes is the riff ----------
  function read(buf, fileName) {
    const b = new Uint8Array(buf); if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'MThd') throw new Error('this is not a MIDI file');
    const ppq = (b[12] << 8) | b[13], k = PPQ / ppq, trs = []; let p = 14, tempo = null, num = 4, den = 4;
    while (p + 8 <= b.length) {
      const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]), len = ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0; let q = p + 8; const e = Math.min(b.length, q + len); p = q + len; if (id !== 'MTrk') continue;
      let t = 0, rs = 0, name = ''; const on = {}, notes = [], chs = {};
      const vl = () => { let v = 0, c; do { c = b[q++]; v = (v << 7) | (c & 127); } while (c & 128 && q < e); return v; };
      while (q < e) { t += vl(); let st = b[q]; if (st & 128) { q++; if (st < 0xf0) rs = st; } else st = rs;
        if (st === 0xff) { const ty = b[q++], l = vl(), d = b.slice(q, q + l); q += l; if (ty === 3 && !name) name = new TextDecoder().decode(d); else if (ty === 0x51 && tempo == null) tempo = 60000000 / ((d[0] << 16) | (d[1] << 8) | d[2]); else if (ty === 0x58) { num = d[0]; den = 1 << d[1]; } }
        else if (st === 0xf0 || st === 0xf7) q += vl();
        else { const hi = st & 0xf0, ch = st & 15, a = b[q++], c = (hi === 0xc0 || hi === 0xd0) ? 0 : b[q++];
          if (hi === 0x90 && c > 0) { (on[ch * 128 + a] = on[ch * 128 + a] || []).push({ t, v: c }); chs[ch] = (chs[ch] || 0) + 1; }
          else if (hi === 0x80 || (hi === 0x90 && c === 0)) { const s0 = (on[ch * 128 + a] || []).shift(); if (s0) notes.push({ t: Math.round(s0.t * k), d: Math.max(15, Math.round((t - s0.t) * k)), p: a, v: s0.v }); } } }
      const top = Object.keys(chs).sort((x, y) => chs[y] - chs[x])[0];
      if (notes.length) trs.push({ name, notes: notes.sort((x, y) => x.t - y.t || y.p - x.p), channel: top == null ? 0 : +top });
    }
    if (!trs.length) throw new Error('there are no notes in this file');
    const tr = trs.sort((x, y) => y.notes.length - x.notes.length)[0], BT = Math.round(PPQ * 4 * num / den);
    const t0 = Math.floor(tr.notes[0].t / BT) * BT; tr.notes.forEach((n) => { n.t -= t0; });
    const end = Math.max(...tr.notes.map((n) => n.t + Math.min(n.d, BT))), bars = Math.max(1, Math.min(16, Math.ceil((end - 10) / BT)));
    const base = String(fileName || 'riff').replace(/\.midi?$/i, '').replace(/^.*?DM_/, '');
    let h = 2166136261; for (const ch of base + tr.notes.length) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return { notes: tr.notes.filter((n) => n.t < bars * BT), bars, BT, num, den, tempo: tempo ? Math.round(tempo) : null, name: tr.name || 'Riff', channel: tr.channel, base, seed: h >>> 0 };
  }

  // ---------- the hand: what a player can do with one bar of a line (also used by Divine Resample and the Monday Retakes) ----------
  function hand(src, R, wander) {
    const pick = (a) => a[Math.floor(R() * a.length)], BT = src.BT, U = BT / 16;
    // the notes it was given: their pitch classes, and the scale that holds them best for the few notes it may add between them
    const pcs = new Set(src.notes.map((n) => n.p % 12)), pitches = [...new Set(src.notes.map((n) => n.p))].sort((a, b) => a - b);
    let best = null; for (let r = 0; r < 12; r++) for (const sc of SCALES) { const set = new Set(sc.map((x) => (x + r) % 12)); let s = 0; for (const pc of pcs) s += set.has(pc) ? 1 : -3; if (!best || s > best.s) best = { s, set }; }
    const inK = (p) => best.set.has(((p % 12) + 12) % 12) || pcs.has(((p % 12) + 12) % 12), step = (p, d) => { let q = p; const s = Math.sign(d); for (let i = 0; i < Math.abs(d); i++) { q += s; while (!inK(q)) q += s; } return q; };
    const lo = Math.max(24, pitches[0] - 12), hi = Math.min(108, pitches[pitches.length - 1] + 12), keep = (p) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
    if (src.set) best.set = src.set;
    // what a move does to one bar of the line
    const T = {
      ratchet: (ns) => { const c = ns.filter((n) => n.d >= U * 1.5); const n = c.length ? pick(c) : pick(ns); if (!n) return ns; const sub = R() < 0.5 ? U / 2 : U, len = Math.min(n.d, BT / 4, BT - n.t), k = Math.max(2, Math.floor(len / sub)); const rest = ns.filter((x) => x !== n); for (let i = 0; i < k; i++) rest.push(Object.assign({}, n, { t: n.t + i * sub, d: sub - 8, v: clampV(n.v * (0.75 + 0.35 * i / k)) })); return rest; },
      octave: (ns) => { const k = 1 + Math.floor(R() * 2); for (let i = 0; i < k && ns.length; i++) { const n = pick(ns); n.p = keep(n.p + (R() < 0.5 ? 12 : -12)); } return ns; },
      shift: (ns) => { const n = pick(ns.slice(1)); if (n) { const t = n.t + (R() < 0.5 ? U : -U); if (t > 0 && t < BT - U && !ns.some((x) => x !== n && Math.abs(x.t - t) < U / 2)) n.t = t; } return ns; },
      drop: (ns) => { if (ns.length < 3) return ns; const n = pick(ns.slice(1)); return ns.filter((x) => x !== n); },
      add: (ns) => { const free = []; for (let s = 1; s < 16; s++) if (!ns.some((x) => Math.abs(x.t - s * U) < U / 2 || (x.t < s * U && x.t + x.d > s * U + U / 2))) free.push(s); if (!free.length || !ns.length) return ns; const s = pick(free), prev = ns.filter((x) => x.t < s * U).pop() || ns[0]; ns.push({ t: s * U, d: U - 8, p: keep(step(prev.p, pick([-2, -1, 1, 2]))), v: clampV(prev.v * 0.7) }); return ns; },
      reverse: (ns) => { const g = Math.floor(R() * 4), grp = ns.filter((n) => Math.floor(n.t / (BT / 4)) === g); const ps = grp.map((n) => n.p).reverse(); grp.forEach((n, i) => { n.p = ps[i]; }); return ns; },
      rotate: (ns) => { const k = pick([2, 4, 6, 8, 12]) * U; return ns.map((n) => Object.assign(n, { t: (n.t + k) % BT })).map((n) => Object.assign(n, { d: Math.min(n.d, BT - n.t) })); },
      answer: (ns) => { if (!ns.length) return ns; const c = ns[0].p; ns.forEach((n, i) => { if (i) n.p = keep(inK(2 * c - n.p) ? 2 * c - n.p : step(2 * c - n.p, 1)); }); return ns; },
      sparse: (ns) => ns.filter((n, i) => i === 0 || n.t % (BT / 8) < 20 || n.d >= BT / 4),
      double: (ns) => { const h = ns.filter((n) => n.t < BT / 2).map((n) => Object.assign(n, { d: Math.min(n.d, BT / 2 - n.t) })); return h.concat(h.map((n) => Object.assign({}, n, { t: n.t + BT / 2, v: clampV(n.v * 0.92) }))); },
      transpose: (ns) => { const d = pick([-3, -2, 2, 3, 4]); ns.forEach((n) => { n.p = keep(step(n.p, d)); }); return ns; },
      accents: (ns) => { ns.forEach((n) => { const s = Math.round(n.t / U); n.v = clampV(n.v * ((s + (wander ? wander() : 0)) % 3 === 0 ? 1.18 : 0.86)); }); return ns; },
      breathe: (ns) => { const g = 1 + Math.floor(R() * 3); return ns.filter((n) => Math.floor(n.t / (BT / 4)) !== g); },
      roll: (ns) => { const last = ns.filter((n) => n.t < BT * 3 / 4).pop() || ns[0]; if (!last) return ns; const r2 = ns.filter((n) => n.t < BT * 3 / 4); for (let i = 0; i < 8; i++) r2.push({ t: BT * 3 / 4 + i * U / 2, d: U / 2 - 6, p: last.p, v: clampV(last.v * (0.6 + 0.06 * i)) }); return r2; },
      fill: (ns) => { const head = ns.filter((n) => n.t < BT * 3 / 4); const from = (head[head.length - 1] || ns[0] || { p: pitches[0], v: 90 }), dir = R() < 0.5 ? 1 : -1; for (let i = 0; i < 4; i++) head.push({ t: BT * 3 / 4 + i * U, d: U - 8, p: keep(step(from.p, dir * (i + 1))), v: clampV((from.v || 90) * (0.8 + 0.06 * i)) }); return head; },
    };
    return { T, step, keep, inK, pitches };
  }

  // ---------- the player ----------
  function play(src, wantBars, bpm, seed) {
    seed = ((seed || Date.now()) ^ Math.imul(src.seed || 1, 2654435761)) >>> 0; const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)], BT = src.BT;
    const riffBar = []; for (let i = 0; i < src.bars; i++) riffBar.push(src.notes.filter((n) => n.t >= i * BT && n.t < (i + 1) * BT).map((n) => Object.assign({}, n, { t: n.t - i * BT, d: Math.min(n.d, BT - (n.t - i * BT)) })));
    const total = Math.max(1, wantBars | 0), out = [], markers = [], copy = (ns) => ns.map((n) => Object.assign({}, n));
    let cur = riffBar.map(copy), lastSig = '', lastMove = '', moves2 = [], accPh = 0, energy = 0.5, goal = 0.6, sinceHome = 0, bar = 0, ph = 0;
    const { T } = hand(src, R, () => accPh);
    const GROOVE = ['accents', 'breathe', 'roll', 'ratchet'], COLOUR = ['octave', 'shift', 'add', 'reverse', 'answer', 'transpose', 'rotate', 'double', 'sparse', 'drop'];
    const LABEL = { home: 'Home: the riff as it came', ratchet: 'A note stutters', octave: 'Jumping octaves', shift: 'A note slips off the beat', drop: 'A gap opens', add: 'A ghost note slips in', reverse: 'A beat turned back to front', rotate: 'The riff starts elsewhere', answer: 'The riff answers itself', sparse: 'Stripped to the bone', double: 'Twice as fast', transpose: 'The riff moves to another step', accents: 'Riding the groove: the accents wander', breathe: 'Riding the groove: a beat of air', roll: 'Riding the groove: it rolls', fill: 'A run into the next round', drift: 'The riff drifts: a change that stays', storm: 'Storm' };
    const sigOf = (ph2) => ph2.map((ns) => ns.map((n) => Math.round(n.t / 10) + ':' + n.p + ':' + n.v).sort().join(',')).join('|');
    while (bar < total) {
      const len = Math.min(total - bar, pick([2, 4, 4, 4, 8])), pos = bar / total, last = bar + len >= total; ph++;
      if (Math.abs(energy - goal) < 0.12 || R() < 0.25) goal = 0.25 + R() * 0.75;
      // choose: home now and then, otherwise a move, never the same as the last two
      let move;
      if (bar === 0) move = pick(['home', 'home', 'sparse', 'breathe']);
      else if (last) move = 'home';
      else if (sinceHome >= 4 && R() < 0.6) move = 'home';
      else { const pool = (goal > energy ? ['ratchet', 'roll', 'double', 'add', 'octave', 'accents', 'storm', 'drift'] : ['sparse', 'breathe', 'drop', 'reverse', 'answer', 'shift', 'rotate', 'transpose', 'drift']).concat(['accents', 'drift']).filter((m) => m !== lastMove && !moves2.includes(m)); move = pick(pool.length ? pool : COLOUR); }
      const render = (mv) => { const res = []; for (let i = 0; i < len; i++) { let ns = copy(cur[(bar + i) % cur.length]);
          if (mv === 'storm') { if (i >= len - 2) ns = T.ratchet(T.ratchet(ns)); if (i === len - 1) ns = ns.filter((n) => n.t < BT * 3 / 4).map((n) => Object.assign(n, { d: Math.min(n.d, BT * 3 / 4 - n.t) })); }
          else if (mv !== 'home' && mv !== 'drift' && T[mv]) { if (mv === 'answer' ? i % 2 === 1 : mv === 'transpose' ? i >= len / 2 : true) { const was = sigOf([ns]); let t2 = T[mv](copy(ns)); for (let k = 0; k < 4 && sigOf([t2]) === was && mv !== 'accents'; k++) t2 = T[mv](copy(ns)); ns = t2; } }
          // a short riff that comes round every bar: on the off bars the player lets it breathe a little, so the repetition stays alive
          if (mv !== 'storm' && cur.length <= 2 && i % 2 === 1 && !(last && i === len - 1)) { const was = sigOf([ns]); for (let k = 0; k < 6; k++) { const t2 = T[pick(['shift', 'ratchet', 'octave', 'drop', 'reverse', 'rotate'])](copy(ns)); if (sigOf([t2]) !== was) { ns = t2; break; } } }
          if (mv !== 'home' && i === len - 1 && len >= 4 && R() < 0.4) ns = T.fill(ns);
          res.push(ns.filter((n) => n.t >= 0 && n.t < BT).sort((a, b) => a.t - b.t)); }
        return res; };
      if (move === 'drift') { const k = cur.length > 1 ? Math.floor(R() * cur.length) : 0; cur[k] = T[pick(['octave', 'shift', 'add', 'reverse', 'drop'])](copy(cur[k])).sort((a, b) => a.t - b.t); }
      if (move === 'home') { cur = riffBar.map(copy); sinceHome = 0; } else sinceHome++;
      if (move === 'accents') accPh = (accPh + 1) % 3;
      let phr = render(move), sig = sigOf(phr);
      for (let tries = 0; sig === lastSig && tries < 6; tries++) { move = pick(GROOVE.concat(COLOUR).filter((m) => m !== move)); if (move === 'accents') accPh = (accPh + 1) % 3; phr = render(move); sig = sigOf(phr); }
      lastSig = sig; moves2 = [lastMove].concat(moves2).slice(0, 2); lastMove = move;
      energy = Math.min(1, phr.reduce((a, ns) => a + ns.length, 0) / Math.max(1, len) / Math.max(1, src.notes.length / src.bars) * 0.6);
      markers.push({ t: bar * BT, text: LABEL[move] || move });
      phr.forEach((ns, i) => { for (const n of ns) out.push(Object.assign({}, n, { t: (bar + i) * BT + n.t })); });
      bar += len;
    }
    // the last note rings to the end
    const lastN = out[out.length - 1]; if (lastN) lastN.d = Math.max(lastN.d, total * BT - lastN.t - 10);
    const name = C ? (() => { let n = C.makeName(seed ^ 0x51ed27); for (let q = 1; q < 9; q++) { const w = n.toLowerCase().split(' ').filter((x) => x.length > 3); if (new Set(w).size === w.length) break; n = C.makeName((seed ^ 0x51ed27) + q * 977); } return n; })() : 'Riff';
    const tempo = bpm || src.tempo || 120, file = writeMidi(out, { name: src.name, channel: src.channel, bpm: tempo, num: src.num, den: src.den, markers, title: name });
    const seconds = Math.round(total * (BT / PPQ) * 60 / tempo);
    return { name, file, notes: out, bars: total, BT, bpm: tempo, seconds, moves: markers, fileName: ('DM_Riff_' + name + '_' + src.base + '_' + total + 'bars_' + Math.round(tempo) + 'bpm').replace(/[^\w]+/g, '_') + '.mid' };
  }

  // ---------- writing the file: one track, its tempo, its metre, a marker for every move ----------
  function writeMidi(notes, o) {
    const ev = [], vlq = (v) => { const a = [v & 127]; while ((v >>= 7)) a.unshift((v & 127) | 128); return a; }, txt = (s) => [...new TextEncoder().encode(s)];
    const meta = (t, ty, data) => ev.push({ t, o: 0, b: [0xff, ty, ...vlq(data.length), ...data] });
    meta(0, 3, txt(o.name)); meta(0, 1, txt('Divine Riff: ' + o.title)); const us = Math.round(60000000 / o.bpm); meta(0, 0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]); meta(0, 0x58, [o.num, Math.round(Math.log2(o.den)), 24, 8]);
    for (const m of o.markers) meta(m.t, 6, txt(m.text));
    const ch = o.channel & 15; for (const n of notes) { ev.push({ t: Math.max(0, Math.round(n.t)), o: 2, b: [0x90 | ch, n.p & 127, clampV(n.v)] }); ev.push({ t: Math.max(1, Math.round(n.t + n.d)), o: 1, b: [0x80 | ch, n.p & 127, 0] }); }
    ev.sort((a, b) => a.t - b.t || a.o - b.o); const body = []; let last = 0; for (const e of ev) { body.push(...vlq(e.t - last), ...e.b); last = e.t; } body.push(0, 0xff, 0x2f, 0);
    const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 255, PPQ & 255, 0x4d, 0x54, 0x72, 0x6b, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255].concat(body);
    return new Uint8Array(out);
  }

  const API = { read, play, hand, rng, riff: (buf, fileName, bars, bpm, seed) => play(read(buf, fileName), bars, bpm, seed), PPQ };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Riff = API;
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Resample, the walk: how a track moves around its one sample.
   (Dec 26 2026, his words: it does not flow like a song yet, it is Little Red Riding Hood who stands still every few steps to look for the wolf. She may run, skip and wander through the track,
   oblivious and naive; then the surprise of the wolf is bigger too. And the machine should be alert to the beautiful things a part does, and give them room. And all of it grows out of one sample.)
   So: nobody stops, except once. The riff player of Divine Riff plays with the sample instead of cutting it. The way moves under the sample. Where a part does something worth hearing, it gets the stage.
   And the wolf is the sample itself in grandmother's clothes: slow, low, and never announced. No AI. */
(function (root) {
  'use strict';
  const BT = 1920, S16 = 120, mod = (a, n) => ((a % n) + n) % n, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sum = (xs) => xs.reduce((a, b) => a + b, 0), W = {};
  const hand = (...a) => (root.Riff || require('../../riff/src/riff.js')).hand(...a);
  /* what fits each way of walking. A struck chord only moves in time, a single line may also move in pitch */
  const MOVES = W.MOVES = { wander: { line: ['shift', 'answer', 'sparse', 'octave', 'reverse', 'transpose'], chord: ['shift', 'accents', 'drop'] }, skip: { line: ['ratchet', 'add', 'accents', 'shift', 'octave'], chord: ['ratchet', 'add', 'accents', 'shift'] }, run: { line: ['double', 'ratchet', 'add', 'roll', 'reverse', 'accents'], chord: ['double', 'ratchet', 'add', 'accents'] } };
  const stacks = W.stacks = (xs) => { const out = []; for (const n of xs.slice().sort((a, z) => a.t - z.t || z.p - a.p)) { const l = out[out.length - 1]; if (l && n.t - l.t < 34) { l.under.push(n.p - l.p); l.d = Math.max(l.d, n.d); } else out.push({ t: n.t, d: n.d, p: n.p, v: n.v, under: [] }); } return out; };
  const spread = (gs) => [].concat(...gs.map((g) => [0].concat(g.under || []).map((q, i) => ({ t: g.t + Math.min(14, i * 4), d: g.d, p: g.p + q, v: i ? Math.round(g.v * 0.94) : g.v }))));

  /* ---------- the riff: phrase after phrase it plays with one voice of the sample ----------
     home is always the sample as it is; a change may stay for the rest of the scene (the drift of Divine Riff); the last bar of a phrase runs into the next one */
  W.riff = function (src, bars, o) { // src: notes of the voice over `unit` bars. o: {unit, phrase, gait, rr, set, cap, from, last}. Gives [{bar, notes, home}]
    const { unit, phrase, rr } = o, all = stacks(src), chord = all.filter((g) => g.under.length).length > all.length * 0.4, kind = chord ? 'chord' : 'line', pool = MOVES[o.gait][kind], H = hand({ notes: all.length ? all : [{ t: 0, d: 100, p: 60, v: 60 }], BT, set: o.set }, rr), copy = (gs) => gs.map((g) => Object.assign({}, g)), own = [...Array(unit).keys()].map((q) => all.filter((g) => g.t >= q * BT - 20 && g.t < (q + 1) * BT - 20).map((g) => Object.assign({}, g, { t: g.t - q * BT }))), pick = (a) => a[Math.floor(rr() * a.length)], sig = (gs) => gs.map((g) => Math.round(g.t / 40) + ':' + g.p + ':' + Math.round(g.v / 8)).join();
    let cur = own.map(copy), last = ''; const out = [], phrases = Math.ceil(bars / phrase); const change = (gs, avoid) => { const was = sig(gs); for (let k = 0; k < 8; k++) { const m = pick(pool.filter((q) => q !== avoid)), r = H.T[m](copy(gs).sort((a, z) => a.t - z.t)).filter((g) => g.t >= -20 && g.t < BT - 20).sort((a, z) => a.t - z.t); if (r.length && sig(r) !== was) { last = m; return r; } } return gs; };
    // the way into the next phrase: towards its first note, or up through the notes of the sample itself, or a stutter. Never the same way twice in a row
    let way = ''; const into = (gs, next) => { const w = pick(['walk', 'walk', 'climb', 'fill', 'stutter', 'turn'].filter((q) => q !== way)); way = w; if (w === 'fill') return H.T.fill(gs); if (w === 'stutter') return H.T.ratchet(gs); const lastV = (gs[gs.length - 1] || { v: 80 }).v, n = 2 + Math.floor(rr() * 3), t0 = BT - n * S16, head = gs.filter((g) => g.t < t0 - 20), tail = []; if (w === 'walk') { const to = (next[0] || gs[0]).p, dir = rr() < 0.5 ? 1 : -1; for (let i = 0; i < n; i++) tail.push(H.step(to, dir * (n - i))); } else { const own2 = [...new Set(gs.map((g) => g.p))].sort((a, z) => (w === 'climb' ? a - z : z - a)); for (let i = 0; i < n; i++) tail.push(own2.length > 1 ? own2[i % own2.length] + (i >= own2.length ? (w === 'climb' ? 12 : -12) : 0) : H.step(gs[0].p, w === 'climb' ? i + 1 : -(i + 1))); } return head.concat(tail.map((q, i) => ({ t: t0 + i * S16, d: S16 - 12, p: H.keep(q), v: clamp(Math.round(lastV * (0.74 + 0.08 * i)), 30, 116) }))); };
    /* two or three notes that never change are no riff: a short line walks along with the chords, the way a singer repeats a phrase one step lower */
    const thin = kind === 'line' && !o.row && (all.length / unit <= 3.4 && all.length <= 8 || new Set(all.map((g) => g.p)).size <= 2), along = (gs, b) => { let d = o.shift ? o.shift(b) : 0; if (!d) d = [0, -1, -2, 1, -1, 2, -2, -3][(b * 5 + phrases) % 8]; if (!d) return change(gs, last); const r = gs.map((g) => Object.assign({}, g, { p: H.keep(H.step(g.p, d)) })); return rr() < 0.4 ? H.T[pick(['add', 'shift', 'add'])](r) : r; };
    // and it answers itself in the empty half of the bar: a small question becomes a melody
    const reply = (gs, b) => { const span = gs[gs.length - 1].t - gs[0].t, at = [960, 720, 840, 1080].filter((q) => gs[0].t + q > gs[gs.length - 1].t + 200 && gs[0].t + q + span < BT - 60); if (!at.length) return along(gs, b); const q = pick(at), d = pick([1, 2, -1, -2, 3, -3, 4]), two = gs.map((g, i) => Object.assign({}, g, { t: g.t + q, p: H.keep(H.step(g.p, i === gs.length - 1 && rr() < 0.5 ? d + (d > 0 ? -1 : 1) || d : d)), v: Math.round(g.v * 0.86), under: [] })); gs.forEach((g) => { g.d = Math.min(g.d, gs[0].t + q - g.t - 20); }); if (rr() < 0.45 && two.length < 4) { const l = two[two.length - 1], t = l.t + pick([120, 240, 240]); if (t < BT - 100) two.push(Object.assign({}, l, { t, p: H.keep(H.step(l.p, d > 0 ? -1 : 1)), v: Math.round(l.v * 0.9) })); } const first = rr() < 0.5 ? along(gs, b) : gs; return first.filter((g) => g.t < gs[0].t + q - 40).concat(two); };
    /* ...and four bars become one sentence: the question, the same one step on, the answer, and back. It is remembered: the second time a bar of it changes, a higher sentence comes in between, and in the finale you know it again.
       (Dec 26 2026, about a track in which two notes came back 48 times the same: "vooral de sample melody volledig not done".) */
    const memo = o.memo || {}, age = memo.age || 0, sentence = (b0, up) => [0, 1, 2, 3].map((k) => { const q = mod(b0 + k, unit); let g = copy(own[q].length ? own[q] : own.find((x) => x.length) || []); if (!g.length) return g; if (up) g = g.map((n) => Object.assign(n, { p: H.keep(H.step(n.p, up)) })); return k === 0 ? (up ? reply(g, b0) : g) : k === 1 ? along(g, b0 + 1) : k === 2 ? reply(g, b0 + 2) : up ? along(g, b0 + 3) : rr() < 0.5 ? reply(g, b0 + 3) : along(g, b0 + 3); }), told = (j, k, b, end) => { const literal = !age && (!j || j === 1 && phrases > 2 && k < 2); let gs; if (literal) gs = copy(own[mod(b, unit)]); else { const high = (j + (age % 2)) % 4 === 2; if (high) memo.B = memo.B || sentence(b - k, pick([2, 3, 4])); else memo.A = memo.A || sentence(b - k, 0); const S = high ? memo.B : memo.A; if (k === 0 && j > 1 && rr() < 0.6) { const w = 1 + Math.floor(rr() * 3), g0 = copy(own[mod(b + w, unit)].length ? own[mod(b + w, unit)] : own.find((x) => x.length)); S[w] = rr() < 0.65 ? reply(g0, b + w) : along(g0, b + w); } gs = copy(S[k % 4]); } if (end && gs.length && (!literal || rr() < 0.6)) gs = into(gs, own[0].length ? own[0] : gs); return gs; };
    const ROW = o.row || thin && { wander: ['h', 'h', 's', 'l'], skip: ['h', 's', 'e', 'l'], run: ['h', 'e', 's', 'l'] }[o.gait] || { wander: ['h', 'h', 'm', 'l'], skip: ['h', 'm', 'h', 'l'], run: ['h', 'm', 'h', 'l'] }[o.gait], FAR = thin ? { wander: ['h', 'e', 's', 'l'], skip: ['e', 's', 'e', 'l'], run: ['e', 's', 'e', 'l'] }[o.gait] : { wander: ['h', 'm', 'h', 'l'], skip: ['h', 'm', 'm', 'l'], run: ['m', 'h', 'm', 'l'] }[o.gait];
    for (let j = 0; j < phrases; j++) { if (j && j % 2 === 0 && rr() < 0.55) { const q = Math.floor(rr() * unit); if (cur[q].length) cur[q] = change(cur[q], 'double'); } const calm = !j && !o.hot, row2 = !o.row && j % 2 && !(o.settle && j === phrases - 1) ? FAR : ROW;
      for (let k = 0; k < phrase && j * phrase + k < bars; k++) { const b = j * phrase + k, q = mod(b, unit), end = k === phrase - 1 || b === bars - 1, base = cur[q]; let gs = base, what = end ? 'l' : row2[k % 4]; if (calm && what === 'm' && (k < 2 || o.gait === 'wander')) what = 'h'; if (calm && k === 2 && o.gait === 'run') what = 'm'; if (calm && what === 'l' && !o.lead && o.gait === 'wander' && rr() < 0.5) what = 'h';
        if (thin) { gs = told(j, k, b, end); what = ''; } if (what === 'e') gs = base.length ? reply(copy(base), b) : base; else if (what === 's') gs = base.length ? along(copy(base), b) : base; else if (what === 'm') gs = base.length ? change(copy(base), last) : unit > 1 && o.gait !== 'wander' && rr() < 0.4 ? H.T.sparse(copy(own[mod(q - 1, unit)])).map((g) => Object.assign(g, { v: Math.round(g.v * 0.78), under: [] })) : base; else if (what === 'l' && base.length) { gs = kind === 'chord' ? H.T.ratchet(copy(base)) : rr() < 0.8 ? into(copy(base), cur[mod(q + 1, unit)]) : change(copy(base), last); }
        gs = gs.slice().sort((a, z) => a.t - z.t); if (o.gap) gs = gs.filter((g, i) => !i || g.t - gs[i - 1].t >= o.gap || own[q].some((y) => y.t === g.t)); if (gs.length > o.cap) { const weak = gs.slice(1).sort((a, z) => a.v - z.v).slice(0, gs.length - o.cap); gs = gs.filter((g) => !weak.includes(g)); }
        const home = sig(gs) === sig(own[q]); if (!home) gs = gs.map((g, i) => { const nx = gs[i + 1]; return Object.assign({}, g, { d: Math.max(40, Math.min(g.d, nx && !own[q].some((y) => y.t === g.t && y.d > nx.t - g.t + 60 && chord) ? nx.t - g.t - 6 : BT * 2 - g.t)) }); }); out.push({ bar: b, home, notes: spread(gs).map((n) => Object.assign(n, { t: n.t + b * BT })), own: spread(own[q]) }); } }
    memo.age = age + 1; return out; };

  /* ---------- the ear: is this worth a solo? ----------
     what makes a line stand out: more than one place on the neck, leaps that turn back, notes beside the beat, long against short, loud against ghost, and a second bar that is not the first */
  W.star = function (xs, bars, beat) { const ns = xs.slice().sort((a, z) => a.t - z.t), N = ns.length / Math.max(1, bars); if (ns.length < 4) return -9; const at = (n) => mod(Math.round(n.t / S16), 16), dev = (q) => { const m = sum(q) / q.length; return Math.sqrt(sum(q.map((v) => (v - m) * (v - m))) / q.length); }, off = ns.filter((n) => at(n) % 4).length / ns.length, half = (b) => ns.filter((n) => Math.floor((n.t + 20) / BT) === b).map((n) => at(n) + ':' + (beat ? n.lane : n.p)).join(), same = bars > 1 && half(Math.floor((ns[0].t + 20) / BT)) === half(Math.floor((ns[0].t + 20) / BT) + 1) ? 1 : 0;
    if (beat) { const kick = ns.filter((n) => n.lane < 2), ghosts = ns.filter((n) => (n.lane === 2 || n.lane === 3) && n.v < 62).length / bars, lanes = new Set(ns.map((n) => n.lane)).size; return 0.16 * lanes + 1.1 * (kick.length ? kick.filter((n) => at(n) % 4).length / kick.length : 0) + 0.16 * Math.min(4, ghosts) + 0.012 * dev(ns.map((n) => n.v)) - Math.abs(Math.log2(N / 14)) * 0.3 - 0.4 * same; }
    const line = []; ns.forEach((n) => { const l = line[line.length - 1]; if (l && n.t - l.t < 34) { if (n.p > l.p) line[line.length - 1] = n; } else line.push(n); }); if (line.length < 3) return -9; const ps = line.map((n) => n.p), range = Math.max(...ps) - Math.min(...ps); let turns = 0, leaps = 0; for (let i = 1; i < ps.length; i++) { if (Math.abs(ps[i] - ps[i - 1]) >= 5) leaps++; if (i > 1 && (ps[i] - ps[i - 1]) * (ps[i - 1] - ps[i - 2]) < 0) turns++; } const ds = line.map((n) => n.d), M = line.length / bars;
    return 0.17 * Math.min(6, new Set(ps).size) + 0.035 * Math.min(16, range) + 0.7 * off + (Math.max(...ds) >= 460 && Math.min(...ds) <= 200 ? 0.35 : 0) + 0.018 * Math.min(22, dev(line.map((n) => n.v))) + 0.11 * Math.min(4, turns) + 0.07 * Math.min(4, leaps) - Math.abs(Math.log2(M / 4.5)) * 0.4 - 0.45 * same - (ns.length > line.length * 1.6 ? 0.5 : 0); };

  /* ---------- the way: where the sample stands on one chord, the bass walks to other chords that hold the same notes ---------- */
  W.way = function (E, key, home, notes, scenes, L, rr) { const sc = E.scalePcs(key); if (sc.length !== 7) return null; const w = Array(12).fill(0); notes.forEach((n) => { w[mod(n.p, 12)] += Math.min(n.d, BT); }); const tot = sum(w); if (!tot) return null; const fit = (r) => { const i = sc.indexOf(r), th = mod(sc[(i + 2) % 7] - r, 12), fi = mod(sc[(i + 4) % 7] - r, 12), se = mod(sc[(i + 6) % 7] - r, 12); if (fi !== 7) return -9; const val = (iv) => (iv === 0 || iv === 7 || iv === th ? 1 : iv === se ? 0.7 : iv === 2 ? 0.55 : iv === 9 ? 0.3 : iv === 5 ? (th === 3 ? 0.2 : -0.7) : iv === 1 ? -2.4 : iv === 6 ? -0.9 : -0.6); return sum(w.map((x, pc) => (x / tot) * val(mod(pc - r, 12)))); };
    const cand = sc.filter((r) => r !== home.root).map((r) => [fit(r) + 0.12 * rr(), r]).filter(([f]) => f >= 0.22).sort((a, z) => z[0] - a[0]).slice(0, 4); if (!cand.length) return null; const mk = (r) => ({ root: r, q: mod(sc[(sc.indexOf(r) + 2) % 7] - r, 12) === 3 ? 'm' : 'M', deg: sc.indexOf(r) }), A = mk(cand[0][1]), B = mk(cand[Math.min(cand.length - 1, 1 + (rr() < 0.4 ? 1 : 0))][1]), C = mk(cand[cand.length - 1][1]), h = home, topRow = rr() < 0.5 ? [A, B, h, h] : rr() < 0.5 ? [A, h, B, h] : [h, A, B, h]; let loops = 0;
    return scenes.map((x, i) => { const row = x.scene === 'loop' ? (x.big ? [h, h, A, B] : loops++ ? [h, A, h, B] : [h, h, h, A]) : x.scene === 'top' ? topRow : x.scene === 'tease' && i ? [A, A, B, C] : x.scene === 'out' ? [h, A, h, h] : null; return row && [...Array(L).keys()].map((b) => Object.assign({}, row[b % 4])); }); };

  /* ---------- the pad: a colour behind the band, not a wall ----------
     (Dec 26 2026: "een beetje to much". It played 64 of 72 bars, four notes, struck again every bar.) It holds instead of striking again, comes and goes per phrase, takes the two or three notes that tell the chord, and rests while somebody runs. */
  W.pad = function (notes, scenes, o) { // o: {phrase, rr, chord(t) → root, alone(b), busy(b), keep(scene), plan(scene, j, n) → voices or 0, breath}
    const out = notes.filter((n) => o.keep(o.sceneAt(n.t))); for (const x of scenes) { if (o.keep(x)) continue; const n = Math.ceil(x.bars / o.phrase), mine = notes.filter((m) => m.t >= x.b * BT - 30 && m.t < (x.b + x.bars) * BT - 30); if (!mine.length) continue; const tied = {}; mine.sort((a, z) => a.t - z.t).forEach((m) => { const l = tied[m.p] = tied[m.p] || [], y = l[l.length - 1]; if (y && m.t - (y.t + y.d) < 720) y.d = Math.max(y.d, m.t + m.d - y.t); else l.push(Object.assign({}, m)); }); const long = [].concat(...Object.values(tied)), lift = {};
      for (let j = 0; j < n; j++) { const b0 = x.b + j * o.phrase, b1 = Math.min(x.b + x.bars, b0 + o.phrase); let v = o.plan(x, j, n), late = 0; const lonely = [...Array(b1 - b0).keys()].filter((k) => o.alone(b0 + k)); if (!v && lonely.length > (b1 - b0) / 3) v = 3; else if (v && !lonely.length) { if ([...Array(b1 - b0).keys()].filter((k) => o.busy(b0 + k)).length > (b1 - b0) / 2) v = Math.max(1, v - 1); if (j && o.rr() < 0.4 && b1 - b0 >= 4) late = 2; } if (!v) continue; const a = (b0 + late) * BT, z = b1 * BT - (o.rr() < 0.6 && !lonely.length ? 480 : 30), taste = Array(12).fill(0).map(() => 1.5 * o.rr()), inn = long.filter((m) => m.t < z - 400 && m.t + m.d > a + 400);
        const worth = (m) => { const iv = mod(m.p - o.root(Math.max(m.t, a) + 60), 12); return (iv === 3 || iv === 4 ? 3 : iv === 10 || iv === 11 ? 2.7 : iv === 2 || iv === 9 || iv === 5 ? 1.8 : iv === 7 ? 1.4 : iv === 0 ? 0.7 : 0.4) + taste[mod(m.p, 12)]; };
        inn.forEach((m) => { const s = Math.max(m.t, a), e = Math.min(m.t + m.d, z), mates = inn.filter((q) => q !== m && q.t < s + 200 && q.t + q.d > s + 200 && Math.max(q.t, a) <= s + 200); if (mates.filter((q) => worth(q) > worth(m) || worth(q) === worth(m) && q.p > m.p).length >= v) return; if (e - s < 300) return; lift[m.p] = (lift[m.p] || 0) + 1; out.push({ t: s + (s === a ? 6 * (lift[m.p] % 3) : 0), d: e - s, p: m.p, v: clamp(Math.round(m.v * (j ? 0.94 + 0.03 * Math.min(4, j) : 0.88)), 16, 100) }); }); } }
    return out.sort((a, z) => a.t - z.t); };

  /* ---------- the tune of the finale grows out of the sample too: slower, higher, turned round or later. One seed, one tree ---------- */
  W.grow = function (voices, unit, o) { const { rr } = o, lines = voices.map((xs) => stacks(xs)).filter((g) => g.length >= 2); if (!lines.length) return null; const all = [], put = (gs, how) => { const ns = gs.filter((n) => n.t >= 0 && n.t < 2 * BT - 60).sort((a, z) => a.t - z.t); if (ns.length < 3) return; const used = ns.length > 9 ? ns.filter((n, i) => i % 2 === 0 || n.d >= 300) : ns; used.forEach((n, i) => { const nx = used[i + 1]; n.d = Math.max(90, Math.min(n.d, (nx ? nx.t : 2 * BT) - n.t - 10)); n.v = clamp(Math.round(66 + n.v * 0.26), 60, 98); delete n.under; }); all.push([W.star(used, 2) + 0.35 * rr() + (how === 'late' ? -0.25 : 0), used]); };
    for (const g of lines) { const own = g.map((n) => n.p).sort((a, z) => a - z), med = own[own.length >> 1], oct = [12, -12, 24, 0].map((q) => [Math.abs(med + q - 74) + (Math.abs(q) < 12 ? 9 : 0), q]).sort((a, z) => a[0] - z[0])[0][1], one = g.filter((n) => n.t < BT), two = g.filter((n) => n.t < 2 * BT), cp = (xs, f) => xs.map((n, i) => Object.assign({}, n, { p: n.p + oct }, f(n, i))); put(cp(one, (n) => ({ t: n.t * 2, d: n.d * 1.9 })), 'slow'); const ps = two.map((n) => n.p + oct).reverse(); if (unit > 1) put(cp(two, (n, i) => ({ p: ps[i] })), 'back'); const p1 = one.map((n) => n.p + oct).reverse(); put(cp(one, (n, i) => ({ t: n.t * 2, d: n.d * 1.9, p: p1[i] })), 'back'); const sh = [360, 480, 720][Math.floor(rr() * 3)]; put(cp(two, (n) => ({ t: n.t + sh })), 'late'); put(cp(one, (n) => ({ t: Math.round(n.t * 1.5 / S16) * S16, d: n.d * 1.4 })).concat(cp(one.slice(-1), () => ({ t: 1680 + 480, d: 900 }))), 'wide'); }
    return all.length ? all.sort((a, z) => z[0] - a[0])[0][1] : null; };

  /* ---------- the stage: the machine hears what every part does, also in the rest of the record, and makes room for it ----------
     (Dec 26 2026: the bass of the record was the star of a wonderful solo and nobody could hear it.) No good line, no solo. */
  /* every part has its own measure: 0 is an ordinary bar for that part, 1 is the best moment of an ordinary record */
  const USUAL = { bass: [2.29, 3.2], melody: [1.79, 3.05], answer: [1.57, 2.2], beat: [1.41, 2.45] }, rare = W.rare = (p, sc) => (sc < -5 ? -9 : (sc - USUAL[p][0]) / (USUAL[p][1] - USUAL[p][0])); W.stage = function (T, c) {
    const { rec, f, semis, off, seed, scenes, PH, bars, wolf, lead, seat, ringOf, keySet, bpm, sceneAt, U } = c, rr = c.rng(c.hash(seed, 'stage')), marks = [], NAME = { bass: 'the bass', melody: 'the melody', answer: 'the answer', beat: 'the drums', chords: 'the chords' }, lines = c.only ? [] : ['bass', 'melody', 'answer'], inn = (k, a, z) => T[k].filter((n) => n.t >= a - 20 && n.t < z - 20), med = (xs) => xs.map((n) => n.v).sort((a, z) => a - z)[xs.length >> 1] || 80;
    const room = (a, z, star) => { const p = star.slice(2), low = p === 'bass', hits = inn(star, a, z), near = (n) => hits.some((m) => n.t < m.t + Math.min(m.d, 400) + 60 && n.t + Math.min(n.d, 400) > m.t - 60); for (const k in T) { if (k === star || /beat/.test(k)) continue; const same = low && /bass/.test(k), q = k.slice(2); T[k] = T[k].map((n) => (n.t < a - 20 && n.t + n.d > a + 60 && (same || q !== 'pad') ? Object.assign({}, n, { d: Math.max(40, a - n.t) }) : n)).filter((n) => !(n.t >= a - 20 && n.t < z - 20) || !(same || (q === 'melody' || q === 'answer') && near(n) || k === 'n_melody')).map((n) => (n.t >= a - 20 && n.t < z - 20 && q !== 'bass' ? Object.assign({}, n, { v: Math.max(14, Math.round(n.v * 0.72)) }) : n)); }
      for (const k of ['n_beat', 's_beat']) T[k] = T[k].filter((n) => !(n.lane === 7 && n.t > a + 60 && n.t < z - 20)).map((n) => (n.t >= a - 20 && n.t < z - 20 ? Object.assign({}, n, { v: Math.max(14, Math.round(n.v * 0.88)) }) : n)); const up = clamp(97 / med(hits), 1, 1.6); T[star] = T[star].map((n) => (n.t >= a - 20 && n.t < z - 20 ? Object.assign({}, n, { v: clamp(Math.round(n.v * up), 30, 120) }) : n)); };
    // the record opens: who is the star there? The others step back
    for (const x of scenes.filter((q) => q.scene === 'open')) { const a = x.b * BT, z = a + x.bars * BT, best = lines.map((p) => { const xs = inn('s_' + p, a, z).map((n) => Object.assign({}, n, { t: n.t - a })), w = []; for (let b = 0; b + 2 <= x.bars; b += 2) w.push(Math.max(-1, W.star(xs.filter((n) => n.t >= b * BT - 20 && n.t < (b + 2) * BT - 20).map((n) => Object.assign({}, n, { t: n.t - b * BT })), 2))); w.sort((p1, q1) => q1 - p1); return [w.length ? rare(p, sum(w.slice(0, Math.ceil(w.length / 2))) / Math.ceil(w.length / 2)) : -9, 's_' + p]; }).sort((p, q) => q[0] - p[0])[0]; if (!best || best[0] < 0.24) continue; room(a, z, best[1]); T.s_pad = T.s_pad.filter((n) => !(n.t >= a - 20 && n.t < z - 20) || n.t >= a + (z - a) * 0.6); marks.push({ t: a + 1, text: 'Solo: ' + NAME[best[1].slice(2)], key: best[1], sc: best[0], open: 1, bars: x.bars }); }
    // the best two bars of the whole record, near the sample first: it is all one piece of music
    const cand = [], len = Math.round(2 * BT / f), home = Math.min(...c.st.map.map((m) => m.from)), upAt = (t) => (rec.up && rec.up.length ? rec.up[clamp(Math.floor(t / rec.BT + 0.5), 0, rec.bars - 1)] || 0 : 0); if (rec.BT === BT) for (const p of lines.concat('beat')) { if (off[p] || !rec.parts[p] || !rec.parts[p].length) continue; for (let s0 = 0; s0 + len <= rec.bars * BT; s0 += BT) { if (upAt(s0) !== upAt(home) || upAt(s0 + len - BT) !== upAt(home)) continue; const ns = rec.parts[p].filter((n) => n.t >= s0 - 20 && n.t < s0 + len - 20).map((n) => (p === 'beat' ? { t: Math.max(0, Math.round((n.t - s0) * f)), d: 60, lane: n.lane, v: n.v } : { t: Math.max(0, Math.round((n.t - s0) * f)), d: Math.max(40, Math.round(n.d * f)), p: n.p + semis, v: n.v })); const sc = rare(p, W.star(ns, 2, p === 'beat')) + 0.3 * Math.exp(-Math.abs(s0 - home) / (6 * BT)); if (sc >= 0.85) cand.push({ p, sc, ns, s0 }); } }
    cand.sort((a, z) => z.sc - a.sc); const tried = {}, pool = cand.filter((q) => (tried[q.p] = (tried[q.p] || 0) + 1) <= 3); if (!pool.length) return marks;
    // where a solo fits: once somebody is at home in the track, and in the finale. Never twice close to each other
    const spots = []; let seen = 0; for (const x of scenes) { const n = Math.floor(x.bars / PH); for (let j = 0; j < n; j++) { const b = x.b + j * PH; if (x.scene === 'loop' && (seen ? j > 0 : j > 1) || x.scene === 'top' && j > 0 && j < n - (n > 3 ? 1 : 0)) { if (wolf && (wolf.b === b || wolf.z > b * BT && wolf.a < (b + 1) * BT)) continue; spots.push({ b, top: x.scene === 'top', x }); } } if (x.scene === 'loop') seen++; }
    let lastB = -99, lastP = marks.length ? marks[0].key.slice(2) : ''; const want = [spots.filter((q) => !q.top), spots.filter((q) => q.top)]; for (const group of want) { const free = group.filter((q) => q.b - lastB >= 3 * PH && !marks.some((m) => Math.abs(m.t / BT - q.b) < 8)); if (!free.length) continue; const spot = free[Math.floor(rr() * free.length)], order = pool.map((q) => [q.sc + (q.p !== lastP ? 0.35 : 0) - (q.p === 'beat' && !c.only ? marks.some((m) => m.key === 's_beat') ? 9 : 0.2 : 0) + 0.6 * rr(), q]).sort((a, z) => z[0] - a[0]).map((q) => q[1]); if (rr() > clamp(0.3 + 0.45 * (order[0].sc - 0.85) * 2, 0.2, 0.85) + (group === want[1] && !marks.length ? 0.25 : 0)) continue; let done = false;
      for (const s of order.slice(0, 4)) { if (done) break; const a = spot.b * BT, z = a + PH * BT, star = 's_' + s.p, keepT = {}; for (const k in T) keepT[k] = T[k].map((n) => Object.assign({}, n));
        if (s.p === 'beat') { // the drums alone, with one chord under it: the oldest trick of the record bag
          const nb = Math.min(PH, 4), zz = a + nb * BT; for (const k in T) { if (/beat/.test(k)) { T[k] = T[k].filter((n) => !(n.t >= a - 20 && n.t < zz - 20)); continue; } T[k] = T[k].map((n) => (n.t < a - 20 && n.t + n.d > a + 60 ? Object.assign({}, n, { d: Math.max(40, a - n.t) }) : n)).filter((n) => !(n.t >= a + 60 && n.t < zz - (/bass/.test(k) ? 400 : 20))); } for (let b = 0; b < nb; b++) s.ns.filter((n) => Math.floor((n.t + 20) / BT) === b % 2).forEach((n) => { const t = n.t + (b - b % 2) * BT; if (b === nb - 1 && t >= (nb - 1) * BT + 1410) return; T.s_beat.push(Object.assign({}, n, { t: a + t, v: clamp(Math.round(n.v * 1.05), 14, 122) })); }); [0, 120, 240, 360].forEach((q, j) => T.s_beat.push({ t: zz - 480 + q, d: 60, lane: 2, v: 52 + 17 * j })); done = true; marks.push({ t: a + 1, text: 'Solo: the drums', key: star, sc: s.sc, bars: nb }); }
        else { const own = new Set([star]); T[star] = T[star].filter((n) => !(n.t >= a - 20 && n.t < z - 20)).map((n) => (n.t < a && n.t + n.d > a ? Object.assign({}, n, { d: Math.max(40, a - n.t - 6) }) : n)); const ys = W.riff(s.ns, PH, { unit: 2, phrase: PH, gait: 'skip', row: ['h', 'h', 'm', 'l'], rr, set: keySet, cap: 12, gap: bpm >= 112 ? 110 : 0, hot: 1, lead: 1 }), notes = [].concat(...ys.map((y) => y.notes)).filter((n) => n.t < PH * BT - 20).map((n) => ({ t: a + n.t, d: Math.min(n.d, z - a - n.t), p: n.p, v: n.v })); T[star].push(...notes); void own; room(a, z, star); const ring = ringOf(Object.keys(T).filter((k) => k !== star && !/beat/.test(k)).map((k) => T[k]), 0); let moved = 0, strong = 0; T[star] = T[star].map((n) => { if (n.t < a - 20 || n.t >= z - 20) return n; const q = seat(n, ring); if (n.d >= 170) { strong++; if (q !== n.p) moved++; } return q === n.p ? n : Object.assign({}, n, { p: q }); }); if (strong && moved / strong > 0.5) { for (const k in T) T[k] = keepT[k]; continue; } done = true; marks.push({ t: a + 1, text: 'Solo: ' + NAME[s.p], key: star, sc: s.sc, bars: PH }); }
        lastB = spot.b; lastP = s.p; for (const k in T) T[k].sort((p, q) => p.t - q.t); } }
    return marks; };

  /* ---------- nobody stops to look: where the groove would stand still, the neighbours show how it goes on ---------- */
  W.keepWalking = function (T, scenes, wolf, bars) { const on = new Set(); for (const k of ['n_beat', 's_beat', 'n_bass', 's_bass']) T[k].forEach((n) => on.add(Math.round(n.t / S16))); let mended = 0; const lastX = scenes[scenes.length - 1]; for (const x of scenes) { if (x.b === 0) continue; const a = x.b * 16, z = (x === lastX ? Math.max(x.b, bars - 2) : x.b + x.bars) * 16; let run = 0; for (let q = a; q <= z; q++) { if (q < z && !on.has(q)) { run++; continue; } if (run >= 5) { const s = (q - run) * S16, e = q * S16; for (const d of [-1, 1, -2, 2, -4, 4]) { const b = Math.floor((s + 10) / BT) + d; if (b < x.b || b >= x.b + x.bars) continue; const src = T.n_beat.filter((n) => n.t >= s + d * BT - 20 && n.t < e + d * BT - 40); if (src.length < 2) continue; src.forEach((n) => { const t = n.t - d * BT; T.n_beat.push(Object.assign({}, n, { t, v: Math.max(14, Math.round(n.v * 0.92)) })); on.add(Math.round(t / S16)); }); mended++; break; } } run = 0; } } T.n_beat.sort((a, z) => a.t - z.t); return mended; };

  /* ---------- the wolf: one time, in the middle of a run ---------- */
  W.prowl = function (T, w, o) { const { a, z } = w, long = z - a >= BT, start = a + (long ? 240 : 120); for (const k in T) T[k] = T[k].filter((n) => !(n.t >= a - 30 && n.t < z - 30)).map((n) => (n.t < a && n.t + (n.lane != null ? 0 : n.d) > a - 8 ? Object.assign({}, n, { d: Math.max(30, a - 8 - n.t) }) : n)); const low = (p) => { let q = p; while (q > 45) q -= 12; while (q < 28) q += 12; return q; }, gs = o.line ? stacks(o.line).slice(0, 6) : [];
    let kind = w.kind; const slow = !gs.length && o.beat ? o.beat.filter((n) => n.lane < 4 && n.v > 58 && n.t < BT) : []; if (!gs.length && kind === 'granny' && slow.length > 1) { /* a beat in grandmother's clothes: half as fast */ kind = 'slow drums'; slow.forEach((n) => { const t = a + (long ? 0 : 120) + (n.t - slow[0].t) * 2; if (t < z - 130 && t > a + 60) T.n_beat.push({ t, d: 60, lane: n.lane, v: clamp(Math.round(n.v * 0.92), 40, 116) }); }); } else if (!gs.length && kind === 'eyes') kind = 'nothing'; else if (!o.bass && kind !== 'eyes' || !gs.length) kind = 'heart';
    if (kind === 'slow drums' || kind === 'nothing') { /* silence says it */ } else if (kind === 'granny') { /* the sample itself, half as fast and far too low */ const t0 = gs[0].t; let v = 104; gs.forEach((g, i) => { const t = start + (g.t - t0) * 2, nx = gs[i + 1], d = Math.min(g.d * 2, (nx ? (nx.t - g.t) * 2 : BT) - 20, z - 90 - t); if (t > z - 330 || d < 60) return; T.n_bass.push({ t, d, p: low(g.p), v }); v = Math.max(74, v - 7); }); } else if (kind === 'howl') { let p = low(o.root + 36), q = p; for (let k = 0; k < 2; k++) { q--; while (!o.keySet.has(mod(q, 12))) q--; } T.n_bass.push({ t: start, d: Math.max(200, z - start - 520), p: low(q), v: 108 }, { t: z - 420, d: 330, p, v: 66 }); } else if (kind === 'eyes') { const top = gs.slice().sort((x, y) => y.p - x.p).slice(0, 2); top.forEach((g, i) => T.n_melody.push({ t: start + i * (long ? 720 : 360), d: long ? 640 : 300, p: g.p + (g.p < 72 ? 12 : 0), v: 46 - 8 * i })); } else { [0, 200].concat(long ? [840, 1040] : []).forEach((q, i) => { if (start + q < z - 200) T.n_beat.push({ t: start + q, d: 60, lane: 0, v: (i % 2 ? 44 : 62) + 4 * i }); }); }
    // and then she runs: everybody at once, on the one
    const one = (n) => { const m = T.n_beat.find((q) => q.lane === n.lane && Math.abs(q.t - z) < 60); if (m) m.v = Math.max(m.v, n.v); else T.n_beat.push(n); }; one({ t: z, d: 60, lane: 0, v: 118 }); one({ t: z, d: 60, lane: 7, v: 100 }); if (o.bass && !T.n_bass.concat(T.s_bass).some((n) => Math.abs(n.t - z) < 60)) T.n_bass.push({ t: z, d: 420, p: low(o.root + 36), v: 106 }); w.did = kind; for (const k in T) T[k].sort((p, q) => p.t - q.t); };

  if (typeof module !== 'undefined' && module.exports) module.exports = W; else root.DigWalk = W;
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Resample, the band that listens. (Dec 26 2026.)
   His words that day: "haperig, niet soepel, not into the pocket"; "gewoon nog steeds droog dezelfde noot"; and when everything was made to change all the time: "flinke zooitje, erger dan het was".
   What the tracks he approved have in common, measured: the bass lies on its root, the kick keeps its place, somebody sings a little more than half of the time and then rests, and what was good comes back as it was. So: one groove for the whole track, taken from the sample. One tune, only where the sample has none. And room. No AI. */
(function (root) {
  'use strict';
  const BT = 1920, S16 = 120, mod = (a, n) => ((a % n) + n) % n, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), B = {}, LINES = ['s_melody', 's_answer', 'n_melody'], CLUB = new Set(['house', 'techno', 'acid', 'dnb', 'trance', 'eurodance', 'dubtechno']), SPARSE = new Set(['techno', 'acid', 'house', 'dnb', 'ambient']);
  const mono = B.mono = (xs) => { const out = []; for (const n of xs.slice().sort((a, z) => a.t - z.t || z.p - a.p)) if (!out.length || n.t - out[out.length - 1].t >= 30) out.push(n); return out; }, inn = (xs, a, z) => xs.filter((n) => n.t >= a - 30 && n.t < z - 30), slot = (n, b) => Math.round((n.t - b * BT) / S16), med = (xs) => { const q = xs.slice().sort((a, z) => a - z); return q.length ? q[q.length >> 1] : 0; }, record = (x) => x.scene === 'open' && !x.tiny; // the real record is left alone; a record that is only the sample itself is a loop
  /* measured on the records of the Studio he approved, per genre: how many of the sixteen places in a bar hold a note, how many bars one voice goes on without a rest, how many kicks */
  const APPROVED = B.APPROVED = { triphop: [4.6, 10, 2.4], hiphop: [6, 20, 2.5], chillout: [5.6, 24, 2], funk: [8.4, 25, 5], blues: [6.2, 12, 3.6], pop: [9, 48, 5], rock: [8, 21, 4.4], house: [6.6, 16, 4], techno: [7.8, 56, 4], acid: [9.5, 32, 4], dnb: [5.8, 16, 2.6], breakbeat: [7.5, 31, 4], dub: [5.2, 16, 4], songwriter: [6.4, 16, 3.5], newwave: [9, 16, 4], trance: [12, 68, 5], eurodance: [8.7, 36, 4.6], other: [7, 24, 4] };
  const kinds = (ns) => { const c = {}; ns.forEach((n) => { c[mod(n.p, 12)] = (c[mod(n.p, 12)] || 0) + 1; }); return { n: Object.keys(c).length, top: Math.max(0, ...Object.values(c)) / Math.max(1, ns.length) }; };

  /* ---------- the groove: what the sample does with its kick and its bass is what the whole track does ---------- */
  B.groove = function (T, c, m) { if (CLUB.has(c.genre) || c.genre === 'blues' || c.genre === 'jazz' || c.genre === 'reggae') return ''; const { wolf } = c, S = m.sample, unit = Math.min(2, Math.max(1, m.unit || 1)), skip = (b) => wolf && (b + 1) * BT > wolf.a - BT && b * BT < wolf.z || b % 8 === 7, bar = (xs, b) => inn(xs || [], b * BT, (b + 1) * BT), r = c.rng(c.hash(c.seed, 'groove'));
    const kicks = [...Array(unit).keys()].map((b) => [...new Set(bar((S.beat || []).filter((n) => n.lane < 2 && n.v > 45), b).map((n) => slot(n, b)))].filter((q) => q >= 0 && q < 16 && q !== 4 && q !== 12)).map((k, b) => { /* the strongest places, and never two right after each other: a record at double speed has far too many */ const most = Math.min(4, Math.round((APPROVED[c.genre] || APPROVED.other)[2]) + 1), w = (q) => bar((S.beat || []).filter((n) => n.lane < 2), b).filter((n) => slot(n, b) === q).reduce((a, n) => Math.max(a, n.v), 0) + (q === 0 ? 200 : 0) + (q === 7 || q === 10 || q === 8 ? 12 : 0), on = []; for (const q of k.slice().sort((x, y) => w(y) - w(x))) if (on.length < most && on.every((p) => Math.min(mod(p - q, 16), mod(q - p, 16)) > 1)) on.push(q); if (!on.includes(0)) on.unshift(0); return on.slice(0, most).sort((x, y) => x - y); }), bl = [...Array(unit).keys()].map((b) => mono(bar(S.bass, b)).filter((n) => n.d >= 58)), home = (() => { const d = {}; let s = 0; bl.forEach((l) => l.forEach((n) => { d[mod(n.p, 12)] = (d[mod(n.p, 12)] || 0) + n.d; s += n.d; })); return s ? Math.max(...Object.values(d)) / s : 0; })();
    let places = null, how = ''; if (kicks.every((k) => k.length > 1)) { places = (b) => kicks[b % unit]; how = 'kick of the sample'; } else if (bl.every((l) => l.length > 1)) { const two = bl.map((l, b) => { const q = l.filter((n) => ![0, 4, 12].includes(slot(n, b))).sort((a, z) => z.d * z.v - a.d * a.v)[0]; return q ? [0, slot(q, b)] : [0, 10]; }); places = (b) => two[b % unit]; how = 'bass of the sample'; }
    if (!places) { const cl = m.Dig.newCell(r); if (r() < 0.5) return 'its own'; places = () => cl.kick; how = 'a cell'; } if (T.n_beat.length > 15) T.n_beat = m.Dig.steadyKick(T.n_beat, places, skip);
    if (T.n_bass.length > 11) { const by = {}; T.n_bass.forEach((n) => { const b = Math.floor((n.t + 40) / BT); (by[b] = by[b] || []).push(n); }); const bs = Object.keys(by).map(Number), low = med(T.n_bass.map((n) => n.p)), v = med(T.n_bass.map((n) => n.v)), rt = (b) => mod(c.root(b * BT + 60), 12), near = (pc) => { let p = pc; while (p < low - 6) p += 12; return p; }, leave = (b) => skip(b) || by[b].length < 2;
      if (home >= 0.5 && bl.every((l) => l.length > 1 && l.length < 7)) { /* the new bassist plays the line of the sample, under the chords of the track */ const d0 = {}; bl.forEach((l) => l.forEach((n) => { d0[mod(n.p, 12)] = (d0[mod(n.p, 12)] || 0) + n.d; })); const h = +Object.keys(d0).sort((a, z) => d0[z] - d0[a])[0], ref = med([].concat(...bl).filter((n) => mod(n.p, 12) === h).map((n) => n.p)), mv = med([].concat(...bl).map((n) => n.v)), out = []; for (const b of bs) { if (leave(b)) { out.push(...by[b]); continue; } const ro = near(rt(b)); bl[b % unit].forEach((n) => { let p = ro + n.p - ref, g = 0; while (!c.keySet.has(mod(p, 12)) && g++ < 3) p--; if (p < 26) p += 12; out.push({ t: b * BT + slot(n, b % unit) * S16, d: n.d, p, v: clamp(Math.round(v * clamp(n.v / mv, 0.7, 1.2)), 34, 120) }); }); } T.n_bass = out; how += ', line of the sample'; }
      else { const p0 = places(0), at = p0.find((q) => q > 2) || 10, late = p0.find((q) => q > at + 2) || 0, cl = m.Dig.newCell(r); T.n_bass = m.Dig.layCell({ at, late, up: cl.up, low: cl.low }, { scale: c.keySet, root: rt, bars: bs, low, v, old: by, skip: leave }); }
      T.n_bass.sort((a, z) => a.t - z.t); } return how; };

  B.motif = function (T, c) { const few = SPARSE.has(c.genre), r = c.rng(c.hash(c.seed, 'motif')), bass = mono(T.n_bass.concat(T.s_bass)), bs = Array(16).fill(0); bass.forEach((n) => { bs[mod(Math.round(n.t / S16), 16)] += 1 / Math.max(1, bass.length); });
    let best = null; for (let k = 0; k < 80; k++) { const n = few ? 3 : 3 + r.int(2), at = [r.pick([0, 2, 4, 4, 3])]; while (at.length < n) { const q = at[at.length - 1] + r.pick([2, 2, 3, 4, 4, 1]); if (q > 13) break; at.push(q); } if (at.length < 3) continue; const D = [r.pick([0, 0, 2, 1])]; for (let i = 1; i < at.length; i++) { const l = i > 1 ? D[i - 1] - D[i - 2] : 0; D.push(clamp(D[i - 1] + (Math.abs(l) > 2 ? -Math.sign(l) : r.pick([1, -1, 1, -1, 2, -2, 3])), -3, 5)); } const s = new Set(D).size * 0.6 - at.filter((q) => q && bs[q] > 0.12).length * 0.4 - (at.some((q) => q % 4) ? 0 : 0.6) - Math.max(0, Math.max(...D) - Math.min(...D) - 5) + 0.6 * r(); if (!best || s > best.s) best = { s, at, D }; }
    return best; };

  /* ---------- the tune ----------
     only where the sample has none of its own, or says one single note. Four bars: say it, let it hang, say it again with another end, be quiet. It comes back as it was */
  B.tune = function (T, c) { const { scenes, keySet, seat, ringOf } = c, scale = [...keySet], few = SPARSE.has(c.genre), stat = { drones: 0, made: 0, loops: 0 }, r = c.rng(c.hash(c.seed, 'tune')); if (scale.length < 5) return stat;
    const step = (p, d) => { let q = p; for (let k = 0; k < Math.abs(d); k++) { q += Math.sign(d); let g = 0; while (!keySet.has(mod(q, 12)) && g++ < 12) q += Math.sign(d); } return q; }, near = (p, pcs) => { for (let d = 0; d < 7; d++) for (const q of d ? [p + d, p - d] : [p]) if (pcs.includes(mod(q, 12)) && keySet.has(mod(q, 12))) return q; return p; }, bass = mono(T.n_bass.concat(T.s_bass)), bs = Array(16).fill(0); bass.forEach((n) => { bs[mod(Math.round(n.t / S16), 16)] += 1 / Math.max(1, bass.length); });
    const voiceOf = (k) => { const l = mono(T[k]); return l.length > 5 ? kinds(l) : null; }, dull = ['s_melody', 's_answer'].filter((k) => { const q = voiceOf(k); const l = mono(T[k]); return q && (q.n < 2 || q.top > 0.82 || l.filter((n, i) => i && l[i - 1].p === n.p && n.t - l[i - 1].t < BT).length / l.length > 0.6); /* one note is still one note when it moves along with the chords */ }), sings = LINES.some((k) => { const q = voiceOf(k); return q && !dull.includes(k) && q.n > 2; }); if (sings && !dull.length) return stat;
    const src = dull.length ? T[dull[0]] : T.s_chords.length ? T.s_chords : T.s_bass.length ? T.s_bass : T.n_melody, home = (() => { let p = src.length ? med(src.map((n) => n.p)) : 72; while (p < 65) p += 12; while (p > 77) p -= 12; return near(p, scale); })();
    const best = c.motif = c.motif || B.motif(T, c);
    const { at, D } = best, end = D[D.length - 1], other = D.slice(0, -1).concat(end > 0 ? end - 2 : end + 2); let turn = 0, said = 0;
    for (const x of scenes) { if (record(x) || x === scenes[scenes.length - 1]) continue; const first = x === scenes[0], top = x.scene === 'top'; for (let b0 = x.b, w = 0; b0 + 4 <= x.b + x.bars; b0 += 4, w++) { const a = b0 * BT, z = a + 4 * BT, k = dull.find((q) => inn(T[q], a, z).length > 2) || (sings ? null : 'n_melody'); if (!k || first && !w) continue; if (k === 'n_melody' && !top && (w + turn) % 2) { turn = 0; continue; } /* sing, and then listen */ if (top && few && w % 2) continue;
        const old = inn(T[k], a, z), v = old.length ? clamp(med(old.map((n) => n.v)), 62, 96) : top ? 84 : 72, line = []; const say = (i, d, g) => { const pcs = c.chord((b0 + i) * BT + 60), lift = top && w >= 2 || !top && said % 4 === 2 ? 2 : 0, anchor = near(step(home, lift), pcs); at.forEach((q, j) => { let p = step(anchor, d[j]); if (j === at.length - 1 || q % 8 === 0) p = near(p, pcs); const nx = at[j + 1]; line.push({ t: a + (i * 16 + q) * S16, d: Math.round((nx != null ? nx - q : Math.min(8, 16 - q + 3)) * S16 * 0.95), p, v: clamp(Math.round(v * g * (q % 4 ? 0.88 : 1)), 34, 116) }); }); }; const rest = !top && !few && said % 4 === 3; if (!rest) { say(0, D, 1); say(2, other, 0.96); } said++; /* twice the thought, once higher, and then it is quiet */
        if (old.length) for (const i of rest ? [0, 2] : [1, 3]) { const own = mono(inn(old, a + i * BT, a + (i + 1) * BT))[0]; if (own && !(line.some((n) => n.t + n.d > own.t + 30 && n.t <= own.t))) line.push(Object.assign({}, own, { d: Math.max(own.d, 600) })); } /* and between, the sample says its own note */ const ring = ringOf(['s_chords', 's_pad', 'n_chords', 'n_pad'].map((q) => T[q]), 0); line.sort((p, q) => p.t - q.t).forEach((n) => { n.p = seat(n, ring); });
        T[k] = T[k].filter((n) => !(n.t >= a - 30 && n.t < z - 30)).map((n) => (n.t < a - 30 && n.t + n.d > a + 40 ? Object.assign({}, n, { d: Math.max(60, a - n.t - 6) }) : n)).concat(line); if (k !== 'n_melody') T.n_melody = T.n_melody.filter((n) => !(n.t >= a - 30 && n.t < z - 30)); stat.made++; } turn = 0; }
    stat.drones = dull.length; for (const k of LINES) T[k].sort((a, z) => a.t - z.t); return stat; };

  /* ---------- the thread ----------
     what everybody sings in the end was heard before. In the tracks he approved somebody sings in a little more than half of the bars. So after a stretch where nobody did, the theme of this track comes by: the tune of the finale if there is one, otherwise a thought made for this track, and always the same one */
  B.thread = function (T, c) { const { scenes, keySet, seat, ringOf, wolf } = c, few = SPARSE.has(c.genre), club = CLUB.has(c.genre), top = scenes.find((x) => x.scene === 'top'); if (!top) return 0; let theme = null; const good = (l) => { const q = kinds(l); return l.length > 3 && l.length < 15 && q.n > 2 && q.top < 0.67 && !l.some((n, i) => i > 1 && l[i - 1].p === n.p && l[i - 2].p === n.p); };
    for (const x of [top].concat(scenes.filter((q) => q !== top && !record(q)))) for (const k of ['n_melody', 's_melody']) for (let b = x.b; b + 2 <= x.b + x.bars && !theme; b += 4) { const l = mono(inn(T[k], b * BT, (b + 2) * BT)); if (good(l)) theme = { b, l }; }
    const scale = [...keySet], step = (p, d) => { let q = p; for (let k = 0; k < Math.abs(d); k++) { q += Math.sign(d); let g = 0; while (!keySet.has(mod(q, 12)) && g++ < 12) q += Math.sign(d); } return q; }, near = (p, pcs) => { for (let d = 0; d < 7; d++) for (const q of d ? [p + d, p - d] : [p]) if (pcs.includes(mod(q, 12)) && keySet.has(mod(q, 12))) return q; return p; }; if (!theme && scale.length < 5) return 0;
    const src = T.s_chords.concat(T.s_melody, T.n_chords), home = (() => { let p = src.length ? med(src.map((n) => n.p)) : 72; while (p < 65) p += 12; while (p > 77) p -= 12; return near(p, scale); })(), made = theme ? null : (c.motif = c.motif || B.motif(T, c)); let n = 0, quiet = 0, said = 0;
    const sung = (a, z) => LINES.some((k) => { const l = mono(inn(T[k], a, z)); return l.length > 3 && kinds(l).n > 1; });
    for (const x of scenes) { const first = x === scenes[0], final = x === scenes[scenes.length - 1]; for (let b = x.b; b + 4 <= x.b + x.bars; b += 4) { const a = b * BT, z = a + 4 * BT; if (record(x) || sung(a, z)) { quiet = 0; continue; } quiet++; if (first || final || wolf && wolf.a < z && wolf.z > a || quiet < (x === top ? 1 : club ? 3 : 2)) continue; if ((c.marks || []).some((m) => /Solo/.test(m.text) && m.t < z && m.t + 4 * BT > a)) continue;
        const ring = ringOf(['s_chords', 's_pad', 'n_chords', 'n_pad'].map((q) => T[q]), 0), g = x === top ? 1 : 0.86, here = []; if (theme) for (const m of theme.l) { const y = Object.assign({}, m, { t: m.t + (b - theme.b) * BT, v: clamp(Math.round(m.v * g), 40, 108) }); let q = 0; while (!keySet.has(mod(y.p, 12)) && q++ < 3) y.p--; here.push(y); }
        else { const { at, D } = made, end = D[D.length - 1], lift = said % 4 === 2 ? 2 : 0; [[0, D], [2, D.slice(0, -1).concat(end > 0 ? end - 2 : end + 2)]].forEach(([i, d]) => { const pcs = c.chord((b + i) * BT + 60), anchor = near(step(home, lift), pcs); at.forEach((q, j) => { let p = step(anchor, d[j]); if (j === at.length - 1 || q % 8 === 0) p = near(p, pcs); if (j && here[here.length - 1].p === p) { const w = d[j] < d[j - 1] ? -1 : 1; let y = step(p, w); if (j === at.length - 1) { let u = 0; while (!pcs.includes(mod(y, 12)) && u++ < 4) y = step(y, w); } p = y; } const nx = at[j + 1]; here.push({ t: a + (i * 16 + q) * S16, d: Math.round((nx != null ? nx - q : Math.min(9, 19 - q)) * S16 * 0.95), p, v: clamp(Math.round(84 * g * (q % 4 ? 0.88 : 1)), 40, 110) }); }); }); }
        if (said || x === top) { /* and an echo in the last bar: the end of the thought, once more, softer */ const from = theme ? b : b + 2, tail = here.filter((m) => m.t >= from * BT - 30 && m.t < (from + 1) * BT).slice(-2); if (tail.length === 2) { const gap = clamp(tail[1].t - tail[0].t, 2 * S16, 4 * S16); tail.forEach((m, i) => here.push(Object.assign({}, m, { t: (b + 3) * BT + 6 * S16 + i * gap, d: i ? 5 * S16 : Math.round(gap * 0.95), v: Math.max(38, Math.round(m.v * 0.72)) }))); here.forEach((m) => { if (m.t < (b + 3) * BT + 6 * S16 && m.t + m.d > (b + 3) * BT + 5 * S16) m.d = Math.max(120, (b + 3) * BT + 5 * S16 - m.t); }); } }
        here.forEach((y) => { y.p = seat(y, ring); while (y.p > 86) y.p -= 12; }); const to = here[here.length - 1]; T.n_melody = T.n_melody.filter((m) => !(m.t >= a - 30 && m.t < to.t + to.d)).concat(here); quiet = said % 2 && !club ? 0 : 1; /* two sentences, and then it is quiet */ said++; n++; } } T.n_melody.sort((p, q) => p.t - q.t); return n; };

  /* ---------- room ----------
     no single voice keeps going on and on. A sample melody that has been round for eight bars leaves four bars to the others; a small answer that sounded in every bar becomes the last word of the phrase */
  B.room = function (T, c) { const { scenes } = c; let n = 0; const club = CLUB.has(c.genre); for (const x of scenes) { if (record(x)) continue; const top = x.scene === 'top', in4 = (k, b0) => inn(T[k], b0 * BT, (b0 + 4) * BT), cut = (k, a, z) => { const l = T[k].length; T[k] = T[k].filter((m) => !(m.t >= a - 30 && m.t < z - 30)).map((m) => (m.t < a - 30 && m.t + m.d > a + 200 && !club ? Object.assign({}, m, { d: a - m.t + 180 }) : m)); n += l - T[k].length; };
      for (let b0 = x.b; b0 + 4 <= x.b + x.bars; b0 += 4) for (const k of ['s_answer']) { const w = in4(k, b0), on = new Set(w.map((m) => Math.floor((m.t + 40) / BT))); if (on.size > 2 && w.length <= on.size * 2) [0, 1, 2].forEach((i) => { if (!(top && i === 1)) cut(k, (b0 + i) * BT, (b0 + i + 1) * BT); }); }
      if (top || club || x === scenes[0] || x === scenes[scenes.length - 1]) continue; for (let b0 = x.b + 4; b0 + 4 <= x.b + x.bars; b0 += 8) { /* the second half of every eight: the tune leaves after two bars */ const k = ['s_melody', 'n_melody'].find((q) => new Set(in4(q, b0).map((m) => Math.floor((m.t + 40) / BT))).size > 3); if (k && T.n_beat.concat(T.s_beat).some((m) => m.t >= (b0 + 2) * BT && m.t < (b0 + 3) * BT)) cut(k, (b0 + 2) * BT, (b0 + 4) * BT); } } return n; };

  /* the little run into the next bar: once in eight bars it lifts you over the edge, in every phrase it is a tic */
  B.calm = function (T, c) { const { scenes, wolf } = c; let n = 0; for (const x of scenes) { if (record(x) || CLUB.has(c.genre)) continue; for (let b = x.b + 3; b < x.b + x.bars; b += 8) { const a = b * BT; if (wolf && wolf.z > a && wolf.a < a + BT + 60) continue; for (const k of ['s_bass', 'n_bass'].concat(LINES)) { const ns = inn(T[k], a, a + BT), late = ns.filter((m) => slot(m, b) >= 13), before = ns.filter((m) => slot(m, b) < 13).pop(); if (late.length < 2 || !before) continue; T[k] = T[k].filter((m) => !late.includes(m)); before.d = Math.max(before.d, Math.min(a + BT - 30 - before.t, 900)); n++; } } } return n; };

  /* ---------- the conductor ----------
     (Dec 26 2026, his track Barreling Attic: bass at home, kick in its place, and still a wall. One little answer went on for sixty bars, ten to thirteen of the sixteen places were full, five parts from start to end.) Everybody may play, and not everybody at once. Per four bars there is room for so much; one voice leads, the others wait for the end of the sentence; who has gone on long enough, rests. Every eight bars somebody else leads */
  const VOICES = ['s_melody', 's_answer', 'n_melody'], CHORDS = ['s_chords', 'n_chords'], LAYERS = VOICES.concat(CHORDS, ['s_pad', 'n_pad']);
  const places = (T, ks, b) => { const s = new Set(); for (const k of ks) for (const n of inn(T[k] || [], b * BT, (b + 1) * BT)) s.add(mod(slot(n, b), 16)); return s.size; };
  B.conduct = function (T, c, marks) { const { scenes, wolf } = c, A = APPROVED[c.genre] || APPROVED.other, club = CLUB.has(c.genre), all = LAYERS.concat('s_bass', 'n_bass'), run = {}, st = { full: 0, thinned: 0, rests: 0 }; let leadWas = '', turn = -1, lead = '';
    const cut = (k, a, z) => { /* a cut leaves no stumps: what begins just before the edge belongs to what is taken out */ T[k] = T[k].filter((m) => !(m.t >= a - 70 && m.t < z - 70)).map((m) => (m.t < a - 70 && m.t + m.d > a + 60 ? Object.assign({}, m, { d: Math.max(100, a - m.t) }) : m)); }, solo = (k, a, z) => (marks || []).some((m) => /Solo/.test(m.text) && m.t < z && m.t + 4 * BT > a && ({ melody: /melody/, answer: /answer/, bass: /bass/ })[k.slice(2)] && ({ melody: /melody/, answer: /answer/, bass: /bass/ })[k.slice(2)].test(m.text));
    for (const x of scenes) { if (record(x)) { for (const k in run) run[k] = 0; continue; } const top = x.scene === 'top', edge = x.scene === 'tease' || x.scene === 'out', room = A[0] * (top ? 1.4 : edge ? 0.85 : 1.08);
      for (let b0 = x.b; b0 < x.b + x.bars; b0 += 4) { let nb = Math.min(4, x.b + x.bars - b0); const a = b0 * BT; if (wolf && wolf.a < a + nb * BT && wolf.z > a) nb = Math.floor((wolf.a - a) / BT); /* up to where the wolf stands */ if (nb < 1) continue; const z = a + nb * BT, bs = [...Array(nb).keys()].map((i) => b0 + i), avg = (ks) => bs.reduce((s, b) => s + places(T, ks, b), 0) / nb, over = () => avg(all) > room, has = (k) => inn(T[k], a, z).length > 0; if (over()) st.full++;
        /* a loop of half a bar says everything twice: let the voices share the two halves */
        if (over() && !club) for (const k of VOICES) { if (solo(k, a, z)) continue; let twice = 0; bs.forEach((b) => { const ns = inn(T[k], b * BT, (b + 1) * BT).map((n) => [slot(n, b), n.p]), h1 = ns.filter((n) => n[0] < 8).map((n) => n.join()).sort().join(' '), h2 = ns.filter((n) => n[0] >= 8).map((n) => (n[0] - 8) + ',' + n[1]).sort().join(' '); const s1 = new Set(h1.split(' ')), hit = h2 ? h2.split(' ').filter((q) => s1.has(q)).length / h2.split(' ').length : 0; if (h1 && h2 && hit > 0.6) twice++; }); if (twice * 2 > nb) { bs.forEach((b) => (k === 's_melody' && has('s_answer') ? cut(k, b * BT, b * BT + BT / 2) : cut(k, b * BT + BT / 2, (b + 1) * BT))); st.thinned++; } }
        /* chords that chop all the time lie down */
        for (const k of CHORDS) { const go = avg([k]) >= 3; run[k] = go ? (run[k] || 0) + nb : 0; if (club || !go || !(over() || run[k] > A[1])) continue; bs.forEach((b) => { const ns = inn(T[k], b * BT, (b + 1) * BT); if (!ns.length) return; const at = [...new Set(ns.map((n) => slot(n, b)))].sort((p, q) => p - q), first = at[0], second = at.find((q) => q >= first + 6); const keep = ns.filter((n) => slot(n, b) === first || second != null && top && slot(n, b) === second); const seen = new Set(); cut(k, b * BT, (b + 1) * BT); keep.forEach((n) => { const id = slot(n, b) + ':' + n.p; if (seen.has(id)) return; seen.add(id); const till = second != null && top && slot(n, b) === first ? second : 16; T[k].push(Object.assign({}, n, { d: Math.max(n.d, Math.round((till - slot(n, b)) * S16 * 0.94)) })); }); }); run[k] = 0; st.thinned++; }
        /* who leads */
        const sing = VOICES.filter((k) => avg([k]) >= 1), tn = x.b * 100 + Math.floor((b0 - x.b) / 8); if (tn !== turn || !sing.includes(lead)) { turn = tn; leadWas = lead; lead = sing.filter((k) => solo(k, a, z))[0] || sing.filter((k) => k !== leadWas).sort((p, q) => avg([q]) - avg([p]))[0] || sing[0] || ''; }
        const others = sing.filter((k) => k !== lead); if (over() || others.length && !top && avg(sing) > A[0]) for (const k of others) { if (solo(k, a, z)) continue; cut(k, a, a + (nb - 1) * BT); st.rests++; if (!over()) break; }
        /* and who has said it often enough, is quiet for a while */
        for (const k of VOICES) { const go = avg([k]) >= 2; if (!go) { run[k] = 0; continue; } run[k] = (run[k] || 0) + nb; if (!club && nb === 4 && run[k] > A[1] * (top ? 1.6 : 0.8) && !solo(k, a, z)) { cut(k, a + 2 * BT, z); run[k] = 0; st.rests++; } }
        if (over() && lead && nb === 4 && !solo(lead, a, z)) { cut(lead, a + BT, a + 2 * BT); if (over() && !top) cut(lead, a + 3 * BT, z); st.rests++; }
        if (over()) for (const k of ['n_chords', 'n_pad']) if (over() && has(k) && avg([k]) > 1) cut(k, a, z);
        /* a bass that never breathes: the soft ones between go */
        if (over() && !club) for (const k of ['s_bass', 'n_bass']) bs.forEach((b) => { const ns = inn(T[k], b * BT, (b + 1) * BT); if (new Set(ns.map((n) => slot(n, b))).size < 5) return; const loud = med(ns.map((n) => n.v)), gone = ns.filter((n) => slot(n, b) % 4 !== 0 && (n.d < 130 || n.v < loud * 0.85)).sort((p, q) => p.v * p.d - q.v * q.d).slice(0, Math.max(0, ns.length - 4)); T[k] = T[k].filter((n) => !gone.includes(n)); }); } }
    for (const k of all) T[k].sort((p, q) => p.t - q.t);
    for (const k of VOICES) { const l = T[k], stump = (n, i) => { if (n.d >= 58 || scenes.some((x) => record(x) && n.t >= x.b * BT - 30 && n.t < (x.b + x.bars) * BT)) return false; const nx = l.find((m, j) => j > i && m.t > n.t + 20), io = nx ? nx.t - n.t : 9999; if (io <= 170) { n.d = Math.round(io * 0.92); return false; } return true; }; T[k] = l.filter((n, i) => !stump(n, i)); } return st; };

  /* ---------- the drummer comes back ----------
     four bars without him is a breath. Twelve bars after he already played is a drummer who went home: then he picks up his own pattern again, a little softer, and grows */
  B.stay = function (T, c, marks) { const { scenes, wolf, bars } = c, hits = Array(bars).fill(0), busy = (b) => (marks || []).some((m) => /Solo/.test(m.text) && m.t < (b + 1) * BT && m.t + 4 * BT > b * BT) || wolf && wolf.a < (b + 1) * BT && wolf.z > b * BT; T.n_beat.concat(T.s_beat).forEach((n) => { const b = Math.floor((n.t + 40) / BT); if (b >= 0 && b < bars) hits[b]++; }); const start = hits.findIndex((h) => h > 3), body = scenes.filter((x) => ['loop', 'flip', 'top'].includes(x.scene)); if (start < 0) return 0; let src = -1; for (const x of body) for (let b = x.b; b + 4 <= x.b + x.bars && src < 0; b += 4) if (b % 8 === 0 && [0, 1, 2, 3].every((i) => hits[b + i] > 5 && !busy(b + i))) src = b; if (src < 0) return 0;
    const mine = T.n_beat.filter((n) => n.t >= src * BT - 30 && n.t < (src + 4) * BT - 30), from = mine.length > 15 ? mine : T.s_beat.filter((n) => n.t >= src * BT - 30 && n.t < (src + 4) * BT - 30), add = []; let run = 0; for (let b = start; b < bars; b++) { const x = body.find((q) => b >= q.b && b < q.b + q.bars); if (hits[b] > 3 || !x || x === scenes[scenes.length - 1]) { run = 0; continue; } if (++run <= 4 || busy(b)) continue; const g = Math.min(0.96, 0.76 + (run - 5) * 0.035), i = b % 4; from.forEach((n) => { if (Math.floor((n.t + 40) / BT) - src === i && n.lane !== 7) add.push(Object.assign({}, n, { t: n.t + (b - src - i) * BT, v: Math.max(18, Math.round(n.v * g)) })); }); }
    if (add.length) T.n_beat = T.n_beat.concat(add).sort((p, q) => p.t - q.t); return add.length; };

  /* ---------- one drummer ----------
     the sample brings a drummer and the band brings one. Laid over each other that was six kicks and twenty strokes in a bar, where the beats he approved have two or three and eleven. So the two are one man with two hands: the kick of the sample is the pattern, the backbeat stands, the rest is dosed. [strokes, kicks, ghosts, hats] per bar, measured on the approved records */
  const HANDS = { triphop: [10.8, 2.5, 1.2, 5.4], hiphop: [10.9, 2.7, 1.3, 5], chillout: [10.8, 2.1, 1, 6.2], funk: [15.3, 4.5, 2.1, 6.6], blues: [11.9, 3.5, 1.2, 5.7], pop: [13, 4.7, 0.7, 4.5], rock: [10.5, 4.3, 1.1, 4], house: [13.7, 4.2, 1, 5], techno: [10.5, 4.2, 0.3, 3.5], acid: [10.5, 4.2, 0.4, 3.5], dnb: [16, 2.7, 2.3, 8.9], breakbeat: [14.9, 3.9, 2.5, 6.1], dub: [9.9, 3.6, 0.6, 5.6], songwriter: [10.1, 3.7, 0.7, 3.8], newwave: [13.5, 4.4, 1, 5.9], trance: [13.5, 5, 0.6, 4.1], eurodance: [13.6, 4.6, 0.5, 3.5], punk: [12.7, 4.2, 0.7, 4.8], divine: [16, 5, 1, 6.8], ebm: [12.3, 4.6, 0.6, 3.5], synthwave: [10.4, 4.5, 0.7, 3.5], ambient: [5, 2, 0.2, 2.5], other: [12.5, 3.8, 1, 5.5] };
  B.drums = function (T, c, sample, unit, marks) { const H = HANDS[c.genre] || HANDS.other, club = CLUB.has(c.genre) && c.genre !== 'dnb', { wolf, scenes, bars } = c, st = { kicks: 0, soft: 0, gone: 0 }, isKick = (n) => n.lane < 2, isSnare = (n) => n.lane === 2 || n.lane === 3, all = T.n_beat.concat(T.s_beat), by = [...Array(bars).keys()].map(() => []); all.forEach((n) => { const b = Math.floor((n.t + 40) / BT); if (by[b]) by[b].push(n); }); const gone = new Set(), drop = (n) => { if (!gone.has(n)) { gone.add(n); st.gone++; } };
    const count = (xs) => { const m = {}; xs.forEach((q) => { m[q] = (m[q] || 0) + 1; }); return m; }, most = Math.max(2, Math.ceil(H[1]));
    // the pattern of the kick: the sample's strongest places, or else what the drummer plays most
    const src = (i) => { const ns = (sample || []).filter((n) => isKick(n) && n.v > 45 && Math.floor((n.t + 40) / BT) % unit === i).map((n) => [mod(Math.round(n.t / S16), 16), n.v]); if (new Set(ns.map((n) => n[0])).size > 1) return ns; const out = []; by.forEach((l, b) => { if (b % unit === i) l.forEach((n) => { if (isKick(n) && n.v > 45) out.push([mod(slot(n, b), 16), n.v]); }); }); return out; };
    const cell = club ? null : [...Array(Math.max(1, unit)).keys()].map((i) => { const w = {}; src(i).forEach(([q, v]) => { w[q] = (w[q] || 0) + v / 100; }); const mx = Math.max(0.01, ...Object.values(w)); const at = Object.keys(w).map(Number).filter((q) => q !== 4 && q !== 12 || most > 4).sort((x, y) => (w[y] / mx + (y === 0 ? 9 : [7, 8, 10].includes(y) ? 0.25 : 0)) - (w[x] / mx + (x === 0 ? 9 : [7, 8, 10].includes(x) ? 0.25 : 0))), on = [0]; for (const q of at) if (on.length < most && !on.includes(q) && (most > 4 || on.every((p) => Math.min(mod(p - q, 16), mod(q - p, 16)) > 1))) on.push(q); return new Set(on); });
    const loud = count([].concat(...by.map((l, b) => [...new Set(l.filter((n) => isSnare(n) && n.v > 62).map((n) => mod(slot(n, b), 16)))]))), main = new Set(Object.keys(loud).map(Number).sort((x, y) => loud[y] - loud[x] + ([4, 12].includes(y) ? 4 : 0) - ([4, 12].includes(x) ? 4 : 0)).slice(0, 2)), soft = count([].concat(...by.map((l, b) => l.filter((n) => isSnare(n) && !main.has(mod(slot(n, b), 16))).map((n) => (b % 2) + ':' + mod(slot(n, b), 16)))));
    let hatRun = 0; for (const x of scenes) for (let b = x.b; b < x.b + x.bars; b++) { const a = b * BT; if (wolf && wolf.a < a + BT && wolf.z > a) continue; if ((marks || []).some((m) => /drums/.test(m.text) && m.t <= a + 60 && m.t + 4 * BT > a + 60)) { hatRun = 0; continue; } const ns = by[b], q = (n) => slot(n, b), i4 = b % 4, turn = i4 === 3, big = b % 8 === 7;
      /* two sticks on one spot are one stroke */ const seen = {}; ns.slice().sort((m, n) => n.v - m.v).forEach((n) => { const id = (isKick(n) ? 'k' : n.lane) + ':' + q(n); if (seen[id]) drop(n); else seen[id] = 1; });
      if (cell && !record(x)) { const on = cell[b % cell.length], ks = ns.filter((n) => isKick(n) && !gone.has(n)); let extra = big ? 2 : turn ? 1 : 0; ks.sort((m, n) => q(m) - q(n)).forEach((n) => { if (on.has(q(n))) return; if (extra > 0 && q(n) > 7 && !ks.some((m) => m !== n && !gone.has(m) && Math.abs(q(m) - q(n)) === 1)) { extra--; return; } drop(n); st.kicks++; }); }
      /* four on the floor pounds straight on; a hop is an event, in fewer than one bar out of four */ if (club && !record(x)) { const ks = ns.filter((n) => isKick(n) && !gone.has(n)); if ([0, 4, 8, 12].filter((p) => ks.some((n) => q(n) === p)).length > 2 && !(big || b % 16 === 3)) ks.forEach((n) => { if (q(n) % 4) { drop(n); st.kicks++; } }); }
      const fill = big && q, sn = ns.filter((n) => isSnare(n) && !gone.has(n) && !main.has(q(n))); sn.forEach((n) => { if (n.v > 62 && !(fill || turn && q(n) > 11)) { n.v = 44 + (n.v % 12); st.soft++; } }); if (!big) { const room = Math.round(H[2]) + (turn ? 1 : 0) + (i4 === 1 ? 1 : 0); sn.sort((m, n) => (soft[(b % 2) + ':' + q(n)] || 0) - (soft[(b % 2) + ':' + q(m)] || 0)).slice(room).forEach(drop); }
      const hats = ns.filter((n) => (n.lane === 4 || n.lane === 5) && !gone.has(n)); hatRun = hats.length >= 6 ? hatRun + 1 : 0; let hr = Math.round(H[3] * (x.scene === 'top' ? 1.35 : 1.1)) + (club ? 2 : 0); if (!club && hatRun > 12) { hr = 4; if (hatRun > 15) hatRun = 0; } if (hats.length > hr) hats.sort((m, n) => (q(n) % 4 === 0 ? 40 : q(n) % 2 === 0 ? 20 : 0) + n.v * 0.3 + (n.lane === 5 ? 15 : 0) - ((q(m) % 4 === 0 ? 40 : q(m) % 2 === 0 ? 20 : 0) + m.v * 0.3 + (m.lane === 5 ? 15 : 0))).slice(hr).forEach(drop);
      /* guests come in for the second half of a phrase, not for good */ const left = () => ns.filter((n) => !gone.has(n)).length, cap = H[0] * (x.scene === 'top' ? 1.3 : 1.12) + (big ? 4 : 0); if (left() > cap) { const guests = ns.filter((n) => n.lane > 5 && n.lane !== 7 && !gone.has(n)); if (i4 < 2) guests.forEach(drop); else guests.sort((m, n) => m.v - n.v).slice(0, Math.max(0, Math.ceil(left() - cap))).forEach(drop); } if (left() > cap && !big) ns.filter((n) => !gone.has(n) && (isSnare(n) && !main.has(q(n)) || (n.lane === 4) && q(n) % 4)).sort((m, n) => m.v - n.v).slice(0, Math.ceil(left() - cap)).forEach(drop); }
    T.n_beat = T.n_beat.filter((n) => !gone.has(n)); T.s_beat = T.s_beat.filter((n) => !gone.has(n)); return st; };

  /* ---------- listening back ----------
     a band plays a take, listens, and sometimes plays it again */
  B.judge = function (T, scenes, bars, genre) { const A = APPROVED[genre] || APPROVED.other, club = CLUB.has(genre), all = LAYERS.concat('s_bass', 'n_bass'), full = [...Array(bars).keys()].map((b) => places(T, all, b)), mean = full.reduce((a, x) => a + x, 0) / bars, w = []; for (let b = 0; b + 8 <= bars; b += 8) w.push(full.slice(b, b + 8).reduce((a, x) => a + x, 0) / 8); let bad = Math.max(0, mean - A[0] * 1.25) * 1.2 + Math.max(0, Math.max(...w) - A[0] * 2) * 0.6 + Math.max(0, 2.2 - (Math.max(...w) - Math.min(...w)));
    for (const k of VOICES.concat(CHORDS)) { let run = 0, mx = 0; for (let b = 0; b < bars; b++) { run = places(T, [k], b) >= 3 ? run + 1 : 0; mx = Math.max(mx, run); } bad += Math.max(0, mx - A[1] * 1.6) / 8; }
    const body = scenes.filter((x) => !record(x) && x !== scenes[0] && x !== scenes[scenes.length - 1]); let h = 0, s = 0, kb = 0; const at = {}; for (const x of body) for (let b = x.b; b < x.b + x.bars; b++) { const d = {}; inn(T.n_bass.concat(T.s_bass), b * BT, (b + 1) * BT).forEach((n) => { d[mod(n.p, 12)] = (d[mod(n.p, 12)] || 0) + n.d; }); const v = Object.values(d); if (v.length) { h += Math.max(...v); s += v.reduce((p, q) => p + q, 0); } const ks = new Set(inn(T.n_beat.concat(T.s_beat), b * BT, (b + 1) * BT).filter((n) => n.lane < 2 && n.v > 45).map((n) => slot(n, b))); if (ks.size) { kb++; ks.forEach((q) => { at[q] = (at[q] || 0) + 1; }); } }
    if (!club && s && genre !== 'blues' && genre !== 'funk') bad += Math.max(0, 0.66 - h / s) * 12; const p2 = Object.values(at).sort((x, y) => y - x)[1] || 0; if (!club && kb) bad += Math.max(0, 0.7 - p2 / kb) * 6; const sung = [...Array(bars).keys()].filter((b) => VOICES.some((k) => places(T, [k], b))).length / bars; bad += Math.max(0, 0.36 - sung) * 10 + Math.max(0, sung - 0.88) * 8; return bad; };

  /* the one stands. Whatever the drummer leaves out on his way in, the first beat of a playing bar is not it; and a roll that comes back every bar is no roll */
  B.one = function (T, c) { if (CLUB.has(c.genre) || c.genre === 'blues' || c.genre === 'reggae' || c.genre === 'jazz') return 0; const { scenes, wolf } = c, by = {}, add = [], drop = new Set(); let n = 0, rolled = -9; T.n_beat.concat(T.s_beat).forEach((m) => { const b = Math.floor((m.t + 40) / BT); (by[b] = by[b] || []).push(m); }); const usual = T.n_beat.filter((m) => m.lane < 2 && m.v > 45), main = usual.length ? usual[0].lane : 0;
    for (const x of scenes) { if (record(x) || x.scene === 'tease' || x.scene === 'out') continue; for (let b = x.b; b < x.b + x.bars; b++) { const ns = by[b] || [], k = ns.filter((m) => m.lane < 2 && m.v > 30); if (wolf && wolf.z > b * BT && wolf.a < (b + 1) * BT) continue; if (k.length && !k.some((m) => slot(m, b) === 0) && ns.some((m) => m.lane === 2 && m.v > 60)) { add.push({ t: b * BT, d: 60, lane: main, v: clamp(Math.round(med(k.map((m) => m.v)) * 1.08), 60, 118) }); n++; } const roll = ns.filter((m) => m.lane === 2 && slot(m, b) > 12); if (roll.length > 2) { if (rolled >= b - 2) { roll.forEach((m) => { if (slot(m, b) < 15) drop.add(m); else m.v = Math.min(m.v, 46); }); n++; } else rolled = b; } } }
    T.n_beat = T.n_beat.filter((m) => !drop.has(m)).concat(add).sort((p, q) => p.t - q.t); T.s_beat = T.s_beat.filter((m) => !drop.has(m)); return n; };

  B.play = function (T, c, m) { const groove = B.groove(T, c, m), s = B.tune(T, c); s.groove = groove; s.room = B.room(T, c); s.trade = B.trade(T, c); s.calm = B.calm(T, c); return s; };
  /* how a way of building is chosen per track lives in track.js; nothing here changes its mind halfway */

  /* ---------- throw and catch: where the tune leaves room at the end of its sentence, somebody answers with its own rhythm ---------- */
  B.trade = function (T, c) { const { scenes, keySet, wolf } = c, r = c.rng(c.hash(c.seed, 'trade')); let n = 0, last = ''; for (const x of scenes) { if (!['loop', 'flip', 'top'].includes(x.scene) || x === scenes[scenes.length - 1]) continue; for (let b0 = x.b + (x.bars > 4 ? 4 : 0); b0 + 4 <= x.b + x.bars; b0 += 8) { /* once in eight bars is a conversation, every four is chatter */ const a = b0 * BT, b = b0 + 3, h = b * BT + 960, z = (b + 1) * BT; if (wolf && wolf.z > h - 960 && wolf.a < z + 60) continue; const line = mono([].concat(...LINES.map((k) => inn(T[k], a, a + BT)))).filter((m) => slot(m, b0) < 8).slice(0, 5), busy = LINES.some((k) => inn(T[k], h, z).length > 1); if (line.length < 2 || busy || r() < 0.22) continue; const at = line.map((m) => 8 + slot(m, b0)), bass = ['n_bass', 's_bass'].find((k) => inn(T[k], b * BT, h).length), drums = inn(T.n_beat, b * BT, z).length > 3, fill = inn(T.n_beat, h, z).filter((m) => m.lane === 2 || m.lane === 3).length > 3, who = ['bass', 'drums', 'bass', 'drums'].filter((q) => q !== last && (q === 'bass' ? bass && !CLUB.has(c.genre) : drums && !fill))[0]; if (!who) continue; last = who; n++;
        if (who === 'drums') { T.n_beat = T.n_beat.filter((m) => !(m.t >= h - 20 && m.t < z - 30 && (m.lane === 4 || m.lane === 2 && m.v < 60))); at.forEach((q, i) => { if (q === 12) return; T.n_beat.push({ t: b * BT + q * S16, d: 60, lane: i % 3 === 2 ? 6 : 2, v: clamp(Math.round(38 + 9 * i + 8 * r()), 30, 92) }); }); }
        else { const own = inn(T[bass], b * BT, z), low = med(own.map((m) => m.p)), first = line[0].p, ps = line.map((m) => { let p = low + clamp(m.p - first, -7, 7), g = 0; while (!keySet.has(mod(p, 12)) && g++ < 12) p--; return p; }), v = med(own.map((m) => m.v)); T[bass] = T[bass].filter((m) => !(m.t >= h - 30 && m.t < z - 30)).map((m) => (m.t < h && m.t >= b * BT - 30 && m.t + m.d > b * BT + at[0] * S16 ? Object.assign({}, m, { d: Math.max(80, b * BT + at[0] * S16 - m.t - 6) }) : m)); at.forEach((q, i) => T[bass].push({ t: b * BT + q * S16, d: Math.max(100, ((at[i + 1] || Math.min(16, q + 3)) - q) * S16 - 8), p: ps[i], v: clamp(Math.round(v * (0.9 + 0.05 * i)), 40, 116) })); T[bass].sort((p, q) => p.t - q.t); } } } T.n_beat.sort((p, q) => p.t - q.t); return n; };

  /* ---------- the pocket ----------
     the bass of the sample was written for another drummer. Now they hear each other: one clock, notes lead to notes, and a note lets go when the snare falls */
  B.pocket = function (T, c) { const { wolf, bars, scenes } = c, club = CLUB.has(c.genre), out = (t) => wolf && t >= wolf.a - 30 && t < wolf.z - 30, opens = scenes.filter((x) => record(x)), taped = (t) => opens.some((x) => t >= x.b * BT - 30 && t < (x.b + x.bars) * BT - 30), all = () => T.n_beat.concat(T.s_beat).sort((a, z) => a.t - z.t); let D = all(); const stat = { onto: 0, hops: 0, tied: 0, kicks: 0 }; if (D.length < 16) return stat;
    const ps = Array.from({ length: 16 }, () => []); D.forEach((n) => { if (n.v > 30) { const q = Math.round(n.t / S16); ps[mod(q, 16)].push(n.t - q * S16); } }); const par = [0, 1].map((o) => med([].concat(...ps.filter((_, i) => i % 2 === o)))), clock = ps.map((q, i) => (q.length > 5 ? clamp(med(q), -14, 44) : clamp(par[i % 2], -14, 44))), when = (q) => q * S16 + clock[mod(q, 16)], byBar = (xs) => { const m = {}; xs.forEach((n) => { const b = Math.floor((n.t + 40) / BT); (m[b] = m[b] || []).push(n); }); return m; };
    const triplet = c.genre === 'blues' || c.genre === 'jazz' || c.genre === 'reggae', third = (t) => triplet && Math.abs(t - Math.round(t / 160) * 160) < 22;
    const hits = D.filter((n) => n.v > 34).map((n) => n.t), hit = (t, w) => { let lo = 0, hi = hits.length; while (lo < hi) { const m = (lo + hi) >> 1; if (hits[m] < t - w) lo = m + 1; else hi = m; } let best = null; for (let i = lo; i < hits.length && hits[i] <= t + w; i++) if (best == null || Math.abs(hits[i] - t) < Math.abs(best - t)) best = hits[i]; return best; }, back = D.filter((n) => (n.lane === 2 || n.lane === 3) && n.v > 66 && [4, 12].includes(mod(Math.round(n.t / S16), 16))).map((n) => n.t);
    for (const k of ['s_bass', 'n_bass'].concat(LINES)) { const low = /bass/.test(k); let xs = T[k].slice().sort((a, z) => a.t - z.t).map((n) => Object.assign({}, n)); const groups = low ? xs.map((n) => [n]) : (() => { const g = []; xs.forEach((n) => { const l = g[g.length - 1]; if (l && n.t - l[0].t < 34) l.push(n); else g.push([n]); }); return g; })(); const taken = new Set(groups.map((g) => Math.round(g[0].t / S16)));
      for (const g of groups) { const t = g[0].t; if (out(t) || taped(t) || third(t)) continue; let q = Math.round(t / S16); const dev = t - when(q); if (Math.abs(dev) > 27 && hit(t, 16) == null) { /* beside the beat, and nobody there */ const near = [q, dev > 0 ? q + 1 : q - 1].filter((s) => s === q || !taken.has(s)); q = near.find((s) => Math.abs(t - when(s)) < 78 && hit(when(s), 26) != null) || q; stat.onto++; } const h = hit(when(q), 30), to = (h != null ? h : when(q)) + (low ? 3 : 8), mv = clamp(to - t, -100, 100); g.forEach((n) => { n.t = Math.max(0, Math.round(n.t + mv)); }); }
      xs = groups.flat().sort((a, z) => a.t - z.t || z.v - a.v); if (!low) { const lead = mono(xs); lead.forEach((n, i) => { const nx = lead[i + 1]; if (!nx || out(n.t) || taped(n.t)) return; const io = nx.t - n.t; if (!club && io > 60 && io <= 300 && n.d < io * 0.7 && n.d > 40) { n.d = Math.round(io * 0.9); stat.tied++; } }); T[k] = xs; continue; }
      // one bass, note by note
      const line = []; for (const n of xs) { const l = line[line.length - 1]; if (l && n.t - l.t < 40 && !taped(n.t)) { if (n.v > l.v) line[line.length - 1] = n; continue; } line.push(n); }
      const keep = []; for (let i = 0; i < line.length; i++) { const n = line[i], nx = line[i + 1], pv = keep[keep.length - 1]; if (out(n.t) || taped(n.t)) { keep.push(n); continue; } const io = nx ? nx.t - n.t : 480; /* a rattle of thirty-seconds on one note becomes one note that rings */ if (!club && pv && pv.p === n.p && n.t - pv.t <= 80 && !out(pv.t)) { pv.d = Math.max(pv.d, n.t + n.d - pv.t); stat.tied++; continue; }
        if (n.d < 58 && io - n.d > 40) { /* a hop that lands nowhere: it becomes the step into the next note */ stat.hops++; if (!nx) continue; if (io <= 160) n.d = io - 5; else if (io <= 560) { const t = nx.t - S16; if (pv && t - pv.t < 100) continue; n.t = t; n.d = S16 - 5; n.v = clamp(Math.round(Math.max(n.v, nx.v * 0.62)), 34, 100); } else n.d = Math.min(230, io - 20); } keep.push(n); }
      if (!club) keep.forEach((n, i) => { const nx = keep[i + 1]; if (!nx || out(n.t) || taped(n.t)) return; const io = nx.t - n.t; if (io > 1000 || n.d >= io * 0.9) return; const sn = back.find((t) => t > n.t + io * 0.45 && t < nx.t - 50), to = sn != null ? sn - n.t - 8 : io <= 300 ? io - 5 : io * 0.92; if (to > n.d) { n.d = Math.round(to); stat.tied++; } });
      /* an octave is home in another coat and may jump as it likes; other big leaps come to the nearest place */ for (let i = 1; i < keep.length; i++) { const n = keep[i], p0 = keep[i - 1].p; if (out(n.t) || taped(n.t) || Math.abs(n.p - p0) < 9 || (n.p - p0) % 12 === 0 || n.t - keep[i - 1].t > 1000 || mod(Math.round(n.t / S16), 16) === 0) continue; const y = n.p + (n.p > p0 ? -12 : 12); if (y >= 26 && y <= 62) n.p = y; }
      T[k] = keep; }
    /* longer notes meet each other: who rubs, lets go in time, or steps onto the note that already lies there */
    { const beds = ['s_chords', 's_pad', 'n_chords', 'n_pad'], lines = ['s_bass', 'n_bass'].concat(LINES), all = [].concat(...beds.concat(lines).map((k) => T[k].map((n) => ({ n, k, line: lines.includes(k) })))).sort((x, y) => x.n.t - y.n.t), half = (p, q) => { const d = Math.abs(p - q); return d < 26 && (d % 12 === 1 || d % 12 === 11); }; let live = []; const lastOf = {}; /* stepping aside is still melody: to a free note of the scale, and not onto the one it just sang */
      const move = (y) => { const from = y.n.p, pv = lastOf[y.k], others = live.filter((x) => x.n !== y.n && x.k !== y.k && Math.min(x.n.t + x.n.d, y.n.t + y.n.d) - Math.max(x.n.t, y.n.t) > 100), ok = [1, -1, 2, -2, 3, -3, 4, -4].map((d) => from + d).filter((p) => c.keySet.has(mod(p, 12)) && !others.some((x) => half(x.n.p, p))); if (ok.length) y.n.p = (/bass/.test(y.k) ? ok[0] : ok.find((p) => !pv || mod(pv.p, 12) !== mod(p, 12)) || ok[0]); };
      for (const y of all) { const t = y.n.t; live = live.filter((x) => x.n.t + x.n.d > t + 100); for (const x of live) { if (x.k === y.k || !half(x.n.p, y.n.p) || Math.min(x.n.t + x.n.d, t + y.n.d) - t <= 110 || out(t) || taped(t)) continue; if (x.line && t - x.n.t >= 110) x.n.d = t - x.n.t - 4; else if (y.line && y.k[0] === 'n') move(y); else if (x.line && x.k[0] === 'n') move(x); } live.push(y); if (y.line) lastOf[y.k] = { p: y.n.p }; } }
    for (const k in T) T[k] = T[k].filter((n) => n.t < bars * BT - 10).map((n) => Object.assign(n, { d: Math.max(20, Math.min(n.d, bars * BT - n.t)) })).sort((a, z) => a.t - z.t); return stat; };

  if (typeof module !== 'undefined' && module.exports) module.exports = B; else root.DigBand = B;
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Resample, Build a track: a whole track around one sample. (Dec 25 2026, his idea.)
   The sample is the boss and stays literally the same; the story comes from cutting it, leaving it out and letting it come back.
   A new band (the Music Studio engine, in the genre he picks) plays on the chords of the sample and in its holes. Halfway the record itself
   opens: the machine owns the whole record, so for a moment you hear where the sample came from, with its own drummer and bass player.
   The tune of the finale is announced earlier, a few soft notes at a time. Every track draws its own order of events. No AI.
   How it walks (riffs, solos, the moving way, the light pad and the one wolf) is in walk.js. */
(function (root) {
  'use strict';
  const add = function (Dig, E) {
    const BT = 1920, PPQ = 480, S16 = 120, PARTS = Dig.PARTS, HARM = ['chords', 'pad', 'melody', 'answer'], clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mod = (a, n) => ((a % n) + n) % n, sum = (xs) => xs.reduce((a, b) => a + b, 0), rng = Dig.rng, hash = Dig.hash;
    const W = root.DigWalk || require('./walk.js'), Y = root.DigBand || require('./band.js');
    const CLUB = new Set(['house', 'techno', 'acid', 'dnb']);

    /* ---------- the sample as a loop that fits the new track ---------- */
    // a slow record in a fast track lies down at half speed, as a sampler would do it. A fast record in a slow track is slowed down to its bar, never squeezed in at double speed: that is how trip hop was made, and squeezed in, the snare falls four times where it should fall twice (Dec 26 2026, his Harmonic Bar)
    const speed = (from, to, core) => (core ? 1 : [1, 2].map((f) => [Math.abs(Math.log2(to / (from * f))) + (f === 1 ? -0.12 : 0), f]).sort((a, z) => a[0] - z[0])[0][1]);
    function unit(rec, st, f, semis, off, phase, core) { const h0 = Dig.heard(st, semis), h = core ? { parts: Object.assign({}, h0.parts, { beat: h0.parts.beat.filter((n) => n.lane < 4) }) } : h0, one = st.len * f; let k = 1; while ((one * k) % BT && k < 12) k++; const len = one * k, parts = {}; for (const p of PARTS) { parts[p] = []; if (off && off[p]) continue; for (let i = 0; i < k; i++) for (const n of h.parts[p]) parts[p].push(Object.assign({}, n, { t: Math.round(mod(n.t * f + phase * f + i * one, len)), d: Math.max(30, Math.round(n.d * f)) })); parts[p].sort((a, z) => a.t - z.t); if (parts.beat === parts[p]) parts[p].forEach((n) => { n.d = 60; }); } return { parts, len, bars: Math.round(len / BT), st, f, phase }; }
    const chordsIn = (rec, U, key, semis) => { const out = []; for (let b = 0; b < U.bars; b++) { const v = {}; [[0, 1.4], [480, 1], [960, 1.2], [1440, 1]].forEach(([q, w]) => { const t = mod((b * BT + q + 60) / U.f - U.phase, U.st.len), c = Dig.chordAt(rec, U.st, t), k = c.root + '|' + (c.q || (c.pcs.includes((c.root + 3) % 12) ? 'm' : 'M')); v[k] = (v[k] || 0) + w; }); const [r, q] = Object.keys(v).sort((a, z) => v[z] - v[a])[0].split('|'), rt = mod(+r + semis, 12); out.push({ root: rt, q, deg: E.degreeOf(key, rt) }); } return out; };
    const pcsOf = (c) => { try { return E.chordPcs(c); } catch (e) { return [c.root, (c.root + 7) % 12]; } };

    /* ---------- the story: which scene comes when ----------
       tease: scraps. loop: the sample whole. flip: the same sample in another order. open: the record itself. top: everybody. out: it leaves the way it came */
    const FORMS = [
      [['tease', 1], ['loop', 2], ['flip', 1], ['loop', 1, 1], ['open', 1], ['top', 2], ['out', 1]],
      [['open', 1], ['loop', 2], ['flip', 1], ['loop', 1, 1], ['tease', 1], ['top', 2], ['out', 1]],
      [['loop', 1], ['loop', 1, 1], ['open', 1], ['flip', 2], ['tease', 1], ['top', 2], ['out', 1]],
      [['tease', 1], ['flip', 2], ['open', 1], ['loop', 2, 1], ['flip', 1], ['tease', 1], ['top', 2], ['out', 1]],
      [['tease', 1], ['loop', 2], ['open', 1], ['loop', 1, 1], ['flip', 2], ['tease', 1], ['top', 2], ['out', 1]]];
    function story(genre, P, bpm, r, U, odd) {
      /* not five stories told again and again: a way in, a middle that nobody planned, sometimes a breath, everybody, and sometimes a look back before it leaves */
      const own = () => { const club = CLUB.has(genre), way = r.pick(club ? ['tease', 'tease', 'open', 'loop'] : ['tease', 'open', 'loop', 'loop', 'open', 'flip']), mid = []; let prev = way, opens = way === 'open' ? 1 : 0, loops = way === 'loop' ? 1 : 0; const n = 2 + r.int(3); if (way !== 'loop') { mid.push(['loop', 1 + r.int(2)]); prev = 'loop'; loops++; } while (mid.length < n) { const s = r.pick(['loop', 'loop', 'flip', 'flip', 'open', 'tease'].filter((x) => x !== prev && !(x === 'open' && opens) && !(x === 'tease' && mid.length < 2))); if (s === 'open') opens++; if (s === 'loop') loops++; mid.push(s === 'loop' && loops > 1 ? ['loop', 1, 1] : [s, 1]); prev = s; } if (loops < 2) mid.push(['loop', 1, 1]); prev = mid[mid.length - 1][0]; const breath = prev === 'tease' || prev === 'open' ? [] : r() < 0.72 ? [[r() < 0.7 || opens ? 'tease' : 'open', 1]] : []; return [[way, 1], ...mid, ...breath, ['top', 1 + r.int(2)], ...(r() < 0.3 ? [['loop', 1]] : []), ['out', 1]]; };
      const form = (r() < 0.25 ? r.pick(CLUB.has(genre) ? [FORMS[0], FORMS[0], FORMS[3], FORMS[4]] : FORMS) : own()).map(([s, n, big], i) => ({ scene: odd && s === 'open' ? (i ? 'loop' : 'tease') : s, n, big: !!big })), /* a record at another speed, laid open, is another track that walks in */ sec = 240 / bpm, want = (E.MIN_SECONDS && E.MIN_SECONDS[genre] || 180) + r() * 55, len = () => sum(form.map((x) => x.n)) * P * sec, grow = ['loop', 'top', 'loop', 'flip', 'top']; let i = r.int(3), guard = 0;
      while (len() < want && guard++ < 60) { const kind = grow[i++ % grow.length], xs = form.filter((x) => x.scene === kind), x = xs.length ? xs.sort((a, z) => a.n - z.n)[0] : null, cap = kind === 'top' ? Math.ceil(64 / P) : kind === 'flip' ? Math.ceil(32 / P) : Math.ceil(48 / P); if (x && x.n < cap) x.n++; else if (guard > 40) form.find((q) => q.scene === 'top').n++; }
      const Ps = [1, 2, 3, 4].map((k) => k * U).find((x) => x >= 4) || P; if (Ps < P) form.forEach((x, i) => { if (['tease', 'open'].includes(x.scene) && x.n === 1 && r() < 0.35 && i < form.length - 1) x.n = Ps / P; }); /* not every breath is eight bars long */ if (Ps < P) { const over = () => len() > want * 1.3; for (const s of ['tease', 'out', 'open']) if (over()) form.forEach((x) => { if (x.scene === s) { x.n = Ps / P; } }); } while (len() > want * 1.45 && form.some((x) => x.n > 1)) form.filter((x) => x.n > 1).sort((a, z) => z.n - a.n)[0].n--;
      { const least = (E.MIN_SECONDS && E.MIN_SECONDS[genre] || 180) + 2; let g = 0; while (len() < least && g++ < 40) { const xs = form.filter((x) => ['loop', 'flip', 'top'].includes(x.scene)); xs.sort((a, z) => a.n - z.n)[0].n++; } } /* never shorter than he asked for */
      for (let k = 0; k < form.length; k++) if (form[k].scene === 'flip' && form[k].n >= 2) { const h = Math.floor(form[k].n / 2); form.splice(k + 1, 0, Object.assign({}, form[k], { n: form[k].n - h, alt: 1 })); form[k].n = h; k++; }
      const hasDrop = E.GENRES[genre].sections.some((x) => x[0] === 'drop'), big = hasDrop ? 'drop' : 'chorus'; let b = 0; return form.map((x) => { const y = Object.assign(x, { b, bars: x.n * P, type: { tease: b ? 'verse' : 'intro', loop: x.big || hasDrop && b ? big : 'verse', flip: hasDrop ? 'drop' : 'verse', open: 'break', top: big, out: 'outro' }[x.scene] }); b += y.bars; return y; });
    }

    /* ---------- the build ---------- */
    Dig.build = async function (rec, st, o, say) { const first = await Dig.take(rec, st, o, say); if (o.core || o.only || o.takes === 1 || !first.heard) return first; let best = first, low = Y.judge(first.notes, first.scenes, first.bars, first.genre); first.take = 1; first.score = low; for (let i = 2; i <= 4 && low > 0.35; i++) { const next = await Dig.take(rec, st, Object.assign({}, o, { seed: hash(o.seed || 1, 'take', i) }), say), s = Y.judge(next.notes, next.scenes, next.bars, next.genre); if (s < low) { low = s; best = next; next.take = i; next.score = s; next.seed = first.seed; } } return best; };
    Dig.take = async function (rec, st, o, say) {
      const seed = o.seed || 1, r = rng(hash(seed, 'story')), genre = o.genre, probe = E.newSong(genre, { seed }), semis = o.semis || 0, bpm = o.bpm || (genre === rec.genre && rec.kind === 'studio' ? rec.bpm : probe.bpm), f = speed(rec.bpm, bpm, o.only === 'beat'), whole = st.map.length === 1, ph = whole && mod(st.map[0].from, rec.BT) ? mod(st.map[0].from, rec.BT) - rec.BT : 0, off = o.off || {};
      const core = o.only === 'beat', U = unit(rec, st, f, semis, off, ph, core), up = rec.up && rec.up.length ? rec.up[clamp(Math.floor(st.map[0].from / rec.BT + 0.5), 0, rec.bars - 1)] || 0 : 0, key = { root: mod(rec.key.root + up + semis, 12), scale: rec.key.scale }, has = (p) => U.parts[p].length > 0, harm = HARM.filter(has), lead = harm.length > 0, lone = !lead && !has('bass'), BB = lead || lone, low = (p) => p === (lone ? 'beat' : 'bass'); if (!PARTS.some(has)) throw new Error('There is nothing in this piece to build on. Turn a part back on.');
      // the same sample in another order; and if he already chopped it, the other order is the record as it was
      const flips = []; for (let i = 0; i < 2; i++) { const s2 = whole ? Dig.chop(rec, st, null, 0.35 + 0.3 * r(), hash(seed, 'flip', i)) : i ? Dig.chop(rec, st, null, 0.5, hash(seed, 'flip', i)) : Dig.cut(rec, st.map.reduce((a, m) => Math.min(a, m.from), 1e12), st.len); flips.push(unit(rec, s2, f, semis, off, 0, core)); }
      let P = U.bars; { const ks = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => k * U.bars).filter((x) => x >= 8); P = ks.find((x) => x % 4 === 0 && x <= 16) || ks[0]; }
      const scenes = story(genre, P, bpm, r, U.bars, f !== 1 && !o.openAll), bars = sum(scenes.map((x) => x.bars)), last = scenes.length - 1, L = U.bars <= 4 && 4 % U.bars === 0 ? 4 : U.bars === 3 || U.bars === 6 ? 12 : U.bars, tile = (cs) => ({ bars: [...Array(L).keys()].map((i) => Object.assign({}, cs[i % cs.length])) }), CH = chordsIn(rec, U, key, semis), FC = flips.map((u) => chordsIn(rec, u, key, semis)), still = lead && new Set(CH.map((c) => c.root)).size === 1, ways = still ? W.way(E, key, CH[0], [].concat(...harm.map((p) => U.parts[p])), scenes, L, rng(hash(seed, 'way'))) : null;
      const chordRow = (x) => (x.scene === 'flip' && lead ? FC[x.alt ? 1 : 0] : ways && ways[scenes.indexOf(x)] || CH);

      const song = (sd) => { const s = E.newSong(genre, { seed: sd }); s.meter = '4/4'; s.bpm = bpm; s.key = key; s.keyAuto = false; s.noLift = true; s.L = L; s.sections = scenes.map((x, i) => { const q = { id: 'dig' + i, type: x.type, bars: x.bars }; if (lead && chordRow(x) !== CH) q.own = { chords: tile(chordRow(x)) }; return q; }); s.parts.chords.mode = 'yours'; for (const t of E.TYPE_ORDER) E.setUser(s, 'chords', t, tile(CH)); for (const p of PARTS) if (s.parts[p]) s.parts[p].plugin = p === 'beat' ? 'xo' : 'plain'; return s; };
      const notes = (s, p) => { let xs = []; try { xs = E.renderSong(s, p, { polished: true }); } catch (e) { xs = []; } return xs.filter((n) => !n.ks && n.v > 0 && n.t < bars * BT).map((n) => (p === 'beat' ? { t: Math.max(0, Math.round(n.t)), d: 60, lane: n.lane < 8 ? n.lane : 6, v: n.v } : { t: Math.max(0, Math.round(n.t)), d: Math.max(30, Math.round(n.d)), p: Math.round(n.p), v: n.v })).sort((a, z) => a.t - z.t); };
      const sceneAt = (b) => scenes.find((x) => b >= x.b && b < x.b + x.bars) || scenes[last], barOf = (t) => Math.floor((t + 40) / BT);
      const ringOf = (lists, len) => { const m = {}; for (const xs of lists) for (const n of xs) if (n.d >= 170) for (let q = Math.floor(n.t / S16); q <= Math.floor((n.t + n.d - 40) / S16); q++) { const w = len ? mod(q, len / S16) : q; (m[w] = m[w] || new Set()).add(mod(n.p, 12)); } return (t) => m[len ? mod(Math.round(t / S16), len / S16) : Math.round(t / S16)] || new Set(); };
      let ringing = ringOf(harm.map((p) => U.parts[p]), U.len); const against = (n, p) => { for (let q = 0; q < Math.min(n.d, 960); q += S16) { const s = ringing(n.t + q); if (s.has(mod(p + 1, 12)) || s.has(mod(p - 1, 12))) return true; } return false; };
      const starts = new Set([].concat(...harm.filter((p) => p !== 'pad').map((p) => U.parts[p])).map((n) => Math.round(n.t / S16))), clash = (n) => against(n, n.p);

      // two sketches of the band, silently; the one that leaves the sample the most room stays
      let best = null; for (let k = 0; k < 2; k++) { if (say) say(k + 1); await new Promise((q) => setTimeout(q, 0)); const s = song(hash(seed, 'band', k)), beat = notes(s, 'beat'), bass = BB ? notes(s, 'bass') : [], loud = bass.filter((n) => n.v > 45 && n.d > 70 && ['loop', 'top'].includes(sceneAt(barOf(n.t)).scene)), room = loud.length ? loud.filter((n) => !starts.has(Math.round(mod(n.t, U.len) / S16)) || mod(n.t + 30, BT) < 90).length / loud.length : 0.5, bad = loud.length ? loud.filter((n) => n.d >= 170 && clash(n)).length / loud.length : 0, busy = loud.length / Math.max(1, bars * 0.7), sc = room - 2.5 * bad - Math.abs(Math.log2(Math.max(0.5, busy) / 5)) * 0.12; if (!best || sc > best.sc) best = { sc, s, beat, bass }; }
      if (say) say(3); await new Promise((q) => setTimeout(q, 0)); const band = { beat: best.beat, bass: best.bass, melody: notes(best.s, 'melody'), pad: [], chords: [] }; if (!has('pad') && r() < 0.6) band.pad = notes(best.s, 'pad'); const thin = !has('chords') && !has('pad'), inBand = (n) => { const x = sceneAt(barOf(n.t)); return (x.scene === 'top' || x.scene === 'loop' && (!lead || x.big)) && barOf(n.t) >= P; }; if (thin) { best.s.parts.chords.mode = 'machine'; band.chords = notes(best.s, 'chords').filter(inBand); best.s.parts.chords.mode = 'yours'; const room = sum(scenes.filter((x) => x.scene === 'top' || x.scene === 'loop').map((x) => x.bars)); if (band.chords.length < room * 2) band.chords = notes(best.s, 'chords').filter(inBand); }
      const plan = E.soulOn && E.soulOn(best.s) ? E.soulPlan(best.s) : null, cut = null; void plan;

      /* the sample on the tape */
      const T = {}; for (const p of PARTS) { T['n_' + p] = []; T['s_' + p] = []; } const lay = (u, b0, nb, allow, keep, gain) => { for (const p of PARTS) { if (!allow(p)) continue; for (let b = 0; b < nb; b += u.bars) for (const n of u.parts[p]) { const t = b0 * BT + b * BT + n.t; if (t >= (b0 + nb) * BT - 20) continue; if (keep && !keep(p, n, b * BT + n.t)) continue; T['s_' + p].push(Object.assign({}, n, { t, d: Math.min(n.d, (b0 + nb) * BT - t), v: clamp(Math.round(n.v * (gain || 1)), 18, 124) })); } } };
      const PH = 4 % U.bars === 0 || U.bars % 4 === 0 ? 4 : U.bars, lies = (p) => { const g = W.stacks(U.parts[p]), ds = g.map((n) => n.d).sort((a, z) => a - z); return p === 'pad' || g.length <= U.bars * 1.34 && ds[ds.length >> 1] >= 1000 && U.parts[p].length > g.length * 1.6; }, beds = harm.filter(lies), /* a chord that lies still all bar is a pad too, whatever its name */ voicesOf = harm.filter((p) => !beds.includes(p) && U.parts[p].length > 1), throws = [], busyBar = new Set(), keySet = new Set(E.scalePcs(key)), voiceStar = voicesOf.map((p) => [W.star(U.parts[p], U.bars), p]).sort((a, z) => z[0] - a[0]).map((q) => q[1]), cs = (t) => { const x = sceneAt(barOf(t)), cc = chordRow(x); return cc[mod(barOf(t) - x.b, cc.length)]; };
      const seat = (n, ring) => { const pcs = pcsOf(cs(n.t + 30)), pc = (p) => mod(p, 12), rubs = (p) => { for (let q = 0; q < Math.min(n.d, 960); q += S16) { const m = ring(n.t + q); if (m.has(pc(p + 1)) || m.has(pc(p - 1))) return true; } return false; }, strong = n.d >= 170 || Math.round(n.t / S16) % 4 === 0, ok = (p) => keySet.has(pc(p)) && !(n.d >= 110 && rubs(p)) && !(strong && !pcs.includes(pc(p)) && (pcs.includes(pc(p - 1)) || pcs.includes(pc(p + 1)) && pc(p + 1) === pcs[0])); for (let d = 0; d < 7; d++) for (const p of d ? [n.p - d, n.p + d] : [n.p]) if (ok(p)) return p; return n.p; };
      // one voice of the sample gets the hand of Divine Riff; the bars at home stay the sample as it is
      const memos = {}, riffInto = (x, i, who, gait, on, o2, src) => { const u = src || U, mk = who + (src ? 'flip' + flips.indexOf(src) : ''), memo = memos[mk] = memos[mk] || { age: src ? 1 : 0 }; const rr = rng(hash(seed, 'riff', i, who)), k = 's_' + who, ring = ringOf(harm.filter((p) => p !== who).map((p) => T['s_' + p]), 0), a = x.b * BT, end = (x.b + x.bars) * BT; for (const y of W.riff(u.parts[who], x.bars, Object.assign({ memo, unit: u.bars, phrase: PH, gait, rr, set: keySet, cap: bpm >= 112 ? 9 : 11, gap: bpm >= 112 ? 110 : 0, settle: x.scene === 'top', shift: lead ? (b) => { const at = CH[mod(b, CH.length)].root, to = cs((x.b + b) * BT + 60).root, sc = E.scalePcs(key), i = sc.indexOf(at), j = sc.indexOf(to); if (i < 0 || j < 0) return 0; const d = mod(j - i, 7); return d > 3 ? d - 7 : d; } : null }, o2))) { const b = x.b + y.bar, own = new Set(y.own.map((n) => Math.round(n.t / 30) + ':' + n.p)); if (y.home || !on(b)) continue; if (gait !== 'wander') busyBar.add(b); T[k] = T[k].filter((n) => !(n.t >= b * BT - 20 && n.t < (b + 1) * BT - 20)); for (const n of y.notes) { const t = a + n.t; if (t >= end - 20 || t < a) continue; const m = Object.assign({}, n, { t, d: Math.min(n.d, end - t), v: clamp(Math.round(n.v), 18, 122) }); if (who !== 'beat' && !own.has(Math.round((n.t - y.bar * BT) / 30) + ':' + n.p)) m.p = seat(m, ring); T[k].push(m); } } };
      const stroll = (x, i, gait, gain, o2) => { const rr = rng(hash(seed, 'stroll', i)), n = Math.ceil(x.bars / PH), a = x.b, states = [], restAt = n >= 5 ? 2 + rr.int(n - 4) : -1; for (let j = 0; j < n; j++) { let on = voicesOf; if (j && voicesOf.length > 1 && (j < n - 1 || x.scene !== 'top') && states[j - 1] === voicesOf && rr() < 0.55) { const v = rr.pick(voicesOf); on = rr() < 0.5 ? [v] : voicesOf.filter((q) => q !== v); } else if (voicesOf.length === 1 && beds.length && x.scene === 'loop' && j === restAt) on = []; states.push(on); }
        const at = (b) => states[clamp(Math.floor((b - a) / PH), 0, n - 1)]; lay(U, a, x.bars, H, (p, m, t) => !voicesOf.includes(p) || at(a + Math.floor((t + 20) / BT)).includes(p), gain); for (let j = 1; j < n; j++) { const gone = states[j - 1].filter((p) => !states[j].includes(p)); if (gone.length) throws.push([(a + (j - 1) * PH) * BT, (a + j * PH) * BT, (a + j * PH + 1) * BT, gone[0]]); }
        /* the voices take turns: one riffs, the other holds; a short line always walks along */ const odd = rr.int(2); voiceStar.forEach((who, k) => riffInto(x, i, who, gait, (b) => at(b).includes(who) && (voiceStar.length < 2 || U.parts[who].length <= 3.4 * U.bars || (Math.floor((b - a) / PH) + k + odd) % 2 === 0), o2)); };
      // the wolf comes once, and nobody sees it coming: sometimes right before the finale, sometimes in the middle of it
      const wolf = (() => { const rw = rng(hash(seed, 'wolf')), x = scenes.find((q) => q.scene === 'top'), n = Math.floor(x.bars / PH), inside = n >= 4 && rw() < 0.45, b = inside ? x.b + PH * clamp(Math.round(n * (0.4 + 0.3 * rw())), 2, n - 2) : x.b, len = bpm >= 112 ? rw.pick([BT, BT, 2 * BT]) : rw.pick([960, BT, BT]); return b > 1 ? { a: b * BT - len, z: b * BT, b, inside, kind: rw.pick(['granny', 'granny', 'eyes', 'heart', 'howl']) } : null; })();
      const beatIn = {}, bassIn = {}, H = (p) => HARM.includes(p); let warm = false;
      scenes.forEach((x, i) => { const nx = scenes[i + 1], a = x.b, nb = x.bars, rr = rng(hash(seed, 'scene', i)), own = !warm;
        if (x.scene === 'tease') { // scraps of the sample: either piece after piece in time, or voice after voice. Halfway a track there are no scraps: there she wanders
          const pieces = Math.max(4, Math.min(8, U.bars * 2)), pl = U.len / pieces, order = [0, pieces - 1, ...[...Array(pieces - 2).keys()].map((q) => q + 1).sort(() => rr() - 0.5)], way = harm.length > 1 && rr() < 0.4 ? 'voice' : 'time', vs = harm.slice().sort(() => rr() - 0.5), show = (t) => 1 + Math.floor((pieces - 1) * 0.72 * Math.pow(t / (nb * BT), 1.15)); const along = o.openAll && lead && !(CLUB.has(genre) && !i); if (!i) lay(U, a, nb, (p) => lead ? H(p) || along && (p === 'bass' || p === 'beat') : true, (p, n, t) => p === 'beat' && lead && t >= (nb - Math.max(1, Math.round(nb / 4))) * BT ? false : way === 'voice' ? (H(p) ? vs.indexOf(p) <= Math.floor(vs.length * t / (nb * BT)) : t >= nb * BT / 2) : order.indexOf(Math.floor(mod(n.t, U.len) / pl)) < show(t) && order.indexOf(Math.floor(mod(n.t, U.len) / pl)) >= 0, 0.88);
          for (let b = a; b < a + nb; b++) { beatIn[b] = CLUB.has(genre) ? !i || b >= a + nb - Math.max(1, Math.round(nb / 4)) : b >= a + nb - (rr() < 0.5 ? 1 : 2); bassIn[b] = false; } if (i) { stroll(x, i, 'wander', 0.86); x.tiptoe = 1; for (let b = a; b < a + nb; b++) { beatIn[b] = true; bassIn[b] = BB; } if (!lead) lay(U, a, nb, low, null, 0.86); } }
        else if (x.scene === 'loop') { const wait = own ? (i === 0 || o.openAll && lead && has('beat') ? Math.min(nb / 2, P / 2) : 0) : 0, bassWait = own ? Math.min(nb - 1, Math.round(wait + (rr() < 0.5 ? P / 2 : P))) : 0; stroll(x, i, x.big ? rr.pick(['skip', 'run']) : own ? rr.pick(['wander', 'skip']) : 'skip', 1); if (has('beat') && wait) lay(U, a, wait, (p) => p === 'beat', null, 1); if (lone) lay(U, a, nb, low, null, 1); if (has('bass')) lay(U, a, lead ? bassWait : nb, (p) => p === 'bass', null, 1); if (has('bass') && lead && bassWait > 4) riffInto(x, i, 'bass', 'wander', (b) => b < a + bassWait, { cap: 8 }); for (let b = a; b < a + nb; b++) { beatIn[b] = b >= a + wait; bassIn[b] = BB && b >= a + bassWait; } warm = true; }
        else if (x.scene === 'flip') { const fu = flips[x.alt ? 1 : 0], keep = null; lay(fu, a, nb, lead ? H : low, keep, 1); if (voiceStar[0] && fu.parts[voiceStar[0]].length > 1) riffInto(x, i, voiceStar[0], 'skip', () => true, {}, fu); if (has('bass') && own && lead) lay(fu, a, Math.min(nb, P), (p) => p === 'bass', null, 1); for (let b = a; b < a + nb; b++) { beatIn[b] = true; bassIn[b] = BB && (!own || b >= a + P); } warm = true; }
        else if (x.scene === 'open') { // the record around the sample, with its own band
          const span = nb * BT / f, from0 = Math.min(...st.map.map((m) => m.from)), e = Math.ceil((from0 + (whole ? st.len : rec.BT)) / rec.BT - 0.01) * rec.BT; let s0 = i ? e - span : Math.floor(from0 / rec.BT) * rec.BT; s0 = clamp(s0, 0, Math.max(0, rec.bars * rec.BT - span)); const len = Math.min(span, rec.bars * rec.BT - s0), g = Dig.heard(Dig.cut(rec, s0, len), semis), rounds = len > 0 && len < span - 60 ? Math.ceil(span / len - 0.01) : 1; /* his own sample can be a record of one bar: then the needle stays in the groove, and the band treats it as a loop */ if (rounds > 1) x.tiny = 1; for (let m = 0; m < rounds; m++) for (const p of PARTS) { if (off[p] && !o.openAll) continue; for (const n of g.parts[p]) { const t = a * BT + Math.round((n.t + m * len) * f); if (t < (a + nb) * BT - 20) T['s_' + p].push(Object.assign({}, n, { t, d: p === 'beat' ? 60 : Math.max(30, Math.min(Math.round(n.d * f), (a + nb) * BT - t)) })); } }
          for (let b = a; b < a + nb; b++) { beatIn[b] = false; bassIn[b] = false; } x.open = 1; /* where the drummer of the record rests, ours walks on */ if (i) for (let b = a; b < a + nb; b++) if (T.s_beat.filter((n) => n.t >= b * BT - 30 && n.t < (b + 1) * BT - 30).length < 4) beatIn[b] = true; }
        else if (x.scene === 'top') { stroll(x, i, 'run', 1.05, { hot: 0 }); if (!lead) lay(U, a, nb, low, null, 1); for (let b = a; b < a + nb; b++) { beatIn[b] = true; bassIn[b] = BB; } }
        else { const pieces = Math.max(4, Math.min(8, U.bars * 2)), pl = U.len / pieces, order = [0, ...[...Array(pieces - 1).keys()].map((q) => q + 1).sort(() => rr() - 0.5)]; lay(U, a, nb - 1, (p) => lead ? H(p) : low(p), (p, n, t) => order.indexOf(Math.floor(mod(n.t, U.len) / pl)) < pieces - Math.floor((pieces - 1) * t / ((nb - 1) * BT)), 0.92); lay(U, a + nb - 1, 1, (p) => lead ? H(p) : low(p), (p, n) => n.t < 200, 0.92); for (const p of HARM.concat('bass')) T['s_' + p].forEach((n) => { if (n.t >= (a + nb - 1) * BT) n.d = Math.max(n.d, BT - 200); }); for (let b = a; b < a + nb; b++) { beatIn[b] = true; bassIn[b] = BB; } } });
      if (!lead && has('bass') && !o.conduct) scenes.forEach((x, i) => { if (x.scene === 'loop' || x.scene === 'top') riffInto(x, i, 'bass', x.scene === 'top' ? 'run' : 'skip', () => true, { cap: 8 }); });

      const lastBefore = (k, a, z) => { const xs = T[k].filter((n) => n.t >= a - 20 && n.t < z); if (!xs.length) return []; const t = Math.max(...xs.map((n) => n.t)); return xs.filter((n) => n.t > t - 50); };
      throws.forEach(([a, m, z, who]) => { const p = [who].find((q) => has(q) && lastBefore('s_' + q, a, m).length); if (!p) return; const src = lastBefore('s_' + p, a, m), t0 = Math.min(...src.map((n) => n.t)); [360, 720, 1080].forEach((q, j) => src.forEach((n) => { const t = n.t + q; if (t0 + q < z - 60) T['s_' + p].push(Object.assign({}, n, { t, d: Math.min(n.d, 200), v: clamp(Math.round(n.v * [0.62, 0.42, 0.28][j]), 14, 90) })); })); });

      /* a small move at the end of a phrase now and then: the hand on the record. Never a stop */
      const wipe = (a, z, keys) => { for (const k of keys) T[k] = T[k].filter((n) => !(n.t >= a - 20 && n.t < z - 30)).map((n) => (n.t < a && n.t + n.d > a ? Object.assign({}, n, { d: Math.max(30, a - n.t - 6) }) : n)); }, SK = PARTS.map((p) => 's_' + p), cuts = wolf ? [[wolf.a, wolf.z]] : []; let stuckOnce = false;
      scenes.forEach((x, i) => { if (!['loop', 'flip', 'top'].includes(x.scene)) return; let used = 0; for (let e = x.b + P; e <= x.b + x.bars; e += P) { const m = rng(hash(seed, 'move', e)), z = e * BT; if (used || m() > 0.34 || wolf && Math.abs(wolf.z - z) < 2 * BT) continue; used = 1; const mv = !stuckOnce && U.bars >= 2 && m() < 0.35 ? 'stuck' : 'stutter'; if (mv === 'stuck') stuckOnce = true;
          if (mv === 'stutter' && lead) { const src = {}, harm2 = voicesOf.length ? voicesOf : harm; for (const p of harm2) src[p] = U.parts[p].filter((n) => n.t < 230); if (Object.values(src).some((q) => q.length)) { wipe(z - 960, z, SK); [0, 240, 480, 600, 720, 840].slice(m() < 0.5 ? 0 : 2).forEach((q, j) => { for (const p of harm2) for (const n of src[p]) T['s_' + p].push(Object.assign({}, n, { t: z - 960 + q + Math.min(20, n.t), d: q < 480 ? 200 : 100, v: clamp(Math.round(n.v * (0.7 + 0.06 * j)), 18, 122) })); }); } }
          else if (mv === 'stuck' && lead && U.bars >= 2) { const half = U.len / 2, a = z - U.len; if (a >= x.b * BT) { wipe(z - half, z, SK); for (const p of harm) for (const n of U.parts[p]) if (n.t < half) T['s_' + p].push(Object.assign({}, n, { t: z - half + n.t, d: Math.min(n.d, half - n.t) })); } } } });

      /* the new band comes in where it may, and gives way to the sample */
      const padRow = {}, padWay = (x, i) => padRow[i] = padRow[i] || (() => { const rr = rng(hash(seed, 'padway', i)); return x.scene === 'loop' ? (x.big ? rr.pick([[2, 0, 3, 2], [0, 2, 3, 0], [2, 3, 0, 3]]) : rr.pick([[0, 2, 0, 2], [0, 0, 2, 2], [0, 2, 2, 0]])) : x.scene === 'flip' ? rr.pick([[0, 0, 0, 2], [0, 2, 0, 0]]) : rr.pick([[3, 0, 2, 3], [2, 3, 0, 3]]); })(), sungBy = (keys) => { const q = new Set(); keys.forEach((k) => T[k].forEach((n) => q.add(barOf(n.t)))); return q; };
      beds.forEach((bed, no) => { const k = 's_' + bed, sung = sungBy(voicesOf.map((p) => 's_' + p)); if (T[k].length) T[k] = W.pad(T[k], scenes, { phrase: PH, rr: rng(hash(seed, k)), sceneAt, root: (t) => cs(t).root, alone: (b) => voicesOf.length > 0 && !no && !sung.has(b), busy: (b) => busyBar.has(b), keep: (x) => x.scene === 'open', plan: (x, j, n) => { const i = scenes.indexOf(x); if (no) return j % 3 === 1 ? 0 : padWay(x, i)[j % 4] ? 0 : 2; /* two beds never lie on top of each other */ if (x.scene === 'tease') return i || !voicesOf.length || j === n - 1 ? 2 : 0; if (x.scene === 'out') return !voicesOf.length || j === 0 || j === n - 1 ? 2 : 0; const v = padWay(x, i)[j % 4]; return x.scene === 'top' && v && j >= n / 2 ? 3 : v; } }); });
      ringing = ringOf(harm.map((p) => T['s_' + p]), 0);
      { const brk = new Set(T.s_beat.map((n) => Math.round(n.t / S16))); const beats = new Set(T.s_beat.map((n) => Math.floor((n.t + 40) / 480))), open = (t) => !beats.has(Math.floor((t + 40) / 480)) && !cuts.some(([a, z]) => t >= a - 40 && t < z - 40); T.n_beat = band.beat.filter((n) => beatIn[barOf(n.t)] && (!lone || open(n.t) || core && (n.lane >= 4 ? !cuts.some(([a, z]) => n.t >= a - 40 && n.t < z - 40) : n.v < 64 && !brk.has(Math.round(n.t / S16)) && !brk.has(Math.round(n.t / S16) - 1)) || sceneAt(barOf(n.t)).scene === 'tease' || (n.lane < 2 ? true : sceneAt(barOf(n.t)).scene === 'top' && !brk.has(Math.round(n.t / S16))))); } const onChord = (n) => { const c = pcsOf(cs(n.t)); let any = null; for (let d = 0; d < 8; d++) for (const q of d ? [n.p - d, n.p + d] : [n.p]) if (c.includes(mod(q, 12))) { if (!against(n, q)) return q; if (any == null) any = q; } for (let d = 0; d < 7; d++) for (const q of [n.p - d, n.p + d]) if (!against(n, q) && ringing(n.t).has(mod(q, 12))) return q; return any == null ? n.p : any; };
      const light = {}; T.n_beat.forEach((n) => { if (n.lane >= 4 && n.lane !== 7) light[barOf(n.t)] = (light[barOf(n.t)] || 0) + 1; }); /* on tiptoe, and still walking: a bar with hardly any hats keeps its kick */ T.n_beat = T.n_beat.filter((n) => { const x = sceneAt(barOf(n.t)); if (!x.tiptoe || n.lane < 2 && !((light[barOf(n.t)] || 0) >= 5)) return true; return n.lane >= 4 && n.lane !== 7 || n.lane < 2 && (CLUB.has(genre) ? barOf(n.t) >= x.b + x.bars / 2 : mod(n.t + 30, BT) < 90) || n.v < 48; }).map((n) => (sceneAt(barOf(n.t)).tiptoe ? Object.assign({}, n, { v: Math.max(16, Math.round(n.v * 0.84)) }) : n));
      T.n_bass = band.bass.filter((n) => bassIn[barOf(n.t)]).map((n) => (n.d >= 170 && n.v > 45 && clash(n) ? Object.assign({}, n, { p: onChord(n) }) : n)); if (thin) T.n_chords = band.chords.map((n) => (pcsOf(cs(n.t)).includes(mod(n.p, 12)) && !(n.d >= 170 && clash(n)) ? n : Object.assign({}, n, { p: onChord(n) })));
      const topS = scenes.find((x) => x.scene === 'top'), sungT = [].concat(T.s_melody, T.s_answer).map((n) => n.t).sort((a, z) => a - z), near = (t) => { let lo = 0, hi = sungT.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sungT[m] < t - 170) lo = m + 1; else hi = m; } return lo < sungT.length && sungT[lo] < t + 170; }, quiet = [].concat(U.parts.melody, U.parts.answer).length < 2 * U.bars, fitted = (n) => (n.d >= 170 && clash(n) ? Object.assign({}, n, { p: onChord(n) }) : n);
      T.n_melody = band.melody.filter((n) => { const x = sceneAt(barOf(n.t)); return (x.scene === 'top' || x.scene === 'loop' && x.big && quiet) && !near(n.t); }).map(fitted);
      // the tune of this track: the best two bars the band came up with. It answers the sample in the finale, and is announced earlier, a few soft notes more every time
      { const by = {}; band.melody.forEach((n) => { const b = barOf(n.t) & ~1; (by[b] = by[b] || []).push(n); }); const rt = rng(hash(seed, 'tune')), cand = Object.keys(by).map(Number).map((b) => { const xs = by[b], ps = new Set(xs.map((n) => n.p)).size, inTop = sceneAt(b).scene === 'top' ? 0.6 : 0; return { b, xs, sc: (xs.length >= 4 && xs.length <= 14 ? 1 : 0) + Math.min(5, ps) * 0.3 + inTop + 0.2 * rt() - (xs.some((n) => n.t < b * BT + 1000) ? 0 : 1) }; }).filter((c) => c.xs.length >= 3).sort((a, z) => z.sc - a.sc)[0];
        const grown = lead ? W.grow((voicesOf.length ? voicesOf : beds.concat(has('bass') ? 'bass' : [])).map((p) => U.parts[p]), U.bars, { rr: rt, set: keySet }) : null; if (grown && lead) T.n_melody = T.n_melody.filter((n) => { const x = sceneAt(barOf(n.t)); return x.scene === 'top' && barOf(n.t) >= x.b + x.bars * 0.6 && Math.floor((barOf(n.t) - x.b) / PH) % 2 === 0; });
        if (cand || grown) { const phrase = grown || cand.xs.slice().sort((a, z) => a.t - z.t).map((n) => Object.assign({}, n, { t: n.t - cand.b * BT })), turnsOf = W.riff(phrase, 16, { unit: 2, phrase: 4, gait: 'skip', rr: rt, set: keySet, cap: 9, gap: bpm >= 112 ? 110 : 0 }), told = {}, put = (b, m, g, all) => { const full = m >= phrase.length, no = full ? told.n = (told.n || 0) + 1 : 0, said = no > 1 ? (() => { const q = ((no - 1) * 2) % 16, xs = [].concat(turnsOf[q].notes, turnsOf[q + 1].notes).map((n) => Object.assign({}, n, { t: n.t - q * BT })); return xs.length >= 3 ? xs : phrase; })() : phrase; (full ? said : phrase.slice(0, m)).forEach((n, j) => { const y = Object.assign({}, n, { t: b * BT + n.t, v: clamp(Math.round(n.v * g), 20, 118) }); if (barOf(y.t) >= bars || !all && near(y.t) || T.n_melody.some((z) => Math.abs(z.t - y.t) < 110)) return; const strong = n.d >= 170 || j === (full ? said.length : m) - 1 || mod(n.t, 960) < 60; T.n_melody.push(strong ? Object.assign(y, { p: onChord(y) }) : y); }); }, count = (a, z) => T.n_melody.filter((n) => n.t >= a * BT && n.t < z * BT).length;
          scenes.forEach((x, i) => { if (x.scene !== 'top') return; const rr = rng(hash(seed, 'sing', i)); for (let b = x.b; b < x.b + x.bars; b += 4) { const k = (b - x.b) / 4, later = b - x.b >= x.bars / 2; if (count(b, b + 4) >= 7) continue; const at = b + 2; if (at + 2 > x.b + x.bars) continue; if (k % 2 || later || rr() < 0.4) put(at, phrase.length, 0.94, true); else put(at, Math.ceil(phrase.length / 2), 0.84, false); if (later && count(b, b + 2) < 3 && rr() < 0.6) put(b, Math.ceil(phrase.length / 2), 0.8, false); } });
          let k = 0; const spots = []; scenes.forEach((x, i) => { if (x.b >= topS.b || !['loop', 'flip', 'open'].includes(x.scene) || i === 0) return; for (let e = x.b + P; e <= x.b + x.bars; e += P) spots.push(e - 2); }); spots.filter((_, i) => spots.length <= 3 || i % 2 === spots.length % 2).forEach((q) => { k++; put(q, Math.min(phrase.length, 2 + Math.floor(k * 0.8)), 0.46 + 0.05 * Math.min(4, k), true); }); } }
      if (band.pad.length) { T.n_pad = band.pad.filter((n) => sceneAt(barOf(n.t)).scene === 'top').map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.85) })); if (!o.conduct) T.n_pad = W.pad(T.n_pad, scenes, { phrase: PH, rr: rng(hash(seed, 'npad')), sceneAt, root: (t) => cs(t).root, alone: () => false, busy: (b) => busyBar.has(b), keep: () => false, plan: (x, j, n) => (j < n / 3 || j % 3 === 2 ? 0 : 2) }); }
            /* the heart stays, the band moves. In hypnotic styles the bass and the beat hardly ever changed a bar; here they breathe: a note less, a push, a ghost, a pickup into the next phrase.
         Every fourth bar turns, the first one stays home, and half of the turns come back, so it is form and not chance. Styles that already move are left alone. */
      const moving = (xs) => { const by = {}; xs.forEach((n) => { const b = barOf(n.t); (by[b] = by[b] || []).push(Math.round((n.t - b * BT) / S16) + ':' + (n.lane != null ? n.lane : n.p)); }); const v = Object.values(by).map((q) => q.sort().join()); return v.length ? new Set(v).size / v.length : 1; };
      const breathe = (xs, kind) => { if (xs.length < 12 || moving(xs) > 0.4) return xs; const by = {}; xs.forEach((n) => { const b = barOf(n.t); (by[b] = by[b] || []).push(Object.assign({}, n)); }); let hops = 0, seen = 0; for (const x of scenes) { const si = scenes.indexOf(x); for (let b = x.b; b < x.b + x.bars; b++) { let ns = by[b]; if (!ns || ns.length < 2) continue; seen++; const k = (b - x.b) % 4, ph = Math.floor((b - x.b) / 4); if (k === 0 && ph % 2 === 0) continue; const home = rng(hash(seed, kind, si, k, 'home')), rr = rng(hash(seed, kind, si, k, home() < 0.5 ? ph % 2 : ph)), at = (n) => Math.round((n.t - b * BT) / S16), t = (q) => b * BT + q * S16, busy = new Set(ns.map(at)), free = (q) => q > 0 && q < 16 && !busy.has(q), times = k === 3 ? 2 : k === 0 ? 1 : rr() < 0.62 ? 1 : 2;
            for (let e = 0; e < times && ns.length; e++) { if (kind === 'bass') { const weak = ns.filter((n) => at(n) > 0), one = weak.length ? rr.pick(weak) : null, nx = (by[b + 1] || by[b])[0], mv = k === 3 && e === 0 ? rr.pick(['pickup', 'pickup', 'run', 'run', 'oct']) : rr.pick(['drop', 'push', 'echo', 'echo', 'hold', 'push', 'late']); if (mv === 'drop' && ns.length > 2 && one) ns = ns.filter((n) => n !== one); else if (mv === 'push' && one && free(at(one) - 1)) one.t -= S16; else if (mv === 'late' && one && free(at(one) + 1)) one.t += S16; else if (mv === 'echo') { const src = rr.pick(ns), q = at(src) + rr.pick([1, 2, 3]); if (free(q)) { ns.push(Object.assign({}, src, { t: t(q), d: Math.min(src.d, 100), v: Math.round(src.v * 0.72) })); src.d = Math.min(src.d, t(q) - src.t - 8); } } else if (mv === 'hold' && one) { const after = ns.filter((n) => n.t > one.t).sort((p, q) => p.t - q.t)[0]; one.d = Math.max(one.d, Math.min(470, (after ? after.t : (b + 1) * BT) - one.t - 12)); } else if (mv === 'oct' && one && hops < seen * 0.2) { one.p += one.p > 50 ? -12 : 12; hops++; } else if (mv === 'rest') ns = ns.filter((n) => at(n) < 9); else if (mv === 'pickup' || mv === 'run') { const step = rr() < 0.5 ? -2 : rr() < 0.5 ? 2 : -5; for (const [q, up] of mv === 'run' ? [[13, step * 2 === -10 ? -5 : step * 2], [14, step], [15, 0]] : [[14, rr() < 0.5 ? step : 0]]) if (free(q)) { const c = E.SCALES[key.scale] || E.SCALES.minor; let p2 = nx.p + up; for (let g = 0; g < 2 && !c.includes(mod(p2 - key.root, 12)); g++) p2 += up < 0 ? -1 : 1; ns.push({ t: t(q), d: 96, p: p2, v: Math.round(nx.v * (0.66 + 0.1 * (q - 13))) }); } } }
              else { const mv = k === 3 && e === 0 ? rr.pick(['kick', 'lift', 'kick', 'roll']) : rr.pick(['ghost', 'ghost', 'hatout', 'lift', 'perc', 'soft']), has2 = (q, ls) => ns.some((n) => ls.includes(n.lane) && at(n) === q), put = (q, lane, v) => { if (!has2(q, [lane])) ns.push({ t: t(q) + (lane === 2 ? 8 : 0), d: 60, lane, v }); }; if (mv === 'ghost') { const q = rr.pick([3, 6, 7, 9, 10, 13, 15]); if (!has2(q, [2, 3]) && !has2(q - 1, [2, 3])) put(q, 2, 24 + rr.int(20)); } else if (mv === 'hatout') { const hs = ns.filter((n) => n.lane === 4 || n.lane === 5); if (hs.length > 3) { const h = rr.pick(hs); ns = ns.filter((n) => n !== h); } } else if (mv === 'lift') { const q = rr.pick(k === 3 ? [14, 10] : [6, 14, 2]); ns = ns.filter((n) => !(n.lane === 4 && at(n) === q)); if (!has2(q, [5])) put(q, 5, 62 + rr.int(26)); } else if (mv === 'perc') { for (const q of rr.pick([[3, 6], [6, 9, 12], [11, 14], [5, 13]])) put(q, 6, 40 + rr.int(28)); } else if (mv === 'kick') put(rr.pick([14, 15, 11, 7]), 1, 58 + rr.int(26)); else if (mv === 'skip') { ns = ns.filter((n) => !(n.lane < 2 && at(n) >= 12)); put(15, 2, 40 + rr.int(20)); } else if (mv === 'roll') { for (const [q, v] of [[13, 34], [14, 46], [15, 60]]) put(q, 2, v + rr.int(10)); } else ns.forEach((n) => { if (n.lane === 4 && at(n) % 4) n.v = Math.max(16, Math.round(n.v * 0.74)); }); }
              busy.clear(); ns.forEach((n) => busy.add(at(n))); } by[b] = ns; } } return [].concat(...Object.values(by)).sort((p, q) => p.t - q.t); };
      T.n_bass = breathe(T.n_bass, 'bass').map((n) => (n.d >= 170 && n.v > 45 && clash(n) ? Object.assign({}, n, { p: onChord(n) }) : n)); T.n_beat = breathe(T.n_beat, 'beat').filter((n) => !cuts.some(([a, z]) => n.t >= a && n.t < z && n.lane >= 2 && n.lane < 4 && n.v < 50 && lone));
      /* steps into the next phrase: the bass walks towards it instead of waiting for it */
      if (BB && !core) { const rb = rng(hash(seed, 'steps')), scale = (p, d) => { let q = p; for (let k = 0; k < Math.abs(d); k++) { q += Math.sign(d); while (!keySet.has(mod(q, 12))) q += Math.sign(d); } return q; }, add = []; for (let e = PH; e < bars; e++) { const x = sceneAt(e), first = bassIn[e] && !bassIn[e - 1]; if (!bassIn[e] || !first && ((e - x.b) % PH || rb() > 0.62) || x.scene === 'open' || cuts.some(([a, z]) => e * BT > a - 60 && e * BT <= z + 60)) continue; const z = e * BT, nx = T.n_bass.find((n) => n.t >= z - 60 && n.t < z + 500); if (!nx || T.n_bass.some((n) => n.t >= z - 400 && n.t < z - 60)) continue; const dir = rb() < 0.6 ? -1 : 1, steps = first || rb() < 0.5 ? [[-360, 3], [-240, 2], [-120, 1]].slice(rb() < 0.5 ? 1 : 0) : [[-120, 1]]; T.n_bass.forEach((n) => { if (n.t < z + steps[0][0] && n.t + n.d > z + steps[0][0] - 10) n.d = Math.max(40, z + steps[0][0] - n.t - 14); }); steps.forEach(([q, d], j) => add.push({ t: z + q, d: 104, p: scale(nx.p, dir * d), v: clamp(Math.round(nx.v * (0.62 + 0.1 * j)), 30, 104) })); } T.n_bass = T.n_bass.concat(add).sort((a, z) => a.t - z.t); }
      /* the band listens: somebody sings, the bass leans forward, and what one throws the other catches */
      const hear = { scenes, bars, genre, bpm, seed, rng, hash, r: rng(hash(seed, 'listen')), keySet, seat, ringOf, wolf, chord: (t) => pcsOf(cs(t)), root: (t) => cs(t).root }; let heard = null; 
      if (!core) heard = Y.play(T, hear, { sample: U.parts, unit: U.bars, Dig, key, E });
      if (o.only === 'beat') { for (const k in T) if (k !== 'n_beat' && k !== 's_beat') T[k] = []; }
      // no holes: a bar in which nobody plays gets the sample back
      { const occ = new Set(); for (const k in T) T[k].forEach((n) => { for (let b = Math.floor(n.t / BT); b <= Math.floor((n.t + n.d - 1) / BT); b++) occ.add(b); }); for (let b = 0; b < bars - 1; b++) if (!occ.has(b) && !occ.has(b + 1)) { const src = lead ? harm : PARTS.filter(has), full = [...Array(U.bars).keys()].map((q) => mod(b + q, U.bars)).find((q) => src.some((p) => U.parts[p].some((n) => n.t >= q * BT && n.t < (q + 1) * BT))); occ.add(b); for (const p of src) for (const n of U.parts[p]) if (n.t >= full * BT && n.t < (full + 1) * BT) T['s_' + p].push(Object.assign({}, n, { t: b * BT + mod(n.t, BT), d: Math.min(n.d, BT - mod(n.t, BT)) })); } }
      /* every scene leans forward: it starts a little under the end of the one before and grows into the next */
      { const lean = { tease: [0.92, 1], loop: [0.94, 1.03], flip: [0.96, 1.03], top: [0.98, 1.05], out: [1, 0.86] }; for (const k in T) T[k].forEach((n) => { const x = sceneAt(barOf(n.t)), q = lean[x.scene]; if (q) n.v = clamp(Math.round(n.v * (q[0] + (q[1] - q[0]) * clamp((n.t / BT - x.b) / x.bars, 0, 1))), 12, 124); }); }
      if (o.conduct) o.conduct(T, { wolf, scenes, unit: U.bars, P, cuts, chord: (t) => pcsOf(cs(t)), root: (t) => cs(t).root, bars, BT, seed, genre, harm, lead, lone, bpm, key });
      /* the ear, the walk and the wolf */
      const marks = W.stage(T, { only: core ? ['beat'] : null, rec, st, f, semis, off: o.openAll ? {} : off, seed, scenes, PH, U, bars, wolf, voicesOf, lead, Dig, rng, hash, seat, ringOf, keySet, bpm, sceneAt, busyBar });
      W.keepWalking(T, scenes, wolf, bars); if (wolf) { W.prowl(T, wolf, { line: voiceStar[0] ? U.parts[voiceStar[0]] : beds.length ? U.parts[beds[0]] : has('bass') ? U.parts.bass : null, beat: has('beat') ? U.parts.beat : null, bass: BB && !core, root: cs(wolf.z).root, keySet, unit: U.bars, rr: rng(hash(seed, 'prowl')) }); marks.push({ t: wolf.a, text: 'The wolf' }); }
      const mono = (xs) => { const out = []; for (const n of xs.sort((a, z) => a.t - z.t || z.v - a.v)) { const y = out[out.length - 1]; if (y && n.t - y.t < 40) continue; if (y && y.t + y.d > n.t - 6) y.d = Math.max(30, n.t - y.t - 6); out.push(Object.assign({}, n)); } return out; };
      for (const k in T) { T[k] = T[k].filter((n) => n.t >= 0 && n.t < bars * BT - 10).map((n) => Object.assign({}, n, { d: Math.max(20, Math.min(n.d, bars * BT - n.t)) })).sort((a, z) => a.t - z.t); if (k === 'n_bass' || k === 's_bass' || k === 'n_melody') T[k] = mono(T[k]); else { const seen = new Set(); T[k] = T[k].filter((n) => { const q = Math.round(n.t / 20) + ':' + (n.lane != null ? 'l' + n.lane : n.p); if (seen.has(q)) return false; seen.add(q); return true; }); } }
      if (o.only === 'beat') { const near = {}; T.s_beat.forEach((n) => { (near[n.lane] = near[n.lane] || []).push(n.t); }); T.n_beat = T.s_beat.concat(T.n_beat.filter((n) => !(near[n.lane] || []).some((t) => Math.abs(t - n.t) < 60))).sort((a, z) => a.t - z.t); T.s_beat = []; }
      if (!core) { hear.marks = marks; heard.conduct = Y.conduct(T, hear, marks); heard.thread = Y.thread(T, hear); heard.stay = Y.stay(T, hear, marks); heard.drums = Y.drums(T, hear, U.parts.beat, Math.min(2, U.bars), marks); Y.one(T, hear); Y.pocket(T, hear); } else { Y.stay(T, hear, marks); Y.drums(T, hear, U.parts.beat, Math.min(2, U.bars), marks); Y.one(T, hear); }
      return { heard, genre, seed, bpm, key, bars, BT, len: bars * BT, notes: T, scenes: scenes.map((x) => ({ scene: x.scene, b: x.b, bars: x.bars, type: x.type })), from: rec.genre, unit: U.bars, speed: f, song: best.s, lead, marks, wolf, way: ways ? 1 : 0 };
    };

    /* ---------- the track as MIDI: the new band first, then the sample on its own tracks ---------- */
    Dig.TRACKS = [['n_beat', 'Beat'], ['n_bass', 'Bass'], ['n_chords', 'Chords'], ['n_melody', 'Melody'], ['n_pad', 'Pad'], ['s_chords', 'Sample chords'], ['s_melody', 'Sample melody'], ['s_answer', 'Sample answer'], ['s_pad', 'Sample pad'], ['s_bass', 'Sample bass'], ['s_beat', 'Sample beat']];
    Dig.SCENE = { tease: 'Tease', loop: 'The loop', flip: 'Chopped', open: 'The record opens', top: 'All together', out: 'Out' };
    Dig.trackMidi = function (tr, o) { // o: {plugins: {n_beat..}, titles, off, title}
      const files = [], flat = Object.assign({}, tr.song, { sections: [{ id: 'dig', type: 'verse', bars: tr.bars }] }), marks = tr.scenes.map((x) => ({ t: x.b * tr.BT, text: Dig.SCENE[x.scene] })).concat(tr.marks || []).sort((a, z) => a.t - z.t); for (const [k, name] of Dig.TRACKS) { if (!tr.notes[k].length || o.off && o.off[k]) continue; const p = k.slice(2), smp = k[0] === 's', plug = o.plugins[k] || (p === 'beat' ? 'xo' : 'plain'), guitar = p === 'bass' && (E.PLUGINS[plug] || {}).ks, song = Object.assign({}, guitar ? Object.assign({}, tr.song, { sections: tr.scenes.map((x) => { const ds = tr.notes[k].filter((n) => n.t >= x.b * tr.BT - 30 && n.t < (x.b + x.bars) * tr.BT - 30).map((n) => n.d).sort((a, z) => a - z); return { id: 'dig' + x.b, type: ds.length && ds[ds.length >> 1] < 200 ? 'verse' : 'chorus', bars: x.bars }; }) }) : smp ? flat : tr.song); /* a guitar that carries the bass rings open when the notes are long, and is damped when they are short */ if (o.use) o.use(k); song.parts = Object.assign({}, song.parts, { [p]: Object.assign({}, song.parts[p], { plugin: plug }) }); const xs = E.applyMask(song, p, tr.notes[k].map((n) => Object.assign({}, n)), plug, { octave: 0, roles: {}, mode: 'instrument', title: o.titles && o.titles[k] || '' }), kept = xs.filter((n) => n.t < tr.len).map((n) => Object.assign({}, n, { d: Math.min(n.d, tr.len - n.t) })); if ((E.PLUGINS[plug] || {}).ks && p !== 'beat') kept.forEach((n) => { if (n.p > 89) n.p -= 12; }); /* the neck of the Virtual Guitarists ends at F5 */ if (xs.cc) kept.cc = xs.cc; const nm = (o.names && o.names[k] || name) + (plug !== 'plain' && plug !== 'gm' ? ' for ' + E.PLUGINS[plug].name : ''); files.push({ key: k, name: nm, data: E.writeMidi([{ name: nm, channel: p === 'beat' ? 9 : 0, notes: kept }], { bpm: tr.bpm, meter: '4/4', title: (o.title || 'Track') + ' ' + nm, markers: marks }) }); }
      return files; };
    return Dig;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = add; else add(root.Dig, root.DMM);
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Divine Choir Machine, phase 2: the choir joins your orchestra.
   Reads an orchestra MIDI, hears its key, chords, melody and strength, and writes a choir part that
   sings along, answers or carries. Same keyboard zones, same single MIDI out. */
(function (root) {
  const C = root.Choir || (typeof require !== 'undefined' ? require('./choir-engine.js') : null);
  const PPQ = C.PPQ;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- read a MIDI file ----------
  function parse(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); let i = 0;
    const u32 = () => ((b[i++] << 24) | (b[i++] << 16) | (b[i++] << 8) | b[i++]) >>> 0, u16 = () => (b[i++] << 8) | b[i++];
    const vlq = () => { let v = 0, c; do { c = b[i++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80 && i < b.length); return v; };
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'MThd') throw new Error('This is not a MIDI file.');
    i = 4; const hl = u32(), fmt = u16(), ntr = u16(), div = u16(); i = 8 + hl;
    if (div & 0x8000) throw new Error('This MIDI uses SMPTE time; save it with beats and bars.');
    const f = PPQ / div, notes = [], tempos = [], sigs = [], marks = [];
    for (let k = 0; k < ntr && i < b.length; k++) {
      while (i < b.length && String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]) !== 'MTrk') i++;
      if (i >= b.length) break; i += 4; const len = u32(), end = i + len; let t = 0, rs = 0; const open = {};
      while (i < end) {
        t += vlq(); let st = b[i];
        if (st & 0x80) i++; else st = rs;
        if (st === 0xff) { const ty = b[i++], l = vlq(), d = b.subarray(i, i + l); i += l;
          if (ty === 0x51 && l === 3) tempos.push({ t: Math.round(t * f), us: (d[0] << 16) | (d[1] << 8) | d[2] });
          if (ty === 0x58 && l >= 2) sigs.push({ t: Math.round(t * f), num: d[0], den: 1 << d[1] });
          if ((ty === 0x06 || ty === 0x01) && l > 0 && l < 80) { try { marks.push({ t: Math.round(t * f), text: decodeURIComponent(escape(String.fromCharCode.apply(null, d))) }); } catch (e) { marks.push({ t: Math.round(t * f), text: String.fromCharCode.apply(null, d) }); } }
          if (ty === 0x2f) break; continue; }
        if (st === 0xf0 || st === 0xf7) { i += vlq(); continue; }
        rs = st; const hi = st & 0xf0, ch = st & 15;
        if (hi === 0xc0 || hi === 0xd0) { i += 1; continue; }
        const d1 = b[i++], d2 = b[i++];
        if (hi === 0x90 && d2 > 0) { (open[ch * 128 + d1] = open[ch * 128 + d1] || []).push({ t, v: d2 }); }
        else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) { const q = open[ch * 128 + d1]; if (q && q.length) { const o = q.shift(); if (t > o.t) notes.push({ t: Math.round(o.t * f), d: Math.max(1, Math.round((t - o.t) * f)), p: d1, v: o.v, ch, trk: k }); } }
      }
      i = end;
    }
    notes.sort((a, b2) => a.t - b2.t || a.p - b2.p); tempos.sort((a, b2) => a.t - b2.t);
    return { fmt, notes, marks, tempos: tempos.length ? tempos : [{ t: 0, us: 500000 }], sig: sigs.sort((a, b2) => a.t - b2.t)[0] || { num: 4, den: 4 } };
  }

  const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (h, prof, r) => { let mh = 0, mp = 0; for (let k = 0; k < 12; k++) { mh += h[k]; mp += prof[k]; } mh /= 12; mp /= 12; let n = 0, a = 0, c = 0; for (let k = 0; k < 12; k++) { const x = h[(k + r) % 12] - mh, y = prof[k] - mp; n += x * y; a += x * x; c += y * y; } return n / Math.sqrt(a * c || 1); };

  // ---------- listen to the orchestra ----------
  function analyse(M) {
    const all = M.notes.filter((n) => n.ch !== 9);
    if (!all.length) throw new Error('No notes found in this MIDI (drums only?).');
    const barT = Math.round(M.sig.num * (4 / M.sig.den) * PPQ), endT = Math.max(...all.map((n) => n.t + n.d));
    const bars = Math.max(1, Math.ceil((endT - 10) / barT)), segT = M.segT || (M.sig.num % 2 === 0 && M.sig.num >= 4 ? barT / 2 : barT);
    const h = new Array(12).fill(0); for (const n of all) h[n.p % 12] += n.d * n.v;
    let best = { s: -9 }; for (let r = 0; r < 12; r++) { const a = corr(h, KMAJ, r), m = corr(h, KMIN, r); if (a > best.s) best = { s: a, tonic: r, minor: false }; if (m > best.s) best = { s: m, tonic: r, minor: true }; }
    const scale = (best.minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11]).map((x) => (x + best.tonic) % 12);
    // chords, one per half bar (or per bar in threes)
    const nSeg = Math.ceil(bars * barT / segT), segs = [];
    for (let s = 0; s < nSeg; s++) {
      const a = s * segT, z = a + segT, w = new Array(12).fill(0), bw = new Array(12).fill(0); let tot = 0, low = 999;
      for (const n of all) { const o = Math.min(z, n.t + n.d) - Math.max(a, n.t); if (o <= 0) continue; const x = o * n.v; w[n.p % 12] += x; tot += x; if (n.p < low) low = n.p; }
      for (const n of all) { const o = Math.min(z, n.t + n.d) - Math.max(a, n.t); if (o > 0 && n.p <= low + 7) bw[n.p % 12] += o * n.v; }
      if (tot < segT * 20) { segs.push(null); continue; }
      let pick = null;
      for (let r = 0; r < 12; r++) for (const [q, iv, pen] of [['', [0, 4, 7], 0], ['m', [0, 3, 7], 0], ['dim', [0, 3, 6], 0.15]]) {
        const pcs = iv.map((x) => (x + r) % 12); let sc = 0; for (let k = 0; k < 12; k++) sc += pcs.includes(k) ? w[k] : -0.35 * w[k];
        sc = sc / tot + 0.5 * bw[r] / (tot || 1) + (pcs.every((p) => scale.includes(p)) ? 0.12 : 0) - pen;
        if (!pick || sc > pick.sc) pick = { sc, root: r, q, pcs };
      }
      segs.push(pick);
    }
    // the tune: the highest line, at most one note per slot
    const bpm0 = 60000000 / M.tempos[0].us, slot = bpm0 > 100 ? PPQ : PPQ / 2, mel = [];
    const hiNotes = all.filter((n) => n.p >= 55);
    for (let a = 0; a < bars * barT; a += slot) {
      const st = hiNotes.filter((n) => n.t >= a && n.t < a + slot && n.d >= slot / 3);
      let n = st.length ? st.reduce((x, y) => (y.p > x.p ? y : x)) : null;
      if (!n) { const prev = mel[mel.length - 1]; if (prev && prev.src.t + prev.src.d > a + slot / 2) { prev.d += slot; continue; } continue; }
      const prev = mel[mel.length - 1]; if (prev && prev.p === n.p && prev.t + prev.d >= a - 2 && n.t > prev.src.t + prev.src.d - 10) { mel.push({ t: a, d: slot, p: n.p, v: n.v, src: n }); continue; }
      if (prev && prev.t + prev.d > a) prev.d = a - prev.t;
      mel.push({ t: a, d: Math.min(slot, n.t + n.d - a) > 0 ? slot : slot, p: n.p, v: n.v, src: n });
    }
    for (let k = 0; k + 1 < mel.length; k++) { const a = mel[k], b2 = mel[k + 1]; const realEnd = a.src.t + a.src.d; a.d = Math.max(slot / 2, Math.min(b2.t - a.t, Math.max(a.d, realEnd - a.t))); }
    // strength per bar
    const dens = [], vel = []; for (let k = 0; k < bars; k++) { const on = all.filter((n) => n.t >= k * barT && n.t < (k + 1) * barT); dens.push(on.length); vel.push(on.length ? on.reduce((s, n) => s + n.v, 0) / on.length : 0); }
    const md = Math.max(1, ...dens), dyn = dens.map((d, k) => (d ? clamp(0.25 + 0.45 * (vel[k] / 127) + 0.35 * (d / md), 0.2, 1) : 0));
    const melCover = []; for (let k = 0; k < bars; k++) { let c = 0; for (const n of mel) { const o = Math.min((k + 1) * barT, n.t + n.d) - Math.max(k * barT, n.t); if (o > 0) c += o; } melCover.push(c / barT); }
    return { barT, bars, segT, segs, mel, slot, dyn, dens: dens.map((d) => d / md), melCover, tonic: best.tonic, minor: best.minor, scale, endT };
  }

  function rangesFor(Z, men, women) {
    if (men && women) return [['S', Z.womenLo - 3, Z.womenHi], ['A', Z.menHi + 3, Z.womenLo + 5], ['T', Z.menLo + 8, Z.womenLo - 4], ['B', Z.menLo, Z.menHi + 4]];
    if (women) return [['S', Z.womenLo + 3, Z.womenHi], ['A', Z.womenLo, Z.womenHi - 5]];
    return [['T', Z.menLo + 5, Z.menHi], ['B', Z.menLo, Z.menHi - 5]];
  }
  // the best way to sing a chord: little movement, root in the bass, all tones present, no crossing
  function voice(ch, rg, prev, maxTop) {
    const cand = rg.map(([, lo, hi], k) => { const c = []; const top = k === 0 && maxTop != null ? Math.min(hi, maxTop) : hi; for (let p = lo; p <= top; p++) if (ch.pcs.includes(p % 12)) c.push(p); return c.length ? c : [clamp(lo, lo, top)]; });
    let best = null; const cur = [];
    const go = (k) => {
      if (k === rg.length) {
        let sc = 0; for (let j = 0; j < cur.length; j++) { const pv = prev && prev[j]; sc += pv ? Math.abs(cur[j] - pv) * 1.2 : 0; if (j && cur[j] >= cur[j - 1]) sc += 50; if (j && j < cur.length - 1 && cur[j - 1] - cur[j] > 12) sc += 8; }
        const pcs = new Set(cur.map((p) => p % 12)); for (const p of ch.pcs) if (!pcs.has(p)) sc += p === ch.pcs[1] ? 14 : 6;
        if (rg[rg.length - 1][0] === 'B' || rg.length === 2) { if (cur[cur.length - 1] % 12 !== ch.root) sc += 9; }
        if (!best || sc < best.sc) best = { sc, v: cur.slice() }; return;
      }
      for (const p of cand[k]) { if (k && p >= cur[k - 1]) continue; cur[k] = p; go(k + 1); } if (k && !best && cand[k].length) { cur[k] = cand[k][0]; go(k + 1); }
    };
    go(0); return best ? best.v : rg.map(([, lo, hi]) => (lo + hi) >> 1);
  }
  const intoRange = (p, lo, hi, near) => { let x = p; while (x < lo) x += 12; while (x > hi) x -= 12; if (near != null) { if (x - 12 >= lo && Math.abs(x - 12 - near) < Math.abs(x - near)) x -= 12; if (x + 12 <= hi && Math.abs(x + 12 - near) < Math.abs(x - near)) x += 12; } return clamp(x, lo, hi); };
  const snapTo = (p, pcs) => { for (let d = 0; d < 7; d++) { if (pcs.includes(((p + d) % 12 + 12) % 12)) return p + d; if (pcs.includes(((p - d) % 12 + 12) % 12)) return p - d; } return p; };

  // ---------- the choir joins: it hears the story of the orchestra and tells its own along with it ----------
  const ROLE_TEXT = { rest: 'the orchestra alone', pad: 'held chords', padHigh: 'women hold, high and soft', padLow: 'men hold, low and dark', tune: 'the choir sings the tune', unison: 'the tune in octaves', answer: 'the choir answers', canon: 'canon, the men follow', call: 'a leader calls, the choir answers', stabs: 'rhythm on the chords', drone: 'men drone, women chant', tutti: 'everyone, full voice', finale: 'finale, the last chord held' };
  const POOLS = {
    film: ['padHigh', 'padLow', 'unison', 'answer', 'pad', 'tune', 'padHigh'],
    gospel: ['call', 'stabs', 'pad', 'call', 'tune'],
    baroque: ['tune', 'pad', 'answer', 'canon', 'stabs'],
    polyphony: ['canon', 'pad', 'answer', 'padHigh', 'tune'],
    gregorian: ['unison', 'drone', 'answer', 'unison', 'padLow']
  };
  const MODES = { story: 'Story' };

  function follow(bytes, o) {
    o = o || {}; const Z = Object.assign({}, C.ZONES, o.zones || {}), style = POOLS[o.style] ? o.style : 'film';
    let men = o.men !== false, women = o.women !== false; if (!men && !women) men = women = true; const both = men && women;
    const M = parse(bytes), A = analyse(M), R = rng(o.seed || 7), pick = (a) => a[Math.floor(R() * a.length)], chance = (p) => R() < p;
    const barT = A.barT, bars = A.bars, out = [];
    const add = (t, d, p, v, vc, lead) => { t = Math.round(t); d = Math.round(d); if (d > 40 && t < A.endT) out.push({ t, d: Math.min(d, A.endT + barT - t), p, v: clamp(v, 0.08, 1), voice: vc, lead: !!lead }); };
    const chAt = (t) => A.segs[Math.floor(t / A.segT)];
    const color = (ch) => { if (!ch) return ch; const pcs = ch.pcs.slice(), r = ch.root;
      if (style === 'gospel') { if (ch.q === '' && r === (A.tonic + 7) % 12) pcs.push((r + 10) % 12); else if (ch.q === 'm') pcs.push((r + 10) % 12); else if (ch.q === '') pcs.push((r + 2) % 12); }
      if (style === 'film' && ch.q !== 'dim' && chance(0.3)) pcs.push((r + 2) % 12);
      return { root: r, q: ch.q, pcs }; };

    // ----- the sections of the orchestra: its own markers, or blocks of bars -----
    let secs = [];
    const mk = []; for (const m of M.marks.slice().sort((a, b) => a.t - b.t)) { const bar = Math.round(m.t / barT), text = m.text.replace(/\s+/g, ' ').trim(); if (!text || bar >= bars - 1) continue; const last = mk[mk.length - 1]; if (last && (last.bar === bar || last.text === text)) continue; mk.push({ bar, text }); }
    if (mk.length >= 2) { if (mk[0].bar > 0) mk.unshift({ bar: 0, text: 'Opening' }); mk.forEach((m, k) => secs.push({ from: m.bar, to: k + 1 < mk.length ? mk[k + 1].bar : bars, label: m.text })); }
    else { const L = bars >= 48 ? 8 : 4; for (let b = 0; b < bars; b += L) secs.push({ from: b, to: Math.min(bars, b + L), label: 'Bars ' + (b + 1) + ' to ' + Math.min(bars, b + L) }); }
    secs = secs.filter((s) => s.to > s.from); for (let k = secs.length - 1; k > 0; k--) if (secs[k].to - secs[k].from < 2) { secs[k - 1].to = secs[k].to; secs.splice(k, 1); }
    if (secs.length > 1 && secs[0].to - secs[0].from < 3) { secs[1].from = 0; secs.shift(); }
    // a long section is two chapters
    const split = []; for (const s of secs) { if (s.to - s.from >= 20) { const h = s.from + Math.round((s.to - s.from) / 8) * 4; split.push({ from: s.from, to: h, label: s.label }, { from: h, to: s.to, label: s.label + ', later' }); } else split.push(s); } secs = split;
    for (const s of secs) { const d = A.dyn.slice(s.from, s.to), c = A.melCover.slice(s.from, s.to); s.dyn = d.reduce((a, x) => a + x, 0) / d.length || 0; s.cover = c.reduce((a, x) => a + x, 0) / c.length || 0;
      const sg = A.segs.slice(Math.floor(s.from * barT / A.segT), Math.ceil(s.to * barT / A.segT)).filter(Boolean); s.minor = sg.length ? sg.filter((x) => x.q !== '').length / sg.length > 0.55 : false; }

    // ----- the story: silence first, a climax where the orchestra is strongest, a held last chord -----
    const n = secs.length, roles = new Array(n).fill(null);
    let cl = n - 1; if (n >= 3) { let best = -1; for (let k = Math.floor(n * 0.4); k < n - 1; k++) { const sc = secs[k].dyn + 0.25 * k / (n - 1); if (sc > best) { best = sc; cl = k; } }
      if (secs[n - 2].label === secs[n - 1].label.replace(', later', '')) cl = n - 2; }
    roles[n - 1] = 'finale';
    if (cl < n - 1) { const all = secs.reduce((a, s) => a + s.to - s.from, 0), cap = Math.max(16, all * 0.16); let used = 0;
      for (let k = n - 2; k >= cl; k--) { const L = secs[k].to - secs[k].from; if (k !== cl && used + L > cap) { cl = k + 1; break; } roles[k] = 'tutti'; used += L; } }
    if (n >= 4) roles[0] = 'rest'; else if (!roles[0]) roles[0] = both ? 'padHigh' : 'pad';
    let rested = n < 4;
    for (let k = 1; k < n; k++) { if (roles[k]) continue;
      const s = secs[k], c = POOLS[style].slice();
      if (s.minor) c.push(both ? 'padLow' : 'pad', both ? 'padLow' : 'pad', style === 'gospel' ? 'pad' : 'unison');
      if (s.dyn < 0.45) c.push('padHigh', 'pad'); if (s.cover < 0.35) c.push('answer', 'answer');
      if (k === cl - 1) c.push(style === 'gospel' ? 'stabs' : 'tune', 'tune');
      const fresh = c.filter((x) => x !== roles[k - 1] && x !== roles[k - 2]); let r = pick(fresh.length ? fresh : c.filter((x) => x !== roles[k - 1])) || 'pad';
      if (!rested && n >= 6 && k >= 3 && k < cl - 1 && roles[k - 1] !== 'rest' && chance(0.3)) { r = 'rest'; rested = true; }
      roles[k] = r; }
    if (n >= 4) {
      secs.forEach((s, k) => { if (k < cl && /^\d+\. /.test(s.label)) roles[k] = 'rest'; });
      const want = o.silence == null ? 0.3 : o.silence, total = secs.reduce((a, s) => a + s.to - s.from, 0);
      const quiet = () => secs.reduce((a, s, k) => a + (roles[k] === 'rest' ? s.to - s.from : 0), 0) / total;
      const cand = secs.map((s, k) => k).filter((k) => k > 0 && k < cl - 1 && roles[k] !== 'rest').sort((a, b) => (/minuet|scherzo|waltz|march|trio|da capo/i.test(secs[b].label) - /minuet|scherzo|waltz|march|trio|da capo/i.test(secs[a].label)) || secs[a].dyn - secs[b].dyn);
      for (const k of cand) { if (quiet() >= want) break; if (roles[k - 1] === 'rest' || roles[k + 1] === 'rest') continue; roles[k] = 'rest'; }
    }
    // a song is not a symphony: the choir knows verse from chorus
    // a song is not a symphony: the band owns the verses, the choir saves itself for the chorus, the break and the end
    const half = new Array(n).fill(false);
    if (o.song) {
      const type = (s) => (s.label.toLowerCase().match(/intro|verse|prechorus|chorus|build|drop|break|bridge|outro|fill/) || ['verse'])[0];
      const isCh = (s) => ['chorus', 'drop'].includes(type(s));
      const chIdx = secs.map((s, k) => (isCh(s) ? k : -1)).filter((k) => k >= 0), lastCh = chIdx[chIdx.length - 1], firstCh = chIdx[0];
      const lastBuild = secs.map((s, k) => (['prechorus', 'build'].includes(type(s)) && k < lastCh ? k : -1)).filter((k) => k >= 0).pop();
      secs.forEach((s, k) => { const t = type(s);
        if (t === 'intro' || t === 'fill' || t === 'verse') roles[k] = 'rest';
        else if (t === 'prechorus' || t === 'build') roles[k] = k === lastBuild ? (style === 'gospel' ? 'stabs' : 'unison') : 'rest';
        else if (isCh(s)) { roles[k] = k === firstCh || (secs[k - 1] && isCh(secs[k - 1]) && k - 1 === firstCh) ? (style === 'gospel' ? 'stabs' : 'tune') : 'tutti'; if (k === firstCh) half[k] = true; }
        else if (t === 'break' || t === 'bridge') roles[k] = pick(style === 'gregorian' ? ['drone', 'unison'] : style === 'gospel' ? ['call', 'padHigh'] : ['padHigh', 'unison', 'canon']);
        else if (t === 'outro') roles[k] = 'finale'; });
      if (!roles.includes('finale')) roles[n - 1] = 'finale';
      // never more than about 45 percent of the song
      const total = secs.reduce((a, s) => a + s.to - s.from, 0), used = () => secs.reduce((a, s, k) => a + (roles[k] === 'rest' ? 0 : (s.to - s.from) * (half[k] ? 0.5 : 1)), 0);
      const order = secs.map((s, k) => k).filter((k) => roles[k] !== 'rest' && roles[k] !== 'finale').sort((a, b) => (['prechorus', 'build'].includes(type(secs[b])) - ['prechorus', 'build'].includes(type(secs[a]))) || (isCh(secs[a]) - isCh(secs[b])) || (b === lastCh) - (a === lastCh));
      for (const k of order) { if (used() <= total * 0.45) break; if (k === lastCh) continue; if (isCh(secs[k]) && !half[k]) half[k] = true; else roles[k] = 'rest'; }
    }
    const fit = (r) => { if (both) return r; if (men) return { padHigh: 'pad', padLow: 'pad', canon: 'tune', drone: 'unison' }[r] || r; return { padLow: 'pad', drone: 'unison', canon: 'tune' }[r] || r; };
    secs.forEach((s, k) => { s.role = fit(roles[k]); s.start = s.from; if (['pad', 'padHigh', 'padLow', 'unison', 'tune'].includes(s.role) && s.to - s.from >= 12 && k > 0 && chance(0.35)) s.start = s.from + Math.floor((s.to - s.from) / 8) * 4; });
    if (o.song) secs.forEach((s, k) => { s.start = half[k] && s.to - s.from >= 4 ? s.from + Math.max(2, Math.floor((s.to - s.from) / 4) * 2) : s.from; });

    // ----- the voices -----
    const rgFull = rangesFor(Z, men, women), rgMen = rangesFor(Z, true, false), rgWom = rangesFor(Z, false, true);
    const phraseOf = (t, from) => Math.floor((t - from * barT) / (4 * barT));
    const blocksIn = (from, to) => { const r = []; for (let s = Math.floor(from * barT / A.segT); s < Math.ceil(to * barT / A.segT); s++) { const ch = A.segs[s]; if (!ch) continue; const t = s * A.segT, last = r[r.length - 1];
      if (last && last.ch.root === ch.root && last.ch.q === ch.q && last.t + last.d === t && phraseOf(t, from) === phraseOf(last.t, from)) last.d += A.segT; else r.push({ t, d: A.segT, ch: color(ch) }); } return r; };
    // held chords: a note that stays in the next chord is held, not sung again; a breath only where the phrase ends
    const pad = (from, to, rg, mul, capFn, hold) => {
      const bl = blocksIn(from, to); let prev = null; const cur = rg.map(() => null);
      const flush = (k) => { const c = cur[k]; if (c) add(c.t, c.e - c.t, c.p, c.v, rg[k][0]); cur[k] = null; };
      for (const b of bl) {
        const cap = capFn ? capFn(b) : null, r2 = rg.map(([nm, lo, hi], k) => [nm, lo, k === 0 && cap != null ? Math.max(lo, Math.min(hi, cap)) : hi]);
        const v = voice(b.ch, r2, prev); prev = v; const ph = phraseOf(b.t, from), endP = (from + (ph + 1) * 4) * barT, e = b.t + b.d, brk = hold ? false : e >= Math.min(endP, to * barT);
        v.forEach((p, k) => { const c = cur[k]; const dy = (A.dyn[Math.floor(b.t / barT)] || 0.3) * mul;
          if (c && c.p === p && c.e === b.t && c.ph === ph) { c.e = e; c.v = Math.max(c.v, dy); } else { flush(k); cur[k] = { t: b.t, e, p, v: dy, ph }; }
          if (brk) { cur[k].e -= 110; flush(k); } });
      }
      rg.forEach((_, k) => flush(k));
    };
    // the tune of the orchestra, simplified to what a choir can sing
    const bpmAt = (t) => { let us = M.tempos[0].us; for (const tp of M.tempos) { if (tp.t > t) break; us = tp.us; } return 60000000 / us; };
    const unitAt = (t) => { const b = bpmAt(t); return b < 72 ? PPQ / 2 : b < 110 ? PPQ : 2 * PPQ; };
    const tuneIn = (from, to) => { const r = [], unit = unitAt(from * barT); for (let t = from * barT; t < to * barT; t += unit) { const m = A.mel.find((x) => x.t <= t && x.t + x.d > t); if (!m) continue; const l = r[r.length - 1];
      if (l && l.p === m.p && l.t + l.d === t && m.t < t) l.d += unit; else r.push({ t, d: unit, p: m.p }); } return r; };
    const place = (tn, lo, hi, from) => { let near = null; return tn.map((x) => { const p = intoRange(x.p, lo, hi, near); near = p; const ph = phraseOf(x.t, from), endP = (from + (ph + 1) * 4) * barT; return { t: x.t, d: x.t + x.d >= endP - 10 ? Math.max(60, endP - x.t - 110) : x.d - 15, p }; }); };
    const sing = (tn, vc, v, lead) => { for (const x of tn) add(x.t, x.d, x.p, (A.dyn[Math.floor(x.t / barT)] || 0.4) * v, vc, lead); };
    const stabsOn = (from, to, rg, mul) => { let prev = null; for (const b of blocksIn(from, to)) { const D = b.d / PPQ; let rh = D >= 3.5 ? pick([[1.5, 1.5, 1], [0.5, 1, 0.5, 2], [1, 1, 2], [1.5, 0.5, 2]]) : D >= 1.5 ? pick([[0.75, 0.75, 0.5], [1.5, 0.5], [1, 1], [0.5, 1, 0.5]]) : [D];
      const tot = rh.reduce((a, x) => a + x, 0); rh = rh.map((x) => x * b.d / tot); const v = voice(b.ch, rg, prev); prev = v; let t = b.t;
      rh.forEach((du, k) => { v.forEach((p, j) => add(t, du * 0.8, p, (A.dyn[Math.floor(t / barT)] || 0.5) * mul + (k === 0 ? 0.08 : 0), rg[j][0], j === 0)); t += du; }); } };

    for (let k = 0; k < n; k++) {
      const s = secs[k], from = s.start, to = s.to, role = s.role;
      const topLow = (tn) => (b) => { const inB = tn.filter((x) => x.t < b.t + b.d && x.t + x.d > b.t); return inB.length ? Math.min(...inB.map((x) => x.p)) - 3 : null; };
      if (role === 'rest') continue;
      if (role === 'pad') pad(from, to, rgFull, 0.72);
      else if (role === 'padHigh') pad(from, to, rgWom, 0.6);
      else if (role === 'padLow') pad(from, to, rgMen, 0.68);
      else if (role === 'tune' || role === 'tutti') { const top = rgFull[0], tn = place(tuneIn(from, to), top[1], top[2], from); sing(tn, top[0], role === 'tutti' ? 1 : 0.85, true); if (rgFull.length > 1) pad(from, to, rgFull.slice(1), role === 'tutti' ? 0.9 : 0.72, topLow(tn)); }
      else if (role === 'unison') { const raw = tuneIn(from, to); if (women) sing(place(raw, men ? Z.womenLo - 3 : rgWom[0][1], men ? Z.womenHi - 2 : rgWom[0][2], from), 'S', 0.8, true); if (men) sing(place(raw, Z.menLo + 5, Z.menHi + (women ? 4 : 0), from), 'T', 0.8, !women); }
      else if (role === 'drone') { const tn = place(tuneIn(from, to), men ? Z.womenLo - 3 : rgWom[0][1], men ? Z.womenHi - 2 : rgWom[0][2], from); if (women) sing(tn, 'S', 0.75, true); const dp = Z.menLo + ((A.tonic - Z.menLo) % 12 + 12) % 12;
        for (let b = from; b < to; b += 4) { const e = Math.min(to, b + 4); add(b * barT, (e - b) * barT - 110, dp, (A.dyn[b] || 0.4) * 0.6, 'B'); if (dp + 7 <= Z.menHi) add(b * barT, (e - b) * barT - 110, dp + 7, (A.dyn[b] || 0.4) * 0.5, 'T'); } }
      else if (role === 'canon') { const top = rgWom[0], tn = place(tuneIn(from, to), top[1], top[2], from); sing(tn, 'S', 0.8, true); const T = rgMen[0]; let prevF = null;
        for (const x of tn) { const t = x.t + barT; if (t + 60 >= to * barT) continue; const ch = chAt(t); let p = intoRange(x.p - 24, T[1], T[2], prevF); if (ch) p = clamp(snapTo(p, ch.pcs), T[1], T[2]); prevF = p; add(t, Math.min(x.d, to * barT - t - 110), p, (A.dyn[Math.floor(t / barT)] || 0.4) * 0.72, 'T', true); }
        pad(from, to, [rgMen[1]], 0.55); }
      else if (role === 'answer') {
        const gaps = []; for (let b = from + 1; b < to; b++) if ((A.melCover[b] < 0.3 || A.dens[b] < 0.3) && A.segs[Math.floor(b * barT / A.segT)]) gaps.push(b);
        const at = gaps.length >= Math.max(1, (to - from) / 8) ? gaps : []; if (!at.length) for (let b = from + 3; b < to; b += 4) at.push(b);
        let turn = chance(0.5) ? 'women' : 'men';
        for (const b of at) { const g = both ? turn : men ? 'men' : 'women'; turn = turn === 'men' ? 'women' : 'men'; const rg = g === 'men' ? rgMen : rgWom;
          let src = b - 1; while (src > from && A.melCover[src] < 0.3) src--; const off = (b - src) * barT; let near = null; const tops = [];
          for (const x of tuneIn(src, src + 1)) { const t = x.t + off; const ch = chAt(t); if (!ch) continue; const p = clamp(snapTo(intoRange(x.p, rg[0][1], rg[0][2], near), ch.pcs), rg[0][1], rg[0][2]); near = p; tops.push(p); add(t, Math.min(x.d - 15, (b + 1) * barT - t - 110), p, (A.dyn[src] || 0.5) * 0.85, rg[0][0], true); }
          pad(b, b + 1, [rg[1]], 0.6, tops.length ? () => Math.min(...tops) - 3 : null); } }
      else if (role === 'call') {
        for (let b = from; b < to; b += 4) { const e = Math.min(to, b + 4), mid = Math.min(e, b + 2), g = both ? (((b - from) / 4) % 2 ? 'men' : 'women') : men ? 'men' : 'women', L = g === 'men' ? rgMen[0] : rgWom[0];
          sing(place(tuneIn(b, mid), L[1], L[2], b), L[0], 0.9, true); if (e > mid) stabsOn(mid, e, rgFull, 0.85); } }
      else if (role === 'stabs') stabsOn(from, to, rgFull, 0.85);
      else if (role === 'finale') { const hold = Math.max(from, to - 2); if (hold > from) { const top = rgFull[0], tn = place(tuneIn(from, hold), top[1], top[2], from); sing(tn, top[0], 1, true); if (rgFull.length > 1) pad(from, hold, rgFull.slice(1), 0.9, topLow(tn)); }
        let last = null; for (let sgi = Math.ceil(to * barT / A.segT) - 1; sgi >= 0 && !last; sgi--) last = A.segs[sgi];
        if (last) { const v = voice(color(last), rgFull, null); const t0 = hold * barT, d0 = Math.max(barT, A.endT - t0 + barT / 2); v.forEach((p, j) => add(t0, d0, p, Math.max(0.75, A.dyn[hold] || 0.7), rgFull[j][0], j === 0)); } }
    }
    // the last pass: the choir listens to what the orchestra really plays and moves away from a half-step rub
    const orch = M.notes.filter((x) => x.ch !== 9), SL = PPQ / 2, grid = new Map();
    for (const x of orch) for (let t = Math.ceil(x.t / SL) * SL; t < x.t + x.d; t += SL) { let g = grid.get(t); if (!g) grid.set(t, (g = new Array(12).fill(0))); g[x.p % 12] += x.d >= PPQ ? 2 : 1; }
    const lim = {}; for (const rg of [rgFull, rgMen, rgWom]) for (const [nm, lo, hi] of rg) { const l = lim[nm]; lim[nm] = l ? [Math.min(l[0], lo), Math.max(l[1], hi)] : [lo, hi]; }
    const rubOf = (p, n) => { let r = 0, c = 0; for (let t = Math.ceil(n.t / SL) * SL; t < n.t + n.d; t += SL) { const g = grid.get(t); if (!g) continue; c++; const pc = ((p % 12) + 12) % 12; r += (g[(pc + 1) % 12] + g[(pc + 11) % 12]) / Math.max(1, g[pc] + 1); } return c ? r / c : 0; };
    for (const x of out) { const r0 = rubOf(x.p, x); if (r0 < 0.5) continue; const L = lim[x.voice] || [Z.menLo, Z.womenHi]; let best = x.p, bs = r0;
      for (const d of [1, -1, 2, -2, 3, -3]) { const q = x.p + d; if (q < L[0] || q > L[1] || (!women && q > Z.menHi) || (!men && q < Z.womenLo)) continue; const sc = rubOf(q, x) + Math.abs(d) * 0.08; if (sc < bs) { bs = sc; best = q; } }
      x.p = best; }
    for (const x of out) { const m = A.mel.filter((y) => y.t < x.t + x.d && y.t + y.d > x.t); if (!m.length || x.lead) continue;
      if (!m.some((y) => { const d = Math.abs(y.p - x.p); return d > 0 && d <= 2; })) continue; const L = lim[x.voice] || [Z.menLo, Z.womenHi];
      if (x.p - 12 >= L[0] && (women || x.p - 12 <= Z.menHi) && (men || x.p - 12 >= Z.womenLo)) x.p -= 12; else { const y = m[0].p; let q = y; while (q > L[1]) q -= 12; while (q < L[0]) q += 12; if (q <= L[1]) x.p = q; } }
    return finish(out, M, A, secs, Z, men, women, style, o);
  }

  function finish(notes, M, A, secs, Z, men, women, style, o) {
    for (const n of notes) n.vel = clamp(Math.round(22 + 100 * n.v + (n.lead ? 6 : 0)), 14, 124);
    notes.sort((a, b) => a.p - b.p || a.t - b.t);
    const merged = []; for (const n of notes) { const m = merged.length && merged[merged.length - 1]; if (m && m.p === n.p && n.t < m.t + m.d) { m.d = Math.max(m.d, n.t + n.d - m.t); m.vel = Math.max(m.vel, n.vel); continue; } merged.push(Object.assign({}, n)); }
    merged.sort((a, b) => a.t - b.t || a.p - b.p);
    const H = rng((o.seed || 7) * 13 + 5), hi = (a, b) => a + Math.floor(H() * (b - a + 1)), lean = {};
    for (const n of merged) { if (n.t > 0) { if (lean[n.voice] == null) lean[n.voice] = hi(-10, 10) + (n.voice === 'B' ? 5 : 0); const e = n.t + n.d; n.t = Math.max(0, n.t + lean[n.voice] + hi(-8, 8) - (n.lead ? 6 : 0)); n.d = Math.max(40, e + hi(-20, 10) - n.t); } n.vel = clamp(n.vel + hi(-6, 6), 10, 126); }
    merged.sort((a, b) => a.t - b.t || a.p - b.p);
    const byP = {}; for (const n of merged) { const q = byP[n.p]; if (q && q.t + q.d > n.t - 20) q.d = Math.max(30, n.t - 20 - q.t); byP[n.p] = n; }
    let poly = 0, cur = 0; const ev = []; for (const n of merged) ev.push([n.t, 1], [n.t + n.d, -1]); ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [, d] of ev) { cur += d; poly = Math.max(poly, cur); }
    const barT = A.barT, strip = [], markers = [], cc = [];
    for (const s of secs) {
      const inS = merged.filter((x) => x.t >= s.from * barT - 30 && x.t < s.to * barT);
      const mIn = men && inS.some((x) => x.voice === 'T' || x.voice === 'B'), wIn = women && inS.some((x) => x.voice === 'S' || x.voice === 'A');
      strip.push({ label: s.label, start: s.from * barT / PPQ, beats: (s.to - s.from) * barT / PPQ, men: mIn, women: wIn, role: ROLE_TEXT[s.role] });
      markers.push({ t: s.from * barT, text: s.label + ' · ' + (o.song && s.role === 'rest' ? 'the band alone' : ROLE_TEXT[s.role]) + (s.start > s.from ? ', from bar ' + (s.start + 1) : '') });
      // the swell: one arch per four bars, never pumping bar by bar
      const mul = s.role === 'rest' ? 0 : s.role === 'tutti' || s.role === 'finale' ? 1 : s.role === 'padHigh' ? 0.6 : 0.8;
      for (let t = s.from * barT; t < s.to * barT; t += PPQ / 2) { const ph = 4 * barT, x = ((t - s.start * barT) % ph + ph) % ph / ph, arch = Math.sin(Math.PI * Math.min(1, x * 0.8 + 0.1));
        const fin = s.role === 'finale' ? (t - s.from * barT) / ((s.to - s.from) * barT) * 0.25 : 0;
        cc.push({ t, v: clamp(Math.round(mul ? 28 + 90 * (s.dyn * mul) * (0.6 + 0.4 * arch) + 40 * fin : 20), 10, 124) }); }
    }
    let secsT = 0, lt = 0, us = M.tempos[0].us; for (const tp of M.tempos) { if (tp.t > A.endT) break; secsT += (tp.t - lt) / PPQ * us / 1e6; lt = tp.t; us = tp.us; } secsT += (A.endT - lt) / PPQ * us / 1e6;
    const bpm = 60000000 / M.tempos[0].us, key = NOTE[A.tonic] + ' ' + (A.minor ? 'minor' : 'major'), sty = (C.STYLES[style] || { name: 'Film' }).name;
    return { notes: merged.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.vel, voice: n.voice })), cc, markers, beats: A.bars * barT / PPQ, meter: M.sig.num, meterDen: M.sig.den, tempos: M.tempos, key, bpm, seconds: Math.round(secsT), strip,
      playMode: poly <= 1 ? 'legato' : 'keys', maxPoly: poly, zones: Z, desc: sty + ' choir with your orchestra · ' + key + ' · ' + A.bars + ' bars', fileTag: sty + 'WithOrchestra', mode: 'story', bars: A.bars, roles: secs.map((s) => s.role) };
  }
  C.follow = follow; C.FOLLOW_MODES = MODES; C.parseMidi = parse; C.analyseMidi = (bytes) => analyse(parse(bytes));
})(typeof window !== 'undefined' ? window : globalThis);
;
/* Monday Retakes: a machine makes its song, the retake finds the heart of it, one small idea of a few notes, and builds a whole track around that.
   The heart stays literally the same; the band moves. Halfway the song it came from opens. (Dec 25 2026, after his track "Static Interval".) No AI. */
(function (root) {
  'use strict';
  const add = function (Dig, E) {
    const RT = {}, BT = 1920, S16 = 120, mod = (a, n) => ((a % n) + n) % n, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rng = Dig.rng, hash = Dig.hash, PARTS = Dig.PARTS, bell = (x, m, w) => Math.exp(-Math.pow((x - m) / w, 2));
    const within = (xs, a, z) => { let lo = 0, hi = xs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m].t < a) lo = m + 1; else hi = m; } const out = []; for (; lo < xs.length && xs[lo].t < z; lo++) out.push(xs[lo]); return out; };

    /* ---------- the heart: a small figure you remember, with room around it ---------- */
    const SETS = [['melody'], ['answer'], ['melody', 'pad'], ['chords'], ['melody', 'chords'], ['answer', 'pad'], ['answer', 'chords'], ['bass']];
    const ORDER = RT.ORDER = ['melody', 'answer', 'chords', 'pad', 'bass', 'beat'], hears = RT.hears = (rec, p, a, len) => { const ns = within(rec.parts[p] || [], a - 40, a + len - 40); return p === 'beat' ? ns.filter((n) => n.lane < 4).length >= 2 || ns.length >= 4 : ns.length > 0; };
    RT.hearts = function (rec, o) {
      o = o || {}; const B = rec.BT, out = [], sets = o.only === 'beat' ? [['beat']] : o.sets || SETS, sig = {}; const print = (p, a, len) => within(rec.parts[p], a - 40, a + len - 40).map((n) => Math.round((n.t - a) / S16) + ':' + (n.lane != null ? n.lane : mod(n.p, 12))).sort().join(' ');
      const secOf = (b) => rec.sections.find((s) => b >= s.start && b < s.start + s.bars) || { type: 'verse', start: 0, bars: rec.bars };
      for (const L of o.lens || [2, 1, 4]) { const len = L * B; for (const set of sets) { const lead = set[0], seen = {}; for (let b = 0; b + L <= rec.bars; b += L) { const k = print(lead, b * B, len); if (k) seen[k] = (seen[k] || 0) + 1; } sig[L + lead] = seen; }
        for (let b = 0; b + L <= rec.bars; b += L === 1 ? 1 : 2) { const s = secOf(b), rel = b - s.start; if (rel + L > s.bars || s.type === 'outro') continue; for (const set of sets) { const lead = set[0], a = b * B, ns = within(rec.parts[lead], a - 40, a + len - 40); if (ns.length < 2 || set[1] && !within(rec.parts[set[1]], a - 40, a + len - 40).length) continue; const on = [...new Set(ns.map((n) => Math.round((n.t - a) / S16)))].sort((p, q) => p - q), per = on.length / L; let sc;
            if (lead === 'beat') { const cs = ns.filter((n) => n.lane < 4), on2 = new Set(cs.map((n) => Math.round((n.t - a) / S16))), lanes = new Set(cs.map((n) => n.lane)).size, off = [...on2].filter((q) => q % 4).length / Math.max(1, on2.size), soft = cs.filter((n) => n.v < 62).length / Math.max(1, cs.length); if (on2.size < 3 * L || lanes < 2) continue; let two = 0; if (L > 1) for (let q = 0; q < 16; q++) if (on2.has(q) !== on2.has(q + 16)) two++; sc = 1.4 * bell(cs.length / L, 7, 3) + 0.5 * bell(lanes, 3, 1.2) + 1.2 * bell(off, 0.5, 0.2) + 0.5 * bell(soft, 0.3, 0.25) + (L > 1 ? 0.7 * bell(two, 3, 2) : 0) - (16 * L - on[on.length - 1] > 5 ? 1.2 : 0); }
            else { const ps = [...new Set(ns.map((n) => n.p))], pcs = new Set(ns.map((n) => mod(n.p, 12))).size, span = Math.max(...ps) - Math.min(...ps), top = {}; ns.forEach((n) => { const q = Math.round(n.t / S16); top[q] = Math.max(top[q] || 0, n.p); }); const line = Object.values(top), moves = line.slice(1).filter((p, i) => p !== line[i]).length, gaps = on.map((q, i) => (i + 1 < on.length ? on[i + 1] : 16 * L + on[0]) - q), rest = Math.max(...gaps), uneven = new Set(gaps).size, ch = lead === 'chords';
              if (!ch && (moves < 1 || pcs < 2) || ch && on.length < 2 || on.length < 3 && L > 1 && !ch) continue; sc = 1.7 * bell(per, ch ? 2 : 2.6, 1.5) + (ch ? 0.4 : 1.1 * bell(pcs, 3.2, 1.3)) + 0.9 * bell(rest, 7 + 2 * L, 4) + 0.5 * Math.min(1, (uneven - 1) / 2) + 0.4 * bell(span, 6, 6) + 0.3 * Math.min(1, moves / 2) + (lead === 'bass' ? -0.9 : lead === 'chords' ? -0.35 : 0) + (set[1] === 'chords' ? -0.25 : 0); }
            const again = (sig[L + lead][print(lead, a, len)] || 1) - 1; sc += 0.32 * Math.min(3, again) + (L === 2 ? 0.25 : L === 4 ? -0.15 : 0) + (rel % 4 === 0 ? 0.2 : 0) + (s.type === 'chorus' || s.type === 'drop' ? 0.15 : s.type === 'intro' ? -0.3 : 0) + (o.beat && hears(rec, 'beat', a, len) ? 0.6 : 0); out.push({ start: a, len, L, set, sc, sig: print(lead, a, len), type: s.type }); } } }
      const uniq = {}; for (const h of out.sort((a, z) => z.sc - a.sc)) { const k = h.set.join() + '|' + h.sig; if (!uniq[k]) uniq[k] = h; } return Object.values(uniq).sort((a, z) => z.sc - a.sc);
    };
    // one of the best, never the same kind twice in a row
    RT.heart = function (rec, seed, o) { const r = rng(hash(seed, 'heart')), all = RT.hearts(rec, o), fresh = o && o.not ? all.filter((h) => !o.not.includes(h.sig)) : all, hs = fresh.length ? fresh : all; if (!hs.length) return null; const best = hs[0].sc, pool = hs.filter((h) => h.sc > best - 0.75).slice(0, 24), kinds = [...new Set(pool.map((h) => h.set.join()))]; let kind = r.pick(kinds); const w = (h) => Math.pow(h.sc - best + 0.95, 2) * (h.set.join() === kind ? 1.6 : 1); let q = r() * pool.reduce((a, h) => a + w(h), 0); for (const h of pool) { q -= w(h); if (q <= 0) return h; } return pool[0]; };
    // any window on the record can be the heart: want says which parts he likes, first who speaks
    RT.spot = function (rec, start, L, want, first, only) { L = Math.max(1, Math.min(L, rec.bars)); const len = L * rec.BT; start = clamp(Math.round(start / 480) * 480, 0, rec.bars * rec.BT - len); const here = ORDER.filter((p) => (!only || p === only) && hears(rec, p, start, len)); let set = here.filter((p) => want.includes(p)); if (!set.length) set = here.slice(); if (set.includes(first)) set = [first].concat(set.filter((p) => p !== first)); const b = start / rec.BT, s = rec.sections.slice().reverse().find((x) => x.start <= b + 0.01) || { type: 'verse' }; return { start, len, L, set, here, sc: 9, sig: 'spot ' + [start, L].concat(set).join(' '), type: s.type }; };
    RT.partsOf = function (rec, h, kind) { const c = RT.cut(rec, h), parts = {}; for (const p of h.set) parts[p] = kind === 'groove' ? c.st.parts[p].filter((n) => n.lane < 4) : c.st.parts[p]; return parts; };
    RT.cut = (rec, h) => { const st = Dig.cut(rec, h.start, h.len), off = {}; for (const p of PARTS) if (!h.set.includes(p)) off[p] = 1; return { st, off }; };
    RT.within = within;
    const GENRES = RT.GENRES = [['house', 'House'], ['hiphop', 'Hip hop'], ['triphop', 'Trip hop'], ['funk', 'Funk and disco'], ['blues', 'Blues'], ['pop', 'Pop'], ['rock', 'Rock'], ['newwave', 'New wave'], ['synthwave', 'Synthwave'], ['dub', 'Dub'], ['breakbeat', 'Breakbeat'], ['dnb', 'Drum and bass'], ['techno', 'Techno'], ['acid', 'Acid'], ['punk', 'Punk'], ['chillout', 'Chillout']];
    Dig.SCENE.open = 'The song opens';
    // a line to start from, for who has none at hand
    RT.line = (seed) => { const r = rng(hash(seed, 'line')), rec = Dig.record(r.pick(GENRES)[0], seed), h = RT.heart(rec, seed, { sets: r() < 0.55 ? [['melody'], ['answer']] : [['bass']], lens: [2] }) || RT.heart(rec, seed), p = h.set[0], ns = within(rec.parts[p], h.start - 40, h.start + h.len - 40).map((n) => ({ t: Math.max(0, n.t - h.start), d: Math.min(n.d, h.len), p: n.p, v: n.v })); return E.writeMidi([{ name: p === 'bass' ? 'Bass' : 'Melody', channel: 0, notes: ns }], { bpm: rec.bpm, meter: '4/4', title: 'Line' }); };
    const tell = (f, t) => { if (f) f(t); };
    const lineOf = (rec, set, name, extra) => Object.assign(rec, { name: name || rec.name }, extra);

    /* ---------- where the song comes from ---------- */
    RT.source = {
      studio: async (o) => Dig.record(o.genre, o.seed),
      groove: async (o) => Dig.record(o.genre, o.seed),
      anthem: async (o) => Dig.record(o.genre, o.seed),
      // an orchestra piece with choir; every retake listens to other players
      opus: async (o, say) => { const O = root.Opus, r = rng(hash(o.seed, 'desk')); tell(say, 'The orchestra plays its piece…'); const c = await O.compose({ sketches: 1, seed: (o.seed % 1e9) + 1, history: [] }, () => {}), m = E.parseMidi(c.file), by = {}; m.tracks.forEach((t) => { if (t.notes.length) by[t.name] = t; }); const have = (xs) => xs.filter((n) => by[n] && by[n].notes.length > 24), leads = have(['Violins 1', 'Solo Violin', 'Flutes', 'Oboes', 'Clarinets', 'Solo Cello', 'English Horn', 'Horns', 'Trumpets', 'Celli', 'Glockenspiel', 'Vibraphone', 'Bassoons']), a = r.pick(leads), b = r.pick(leads.filter((x) => x !== a)), names = { melody: a, answer: b, chords: 'Strings', pad: 'Choir', bass: 'Basses' }, tr = []; const put = (name, list) => { const ns = [].concat(...have(list).map((n) => by[n].notes)).map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v })).sort((x, y) => x.t - y.t); if (ns.length) tr.push({ name, channel: 0, notes: ns }); }; put('Melody', [a]); put('Answer', [b]); put('Chords', ['Violas', 'Violins 2'].filter((x) => x !== a && x !== b)); put('Pad', ['Choir']); put('Bass', ['Basses']); const rec = Dig.fromMidi(E.writeMidi(tr, { bpm: Math.round(m.bpm || 90), meter: m.meter && E.METERS[m.meter] ? m.meter : '4/4', title: c.name }), 'DM_' + c.name + '.mid'); return Object.assign(rec, { name: c.name, names }); },
      // his own line, played on by the riff player: that is the record that opens
      riff: async (o) => { const F = root.Riff, src = F.read(o.bytes, o.file || 'line.mid'), bars = clamp(16, src.bars * 2, 32), far = F.play(src, bars, o.srcBpm || src.tempo || 110, o.seed % 4294967296), low = /bass/i.test(o.file || '') || !/melod|lead|vocal/i.test(o.file || '') && src.notes.reduce((q, n) => q + n.p, 0) / src.notes.length < 50, k = low ? 'bass' : 'melody', line = src.notes.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v })), reps = Math.max(1, Math.ceil(4 / src.bars)), all = []; for (let i = 0; i < reps; i++) line.forEach((n) => all.push(Object.assign({}, n, { t: n.t + i * src.bars * src.BT }))); far.notes.forEach((n) => all.push({ t: n.t + reps * src.bars * src.BT, d: n.d, p: n.p, v: n.v })); const rec = Dig.fromMidi(E.writeMidi([{ name: low ? 'Bass' : 'Melody', channel: 0, notes: all }], { bpm: far.bpm, meter: src.num + '/' + src.den, title: src.name }), 'line.mid'), at = PARTS.slice().sort((x, y) => rec.parts[y].length - rec.parts[x].length)[0]; if (at !== k && at !== 'beat') { rec.parts[k] = rec.parts[at]; rec.parts[at] = []; } return Object.assign(rec, { name: src.name, names: { [k]: 'Your line' }, home: { start: 0, bars: src.bars, part: k } }); }
    };
    RT.findHeart = function (kind, rec, seed, not, wish) { if (kind === 'groove') return RT.heart(rec, seed, { only: 'beat', lens: [1, 2], not }); if (kind === 'riff') { const h = rec.home; if (h.bars <= 4) return { start: 0, len: h.bars * rec.BT, L: h.bars, set: [h.part], sc: 9, sig: 'own', type: 'verse' }; return RT.heart(Object.assign({}, rec, { bars: h.bars, sections: [{ type: 'verse', start: 0, bars: h.bars }] }), seed, { sets: [[h.part]], not }); } if (kind === 'opus') return RT.heart(rec, seed, { not, sets: [['melody'], ['answer'], ['pad'], ['melody', 'pad'], ['chords']] });
      // a heart is a piece of the record: mostly with its beat, often with its bass too, now and then only the notes (Dec 25 2026: "alleen maar noten en pads is te veel van het goede")
      const r = rng(hash(seed, 'along')), a = r(), b = r(), W = wish || {}, beat = W.beat != null ? W.beat : a < 0.8, bass = W.bass != null ? W.bass : beat && b < 0.55, h = RT.heart(rec, seed, { not, beat }); if (!h) return h; const add = [['bass', bass], ['beat', beat]].filter(([p, on]) => on && !h.set.includes(p) && hears(rec, p, h.start, h.len)).map(([p]) => p); return add.length ? Object.assign({}, h, { set: h.set.concat(add) }) : h; };

    /* ---------- the choir of the Anthem: it waits, answers, and everybody sings in the end ---------- */
    const CHOIR = { house: ['gospel'], techno: ['gregorian'], acid: ['gregorian'], breakbeat: ['film'], triphop: ['film', 'polyphony'], dnb: ['film', 'gregorian'], synthwave: ['film'], chillout: ['polyphony', 'film'], dub: ['gospel'], funk: ['gospel'], blues: ['gospel'], hiphop: ['gospel', 'film'], pop: ['gospel', 'film'], rock: ['film'], newwave: ['polyphony', 'film'], punk: ['film'] }, MARK = { tease: 'Intro', loop: 'Verse', flip: 'Verse', open: 'Break', top: 'Chorus', out: 'Outro' };
    RT.choir = function (tr, seed) { const C = root.Choir, r = rng(hash(seed, 'choir')), T = tr.notes, both = (p) => (T['n_' + p] || []).concat(T['s_' + p] || []).map((n) => Object.assign({}, n)).sort((a, z) => a.t - z.t), cnt = {}, marks = tr.scenes.map((x) => { const m = MARK[x.scene]; cnt[m] = (cnt[m] || 0) + 1; return { t: x.b * BT, text: m + ' ' + cnt[m] }; }), tracks = [['bass', 'Bass'], ['chords', 'Chords'], ['melody', 'Melody'], ['answer', 'Answer'], ['pad', 'Pad']].map(([p, name], i) => ({ name, channel: i + 1, notes: both(p) })).filter((t) => t.notes.length), men = r() < 0.9, women = !men || r() < 0.9; let c; try { c = C.follow(E.writeMidi(tracks, { bpm: tr.bpm, meter: '4/4', title: 'Retake', markers: marks }), { style: r.pick(CHOIR[tr.genre] || ['film']), men, women, seed: hash(seed, 'voices'), song: true }); } catch (e) { return null; }
      const last = tr.scenes.length - 1, late = tr.scenes.map((x) => x.scene).lastIndexOf('loop'), when = (b) => { const i = tr.scenes.findIndex((x) => b >= x.b && b < x.b + x.bars), x = tr.scenes[i]; if (!x) return 0; const k = b - x.b; if (x.scene === 'top' || x.scene === 'open') return 1; if (x.scene === 'loop') return i === late && late > 1 ? (k >= x.bars / 2 ? 0.8 : 0) : k >= x.bars - 2 && i > 0 ? 0.6 : 0; if (x.scene === 'out') return k < 2 || i === last && k >= x.bars - 1 ? 0.75 : 0; return x.scene === 'flip' && k % 8 >= 6 ? 0.6 : 0; };
      const rub = {}; for (const k in T) if (k !== 'n_beat' && k !== 's_beat') for (const n of T[k]) if (n.d >= 240) for (let q = Math.floor(n.t / S16); q <= Math.floor((n.t + n.d - 60) / S16); q++) (rub[q] = rub[q] || new Set()).add(mod(n.p, 12)); const bad = (n) => { let c2 = 0, m = 0; for (let q = Math.floor(n.t / S16); q <= Math.floor((n.t + n.d - 60) / S16); q++) { m++; const s = rub[q]; if (s && (s.has(mod(n.p + 1, 12)) || s.has(mod(n.p - 1, 12)))) c2++; } return m && c2 / m > 0.15; };
      const notes = c.notes.filter((n) => n.t < tr.len - 60).map((n) => { const g = when(Math.floor((n.t + 40) / BT)); return g ? Object.assign({}, n, { t: Math.max(0, Math.round(n.t)), d: Math.max(60, Math.min(Math.round(n.d), tr.len - n.t)), v: clamp(Math.round(n.v * g), 20, 124) }) : null; }).filter((n) => n && !(n.d >= 240 && bad(n))); return { notes, cc: c.cc || [], who: men && women ? 'men and women' : men ? 'men' : 'women' }; };

    /* ---------- the conductor ----------
       (Dec 25 2026, his words: when more instruments play at once they should not run through each other like hobbyists without a conductor; and the silence should mean something in the story.)
       Everybody has a seat, one speaks at a time, they come in one by one, they breathe together. And silence is a question: the first one stays open, the next ones are answered, softly, by the band that is still to come.
       Just before the finale the same silence returns, and then everybody answers at once. */
    RT.conduct = function (T, c) {
      const { scenes, bars, BT, seed, cuts } = c, r = rng(hash(seed, 'baton')), H = c.harm.map((p) => 's_' + p), PITCH = Object.keys(T).filter((k) => !/beat/.test(k)), tops = scenes.filter((x) => x.scene === 'top'), top = tops[0], sceneOf = (t) => { const b = Math.floor((t + 40) / BT); return scenes.find((x) => b >= x.b && b < x.b + x.bars) || scenes[scenes.length - 1]; }, first = scenes[0], median = (xs) => xs.map((n) => n.p).sort((a, z) => a - z)[xs.length >> 1];
      const clear = (a, z, keys, tail) => { for (const k of keys) T[k] = T[k].filter((n) => !(n.t >= a - 30 && n.t < z - 30)).map((n) => (n.t < a - 30 && n.t + n.d > a + (tail || 0) ? Object.assign({}, n, { d: Math.max(30, a + (tail || 0) - n.t) }) : n)); }, sorted = () => { for (const k in T) T[k].sort((a, z) => a.t - z.t); }, sounds = (b) => PITCH.concat('n_beat', 's_beat').some((k) => T[k].some((n) => n.t < (b + 1) * BT - 30 && n.t + n.d > b * BT + 60));
      sorted();
      if (c.lead) {
        /* seats: the heart keeps its own place, the chords sit under it, the tune takes the free side, the pad is a thin line */
        const heart = [].concat(...H.map((k) => T[k])).filter((n) => ['loop', 'top'].includes(sceneOf(n.t).scene)), hm = heart.length ? median(heart) : 67, hs = heart.map((n) => n.p).sort((a, z) => a - z), hLow = hs.length ? hs[Math.floor(hs.length * 0.1)] : 60;
        if (T.n_melody.length && hs.length) { const m = median(T.n_melody), fits = [-12, 0, 12, 24].map((d) => [Math.abs(Math.abs(m + d - hm) - 11) + (m + d < 57 || m + d > 86 ? 20 : 0) + Math.abs(d) * 0.12, d]).sort((a, z) => a[0] - z[0])[0][1]; if (fits) T.n_melody.forEach((n) => { n.p += fits; }); }
        T.n_chords.forEach((n) => { while (n.p > hLow - 2 && n.p - 12 >= 48) n.p -= 12; });
        const chordish = T.n_chords.concat(T.s_chords || []); { const by = {}; T.n_pad.forEach((n) => { const q = Math.round(n.t / 60); (by[q] = by[q] || []).push(n); }); T.n_pad = [].concat(...Object.values(by).map((g) => { const busy = new Set(chordish.filter((m) => m.t < g[0].t + g[0].d - 60 && m.t + m.d > g[0].t + 60).map((m) => mod(m.p, 12))); const free = g.filter((n) => !busy.has(mod(n.p, 12))), line = (free.length ? free : g).sort((a, z) => z.p - a.p).slice(0, busy.size ? 1 : 2); return line.map((n) => Object.assign({}, n, { v: Math.round(n.v * 0.9) })); })); }

        /* chords land with the bass or the kick, never just beside them */
        const anchors = T.n_bass.filter((n) => n.v > 45).map((n) => n.t).concat(T.n_beat.filter((n) => n.lane < 2 && n.v > 55).map((n) => n.t)).sort((a, z) => a - z), nearest = (t) => { let lo = 0, hi = anchors.length; while (lo < hi) { const m = (lo + hi) >> 1; if (anchors[m] < t) lo = m + 1; else hi = m; } const a = anchors[lo - 1], z = anchors[lo]; return a == null ? z : z == null || t - a <= z - t ? a : z; };
        for (const k of ['n_chords', 'n_pad']) T[k].forEach((n) => { const a = nearest(n.t); if (a != null && Math.abs(a - n.t) > 14 && Math.abs(a - n.t) <= 160 && Math.floor((a + 40) / BT) === Math.floor((n.t + 40) / BT)) { n.d = Math.max(60, n.d + n.t - a); n.t = a; } });
        // where the heart is busy the chords leave room: only what falls together with it stays, and the first of the bar
        const hits = {}; H.forEach((k) => T[k].forEach((n) => { const b = Math.floor((n.t + 40) / BT); (hits[b] = hits[b] || new Set()).add(Math.round(n.t / 40)); })); const together = (b, t) => { const q = Math.round(t / 40); return hits[b].has(q) || hits[b].has(q - 1) || hits[b].has(q + 1); }, stepNear = (b, t) => [...hits[b]].some((q) => Math.abs(q * 40 - t) > 45 && Math.abs(q * 40 - t) <= 150); let seenBar = -1;
        T.n_chords = T.n_chords.filter((n) => { const b = Math.floor((n.t + 40) / BT); if (!hits[b]) return true; const one = n.t - b * BT < 60; return one || together(b, n.t) || !stepNear(b, n.t) && hits[b].size < 6; });

        const kicks = T.n_beat.filter((n) => n.lane < 2 && n.v > 55).map((n) => n.t), withKick = (t) => kicks.some((k) => Math.abs(k - t) <= 30); if (!H.includes('s_bass')) T.n_bass = T.n_bass.filter((n) => { const b = Math.floor((n.t + 40) / BT); return !hits[b] || n.v >= 64 || n.t - b * BT < 60 || together(b, n.t) || !stepNear(b, n.t) || withKick(n.t); });

        /* one speaks at a time: in the finale the heart asks and the tune answers; only the last part belongs to both, each in the holes of the other */
        for (const x of scenes.filter((q) => q.scene === 'top' || q.scene === 'loop' && q.big)) { const end = x.b + x.bars, span = c.unit > 2 ? c.unit : 2, tutti = x.scene === 'top' ? x.b + Math.max(4, Math.floor(x.bars * 0.75 / span) * span) : end; for (let b = x.b; b < end; b += span) { const a = b * BT, z = Math.min(end, b + span) * BT, turn = Math.floor((b - x.b) / span) % 2, tune = T.n_melody.filter((n) => n.t >= a - 30 && n.t < z - 30); if (!tune.length) continue; const sung = [].concat(...H.map((k) => T[k])).filter((n) => n.t >= a - 30 && n.t < z - 30), over = (n, xs, pad) => xs.some((m) => n.t < m.t + Math.min(m.d, 480) + pad && n.t + Math.min(n.d, 480) > m.t - pad); if (b >= tutti || span > 4) T.n_melody = T.n_melody.filter((n) => !tune.includes(n) || !over(n, sung.filter((m) => m.d < 1400), 20)); else if (turn === 0) T.n_melody = T.n_melody.filter((n) => !tune.includes(n)); else if (tune.length >= 2) { const f = tune[0].t, l = tune[tune.length - 1]; for (const k of H) if (k !== 's_pad') T[k] = T[k].filter((n) => !(n.t >= Math.max(a, f - 240) - 30 && n.t < l.t + Math.min(l.d, 480))).map((n) => (n.t < f && n.t + n.d > f + 60 ? Object.assign({}, n, { d: Math.max(60, f - n.t) }) : n)); T.n_bass = T.n_bass.filter((n) => !(n.v < 60 && n.t >= f && n.t < l.t + l.d && tune.some((m) => Math.abs(m.t - n.t) > 40 && Math.abs(m.t - n.t) <= 150))); } } }

        /* they come in one by one: the chords after the first question, the pad halfway */
        for (const x of tops) { const played = T.n_chords.some((n) => n.t >= (x.b - 9) * BT && n.t < x.b * BT), q = Math.max(4, Math.round(x.bars / 4 / 4) * 4), from = { n_chords: played ? 0 : q, n_pad: Math.max(q, Math.floor(x.bars / 2 / 4) * 4) }; for (const k in from) T[k] = T[k].filter((n) => !(n.t >= (x.b + 1) * BT - 30 && n.t < (x.b + from[k]) * BT - 30)).map((n) => (from[k] && n.t >= x.b * BT - 30 && n.t < (x.b + 1) * BT ? Object.assign({}, n, { d: Math.min(n.d, (x.b + 1) * BT - n.t + 200) }) : n)); }

        for (const x of tops) { const half = x.b + Math.floor(x.bars / 8) * 4, bed = ['n_chords', 's_chords', 'n_pad', 's_pad'].filter((k) => T[k]), club = ['house', 'techno', 'acid', 'dnb', 'breakbeat'].includes(c.genre), into = T.n_chords.length || !T.n_pad.length ? 'n_chords' : 'n_pad', add = []; for (let b = half; b < x.b + x.bars; b++) { const a = b * BT; if (bed.some((k) => T[k].some((n) => n.t < a + BT - 60 && n.t + n.d > a + 60))) continue; const at = [a, a + 360, a + 960].map((t) => [t, nearest(t)]).filter(([t, q]) => q != null && Math.abs(q - t) < 50).map(([, q]) => q), hitsAt = club ? (at.length ? at.slice(0, 2) : [a]) : [a]; hitsAt.forEach((t, i) => c.chord(t).slice(0, 3).forEach((pc) => { let p = 52 + mod(pc - 52, 12); while (p > hLow - 2 && p - 12 >= 48) p -= 12; add.push({ t, d: club ? 230 : BT - 240, p, v: 60 - 8 * i + Math.round(8 * (b - half) / Math.max(1, x.bars / 2)) }); })); } T[into].push(...add); T[into].sort((a, z) => a.t - z.t); }

        /* they breathe together: where the heart stops, the chords and the tune stop too; sometimes the bass stays alone for a moment */
        cuts.forEach(([a, z], i) => { clear(a, z, ['n_chords', 'n_pad', 'n_melody'], 20); if (rng(hash(seed, 'breath', i))() < 0.55) clear(a, z, ['n_bass'], 20); });

        /* who speaks is heard, who carries stays under it */
        const lead = [].concat(T.n_melody, ...H.map((k) => T[k])).sort((a, z) => a.t - z.t), talks = (t) => lead.some((n) => n.t <= t + 60 && n.t + Math.min(n.d, 700) > t); for (const k of ['n_chords', 'n_pad']) T[k] = T[k].map((n) => (talks(n.t) ? Object.assign({}, n, { v: clamp(Math.round(n.v * 0.86), 16, 120) }) : n));
        // no rubbing: the later seat gives way
        const order = [...H.filter((k) => k !== 's_bass'), 's_bass', 'n_bass', 'n_melody', 'n_chords', ...(H.includes('s_pad') ? [] : ['s_pad']), 'n_pad'].filter((k) => T[k]), done = []; const rubs = (n, p) => done.some((m) => m.t < n.t + n.d - 110 && m.t + m.d > n.t + 110 && [1, 11].includes(mod(p - m.p, 12))); for (const k of order) { if (k[0] === 'n') T[k] = T[k].map((n) => { if (n.d < 230 || !rubs(n, n.p)) return n; const pcs = c.chord(n.t); for (let d = 1; d < 8; d++) for (const p of [n.p - d, n.p + d]) if (pcs.includes(mod(p, 12)) && !rubs(n, p)) return Object.assign({}, n, { p }); return k === 'n_bass' ? n : null; }).filter(Boolean); done.push(...T[k].filter((n) => n.d >= 230)); }
      }

      else RT.groove(T, c, { first, tops, clear, sceneOf });
      sorted();

      /* silence is a question */
      const hush = [].concat(...scenes.filter((x) => x.scene === 'tease').map((x) => [...Array(x.bars).keys()].map((q) => x.b + q).filter((b) => !sounds(b) && !(top && b === top.b - 1)))), asked = hush.length > 0, vel = (i) => 44 + i * 7, bassP = (t) => { const xs = T.n_bass.map((n) => n.p), lo = xs.length ? Math.min(...xs) : 36; let p = lo - mod(lo, 12) + c.root(t); while (p < lo - 2) p += 12; while (p > lo + 12) p -= 12; return p; }; const signs = c.lone ? ['pulse', 'hats', 'pulse', 'hats'] : r() < 0.5 ? ['low', 'pulse', 'glow', 'low'] : ['pulse', 'low', 'glow', 'pulse'];
      hush.slice(1).forEach((b, i) => { const a = b * BT, v = vel(i), what = signs[i % signs.length]; if (what === 'low') { T.n_bass.push({ t: a, d: 1500, p: bassP(a), v }); if (i > 1) T.n_bass.push({ t: a + 1680, d: 200, p: bassP(a + BT), v: v - 8 }); } else if (what === 'pulse') { T.n_beat.push({ t: a, d: 60, lane: 0, v: v + 8 }, { t: a + 360, d: 60, lane: 0, v: v - 6 }); if (i > 1) T.n_beat.push({ t: a + 1440, d: 60, lane: 0, v }); } else if (what === 'hats') [0, 480, 960, 1440, 1680].slice(0, 3 + i).forEach((q, j) => T.n_beat.push({ t: a + q, d: 60, lane: 4, v: 26 + j * 6 })); else { const pcs = c.chord(a), base = 55; pcs.slice(0, 3).forEach((pc) => { let p = base + mod(pc - base, 12); T.n_chords.push({ t: a, d: 1500, p, v: v - 6 }); }); } });
      /* and it returns, once and unannounced: the wolf (resample/src/walk.js) has that silence now; without a wolf it is the breath before everybody answers together, on the one */
      if (!c.wolf && top && top.b > first.b + 1) { const long = asked || c.bpm < 112, z = top.b * BT, a = z - (long ? BT : BT / 2), all = Object.keys(T); clear(a, z, all, long ? 0 : 60); sorted(); if (long) { const from = z - 2 * BT, H1 = H.concat(H.includes('s_bass') ? [] : 's_bass', 's_beat').filter((k) => T[k] && T[k].some((n) => n.t < BT * 1 - 30)); if (asked && first.scene === 'tease' && H1.length) { clear(from, a, all, 0); for (const k of H1) T[k].filter((n) => n.t < BT - 30).forEach((n) => T[k].push(Object.assign({}, n, { t: n.t + from, d: Math.min(n.d, BT - n.t) }))); } const said = PITCH.flatMap((k) => T[k].filter((n) => n.t >= from - 30 && n.t < a - 30)); if (said.length) { const end = Math.max(...said.map((n) => n.t + n.d)), lastOn = Math.max(...said.map((n) => n.t)); if (a - end > 300) said.filter((n) => n.t > lastOn - 40).forEach((n) => { n.d = Math.min(2 * BT, a - n.t - 90); }); } }
        const one = (k, n) => { if (!T[k].some((m) => Math.abs(m.t - z) < 60 && (n.lane != null ? m.lane === n.lane : true))) T[k].push(n); }; one('n_beat', { t: z, d: 60, lane: 0, v: 116 }); one('n_beat', { t: z, d: 60, lane: 7, v: 96 }); if (c.lead) { one('n_bass', { t: z, d: 420, p: bassP(z), v: 104 }); if (T.n_chords.length || T.n_pad.length) { const k = T.n_chords.length ? 'n_chords' : 'n_pad'; if (!T[k].some((m) => Math.abs(m.t - z) < 60)) c.chord(z).slice(0, 3).forEach((pc) => T[k].push({ t: z, d: BT - 200, p: 52 + mod(pc - 52, 12), v: 74 })); } } }
      sorted();
    };

    /* ---------- a heart without a tune: a bass figure with its beat, or only a beat ----------
       (Dec 25 2026, after his track "Ornate Lower Algorithm": one bass note, and it works, because the tune turns up where you do not expect it. That stays.)
       The bass may stand still like an anchor; then the chords above it move, and they come from the song that opens halfway. They leave holes and grow. The bass never touches its first note, the rest of the bar breathes. */
    RT.groove = function (T, c, u) {
      const { scenes, BT, seed, cuts, key } = c, r = rng(hash(seed, 'anchor')), club = ['house', 'techno', 'acid', 'dnb', 'breakbeat'].includes(c.genre), bassK = c.lone ? 'n_bass' : 's_bass', barOf = (n) => Math.floor((n.t + 40) / BT), inBar = (k, b) => T[k].filter((n) => barOf(n) === b), scale = E.SCALES[key.scale] || E.SCALES.minor, pcs = scale.map((s) => mod(key.root + s, 12)), body = scenes.filter((x) => x.scene === 'loop' || x.scene === 'top'), FORM = 8;

      /* the chords above the anchor: home first, then away and back, eight bars that return */
      const old = new Set([...Array(Math.max(4, c.unit)).keys()].map((b) => c.chord((body[0] ? body[0].b + b : b) * BT).join())), still = old.size < 2; let W = null;
      if (still && body.length) {
        const triads = pcs.map((p, i) => [p, pcs[(i + 2) % 7], pcs[(i + 4) % 7]]).filter((t) => mod(t[2] - t[0], 12) === 7), home = c.chord(body[0].b * BT), open = scenes.find((x) => x.scene === 'open'), heard = {}; if (open) for (let b = open.b; b < open.b + open.bars; b++) { const w = {}; for (const k of ['s_chords', 's_pad', 's_bass', 's_melody']) (T[k] || []).filter((n) => barOf(n) === b).forEach((n) => { w[mod(n.p, 12)] = (w[mod(n.p, 12)] || 0) + Math.min(n.d, BT); }); const best = triads.map((t) => [t.reduce((a, p, i) => a + (w[p] || 0) * (i ? 1 : 1.3), 0), t.join()]).sort((a, z) => z[0] - a[0])[0]; if (best && best[0]) heard[best[1]] = (heard[best[1]] || 0) + 1; }
        const near = (a, b2) => [1, 11].includes(mod(a - b2, 12)); W = []; for (let j = 0; j < FORM; j++) { const tune = [], low = []; for (const x of body) for (let b = x.b + j; b < x.b + x.bars; b += FORM) { inBar('n_melody', b).forEach((n) => tune.push(n)); if (tune.length < 60) inBar(bassK, b).forEach((n) => low.push(n)); } const sum = (xs) => Math.max(1, xs.reduce((a, n) => a + Math.min(n.d, 480), 0)), tw = sum(tune), lw = sum(low);
          const fit = (t) => tune.reduce((a, n) => a + Math.min(n.d, 480) / tw * (t.includes(mod(n.p, 12)) ? 2.2 : t.some((p) => near(p, n.p)) ? -1.6 : 0), 0) + low.reduce((a, n) => a + Math.min(n.d, 480) / lw * (t.includes(mod(n.p, 12)) ? 0.8 : t.some((p) => near(p, n.p)) ? -5 : 0), 0), isHome = (t) => t.join() === triads.map(String).find((q) => q.split(',').every((p) => home.includes(+p))) || t.every((p) => home.includes(p));
          const want = [9, 0.8, -0.9, -1.2, 1.4, -0.4, -1.1, -1.5][j], prev = W[j - 1]; W.push(j === 0 ? home : triads.map((t) => [fit(t) + (isHome(t) ? want : 0) + Math.min(1.2, 0.5 * (heard[t.join()] || 0)) - (prev && prev.join() === t.join() ? 0.9 : 0) + (W[j - 4] && W[j - 4].join() === t.join() && j < 7 ? 0.7 : 0) + r() * 0.5, t]).sort((a, z) => z[0] - a[0])[0][1]); }
      }
      const chordAt = (t) => { const b = Math.floor((t + 40) / BT), x = u.sceneOf(t); if (W && x.scene === 'tease' && b === x.b + Math.floor(x.bars / 2) + 1) return W[2]; return W && (x.scene === 'loop' || x.scene === 'top') ? W[(b - x.b) % FORM] : c.chord(t); };
      let last = null; const voice = (ch) => { const opts = []; for (let i = 0; i < ch.length; i++) for (const base of [53, 58, 63]) { const v = []; let p = base; for (let k = 0; k < Math.min(3, ch.length); k++) { const pc = ch[(i + k) % ch.length]; p = p + mod(pc - p, 12); v.push(p); p++; } if (v[v.length - 1] <= 73) opts.push(v); } const at = last || [57, 61, 64], cost = (v) => v.reduce((a, p, i) => a + Math.abs(p - at[Math.min(i, at.length - 1)]), 0); return last = opts.sort((a, z) => cost(a) - cost(z))[0]; };

      /* the stamp becomes a story: ring, answer late, leave a hole, and more of it every phrase */
      const PLAN = [['ring', 'rest', 'ring', 'late'], ['two', 'late', 'ring', 'rest'], ['full', 'late', 'two', 'ring'], ['full', 'two', 'full', 'late']], groups = (b, k) => { const by = {}; inBar(k, b).forEach((n) => { const q = Math.round(n.t / 60); (by[q] = by[q] || []).push(n); }); return Object.keys(by).sort((a, z) => a - z).map((q) => by[q]); }; let phrase = 0; const chords = [], pads = [], keepC = T.n_chords.filter((n) => !body.includes(u.sceneOf(n.t)));
      body.forEach((x, xi) => { const had = [...Array(x.bars).keys()].some((k) => inBar('n_chords', x.b + k).length), wait = xi === 0 && x.bars >= 8 && x.scene === 'loop' ? 4 : 0, pick2 = 1 + r.int(2); last = null; for (let k = 0; k < x.bars; k++) { const b = x.b + k, a = b * BT, gs = groups(b, 'n_chords'), f = Math.floor(k / 4), lv = x.scene === 'top' ? (f === Math.ceil(x.bars / 4) - 1 ? 3 : 2 - (f % 2 && x.bars > 8 ? 1 : 0)) : Math.min(2, phrase + f - (wait ? 1 : 0)); let m = PLAN[clamp(lv, 0, 3)][k % 4]; if (!had || k < wait) continue; if (club && m === 'ring') m = 'two'; if (!gs.length) { if (x.scene !== 'top' || m === 'rest' || club) continue; m = 'ring'; }
          const ref = gs.length ? gs : [[{ t: a, d: BT - 200, p: 60, v: 70 }]], v0 = Math.round(ref[0].reduce((q, n) => q + n.v, 0) / ref[0].length); const stick = (q0) => { const t = a + q0, ks = T.n_beat.filter((n) => n.lane < 4 && n.v > 50 && Math.abs(n.t - t) <= 250 && barOf(n) === b).sort((p, q) => Math.abs(p.t - t) - Math.abs(q.t - t))[0]; return ks ? ks.t : t; }, moved = (g, t) => g.map((n) => Object.assign({}, n, { t: t + Math.max(0, Math.min(18, n.t - g[0].t)), d: Math.max(120, Math.min(n.d, a + BT - 60 - t)), v: Math.round(n.v * 0.92) })); if (ref.length === 1 && m !== 'ring' && m !== 'rest') { const second = moved(ref[0], stick(x.scene === 'top' ? 1200 : 960 + 240 * pick2)); ref.push(second); ref[0] = ref[0].map((n) => Object.assign({}, n, { d: Math.max(60, Math.min(n.d, second[0].t - n.t - 60)) })); if (m === 'full' && f % 2) ref.push(moved(ref[0], stick(720))); ref.sort((p, q) => p[0].t - q[0].t); } let use = m === 'full' ? ref : m === 'two' ? [ref[0], ref[Math.min(pick2, ref.length - 1)]] : m === 'late' ? ref.filter((g) => g[0].t - a >= 900) : m === 'ring' ? [ref[0]] : []; if (m === 'late' && !use.length) use = [ref[ref.length - 1]]; [...new Set(use)].forEach((g, i) => { const v = voice(chordAt(g[0].t + 60)), t = Math.min(...g.map((n) => n.t)), soft = m === 'late' ? 0.82 : i ? 0.9 : 1; v.forEach((p, z) => { const s = g[Math.min(z, g.length - 1)]; chords.push({ t: Math.max(a - 20, s.t === t ? t : Math.min(s.t, t + 18)), d: m === 'ring' ? Math.max(480, a + BT - 160 - t) : s.d, p, v: clamp(Math.round((m === 'ring' ? Math.min(v0, 76) : s.v) * soft), 24, 112) }); }); }); } if (had) phrase += Math.ceil(x.bars / 4) > 2 ? 2 : 1; });
      T.n_chords = keepC.concat(chords);
      T.n_pad = T.n_pad.map((n) => { if (!W || !body.includes(u.sceneOf(n.t))) return n; const ch = chordAt(n.t + 60); if (ch.includes(mod(n.p, 12))) return n; for (let d = 1; d < 7; d++) for (const p of [n.p - d, n.p + d]) if (ch.includes(mod(p, 12))) return Object.assign({}, n, { p }); return n; }); { const seen = {}; T.n_pad = T.n_pad.filter((n) => { const q = Math.round(n.t / 60) + ':' + n.p; if (seen[q]) return false; return seen[q] = 1; }); T.n_pad = T.n_pad.map((n) => { const z = (barOf(n) + 1) * BT; return W && n.t + n.d > z + 120 && chordAt(z + 60).join() !== chordAt(n.t + 60).join() ? Object.assign({}, n, { d: Math.max(120, z - n.t) }) : n; }); }

      /* the anchor breathes: the first note of the bar never moves */
      if (!c.lone) { const ps = T.s_bass.map((n) => n.p), lo = Math.min(...ps), kicks = T.n_beat.concat(T.s_beat).filter((n) => n.lane < 2), add = [], drop = new Set(), swap = new Map(); for (const x of scenes) { if (!['loop', 'top', 'out'].includes(x.scene)) continue; const ways = ['hole', 'up', 'pickup', 'fifth', 'ghost'].sort(() => r() - 0.5); for (let k = 0; k < x.bars; k++) { const j = k % 4, f = Math.floor(k / 4), b = x.b + k, a = b * BT, ns = inBar('s_bass', b).sort((p, q) => p.t - q.t); if (!ns.length || x === body[0] && f === 0 && j < 3) continue; const how = j === 3 ? ways[f % 2 ? 1 : 0] : j === 1 && f % 2 ? 'ghost' : j === 2 && f % 3 === 2 ? ways[2] : j === 0 || r() > 0.2 ? '' : ways[3]; if (!how) continue; const tail = ns[ns.length - 1], one = ns[0], free = (t) => !ns.some((n) => Math.abs(n.t - t) < 200 && !drop.has(n));
              const note = (t, p, v, d) => { ns.filter((n) => n.t < t && n.t + n.d > t - 10).forEach((n) => { const q = swap.get(n) || Object.assign({}, n); q.d = Math.max(60, t - 20 - n.t); swap.set(n, q); }); add.push({ t, d, p, v: clamp(Math.round(v), 24, 110) }); };
              if (how === 'hole' && ns.length > 2) drop.add(tail); else if (how === 'up' && ns.length > 1) { const p = tail.p + 12 <= Math.max(52, lo + 19) ? tail.p + 12 : tail.p - 12 >= 26 ? tail.p - 12 : tail.p; swap.set(tail, Object.assign({}, swap.get(tail) || tail, { p })); } else if (how === 'fifth' && ns.length > 1) { const p = tail.p + 7 <= lo + 19 ? tail.p + 7 : tail.p - 5; if (pcs.includes(mod(p, 12)) && chordAt(tail.t).includes(mod(p, 12))) swap.set(tail, Object.assign({}, swap.get(tail) || tail, { p })); else if (free(a + 1680)) note(a + 1680, one.p, one.v * 0.6, 150); } else if (how === 'pickup' && free(a + 1800)) { const nx = inBar('s_bass', b + 1).sort((p, q) => p.t - q.t)[0] || one, p = [nx.p - 2, nx.p - 1, nx.p + 2].find((q) => q >= 26 && pcs.includes(mod(q, 12))) || nx.p; note(a + 1800, p, one.v * 0.72, 105); } else { const s = [360, 600, 840, 1200, 1320, 1560, 1680].map((q0) => a + q0).filter(free), hit = s.find((q0) => kicks.some((m) => Math.abs(m.t - q0) < 30)) || s[Math.floor(r() * s.length)]; if (hit != null) note(hit, one.p, one.v * 0.55, 110); } } }
        T.s_bass = T.s_bass.filter((n) => !drop.has(n)).map((n) => swap.get(n) || n).concat(add); }

      /* the quiet scenes hint: two notes of the tune that comes later, one far chord, then a little more of the tune */
      const all = body.flatMap((q) => [...Array(q.bars).keys()].map((k) => q.b + k)), src = all.find((b) => inBar('n_melody', b).length >= 3) ?? all.find((b) => inBar('n_melody', b).length >= 2), plays = (b) => Object.values(T).some((xs) => xs.some((n) => barOf(n) === b)), song = src == null ? [] : inBar('n_melody', src).sort((p, q) => p.t - q.t), hint = (b, n0) => { if (!plays(b) || inBar('n_melody', b).length) return; song.slice(0, n0).forEach((n) => T.n_melody.push(Object.assign({}, n, { t: n.t + (b - src) * BT, v: clamp(Math.round(n.v * 0.55), 22, 60) }))); };
      scenes.filter((x) => x.scene === 'tease' && x.bars >= 6).forEach((x) => { const h = x.b + Math.floor(x.bars / 2), far = h + 1; hint(h - 1, 2); if (x.bars >= 8) hint(x.b + x.bars - 2, 3); if (T.n_chords.length && !club && plays(far) && !inBar('n_chords', far).length) { last = null; voice(W ? W[2] : c.chord(far * BT)).forEach((p) => T.n_chords.push({ t: far * BT, d: BT - 260, p, v: 42 })); } });

      /* and they breathe with the bass, stay under the tune, and do not rub */
      cuts.forEach(([a, z]) => u.clear(a, z, ['n_chords', 'n_pad'], 20)); const talks = (t) => T.n_melody.some((n) => n.t <= t + 60 && n.t + Math.min(n.d, 700) > t); for (const k of ['n_chords', 'n_pad']) T[k] = T[k].map((n) => (talks(n.t) ? Object.assign({}, n, { v: clamp(Math.round(n.v * 0.88), 16, 120) }) : n));
      const done = [], rubs = (n, p) => done.some((m) => m.t < n.t + n.d - 110 && m.t + m.d > n.t + 110 && [1, 11].includes(mod(p - m.p, 12))); for (const k of ['s_bass', 'n_bass', 'n_melody', 'n_chords', 'n_pad']) { if (k[0] === 'n') T[k] = T[k].map((n) => { if (n.d < 230 || !rubs(n, n.p)) return n; const ch = chordAt(n.t); for (let d = 1; d < 8; d++) for (const p of [n.p - d, n.p + d]) if (ch.includes(mod(p, 12)) && !rubs(n, p)) return Object.assign({}, n, { p }); return k === 'n_bass' || k === 'n_melody' ? n : null; }).filter(Boolean); done.push(...T[k].filter((n) => n.d >= 230)); }
    };

    // the choir listens to the conductor too: first the tune and the choir take turns, then the choir leads, and nobody sings through the silence
    RT.turns = function (tr, c) { const T = tr.notes, barOf = (n) => Math.floor((n.t + 40) / BT), top = tr.scenes.find((x) => x.scene === 'top'), said = {}; (T.n_melody || []).forEach((n) => { said[barOf(n)] = (said[barOf(n)] || 0) + 1; }); const half = (b) => { const x = tr.scenes.find((q) => b >= q.b && b < q.b + q.bars); return x && x.scene === 'top' && b >= x.b + x.bars / 2; }; c.notes = c.notes.filter((n) => half(barOf(n)) || !(said[barOf(n)] >= 2)); const sung = new Set(); c.notes.forEach((n) => { for (let b = barOf(n); b <= (n.t + n.d - 120) / BT; b++) sung.add(b); }); T.n_melody = (T.n_melody || []).filter((n) => !(half(barOf(n)) && sung.has(barOf(n))));
      if (top && top.b) { const z = top.b * BT, still = (a) => !Object.values(T).some((xs) => xs.some((n) => n.t < z - 40 && n.t + n.d > a + 60)), a = still(z - BT) ? z - BT : still(z - BT / 2 + 60) ? z - BT / 2 + 60 : null; if (a != null) c.notes = c.notes.filter((n) => !(n.t >= a - 30 && n.t < z - 30)).map((n) => (n.t < a && n.t + n.d > a ? Object.assign({}, n, { d: Math.max(60, Math.round(a - n.t)) }) : n)); } };

    /* ---------- one retake ---------- */
    // o: {kind, genre, seed, rec?, heart?, not?, bytes?}. A record or a heart that comes along is kept.
    RT.make = async function (o, say) { const breathe = () => new Promise((q) => setTimeout(q, 0)); let rec = o.rec; if (!rec) { tell(say, 'A new song is being written…'); await breathe(); rec = await RT.source[o.src || o.kind](Object.assign({}, o, { genre: o.from || o.genre }), say); } let h = o.heart; if (!h) { tell(say, 'Looking for the heart of the song…'); await breathe(); h = RT.findHeart(o.src || o.kind, rec, o.seed, o.not, o.wish); } if (!h) throw new Error('no heart'); const { st, off } = RT.cut(rec, h), tr = await Dig.build(rec, st, { genre: o.genre, seed: o.seed, off, openAll: true, conduct: o.noConduct ? null : RT.conduct, only: o.kind === 'groove' ? 'beat' : null }, (n) => tell(say, ['', 'The band listens to the heart…', 'The band tries another groove…', 'The story comes together…'][n]));
      if (o.kind === 'anthem') { tell(say, 'The choir comes in…'); await breathe(); const c = RT.choir(tr, o.seed); if (c && c.notes.length) { if (!o.noConduct) RT.turns(tr, c); /* the choir listens too: it lets a solo sing, and it does not see the wolf either */ const quiet = (tr.marks || []).filter((m) => /^Solo/.test(m.text) && !m.open).map((m) => [m.t - 30, m.t + 4 * BT - 60]).concat(tr.wolf ? [[tr.wolf.a - 30, tr.wolf.z - 30]] : []); c.notes = c.notes.filter((n) => !quiet.some(([a, z]) => n.t >= a && n.t < z)).map((n) => { const q = quiet.find(([a]) => n.t < a && n.t + n.d > a + 20); return q ? Object.assign({}, n, { d: Math.max(60, Math.round(q[0] - n.t)) }) : n; }); tr.choir = c; const cs = new Set(c.notes.map((n) => Math.floor(n.t / BT))); if (tr.notes.n_pad) tr.notes.n_pad = tr.notes.n_pad.filter((n) => !cs.has(Math.floor(n.t / BT))); } }
      return { rec, heart: h, tr }; };
    RT.midi = function (tr, o) { const fs = Dig.trackMidi(tr, o); if (tr.choir && !(o.off && o.off.choir)) { const ns = tr.choir.notes.map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v })); ns.cc = tr.choir.cc.filter((c) => c.t < tr.len).map((c) => ({ t: c.t, c: 1, v: c.v })); fs.push({ key: 'choir', name: 'Choir', data: E.writeMidi([{ name: 'Choir', channel: 15, notes: ns }], { bpm: tr.bpm, meter: '4/4', title: (o.title || 'Track') + ' Choir', markers: tr.scenes.map((x) => ({ t: x.b * BT, text: Dig.SCENE[x.scene] })) }) }); } return fs; };
    return RT;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = add; else root.Retake = add(root.Dig, root.DMM);
})(typeof window !== 'undefined' ? window : globalThis);
;
window.RETAKE_NW = {"W1":["Silent","Velvet","Cosmic","Hollow","Distant","Quiet","Secret","Hidden","Gentle","Tender","Dusty","Misty","Foggy","Hazy","Smoky","Dreamy","Sleepy","Lonely","Ancient","Faded","Fragile","Frozen","Silky","Satin","Woolen","Feathered","Mossy","Sandy","Salty","Sunken","Drowned","Buried","Forgotten","Haunted","Sacred","Holy","Divine","Pagan","Mystic","Mythic","Lunar","Solar","Stellar","Astral","Celestial","Orbital","Nocturnal","Twilight","Moonlit","Starlit","Candlelit","Lamplit","Shadowed","Veiled","Masked","Muted","Whispered","Soft","Warm","Cold","Cool","Icy","Frosty","Humid","Tropical","Arctic","Polar","Desert","Coastal","Oceanic","Tidal","Rainy","Stormy","Windy","Cloudy","Sunny","Shady","Dim","Pale","Hazed","Ghostly","Spectral","Phantom","Elusive","Endless","Infinite","Eternal","Timeless","Ageless","Vintage","Antique","Rustic","Wooden","Paper","Canvas","Leather","Linen","Cotton","Porcelain","Marble","Granite","Stone","Concrete","Rusted","Tarnished","Weathered","Worn","Broken","Cracked","Shattered","Scattered","Tangled","Woven","Knotted","Folded","Crumpled","Polished","Lacquered","Gilded","Plated","Enameled","Frosted","Clouded","Blurred","Grainy","Noisy","Static","Analog","Vinyl","Tape","Hollowed","Echoing","Resonant","Sonic","Tonal","Modal","Harmonic","Melodic","Lyrical","Poetic","Romantic","Wistful","Nostalgic","Melancholy","Somber","Solemn","Serene","Tranquil","Placid","Calm","Still","Peaceful","Mellow","Lazy","Idle","Hypnotic","Floating","Weightless","Airy","Ethereal","Bodiless","Formless","Shapeless","Nameless","Faceless","Wordless","Soundless","Restless","Sleepless","Homeless","Careless","Fearless","Reckless","Lawless","Boundless","Bottomless","Starless","Sunless","Moonless","Tideless","Windless","Painless","Gracious","Graceful","Elegant","Noble","Royal","Regal","Imperial","Majestic","Grand","Humble","Modest","Simple","Pure","Clean","Clear","Bright","Luminous","Radiant","Glowing","Shining","Gleaming","Glimmering","Shimmering","Sparkling","Twinkling","Flickering","Fading","Waning","Waxing","Rising","Setting","Falling","Drifting","Wandering","Lost","Found","Chosen","Blessed","Cursed","Wicked","Gothic","Baroque","Rococo","Victorian","Futurist","Retro","Modern","Atomic","Quantum","Digital","Virtual","Synthetic","Plastic","Chrome","Mirrored","Liquid","Molten","Smoldering","Ashen","Charred","Gossamer","Lucid","Sunlit","Ornate","Velveteen","Opaline","Wintry","Dreamlike"],"W2":["Kinetic","Fluid","Linear","Rapid","Swift","Quick","Fast","Slow","Steady","Stable","Shaky","Wobbly","Jittery","Nervous","Frantic","Manic","Hyper","Electric","Magnetic","Dynamic","Pulsing","Throbbing","Thumping","Pounding","Rolling","Spinning","Turning","Twisting","Swirling","Whirling","Looping","Cycling","Rotating","Orbiting","Bouncing","Jumping","Leaping","Skipping","Hopping","Dancing","Swinging","Swaying","Rocking","Shaking","Rattling","Stomping","Marching","Running","Racing","Rushing","Chasing","Hunting","Climbing","Soaring","Flying","Gliding","Sliding","Slipping","Rippling","Flowing","Streaming","Pouring","Flooding","Surging","Crashing","Breaking","Bursting","Exploding","Erupting","Igniting","Burning","Blazing","Flaming","Firing","Charging","Driving","Pushing","Pulling","Lifting","Dropping","Sinking","Diving","Plunging","Tumbling","Spiraling","Ascending","Descending","Accelerating","Bending","Stretching","Expanding","Shrinking","Unfolding","Opening","Closing","Breathing","Beating","Ticking","Clicking","Snapping","Popping","Cracking","Buzzing","Humming","Droning","Ringing","Chiming","Clanging","Booming","Roaring","Howling","Screaming","Shouting","Calling","Singing","Chanting","Grooving","Funky","Jazzy","Bluesy","Soulful","Punchy","Snappy","Crisp","Tight","Loose","Sloppy","Lean","Heavy","Light","Dense","Sparse","Thick","Thin","Wide","Narrow","Deep","Shallow","High","Low","Loud","Raw","Rough","Smooth","Sharp","Blunt","Hard","Tough","Solid","Brittle","Elastic","Rubber","Bouncy","Agile","Nimble","Lithe","Fleet","Brisk","Lively","Vivid","Vibrant","Wild","Feral","Savage","Fierce","Bold","Brave","Daring","Furious","Angry","Hungry","Thirsty","Greedy","Eager","Hasty","Urgent","Pressing","Relentless","Tireless","Unstoppable","Overdriven","Distorted","Saturated","Compressed","Amplified","Boosted","Pumped","Juiced","Wired","Charged","Loaded","Primed","Locked","Synced","Phased","Shifted","Displaced","Detuned","Pitched","Bent","Warped","Skewed","Tilted","Angled","Crooked","Zigzag","Jagged","Staggered","Stuttered","Stammered","Glitched","Fractured","Splintered","Shredded","Chopped","Sliced","Diced","Cut","Spliced","Mixed","Blended","Fused","Merged","Bonded","Linked","Chained","Coupled","Paired","Doubled","Tripled","Layered","Stacked","Piled","Packed","Crowded","Swarming","Teeming","Bustling","Hustling","Busy","Awake","Alert","Alive","Living","Pulsating","Radiating","Vibrating","Oscillating","Resonating","Modulating","Alternating","Repeating","Recurring","Returning","Reversing","Inverted","Flipped","Rotated","Translated","Scaled","Stretched","Quantized","Shuffled","Syncopated","Offbeat","Upbeat","Downbeat","Backbeat","Polyrhythmic","Strutting","Swaggering","Prowling","Stalking","Creeping","Crawling","Lurking","Sneaking","Rambling","Roaming","Roving","Travelling","Journeying","Voyaging","Sailing","Cruising","Coasting","Freewheeling","Barreling","Hurtling","Careening","Rocketing","Launching","Blasting","Thundering","Rumbling","Grinding","Churning","Pumping","Hammering","Drilling"],"W3":["Crimson","Scarlet","Ruby","Cherry","Rose","Coral","Salmon","Peach","Apricot","Amber","Honey","Golden","Gold","Saffron","Mustard","Lemon","Lime","Olive","Moss","Jade","Emerald","Mint","Sage","Forest","Pine","Teal","Cyan","Aqua","Turquoise","Azure","Cobalt","Sapphire","Navy","Indigo","Ultramarine","Violet","Purple","Lilac","Lavender","Mauve","Plum","Orchid","Magenta","Fuchsia","Pink","Blush","Ivory","Cream","Pearl","Silver","Platinum","Steel","Iron","Copper","Bronze","Brass","Rust","Ochre","Umber","Sienna","Sepia","Tan","Beige","Khaki","Taupe","Ash","Smoke","Charcoal","Graphite","Onyx","Obsidian","Ebony","Jet","Ink","Black","White","Grey","Gray","Snow","Chalk","Bone","Milk","Neon","Ultraviolet","Infrared","Fluorescent","Pastel","Matte","Glossy","Metallic","Iridescent","Opal","Prism","Spectrum","Rainbow","Holographic","Sunset","Sunrise","Dusk","Dawn","Midnight","Noon","Evening","Morning","Autumn","Winter","Summer","Spring","Harvest","Ember","Flame","Fire","Ice","Frost","Storm","Thunder","Lightning","Rain","Cloud","Mist","Fog","Haze","Shadow","Dark","Hot","Burnt","Smoked","Toasted","Roasted","Baked","Sunburnt","Rosewood","Mahogany","Walnut","Cedar","Oak","Birch","Bamboo","Coffee","Cocoa","Chocolate","Caramel","Vanilla","Cinnamon","Ginger","Pepper","Paprika","Tangerine","Orange","Citrus","Grape","Berry","Wine","Burgundy","Claret","Maroon","Garnet","Topaz","Citrine","Quartz","Diamond","Crystal","Glass","Amethyst","Tourmaline","Malachite","Lapis","Celadon","Vermilion","Carmine","Cadmium","Cinnabar","Woad","Henna","Kohl","Tar","Oil","Petrol","Velour","Suede","Denim","Tweed","Silk","Lace","Gauze","Acid","Toxic","Radioactive","Nuclear","Plasma","Laser","Tropic","Jungle","Savanna","Tundra","Ocean","Sea","River","Lake","Harbor","Island","Coastline","Canyon","Valley","Mountain","Alpine","Glacier","Volcanic","Lava","Magma","Sulfur","Mercury","Nickel","Zinc","Tin","Lead","Titanium","Uranium","Moonstone","Sunstone","Bloodstone","Firestone","Starstone","Skyline","Highland","Lowland","Northern","Southern","Eastern","Western","Inner","Outer","Upper","Lower","First","Last","Second","Third","Final","Early","Late","Lucky","Dear","Sweet","Bitter","Sour","Spicy","Free","Lone","Twin","Double","Single","Half","Full","Empty","Open","Closed"],"W4":["Echo","Grid","Mirror","Window","Door","Gate","Bridge","Tower","Wall","Arch","Dome","Pillar","Column","Stair","Ladder","Corridor","Hallway","Tunnel","Cave","Chamber","Vault","Cellar","Attic","Balcony","Terrace","Garden","Courtyard","Plaza","Square","Circle","Spiral","Helix","Cube","Sphere","Cone","Pyramid","Lens","Frame","Panel","Tile","Brick","Block","Beam","Wire","Cable","Chain","Rope","Thread","Ribbon","Strip","Band","Ring","Loop","Knot","Web","Net","Mesh","Lattice","Matrix","Array","Pattern","Mosaic","Collage","Fresco","Portrait","Sketch","Outline","Silhouette","Contour","Profile","Shape","Figure","Form","Body","Shell","Husk","Seed","Root","Branch","Leaf","Petal","Stem","Thorn","Vine","Tree","Field","Meadow","Hill","Peak","Ridge","Cliff","Shore","Beach","Dune","Reef","Wave","Tide","Current","Stream","Creek","Brook","Pond","Lagoon","Bay","Gulf","Strait","Channel","Canal","Harbour","Pier","Dock","Lighthouse","Beacon","Lantern","Candle","Torch","Flare","Spark","Star","Comet","Meteor","Planet","Moon","Sun","Galaxy","Nebula","Orbit","Satellite","Rocket","Station","Engine","Motor","Turbine","Piston","Gear","Wheel","Lever","Pulley","Hinge","Valve","Pipe","Tube","Hose","Pump","Tank","Barrel","Drum","Bell","Gong","Cymbal","Horn","Flute","Harp","Lyre","Organ","Piano","Violin","Cello","Guitar","Banjo","Bass","Synth","Sampler","Sequencer","Oscillator","Filter","Mixer","Speaker","Amplifier","Radio","Antenna","Receiver","Transmitter","Dial","Switch","Button","Knob","Fader","Slider","Meter","Gauge","Clock","Watch","Compass","Map","Atlas","Globe","Chart","Diagram","Blueprint","Model","Sculpture","Statue","Monument","Temple","Shrine","Altar","Chapel","Cathedral","Palace","Castle","Fortress","Citadel","Market","Bazaar","Arcade","Gallery","Museum","Library","Archive","Theater","Cinema","Studio","Stage","Arena","Stadium","Circus","Carnival","Parade","Motel","Hotel","Diner","Cafe","Bar","Club","Lounge","Ballroom","Disco","Garage","Warehouse","Factory","Foundry","Workshop","Mill","Farm","Ranch","Prairie","Oasis","Mirage","Horizon","Highway","Avenue","Boulevard","Street","Alley","Lane","Road","Path","Trail","Track","Rail","Railway","Platform","Terminal","Airport","Runway","Hangar","Cockpit","Cabin","Capsule","Pod","Module","Unit","Cell","Atom","Molecule","Fossil","Relic","Totem","Mask","Crown","Throne","Sword","Shield","Arrow","Anchor","Sail","Mast","Hull","Raft","Canoe","Ship","Boat","Ferry","Submarine","Train","Tram","Bus","Taxi","Bicycle","Skateboard","Kite","Balloon","Feather","Wing","Claw","Fang","Tail","Eye","Hand","Heart","Vein"],"W5":["Drift","Phase","Flux","Pulse","Signal","Frequency","Wavelength","Amplitude","Resonance","Harmony","Melody","Rhythm","Tempo","Groove","Swing","Shuffle","Cadence","Chord","Scale","Mode","Key","Tone","Timbre","Noise","Silence","Feedback","Delay","Reverb","Chorus","Flanger","Tremolo","Vibrato","Sustain","Decay","Release","Attack","Envelope","Gain","Drive","Fuzz","Overtone","Undertone","Fundamental","Interval","Octave","Unison","Dissonance","Tension","Balance","Symmetry","Gravity","Momentum","Inertia","Velocity","Motion","Friction","Pressure","Density","Entropy","Energy","Power","Force","Charge","Voltage","Circuit","Logic","Code","Algorithm","Protocol","Sequence","Series","Cycle","Iteration","Recursion","Fractal","Chaos","Order","System","Network","Structure","Process","Function","Variable","Constant","Equation","Formula","Theorem","Paradox","Theory","Hypothesis","Dimension","Plane","Vector","Axis","Angle","Curve","Arc","Line","Point","Vertex","Node","Edge","Border","Boundary","Limit","Threshold","Margin","Distance","Depth","Height","Width","Length","Volume","Mass","Weight","Measure","Ratio","Proportion","Fraction","Digit","Number","Zero","Infinity","Origin","Genesis","Exodus","Omen","Oracle","Prophecy","Destiny","Fate","Fortune","Chance","Luck","Hazard","Risk","Promise","Oath","Vow","Pact","Treaty","Accord","Truce","Rebellion","Revolution","Evolution","Mutation","Transition","Transformation","Metamorphosis","Rebirth","Renaissance","Revival","Awakening","Dream","Vision","Illusion","Memory","Reverie","Nostalgia","Longing","Desire","Passion","Devotion","Rapture","Bliss","Euphoria","Trance","Hypnosis","Meditation","Prayer","Ritual","Ceremony","Mystery","Riddle","Enigma","Cipher","Glyph","Rune","Symbol","Sign","Token","Whisper","Rumor","Story","Legend","Myth","Fable","Saga","Chronicle","Anthem","Hymn","Ballad","Lullaby","Serenade","Requiem","Elegy","Ode","Sonnet","Verse","Refrain","Motif","Theme","Variation","Fugue","Canon","Prelude","Interlude","Overture","Finale","Encore","Coda","Epilogue","Prologue","Chapter","Episode","Moment","Instant","Season","Era","Epoch","Age","Century","Decade","Hour","Minute","Daybreak","Nightfall","Eclipse","Solstice","Equinox","Zenith","Apex","Summit","Abyss","Void","Vacuum","Ether","Aura","Halo","Spirit","Soul","Ghost","Shade","Specter","Presence","Absence","Departure","Arrival","Return","Escape","Exile","Journey","Voyage","Odyssey","Quest","Mission","Expedition","Pilgrimage","Passage","Crossing","Migration","Flight","Fall","Rise","Ascent","Descent","Collapse","Surrender","Victory","Glory","Honor","Grace","Mercy","Freedom","Liberty","Justice","Wisdom","Truth","Faith","Hope","Love","Joy","Fear","Rage","Grief","Sorrow","Comfort","Shelter","Refuge","Haven","Sanctuary","Paradise","Utopia","Nowhere","Elsewhere","Somewhere","Anywhere"],"PREP":["Through","Under","Beyond","Into","On","Across","Inside","Above","Below","Behind","Over","Beneath","Within","After","Before","Past","Toward","Around","Along","Against","Among","Beside","Upon","Amid"]}