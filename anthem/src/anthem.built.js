/* Divine Anthem: one button, a whole track with band, beat and choir.
   The Music Studio engine writes the song, the Choir Machine sings with it; the machine sketches several, keeps the best,
   and remembers what it gave you. The ear and the judge are shared with Divine Opus. */
(function (root) {
  const D = root.DMM, C = root.Choir, PPQ = D.PPQ;
  const FEELINGS = { heroic: { name: 'Heroic' }, tender: { name: 'Tender' }, mysterious: { name: 'Mysterious' }, joyful: { name: 'Joyful' }, melancholy: { name: 'Melancholy' }, stormy: { name: 'Stormy' }, dreamy: { name: 'Dreamy' }, solemn: { name: 'Solemn' } };
  const Y = { FEELINGS }, FEELS = Object.keys(FEELINGS);
  const MAJ = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], MIN = MAJ.map((x) => x.toLowerCase());
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (bytes) => { let h = 2166136261; const n = Math.min(bytes.length, 1 << 20), step = Math.max(1, Math.floor(bytes.length / n)); for (let i = 0; i < bytes.length; i += step) { h ^= bytes[i]; h = Math.imul(h, 16777619); } return h >>> 0; };
  const strHash = (s) => hash(new TextEncoder().encode(String(s)));

  // ---------- judging a sketch ----------
  const entropy = (arr) => { const m = {}; for (const x of arr) m[x] = (m[x] || 0) + 1; const n = arr.length || 1; let h = 0; for (const k in m) { const p = m[k] / n; h -= p * Math.log2(p); } return h; };
  const figures = (mel) => { const iv = []; for (let i = 1; i < mel.length; i++) iv.push(mel[i].p - mel[i - 1].p); const f = {}; for (let i = 0; i + 3 < iv.length; i++) { const g = iv.slice(i, i + 3).join(); f[g] = (f[g] || 0) + 1; } return Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 60).map((x) => x[0]); };
  function judge(A, choir, p, history) {
    const mel = A.mel, iv = []; for (let i = 1; i < mel.length; i++) iv.push(mel[i].p - mel[i - 1].p);
    const ivEnt = entropy(iv.map((x) => { const a = Math.abs(x); return a > 7 ? 8 : a === 6 ? 5 : a; })) / 3;
    const rhEnt = entropy(mel.map((n) => Math.round(n.d / 120))) / 3;
    const ps = mel.map((n) => n.p), range = ps.length ? Math.max(...ps) - Math.min(...ps) : 0, rangeS = 1 - Math.min(1, Math.abs(range - 19) / 14);
    let ping = 0; for (let i = 2; i < ps.length; i++) if (ps[i] === ps[i - 2] && Math.abs(ps[i] - ps[i - 1]) <= 2 && ps[i] !== ps[i - 1]) ping++; ping /= Math.max(1, ps.length);
    const dyn = A.dyn, top = dyn.indexOf(Math.max(...dyn)) / Math.max(1, dyn.length - 1), arc = top > 0.5 && top < 0.95 ? 1 : 0.3, dynR = Math.max(...dyn) - Math.min(...dyn.filter((x) => x > 0));
    const roles = new Set(choir.roles), choirS = roles.size / 8 + (roles.has('rest') ? 0.3 : 0) + (roles.has('tutti') ? 0.3 : 0);
    const figs = figures(mel); let sim = 0, same = 0; const combo = p.era + '/' + p.style + '/' + p.chain.map((c) => c.form).join('-');
    for (const h of history) { const s = new Set(h.figs); let k = 0; for (const g of figs) if (s.has(g)) k++; sim = Math.max(sim, k / Math.max(1, Math.min(figs.length, h.figs.length))); if (h.combo === combo) same = 1; }
    let fresh = 0; const last = history.slice(-3); for (const h of last) { const [era, , forms] = (h.combo || '').split('/'); if (forms && forms.split('-')[0] === p.chain[0].form) fresh += 0.7; if (era === p.era) fresh += 0.4; }
    const score = -fresh + 2 * ivEnt + 1.5 * rhEnt + rangeS + arc + 1.2 * dynR + choirS - 6 * ping - 3 * sim - 1.2 * same;
    return { score, figs, combo, parts: { ivEnt, rhEnt, range, ping, arc, sim } };
  }

  // ---------- one file: the orchestra and the choir on its own track ----------
  const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
  // read a track chunk into absolute-time events, raw bytes kept (running status written out)
  function readTrack(d) { const ev = []; let i = 0, t = 0, rs = 0; const vl = () => { let v = 0, c; do { c = d[i++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80); return v; };
    while (i < d.length) { t += vl(); let st = d[i]; if (st & 0x80) i++; else st = rs;
      if (st === 0xff) { const ty = d[i++], s0 = i, l = vl(), body = Array.from(d.subarray(i, i + l)); i += l; if (ty === 0x2f) break; ev.push({ t, b: [0xff, ty, ...Array.from(d.subarray(s0, s0 + (i - l - s0))), ...body], ty }); continue; }
      if (st === 0xf0 || st === 0xf7) { const s0 = i, l = vl(); i += l; ev.push({ t, b: [st, ...Array.from(d.subarray(s0, i))] }); continue; }
      rs = st; const n = (st & 0xf0) === 0xc0 || (st & 0xf0) === 0xd0 ? 1 : 2; ev.push({ t, b: [st, ...Array.from(d.subarray(i, i + n))] }); i += n; }
    return ev; }
  const writeTrack = (ev) => { const body = []; let last = 0; ev.sort((a, b) => a.t - b.t || (a.o || 0) - (b.o || 0)); for (const e of ev) { body.push(...vlq(Math.max(0, e.t - last)), ...e.b); last = Math.max(last, e.t); } body.push(0, 0xff, 0x2f, 0); return body; };
  // no conductor track: tempo, metre and markers ride along on the first instrument, so the file starts at Piccolo and ends at Choir
  function noConductor(b) {
    const chunks = []; let i = 14; while (i + 8 <= b.length) { const l = ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]) >>> 0; chunks.push(b.subarray(i + 8, i + 8 + l)); i += 8 + l; }
    if (chunks.length < 2) return b;
    const cond = readTrack(chunks[0]).filter((e) => e.ty !== 0x03).map((e) => Object.assign(e, { o: -1 })), first = readTrack(chunks[1]);
    const merged = [new Uint8Array(writeTrack(first.filter((e) => e.ty === 0x03).concat(cond, first.filter((e) => e.ty !== 0x03))))].concat(chunks.slice(2).map((c) => c));
    let size = 14; for (const c of merged) size += 8 + c.length; const out = new Uint8Array(size); out.set(b.subarray(0, 14), 0); const nt = merged.length; out[10] = nt >> 8; out[11] = nt & 255; if (out[9] === 0) out[9] = 1;
    let o = 14; for (const c of merged) { const L = c.length; out.set([0x4d, 0x54, 0x72, 0x6b, (L >>> 24) & 255, (L >>> 16) & 255, (L >>> 8) & 255, L & 255], o); out.set(c, o + 8); o += 8 + L; }
    return out;
  }
  function withChoir(orch, ch, name) {
    const b = orch, ntr = (b[10] << 8) | b[11], ev = [];
    const txt = (s) => Array.from(new TextEncoder().encode(s));
    ev.push([0, 0, [0xff, 0x03, ...vlq(txt(name).length), ...txt(name)]]);
    for (const c of ch.cc) ev.push([c.t, 1, [0xbf, 1, c.v]]);
    for (const m of ch.markers) { const t = txt('Choir: ' + m.text); ev.push([m.t, 1, [0xff, 0x01, ...vlq(t.length), ...t]]); }
    for (const n of ch.notes) { ev.push([n.t, 2, [0x9f, n.p, n.v]]); ev.push([n.t + n.d, 0, [0x8f, n.p, 0]]); }
    ev.sort((a, x) => a[0] - x[0] || a[1] - x[1]);
    const body = []; let last = 0; for (const [t, , d] of ev) { body.push(...vlq(Math.max(0, t - last)), ...d); last = Math.max(last, t); }
    body.push(0, 0xff, 0x2f, 0);
    const out = new Uint8Array(b.length + 8 + body.length); out.set(b, 0);
    const nt = ntr + 1; out[10] = nt >> 8; out[11] = nt & 255; if (out[9] === 0) out[9] = 1;
    let o = b.length; out.set([0x4d, 0x54, 0x72, 0x6b, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255], o); out.set(body, o + 8);
    return out;
  }


  // ---------- drop anything: the machine listens to it ----------
  const WORDS = {
    heroic: 'hero brave victory win fight proud glory strong held moed overwinning trots sieg mut stolz kracht',
    tender: 'love dear soft kiss heart gentle lief liefde zacht hart kus sanft liebe herz zart',
    mysterious: 'dark secret night shadow mystery fog unknown donker geheim nacht schaduw mist dunkel geheimnis schatten',
    joyful: 'happy joy sun party dance laugh fun blij feest zon dans lachen vrolijk froh freude sonne tanz',
    melancholy: 'sad rain alone tears lost miss grey verdriet regen alleen tranen gemis traurig allein tränen',
    stormy: 'storm angry war wild wind fire chase boos oorlog wild vuur jacht sturm wut krieg feuer',
    dreamy: 'dream sleep cloud float moon sky star droom slapen wolk maan lucht ster traum schlaf wolke mond himmel',
    solemn: 'church god prayer holy honour ceremony memory kerk gebed heilig eer herdenking kirche gebet heilig ehre'
  };
  function fromText(t, name) {
    const w = t.toLowerCase(), sc = {}; for (const [f, list] of Object.entries(WORDS)) sc[f] = list.split(' ').filter((x) => w.includes(x)).length;
    const best = Object.entries(sc).sort((a, b) => b[1] - a[1])[0], seed = strHash(t), feel = best[1] ? best[0] : FEELS[seed % FEELS.length];
    return { feel, seed, desc: (name || 'your words') + ': ' + (best[1] ? 'it reads as ' : 'it gives off ') + Y.FEELINGS[feel].name.toLowerCase() };
  }
  async function fromImage(file) {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode(); const cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 48, 48); URL.revokeObjectURL(url);
    const d = g.getImageData(0, 0, 48, 48).data; let r = 0, gg = 0, b = 0, sat = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); sat += mx ? (mx - mn) / mx : 0; }
    r /= n; gg /= n; b /= n; sat /= n; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), light = (mx + mn) / 510;
    let hue = 0; if (mx !== mn) { hue = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4; hue = (hue * 60 + 360) % 360; }
    let feel, col;
    if (sat < 0.15) { feel = light < 0.45 ? 'solemn' : 'dreamy'; col = light < 0.45 ? 'grey and dark' : 'pale and quiet'; }
    else if (hue < 25 || hue >= 335) { feel = light < 0.45 ? 'stormy' : 'heroic'; col = 'red'; }
    else if (hue < 70) { feel = 'joyful'; col = 'warm and golden'; }
    else if (hue < 160) { feel = 'tender'; col = 'green'; }
    else if (hue < 250) { feel = light < 0.45 ? 'mysterious' : 'dreamy'; col = light < 0.45 ? 'deep blue' : 'light blue'; }
    else { feel = light < 0.5 ? 'melancholy' : 'dreamy'; col = 'violet'; }
    const seed = (Math.round(r) * 65599 + Math.round(gg) * 257 + Math.round(b) + strHash(file.name)) >>> 0;
    return { feel, seed, desc: file.name + ': ' + col + (light < 0.4 ? ', dark' : light > 0.65 ? ', bright' : '') + ', so ' + Y.FEELINGS[feel].name.toLowerCase() };
  }
  async function fromAudio(buf, name) {
    const ac = new (window.AudioContext || window.webkitAudioContext)(); const au = await ac.decodeAudioData(buf.slice(0)); ac.close && ac.close();
    const x = au.getChannelData(0), F = 2048, rms = []; let zc = 0;
    for (let i = 0; i + F < x.length; i += F * 4) { let s = 0; for (let k = 0; k < F; k++) { s += x[i + k] * x[i + k]; if (k && (x[i + k] > 0) !== (x[i + k - 1] > 0)) zc++; } rms.push(Math.sqrt(s / F)); }
    const mean = rms.reduce((a, v) => a + v, 0) / (rms.length || 1), sd = Math.sqrt(rms.reduce((a, v) => a + (v - mean) * (v - mean), 0) / (rms.length || 1)), bright = zc / (rms.length * F || 1), dynam = sd / (mean || 1);
    const loud = mean > 0.12, high = bright > 0.06;
    const feel = loud ? (dynam > 0.5 ? 'stormy' : high ? 'joyful' : 'heroic') : (high ? (dynam > 0.6 ? 'dreamy' : 'tender') : (dynam > 0.6 ? 'mysterious' : mean < 0.05 ? 'melancholy' : 'solemn'));
    const seed = (hash(new Uint8Array(x.buffer, 0, Math.min(x.byteLength, 1 << 20))) ^ Math.round(au.duration * 1000)) >>> 0;
    return { feel, seed, len: au.duration > 240 ? 2 : null, desc: name + ': ' + (loud ? 'loud' : 'quiet') + ', ' + (high ? 'bright' : 'dark') + (dynam > 0.5 ? ', restless' : ', steady') + ', so ' + Y.FEELINGS[feel].name.toLowerCase() };
  }
  function fromMidi(bytes, name) {
    const A = C.analyseMidi(bytes), M = C.parseMidi(bytes), bpm = 60000000 / M.tempos[0].us;
    const N = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], kn = N[A.tonic], key = A.minor ? (MIN.includes(kn.toLowerCase()) ? kn.toLowerCase() : null) : (MAJ.includes(kn) ? kn : null);
    const feel = A.minor ? (bpm > 110 ? 'stormy' : bpm < 75 ? 'melancholy' : 'mysterious') : (bpm > 110 ? 'joyful' : bpm < 75 ? 'tender' : 'heroic');
    return { feel, key, seed: hash(new Uint8Array(bytes)), desc: name + ': ' + kn + (A.minor ? ' minor' : ' major') + ', ' + Math.round(bpm) + ' bpm, so ' + Y.FEELINGS[feel].name.toLowerCase() + (key ? ', in the same key' : '') };
  }
  async function listen(file) {
    const buf = await file.arrayBuffer(), bytes = new Uint8Array(buf), nm = file.name || 'your file';
    if (bytes[0] === 0x4d && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64) { try { return fromMidi(buf, nm); } catch (e) { /* fall through */ } }
    if (/^image\//.test(file.type)) { try { return await fromImage(file); } catch (e) { /* fall through */ } }
    if (/^(audio|video)\//.test(file.type) || /\.(mp3|wav|m4a|aac|ogg|flac|aif+)$/i.test(nm)) { try { return await fromAudio(buf, nm); } catch (e) { /* fall through */ } }
    if (/^text\//.test(file.type) || /\.(txt|md|lrc|csv|json|html?)$/i.test(nm)) return fromText(new TextDecoder().decode(bytes.subarray(0, 200000)), nm);
    const seed = hash(bytes), feel = FEELS[seed % FEELS.length];
    return { feel, seed, desc: nm + ': its bytes say ' + Y.FEELINGS[feel].name.toLowerCase() };
  }


  const GENRES = D.GENRE_ORDER.filter((g) => D.GENRES[g]);
  const FEEL_GENRES = { heroic: ['rock', 'punk', 'trance', 'eurodance'], tender: ['songwriter', 'pop', 'chillout'], mysterious: ['triphop', 'dubtechno', 'minimal', 'ambient'], joyful: ['funk', 'house', 'pop', 'eurodance', 'garage'],
    melancholy: ['triphop', 'synthwave', 'blues', 'songwriter'], stormy: ['dnb', 'breakbeat', 'techno', 'ebm', 'acid'], dreamy: ['ambient', 'chillout', 'dub', 'synthwave'], solemn: ['ambient', 'dubtechno', 'blues'] };
  const CHOIR = { blues: ['gospel'], rock: ['film', 'gospel'], pop: ['gospel', 'film'], hiphop: ['gospel', 'gregorian'], punk: ['gregorian', 'film'], newwave: ['film', 'polyphony'], house: ['gospel', 'film'], techno: ['gregorian', 'film'],
    acid: ['gregorian'], breakbeat: ['film'], triphop: ['film', 'polyphony'], dnb: ['film', 'gregorian'], synthwave: ['film'], divine: ['gospel', 'film'], minimal: ['gregorian'], dubtechno: ['gregorian', 'polyphony'], club: ['gospel'],
    trance: ['film', 'polyphony'], eurodance: ['film', 'gospel'], garage: ['gospel'], ebm: ['gregorian'], chillout: ['polyphony', 'film'], ambient: ['polyphony', 'gregorian'], dub: ['gospel'], funk: ['gospel'], songwriter: ['polyphony', 'film'] };
  // always the same tracks in the same order, so one Studio One template fits every song
  // Beat, Bass, Chords, Melody, Answer, then the Choir, and the Pad last (moved there after the choir is added)
  const TRACKS = [['beat', 'Beat'], ['bass', 'Bass'], ['chords', 'Chords'], ['melody', 'Melody'], ['answer', 'Answer'], ['pad', 'Pad']];
  // the last two chunks are Pad and Choir: swap them so the Pad is the bottom track
  function padLast(b) {
    const ch = []; let i = 14; while (i + 8 <= b.length) { const l = ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]) >>> 0; ch.push(b.subarray(i, i + 8 + l)); i += 8 + l; }
    if (ch.length < 2) return b; const k = ch.length; [ch[k - 2], ch[k - 1]] = [ch[k - 1], ch[k - 2]];
    const out = new Uint8Array(b.length); out.set(b.subarray(0, 14), 0); let o = 14; for (const c of ch) { out.set(c, o); o += c.length; } return out;
  }
  const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function plan(genre, hint, seed) {
    const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)]; hint = hint || {};
    const g = genre || (hint.feel && R() < 0.85 ? pick(FEEL_GENRES[hint.feel]) : pick(GENRES));
    let style = R() < 0.78 ? pick(CHOIR[g] || ['film']) : pick(['gregorian', 'polyphony', 'baroque', 'film', 'gospel']);
    const w = R(), men = w < 0.93, women = w < 0.86 || w >= 0.93;
    const tools = pickTools(rng((seed ^ 0x2545f491) >>> 0), g);
    return { genre: g, style, men, women, seed, era: g, tools, chain: [{ form: Object.values(tools).join('-') }] };
  }
  function build(p, hint) {
    const s = D.newSong(p.genre, { seed: p.seed }); hint = hint || {}; if (p.avoid && p.avoid.length) s.avoid = p.avoid; if (p.recipeBan) s.recipeBan = p.recipeBan;
    if (hint.key) { const m = /^([A-Ga-g][#b]?)$/.exec(hint.key); if (m) { const minor = hint.key === hint.key.toLowerCase(), i = MAJ.findIndex((x) => x.toLowerCase() === hint.key.toLowerCase()); if (i >= 0) { s.key = { root: i, scale: minor ? 'minor' : 'major' }; s.keyAuto = false; } } }
    const G = D.GENRES[p.genre]; if (hint.bpm && G.bpm) { let b = hint.bpm; while (b < G.bpm[0]) b *= 2; while (b > G.bpm[1]) b /= 2; if (b >= G.bpm[0] && b <= G.bpm[1]) { s.bpm = Math.round(b); s.bpmAuto = false; } }
    const BT = D.barTicks(s), markers = []; let bar = 0; const cnt = {};
    for (const sec of s.sections) { cnt[sec.type] = (cnt[sec.type] || 0) + 1; markers.push({ t: bar * BT, text: sec.type[0].toUpperCase() + sec.type.slice(1) + ' ' + cnt[sec.type] }); bar += sec.bars; }
    const tracks = band(s, hint.beat, p), first = bandMidi(s, markers, tracks);
    const choir = C.follow(first, { style: p.style, men: p.men, women: p.women, seed: p.seed ^ 0x5bd1e995, song: true });
    floorChoir(s, choir); const bytes = bandMidi(s, markers, react(tracks, choir, BT, s));
    return { s, bytes, choir, A: C.analyseMidi(first) };
  }
  // the band as MIDI; the beat speaks the language of the drum app you chose
  function bandTracks(s, beat) {
    const bp = D.PLUGINS[beat] ? beat : 'gm', fam = D.PLUGINS[bp].family && !D.PLUGINS[bp].noPlayer;
    return TRACKS.map(([part, name], i) => { let notes = []; try { notes = D.applyMask(s, part, D.renderSong(s, part, { polished: true }), part === 'beat' ? bp : 'plain', { octave: 0, roles: {}, mode: part === 'beat' && fam ? 'instrument' : undefined }); if (part !== 'beat') { const cc = notes.cc; notes = notes.filter((n) => !n.ks); if (cc) notes.cc = cc; } } catch (e) { notes = []; } return { part, name, channel: part === 'beat' ? 9 : i, notes }; });
  }
  // a floor is a whole of its own (techno, acid, house): the band is not filled up or rearranged afterwards, or the teasing would be gone. The choir waits for its moments:
  // far away in the breath, alone with the slow riff halfway, and with everybody when the riff stands there complete (Dec 27 2026)
  const floorOf = (s) => (D.danceOn && D.danceOn(s) ? D.dancePlan(s) : D.weaveOn && D.weaveOn(s) ? D.weavePlan(s) : null);
  function floorChoir(s, choir) { const P = floorOf(s); if (!P) return choir; const BT = D.barTicks(s), room = (b) => { const p = P.at[Math.max(0, Math.min(P.T - 1, b))], k = b - p.b; if (b >= P.outAt) return b < P.outAt + 2 ? 0.7 : 0; if (p.say === 'break') return 0.72; if (p.say === 'the slow riff alone') return 0.85; if (p.glory) { const j = Math.floor((b - P.glory) / 8); return p.say === 'everybody' ? 1.05 : j % 2 === 0 ? 0 : 0.92; } return 0; };
    const sung = {}; for (const part of ['melody', 'answer', 'pad', 'chords', 'bass']) { let xs = []; try { xs = D.renderSong(s, part, { polished: true }); } catch (e) { xs = []; } for (const n of xs) if (!n.ks && n.d >= 200) for (let q = Math.floor(n.t / 240); q < Math.ceil((n.t + Math.min(n.d, 1900)) / 240); q++) (sung[q] = sung[q] || new Set()).add(((n.p % 12) + 12) % 12); }
    const rubs = (t, d, p) => { let c = 0, m = 0; for (let q = Math.floor(t / 240); q < Math.ceil((t + d) / 240); q++) { m++; const x = sung[q]; if (x && (x.has((p + 1) % 12) || x.has((p + 11) % 12))) c++; } return m && c / m > 0.2; };
    choir.notes = choir.notes.map((n) => { const g = room(Math.floor((n.t + 30) / BT)); if (!g) return null; let e = Math.floor((n.t + 30) / BT); while (room(e + 1) && (e + 1) * BT < n.t + n.d) e++; let p = n.p; if (rubs(n.t, n.d, p)) { const q = [-1, 1, -2, 2, -3, 3].find((d) => { const x = [].concat(...[...Array(1)].map(() => [...(sung[Math.floor(n.t / 240)] || [])])); return x.includes(((p + d) % 12 + 12) % 12) && !rubs(n.t, n.d, p + d); }); if (q == null) return null; p += q; } return Object.assign({}, n, { p, d: Math.max(60, Math.min(n.d, (e + 1) * BT - n.t - 20)), v: clampV(n.v * g) }); }).filter(Boolean); return choir; }
  const bandMidi = (s, markers, tracks) => D.writeMidi(tracks, { bpm: s.bpm, meter: s.meter, title: s.name, markers });
  // the band listens back: where the choir holds chords the pad rests, where it sings the tune the melody steps aside,
  // and the answer only speaks in the choir's breaths
  // ---------- the arranger: one motif for everyone, breathing together, each part its own moment ----------
  const OFFBEAT = new Set(['house', 'garage', 'dub', 'dubtechno', 'trance', 'eurodance', 'minimal', 'techno', 'club']);
  // a toolbox, not a rulebook: every song draws a few ideas of its own
  const TOOLS = { pre: ['silence', 'swell', 'fill', 'none', 'none'], answer: ['counter', 'counter', 'motif', 'asis'], moment: ['bass', 'chords', 'beat', 'melody', 'none', 'none'],
    bass: ['kick', 'melody', 'free', 'free'], breath: ['every8', 'sections', 'none', 'none'], accent: ['on', 'off', 'off'] };
  function pickTools(R, genre) {
    const pick = (a) => a[Math.floor(R() * a.length)], keys = Object.keys(TOOLS), on = new Set(); const n = 2 + (R() < 0.5 ? 1 : 0);
    while (on.size < n) on.add(pick(keys)); const t = {};
    for (const k of keys) { const opts = TOOLS[k].filter((x) => !(k === 'bass' && x === 'kick' && OFFBEAT.has(genre))); const live = opts.filter((x) => !['none', 'asis', 'free', 'off'].includes(x)); t[k] = on.has(k) ? pick(live) : ({ pre: 'none', answer: 'asis', moment: 'none', bass: 'free', breath: 'none', accent: 'off' })[k]; }
    return t;
  }
  const TOOL_TEXT = { pre: { silence: 'a breath of silence before the chorus', swell: 'a swell into the chorus', fill: 'a fill into the chorus' }, answer: { motif: 'the answer echoes the melody', counter: 'a countermelody', silent: 'no answer, more space' },
    moment: { bass: 'a moment for the bass', chords: 'a moment for the chords', beat: 'a moment for the beat alone', melody: 'a moment for the melody' }, bass: { kick: 'bass and kick as one', melody: 'the bass follows the melody' },
    breath: { every8: 'breathing every eight bars', sections: 'breathing between parts' }, accent: { on: 'chords lean on the melody' } };
  const toolsText = (t) => Object.keys(t).map((k) => (TOOL_TEXT[k] || {})[t[k]]).filter(Boolean);
  function arrange(tracks, s, genre, seed, tools) {
    const R = rng((seed ^ 0x2545f491) >>> 0), BT = D.barTicks(s), P = {}, T = tools || pickTools(R, genre); for (const tr of tracks) P[tr.part] = tr;
    const secs = []; let b0 = 0; for (const x of s.sections) { secs.push({ type: x.type, from: b0, to: b0 + x.bars }); b0 += x.bars; }
    const secAt = (t) => secs.find((x) => t >= x.from * BT && t < x.to * BT), isCh = (x) => x && (x.type === 'chorus' || x.type === 'drop');
    const mel = P.melody.notes, chordsAt = (t) => { const pcs = new Set(); for (const n of P.chords.notes) if (n.t <= t && n.t + n.d > t) pcs.add(n.p % 12); if (!pcs.size) for (const n of P.bass.notes) if (n.t <= t && n.t + n.d > t) pcs.add(n.p % 12); return pcs; };
    const snap = (p, pcs) => { if (!pcs.size) return p; for (let d = 0; d < 7; d++) { if (pcs.has(((p + d) % 12 + 12) % 12)) return p + d; if (pcs.has(((p - d) % 12 + 12) % 12)) return p - d; } return p; };
    const med = (a) => a.length ? a.map((n) => n.p).sort((x, y) => x - y)[a.length >> 1] : null, melodic = ['bass', 'chords', 'pad', 'melody', 'answer'];
    const ansCenter = med(P.answer.notes) || (med(mel) != null ? med(mel) - 12 : 60), ansVel = mel.length ? Math.round(mel.reduce((a, n) => a + n.v, 0) / mel.length) - 12 : 70;
    // the answer: never an empty track; when the engine left it nearly silent it echoes the melody
    T.answer = T.answer === 'silent' ? 'asis' : T.answer; if (T.answer === 'asis' && barsOf(P.answer.notes, BT).size < b0 * 0.3) T.answer = R() < 0.25 ? 'motif' : 'counter';
    if (T.answer === 'motif' || T.answer === 'counter') {
      const keep = P.answer.notes.filter((a) => !mel.some((m) => m.t < a.t + a.d + 30 && m.t + m.d > a.t - 30));
      if (T.answer === 'motif') {
        const ch1 = secs.find(isCh), src = mel.filter((n) => !ch1 || (n.t >= ch1.from * BT && n.t < ch1.to * BT)), first = (src.length ? src : mel).slice().sort((a, b) => a.t - b.t);
        const motif = first.length ? first.filter((n) => n.t < first[0].t + BT).slice(0, 6).map((n) => ({ dt: n.t - first[0].t, d: Math.min(n.d, BT / 2), i: n.p - first[0].p })) : [];
        if (motif.length >= 2) { const span = motif[motif.length - 1].dt + motif[motif.length - 1].d, busy = (a, b) => mel.some((m) => m.t < b && m.t + m.d > a) || keep.some((x) => x.t < b && x.t + x.d > a);
          for (let b = 0; b < b0; b += 2) { const sx = secAt(b * BT); if (!sx || sx.type === 'intro' || sx.type === 'outro' || R() < 0.3) continue; if (!mel.some((m) => m.t >= (b - 2) * BT && m.t < b * BT + BT)) continue;
            for (const off of [BT, BT / 2, BT * 1.5]) { const t0 = b * BT + off; if (t0 + span > (b + 2) * BT || busy(t0 - 60, t0 + span + 60)) continue;
              const way = R() < 0.4 ? -1 : 1, base = snap(ansCenter + (R() < 0.35 ? (R() < 0.5 ? 2 : -2) : 0), chordsAt(t0));
              for (const m of motif) { const t = t0 + m.dt; keep.push({ t, d: m.d, v: Math.max(20, ansVel - (m.dt ? 4 : 0)), p: snap(base + way * m.i, chordsAt(t)) }); } break; } } }
      }
      if (T.answer === 'counter' || barsOf(keep, BT).size < b0 * 0.2) { // a countermelody: long notes moving against the melody
        let prev = ansCenter, lastMel = null;
        for (let t = 0; t < b0 * BT; t += BT / 2) { const ms = mel.filter((m) => m.t >= t && m.t < t + BT / 2); if (!ms.length) continue; const sx = secAt(t); if (!sx || sx.type === 'intro') continue;
          const mp = ms[0].p, dir = lastMel == null ? 0 : Math.sign(mp - lastMel); lastMel = mp; let q = snap(prev - dir * 2, chordsAt(t)); if (Math.abs(q - ansCenter) > 7) q = snap(ansCenter, chordsAt(t));
          if (keep.some((x) => x.t < t + BT / 2 && x.t + x.d > t)) continue; keep.push({ t, d: BT / 2 - 30, v: Math.max(20, ansVel - 8), p: q }); prev = q; } }
      P.answer.notes = keep.sort((a, b) => a.t - b.t);
    }
    // the bass
    const cnt = {}; for (const n of P.beat.notes) cnt[n.p] = (cnt[n.p] || 0) + 1; const lows = Object.keys(cnt).map(Number).sort((a, b) => a - b), kick = lows.find((p) => cnt[p] >= P.beat.notes.length * 0.1) || lows[0];
    const kicks = P.beat.notes.filter((n) => n.p === kick).map((n) => n.t), mons = mel.map((m) => m.t);
    if (T.bass !== 'free') for (const n of P.bass.notes) { if (!isCh(secAt(n.t))) continue; const tgt = (T.bass === 'kick' ? kicks : mons).find((x) => Math.abs(x - n.t) < (T.bass === 'kick' ? 70 : 120)); if (tgt != null && tgt !== n.t) { n.d = Math.max(40, n.d + n.t - tgt); n.t = tgt; } }
    if (T.accent === 'on') for (const n of P.chords.notes) { if (!isCh(secAt(n.t))) continue; n.v = Math.max(15, Math.min(127, n.v + (mel.some((m) => Math.abs(m.t - n.t) < 60) ? 12 : -8))); }
    // into the chorus
    if (T.pre !== 'none') secs.forEach((x, k) => { if (!isCh(x) || k === 0) return; const c0 = x.from * BT, gap = c0 - BT / 2, sw = c0 - 4 * BT;
      if (T.pre === 'silence') for (const tr of tracks) { tr.notes = tr.notes.filter((n) => !(n.t >= gap && n.t < c0)); if (melodic.includes(tr.part)) for (const n of tr.notes) if (n.t < gap && n.t + n.d > gap) n.d = gap - n.t; }
      if (T.pre === 'swell') for (const tr of tracks) for (const n of tr.notes) if (n.t >= sw && n.t < c0) n.v = Math.max(10, Math.min(127, Math.round(n.v * (0.7 + 0.38 * (n.t - sw) / (c0 - sw)))));
      if (T.pre === 'fill') { const inBar = P.beat.notes.filter((n) => n.t >= c0 - BT && n.t < c0 && n.p !== kick), c2 = {}; inBar.forEach((n) => c2[n.p] = (c2[n.p] || 0) + 1); const sn = Number(Object.keys(c2).sort((a, b) => c2[b] - c2[a])[0]);
        if (!isNaN(sn)) { P.beat.notes = P.beat.notes.filter((n) => !(n.t >= gap && n.t < c0 && n.p !== kick)); for (let k2 = 0; k2 < 8; k2++) P.beat.notes.push({ t: gap + k2 * BT / 16, d: 60, v: Math.min(127, 60 + k2 * 8), p: sn }); P.beat.notes.sort((a, b) => a.t - b.t); } }
      for (const tr of tracks) for (const n of tr.notes) if (n.t >= c0 && n.t < c0 + 60) n.v = Math.min(127, n.v + 8); });
    // breathing
    const ends = T.breath === 'every8' ? Array.from({ length: Math.floor(b0 / 8) }, (_, k) => (k + 1) * 8) : T.breath === 'sections' ? secs.slice(1).map((x) => x.from) : [];
    for (const b of ends) { const e = b * BT, br = e - BT / 4; if (T.pre === 'silence' && secs.some((x) => isCh(x) && x.from === b)) continue;
      for (const part of ['melody', 'answer', 'chords']) { const tr = P[part]; tr.notes = tr.notes.filter((n) => !(n.t >= br && n.t < e)); for (const n of tr.notes) if (n.t < br && n.t + n.d > br) n.d = Math.max(60, br - n.t); } }
    // a moment of its own
    if (T.moment !== 'none') { const brk = secs.find((x) => x.type === 'break' && x.to - x.from >= 4), v1 = secs.find((x) => x.type === 'verse' && x.to - x.from >= 4);
      const win = brk ? [brk.from * BT, (brk.from + Math.floor((brk.to - brk.from) / 2)) * BT] : v1 ? [(v1.to - 1) * BT, v1.to * BT] : null;
      if (win) { const only = T.moment === 'beat' ? null : T.moment; if (!only || P[only].notes.some((n) => n.t >= win[0] && n.t < win[1])) for (const p of melodic) if (p !== only) P[p].notes = P[p].notes.filter((n) => !(n.t >= win[0] && n.t < win[1])); } }
    tracks.tools = T; return tracks;
  }
  // ---------- the band, alive: every part plays its share, each song its own touch, sections that rise and fall ----------
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10] };
  const clampV = (v) => Math.max(12, Math.min(127, Math.round(v)));
  function band(s, beat, p) {
    const tracks = bandTracks(s, beat); if (floorOf(s)) return tracks; const BT = D.barTicks(s), R = rng((p.seed ^ 0x68e31da4) >>> 0), P = {}; for (const tr of tracks) P[tr.part] = tr;
    const secs = []; let b0 = 0; for (const x of s.sections) { secs.push({ type: x.type, from: b0, to: b0 + x.bars }); b0 += x.bars; }
    const H = harmony(P, s, BT); fill(P, secs, s, BT, H, R); flavour(P, secs, s, BT, H, R, p.genre);
    arrange(tracks, s, p.genre, p.seed, p.tools); lineup(P, secs, BT, p.tools || {}); groove(P, secs, BT, R, p.genre); shape(tracks, secs, BT);
    for (const tr of tracks) tr.notes.sort((a, b) => a.t - b.t); return tracks;
  }
  // what sounds at time t: the chord tones of the chords part, else a triad on the bass note
  function harmony(P, s, BT) {
    const sc = SCALES[s.key.scale] || SCALES.minor, root = s.key.root, inKey = (pc) => sc.includes(((pc - root) % 12 + 12) % 12);
    const triad = (pc) => { const deg = sc.indexOf(((pc - root) % 12 + 12) % 12); if (deg < 0) return [pc, (pc + 4) % 12, (pc + 7) % 12]; return [0, 2, 4].map((k) => (root + sc[(deg + k) % 7]) % 12); };
    const at = (t) => { const pcs = new Set(); for (const n of P.chords.notes) if (n.t <= t && n.t + n.d > t) pcs.add(n.p % 12); if (pcs.size >= 2) return pcs;
      let lo = null; for (const n of P.bass.notes) if (n.t <= t + 30 && n.t + n.d > t) lo = n; if (!lo) { let best = null; for (const n of P.bass.notes) if (n.t <= t && (!best || n.t > best.t)) best = n; lo = best; }
      return lo ? new Set(triad(lo.p % 12)) : pcs; };
    const snapTo = (p, pcs) => { if (!pcs || !pcs.size) return p; for (let d = 0; d < 7; d++) { if (pcs.has(((p + d) % 12 + 12) % 12)) return p + d; if (pcs.has(((p - d) % 12 + 12) % 12)) return p - d; } return p; };
    const scaleSnap = (p) => { for (let d = 0; d < 3; d++) { if (inKey(p - d)) return p - d; if (inKey(p + d)) return p + d; } return p; };
    const step = (p, k) => { let q = p; const dir = Math.sign(k); for (let i = 0; i < Math.abs(k); i++) { q += dir; while (!inKey(q)) q += dir; } return q; };
    return { at, snapTo, scaleSnap, step, inKey, triad };
  }
  const barsOf = (notes, BT) => { const b = new Set(); for (const n of notes) b.add(Math.floor(n.t / BT)); return b; };
  const cov = (busy, x) => { let k = 0; for (let b = x.from; b < x.to; b++) if (busy.has(b)) k++; return k / Math.max(1, x.to - x.from); };
  // parts the engine left out of a section come back: chords from the harmony, a pad as a bed, the melody developed from the chorus
  function fill(P, secs, s, BT, H, R) {
    const isCh = (x) => x.type === 'chorus' || x.type === 'drop';
    const clear = (pcs, t0, t1) => { const ms = P.melody.notes.filter((m) => m.t < t1 && m.t + m.d > t0 && m.d >= BT / 16).map((m) => m.p % 12);
      const ok = pcs.filter((pc) => !ms.some((q) => [1, 11].includes(((pc - q) % 12 + 12) % 12))); return ok.length >= 2 ? ok : pcs.slice(0, 1); };
    // chords
    let busy = barsOf(P.chords.notes, BT); const donorCh = secs.filter((x) => cov(busy, x) >= 0.6).sort((a, b) => cov(busy, b) - cov(busy, a))[0];
    const rhythm = donorCh ? P.chords.notes.filter((n) => n.t >= donorCh.from * BT && n.t < (donorCh.from + 1) * BT).map((n) => n.t - donorCh.from * BT).filter((t, i, a) => a.indexOf(t) === i) : [0, BT / 2];
    const rh = rhythm.length ? rhythm.sort((a, b) => a - b) : [0, BT / 2];
    for (const x of secs) { if (x.type === 'intro' || x.type === 'outro' || cov(busy, x) >= 0.5) continue;
      for (let b = x.from; b < x.to; b++) { if (busy.has(b) || (x.type === 'break' && b - x.from < (x.to - x.from) / 2)) continue;
        rh.forEach((o, k) => { const t = b * BT + o, d = (k + 1 < rh.length ? rh[k + 1] : BT) - o - 20, pcs = clear([...H.at(t)].slice(0, 3), t, t + d);
          let lo = 55; pcs.forEach((pc, j) => { let q = pc + 48; while (q < lo) q += 12; lo = q + 1; P.chords.notes.push({ t, d: Math.max(60, d), v: x.type === 'verse' ? 62 : 72, p: q }); }); }); } }
    // melody: verses and choruses sing; where the engine kept quiet, the chorus tune comes back developed (mirrored, shifted, fitted to the chords)
    busy = barsOf(P.melody.notes, BT); const mel = P.melody.notes;
    const donor = secs.filter((x) => cov(busy, x) >= 0.5).sort((a, b) => (isCh(b) - isCh(a)) || (cov(busy, b) - cov(busy, a)))[0];
    const src = donor ? mel.filter((n) => n.t >= donor.from * BT && n.t < donor.to * BT) : [], dl = donor ? donor.to - donor.from : 1, med = src.length ? src.map((n) => n.p).sort((a, b) => a - b)[src.length >> 1] : 72;
    // the theme: the first two bars of the chorus tune; other sections hint at it (bar one, half of bar two, bar one again
    // with a new ending, then a bar of space) so the chorus can say it in full
    const tb = donor ? donor.from : 0, theme = [0, 1].map((k) => src.filter((n) => Math.floor(n.t / BT) === tb + k));
    if (!theme[0].length && theme[1].length) theme[0] = theme[1];
    for (const x of secs) { if (!donor || x === donor || ['intro', 'outro', 'break'].includes(x.type) || cov(busy, x) >= 0.55) continue; const own = x.type === donor.type;
      for (let b = x.from; b < x.to; b++) { if (busy.has(b)) continue; const q4 = (b - x.from) % 4;
        const take = own ? src.filter((n) => Math.floor(n.t / BT) === donor.from + ((b - x.from) % dl)) : q4 === 3 ? [] : theme[q4 === 1 ? 1 : 0];
        const sb = take.length ? Math.floor(take[0].t / BT) : b, off = (b - sb) * BT;
        take.forEach((n, i) => { let t = n.t + off; if (!own && q4 === 1 && t - b * BT >= BT / 2) return; if (t >= (b + 1) * BT) return;
          let p = n.p; if (!own && q4 === 2 && i === take.length - 1) p = H.step(p, R() < 0.5 ? 2 : -2);
          const strong = (t % (BT / 4)) < 30 || n.d >= BT / 4; p = strong ? H.snapTo(p, H.at(t)) : H.scaleSnap(p); while (p > med + 9) p -= 12; while (p < med - 10) p += 12;
          mel.push({ t, d: Math.min(n.d, (b + 1) * BT - t - 10), v: clampV(n.v - (x.type === 'verse' ? 10 : 0)), p }); }); } }
    // pad: a bed under most of the song, following each chord change and leaving room for the melody
    busy = barsOf(P.pad.notes, BT);
    for (const x of secs) { if (cov(busy, x) >= 0.5) continue; const skip = x.type === 'intro' ? Math.floor((x.to - x.from) / 2) : 0;
      for (let b = x.from + skip; b < x.to; b++) { if (busy.has(b)) continue;
        for (const h of [0, BT / 2]) { const t = b * BT + h, pcs = clear([...H.at(t + 10)].slice(0, 3), t, t + BT / 2); let lo = 53;
          pcs.forEach((pc) => { let q = pc + 48; while (q < lo) q += 12; lo = q + 2; const prev = P.pad.notes.find((n) => n.p === q && n.t + n.d >= t - 12 && n.t < t);
            if (prev) prev.d = t + BT / 2 - 10 - prev.t; else P.pad.notes.push({ t, d: BT / 2 - 10, v: isCh(x) ? 58 : 48, p: q }); }); } } }
  }
  // the plan: parts come in one by one, each section gives each part a role, the answer replies to the melody
  function lineup(P, secs, BT, T) {
    const cut = (part, a, b) => { P[part].notes = P[part].notes.filter((n) => !(n.t >= a * BT && n.t < b * BT)); for (const n of P[part].notes) if (n.t < a * BT && n.t + n.d > a * BT) n.d = Math.max(40, a * BT - n.t); };
    const seen = {};
    for (const x of secs) { const k = seen[x.type] = (seen[x.type] || 0) + 1, L = x.to - x.from, half = x.from + Math.floor(L / 2);
      if (x.type === 'intro') { for (const p of ['melody', 'chords', 'answer']) cut(p, x.from, x.to); cut('pad', x.from, half); if (L >= 4) cut('bass', x.from, half); }
      if (x.type === 'verse') { if (k === 1) { cut('pad', x.from, half); cut('answer', x.from, x.to); }
        // chords lean back in the verse: one touch per half bar, softer
        const ns = P.chords.notes.filter((n) => n.t >= x.from * BT && n.t < x.to * BT), keep = ns.filter((n) => (n.t % (BT / 2)) < 30);
        if (keep.length >= ns.length * 0.3) { P.chords.notes = P.chords.notes.filter((n) => !(n.t >= x.from * BT && n.t < x.to * BT) || keep.includes(n)); for (const n of keep) { n.d = Math.max(n.d, BT / 2 - 30); n.v = clampV(n.v * 0.85); } } }
      if (x.type === 'break') { cut('chords', x.from, x.to); if (T.moment !== 'bass') cut('bass', x.from, half); }
      if (x.type === 'outro') { for (const p of ['melody', 'answer', 'chords']) cut(p, half, x.to); } }
    // the answer replies: it speaks when the melody has just finished a phrase, never on top of it
    const mel = P.melody.notes.slice().sort((a, b) => a.t - b.t), sounding = (t) => mel.some((m) => m.t <= t && m.t + m.d > t + 20), ended = (t) => mel.some((m) => m.t + m.d <= t + 20 && m.t + m.d > t - 2 * BT);
    P.answer.notes = P.answer.notes.filter((n) => !sounding(n.t) && ended(n.t));
  }
  // each song its own touch on the melody: two or three habits, never the same set twice in a row
  const HABITS = ['push', 'tail'];
  function flavour(P, secs, s, BT, H, R, genre) {
    const mel = P.melody.notes.sort((a, b) => a.t - b.t); if (mel.length < 4) return; const pick = new Set(['vary', HABITS[Math.floor(R() * HABITS.length)]]);
    const secAt = (t) => secs.find((x) => t >= x.from * BT && t < x.to * BT), isCh = (x) => x && (x.type === 'chorus' || x.type === 'drop'), add = [];
    // vary: a two-bar figure heard twice in a row changes a little the second time
    if (pick.has('vary')) { const key = (b) => mel.filter((n) => Math.floor(n.t / BT) >= b && Math.floor(n.t / BT) < b + 2).map((n) => (n.t - b * BT) + ':' + n.p).join(',');
      const last = Math.ceil(mel[mel.length - 1].t / BT); for (let b = 2; b < last; b += 2) { const k = key(b); if (!k || k !== key(b - 2)) continue; const ns = mel.filter((n) => Math.floor(n.t / BT) >= b && Math.floor(n.t / BT) < b + 2); const n = ns[ns.length - 1];
        if (R() < 0.5) n.p = H.snapTo(n.p + (R() < 0.5 ? 3 : -3), H.at(n.t)); else if (ns.length > 2) { const m = ns[1 + Math.floor(R() * (ns.length - 2))]; m.t += BT / 8; m.d = Math.max(60, m.d - BT / 8); } } }
    for (let i = 0; i < mel.length; i++) { const n = mel[i], nx = mel[i + 1], x = secAt(n.t);
      if (pick.has('push') && isCh(x) && n.t % BT < 20 && n.t > 0 && R() < 0.45) { n.t -= BT / 16; n.d += BT / 16; }
      if (pick.has('grace') && nx && Math.abs(nx.p - n.p) >= 4 && nx.t - (n.t + n.d) >= 0 && R() < 0.5) add.push({ t: nx.t - BT / 32, d: BT / 32, v: clampV(nx.v - 18), p: H.step(nx.p, nx.p > n.p ? -1 : 1) });
      if (pick.has('tail') && (!nx || nx.t - (n.t + n.d) >= BT / 2) && R() < 0.6 && n.p + 12 <= 96) add.push({ t: n.t + n.d + BT * 3 / 16, d: Math.min(BT / 4, n.d), v: clampV(n.v * 0.45), p: n.p + 12 });
      if (pick.has('turn') && n.d >= BT / 4 && x && x.type === 'verse' && R() < 0.35) { const e = n.t + n.d, u = BT / 16; n.d -= 3 * u; add.push({ t: e - 3 * u, d: u, v: clampV(n.v - 10), p: H.step(n.p, 1) }, { t: e - 2 * u, d: u, v: clampV(n.v - 12), p: n.p }, { t: e - u, d: u, v: clampV(n.v - 10), p: H.step(n.p, -1) }); } }
    P.melody.notes = mel.concat(add).sort((a, b) => a.t - b.t);
    // phrasing: the high notes sing out, phrases swell to their peak
    const ps = P.melody.notes, med = ps.map((n) => n.p).sort((a, b) => a - b)[ps.length >> 1];
    for (const n of ps) { const ph = (n.t % (2 * BT)) / (2 * BT); n.v = clampV(n.v + (n.p - med) * 1.3 + Math.sin(Math.PI * ph) * 8 - 3); }
  }
  // the beat gets its own fingerprint: an accent pattern on the hats, ghost notes on the snare, a turn at the end of phrases
  function groove(P, secs, BT, R, genre) {
    const N = P.beat.notes; if (N.length < 16) return; const cnt = {}; for (const n of N) cnt[n.p] = (cnt[n.p] || 0) + 1; const by = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a]);
    const lows = Object.keys(cnt).map(Number).sort((a, b) => a - b), kick = lows.find((p) => cnt[p] >= N.length * 0.1) || lows[0], hat = by.find((p) => p !== kick);
    const back = (p) => N.filter((n) => n.p === p && Math.abs((n.t % BT) - BT / 4) < 40 || n.p === p && Math.abs((n.t % BT) - 3 * BT / 4) < 40).length;
    const snare = by.filter((p) => p !== kick && p !== hat).sort((a, b) => back(b) - back(a))[0] ?? by.filter((p) => p !== kick).sort((a, b) => back(b) - back(a))[0];
    const mask = Array.from({ length: 16 }, (_, k) => (k % 4 === 0 ? 1.06 : k % 2 === 0 ? 0.92 : 0.7) + (R() - 0.5) * 0.3);
    for (const n of N) if (n.p === hat) n.v = clampV(n.v * mask[Math.round((n.t % BT) / (BT / 16)) % 16]);
    const secAt = (t) => secs.find((x) => t >= x.from * BT && t < x.to * BT), calm = new Set(['ambient', 'dubtechno', 'minimal', 'chillout']), add = [];
    const ghost = calm.has(genre) ? 0 : 0.25 + R() * 0.45, ghostAt = [BT / 4 - BT / 16, 3 * BT / 4 - BT / 16, 3 * BT / 4 + BT / 8, BT / 2 + BT / 16].slice(0, 2 + Math.floor(R() * 3));
    const has = (p, t) => N.some((n) => n.p === p && Math.abs(n.t - t) < 30), last = Math.max(...N.map((n) => n.t));
    for (let b = 0; b * BT < last; b++) { const x = secAt(b * BT); if (!x || x.type === 'intro' || x.type === 'outro') continue;
      if (snare != null && R() < ghost) for (const o of ghostAt) if (R() < 0.6 && !has(snare, b * BT + o)) add.push({ t: b * BT + o, d: 60, v: 22 + Math.floor(R() * 16), p: snare });
      if ((b + 1) % 8 === 0 && b + 1 < x.to && R() < 0.55 && !has(kick, b * BT + 7 * BT / 8)) add.push({ t: b * BT + 7 * BT / 8, d: 80, v: 92, p: kick }); }
    P.beat.notes = N.concat(add);
  }
  // sections rise and fall: verses hold back, choruses open up, the last one the biggest, the outro lets go
  function shape(tracks, secs, BT) {
    const lastCh = secs.filter((x) => x.type === 'chorus' || x.type === 'drop').pop();
    const f = (x, t) => { const ph = (t / BT - x.from) / Math.max(1, x.to - x.from);
      switch (x.type) { case 'intro': return 0.82 + 0.12 * ph; case 'verse': return 0.88; case 'build': case 'pre': return 0.86 + 0.16 * ph; case 'break': return 0.8; case 'outro': return 0.95 - 0.25 * ph;
        case 'chorus': case 'drop': return x === lastCh ? 1.08 : 1.0; default: return 0.92; } };
    for (const tr of tracks) { const k = tr.part === 'beat' ? 0.6 : 1; for (const n of tr.notes) { const x = secs.find((y) => n.t >= y.from * BT && n.t < y.to * BT); if (x) n.v = clampV(n.v * (1 + (f(x, n.t) - 1) * k)); } }
  }
  // a last listen: where a held melody note rubs a half step against the band, the band makes room
  function clean(Q, BT, sung) {
    const semi = (a, b) => [1, 11].includes(((a - b) % 12 + 12) % 12), at = (ns, t) => ns.filter((o) => o.t <= t && o.t + o.d > t);
    // short melody notes and anything against the choir: the melody moves to the nearest note that does not rub
    for (const n of Q.melody.notes) { if (n.d < BT / 32) continue; const mid = n.t + Math.min(n.d / 2, BT / 8), short = n.d < BT / 8;
      const ring = (short ? [Q.bass.notes, Q.chords.notes, Q.pad.notes, sung || []] : [sung || []]).flatMap((ns) => at(ns, mid));
      if (!ring.some((o) => semi(o.p, n.p))) continue; const all = [Q.bass.notes, Q.chords.notes, Q.pad.notes, sung || []].flatMap((ns) => at(ns, mid));
      for (const k of [1, -1, 2, -2, 3, -3]) if (!all.some((o) => semi(o.p, n.p + k))) { n.p += k; break; } }
    for (const n of Q.melody.notes) { if (n.d < BT / 8) continue; const mid = n.t + Math.min(n.d / 2, BT / 8);
      const bass = at(Q.bass.notes, mid); if (bass.some((o) => semi(o.p, n.p))) { const up = bass.some((o) => semi(o.p, n.p + 1)) ? -1 : 1; n.p += up; if (bass.some((o) => semi(o.p, n.p))) n.p -= 2 * up; }
      Q.pad.notes = Q.pad.notes.filter((o) => !(o.t <= mid && o.t + o.d > mid && semi(o.p, n.p)));
      const ch = at(Q.chords.notes, mid); for (const o of ch) if (semi(o.p, n.p) && ch.length >= 3) o.dead = 1;
      for (const o of at(Q.answer.notes, mid)) if (semi(o.p, n.p)) o.p += ((o.p - n.p) % 12 + 12) % 12 === 1 ? 1 : -1; }
    Q.chords.notes = Q.chords.notes.filter((o) => !o.dead);
    for (const n of Q.melody.notes) while (n.p < 52) n.p += 12; // the melody stays above the band
  }
  // the band listens back to the choir: under held choir chords the pad steps away, where the choir sings the tune the melody
  // moves to a harmony below it, and the answer only speaks in the choir's breaths
  const CARRIES = new Set(['tune', 'unison', 'tutti', 'call', 'canon', 'finale']), HOLDS = new Set(['pad', 'padHigh', 'padLow', 'drone']);
  function react(tracks, choir, BT, s) {
    if (s && floorOf(s)) return tracks;
    const role = []; choir.markers.forEach((m, k) => { const b0 = Math.round(m.t / BT), b1 = k + 1 < choir.markers.length ? Math.round(choir.markers[k + 1].t / BT) : 1e6; for (let b = b0; b < Math.min(b1, b0 + 4096); b++) role[b] = choir.roles[k]; });
    const sing = new Set(); for (const n of choir.notes) for (let b = Math.floor(n.t / BT); b <= Math.floor((n.t + n.d - 1) / BT); b++) sing.add(b);
    const starts = choir.notes.map((n) => n.t).sort((a, b) => a - b), near = (t, w) => { let lo = 0, hi = starts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m] < t - w) lo = m + 1; else hi = m; } return lo < starts.length && starts[lo] <= t + w; };
    const P = {}; for (const tr of tracks) P[tr.part] = tr; const H = s ? harmony(P, s, BT) : null, bar = (n) => Math.floor(n.t / BT);
    const out = tracks.map((tr) => Object.assign({}, tr, { notes: tr.notes.map((n) => Object.assign({}, n)) })), Q = {}; for (const tr of out) Q[tr.part] = tr;
    Q.pad.notes = Q.pad.notes.filter((n) => !(sing.has(bar(n)) && HOLDS.has(role[bar(n)]))); for (const n of Q.pad.notes) if (sing.has(bar(n))) n.v = clampV(n.v * 0.8);
    for (const n of Q.melody.notes) { const b = bar(n); if (!sing.has(b) || !CARRIES.has(role[b])) continue; n.v = clampV(n.v * 0.8);
      if (H) { const pcs = H.at(n.t); let q = null; for (const d of [3, 4, 5]) if (pcs.has(((n.p - d) % 12 + 12) % 12)) { q = n.p - d; break; } n.p = q != null ? q : H.step(n.p, -2);
        if (choir.notes.some((c) => c.t <= n.t && c.t + c.d > n.t && Math.abs(c.p - n.p) <= 2)) n.p = n.p - 12 >= 52 ? n.p - 12 : n.p + 12; } }
    Q.answer.notes = Q.answer.notes.filter((n) => !sing.has(bar(n)) || !CARRIES.has(role[bar(n)]) || !near(n.t, PPQ / 4)); for (const n of Q.answer.notes) if (sing.has(bar(n))) n.v = clampV(n.v * 0.85);
    if (!Q.answer.notes.length && tracks.find((t) => t.part === 'answer').notes.length) Q.answer.notes = tracks.find((t) => t.part === 'answer').notes.slice(0, 4).map((n) => Object.assign({}, n));
    clean(Q, BT, choir.notes); return out;
  }
  // the same song again with the beat for another drum app; the choir stays as it was
  function rebeat(r, beat) { const s = r.song, BT = D.barTicks(s), markers = []; let bar = 0; const cnt = {};
    for (const sec of s.sections) { cnt[sec.type] = (cnt[sec.type] || 0) + 1; markers.push({ t: bar * BT, text: sec.type[0].toUpperCase() + sec.type.slice(1) + ' ' + cnt[sec.type] }); bar += sec.bars; }
    r.file = padLast(withChoir(noConductor(bandMidi(s, markers, react(band(s, beat, r.p), r.choir, BT, s))), r.choir, 'Choir')); r.beat = beat; return r; }
  const BEATS = Object.keys(D.PLUGINS).filter((k) => { const p = D.PLUGINS[k]; return k !== 'plain' && (!p.parts || p.parts.includes('beat')); });
  function compose(o, onStep) {
    const history = o.history || [], n = o.sketches || 4, base = o.seed || (Math.floor(Math.random() * 1e9) + 1), avoid = history.flatMap((h) => h.sigs || []), recipeBan = history.slice(-4).map((h) => h.recipe).filter(Boolean); let best = null, i = 0;
    return new Promise((resolve, reject) => { const step = () => { try {
      const p = plan(o.genre, o.hint, (base + i * 7919) >>> 0); p.avoid = avoid; p.recipeBan = recipeBan; const s = build(p, Object.assign({}, o.hint, { beat: o.beat })), j = judge(s.A, s.choir, p, history);
      if (!best || j.score > best.j.score) best = { p, s, j }; i++; if (onStep) onStep(i, n);
      if (i < n) setTimeout(step, 20); else { const r = finish(best); r.beat = o.beat || 'gm'; resolve(r); } } catch (e) { reject(e); } }; setTimeout(step, 20); });
  }
  function finish(b) {
    const { p, s, j } = b, sg = s.s; let name = C.makeName(p.seed); for (let k = 1; k < 9; k++) { const w = name.toLowerCase().split(' ').filter((x) => x.length > 3); if (new Set(w).size === w.length) break; name = C.makeName(p.seed + k * 977); }
    const file = padLast(withChoir(noConductor(s.bytes), s.choir, 'Choir')), G = D.GENRES[p.genre], key = NOTE[sg.key.root] + ' ' + sg.key.scale, who = p.men && p.women ? 'men and women' : p.men ? 'men' : 'women';
    const BT = D.barTicks(sg); let bar = 0; const parts = sg.sections.map((x) => { const r = { t: bar * BT, text: x.type }; bar += x.bars; return r; });
    let sigs = []; try { sigs = D.songSigs(D.renderSong(sg, 'melody', { polished: true }), sg).slice(0, 120); } catch (e) { /* no melody */ }
    const recipe = D.recipeOf ? D.recipeOf(sg, 'chorus') : null;
    return { name, file, p, sigs, recipe, song: sg, choir: s.choir, A: s.A, judge: j, parts, seconds: Math.round(s.choir.seconds), title: G.name + ' · ' + key + ' · ' + Math.round(sg.bpm) + ' bpm',
      choices: [G.name, C.STYLES[p.style].name + ' choir, ' + who], fileName: ('DM_Anthem_' + name + '_' + G.name + '_' + NOTE[sg.key.root] + '_' + sg.key.scale + '_' + Math.round(sg.bpm) + 'bpm').replace(/[^\w]+/g, '_') + '.mid' };
  }
  // ---------- Live: the artist plays the hit and breaks it open ----------
  // a player, not a plan: phrase after phrase it listens to what just sounded and makes a move (tease, bring forward,
  // dig in, pull away, turn around, storm, come home, flow on); the strong elements stay recognisable, they show more of themselves
  const LIVE_EN = { intro: 0.2, verse: 0.5, prechorus: 0.65, build: 0.7, chorus: 1, drop: 1, break: 0.3, bridge: 0.45, outro: 0.25 };
  const LIVE_SEC = [['intro', /intro/i], ['prechorus', /pre/i], ['chorus', /chorus|refrain|hook/i], ['drop', /drop/i], ['build', /build|rise/i], ['break', /break/i], ['bridge', /bridge/i], ['outro', /outro|end/i], ['verse', /verse|couplet/i]];
  const LIVE_KEYS = [['beat', /beat|drum|kit|xo\b|perc/i], ['bass', /bass/i], ['chords', /chord|keys|stab/i], ['melody', /melod|lead/i], ['answer', /answer/i], ['choir', /choir|vox|voc/i], ['pad', /pad/i]];
  // the material a live set is played from: the elements (tracks), the parts of the song, tempo and metre
  function liveFromResult(r) {
    const s = r.song, BT = D.barTicks(s), tracks = react(band(s, r.beat || 'gm', r.p), r.choir, BT, s), pad = tracks.find((t) => t.part === 'pad');
    const els = tracks.filter((t) => t.part !== 'pad').map((tr) => ({ key: tr.part, name: tr.name, channel: tr.channel, notes: tr.notes, cc: [] }));
    els.push({ key: 'choir', name: 'Choir', channel: 15, notes: r.choir.notes, cc: (r.choir.cc || []).map((c) => ({ t: c.t, c: 1, v: c.v })) });
    els.push({ key: 'pad', name: 'Pad', channel: pad.channel, notes: pad.notes, cc: [] });
    const secs = []; let b0 = 0; for (const x of s.sections) { secs.push({ type: x.type, from: b0, to: b0 + x.bars }); b0 += x.bars; }
    return { els, secs, BT, bpm: s.bpm, meter: s.meter, title: s.name, tag: D.GENRES[r.p.genre].name + '_' + NOTE[s.key.root] + '_' + s.key.scale + '_' + Math.round(s.bpm) + 'bpm', seed: r.p.seed };
  }
  // any MIDI you bring: tracks become elements by their names, markers become the parts of the song
  function liveFromMidi(buf, fileName) {
    const b = new Uint8Array(buf); if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'MThd') throw new Error('this is not a MIDI file');
    const ppq = (b[12] << 8) | b[13], k = PPQ / ppq, markers = [], trs = []; let p = 14, tempo = null, num = 4, den = 4;
    while (p + 8 <= b.length) {
      const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]), len = ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0; let q = p + 8; const e = Math.min(b.length, q + len); p = q + len; if (id !== 'MTrk') continue;
      let t = 0, rs = 0, name = ''; const on = {}, notes = [], cc = [], chs = {};
      const vl = () => { let v = 0, c; do { c = b[q++]; v = (v << 7) | (c & 127); } while (c & 128 && q < e); return v; };
      while (q < e) { t += vl(); let st = b[q]; if (st & 128) { q++; if (st < 0xf0) rs = st; } else st = rs;
        if (st === 0xff) { const ty = b[q++], l = vl(), data = b.slice(q, q + l); q += l; const txt = new TextDecoder().decode(data);
          if (ty === 3 && !name) name = txt; else if ((ty === 6 || ty === 1) && !/^Choir:|Copyright/i.test(txt)) markers.push({ t: Math.round(t * k), text: txt });
          else if (ty === 0x51 && tempo == null) tempo = 60000000 / ((data[0] << 16) | (data[1] << 8) | data[2]); else if (ty === 0x58) { num = data[0]; den = 1 << data[1]; } }
        else if (st === 0xf0 || st === 0xf7) q += vl();
        else { const hi = st & 0xf0, ch = st & 15, a = b[q++], c = (hi === 0xc0 || hi === 0xd0) ? 0 : b[q++];
          if (hi === 0x90 && c > 0) { (on[ch * 128 + a] = on[ch * 128 + a] || []).push({ t, v: c }); chs[ch] = (chs[ch] || 0) + 1; }
          else if (hi === 0x80 || (hi === 0x90 && c === 0)) { const s0 = (on[ch * 128 + a] || []).shift(); if (s0) notes.push({ t: Math.round(s0.t * k), d: Math.max(1, Math.round((t - s0.t) * k)), p: a, v: s0.v }); }
          else if (hi === 0xb0 && a !== 74) cc.push({ t: Math.round(t * k), c: a, v: c }); } }
      const top = Object.keys(chs).sort((x, y) => chs[y] - chs[x])[0];
      trs.push({ name, notes, cc, channel: top == null ? 0 : +top });
    }
    const used = {}, els = [];
    trs.forEach((tr, i) => { if (!tr.notes.length && !LIVE_KEYS.some(([, re]) => re.test(tr.name))) return;
      let key = (LIVE_KEYS.find(([, re]) => re.test(tr.name)) || [])[0] || (tr.channel === 9 ? 'beat' : 'x' + i); if (used[key]) key = key + i; used[key] = 1;
      els.push({ key, name: tr.name || 'Track ' + (i + 1), channel: tr.channel, notes: tr.notes.sort((a, c) => a.t - c.t), cc: tr.cc }); });
    if (!els.some((x) => x.notes.length)) throw new Error('there are no notes in this file');
    const meter = D.METERS[num + '/' + den] ? num + '/' + den : '4/4', BT = Math.round(PPQ * 4 * num / den), bpm = tempo || 120;
    let end = 0; for (const x of els) for (const n of x.notes) end = Math.max(end, n.t + n.d); const bars = Math.max(1, Math.ceil(end / BT));
    const ms = markers.map((m) => ({ b: Math.round(m.t / BT), type: (LIVE_SEC.find(([, re]) => re.test(m.text)) || [])[0] })).filter((m) => m.type).sort((a, c) => a.b - c.b);
    let secs = [];
    if (ms.length >= 2) ms.forEach((m, j) => { const to = j + 1 < ms.length ? ms[j + 1].b : bars; if (to > m.b) secs.push({ type: m.type, from: m.b, to }); });
    else { // no parts named: every eight bars is a part, how full it is says how much energy it has
      const dens = []; for (let s0 = 0; s0 < bars; s0 += 8) { let c = 0; for (const x of els) c += x.notes.filter((n) => n.t >= s0 * BT && n.t < (s0 + 8) * BT).length; dens.push(c); }
      const sorted = dens.slice().sort((a, c) => a - c), hiT = sorted[Math.floor(sorted.length * 0.66)], loT = sorted[Math.floor(sorted.length * 0.33)];
      dens.forEach((c, j) => secs.push({ type: c >= hiT ? 'chorus' : c <= loT ? (j === 0 ? 'intro' : 'break') : 'verse', from: j * 8, to: Math.min(bars, j * 8 + 8) })); }
    const base = String(fileName || 'track').replace(/\.midi?$/i, '').replace(/^.*?DM_/, '').replace(/^Anthem_(Live_)?/, '');
    let h = 2166136261; for (const ch of base) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return { els, secs, BT, bpm, meter, title: base.replace(/_/g, ' '), tag: base, seed: h >>> 0 };
  }
  // a player, not a plan: phrase after phrase it listens to what just sounded and makes a move (tease, bring forward,
  // dig in, pull away, turn around, storm, come home, flow on); the strong elements stay recognisable, they show more of themselves
  function playLive(mat, minutes, seed) {
    seed = ((seed || Date.now()) ^ Math.imul(mat.seed || 1, 2654435761)) >>> 0; const BT = mat.BT, R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)];
    const E = {}; for (const x of mat.els) E[x.key] = x; const K = mat.els.map((x) => x.key), word = (k) => (k && E[k] ? 'the ' + E[k].name.toLowerCase() : k || '');
    const hasBeat = !!E.beat, hooks = K.filter((k) => k !== 'beat' && k !== 'pad'), lead = E.melody ? 'melody' : hooks.find((k) => E[k].notes.length) || K[0];
    const byBar = {}, ccBar = {}; for (const k of K) { const m = new Map(), c = new Map(); for (const n of E[k].notes) { const b = Math.floor((n.t + 30) / BT); (m.get(b) || m.set(b, []).get(b)).push(n); } for (const x of E[k].cc) { const b = Math.floor(x.t / BT); (c.get(b) || c.set(b, []).get(b)).push(x); } byBar[k] = m; ccBar[k] = c; }
    const secs = mat.secs.length ? mat.secs : [{ type: 'verse', from: 0, to: 8 }], b0 = secs[secs.length - 1].to;
    const has = (k, c) => { for (let i = 0; i < c.len; i++) if ((byBar[k].get(c.from + i) || []).length) return true; return false; };
    const size = b0 <= 32 ? 4 : 8, chunks = []; for (const x of secs) { const len = x.to - x.from, st = len >= size ? size : len; for (let b = x.from; b < x.to; b += st) { const c = { type: x.type, from: b, len: Math.max(1, Math.min(st, x.to - b)), en: LIVE_EN[x.type] ?? 0.5 }; if (K.some((k) => has(k, c))) chunks.push(c); } }
    if (!chunks.length) chunks.push({ type: 'verse', from: 0, len: Math.max(1, b0), en: 0.5 });
    const home = chunks.filter((c) => c.en >= 1 && has(lead, c) && (!E.choir || has('choir', c))).concat(chunks.filter((c) => c.en >= 1 && has(lead, c)), chunks.filter((c) => c.en >= 1), chunks.filter((c) => has(lead, c))), homeC = home[0] || chunks[0];
    // the beat's voices: kick lowest busy note, snare the busiest note on the backbeat
    const bn = hasBeat ? E.beat.notes : [], cnt = {}; for (const n of bn) cnt[n.p] = (cnt[n.p] || 0) + 1; const lows = Object.keys(cnt).map(Number).sort((a, b) => a - b);
    const kick = lows.find((p) => cnt[p] >= bn.length * 0.08) ?? lows[0], back = (p) => bn.filter((n) => n.p === p && [BT / 4, 3 * BT / 4].some((o) => Math.abs((n.t % BT) - o) < 40)).length;
    const snare = Object.keys(cnt).map(Number).filter((p) => p !== kick).sort((a, b) => back(b) - back(a))[0];
    const beatBars = hasBeat ? [...byBar.beat.keys()].filter((x) => byBar.beat.get(x).length >= 3 && secs.some((y) => x >= y.from && x < y.to && (LIVE_EN[y.type] ?? 0.5) >= 0.5)).sort((a, c) => a - c) : [];
    const beatsPerBar = BT / PPQ, total = Math.max(Math.round(minutes * mat.bpm / beatsPerBar / 4) * 4, b0 + 8);
    const out = {}, cc = {}, occ = {}; for (const k of K) { out[k] = []; cc[k] = []; occ[k] = []; } const markers = [];
    const lvl = {}; for (const k of K) lvl[k] = 0; if (hasBeat) lvl.beat = 1; if (E.pad && R() < 0.5) lvl.pad = 1; if (!hasBeat) lvl[pick(K.filter((k) => k !== lead))] = 1;
    const openers = chunks.filter((c) => has(lead, c) || (hasBeat && has('beat', c)));
    let gone = {}, beatBack = false, xf = {}, chunk = pick(openers.length ? openers : chunks), goal = 0.35, lastMove = '', lastKey = '', sameChunk = 0, leadAway = 0, lastSig = '', fade = 1, accPh = 0, lastRide = '';
    const count = {}, maxE = 1.4 + 1.3 * Math.max(1, K.length - 1);
    const energy = () => K.reduce((a, k) => a + (lvl[k] || 0) * (k === 'beat' ? 1.4 : 1), 0) / maxE;
    const present = () => K.filter((k) => lvl[k] > 0), absent = () => { const a = K.filter((k) => !lvl[k] && k !== 'beat' && byBar[k].size); return a.includes('choir') ? a.concat(['choir', 'choir']) : a; };
    const toward = (k) => { if (!k || !E[k] || has(k, chunk)) return; const c = chunks.filter((x) => has(k, x)); if (c.length) chunk = pick(c); };
    for (let B = 0; B < total; B += 8) {
      const PL = Math.min(8, total - B), pos = B / total, e = energy();
      if (pos > 0.86) goal = 0.12; else if (Math.abs(e - goal) < 0.12 || R() < 0.2) goal = 0.3 + R() * 0.7 * (0.6 + pos);
      const mode = {}; let storm = false, move = 'flow', who = '', ride = null, rideWho = null;
      const startRide = () => { const ops = ['turn', 'gaps', 'roll'].filter((o) => o !== lastRide && (o !== 'roll' || hasBeat)); ride = pick(ops); lastRide = ride; if (ride === 'accents') accPh = (accPh + 1) % 3;
        const sd = present().filter((k) => k !== lead && has(k, chunk)); rideWho = sd.length ? pick(sd) : null; if (ride === 'gaps' && !rideWho) ride = 'turn'; move = 'ride'; };
      if (B === 0) { move = 'open'; const way = pick(['tease', 'tease', 'alone', 'bed']); const h = pick(hooks.filter((k) => byBar[k].size).concat(E.choir ? ['choir'] : []));
        if (way === 'tease' && h) { who = h; mode[h] = 'tease'; toward(h); } else if (way === 'alone' && h) { who = h; lvl[h] = 1; toward(h); if (hasBeat && R() < 0.5) lvl.beat = 0; } else { who = E.pad ? 'pad' : h; if (who) { lvl[who] = 1; toward(who); } } }
      else if (pos > 0.86) { // letting go: every phrase one voice that really sounds steps out, at the very end the beat thins too
        move = 'let go'; const p = present().filter((k) => k !== 'beat' && has(k, chunk)); if (p.length > 1) { who = pick(p); lvl[who] = 0; } else if (hasBeat && xf.beat !== 'sparse') { xf.beat = 'sparse'; who = 'beat'; } else if (p.length) { who = p[0]; xf[who] = xf[who] === 'sparse' ? 'octave' : 'sparse'; } }
      else {
        const up = goal > e + 0.08, down = goal < e - 0.08, opts = [];
        if (up) opts.push('front', 'front', 'tease', 'home'); if (up && hasBeat) opts.push('storm'); if (down) opts.push('pull', 'pull', 'tease', 'flip'); opts.push('dig', 'flip', 'flow', 'ride', 'ride');
        if ((count.home || 0) === 0 && pos > 0.35) opts.push('home', 'home');
        do { move = pick(opts); } while (move === lastMove && opts.some((o) => o !== lastMove));
        if (move === 'tease') { const a = absent().filter((k) => hooks.includes(k)); if (a.length) { who = pick(a); mode[who] = 'tease'; toward(who); } else move = 'flip'; }
        if (move === 'front') { const c = absent().concat(present().filter((k) => lvl[k] === 1 && k !== 'beat')); if (c.length) { who = pick(c); for (const k of K) if (lvl[k] === 2) lvl[k] = 1; lvl[who] = 2; toward(who); if (hasBeat && !lvl.beat && R() < 0.7) lvl.beat = 1; } else move = 'home'; }
        if (move === 'pull') { const p = present().filter((k) => (k !== 'beat' || R() < 0.3) && has(k, chunk)); if (p.length > 1) { who = pick(p); lvl[who] = 0; delete xf[who]; } else move = 'flip'; }
        if (move === 'dig') { const f = K.filter((k) => lvl[k] === 2 && has(k, chunk)), pr = present().filter((k) => has(k, chunk)); who = f.length ? f[0] : pr.length ? pick(pr) : pick(present()); const was = xf[who]; const opts2 = (who === 'beat' ? ['half', 'sparse'] : who === lead || who === 'answer' ? ['octave', 'shift', 'sparse'] : ['octave', 'sparse']).filter((x) => x !== was); xf[who] = pick(opts2); }
        if (move === 'flip') { const p = present().filter((k) => has(k, chunk)); if (p.length) { who = pick(p); xf[who] = xf[who] ? undefined : pick(who === 'beat' ? ['half', 'sparse'] : ['octave', 'sparse']); } }
        if (move === 'storm') storm = true;
        if (move === 'ride') startRide();
        if (move === 'home') { chunk = homeC; xf = {}; for (const k of K) if (byBar[k].size) lvl[k] = 1; lvl[lead] = 2; if (E.choir && byBar.choir.size) lvl.choir = 2; who = 'everyone'; }
        if (move === 'flow') { const near = chunks.filter((c) => c !== chunk && Math.abs(c.en - goal) < 0.35); chunk = near.length ? pick(near) : pick(chunks); const a = absent(); if (a.length) { who = pick(a); lvl[who] = 1; toward(who); } const p = present().filter((k) => k !== 'beat' && k !== who && k !== lead && k !== 'bass'); if (p.length > 2) lvl[pick(p)] = 0; }
        if (move !== 'home' && move !== 'flow' && R() < 0.35) { const f = K.find((k) => lvl[k] === 2), near = chunks.filter((c) => Math.abs(c.en - (goal + e) / 2) < 0.3 && (!f || has(f, c))); if (near.length) chunk = pick(near); }
      }
      if (B > 0 && pos <= 0.86) {
        const sounding = () => K.filter((k) => (lvl[k] > 0 || mode[k]) && has(k, chunk)), key = () => chunk.from + '|' + sounding().map((k) => k + lvl[k] + (xf[k] || '') + (mode[k] || '')).join(',') + (storm ? 's' : '');
        if (move !== 'home' && move !== 'ride' && (sameChunk >= 3 || key() === lastKey) && R() < 0.5) startRide();
        else if (move !== 'home' && move !== 'ride' && (sameChunk >= 3 || key() === lastKey)) { // stuck: go somewhere else in the track and bring someone who was not there
          const away = absent().filter((k) => k !== 'beat'), w = leadAway >= 2 && byBar[lead].size ? lead : away.length ? pick(away) : null;
          const c = chunks.filter((x) => x !== chunk && (!w || has(w, x))); if (c.length) chunk = pick(c); if (w) { lvl[w] = Math.max(1, lvl[w] || 0); who = w; } move = 'flow';
        }
        if (move !== 'home' && leadAway >= 2 && byBar[lead].size) { toward(lead); lvl[lead] = 2; who = lead; move = 'front'; }
        if (key() === lastKey) { const c = chunks.filter((x) => x !== chunk); if (c.length) chunk = pick(c); }
        lastKey = key();
      }
      if (B > 0 && pos <= 0.86) { // the core stays: the melody and the bass come back after one phrase away, the beat comes back after four bars
        const need = [lead, 'bass'].filter((k) => E[k] && byBar[k].size && (gone[k] || 0) >= 1);
        if (need.length) { const c = chunks.filter((x) => need.every((k) => has(k, x))); if (c.length && !need.every((k) => has(k, chunk))) chunk = pick(c); for (const k of need) { lvl[k] = Math.max(1, lvl[k] || 0); delete mode[k]; } }
        if (hasBeat && !lvl.beat) beatBack = true; }
      sameChunk = chunk === (playLive.prev || null) ? sameChunk + 1 : 0; playLive.prev = chunk;
      count[move] = (count[move] || 0) + 1; lastMove = move;
      if (!present().some((k) => k !== 'beat') && !Object.keys(mode).length && pos < 0.9) { const a = absent(); if (a.length) lvl[pick(a)] = 1; }
      const rideText = () => 'Riding the groove: ' + (ride === 'turn' ? 'phrase endings turn' : ride === 'gaps' ? word(rideWho) + ' breathes' : 'the hats roll');
      markers.push({ t: B * BT, text: move === 'ride' ? rideText() : move === 'open' ? 'Open: ' + (mode[who] === 'tease' ? 'a glimpse of ' : '') + word(who) : move === 'home' ? 'Home: everyone' : move === 'storm' ? 'Storm' : move === 'let go' ? 'Letting go' : move === 'tease' ? 'Tease: ' + word(who) : move === 'front' ? 'Up front: ' + word(who) : move === 'pull' ? 'Pulled away: ' + word(who) : move === 'dig' ? 'Digging into ' + word(who) : move === 'flip' ? 'Turned around: ' + word(who) : 'Flowing on' + (who ? ' with ' + word(who) : '') });
      // the phrase is played in the head first: if it would sound exactly like the last one, the player goes elsewhere
      const render = () => { const po = {}, poc = {}; for (const k of K) { po[k] = []; poc[k] = []; }
        for (let i = 0; i < PL; i++) {
        const tb = B + i, sb = chunk.from + (i % chunk.len), gap = storm && i === PL - 1;
        for (const k of K) {
          const back = k === 'beat' && beatBack && i >= 4, L = back ? 1 : lvl[k] || 0, md = mode[k]; if (!L && md !== 'tease') continue; if (md === 'tease' && i % 4 !== 0) continue;
          if (back && i === 4) delete xf.beat;
          let src = byBar[k].get(sb) || [];
          if (k === 'beat' && src.length < 3 && beatBars.length) src = byBar.beat.get(beatBars[sb % beatBars.length]) || []; // the groove never falls away by accident
          const sb2 = src.length && Math.floor((src[0].t + 30) / BT) !== sb ? Math.floor((src[0].t + 30) / BT) : sb;
          let notes = src.map((n) => Object.assign({}, n, { t: n.t - sb2 * BT }));
          const x = xf[k];
          if (x === 'half' && k === 'beat') { const hb = chunk.from + (Math.floor(i / 2) % chunk.len); notes = (byBar.beat.get(hb) || []).map((n) => Object.assign({}, n, { t: (n.t - hb * BT) * 2 - (i % 2) * BT, d: n.d * 2 })).filter((n) => n.t >= 0 && n.t < BT); }
          if (x === 'octave' && notes.length) { const hi = Math.max(...notes.map((n) => n.p)); const s2 = hi + 12 <= (k === 'chords' || k === 'pad' ? 84 : 96) ? 12 : -12; notes.forEach((n) => { n.p += s2; }); }
          if (x === 'shift') notes = notes.map((n) => Object.assign(n, { t: n.t + PPQ / 2 })).filter((n) => n.t < BT);
          if (x === 'sparse') notes = notes.filter((n, j) => (n.t % PPQ) < 30 || j % 2 === 0);
          if (md === 'tease') notes = notes.filter((n) => n.t < BT / 2).map((n) => Object.assign(n, { d: Math.min(n.d, BT / 2) }));
          else if (L === 1 && k !== 'beat' && (k === lead || k === 'answer') && k !== 'bass') notes = notes.filter((n) => (n.t % PPQ) < 30 || n.d >= PPQ);
          if (gap) notes = notes.filter((n) => n.t < BT - PPQ).map((n) => Object.assign(n, { d: Math.min(n.d, BT - PPQ - n.t) }));
          // riding the groove: the same bars, alive: accents that wander across the bar, a phrase ending that swaps two notes,
          // a voice that drops out for a bar, a hat that rolls into the next phrase
          if (ride === 'turn' && k !== 'beat' && i % 4 === 3 && notes.length >= 2) { const a2 = notes[notes.length - 1], b2 = notes[notes.length - 2]; [a2.p, b2.p] = [b2.p, a2.p]; }
          if (ride === 'gaps' && k === rideWho && (i === 3 || i === 7)) notes = [];
          if (ride === 'roll' && k === 'beat' && i === PL - 1 && notes.length) { const hat = notes.reduce((m2, n) => (n.p > m2 ? n.p : m2), 0); for (let q = 0; q < 8; q++) notes.push({ t: BT / 2 + q * BT / 16, d: BT / 16 - 10, p: hat, v: clampV(40 + q * 9) }); }
          for (const n of notes) po[k].push(Object.assign(n, { t: tb * BT + n.t, v: clampV(n.v * fade) }));
          for (const c of ccBar[k].get(sb) || []) poc[k].push({ t: tb * BT + (c.t - sb * BT), c: c.c, v: c.v });
        }
        // the storm: the snare rolls in eighths, then sixteenths, louder and louder, and the last beat is air
        if (storm && i >= PL - 2 && snare != null) { const sub = i === PL - 1 ? 16 : 8; for (let q = 0; q < sub; q++) { const t = q * BT / sub; if (i === PL - 1 && t >= BT - PPQ) break; po.beat.push({ t: tb * BT + t, d: BT / sub - 10, p: snare, v: clampV(50 + 70 * (q / sub) * (i === PL - 1 ? 1 : 0.6)) }); } }
        }
        return { po, poc }; };
      const sigOf = (ph) => K.map((k) => ph.po[k].map((n) => (n.t - B * BT) + ':' + n.p + ':' + n.v).join(',')).join('|');
      let ph = render(), sig = sigOf(ph);
      for (let tries = 0; sig === lastSig && tries < 4; tries++) {
        if (move === 'let go') { fade *= 0.8; } else if (tries === 0 && R() < 0.65) { startRide(); markers[markers.length - 1].text = rideText(); } else { const a = absent(), w = a.length ? pick(a) : null, c = chunks.filter((x) => x !== chunk && (!w || has(w, x)) && (!lvl[lead] || has(lead, x))); if (c.length) chunk = pick(c); if (w) lvl[w] = 1; markers[markers.length - 1].text = 'Flowing on' + (w ? ' with ' + word(w) : ''); }
        ph = render(); sig = sigOf(ph); }
      lastSig = sig; leadAway = ph.po[lead].length ? 0 : leadAway + 1; for (const k of K) gone[k] = ph.po[k].length ? 0 : (gone[k] || 0) + 1; if (beatBack) { lvl.beat = 1; beatBack = false; } for (const k of K) { for (const n of ph.po[k]) out[k].push(n); for (const c of ph.poc[k]) occ[k].push(c); }
      for (let i = 0; i < PL; i++) { const tb = B + i;
  // filters that breathe with the playing: closed for a glimpse, opening when an element arrives, wide open up front
        for (const k of K) { if (k === 'choir') continue; const L = lvl[k] || 0, md = mode[k], v = md === 'tease' ? 96 : !L ? null : L === 2 ? 120 : 108; if (v == null) continue;
          const opening = B > 0 && i < 4 && L > 0 && !(cc[k].length && cc[k][cc[k].length - 1].v >= v - 2); cc[k].push({ t: tb * BT, c: 74, v: opening ? Math.round(96 + (v - 96) * (i + 1) / 4) : storm && i >= PL - 2 ? 127 : v }); }
      }
    }
    // no dead air by accident: a bar where nothing sounds gets the groove back (a storm's breath is shorter than a bar)
    const busy = new Set(); for (const k of K) for (const n of out[k]) busy.add(Math.floor(n.t / BT));
    const fillK = hasBeat ? 'beat' : lead, gb = [...byBar[fillK].keys()].filter((b) => (byBar[fillK].get(b) || []).length >= (hasBeat ? 3 : 1)).sort((a, b) => a - b), mid = gb.filter((b) => secs.some((x) => b >= x.from && b < x.to && (LIVE_EN[x.type] ?? 0.5) >= 0.5)), pool = mid.length ? mid : gb;
    if (pool.length) for (let b = 0; b < total; b++) if (!busy.has(b)) { const g = pool[b % pool.length]; for (const n of byBar[fillK].get(g)) out[fillK].push(Object.assign({}, n, { t: b * BT + (n.t - g * BT), v: n.v })); }
    for (const k of K) out[k].sort((a, b) => a.t - b.t);
    // the tracks come out in the order they came in
    const T2 = mat.els.map((x) => ({ name: x.name, channel: x.channel, notes: out[x.key], cc: occ[x.key].concat(cc[x.key]).sort((a, b) => a.t - b.t) }));
    const file = noConductor(D.writeMidi(T2, { bpm: mat.bpm, meter: mat.meter, title: mat.title, markers }));
    let name = C.makeName(seed ^ 0x2c1b3c6d); for (let q = 1; q < 9; q++) { const w = name.toLowerCase().split(' ').filter((x) => x.length > 3); if (new Set(w).size === w.length) break; name = C.makeName((seed ^ 0x2c1b3c6d) + q * 977); }
    const seconds = Math.round(total * beatsPerBar * 60 / mat.bpm);
    return { name, file, seconds, bars: total, moves: markers, fileName: ('DM_Anthem_Live_' + name + '_' + mat.tag + '_' + Math.floor(seconds / 60) + 'm' + String(seconds % 60).padStart(2, '0') + 's').replace(/[^\w]+/g, '_') + '.mid' };
  }
  const live = (r, minutes, seed) => playLive(liveFromResult(r), minutes, seed);
  const liveFile = (buf, fileName, minutes, seed) => playLive(liveFromMidi(buf, fileName), minutes, seed);
  // what a dropped file says, turned into a genre, and a key and tempo when it has them
  async function hear(file) { const h = await listen(file); if (h.key !== undefined || /\.midi?$/i.test(file.name)) { try { const M = C.parseMidi(await file.arrayBuffer()); h.bpm = 60000000 / M.tempos[0].us; } catch (e) { /* no tempo */ } } return h; }
  root.Anthem = { plan, compose, hear, fromText, rebeat, live, liveFile, BEATS, GENRES, FEEL_GENRES };
})(typeof window !== 'undefined' ? window : globalThis);
