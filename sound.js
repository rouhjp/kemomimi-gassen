"use strict";
// 効果音。音のファイルは使わず、ここで波を計算して作る。A = 木琴、B = はじく弦、C = 笛。えらんだ案は localStorage（試聴は sound.html）。決まったら PICK に書く
const SND = (() => {
  const SR = 32000, KEY = "mimimoke_chess8_snd", TAU = Math.PI * 2, PICK = { tap: 2, put: 2, start: 2, hit: 1, ko: 2, win: 2, lose: 2, champ: 2, end: 2, skH: 6, skS: 2, wave: 4 };   // ユーザーが選んだ案（2026-12-05）。0 = A（書かないもの）, 1 = B, 2 = C, 3〜 = D〜
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);   // 60 = ド
  class Pen {   // 波を重ねて描く。t はじまり（秒）, v 大きさ, d 消えるまでの長さ
    constructor(s) { this.o = new Float32Array(Math.ceil(s * SR)); this.s = 7; }
    rnd() { this.s = (Math.imul(this.s, 1103515245) + 12345) & 0x7fffffff; return this.s / 0x3fffffff - 1; }
    put(t, d, f) { const a = Math.round(t * SR), n = Math.min(this.o.length - a, Math.round(d * SR)); for (let i = 0; i < n; i++) this.o[a + i] += f(i / SR, i) * Math.min(1, (n - i) / 160); }
    mar(n, t = 0, v = 1, d = .16) { const w = TAU * hz(n); this.put(t, d * 6, (x) => v * Math.min(1, x / .0015) * (Math.sin(w * x) * Math.exp(-x / d) + .26 * Math.sin(w * 3.93 * x) * Math.exp(-x / d * 4) + .07 * Math.sin(w * 9.2 * x) * Math.exp(-x / d * 10))); this.nz(t, v * .25, .004, 800, 5000); }
    plk(n, t = 0, v = 1, d = .3) { const w = TAU * hz(n); this.put(t, d * 5, (x) => { let s = 0; for (let k = 1; k < 7; k++) s += Math.sin(w * k * (1 + k * k * .0003) * x) * Math.exp(-x / d * (.6 + k * .5)) / k ** 1.2; return v * .75 * Math.min(1, x / .001) * s; }); }
    oca(n, t = 0, v = 1, d = .16, to = n) { let p = 0; const L = d + .07; this.put(t, L, (x) => { const m = n + (to - n) * Math.min(1, x / d); p += TAU * hz(m) * (1 + .006 * Math.sin(TAU * 5.5 * x) * Math.min(1, x / .2)) / SR; return v * .8 * Math.min(1, x / .018) * Math.min(1, (L - x) / .07) * (Math.sin(p) + .14 * Math.sin(2 * p) + .07 * Math.sin(3 * p) + .025 * this.rnd()); }); }
    thud(a, b, t = 0, v = 1, d = .06, g = .03) { let p = 0; this.put(t, d * 6, (x) => { p += TAU * (b + (a - b) * Math.exp(-x / g)) / SR; return v * Math.min(1, x / .0015) * Math.sin(p) * Math.exp(-x / d); }); }   // 高さが a から b へ動く、ぽこっ・どん
    nz(t, v, d, lo, hi, at = .001) { let l = 0, h = 0, j = 0; const q = 1 - Math.exp(-TAU * hi / SR), r = 1 - Math.exp(-TAU * lo / SR); this.put(t, at + d * 6, (x) => { j += q * (this.rnd() - j); h += q * (j - h); l += r * (h - l); return v * 1.6 * (h - l) * (x < at ? x / at : Math.exp(-(x - at) / d)); }); }   // ざっ・さらさら
  }
  Pen.prototype.bell = function (n, t = 0, v = 1, d = .3) { const w = TAU * hz(n); this.put(t, d * 5, (x) => v * Math.min(1, x / .001) * (Math.sin(w * x) * Math.exp(-x / d) + .35 * Math.sin(w * 2.76 * x) * Math.exp(-x / d * 2.2) + .15 * Math.sin(w * 5.4 * x) * Math.exp(-x / d * 5))); };   // 鈴・オルゴール
  Pen.prototype.gl = function (t, d, v, f, e, h = .1) { let p = 0; this.put(t, d, (x) => { const u = x / d; p += TAU * f(u, x) / SR; return v * e(u, x) * (Math.sin(p) + h * Math.sin(2 * p)); }); };   // 高さ f と大きさ e を好きに動かす（u = 0〜1）
  Pen.prototype.bub = function (a, t = 0, v = 1, d = .035) { this.thud(a, a * 2.1, t, v, d, d * .8); };   // 泡
  const hump = (u) => Math.sin(Math.PI * u) ** 1.3, soft = (a) => (u) => Math.min(1, u / a) * (1 - u) ** 1.5;
  const I = ["mar", "plk", "oca"], seq = (p, k, L, dt, v = 1, d) => L.forEach((n, i) => n && p[I[k]](n, i * dt, v, d));
  // 名前: [どこで鳴るか, 長さ, 大きさ, 描き方(p, k = 0 A / 1 B / 2 C), 同じ音を続けて鳴らさない時間 ms]
  const L = {
    tap: ["ふつうのボタン", .25, .4, (p, k) => k === 0 ? p.mar(79, 0, 1, .025) : k === 1 ? p.plk(76, 0, 1, .04) : p.thud(500, 900, 0, 1, .02, .015)],
    buy: ["けもみみを雇う", .5, .75, (p, k) => k === 0 ? (p.mar(67, 0, .8, .05), p.mar(74, .07, 1, .08)) : k === 1 ? (p.plk(67, 0, .8, .08), p.plk(74, .07, 1, .12)) : (p.oca(74, 0, .8, .04), p.oca(79, .08, 1, .07))],
    put: ["盤やベンチに置く", .35, .65, (p, k) => k === 0 ? (p.thud(420, 260, 0, 1, .03), p.nz(0, .5, .006, 500, 4000)) : k === 1 ? (p.thud(300, 190, 0, 1, .05), p.nz(0, .3, .012, 200, 1800)) : p.thud(260, 520, 0, 1, .04, .03)],
    coin: ["森に帰す（どんぐりが戻る）", .6, .6, (p, k) => k === 0 ? [0, .09, .155, .2].forEach((t, i) => p.mar(88 - i % 2 * 3, t, 1 - i * .2, .022)) : k === 1 ? (p.plk(83, 0, .8, .07), p.plk(88, .07, 1, .1)) : [0, .08, .14].forEach((t, i) => p.thud(700 + i * 150, 1100 + i * 150, t, 1 - i * .2, .025, .015))],
    re: ["募集しなおす", .6, .6, (p, k) => k === 0 ? [72, 76, 74, 79, 77].forEach((n, i) => p.mar(n, i * .045, .6 + i * .1, .03)) : k === 1 ? [0, .05, .1, .15, .2].forEach((t, i) => p.nz(t, .7 + i * .07, .012, 900 + i * 150, 5000)) : (p.nz(0, 1, .05, 600, 4500, .12), p.oca(72, .05, .35, .1, 79))],
    up: ["出せる数 +1", .9, .8, (p, k) => seq(p, k, [60, 67, 72], .09, 1, [.12, .22, .09][k])],
    no: ["できないとき", .4, .6, (p, k) => k === 0 ? (p.mar(55, 0, 1, .04), p.mar(54, .09, 1, .05)) : k === 1 ? (p.plk(52, 0, 1, .06), p.plk(51, .09, 1, .08)) : p.oca(64, 0, 1, .13, 60)],
    star: ["★ があがる", 1.1, 1, (p) => { [[67, 0, .05], [67, .1, .05], [72, .2, .4]].forEach(([n, t, d]) => { p.oca(n + 5, t, .8, d); p.oca(n, t, .4, d); }); p.oca(81, .2, .4, .4); }],   // 笛のファンファーレに決まり（★★ も ★★★ も同じ）
    start: ["戦いが始まる", 1.1, .95, (p, k) => k === 0 ? (p.thud(260, 130, 0, 1, .12), p.nz(0, .4, .02, 200, 2500), p.thud(290, 150, .2, 1, .16), p.nz(.2, .5, .02, 200, 2500)) : k === 1 ? [48, 55, 60].forEach((n, i) => p.plk(n, i * .012, 1, .3)) : (p.oca(67, 0, .9, .09), p.oca(67, .15, .9, .05), p.oca(72, .25, 1, .3))],
    hit: ["近くの攻撃が当たる", .25, .42, (p, k) => k === 0 ? (p.thud(520, 280, 0, 1, .022, .012), p.nz(0, .5, .008, 500, 3500)) : k === 1 ? (p.thud(340, 170, 0, 1, .03, .015), p.nz(0, .9, .015, 300, 2200)) : p.thud(280, 640, 0, 1, .028, .025), 70],
    shot: ["遠くから攻撃する", .25, .34, (p, k) => k === 0 ? p.thud(1300, 620, 0, 1, .025, .02) : k === 1 ? (p.plk(81, 0, 1, .03), p.nz(0, .3, .01, 1500, 6000)) : p.nz(0, 1, .02, 900, 4500, .03), 80],
    skA: ["技: ぶつける・飛ばす", .8, .72, (p, k) => k === 0 ? (p.thud(700, 170, 0, 1, .09, .05), p.nz(0, .9, .05, 250, 3500)) : k === 1 ? ([0, .035, .07].forEach((t, i) => p.plk(57 + i * 7, t, .8, .1)), p.nz(.08, 1, .05, 300, 3000)) : (p.oca(67, 0, .6, .07, 86), p.thud(500, 200, .09, 1, .07, .03)), 130],
    skH: ["技: 治す・守る・はげます", 1, .62, (p, k) => k === 2 ? (p.oca(76, 0, .7, .1, 79), p.oca(84, .13, .8, .16)) : [76, 81, 88].forEach((n, i) => p[I[k]](n, i * .06, .9 - i * .1, [.14, .2][k])), 130],
    skS: ["技: ねむらせる", 1, .6, (p, k) => k === 2 ? p.oca(79, 0, 1, .42, 69) : [79, 76, 72, 69].forEach((n, i) => p[I[k]](n, i * .085, .9 - i * .12, [.12, .18][k])), 130],
    wave: ["技: もぐる・ザバーン", 1.2, .7, (p, k) => k === 0 ? p.nz(0, 1, .14, 300, 3200, .05) : k === 1 ? (p.nz(0, 1, .1, 200, 1800, .08), p.nz(.1, .8, .14, 900, 5000, .06)) : [0, .07, .12, .19, .24].forEach((t, i) => p.thud(250 + i * 90, 600 + i * 130, t, 1 - i * .12, .035, .03)), 130],
    ko: ["たおれる", .5, .55, (p, k) => k === 0 ? (p.mar(67, 0, .9, .05), p.mar(60, .07, 1, .08)) : k === 1 ? p.thud(620, 150, 0, 1, .09, .08) : p.oca(76, 0, 1, .16, 62), 110],
    win: ["かち", 1.8, .9, (p, k) => { const q = p[I[k]].bind(p), d = [.14, .25, .06][k], e = [.34, .5, .45][k]; q(67, 0, .8, d); q(72, .11, .8, d); q(76, .22, .8, d); q(79, .33, .9, d); q(76, .47, .8, d); q(84, .58, 1, e); q(76, .58, .5, e); q(72, .58, .4, e); }],
    lose: ["まけ", 1.6, .75, (p, k) => k === 2 ? (p.oca(67, 0, .8, .12), p.oca(66, .19, .8, .12), p.oca(65, .38, .8, .12), p.oca(64, .57, .9, .55, 60)) : (seq(p, k, [67, 66, 65], .18, .8, [.1, .18][k]), p[I[k]](52, .6, 1, [.2, .35][k]), p[I[k]](58, .6, .6, [.2, .35][k]))],
    champ: ["優勝", 4, 1, (p, k) => { const q = p[I[k]].bind(p), d = [.16, .28, .09][k], T = .14; [[72, 0], [72, 1], [72, 2], [76, 3], [79, 5], [76, 6], [79, 7], [81, 9], [79, 10], [81, 11], [83, 12]].forEach(([n, t]) => { q(n, t * T, .9, d); q(n - (n === 76 ? 4 : n === 83 ? 4 : 5), t * T, .4, d); }); [60, 67, 72, 76, 84].forEach((n, i) => q(n, 14 * T + i * .02, n === 84 ? 1 : .5, [.5, .7, 1][k])); [0, 3, 5, 9, 12, 14].forEach((t) => { p.thud(240, 130, t * T, .7, .09); p.nz(t * T, .25, .02, 300, 2500); }); [91, 96, 100, 103].forEach((n, i) => p.mar(n, 14 * T + .2 + i * .1, .22, .16)); }],
    end: ["決着（優勝したのは ほかの人）", 2.2, .8, (p, k) => { const q = p[I[k]].bind(p), d = [.14, .26, .08][k], e = [.6, .8, .7][k]; [[76, 0], [74, .17], [72, .34], [67, .51]].forEach(([n, t]) => q(n, t, .75, d)); q(69, .72, .7, d); q(71, .89, .75, d); q(72, 1.08, .85, e); q(67, 1.08, .45, e); q(64, 1.08, .4, e); }],   // 2026-12-09 ユーザー「優勝以外のときの決着の音」。さびしくしすぎず「おしまい」で落ちつく形
  };
  // 要改善になった音の、別の案（D から）: [案の名前, 長さ, 描き方]
  const M = {
    skH: [["ふわっ", 1, (p) => [67, 72, 76].forEach((n, i) => p.gl(0, .75, .5 - i * .08, (u, x) => hz(n) * (1 + .004 * Math.sin(TAU * 5 * x + i)), hump, .2))],
      ["ぽわん", .8, (p) => p.gl(0, .55, 1, (u) => 360 + 260 * Math.min(1, u * 3), (u, x) => soft(.06)(u) * (.7 + .3 * Math.cos(TAU * 11 * x)), .15)],
      ["ちりん", 1.1, (p) => { p.bell(91, 0, .8, .18); p.bell(91, .11, .5, .2); }],
      ["ぽぽぽっ", .5, (p) => [380, 480, 620].forEach((f, i) => p.bub(f, i * .075, .7 + i * .15, .035))]],
    skS: [["あくび", 1.1, (p) => p.gl(0, .85, 1, (u) => 300 + 170 * Math.sin(Math.PI * Math.min(1, u * 1.15) ** .8) - 60 * u, (u) => hump(u), .3)],
      ["すー、ぴー", 1.2, (p) => { p.nz(0, .8, .07, 400, 2200, .22); p.gl(.42, .5, .55, (u, x) => 1050 - 260 * u + 14 * Math.sin(TAU * 18 * x), soft(.15), .03); }],
      ["オルゴール", 1.5, (p) => { p.bell(79, 0, .9, .26); p.bell(76, .2, .7, .26); p.bell(67, .4, .7, .34); }],
      ["ぽよよーん", 1, (p) => p.gl(0, .75, 1, (u, x) => (420 - 200 * u) * (1 + .22 * (1 - u) * Math.sin(TAU * 8.5 * x)), soft(.02), .2)]],
    wave: [["どぼん", 1, (p) => { p.thud(420, 130, 0, 1, .1, .05); p.nz(.04, .8, .07, 400, 3000, .03); [[.24, 420], [.33, 560], [.4, 500]].forEach(([t, f], i) => p.bub(f, t, .4 - i * .08, .025)); }],
      ["ちゃぽん", .7, (p) => { p.thud(900, 420, 0, .5, .02, .012); p.gl(.05, .2, 1, (u) => 420 + 900 * u * u, soft(.05), .05); p.gl(.2, .14, .4, (u) => 700 + 900 * u * u, soft(.05), .05); }],
      ["ぶくぶく", 1, (p) => [190, 260, 220, 310, 250, 360, 300].forEach((f, i) => p.bub(f, i * .075 + i % 2 * .018, 1 - i * .09, .04))],
      ["ぴちゃっ", .6, (p) => { p.nz(0, 1, .018, 900, 5500); p.nz(.06, .6, .03, 700, 4000, .01); [[.07, 900], [.13, 1150], [.2, 1000]].forEach(([t, f], i) => p.bub(f, t, .6 - i * .12, .018)); }]],
  };
  // 大きさをそろえる: 低い音は聞こえにくいので少し引いてから、いちばん大きい 60ms で測る
  function make(n, k) {
    const v = L[n][2], [, s, f] = k > 2 ? M[n][k - 3] : [0, L[n][1], L[n][3]], p = new Pen(s); f(p, k); const o = p.o, W = Math.round(.06 * SR), q = 1 - Math.exp(-TAU * 400 / SR); let l = 0, e = 0, m = 1e-9, pk = 1e-9; const w = new Float32Array(o.length);
    for (let i = 0; i < o.length; i++) { l += q * (o[i] - l); w[i] = (o[i] - l * .7) ** 2; e += w[i] - (i >= W ? w[i - W] : 0); m = Math.max(m, e); pk = Math.max(pk, Math.abs(o[i])); }
    const G = Math.min(.17 * v / Math.sqrt(m / W), .85 / pk); for (let i = 0; i < o.length; i++) o[i] *= G; return o;
  }
  let D = {}; try { D = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} if (typeof D !== "object" || Array.isArray(D)) D = {}; D.pick = D.pick && typeof D.pick === "object" ? D.pick : {};
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} }, pick = (n) => Number.isInteger(D.pick[n]) && D.pick[n] >= 0 && D.pick[n] < 3 + (M[n] || []).length ? D.pick[n] : PICK[n] || 0;
  let C = null, out, touched = -1e9, voices = 0; const buf = {}, last = {};
  const get = (n, k) => { const i = n + k; if (!buf[i]) { const o = make(n, k); buf[i] = C.createBuffer(1, o.length, SR); buf[i].copyToChannel(o, 0); } return buf[i]; };
  function wake() {   // ブラウザの決まりで、画面を押すまでは鳴らせない
    touched = performance.now(); if (D.off) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!C) { try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch {} C = new A(); out = C.createGain(); out.gain.value = .8; const c = C.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 6; c.attack.value = .003; c.release.value = .15; out.connect(c); c.connect(C.destination); const N = Object.keys(L); (function next() { const n = N.shift(); if (n) { get(n, pick(n)); setTimeout(next, 30); } })(); }
    if (C.state !== "running") C.resume().catch(() => {});
  }
  if (typeof document !== "undefined") for (const e of ["pointerdown", "pointerup", "click", "keydown"]) addEventListener(e, wake, true);
  // x = 盤の左右（-1〜1）, k = 案（試聴用）
  function play(n, { x = 0, k = pick(n), vol = 1 } = {}) {
    if (D.off || !C || document.hidden) return false; const now = performance.now(), gap = L[n][4]; if (C.state !== "running" && now - touched > 400) return false;   // 鳴らせない間の音を ためない
    if (gap && (now - (last[n] ?? -1e9) < gap || voices > 9)) return false; last[n] = now;
    const s = C.createBufferSource(), g = C.createGain(); s.buffer = get(n, k); if (gap) s.playbackRate.value = .94 + Math.random() * .12; g.gain.value = vol; s.connect(g); if (x && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = x * .4; g.connect(p); p.connect(out); } else g.connect(out);
    voices++; s.onended = () => voices--; s.start(); return true;
  }
  return { L, M, SR, make, play, pick, get on() { return !D.off; }, set on(v) { D.off = v ? 0 : 1; keep(); if (v) wake(); else if (C) C.suspend(); }, choose(n, k) { D.pick[n] = k; keep(); }, ng: (n) => !!(D.ng && D.ng[n]), setNg(n, v) { D.ng = { ...D.ng, [n]: v ? 1 : 0 }; keep(); }, get state() { return C && C.state; } };
})();
if (typeof module !== "undefined") module.exports = SND;
