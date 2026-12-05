// けもみみ合戦のルールと戦いの計算（画面なし。node でも動く）。キャラは ../gacha/cards.js の番号と同じ
"use strict";
const VER = ["0.93", "2026-12-06"];   // つよさの調整の版 [番号, 日付]。キャラ・タイプ・わざ・どんぐり・ライバルの強さを変えたら上げる（見た目だけなら上げない）。開始画面に出る
const COLS = 7, ROWS = 8, BENCH = 8, LAST = 12, COST = { N: 1, R: 2, SR: 3, SSR: 5 };
// PLAY（出るキャラ 36 匹）は ../gacha/cards.js
// [役（F 前 / G 遠く / S 助ける）, とどくマス, なかま, わざ]
// 2026-12-06: 火の番(9) とどく 3→4（端に置ける。5 はやりすぎ、間を取る）、あみモフ(22) 補助→近接（ユーザー案、インドアの見直し）
const DEFS = [["F", 1, "きし", "shield"], ["G", 4, "ぐんたい", "rally"], ["S", 3, "しぜん", "healall"], ["G", 3, "はいたつ", "heal"], ["F", 1, "のんびり", "nap"], ["F", 2, "きし", "bash"], ["G", 6, "ぐんたい", "snipe"], ["G", 3, "はいたつ", "rally"], ["F", 1, "ごはん", "bash"], ["S", 4, "のんびり", "healall"],
  ["G", 3, "ぐんたい", "rally"], ["G", 2, "ぐんたい", "boom"], ["G", 3, "はたらく", "boom"], ["F", 1, "たび", "party"], ["F", 1, "しぜん", "bash"], ["G", 3, "たび", "hook"], ["F", 1, "たび", "bash"], ["F", 1, "たび", "dash"], ["F", 1, "たび", "dive"], ["F", 1, "はたらく", "bash"], ["S", 2, "ごはん", "heal"], ["G", 4, "のんびり", "sleep"],
  ["F", 1, "のんびり", "shield"], ["G", 2, "はいたつ", "heal"], ["F", 1, "はたらく", "rally"], ["S", 3, "しぜん", "heal"], ["F", 1, "しぜん", "shield"], ["G", 3, "ごはん", "snipe"], ["G", 3, "しぜん", "snipe"], ["F", 1, "ごはん", "bash"], ["S", 2, "ごはん", "rally"], ["G", 3, "たび", "boom"], ["F", 1, "のんびり", "shield"], ["G", 3, "はいたつ", "heal"], ["F", 1, "きし", "bash"], ["F", 1, "しぜん", "heal"], ["F", 1, "はたらく", "bash"]];
