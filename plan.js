// キャラの分け方の「案」。検討画面 ../tune/ とゲーム index.html が使う（logic.js・rank.js のあとに読む）。案をあてると DEFS・TRAITS・CARDS を書きかえる
// 案 = { n 名前, own 毛の色は今のまま, three 3 段階（2・4・6 人。5 人しかいない色は 2・4・5 人）, G: [{ nm なかまの名前, c 色 PAL の番号, eff 効果（もとの なかま の名前）, pw 効果の強さ }], C: [[組, 役, わざ, レア度]] × 37 }
"use strict";
const PAL = [["グレー", "#e2e2e4"], ["しろ", "#fdfcf9"], ["クリーム", "#f3e2c3"], ["きつね", "#e6ad69"], ["ちゃいろ", "#b58a63"], ["こいグレー", "#8d8886"], ["さくら", "#eec3c1"], ["わかば", "#c3d3a0"], ["みず", "#b7d2de"], ["あかちゃ", "#cc8069"]];   // 0〜5 は着せ替えと同じ。6〜 は新しい色
const RULE = "mimimoke_chess_rule"; try { if (localStorage.getItem(RULE) !== "7") { localStorage.setItem(RULE, "7"); localStorage.removeItem("mimimoke_chess_plan"); } } catch {}   // 2026-12-04: 案D（7 パーク）が標準のルールになった。前の「試し中」は 1 回だけ外す
const pc = (v) => `${+(v * 100).toFixed(1)}%`, EFF = { めぐみ: { s: "体力と少し回復", three: [.15, .35, .6], f: (v) => `味方みんなの体力 +${pc(v)}、毎秒 ${pc(v * .1)} 回復` },   // two・three = 段階ごとの数字, f = 説明の文
  きし: { s: "ダメージをへらす", three: [.12, .25, .4], f: (v) => `味方みんなの受けるダメージ −${pc(v)}` }, ごはん: { s: "体力をふやす", three: [.15, .35, .6], f: (v) => `味方みんなの体力 +${pc(v)}` }, しぜん: { s: "少しずつ回復", three: [.015, .03, .05], f: (v) => `味方みんなが毎秒 ${pc(v)} 回復` }, ぐんたい: { s: "攻撃が速い", three: [.25, .55, .9], f: (v, n) => `${n}の攻撃の速さ +${pc(v)}` },
  はたらく: { s: "攻撃力アップ", three: [.3, .7, 1.15], f: (v, n) => `${n}の攻撃力 +${pc(v)}` }, たび: { s: "よける", three: [.25, .4, .55], f: (v, n) => `${n}が ${pc(v)} でよける` }, のんびり: { s: "盾がつく", three: [.25, .55, .9], f: (v, n) => `${n}に、体力の ${pc(v)} の盾` }, はいたつ: { s: "どんぐりが増える", three: [2, 4, 6], f: (v) => `勝つと どんぐり +${v}` } };
