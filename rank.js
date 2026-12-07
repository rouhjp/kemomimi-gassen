// けもみみ合戦「8人で順位を競う」モードのルールとライバルの頭脳（画面なし。logic.js のあとに読む）
// S = 自分（units, gold, lv, hp, log, out）。S.P[1..7] = ライバル（同じ形 + id 顔, name, k 好きな なかま, roll 入れかえの回数）。S.P[0] は使わない
"use strict";
const RHP = 30, RIVALS = { きし: [0, "カブト先輩"], ぐんたい: [10, "よふかし"], しぜん: [2, "はなうた"], はいたつ: [3, "十二月さん"], のんびり: [4, "みかん長老"], はたらく: [12, "ヒバナ"], たび: [15, "このは"], ごはん: [8, "もりもり"] };
const pl = (S, i) => (i ? S.P[i] : S), alive8 = (S) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => !pl(S, i).out), onBoard = (p) => p.units.filter((u) => u.y >= 4);
const mirror = (L) => L.map((u) => ({ id: u.id, star: u.star, x: COLS - 1 - u.x, y: ROWS - 1 - u.y }));   // 相手側に置くとき
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function botTurn(p, rnd = Math.random) {   // 買い物 → 並べる
  const own = p.units, cnt = (id) => own.filter((u) => u.id === id).length, like = (id) => DEFS[id][2] === p.k || DEFS[id][2] === p.k2, want = (id) => cnt(id) * 3 + (like(id) ? 2 : 0) + costOf(id) * .6;
  for (let k = 0; k < (SK[skOf(p)].roll || p.roll); k++) {
    if (UPCOST[p.lv] && p.gold >= UPCOST[p.lv] + 4) { p.gold -= UPCOST[p.lv]; p.lv++; }
    for (const id of shop(p.lv, rnd, own).sort((a, b) => want(b) - want(a))) if (p.gold >= costOf(id) && own.length < p.lv + 7 && (own.length < p.lv || cnt(id) || like(id) || costOf(id) >= 3)) { p.gold -= costOf(id); own.push({ id, star: 1, x: -1, y: -1 }); merge(own); }
    if (p.gold < 6) break; p.gold -= 2;
  }
  const pw = (u) => { const s = stats(u.id, u.star); return Math.sqrt(s.hp * s.atk) * (like(u.id) ? 1.2 : 1); }; const er = new Map(own.map((u) => [u, pw(u) * (skOf(p) === 1 ? .4 + rnd() * .6 : 1)])); own.sort((a, b) => er.get(b) - er.get(a));   // みならいは、出す人をうっかりまちがえる
  while (own.length > p.lv + 5) { const u = own.pop(); p.gold += costOf(u.id) * COPY[u.star]; }
  const team = []; own.forEach((u) => { u.y = -1; u.x = -1; if (team.length < p.lv && !team.some((t) => t.id === u.id)) team.push(u); });
  const n = {}, side = p.side ? [3, 4, 2, 5, 1, 6, 0] : [3, 2, 4, 1, 5, 0, 6]; team.forEach((u) => { const y = { F: 4, S: 6, G: 7 }[DEFS[u.id][0]]; u.x = side[(n[y] = (n[y] || 0) + 1) - 1]; u.y = y; }); let b = 0; own.forEach((u) => { if (u.y < 0) u.x = b++; });
}
// ---- つよいライバル。KNOW = 本当の強さ（learn.js で測った数字。キャラやわざの強さを変えたら測り直す）
const KNOW = { id: [3.38, 2.86, 1.88, 3.41, 3.77, 2.05, 2.06, 1.84, 2.14, 1.04, 1.86, 1.74, 2.14, 1.83, 1.36, 1.48, 1.43, 1.14, 1.64, 1.42, 0.86, 1.76, 1.57, 1.56, 1.24, 0.69, 1.09, 0.97, 0.97, 1.05, 0.67, 0.96, 1.17, 1.28, 1.03, 1.24, 1.01], s2: [1.14, 1.49, 1.79, 2.4], s3: [3.2, 3.96, 4.71, 5.78], tr: { めぐみ: [1.56, 3.91], きし: [1.32, 2.75], ぐんたい: [0.89, 2.77], のんびり: [0.68, 2.03], はたらく: [0.65, 2.67], たび: [0.71, 2.42], はいたつ: [-0.09, -0.43], しぜん: [0.79, 1.34], ごはん: [0.94, 2.11] } };   // 7 パークで測った数字。しぜん・ごはん だけは前の 8 パークのとき（試し用）
const TIER = { 1: 0, 2: 1, 3: 2, 5: 3 }, worth = (u) => KNOW.id[u.id] + (u.star > 1 ? KNOW[u.star === 2 ? "s2" : "s3"][TIER[costOf(u.id)]] : 0);
let CASH = 0;   // 勝つともらえる どんぐり 1 こ を、戦いの強さ いくつ分とみるか（smartTurn が決める）
function rate(T) { const n = {}; let v = 0; for (const u of T) { v += worth(u); const k = DEFS[u.id][2]; n[k] = (n[k] || 0) + 1; } for (const k in n) { const l = TRAITS[k].at.filter((a) => n[k] >= a).length; if (l) v += KNOW.tr[k][Math.min(l, 2) - 1] * (l > 2 ? 1.6 : 1) + (k === "はいたつ" ? CASH * TRAITS[k].v[l - 1] : 0); } return v; }
function bestTeam(own, lv) {   // なかまの効果もふくめて、いちばん強い組み合わせ
  const P = []; for (const u of [...own].sort((a, b) => worth(b) - worth(a))) if (!P.some((q) => q.id === u.id)) P.push(u); if (P.length <= lv) return P; let best = null, bv = -1;
  for (const k of [null, ...new Set(P.map((u) => DEFS[u.id][2]))]) {   // どれかの なかま を先に入れた形から始めて、入れかえで良くする
    const T = [...P].sort((a, b) => (DEFS[b.id][2] === k) - (DEFS[a.id][2] === k) || worth(b) - worth(a)).slice(0, lv); let v = rate(T);
    for (let go = true; go; ) { go = false; for (let i = 0; i < T.length; i++) for (const u of P) { if (T.includes(u)) continue; const o = T[i]; T[i] = u; const w = rate(T); if (w > v + 1e-6) { v = w; go = true; } else T[i] = o; } } if (v > bv) { bv = v; best = T; }
  } return best;
}
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function plan(team, foes, tries, rnd) {   // 並べ方: いくつかの形をほかの人のチームと試しに戦わせて、いちばん良い形にする
  const lay = (c, gap, rows) => { const used = new Set(), n = {}; return team.map((u) => { let y = rows[DEFS[u.id][0]], i = n[y] = (n[y] || 0) + 1, x, q = 0; do { x = c + (i % 2 ? 1 : -1) * Math.floor(i / 2) * gap; i++; if (q++ > 14) { y = y > 4 ? y - 1 : 7; q = 0; i = 1; } } while (x < 0 || x > 6 || used.has(x + y * 7)); used.add(x + y * 7); return [x, y]; }); };
  const test = (L) => { let s = 0; foes.forEach((F, j) => { const B = new Battle(team.map((u, i) => ({ id: u.id, star: u.star, x: L[i][0], y: L[i][1] })), F, seeded(j * 77 + 5)); while (B.over === null && B.t < 90) { B.step(.05); B.ev.length = 0; } const h = (k) => B.alive(k).reduce((a, u) => a + u.hp / u.max, 0); s += (B.over === 0 ? 1 : 0) + .12 * (h(0) - h(1)); }); return s; };
  const C = [[3, 1, { F: 4, S: 6, G: 7 }], [1, 1, { F: 5, S: 7, G: 7 }], [5, 1, { F: 5, S: 7, G: 7 }], [3, 2, { F: 4, S: 7, G: 7 }], [3, 1, { F: 6, S: 7, G: 7 }]].map((a) => lay(...a)); let best = C[0], bv = -99; if (!foes.length) return best;
  for (const L of C) { const v = test(L); if (v > bv) { bv = v; best = L; } }
  for (let t = 0; t < tries; t++) { const L = best.map((c) => [...c]), i = rnd() * L.length | 0, x = rnd() * 7 | 0, y = 4 + (rnd() * 4 | 0), j = L.findIndex((c) => c[0] === x && c[1] === y); if (j >= 0) L[j] = L[i]; L[i] = [x, y]; const v = test(L); if (v > bv) { bv = v; best = L; } }
  return best;
}
// 作戦の数字（simsmart.js で探した）: 出せる数を先に増やし、rl 人になるまで入れかえをしない。thr = 買う基準、pair = 2 人目の値うち、safe = この ♥ 以下なら貯めずに使う
const BR = { thr: .2, pair: .4, safe: 13, from: 3, roll: 8, foes: 1, tries: 0, up: -1, upkeep: 0, cap: 30, div: .5, rl: 7, tri: 1, cash: .6, till: 10 };   // cash = 運び屋の どんぐり 1 こ の値うち（1 回戦で .6、till 回戦で 0 に。simcash.js）   // tri = ★2 がいる子をもう一度集めて ★3 をねらう強さ（0 = ねらわない）
// ライバル 1 人ずつの強さ（p.sk）。br = 作戦の数字の上書き、roll = お店を見る回数。前の形の保存は p.smart だけを持つ
const SK = { 1: { n: "みならい", t: "うっかりさん。募集もあまり見ない", roll: 1 }, 2: { n: "ふつう", t: "好きなグループを集める" }, 3: { n: "じょうず", t: "グループの効果まで考える", smart: 1, br: { rl: 0, foes: 0 } }, 4: { n: "つよい", t: "お金の使い方がうまく、並びを偵察してくる", smart: 1 } }, skOf = (p) => p.sk || (p.smart ? 4 : 2);
function smartTurn(p, r, foes, rnd = Math.random) {
  const Q = { ...BR, ...SK[skOf(p)].br, ...p.br }; CASH = p.hp <= Q.safe ? 0 : Q.cash * Math.max(0, 1 - r / Q.till);
  const own = p.units, n1 = (id) => own.filter((u) => u.id === id && u.star === 1).length, two = (id) => own.some((u) => u.id === id && u.star === 2), val = () => rate(bestTeam(own, p.lv)), bench = () => p.lv + 7;
  const keep = () => (r < Q.from || p.hp <= Q.safe ? 0 : Math.min(Q.cap, (p.gold / 10 | 0) * 10));   // ためると毎回もらえる分（10 ごとに +1、3 まで）。♥ が少なくなったら全部使う
  const gain = (id, base) => { const c = own.map((u) => ({ ...u })); c.push({ id, star: 1, x: -1, y: -1 }); merge(c); return rate(bestTeam(c, p.lv)) - base + (n1(id) === 1 ? Q.pair * KNOW.s2[TIER[costOf(id)]] : 0) + (two(id) ? Q.tri * ([.3, .6][n1(id)] || 0) + (n1(id) ? 0 : .1) : 0); };
  const trim = () => { while (own.length > bench()) { const T = bestTeam(own, p.lv), q = own.filter((u) => !T.includes(u)).sort((a, b) => worth(a) + n1(a.id) * .8 - worth(b) - n1(b.id) * .8)[0]; if (!q) break; own.splice(own.indexOf(q), 1); p.gold += costOf(q.id) * COPY[q.star]; } };
  for (let k = 0; k < Q.roll; k++) {
    let up = UPCOST[p.lv]; if (up && p.gold >= up && own.length > 1) { const d = rate(bestTeam(own, p.lv + 1)) - val(); if (p.gold - up >= Math.min(keep(), Q.upkeep) && d > Q.up) { p.gold -= up; p.lv++; } }
    const S0 = shop(p.lv, rnd, own); for (;;) { const b = val(), c = S0.map((id, i) => [i, id === null || costOf(id) > p.gold ? -1 : gain(id, b) / costOf(id) ** Q.div]).sort((x, y) => y[1] - x[1])[0]; if (c[1] < Q.thr) break; const id = S0[c[0]]; if (p.gold - costOf(id) < keep() && c[1] < Q.thr * 2.2) break; p.gold -= costOf(id); S0[c[0]] = null; own.push({ id, star: 1, x: -1, y: -1 }); merge(own); trim(); }
    if (p.gold - 2 < keep() + 1 || (p.lv < Q.rl - (p.early ? 1 : 0) && p.hp > Q.safe)) break; p.gold -= 2;
  }
  const T = bestTeam(own, p.lv), L = plan(T, shuffle([...foes], rnd).slice(0, Q.foes), Q.tries, rnd); let b = 0; own.forEach((u) => { const i = T.indexOf(u); if (i >= 0) [u.x, u.y] = L[i]; else { u.x = b++; u.y = -1; } });
}
const foeOf = (S, i) => { const q = (S.pairs || []).find((q) => q[0] === i || (q[1] === i && !q[2])); return q ? (q[0] === i ? q[1] : q[0]) : null; };
const turn = (S, i, rnd) => { const p = pl(S, i), f = foeOf(S, i), F = f === null ? [] : onBoard(pl(S, f)); SK[skOf(p)].smart ? smartTurn(p, S.r, F.length ? [mirror(F)] : [], rnd) : botTurn(p, rnd); };   // つよい人は、次の相手の（前の回の）並びを偵察して並べる
function pairUp(S, rnd = Math.random) {   // 対戦の組み合わせ。前と同じ相手はなるべくさける。奇数のときは 1 人が、だれかの「かげ」と戦う
  const A = alive8(S); let best = null, bs = 99; S.last = S.last || {};
  for (let t = 0; t < 40; t++) { const q = shuffle([...A], rnd), L = []; for (let i = 0; i + 1 < q.length; i += 2) L.push([q[i], q[i + 1], 0]); if (q.length % 2) { const a = q[q.length - 1], o = q.slice(0, -1); L.push([a, o[rnd() * o.length | 0], 1]); } const s = L.filter(([a, b]) => S.last[a] === b).length; if (s < bs) { bs = s; best = L; } if (!s) break; }
  S.pairs = best.map(([a, b, g]) => (b === 0 && !g ? [0, a, 0] : [a, b, g])); const m = S.pairs.find((p) => p[0] === 0); S.next = m ? m[1] : null; S.ghost = m ? m[2] : 0;
}
const damage = (r, n) => 1 + (r / 3 | 0) + n;
const LEVELS = [["やさしい", [1, 1, 1, 2, 2, 2, 3]], ["ふつう", [1, 1, 2, 2, 3, 3, 4]], ["むずかしい", [3, 3, 3, 4, 4, 4, 4]]];   // [名前, 7 人の強さ]。強さはまちまちに（2026-12-04）。全員つよい は「絶対勝てない」ので無し
const ptOf = (L) => L.reduce((a, k) => a + k - 1, 0), PTMAX = 21;   // 難易度の点数（ユーザーの案）: みならい 0・ふつう 1・じょうず 2・つよい 3 の合計。やさしい 5・ふつう 9・むずかしい 18
const roster = (level, rnd = Math.random, K = shuffle(Object.keys(RIVALS), rnd).slice(0, 7)) => { const L = shuffle([...LEVELS[level][1]], rnd); return K.map((k, i) => ({ k, sk: L[i] })); };
const likeK = (k) => (DEFS.some((d) => d[2] === k) ? k : /ごはん|しぜん/.test(k) && DEFS.some((d) => d[2] === "めぐみ") ? "めぐみ" : null);   // ライバルの好きな なかま（まとめたパークなら、まとめた先）
function newRank(rnd = Math.random, M = roster(1, rnd)) {   // M = ライバル 7 人 [{ k 好きな なかま, sk 強さ }]
  const T = Object.keys(TRAITS).filter((k) => DEFS.some((d) => d[2] === k)), S = { r: 1, hp: RHP, gold: 5, lv: 3, units: [], shop: shop(3, rnd), log: [], out: 0, won: 0, P: [null, ...M.map(({ k, sk }) => ({ sk, early: rnd() < .5, id: RIVALS[k][0], name: RIVALS[k][1], k: likeK(k) || k, k2: T[rnd() * T.length | 0], roll: 2 + (rnd() * 3 | 0), side: rnd() < .5, hp: RHP, gold: 5, lv: 3, units: [], log: [], out: 0 }))] };
  pairUp(S, rnd); S.P.forEach((p, i) => p && turn(S, i, rnd)); return S;
}
function endRound(S, B, rnd = Math.random, me = 0) {   // B = 画面で見た戦い（終わったもの）、me = その組の手前側の人（-1 なら全部ここで計算）。ほかの組はここで計算する。返り値 = 組ごとの結果
  const R = S.pairs.map(([a, b, g]) => { let q = a === me ? B : null; if (!q) { q = new Battle(onBoard(pl(S, a)).map((u) => ({ ...u })), mirror(onBoard(pl(S, b))), rnd); while (q.over === null && q.t < 120) q.step(); } const w = q.over === 0 ? 0 : 1, d = damage(S.r, q.alive(w).length); return { a, b, g, w, d, bonus: [tv(q.T[0], "はいたつ"), tv(q.T[1], "はいたつ")] }; });
  const before = alive8(S);
  for (const { a, b, g, w, d, bonus } of R) [a, b].forEach((i, s) => { if (s && g) return; const p = pl(S, i), win = w === s; p.log.push(win); if (win && i === 0) S.won++; if (!win) p.hp -= d; p.gain = p.due = income(p.gold, win) + (win ? bonus[s] : 0); S.last[i] = s ? a : b; });
  before.filter((i) => pl(S, i).hp <= 0).sort((x, y) => pl(S, x).hp - pl(S, y).hp).forEach((i, n) => { pl(S, i).out = before.length - n; pl(S, i).hp = 0; });
  const L = alive8(S); if (L.length === 1) pl(S, L[0]).out = 1; if (!L.length) before.forEach((i) => 0); return R;
}
function nextRound(S, rnd = Math.random) { [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => { const p = pl(S, i); if (p && p.due) { p.gold += p.due; p.due = 0; } }); /* 戦いのどんぐりは 次の回戦に進むときに入る（ロックした募集を 先に買えないように、2026-12-06 ユーザー） */ S.r++; if (!S.lock) S.shop = shop(S.lv, rnd, S.units); S.lock = false; /* ロックは 1 回戦ぶん（2026-12-06 ユーザー） */ pairUp(S, rnd); S.P.forEach((p, i) => p && !p.out && turn(S, i, rnd)); }
if (typeof module !== "undefined") Object.assign(module.exports, { SK, skOf, roster, LEVELS, ptOf, turn, BR, KNOW, newRank, endRound, nextRound, botTurn, mirror, onBoard, pl, alive8 });