const ROLE = { F: "近接", G: "遠距離", S: "補助" }, SKILL = { shield: ["まもる", "自分とまわりの味方に盾"], rally: ["おうえん", "まわりの味方の攻撃が速くなる"], healall: ["みんな回復", "味方みんなの体力を回復"], heal: ["おすそわけ", "いちばん弱った味方を回復"], nap: ["ぬくぬく", "まわりの敵をねむらせる"], bash: ["ゴツン", "強くなぐって、少し止める"], snipe: ["ねらいうち", "いちばん遠い敵に大ダメージ"], boom: ["どかん", "敵とそのまわりにダメージ"], hook: ["一本釣り", "遠い敵を引きよせて止める"], dash: ["すべりこみ", "遠い敵のそばへ飛んで攻撃"], sleep: ["よみきかせ", "遠い敵をねむらせる"], party: ["ノリノリ", "味方みんなの攻撃が速くなり、近くの敵はおどって止まる"], dive: ["もぐる", "もぐって攻撃をかわし、うかぶとき まわりの敵に水しぶき"] };
// めぐみ = ごはん と しぜん をまとめた 7 パークのルール用（だれがどのパークかは plan.js の案で決まる。DEFS は元の 8 パーク）
const TRAITS = { めぐみ: { at: [2, 4], col: "#74ad4c", t: ["味方みんなの体力 +15%、毎秒 1.5% 回復", "味方みんなの体力 +35%、毎秒 3.5% 回復"], v: [.15, .35] }, きし: { at: [2, 3], col: "#dcb233", t: ["味方みんなの受けるダメージ −15%", "味方みんなの受けるダメージ −30%"], v: [.15, .3] }, ぐんたい: { at: [2, 4], col: "#4a4542", t: ["ぐんたいの攻撃の速さ +25%", "ぐんたいの攻撃の速さ +55%"], v: [.25, .55] }, しぜん: { at: [2, 4], col: "#7fb069", t: ["味方みんなが毎秒 1.5% 回復", "味方みんなが毎秒 3% 回復"], v: [.015, .03] }, ごはん: { at: [2, 4], col: "#e2a15a", t: ["味方みんなの体力 +15%", "味方みんなの体力 +35%"], v: [.15, .35] }, のんびり: { at: [2, 4], col: "#a487d6", t: ["のんびりに、体力の 40% の盾", "のんびりに、体力の 90% の盾"], v: [.4, .9], all: [0, .3] }, はたらく: { at: [2, 4], col: "#e9822a", t: ["はたらくの攻撃力 +30%", "はたらくの攻撃力 +70%"], v: [.3, .7] }, たび: { at: [2, 4], col: "#4a9fd6", t: ["たびが 25% でよける", "たびが 45% でよける"], v: [.25, .45] }, はいたつ: { at: [2, 3], col: "#d8505e", t: ["勝つと どんぐり +2", "勝つと どんぐり +4"], v: [2, 4] } };
const MUL = { 1: 1, 2: 1.25, 3: 1.6, 5: 2.3 }, STAR = [0, 1, 1.75, 3.1], BASE = { F: [640, 46, .8], G: [430, 54, .85], S: [460, 36, .75] };
const costOf = (id) => COST[CARDS[id].r], cells = (u) => u.x + u.y * COLS;
function stats(id, star) { const [r, range] = DEFS[id], m = MUL[costOf(id)], b = BASE[r]; return { hp: Math.round(b[0] * m * STAR[star]), atk: Math.round(b[1] * m * STAR[star]), as: b[2], range }; }
function traits(list) { const n = {}; new Set(list.map((u) => u.id)).forEach((id) => (n[DEFS[id][2]] = (n[DEFS[id][2]] || 0) + 1)); return Object.keys(TRAITS).filter((k) => n[k]).map((k) => ({ k, n: n[k], lv: TRAITS[k].at.filter((a) => n[k] >= a).length })).sort((a, b) => b.lv - a.lv || b.n - a.n); }
// インドア 4 匹: ほかの味方にも 盾（TRAITS.のんびり.all、2026-12-06 ユーザー案「一家の大黒柱」）
const nbAll = (T) => { const t = T.find((t) => t.k === "のんびり"); return t && t.lv ? (TRAITS.のんびり.all || [])[t.lv - 1] || 0 : 0; };
const tv = (T, k) => { const t = T.find((t) => t.k === k); return t && t.lv ? TRAITS[k].v[t.lv - 1] : 0; };
class Battle {
  constructor(mine, foes, rnd = Math.random) {
    this.rnd = rnd; this.t = 0; this.ev = []; this.over = null; this.u = []; this.T = [traits(mine), traits(foes)];
    [mine, foes].forEach((L, side) => L.forEach((q) => { const s = stats(q.id, q.star), T = this.T[side], k = DEFS[q.id][2], hp = Math.round(s.hp * (1 + tv(T, "ごはん") + tv(T, "めぐみ"))); this.u.push({ id: q.id, star: q.star, side, x: q.x, y: q.y, px: q.x, py: q.y, mv: 0, hp, max: hp, sh: hp * (k === "のんびり" ? tv(T, "のんびり") : nbAll(T)), atk: s.atk * (k === "はたらく" ? 1 + tv(T, "はたらく") : 1), as: s.as * (k === "ぐんたい" ? 1 + tv(T, "ぐんたい") : 1), range: s.range, skill: DEFS[q.id][3], dodge: k === "たび" ? tv(T, "たび") : 0, red: tv(T, "きし"), regen: tv(T, "しぜん") + tv(T, "めぐみ") * .1, mana: 0, cd: .2 + this.rnd() * .5, stun: 0, buff: 0, dive: 0, kind: DEFS[q.id][0] }); }));
  }
  alive(side) { return this.u.filter((u) => u.hp > 0 && (side === undefined || u.side === side)); }
  dist(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
  hit(a, b, d, sk) { if (b.hp <= 0) return; if (b.dive > 0 || (!sk && b.dodge && this.rnd() < b.dodge)) { this.ev.push({ k: "miss", u: b }); return; } d *= (1 - b.red) * (.92 + this.rnd() * .16) * (this.t > 25 ? 1 + (this.t - 25) * .25 : 1); const s = Math.min(b.sh, d); b.sh -= s; b.hp -= d - s; b.mana += 5; this.ev.push({ k: "dmg", u: b, v: Math.round(d), sk }); if (b.hp <= 0) { b.hp = 0; this.ev.push({ k: "ko", u: b }); } }
  heal(b, v) { if (b.hp <= 0) return; const h = Math.min(v, b.max - b.hp); b.hp += h; if (h > 1) this.ev.push({ k: "heal", u: b, v: Math.round(h) }); }
  free(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && !this.u.some((u) => u.hp > 0 && u.x === x && u.y === y); }
  near(b) { let o = null; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.free(b.x + dx, b.y + dy) && (!o || Math.abs(dx) + Math.abs(dy) < o[2])) o = [b.x + dx, b.y + dy, Math.abs(dx) + Math.abs(dy)]; return o; }
  jump(u, x, y) { u.px = u.x; u.py = u.y; u.x = x; u.y = y; u.mv = 1; }
  cast(u, t) {
    const foe = this.alive(1 - u.side), pal = this.alive(u.side), far = foe.reduce((a, b) => (this.dist(u, b) > this.dist(u, a) ? b : a)), A = u.atk; this.ev.push({ k: "cast", u, t: ["snipe", "sleep", "hook", "dash"].includes(u.skill) ? far : t }); const weak = pal.reduce((a, b) => (b.hp / b.max < a.hp / a.max ? b : a));
    ({ shield: () => pal.filter((p) => this.dist(p, u) <= 1).forEach((p) => (p.sh += A * 2.4 + p.max * .06)), rally: () => pal.filter((p) => this.dist(p, u) <= 2).forEach((p) => (p.buff = 4)), healall: () => pal.forEach((p) => this.heal(p, A * 2.3)), heal: () => this.heal(weak, A * 4.6), nap: () => foe.filter((p) => this.dist(p, u) <= 2).forEach((p) => { p.stun = Math.max(p.stun, 1.8); this.hit(u, p, A * .7, 1); }),
      bash: () => { t.stun = Math.max(t.stun, 1.1); this.hit(u, t, A * 2.3, 1); }, snipe: () => this.hit(u, far, A * 3, 1), boom: () => foe.filter((p) => this.dist(p, t) <= 1).forEach((p) => this.hit(u, p, A * 1.75, 1)), sleep: () => { far.stun = Math.max(far.stun, 2.4); this.hit(u, far, A * 1.2, 1); },
      hook: () => { const c = this.near(u); if (c) this.jump(far, c[0], c[1]); far.stun = Math.max(far.stun, 1.1); this.hit(u, far, A * 1.5, 1); }, dash: () => { const c = this.near(far); if (c) this.jump(u, c[0], c[1]); this.hit(u, far, A * 2.6, 1); },
      party: () => { pal.forEach((p) => (p.buff = Math.max(p.buff, 3))); foe.filter((p) => this.dist(p, u) <= 2).forEach((p) => (p.stun = Math.max(p.stun, .8))); }, dive: () => { u.dive = 2; this.heal(u, u.max * .1); } })[u.skill]();
  }
  walk(u, t) {   // とどく位置までの近道を探して 1 マス進む
    const occ = new Set(this.alive().map(cells)), from = new Map([[cells(u), null]]), q = [[u.x, u.y]]; let best = null, bd = this.dist(u, t) * 10 + Math.abs(u.x - t.x) + Math.abs(u.y - t.y);
    for (let i = 0; i < q.length; i++) { const [x, y] = q[i], d = Math.max(Math.abs(x - t.x), Math.abs(y - t.y)), s = d * 10 + Math.abs(x - t.x) + Math.abs(y - t.y); if (s < bd) { bd = s; best = [x, y]; } if (d <= u.range && i) { best = [x, y]; break; } for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = x + a, Y = y + b, c = X + Y * COLS; if (X < 0 || Y < 0 || X >= COLS || Y >= ROWS || occ.has(c) || from.has(c)) continue; from.set(c, [x, y]); q.push([X, Y]); } }
    if (!best) return false; let c = best, p; while ((p = from.get(c[0] + c[1] * COLS)) && (p[0] !== u.x || p[1] !== u.y)) c = p; if (c[0] === u.x && c[1] === u.y) return false; this.jump(u, c[0], c[1]); return true;
  }
  step(dt = .05) {
    if (this.over !== null) return; this.t += dt; const order = this.alive(); if (this.rnd() < .5) order.reverse();
    for (const u of order) {
      if (u.hp <= 0) continue; if (u.regen && this.t % 1 < dt) this.heal(u, u.max * u.regen); u.buff = Math.max(0, u.buff - dt);
      if (u.dive > 0) { u.stun = 0; u.dive -= dt; if (u.dive <= 0) { u.dive = 0; this.ev.push({ k: "splash", u }); this.alive(1 - u.side).filter((p) => this.dist(p, u) <= 1).forEach((p) => { p.stun = Math.max(p.stun, .5); this.hit(u, p, u.atk * 2, 1); }); } continue; }   // もぐっている間は、動かず、止められず、攻撃も当たらない
      if (u.mv > 0) { u.mv = Math.max(0, u.mv - dt / .36); continue; } if (u.stun > 0) { u.stun -= dt; continue; }
      const foe = this.alive(1 - u.side); if (!foe.length) break; const t = foe.reduce((a, b) => { const p = this.dist(u, a), q = this.dist(u, b); return q < p || (q === p && b.hp < a.hp) ? b : a; }); u.cd -= dt * (u.buff ? 1.4 : 1); if (this.dist(u, t) > u.range) { if (u.cd < .6) this.walk(u, t); continue; }
      if (u.cd <= 0) { if (u.mana >= 60) { u.mana = 0; this.cast(u, t); } else { u.mana += 12; this.ev.push({ k: "atk", u, t }); this.hit(u, t, u.atk); } u.cd = 1 / u.as; }
    }
    const a = this.alive(0).length, b = this.alive(1).length; if (!a || !b) this.over = b ? 1 : 0;
  }
}
// ---- 買い物とレベル
const ODDS = { 3: [75, 25, 0, 0], 4: [55, 33, 12, 0], 5: [42, 36, 20, 2], 6: [30, 36, 28, 6], 7: [20, 33, 35, 12], 8: [14, 26, 38, 22] }, UPCOST = { 3: 5, 4: 8, 5: 12, 6: 18, 7: 26 }, KEYS = ["N", "R", "SR", "SSR"];
// own = 持っているけもみみ。★3 より上はないので、★3 までに足りない数（★1 で 6 匹ぶん − 持っている分）より多くは募集に出さない。★3 がいる子は出ない（2026-12-06、ユーザー）
function shop(lv, rnd = Math.random, own = []) { const n = {}; for (const u of own) n[u.id] = u.star >= 3 ? 99 : (n[u.id] || 0) + COPY[u.star]; return Array.from({ length: 5 }, () => { let t = rnd() * 100, i = 0; while (i < 3 && (t -= ODDS[lv][i]) >= 0) i++; const all = PLAY.filter((c) => c.r === KEYS[i]), ok = all.filter((c) => (n[c.id] || 0) < COPY[3]), p = ok.length ? ok : all, id = p[rnd() * p.length | 0].id; n[id] = (n[id] || 0) + 1; return id; }); }
// ★1 が 3 匹で ★2、★2 が 2 匹で ★3（2026-12-05。前は 3 匹で、自動プレイでは 1 回も出なかった）。COPY = ★1 何匹ぶんか（森に帰すと もどる数）
const NEED = [0, 3, 2], COPY = [0, 1, 3, 6];
function merge(units) {
  for (let again = true; again; ) { again = false; for (const u of units) { const s = units.filter((v) => v.id === u.id && v.star === u.star); if (u.star < 3 && s.length >= NEED[u.star]) { const n = NEED[u.star]; s.sort((a, b) => (b.x >= 0) - (a.x >= 0)); s[0].star++; s[0].up = 1; units.splice(0, units.length, ...units.filter((v) => !s.slice(1, n).includes(v))); again = true; break; } } } return units;
}
// 相手チーム: [人数, 出るカード, ★2 の割合]。4・8・12 回目はテーマのあるチーム
const WAVE = [[2, [0], 0], [3, [0], 0], [3, [0, 1], .05], null, [4, [0, 1], .2], [5, [0, 1], .2], [5, [1, 1, 2], .15], null, [6, [1, 2], .15], [6, [1, 2], .25], [6, [1, 2, 2], .3], null];
const THEME = { 4: ["はたけの寄り合い", [[35, 2], [14, 1], [25, 1]]], 8: ["森のぐんたい", [[10, 1], [6, 1], [11, 1], [5, 1], [24, 1]]], 12: ["白銀の騎士団", [[0, 1], [5, 2], [34, 2], [13, 1], [6, 1], [25, 1]]] };
function foes(r, rnd = Math.random) {
  let L; if (THEME[r]) L = THEME[r][1].map(([id, star]) => ({ id, star })); else { const [n, c, s] = WAVE[r - 1], K = Object.keys(TRAITS).filter((k) => k !== "はいたつ" && DEFS.some((d) => d[2] === k)), k = K[rnd() * K.length | 0]; L = []; while (L.length < n) { const q = KEYS[c[rnd() * c.length | 0]], p = PLAY.filter((x) => x.r === q && !L.some((u) => u.id === x.id)), f = p.filter((x) => DEFS[x.id][2] === k), o = f.length && rnd() < .65 ? f : p; L.push({ id: o[rnd() * o.length | 0].id, star: rnd() < s ? 2 : 1 }); }   // k = このチームがそろえたい なかま
  }
  const used = new Set(); L.forEach((u) => { const y = { F: 3, S: 1, G: 0 }[DEFS[u.id][0]]; let k = 0; do { u.x = k < 12 ? 1 + (rnd() * 5 | 0) : rnd() * COLS | 0; u.y = k < 12 ? y : rnd() * 4 | 0; k++; } while (used.has(cells(u))); used.add(cells(u)); }); return L;
}
const leader = (L) => L.reduce((a, b) => (costOf(b.id) + b.star / 2 > costOf(a.id) + a.star / 2 ? b : a)), teamName = (r, L) => THEME[r] ? THEME[r][0] : CARDS[leader(L).id].name + "チーム";
const income = (gold, won) => 6 + Math.min(3, gold / 10 | 0) + (won ? 1 : 0);
if (typeof module !== "undefined") module.exports = { Battle, shop, merge, foes, income, traits, tv, costOf, DEFS, UPCOST, LAST, COLS, ROWS, stats };
