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
    /* ---------- the bassist of the record ----------
       (Dec 26 2026, his words: they all look rather alike, or not? They did: in trip hop almost half of the records had a bass of one single note, and a third had the same kick.) A record is worth sampling for its line. So where the bass only marks the root, the record gets a bassist: a temper, a rhythm that belongs to this record alone, and a line that goes somewhere. Its drummer follows */
    const HOOKY = new Set(['triphop', 'hiphop', 'chillout', 'dub', 'pop', 'songwriter', 'breakbeat', 'newwave', 'free', 'divine', 'rock', 'funk']);
    const TEMPER = { heavy: { n: [3, 4], step: [3, 4, 5, 6], len: 0.96 }, walker: { n: [5, 7], step: [2, 2, 2, 3, 4], len: 0.9 }, nervous: { n: [5, 7], step: [1, 1, 2, 3, 4], len: 0.72 }, late: { n: [3, 5], step: [2, 3, 3, 4], len: 0.94, from: [2, 3, 6] }, caller: { n: [4, 5], step: [1, 2, 2, 3], len: 0.86, to: 9 }, dubber: { n: [4, 5], step: [2, 3, 3, 5], len: 0.93, hole: true } };
    function hook(parts, c) {
      const { genre, seed, BT, bars, key, ch, up } = c, bass = parts.bass; if (!HOOKY.has(genre) || BT !== 1920 || bass.length < 16) return; const r = rng(hash(seed, 'bassist')), by = {}; bass.forEach((n) => { const b = Math.floor((n.t + 40) / BT); (by[b] = by[b] || []).push(n); }); const bs = Object.keys(by).map(Number), plain = bs.filter((b) => new Set(by[b].map((n) => mod(n.p, 12))).size <= 2).length / bs.length; if (!c.band && (plain < 0.5 || r() > 0.86)) return;
      const names = Object.keys(TEMPER), tm = TEMPER[r.pick(names)], S = E.SCALES[key.scale] || E.SCALES.minor, scale = new Set((S.steps || S).map((x) => mod(x + key.root, 12))); if (scale.size < 5) return;
      const line = (second) => { let best = null; for (let k = 0; k < 70; k++) { const n = tm.n[0] + r.int(tm.n[1] - tm.n[0] + 1), at = [tm.from && (second || r() < 0.6) ? r.pick(tm.from) : 0]; while (at.length < n) { const q = at[at.length - 1] + r.pick(tm.step); if (q > (tm.to || 15)) break; at.push(q); } if (at.length < 3) continue; const d = [r() < 0.8 ? 0 : r.pick([7, 10, -2])]; for (let i = 1; i < at.length; i++) d.push(r.pick(i === at.length - 1 ? [-2, 5, 10, 7, 3, 2, -5, 1] : [0, 0, 3, 5, 7, 10, 12, -2, -5, 2, 3])); const kinds = new Set(d.map((x) => mod(x, 12))).size, same = d.filter((x, i) => i && x === d[i - 1]).length, leap = d.filter((x, i) => i && Math.abs(x - d[i - 1]) > 9).length, off = at.filter((q) => q % 4).length / at.length, gaps = at.map((q, i) => (at[i + 1] || 16) - q); const s = Math.min(4, kinds) * 0.8 - same * 0.5 - leap * 0.5 + (off > 0.3 && off < 0.85 ? 0.7 : 0) + (Math.max(...gaps) >= 4 ? 0.4 : 0) - (at.includes(4) ? 0.4 : 0) - (at.includes(12) ? 0.3 : 0) + 0.8 * r(); if (!best || s > best.s) best = { s, at, d }; } return best; };
      const A = c.given || line(), two = r() < 0.6 ? line(true) : null, low = bass.map((n) => n.p).sort((a, z) => a - z)[bass.length >> 1], v0 = bass.map((n) => n.v).sort((a, z) => a - z)[bass.length >> 1], out = [], kicks = {}; if (!A) return;
      for (const b of bs) { const own = by[b], h = b % 2 && two ? two : A, chr = ch[b], u = up[b] || 0, inKey = (p) => scale.has(mod(p - u, 12)), snap = (p) => { for (const d of [0, -1, 1, -2, 2]) if (inKey(p + d)) return p + d; return p; }; if (b % 8 === 7 || own.length < 2 && b % 4 || c.skip && c.skip(b)) { out.push(...own); continue; } /* the fill of the record stays its own */ let ro = chr ? chr.root : mod(own[0].p, 12); while (ro < low - 6) ro += 12; const last = b % 4 === 3, use = h.at.map((q, i) => ({ q, d: h.d[i] })).filter((_, i) => !(last && i === 1 && h.at.length > 4)); kicks[b] = [];
        use.forEach((n, i) => { const nx = use[i + 1], io = ((nx ? nx.q : 16) - n.q) * S16, chrom = !nx && Math.abs(n.d) === 1; let p = ro + n.d; if (!chrom) p = snap(p); while (p > low + 13) p -= 12; while (p < Math.max(26, low - 11)) p += 12; const v = Math.max(34, Math.min(120, Math.round(v0 * (n.q === 0 ? 1.12 : n.q % 4 === 0 ? 1 : io <= S16 ? 0.72 : 0.92)))); out.push({ t: b * BT + n.q * S16, d: Math.max(60, Math.round(Math.min(io * tm.len, tm.hole && i === use.length - 1 ? 360 : 1100))), p, v }); if (n.q !== 4 && n.q !== 12 && io > S16) kicks[b].push(n.q); }); }
      parts.bass = out.sort((a, z) => a.t - z.t); /* and the kick of the record stands where its bass stands */
      const most = 2 + r.int(3), first = r() < 0.9, beat = [], bd = {}, floor = new Set(); { const on = {}; parts.beat.forEach((n) => { if (n.lane < 2) { const b = Math.floor((n.t + 40) / BT); (on[b] = on[b] || new Set()).add(Math.round((n.t - b * BT) / S16)); } }); for (const b in on) if ([0, 4, 8, 12].every((q) => on[b].has(q))) floor.add(+b); } /* four on the floor stays */ parts.beat.forEach((n) => { const b = Math.floor((n.t + 40) / BT); if (n.lane < 2 && kicks[b] && !floor.has(b)) (bd[b] = bd[b] || []).push(n); else beat.push(n); }); for (const b in bd) { const ks = bd[b], v = ks.map((n) => n.v).sort((a, z) => a - z)[ks.length >> 1], off = ks[0].t - Math.round(ks[0].t / S16) * S16, at = [...new Set((first ? [0] : []).concat(kicks[b]))].sort((a, z) => a - z).slice(0, most + (b % 4 === 3 ? 1 : 0)); if (ks.length < 2 && b % 4) { beat.push(...ks); continue; } at.forEach((q, i) => beat.push({ t: Math.max(0, +b * BT + q * S16 + off), d: 60, lane: ks[0].lane, v: Math.max(40, Math.min(124, Math.round(v * (i ? 0.88 : 1.06)))) })); } parts.beat = beat.sort((a, z) => a.t - z.t);
    }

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