const ORG = { D: DEFS.map((d) => [...d]), T: Object.fromEntries(Object.entries(TRAITS).map(([k, t]) => [k, { ...t }])), C: CARDS.map((c) => [c.fur, c.r, c.name, c.on, c.pose]) }, PLAN = "mimimoke_chess_plan", nameT = (k) => TRAITS[k].nm || k;
// キャラの名前（案とは別に 1 つ）: { 番号: 名前 }
const NAMES = "mimimoke_chess_names"; let NM = {}; try { NM = JSON.parse(localStorage.getItem(NAMES)) || {}; } catch {}
const setNames = () => CARDS.forEach((c, i) => (c.name = NM[i] || ORG.C[i][2])); setNames();
// キャラの服（これも案とは別）: { 番号: { on アイテム, hand 手, curve・tilt・omega 口, pose, fur } }。fur は「今のルール」だけで使い、ほかの案の色は なかま で決まる
const LOOKS = "mimimoke_chess_looks"; let LK = {}; try { LK = JSON.parse(localStorage.getItem(LOOKS)) || {}; } catch {}
const setLooks = () => CARDS.forEach((c, i) => { c.look = LK[i] || null; c.on = LK[i]?.on || ORG.C[i][3]; c.pose = LK[i]?.pose || ORG.C[i][4]; }); setLooks();
const ownFur = (i) => LK[i]?.fur ?? ORG.C[i][0];   // 「今のルール」のときの毛の色（着せ替えで変えられる）
function drawChar(W, c, g) { W.__c = c; W.__g = g; W.eval("(()=>{const o=[st.fur,st.pose],c=__c;st.fur=c.fur;st.pose=c.pose;setFur();draw(__g,{...FACES[c.face],hand:c.hand,...c.look,on:c.on,pose:c.pose},null);[st.fur,st.pose]=o;setFur()})()"); }   // W = 着せ替えアプリの窓
const usedT = () => Object.keys(TRAITS).filter((k) => DEFS.some((d) => d[2] === k));
function applyPlan(P) {
  for (const k in ORG.T) TRAITS[k] = { ...ORG.T[k] }; ORG.D.forEach((d, i) => { DEFS[i] = [...d]; CARDS[i].fur = ownFur(i); CARDS[i].r = ORG.C[i][1]; }); if (!P) return;
  P.G.forEach((g) => { const o = ORG.T[g.eff], v = (P.three ? EFF[g.eff].three : o.v).map((x) => g.eff === "はいたつ" ? Math.max(1, Math.round(x * g.pw)) : Math.min(g.eff === "きし" || g.eff === "たび" ? .75 : 9, +(x * g.pw).toFixed(3))); TRAITS[g.eff] = { nm: g.nm, at: P.three ? [2, 4, P.C.filter((c) => P.G[c[0]] === g).length === 5 ? 5 : 6] : o.at, v, t: v.map((x) => EFF[g.eff].f(x, g.nm)), col: P.own ? o.col : PAL[g.c][1] }; });
  if (P.own && TRAITS.のんびり && ORG.T.のんびり.all) { const A = ORG.T.のんびり.all; TRAITS.のんびり.all = A; TRAITS.のんびり.t = TRAITS.のんびり.t.map((t, i) => A[i] ? `${t}、ほかの味方にも 体力の ${pc(A[i])} の盾` : t); }   // インドア 4 匹は 味方みんなに盾（logic.js nbAll）
  P.C.forEach(([g, role, skill, r], i) => { DEFS[i] = [role, role === ORG.D[i][0] ? ORG.D[i][1] : role === "F" ? 1 : 3, P.G[g].eff, skill]; CARDS[i].r = r; if (!P.own) CARDS[i].fur = P.G[g].c; });
}
const mkPlan = (n, o, G, who) => ({ n, ...o, G: G.map(([nm, c, eff]) => ({ nm, c, eff, pw: (o.pw || {})[eff] || 1 })), C: CARDS.map((c, i) => [who(i, c), ORG.D[i][0], ORG.D[i][3], ORG.C[i][1]]) });
const EIGHT = [["きし", 1], ["ぐんたい", 5], ["しぜん", 7], ["ごはん", 2], ["のんびり", 0], ["はたらく", 4], ["たび", 3], ["はいたつ", 6]].map(([k, c]) => [k, c, k]), by8 = (i) => EIGHT.findIndex((g) => g[0] === ORG.D[i][2]);
const SIX = [["まもる", 5, "きし", "0 1 5 6 10 11 34"], ["はたらく", 4, "はたらく", "12 19 24 14 36 35"], ["たび", 3, "たび", "7 13 16 17 18 23"],
  ["ごはん", 2, "ごはん", "8 15 20 27 29 30"], ["のんびり", 0, "のんびり", "4 9 21 22 32 33"], ["しぜん", 1, "しぜん", "2 3 25 26 28 31"]];
// 数字はキャラの番号（名前は変わるので番号で書く）
const SEVEN = [["きし"], ["ぐんたい", "26"], ["めぐみ", "8 20 27 29 30 2 25 28"], ["のんびり"], ["はたらく", "14 35"], ["たび"], ["はいたつ"]], by7 = (i) => { const n = SEVEN.findIndex((g) => g[1]?.split(" ").includes(String(i))); return n >= 0 ? n : SEVEN.findIndex((g) => g[0] === ORG.D[i][2]); };
// 画面に出す名前（2026-12-05）。プログラムの中では、もとの ひらがなの名前で呼ぶ
const NAME7 = { きし: "騎士団", ぐんたい: "軍隊", めぐみ: "森の民", のんびり: "インドア", はたらく: "労働者", たび: "アウトドア", はいたつ: "運び屋" };
const PRESET = () => ({
  D: mkPlan("今のルール: 7パーク", { own: 1 }, SEVEN.map(([k]) => [NAME7[k], 0, k]), by7),
  A: mkPlan("案A: 6色・テーマで分ける", { three: 1, pw: { はたらく: .4, たび: .7, しぜん: 2 } }, SIX, (i, c) => SIX.findIndex((g) => g[3].split(" ").includes(String(i)))),
  B: mkPlan("案B: 6色・今の絵の色のまま", { three: 1, pw: { はたらく: .4, たび: .7, のんびり: .7, ぐんたい: .7 } }, [["グレー", 0, "のんびり"], ["しろ", 1, "きし"], ["クリーム", 2, "ごはん"], ["きつね", 3, "たび"], ["ちゃいろ", 4, "はたらく"], ["こいグレー", 5, "ぐんたい"]], (i) => ORG.C[i][0]),
  C: mkPlan("案C: 8色・今のなかまのまま", {}, EIGHT, by8),
  Z: mkPlan("前のルール: 8パーク", { own: 1 }, EIGHT, by8) });
let planNow = null; try { planNow = JSON.parse(localStorage.getItem(PLAN)); } catch {} applyPlan(planNow || PRESET().D);   // 「この案でチェスを試す」で入る
