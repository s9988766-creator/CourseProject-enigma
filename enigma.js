/* Enigma I simulator and ciphertext-only attack, ported from HW5_Enigma.ipynb.
   Everything lives inside one function so the same source can run in the page and in a Web Worker. */
function EnigmaCore() {
  var ROTORS = {
    I:   ['EKMFLGDQVZNTOWYHXUSPAIBRCJ', 'Q'],
    II:  ['AJDKSIRUXBLHWTMCQGZNPYFVOE', 'E'],
    III: ['BDFHJLCPRTXVZNYEIWGAKMUSQO', 'V'],
    IV:  ['ESOVPZJAYQUIRHXLNFTGKDCMWB', 'J'],
    V:   ['VZBRGITYUPSDNHLXAWMJQOFECK', 'Z']
  };
  var REFLECTORS = { B: 'YRUHQSLDPXNGOKMIEBFZCWVJAT', C: 'FVPJIAOYEDRZXWGCTKUQSBNMHL' };
  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function codes(s) { return Array.prototype.map.call(s, function (c) { return c.charCodeAt(0) - 65; }); }
  function letters(text) { return text.toUpperCase().replace(/[^A-Z]/g, ''); }

  var WIRE = {};
  Object.keys(ROTORS).forEach(function (name) {
    var f = codes(ROTORS[name][0]), inv = new Array(26);
    f.forEach(function (w, i) { inv[w] = i; });
    WIRE[name] = { f: f, inv: inv, notch: ROTORS[name][1].charCodeAt(0) - 65 };
  });

  function plugMap(pairs) {
    var map = codes(ABC), used = {};
    pairs.toUpperCase().split(/\s+/).filter(Boolean).forEach(function (p) {
      if (!/^[A-Z]{2}$/.test(p)) throw new Error('插線對必須是 2 個字母：' + p);
      if (p[0] === p[1] || used[p[0]] || used[p[1]]) throw new Error('字母重複使用：' + p);
      used[p[0]] = used[p[1]] = true;
      var a = p.charCodeAt(0) - 65, b = p.charCodeAt(1) - 65;
      map[a] = b; map[b] = a;
    });
    return map;
  }

  /* Encipher an array of 0..25. cfg = {rotors:[l,m,r], reflector, rings:[3], positions:[3], plug:map}.
     If trace is given, it receives the signal path of the last letter. */
  function run(input, cfg, out, trace) {
    var L = WIRE[cfg.rotors[0]], M = WIRE[cfg.rotors[1]], R = WIRE[cfg.rotors[2]];
    var ref = codes(REFLECTORS[cfg.reflector]), plug = cfg.plug;
    var pl = cfg.positions[0], pm = cfg.positions[1], pr = cfg.positions[2];
    var ol = 26 - cfg.rings[0], om = 26 - cfg.rings[1], or = 26 - cfg.rings[2];
    for (var i = 0; i < input.length; i++) {
      if (pm === M.notch) { pm = (pm + 1) % 26; pl = (pl + 1) % 26; }   /* double step */
      else if (pr === R.notch) { pm = (pm + 1) % 26; }
      pr = (pr + 1) % 26;
      var sl = pl + ol, sm = pm + om, sr = pr + or;
      var a = input[i];
      var b = plug[a];
      var c = (R.f[(b + sr) % 26] - sr + 52) % 26;
      var d = (M.f[(c + sm) % 26] - sm + 52) % 26;
      var e = (L.f[(d + sl) % 26] - sl + 52) % 26;
      var f = ref[e];
      var g = (L.inv[(f + sl) % 26] - sl + 52) % 26;
      var h = (M.inv[(g + sm) % 26] - sm + 52) % 26;
      var j = (R.inv[(h + sr) % 26] - sr + 52) % 26;
      var k = plug[j];
      out[i] = k;
      if (trace && i === input.length - 1) trace.path = [a, b, c, d, e, f, g, h, j, k];
    }
    if (trace) trace.positions = [pl, pm, pr];
    return out;
  }

  /* ---------- language model ---------- */
  var table = null;
  function loadModel(quad) {
    if (table) return;
    var bin = atob(quad.data), n = bin.length / 8;
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var view = new DataView(bytes.buffer);
    table = new Float64Array(456976).fill(Math.log(0.01 / (quad.total)));
    for (var j = 0; j < n; j++) table[view.getUint32(j * 8, true)] = Math.log(view.getUint32(j * 8 + 4, true) / quad.total);
  }
  function score(t) {
    var s = 0;
    if (t.length < 4) return s;
    var k = t[0] * 676 + t[1] * 26 + t[2];
    for (var i = 3; i < t.length; i++) {
      k = (k % 17576) * 26 + t[i];
      s += table[k];
    }
    return s;
  }

  /* ---------- attack ---------- */
  /* Index of coincidence: unlike quadgrams, it still ranks the right rotor setting well when plugs are missing. */
  var counts = new Int32Array(26);
  function ioc(t) {
    counts.fill(0);
    for (var i = 0; i < t.length; i++) counts[t[i]]++;
    var s = 0;
    for (var k = 0; k < 26; k++) s += counts[k] * (counts[k] - 1);
    return s / (t.length * (t.length - 1));
  }
  function orders(pool) {
    var res = [];
    pool.forEach(function (l) { pool.forEach(function (m) { pool.forEach(function (r) {
      if (l !== m && l !== r && m !== r) res.push([l, m, r]);
    }); }); });
    return res;
  }

  function phase1(ct, opt, progress) {
    var sample = ct.slice(0, opt.sample), out = new Uint8Array(sample.length);
    var best = [], list = orders(opt.pool), plug = codes(ABC);
    list.forEach(function (rotors, n) {
      var cfg = { rotors: rotors, reflector: opt.reflector, rings: opt.rings, positions: [0, 0, 0], plug: plug };
      for (var p = 0; p < 17576; p++) {
        cfg.positions[0] = (p / 676) | 0; cfg.positions[1] = ((p / 26) | 0) % 26; cfg.positions[2] = p % 26;
        run(sample, cfg, out);
        var s = opt.metric === 'ioc' ? ioc(out) : score(out);
        if (best.length < opt.topN || s > best[best.length - 1].score) {
          if (best.length >= opt.topN) best.pop();
          var at = best.length;
          while (at > 0 && best[at - 1].score < s) at--;
          best.splice(at, 0, { score: s, rotors: rotors, positions: cfg.positions.slice() });
        }
      }
      if (progress) progress(n + 1, list.length, best[0]);
    });
    return best;
  }

  function hillclimb(cand, ct, opt) {
    var out = new Uint8Array(ct.length);
    var cfg = { rotors: cand.rotors, reflector: opt.reflector, rings: opt.rings, positions: cand.positions, plug: null };
    function evaluate(pairs) {
      var map = codes(ABC);
      pairs.forEach(function (p) { map[p[0]] = p[1]; map[p[1]] = p[0]; });
      cfg.plug = map;
      return score(run(ct, cfg, out));
    }
    var pairs = [], used = new Array(26).fill(false), bestS = evaluate([]);
    for (var round = 0; round < opt.maxPairs; round++) {
      var bestP = null, bestD = 0;
      for (var a = 0; a < 26; a++) {
        if (used[a]) continue;
        for (var b = a + 1; b < 26; b++) {
          if (used[b]) continue;
          var d = evaluate(pairs.concat([[a, b]])) - bestS;
          if (d > bestD) { bestD = d; bestP = [a, b]; }
        }
      }
      if (!bestP) break;
      pairs.push(bestP); used[bestP[0]] = used[bestP[1]] = true; bestS += bestD;
      var improved = true;
      while (improved && pairs.length > 1) {
        improved = false;
        for (var i = 0; i < pairs.length; i++) {
          var trial = pairs.slice(0, i).concat(pairs.slice(i + 1));
          var s = evaluate(trial);
          if (s > bestS) {
            pairs = trial; bestS = s; improved = true;
            used.fill(false); pairs.forEach(function (p) { used[p[0]] = used[p[1]] = true; });
            break;
          }
        }
      }
    }
    return { score: bestS, rotors: cand.rotors, positions: cand.positions,
             plugboard: pairs.map(function (p) { return ABC[p[0]] + ABC[p[1]]; }).join(' ') };
  }

  function crack(text, opt, report) {
    var ct = Uint8Array.from(codes(letters(text)));
    var top = phase1(ct, opt, function (done, total, lead) {
      if (report) report({ phase: 1, done: done, total: total, lead: lead });
    });
    var best = null;
    top.forEach(function (c, i) {
      var r = hillclimb(c, ct, opt);
      if (!best || r.score > best.score) best = r;
      if (report) report({ phase: 2, done: i + 1, total: top.length, lead: best });
    });
    var cfg = { rotors: best.rotors, reflector: opt.reflector, rings: opt.rings, positions: best.positions, plug: plugMap(best.plugboard) };
    var plain = run(ct, cfg, new Uint8Array(ct.length));
    best.plaintext = Array.prototype.map.call(plain, function (v) { return ABC[v]; }).join('');
    return best;
  }

  return { ROTORS: ROTORS, REFLECTORS: REFLECTORS, ABC: ABC, codes: codes, letters: letters,
           plugMap: plugMap, run: run, loadModel: loadModel, crack: crack };
}
