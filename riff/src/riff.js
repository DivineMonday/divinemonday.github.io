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
