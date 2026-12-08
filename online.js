// ともだちとあそぶ（オンライン対戦、2026-12-07 試作）。index.html の本体のあとに読む。NET.on のときだけ動き、ふだんの 1 人用には さわらない
// しくみ: Trystero（Nostr の公開リレーで相手を見つけて、あとはブラウザどうしで直接やりとり）。部屋をつくった人 = ホスト
//  - ホストだけが「本当の状態」A を持つ: 席 0〜7（0 = ホスト）、ライバルの行動、対戦の組み合わせ、♥ と順位。回戦ごとに world として全員に配る
//  - 買い物と並べ方は それぞれの画面。「たたかう！」で盤をホストへ送る。組の人がそろったら（ライバルの相手なら すぐ）、ホストがその組の fight（種と 2 つの盤）を配る
//  - 戦いは 全員が 同じ種・同じ向き（組の前の席が下）で計算するので、どの画面でも同じ結果になる。自分が組の後ろの席なら、上下を入れかえて見せる（flipB）
//  - 全部の組の fight が出たら、ホストが結果と次の回戦を作って world を送る。次の回戦へは、戦った人が全員 見終わって（done）から そろって進む
//  - 終わったら「部屋へ戻る」。部屋の顔ぶれのまま もう一度遊べる
//  - 部屋に入るときに 計算の部分の版（NETV）をくらべて、ちがえば入れない
"use strict";
const NET = (window.NET = { on: false, host: false, seat: 0, peers: {}, here: true, world: null, WS: Object.create(null), FS: Object.create(null), dc: null, wait: false, hold: false, pending: false, waitEnd: false, A: null });
const NETV = (() => { const s = [Battle, stats, traits, merge, shop, income, pairUp, smartTurn, botTurn, bestTeam, plan, rate, damage, turn, seeded, mirror].map(String).join("\n") + JSON.stringify([DEFS, TRAITS, KNOW, COST, ODDS, BR, SK, MUL, STAR, BASE, UPCOST, RHP, COPY, BENCH, PLAY.map((c) => c.id)]); let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return VER[0] + "-" + (h >>> 0).toString(36); })();
const APPID = "kemomimi-gassen/online-1", NAMEK = KEY + "_name", Lc = (s) => (s - NET.seat + 8) % 8, Gs = (i) => (i + NET.seat) % 8, esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pick = (L) => L.map((u) => ({ id: u.id, star: u.star, x: u.x, y: u.y })), SEATS = [0, 1, 2, 3, 4, 5, 6, 7], rseed = () => (Math.random() * 2 ** 31) | 0;
let room = null, act = {};

// ---- 部屋（2026-12-08: 部屋の名前ひとつで入る。ユーザー「部屋の名前 + ボタンひとつ」「まとめましたの表示はいらない」）
//  - 押した人は すぐ自分がホストになる。同じ合言葉の人は 通信の上では もう同じ部屋なので、ホストどうしが lobby で出会う
//  - ホストは「先に開いた人」（since が小さい人、同じなら peerId の小さい人）。あとから開いたホストは だまってホストをやめて 先のホストに hello を送る。その部屋の人も それぞれ 先のホストへ移る
//  - まとめるのは 合戦中でないときだけ（合戦中の部屋は そのまま。終わって部屋に戻ったときに まとまる）
//  - 部屋の画面で ホストが抜けたら、残った人が それぞれホストに戻って、また先に開いた人に まとまる
const lt = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]), hi = () => act.hello.send({ v: NETV, ver: VER[0], name: NET.myName }, { target: NET.hostPeer });
// 届いたものは 中身を消毒してから使う（HTML に使う < > & " ' ` を取る。名前は 20 文字まで。__proto__ などは捨てる）: 改造したページから送られても、ページの中で スクリプトが動かないように
const clean = (d, k = "", n = 0) => n > 12 ? null : typeof d === "string" ? (k === "name" || k === "nm" ? d.slice(0, 20) : d.slice(0, 400)).replace(/[<>&"'`]/g, "") : typeof d === "number" || typeof d === "boolean" || d === null ? d : Array.isArray(d) ? d.slice(0, 5000).map((x) => clean(x, "", n + 1)) : typeof d === "object" ? Object.fromEntries(Object.entries(d).slice(0, 200).map(([q, v]) => [clean(q, "", n + 1), v]).filter(([q]) => !/^(__proto__|constructor|prototype)$/.test(q)).map(([q, v]) => [q, clean(v, q, n + 1)])) : null;
// 中身の検査（2026-12-09 レビュー）: 改造した相手から 変な値が来ても、固まったり こけたりしないように。直せない形なら そのメッセージは捨てる（どの画面でも同じように捨てるので ずれない）
const IDS = new Set(PLAY.map((c) => c.id)), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, num = (v, a, b, z = a) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : z), arr = (v, m) => Array.isArray(v) && v.length <= m;
// けもみみの並び: 遊べる子・★1〜3・マスは 盤の自分の側（y 4〜7）か（bench なら）控え（y −1）。同じマスは 1 匹まで、max 匹まで。おかしい子は 外す
const okU = (L, max, bench) => { if (!Array.isArray(L)) return []; const seen = new Set(), out = []; for (const u of L) { if (out.length >= max) break; if (!u || !IDS.has(u.id) || !int(u.star, 1, 3)) continue; const onB = int(u.y, 4, ROWS - 1) && int(u.x, 0, COLS - 1), onBe = bench && u.y === -1 && int(u.x, 0, BENCH - 1); if (!onB && !onBe) continue; const c = u.x + "," + u.y; if (seen.has(c)) continue; seen.add(c); out.push({ id: u.id, star: u.star, x: u.x, y: u.y }); } return out; };
const okSeat = (w) => w && typeof w === "object" && typeof w.name === "string" ? { h: !!w.h, none: !!w.none, name: w.name, id: typeof w.id === "string" || typeof w.id === "number" ? w.id : "me", sk: int(w.sk, 0, 4) ? w.sk : 0, hp: num(w.hp, -999, 999), gold: num(w.gold, 0, 999) | 0, lv: int(w.lv, 3, 8) ? w.lv : 3, units: okU(w.units, BENCH + 8, true), log: arr(w.log, 400) ? w.log.map((x) => !!x) : [], out: int(w.out, 0, 99) ? w.out : 0, said: w.said ? 1 : 0 } : null;
const okWorld = (W) => { if (!W || !int(W.r, 1, 300) || !arr(W.pairs, 4) || !arr(W.seats, 8) || W.seats.length !== 8) return null; const seats = W.seats.map(okSeat); if (!seats.every(Boolean)) return null;
  const pairs = W.pairs.filter((q) => Array.isArray(q) && int(q[0], 0, 7) && int(q[1], 0, 7) && q[0] !== q[1]).map((q) => [q[0], q[1], q[2] ? 1 : 0]); if (pairs.length !== W.pairs.length) return null;
  return { r: W.r, pairs, seats, ...(W.start ? { start: 1 } : {}), ...(W.end ? { end: 1 } : {}), ...(int(W.ff, 1, 300) ? { ff: W.ff } : {}) }; };
const okFight = (F) => { if (!F || !int(F.r, 1, 300) || !int(F.k, 0, 3) || !Number.isInteger(F.seed) || !F.boards || typeof F.boards !== "object") return null; const boards = {}; for (const [s, L] of Object.entries(F.boards)) { if (!/^[0-7]$/.test(s)) return null; boards[s] = okU(L, 8, false); } return { r: F.r, k: F.k, seed: F.seed, boards }; };
const okLobby = (d) => { if (!d || typeof d.room !== "string" || typeof d.since !== "number" || !Number.isFinite(d.since) || d.since > Date.now() + 60000 || !arr(d.members, 8) || !d.members.length || !arr(d.rivals, 7)) return null;
  const members = d.members.filter((m) => m && int(m.seat, 0, 7) && typeof m.name === "string" && typeof m.pid === "string").map((m) => ({ seat: m.seat, name: m.name, pid: m.pid, here: !!m.here })), rivals = d.rivals.filter((q) => Array.isArray(q) && RIVALS[q[0]] && SK[q[1]]).map((q) => [q[0], q[1]]);
  if (members.length !== d.members.length || rivals.length !== d.rivals.length || new Set(members.map((m) => m.seat)).size !== members.length) return null; return { room: d.room, since: d.since, members, rivals, ver: String(d.ver || ""), busy: !!d.busy }; };
function beHost() { NET.lost = false; NET.host = true; NET.seat = 0; NET.hostPeer = null; NET.hs = null; NET.peers = {}; }
async function netJoin(name) {
  const { joinRoom } = await import("./trystero.js?v=0270");
  room = joinRoom({ appId: APPID, password: name, maxUsers: 8, identity: "none" }, name); NET.room = name; NET.me = (await room.getSelf()).peerId; NET.since = Date.now(); beHost();
  for (const k of ["hello", "nope", "lobby", "world", "board", "fight", "done", "dc", "here", "note"]) act[k] = room.makeAction(k);
  const on = (k, f) => act[k].onMessage((d, c) => f(clean(d), c.peerId)), fromHost = (f) => (d, pid) => pid === NET.hostPeer && !NET.lost && f(d), H = (f) => (d, pid) => NET.host && f(d, pid);
  room.onError((e) => { if (e.code === "room-full") lobbyMsg("この部屋は いっぱいです（8 人まで）"); });
  room.onPeerJoin(() => { if (NET.host) lobbyOut(); });   // 来た人に 部屋のようすを見せる（ホストどうしも ここで出会う）
  room.onPeerLeave(({ peerId }) => NET.host ? hostLeft(peerId) : peerId === NET.hostPeer && hostGone());
  // ホストのとき
  on("hello", H((d, pid) => {
    if (NET.peers[pid]) return; const send = (x) => act.nope.send(x, { target: pid });
    if (d.v !== NETV) return send({ why: "ver", ver: VER[0], v: NETV });
    if (NET.A) return send({ why: "started" });
    const used = Object.values(NET.peers).map((p) => p.seat), seat = [1, 2, 3, 4, 5, 6, 7].find((s) => !used.includes(s)); if (!seat) return send({ why: "full" });
    NET.peers[pid] = { seat, name: String(d.name || "ともだち").slice(0, 12), here: true }; lobbyOut();
  }));
  on("board", H((d, pid) => { const p = NET.peers[pid]; if (p) gotBoard(p.seat, d); }));
  on("done", H((d, pid) => { const p = NET.peers[pid]; if (p && int(d?.r, 1, 300)) hostDone(p.seat, d.r); }));
  on("here", H((d, pid) => { const p = NET.peers[pid]; if (p) { p.here = true; lobbyOut(); } }));
  // lobby はホストだけが送る。先に開いた（合戦中でない）ホストなら そちらへ移る
  on("lobby", (d0, pid) => { if (NET.lost) return; const d = okLobby(d0); if (!d) return;
    if (pid !== NET.hostPeer) {
      const mine = NET.host ? [NET.since, NET.me] : [NET.hs, NET.hostPeer];
      if (NET.host && !NET.on && !NET.A && NET.lobby && lt(mine, [d.since, pid])) return act.lobby.send(NET.lobby, { target: pid });   // あとから開いたホストから来た → こちらを知らせる（相手が合戦の画面にいて 前の知らせを 見のがしていても まとまるように）
      if (NET.on || NET.A || d.busy || (!NET.host && NET.lobby?.busy) || !lt([d.since, pid], mine)) return;
      NET.host = false; NET.peers = {}; NET.hostPeer = pid; hi();
    }
    NET.hs = d.since; NET.lobby = d; const me = d.members.find((m) => m.pid === NET.me); if (me) NET.seat = me.seat; lobbyView();
  });
  on("nope", fromHost((d) => { if (d.why !== "ver") { beHost(); return lobbyOut(); }   // 合戦が始まった・いっぱい → 自分の部屋に戻って待つ
    lobbyMsg(`版がちがうので入れません（あなた ver. ${VER[0]} / ホスト ver. ${d.ver}）。ページを再読み込みしてから、もう一度入ってください`); room.leave(); room = null; NET.lobby = null; title(); }));
  on("world", fromHost((d) => { const W = okWorld(d); if (W) gotWorld(W); })); on("fight", fromHost((d) => { const F = okFight(d); if (F) gotFight(F); })); on("dc", fromHost((d) => d && int(d.r, 0, 300) && int(d.n, 0, 8) && int(d.m, 0, 8) && gotDc({ r: d.r, n: d.n, m: d.m }))); on("note", fromHost((d) => NET.on && typeof d?.t === "string" && tell(d.t, "tap")));
}
// ---- 開始画面の「ひとりで / ともだちと」タブと 部屋（2026-12-08: ダイアログをやめて、開始画面のカードの中に出す）
//  - ともだちとタブ: 部屋に入る前は なまえ・部屋をつくる・部屋に入る。部屋の中では ライバルのカードと同じ形で 8 人（人が先、残りの席はライバル）
//  - ライバルは M の先頭から（8 − 人の数）人。ホストはライバルを押して強さを変えられる（開始画面の「ひとりで」と同じ M なので 保存もいっしょ）
let MODE = 0, JOIN = "";   // MODE 1 = ともだちとタブ
// 部屋コード（2026-12-09 ユーザー「部屋を作ると部屋コード、入る人はコードを入力」: 当てられない長さを強制する。コードは 中継の暗号の鍵も兼ねる）
//  - 読みまちがえやすい 0 O 1 I L をのぞいた 31 文字 × 8 文字（約 40 ビット）、4 文字ずつ区切る（例 K7MP-3XWR）
//  - 入れたものは 全角・小文字・区切りのちがい・リンクごと貼りつけ でも読む。8 文字にならなければ 入らない
const CA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", newCode = () => { let c = ""; while (c.length < 8) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) c += CA[b % 31]; } return c.slice(0, 4) + "-" + c.slice(4); };
const readCode = (t) => { t = String(t || "").normalize("NFKC"); const q = t.match(/[?&]room=([^&#\s]+)/); if (q) try { t = decodeURIComponent(q[1]); } catch { t = q[1]; } const c = t.toUpperCase().replace(/[^A-Z0-9]/g, ""); return c.length === 8 && [...c].every((x) => CA.includes(x)) ? c.slice(0, 4) + "-" + c.slice(4) : null; };
let NEWC = newCode();   // つくるときの コード（吹き出しに 先に出す）
const CSS = `.chat{margin:8px auto 0;width:min(100%,400px);display:flex;flex-direction:column;gap:2px}.chat>div{display:flex;align-items:flex-end;gap:10px}.chat .cr{justify-content:flex-end}.chat .av{width:38px;height:38px}.chat b{position:relative;background:var(--soft);border-radius:16px;padding:5px 13px;font-size:13.5px;line-height:1.4;overflow-wrap:anywhere;margin-bottom:3px}.chat i{font-style:normal;color:var(--go)}.chat b:after{content:"";position:absolute;bottom:8px;width:10px;height:10px;background:var(--soft);transform:rotate(45deg)}.chat .cl b:after{left:-5px}.chat .cr b:after{right:-5px}#ti section.card{width:100%}#rv{justify-content:center}#ti section.card{margin-top:38px;border-top-left-radius:0}#mode{position:absolute;bottom:100%;left:0;margin:0;gap:4px;justify-content:flex-start}#mode button,#mode button:hover,#mode button:active{border:0;box-shadow:none;transform:none;border-radius:14px 14px 0 0;padding:9px 22px 7px;font-size:15px;background:rgba(255,253,248,.5);color:var(--sub)}#mode button[aria-pressed=true]{background:var(--paper);color:var(--ink)}#mode button:disabled{opacity:.55;cursor:default}#rtab{position:absolute;bottom:100%;left:0;max-width:100%;display:flex;align-items:center;gap:6px;background:var(--paper);border-radius:14px 14px 0 0;padding:9px 22px 7px;font-size:15px;white-space:nowrap}body.on8 #ti section.card{margin-top:0;border-top-left-radius:18px}#ncr .rn{flex-basis:100%;display:flex;justify-content:center;align-items:baseline;gap:10px;margin-bottom:2px}#ncr .rn small{font-size:12px;color:var(--sub);font-weight:700}#ncr .rn b{font-size:clamp(22px,4vw,30px);letter-spacing:.04em;line-height:1.25;overflow-wrap:anywhere}#ncr button{white-space:nowrap}#ncr span{font-size:13px;color:var(--sub);font-weight:700}#rtab span{color:var(--sub);font-weight:700}#rtab b{overflow:hidden;text-overflow:ellipsis;margin-right:4px;letter-spacing:.02em}#rtab button{padding:2px 10px;font-size:12px;border-width:1.5px;border-radius:10px;box-shadow:0 2px 0 var(--ink)}#onl>.nm{margin-top:4px}#mode small{font-size:10.5px;margin-left:5px;color:#8a7d6b;font-weight:500}#onl{margin:2px 0 8px}#onl .nb{display:grid;gap:10px;max-width:440px;margin:4px auto 6px;text-align:left}.nb label{display:grid;grid-template-columns:7.5em 1fr;gap:8px;align-items:center;font-weight:700}.nb input{font:inherit;padding:8px 10px;border:2px solid #3a3128;border-radius:10px;flex:1;min-width:0}.nr{display:flex;gap:8px}.nr button{white-space:nowrap}.main2{background:#f78a3c;color:#fff;font-weight:700}.nm{font-size:13px;color:#7a6d5e;margin:0}.nh{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin-bottom:12px}.nh b{font-size:19px;letter-spacing:.03em}.nh button{padding:5px 12px;font-size:13px}#onl>.nm{margin-top:10px}.rv.hm{cursor:default}.rv.hm:active{transform:none}.rv.me{background:#e6f3fb}.rv.away{opacity:.55}.tag.hm{background:#cfe6f5}.rv.na{cursor:default}body.on8 #rv .rv:nth-child(5){grid-column:span 2}@media(min-width:981px){body.on8 #rv{grid-template-columns:repeat(8,minmax(0,112px))}body.on8 #rv .rv:nth-child(5){grid-column:auto}}@media(max-height:500px){body.on8 #rv{grid-template-columns:repeat(8,minmax(0,1fr))}body.on8 #rv .rv:nth-child(5){grid-column:auto}}#net{display:none}body.net #cont{display:none}.nb #nmsg:empty{display:none}#onl #nmsg{text-align:center;margin-top:8px}#onl #nmsg:empty{display:none}#onl .nb{max-width:none;justify-content:center}#onl .nb label{grid-template-columns:auto calc(12em + 26px)}.np{display:grid;grid-template-columns:1fr 1fr;gap:14px;max-width:640px;margin:14px auto 0}.np section{display:flex;flex-direction:column;align-items:stretch;gap:10px;background:var(--soft);border-radius:16px;padding:14px 16px}.np .say{display:flex;align-items:flex-end;gap:10px}.np .main{margin-top:auto}.np .say.r{justify-content:flex-end}.np .av{width:40px;height:40px;flex:none}.np .say b{position:relative;background:var(--paper);border-radius:14px;padding:6px 13px;font-size:13.5px;line-height:1.45;margin-bottom:3px}.np .say b:after{content:"";position:absolute;bottom:9px;width:10px;height:10px;background:var(--paper);transform:rotate(45deg)}.np .say:not(.r) b:after{left:-5px}.np .say.r b:after{right:-5px}.np i{font-style:normal;color:var(--go);letter-spacing:.03em}.np input{font:inherit;font-weight:700;letter-spacing:.04em;text-align:center;padding:8px 10px;border:2px solid #3a3128;border-radius:10px;min-width:0;background:#fff}.np input::placeholder{font-weight:500;letter-spacing:0}.np .main{font-size:18px;padding:9px 16px;color:#fff}.np .main:disabled{opacity:.5}@media(max-width:600px){.np{grid-template-columns:1fr}}#onl .nt{font-size:12px;line-height:1.6;color:var(--sub);text-align:center;margin:16px auto 0;max-width:640px}`;
let MO = null;   // 部屋のライバル（顔ぶれは 開始画面の M、強さは みんな ふつうから。ホストが押して変える。ひとりでの M には さわらない）
const rivalsOf = (n) => (MO = MO || M.map((m) => ({ k: m.k, sk: 2 }))).slice(0, Math.max(0, 8 - n)).map((m) => [m.k, m.sk]);
const lobbyMsg = (t) => { const m = $("nmsg"); if (m) m.textContent = t; };
function lobbyOpen(join) { MODE = 1; if (join) JOIN = join; title(); if (join && !room) { $("nrn").value = join; $("njn").focus(); } }
function lobbyShow() { MODE = 1; title(); }   // 合戦のあと「部屋へ戻る」で
function lobbyView() { if (!NET.on && !$("ti").hidden && MODE === 1) title(); }
function lobbyOut() {   // ホスト: 部屋のようすを全員に送って、自分の画面も描く
  const members = [{ seat: 0, name: NET.myName, pid: NET.me, here: NET.here }, ...Object.entries(NET.peers).map(([pid, p]) => ({ seat: p.seat, name: p.name, pid, here: p.here }))].sort((a, b) => a.seat - b.seat);
  NET.lobby = { room: NET.room, since: NET.since, members, rivals: rivalsOf(members.length), ver: VER[0], busy: !!NET.A }; act.lobby?.send(NET.lobby); lobbyView();
}
const title0 = title;
title = function () { title1(); fitCard(); };
let CH = 0; addEventListener("resize", () => { CH = 0; if (!$("ti").hidden) fitCard(); });
function fitCard() {   // タブを切りかえても 高さが変わらないように（それまでの いちばん高い形にそろえる。幅は CSS で固定）
  const c = $("lvs").parentElement; c.style.minHeight = ""; const h = c.offsetHeight; if (!h) return; CH = Math.max(CH, h); c.style.minHeight = CH + "px";
}
new MutationObserver(() => { if (!document.body.classList.contains("load") && !$("ti").hidden) fitCard(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });   // 読みこみ中は カードが出ていないので、出たときに はかる
function title1() {
  title0(); const card = $("lvs").parentElement; let nav = $("mode");
  if (!nav) {
    nav = document.createElement("nav"); nav.id = "mode"; nav.className = "tabs"; nav.innerHTML = `<button data-m="0">ひとりで</button><button data-m="1">ともだちと<small>試作</small></button>`; card.prepend(nav);
    nav.querySelectorAll("button").forEach((b) => (b.onclick = () => { if (MODE !== +b.dataset.m) { MODE = +b.dataset.m; title(); } }));
    const o = document.createElement("div"); o.id = "onl"; $("rv").after(o);
    const t = document.createElement("div"); t.id = "rtab"; t.hidden = true; nav.after(t);   // 部屋に入ったら タブのかわりに「部屋: 名前」
    const lv = document.createElement("button"); lv.id = "nlv"; lv.textContent = "部屋から出る"; lv.hidden = true; lv.onclick = () => netLeave(); $("sb").append(lv);
  }
  nav.querySelectorAll("button").forEach((b) => { b.setAttribute("aria-pressed", +b.dataset.m === MODE); b.disabled = !!room && +b.dataset.m === 0; b.title = b.disabled ? "部屋から出ると えらべます" : ""; });
  const net = MODE === 1, L = room && NET.lobby, o = $("onl"), st = $("start");
  nav.hidden = !!(net && L); $("rtab").hidden = true; if ($("ncr")) $("ncr").hidden = !(net && L); $("nlv").hidden = !(net && L);
  card.querySelector("h2").hidden = card.querySelector(":scope>small").hidden = net; o.hidden = !net; document.body.classList.toggle("on8", !!(net && L));
  if (!net) { $("lvs").hidden = $("rv").hidden = st.hidden = st.disabled = false; o.dataset.s = ""; return; }
  $("cont").hidden = true;
  if (!L) {   // 部屋に入る前（つないでいる間も）
    $("lvs").hidden = $("rv").hidden = true; st.hidden = true; st.disabled = !!room; ["nmk", "njn"].forEach((k) => $(k) && ($(k).disabled = !!room || !!NET.joining)); if (o.dataset.s === "pre") return; o.dataset.s = "pre";
    NET.myName = NET.myName || localStorage.getItem(NAMEK) || "";
    o.innerHTML = `<div class="nb"><label>あなたのなまえ <input id="nn" maxlength="12" value="${esc(NET.myName)}"></label></div>
      <div class="np">
        <section><div class="say"><span class="av" style="--a:#f7cd55"><img alt="" src="img/a4.webp"></span><b>部屋をつくって<br>ともだちを誘おう！</b></div><button class="main" id="nmk">部屋をつくる</button></section>
        <section><div class="say r"><b>コードをもらったら<br>ここに入れて入ろう！</b><span class="av" style="--a:#c3a3ec"><img alt="" src="img/a2.webp"></span></div><input id="nrn" maxlength="300" autocomplete="off" spellcheck="false" aria-label="部屋コード" placeholder="部屋コード（例 K7MP-3XWR）" value="${esc(JOIN)}"><button class="main" id="njn">部屋に入る</button></section>
      </div>
      <p class="nm" id="nmsg"></p>
      <p class="nt">部屋コードは、いっしょに遊ぶ人にだけ送ってください。同じ部屋の人とは P2P（直接）でつながります。<br>回線によっては、つながらないことがあります。</p>`;
    // 2026-12-09 ユーザー「なまえの下を 2 つ横に分けて、左に 部屋をつくる、右に 部屋に入る」。吹き出しは それぞれの側に 1 つずつ
    $("nmk").onclick = () => NET.mk(false); $("njn").onclick = () => NET.mk(true);
    $("nrn").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) NET.mk(true); });
    const nm = () => { const v = $("nn").value.trim().slice(0, 12); if (!v) { $("nn").focus(); lobbyMsg("なまえを入れてください"); return null; } try { localStorage.setItem(NAMEK, v); } catch {} return (NET.myName = v); };
    NET.mk = async (join = !!$("nrn").value.trim()) => { if (room || NET.joining || !nm()) return; const v = $("nrn").value.trim(); if (join && !v) { $("nrn").focus(); lobbyMsg("もらった部屋コードを入れてください"); return; } const r = join ? readCode(v) : NEWC; if (!r) { $("nrn").focus(); lobbyMsg("部屋コードは 8 文字です（例 K7MP-3XWR）。もらったコードを そのまま入れてください"); return; } lobbyMsg("つないでいます…"); NET.joining = true; title();   // 連打しても 1 回だけ（2026-12-09 Codex のレビュー）
      try { await netJoin(r); lobbyOut(); } catch (e) { console.error(e); try { room?.leave(); } catch {} room = null; NET.room = null; lobbyMsg("つなげませんでした。少し待ってから、もう一度ためしてください"); } finally { NET.joining = false; title(); } };
    return;
  }
  if (NET.host && !L.busy && JSON.stringify(L.rivals) !== JSON.stringify(rivalsOf(L.members.length))) return lobbyOut();   // 強さを変えた → みんなへ
  o.dataset.s = "in"; $("lvs").hidden = true; $("rv").hidden = false; st.hidden = false;
  const n = L.members.length, url = location.origin + location.pathname + "?room=" + encodeURIComponent(L.room), away = L.members.filter((m) => !m.here), can = n >= 2 && !away.length && !L.busy;
  $("rv").innerHTML = L.members.map((m) => { const me = m.pid === NET.me; return `<button class="rv hm${me ? " me" : ""}${m.here ? "" : " away"}" tabindex="-1" title="${m.here ? "" : "まだ合戦の画面にいます"}">${ava("me")}<b>${esc(m.name)}</b><em class="tag hm">${!m.here ? "合戦中" : me ? "あなた" : m.seat === 0 ? "ホスト" : "ともだち"}</em></button>`; }).join("")
    + L.rivals.map(([k, sk], i) => `<button class="rv${NET.host && !L.busy ? "" : " na"}" data-i="${i}" title="${SK[sk].t}"${NET.host ? "" : ' tabindex="-1"'}>${ava(RIVALS[k][0])}<b>${RIVALS[k][1]}</b>${tag(sk)}</button>`).join("");
  if (NET.host && !L.busy) $("rv").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { const m = MO[+b.dataset.i]; m.sk = m.sk % 4 + 1; title(); $("rv").querySelector(`[data-i="${b.dataset.i}"]`)?.focus(); }));
  o.innerHTML = `<p class="nm" id="nmsg">${L.busy ? "まだ合戦が続いています。終わったら始められます" : NET.host ? (n < 2 ? "ともだちが入るのを待っています…　部屋コードかリンクを送ってください" : away.length ? `${away.map((m) => esc(m.name)).join("、")} が部屋に戻るのを待っています…` : `人 ${n} 人 + ライバル ${8 - n} 人。ライバルを押すと 強さを変えられます`) : "ホストが始めるのを待っています…"}</p>`;
  const cp = (b, t) => navigator.clipboard?.writeText(t).then(() => { const v = b.textContent; b.style.width = b.offsetWidth + "px"; b.textContent = "コピーしました"; setTimeout(() => (b.textContent = v), 1400); });
  $("rtab").innerHTML = `<span>部屋:</span><b>${esc(L.room)}</b>`;
  let cr = $("ncr"); if (!cr) { cr = document.createElement("div"); cr.id = "ncr"; cr.className = "nh"; $("lvs").before(cr); }   // 難易度の上に「ともだちに送る」
  cr.hidden = false; cr.innerHTML = `<div class="rn"><small>部屋コード</small><b>${esc(L.room)}</b></div><span>ともだちに送る</span><button id="ncp">部屋コードをコピー</button><button id="ncu" title="開くとすぐ入れるリンク">リンクをコピー</button>`;
  $("ncp").onclick = () => cp($("ncp"), L.room); $("ncu").onclick = () => cp($("ncu"), url);
  st.textContent = NET.host ? (L.busy ? "合戦が続いています" : "この 8 人で始める") : "ホストを待っています"; st.disabled = !NET.host || !can;
};
{ const s0 = $("start").onclick; $("start").onclick = (e) => { if (MODE !== 1) return s0(e); if ($("start").disabled) return; if (!room) NET.mk(); else if (NET.host && NET.lobby) hostStart(); }; }
// ---- ホスト: 始める・盤を集める・組ごとに戦いを配る・結果と次の回戦を作る
const isH = (A, s) => s === 0 || !!pl(A, s).human, aliveHumans = (A) => SEATS.filter((s) => !pl(A, s).out && isH(A, s));
function hostStart() {
  const L = NET.lobby, rnd = Math.random, T = Object.keys(TRAITS).filter((k) => DEFS.some((d) => d[2] === k)), A = { r: 1, hp: RHP, gold: 5, lv: 3, units: [], shop: [], log: [], out: 0, won: 0, P: [null], name: NET.myName };
  for (let s = 1; s < 8; s++) { const m = L.members.find((x) => x.seat === s); A.P[s] = m ? { human: 1, name: m.name, id: "me", hp: RHP, gold: 5, lv: 3, units: [], log: [], out: 0 } : null; }
  L.rivals.forEach(([k, sk]) => { const s = A.P.findIndex((x, i) => i && !x); if (s > 0) A.P[s] = { sk, early: rnd() < .5, id: RIVALS[k][0], name: RIVALS[k][1], k: likeK(k) || k, k2: T[rnd() * T.length | 0], roll: 2 + (rnd() * 3 | 0), side: rnd() < .5, hp: RHP, gold: 5, lv: 3, units: [], log: [], out: 0 }; });   // rank.js の newRank と同じ作り方
  for (let s = 1; s < 8; s++) if (!A.P[s]) A.P[s] = { none: 1, name: "", id: "me", hp: 0, gold: 0, lv: 3, units: [], log: [], out: 99, said: 1 };   // 空いた席（8 人より少ないとき）
  pairUp(A); for (let s = 1; s < 8; s++) { const p = A.P[s]; if (!p.human && !p.none) turn(A, s, rnd); }
  Object.values(NET.peers).forEach((p) => (p.here = false)); NET.here = false;
  NET.doneR = undefined; NET.doneNeed = null; NET.done = {}; NET.A = A; const W = pack(A, { start: 1 }); act.world.send(W); gotWorld(W); roundStart(A);
}
function pack(A, x = {}) {
  return { r: A.r, pairs: A.pairs.map((q) => q.slice(0, 3)), seats: SEATS.map((s) => { const p = pl(A, s); return { h: isH(A, s), none: !!p.none, name: s ? p.name : A.name, id: s ? p.id : "me", sk: p.sk || 0, hp: p.hp, gold: p.gold, lv: p.lv, units: pick(p.units), log: p.log, out: p.out, said: p.said || 0 }; }), ...x };
}
function roundStart(A) { NET.ready = {}; NET.F = {}; NET.need = aliveHumans(A); issue(); }
const bdOf = (A, s) => (isH(A, s) && NET.ready[s] ? NET.ready[s].units : pick(onBoard(pl(A, s))));
function issue() {   // 組の人がそろった組から、戦いを配る。ライバルどうしの組は すぐ
  const A = NET.A; if (!A || NET.F.done) return;
  A.pairs.forEach(([a, b], k) => { if (NET.F[k] || ![a, b].every((s) => !isH(A, s) || NET.ready[s])) return; const F = (NET.F[k] = { r: A.r, k, seed: rseed(), boards: { [a]: bdOf(A, a), [b]: bdOf(A, b) } }); act.fight.send(F); try { gotFight(F); } catch (e) { console.error(e); } });   // 自分の画面でこけても、配るのは止めない
  if (A.pairs.every((_, k) => NET.F[k])) resolve();
}
function gotBoard(seat, d) {   // 入る人の盤は 確かめてから使う（出せる数 3〜8、盤の自分の側だけ、遊べる子・★1〜3）
  const A = NET.A; if (!A || !d || d.r !== A.r || pl(A, seat).out || NET.ready[seat]) return; const lv = int(d.lv, 3, 8) ? d.lv : 3, units = okU(d.units, lv, false); if (!units.length) return;
  NET.ready[seat] = { r: d.r, units, lv, gold: num(d.gold, 0, 999) | 0 }; const p = pl(A, seat); p.units = pick(units); p.lv = lv; p.gold = NET.ready[seat].gold; issue();
}
function resolve() {   // 全部の組が出た: 結果を入れて、次の回戦（ライバルの行動・組み合わせ）を作って配る
  const A = NET.A; NET.F.done = 1; applyR(A, fightAll(NET.F, A.pairs, A.r), (s) => pl(A, s), -1, true);
  NET.doneR = A.r; NET.doneNeed = NET.need.filter((s) => s === 0 || pl(A, s).human); NET.done = {}; for (const k in NET.pd || {}) if (NET.pd[k] === A.r) NET.done[k] = 1; NET.pd = {}; advance(A);
  let ff = 0; while (alive8(A).length > 1 && !aliveHumans(A).length) { ff++; const FS = {}; A.pairs.forEach(([a, b], k) => (FS[k] = { r: A.r, k, seed: rseed(), boards: { [a]: bdOf(A, a), [b]: bdOf(A, b) } })); applyR(A, fightAll(FS, A.pairs, A.r), (s) => pl(A, s), -1, true); advance(A); }   // 人が全員 脱落したら、ライバルだけで最後まで
  const end = alive8(A).length < 2, W = pack(A, { ...(end ? { end: 1 } : {}), ...(ff ? { ff } : {}) }); act.world.send(W); try { gotWorld(W); } catch (e) { console.error(e); } sendDc();
  if (end) { A.ended = 1; if (NET.here) { NET.A = null; lobbyOut(); } } else roundStart(A);
}
function advance(A) {   // rank.js の nextRound と同じ（人の席は 動かさない）
  if (alive8(A).length < 2) return; for (let s = 1; s < 8; s++) { const p = A.P[s]; if (!p.human && !p.none && p.due) { p.gold += p.due; p.due = 0; } }
  A.r++; pairUp(A); for (let s = 1; s < 8; s++) { const p = A.P[s]; if (!p.human && !p.none && !p.out) turn(A, s, Math.random); }
}
function hostDone(seat, r) { if (NET.A && r === NET.A.r && r !== NET.doneR) { (NET.pd = NET.pd || {})[seat] = r; return; }   // 結果を数える前に 見終わった（ホスト自身は ここに来ることがある）
  if (r !== NET.doneR || !NET.doneNeed?.includes(seat) || NET.done[seat]) return; NET.done[seat] = 1; sendDc(); }
function sendDc() { if (NET.doneR === undefined) return; const d = { r: NET.doneR, n: NET.doneNeed.filter((s) => NET.done[s]).length, m: NET.doneNeed.length }; act.dc.send(d); try { gotDc(d); } catch (e) { console.error(e); } }
function hostLeft(pid) {
  const p = NET.peers[pid]; if (!p) return; delete NET.peers[pid]; const A = NET.A;
  if (!A || A.ended) return lobbyOut();
  const q = A.P[p.seat], ks = Object.keys(TRAITS).filter((k) => DEFS.some((d) => d[2] === k));   // 遊んでいる途中で抜けた人は、ライバル（ふつう）が引きつぐ
  Object.assign(q, { human: 0, name: q.name + "（代わり）", sk: 2, k: ks[Math.random() * ks.length | 0], k2: ks[Math.random() * ks.length | 0], roll: 3, side: Math.random() < .5, early: false });
  const t = `${p.name} が抜けました。ライバルが代わりに戦います`; act.note.send({ t }); if (NET.on) tell(t, "tap");
  NET.need = NET.need.filter((s) => s !== p.seat); if (NET.doneNeed) NET.doneNeed = NET.doneNeed.filter((s) => s !== p.seat); sendDc(); issue(); lobbyOut();
}
function hostGone() { if (!NET.on) { beHost(); return lobbyOut(); }   // 部屋の画面なら 自分がホストに戻る（ほかの人と また まとまる）
  // 回線だけ切れて あとで戻ったとき、ホストからの続きを受け取って 合戦の画面に戻ってしまわないように lost（2026-12-08 test_onnet で見つけた）
  NET.WE = null; NET.lost = true; const off = navigator.onLine === false;
  over(off ? "回線が切れました" : "ホストが抜けました", off ? "インターネットにつながらなくなったので、この合戦は ここで終わりです。つながったら 部屋に戻れます。" : "ホストがいなくなったので、この合戦は ここで終わりです。部屋に戻ると、残った人で また遊べます。", "部屋へ戻る", () => { beHost(); netBack(); }); }   // 部屋に戻ると 残った人の中で 先に入った人が ホストになって まとまる
// ---- みんな: world（回戦のはじめの形）・fight（組の戦い）・dc（見終わった人の数）を受け取る
const fights = () => NET.FS[NET.world.r] || {}, allF = () => NET.world.pairs.every((_, k) => fights()[k]), part = () => NET.world.seats[NET.seat].out === 0;   // part = この回戦に出ている（はじめに生きていた）
const allDone = () => !!NET.dc && (NET.dc.r > NET.world.r || (NET.dc.r === NET.world.r && NET.dc.n >= NET.dc.m));   // 先の回戦の数が来ていたら、この回戦は みんな見終わっている
function gotWorld(W) {
  if (W.start) {
    NET.on = true; NET.WS = Object.create(null); NET.FS = Object.create(null); NET.dc = null; NET.wait = NET.hold = NET.pending = NET.waitEnd = false; NET.mis = NET.chk = 0; NET.sent = {}; NET.WE = null; NET.seen = NET.asR = 0; NET.early = 0; NET.calc = 0;   /* 前の合戦の「見終わった」を持ちこさない */ $("dlg").open && $("dlg").close(); $("ov").classList.remove("on"); $("bar").hidden = true;
    S = { r: 1, hp: RHP, gold: 5, lv: 3, units: [], shop: shop(3, Math.random), log: [], out: 0, won: 0, P: [] }; B = null; busy = false; applyW(W); document.body.classList.add("net"); untitle(); return;
  }
  if (!NET.on) return; if (W.end) NET.WE = W; if (!(W.end && NET.WS[W.r])) NET.WS[W.r] = W;   // 決着の world は 最後の回戦と同じ番号。観戦が遅れている人が まだ見ていない回戦の形を 上書きしない
  if (NET.waitEnd && W.end) { NET.waitEnd = false; $("ov").classList.remove("on"); applyW(W); return ending(); }
  netAgain();
}
function gotFight(F) { (NET.FS[F.r] = NET.FS[F.r] || {})[F.k] = F; if (NET.on && NET.world && F.r === NET.world.r) onFight(F); }
function gotDc(d) { if (!NET.dc || d.r >= NET.dc.r) NET.dc = d; if (NET.on) { if (NET.hold) return finish8(); netAgain(); ui(); } }
function onFight(F) {
  for (const s in F.boards) { if (!/^[0-7]$/.test(s)) continue; const i = Lc(+s), p = pl(S, i); if (i && p.human) p.units = F.boards[s].map((u) => ({ ...u })); }   // ほかの人の盤も、ここで見えるようになる
  const k = S.pairs.findIndex((q) => q[0] === 0);
  if (F.k === k && NET.wait && !S.out) { NET.wait = false; B = mkBattle(k); snd("start"); busy = true; done = false; acc = 0; fx = []; sel = null; look = null; }
  if (NET.hold && allF()) finish8(); else ui();
}
function netAgain() { if (NET.pending) { nextRound(S); if (!NET.pending) clear8(); } }   // 次の回戦を待っていたら、そろったところで進む
function applyW(W) {
  if (S.P && S.P.length === 8 && W.r > 1 && !W.ff && NET.calc === (W.end ? W.r : W.r - 1)) { NET.chk = (NET.chk || 0) + 1; for (let i = 0; i < 8; i++) { const p = pl(S, i), w = W.seats[Gs(i)]; if (!w.none && (p.hp !== w.hp || !!p.out !== !!w.out)) { NET.mis = (NET.mis || 0) + 1; console.warn("ずれ", W.r, w.name, p.hp, w.hp, p.out, w.out); } } }   // 自分の画面で計算した結果と、ホストの結果をくらべる
  const me = W.seats[NET.seat]; S.r = W.r; S.hp = me.hp; S.out = me.out; S.log = [...me.log]; S.won = S.log.filter(Boolean).length; S.name = me.name;
  S.P = [null]; for (let i = 1; i < 8; i++) { const w = W.seats[Gs(i)]; S.P[i] = { ...w, human: w.h ? 1 : 0, sk: w.h ? 0 : w.sk, units: w.units.map((u) => ({ ...u })), log: [...w.log] }; }
  S.pairs = W.pairs.map(([a, b, g]) => { const x = Lc(a), y = Lc(b); return y === 0 && !g ? [0, x, 0, 1] : [x, y, g, 0]; }); const m = S.pairs.find((q) => q[0] === 0); S.next = m ? m[1] : null; S.ghost = m ? m[2] : 0; if (!S.pairs[S.watch || 0]) S.watch = 0; NET.world = W;
  Object.values(NET.FS[W.r] || {}).forEach(onFight);
}
// 組 k の戦い。前の席が side 0（ホストと同じ計算）。自分の画面で上下が逆の組なら、見るときだけ入れかえる
function mkBattle(k) { const [a, b] = NET.world.pairs[k], F = fights()[k], q = new Battle((F.boards[a] || []).map((u) => ({ ...u })), mirror(F.boards[b] || []), seeded(F.seed)); return S.pairs[k][3] ? flipB(q) : q; }
function flipB(q) {
  const f = () => q.u.forEach((u) => { u.x = COLS - 1 - u.x; u.y = ROWS - 1 - u.y; u.px = COLS - 1 - u.px; u.py = ROWS - 1 - u.py; u.side = 1 - u.side; });
  f(); const st = q.step.bind(q); q.step = (dt) => { f(); st(dt); f(); if (q.over !== null && !q.fl) { q.fl = 1; q.over = 1 - q.over; } }; q.T = [q.T[1], q.T[0]]; return q;
}
function fightAll(FS, pairs, r) {   // 全部の組を、配られた種で計算する（rank.js の endRound と同じ数え方）
  return pairs.map(([a, b, g], k) => { const F = FS[k], q = new Battle((F.boards[a] || []).map((u) => ({ ...u })), mirror(F.boards[b] || []), seeded(F.seed)); while (q.over === null && q.t < 120) q.step(); const w = q.over === 0 ? 0 : 1; return { a, b, g, w, d: damage(r, q.alive(w).length), bonus: [tv(q.T[0], "はいたつ"), tv(q.T[1], "はいたつ")] }; });
}
function applyR(X, R, P, meSeat, host) {   // 席の番号で結果を入れる。順位の同点は 席の番号の順（どの画面でも同じになるように）
  const seats = SEATS.filter((s) => !P(s).out);
  for (const { a, b, g, w, d, bonus } of R) [a, b].forEach((s, side) => { if (side && g) return; const p = P(s), win = w === side; p.log.push(win); if (!win) p.hp -= d; if (s === meSeat) { if (win) X.won++; p.gain = p.due = income(p.gold, win) + (win ? bonus[side] : 0); } else if (host && s && !p.human) p.gain = p.due = income(p.gold, win) + (win ? bonus[side] : 0); if (host) { X.last = X.last || {}; X.last[s] = side ? a : b; } });
  seats.filter((s) => P(s).hp <= 0).sort((x, y) => P(x).hp - P(y).hp || x - y).forEach((s, n) => { P(s).out = seats.length - n; P(s).hp = 0; });
  const L = seats.filter((s) => !P(s).out); if (L.length === 1) P(L[0]).out = 1;
}
// ---- 本体の関数を、オンラインのときだけ置きかえる
const endRound0 = endRound, nextRound0 = nextRound, skip0 = skip, finish0 = finish8, over0 = over, buy0 = buy;
endRound = function (X, Bt, rnd, me) {
  if (!NET.on) return endRound0(X, Bt, rnd, me);
  const R = fightAll(fights(), NET.world.pairs, NET.world.r); applyR(S, R, (s) => pl(S, Lc(s)), NET.seat, false); NET.calc = NET.world.r;   // 照合は 自分の画面で計算した回だけ
  return R.map(({ a, b, g, w, d, bonus }) => { const x = Lc(a), y = Lc(b); return y === 0 && !g ? { a: 0, b: x, g: 0, w: 1 - w, d, bonus: [bonus[1], bonus[0]] } : { a: x, b: y, g, w, d, bonus }; });
};
finish8 = function () {   // ホストが抜けたあと（lost）は 何もしない: 「部屋へ戻る」を 待機の画面で上書きしないように（2026-12-09 Codex のレビュー）
  if (NET.lost) return;
  // 自分の戦いを見終わった → 見終わったことをホストへ。全員が見終わるまで、自分の勝ち負けだけ見せて待つ（まわりの結果を先に知らないように）
  if (!NET.on) return finish0(); const r = NET.world.r;
  if (part() && !NET.sent?.[r]) { NET.sent = { [r]: 1 }; NET.host ? hostDone(0, r) : act.done.send({ r }, { target: NET.hostPeer }); }
  if (!allF() || !allDone()) { if (!NET.hold) { NET.hold = true; mine(); } holdLab(); return ui(); }
  NET.hold = false; $("ov").classList.remove("on");   /* 先に出した勝ち負けを閉じる（最後の試合は 下の帯に出るので）*/ const s0 = SND.play; if (NET.early === r) SND.play = (k, o) => k !== "win" && k !== "lose" && s0.call(SND, k, o); try { finish0(); } finally { SND.play = s0; }
};
function holdLab() {   // 待っているあいだのボタンに、見終わった人の数
  const m = $("ov").classList.contains("on") && $("ov").querySelector(".main"); if (!m || !m.disabled) return; const d = NET.dc?.r === NET.world.r ? NET.dc : null;
  m.textContent = `ほかの人を待っています${d ? `（${d.n} / ${d.m} 人 見終わった）` : ""}`; const c = $("hcnt"); if (c) c.textContent = d ? `（${d.n} / ${d.m} 人 見終わった）` : "";
}
function mine() {   // ほかの組がまだのあいだ、自分の勝ち負けだけ先に出す（♥ や どんぐりは 全部そろってから）
  if (spec()) {   // 観戦中: ボタンは出さず、待っていることだけ（ユーザー「速く見終わったとき 何も出なくて バグかと思った」）
    over0("見終わるのを待っています", `ほかの人が見終わったら、つぎへ進みます。<br><small id="hcnt"></small>`, "ほかの人を待っています", () => {}); const m = $("ov").querySelector(".main"); m.disabled = true; m.style.display = "none"; return;
  }
  if (!B || B.over === null) return; const w = B.over === 0, d = damage(S.r, B.alive(B.over).length); snd(w ? "win" : "lose"); NET.early = S.r;
  over0(w ? "かち！" : "まけ…", `${w ? `${nameOf(S.next)} に ${S.ghost ? "（かげなので 0）" : d} ダメージ` : `♥ −${d}`}<br><small>みんなが見終わったら、結果が出ます</small>`, "ほかの人を待っています", () => {}); $("ov").querySelector(".main").disabled = true;
}
nextRound = function (X, rnd) {   // 「つぎへ」: 次の world が来ていて、戦った人が全員 見終わっていたら進む
  if (!NET.on) return nextRound0(X, rnd); if (NET.lost) return;
  if (S.due) { S.gold += S.due; S.due = 0; } const W = NET.WS[NET.world.r + 1]; NET.wait = false;
  if ((!W || W === NET.WE) && NET.WE?.ff && NET.WE.r > NET.world.r) { NET.pending = false; const E = NET.WE; setTimeout(() => { if (NET.on && !NET.waitEnd) { applyW(E); ending(); uncut(); } }, 50); return; }   // 人が全員 脱落して、ライバルだけで最後まで計算された: 途中の回戦は来ないので 結果へ
  if (!W || (part() && !allDone())) { NET.pending = true; return; }
  NET.pending = false; applyW(W); if (!S.lock) S.shop = shop(S.lv, Math.random, S.units); S.lock = false;
};
skip = function () { if (!NET.on) return skip0(); const E = NET.WE; if (E) { applyW(E); return ending(); } NET.waitEnd = true; over("のこりの戦いを待っています", "ほかの人の合戦が終わると、順位が出ます。", "タイトルへ戻る", netBack); };
over = function (h, p, b, f, more = []) {
  if (NET.on) { const R = (t) => (t === "タイトルへ戻る" ? "部屋へ戻る" : t), w = more.find(([t]) => t === "観戦する"); if (w) { b = w[0]; f = w[1]; more = []; } else { b = R(b); more = more.map(([t, fn]) => [R(t), fn]); } }   // 脱落したら「観戦する」だけ（部屋へは 右上から戻れる）
  const x = over0(h, p, b, f, more); if (NET.on && spec()) for (const k of ["go", "re", "up"]) $(k).style.visibility = "hidden"; if (NET.on && spec() && b === "つぎへ") { const m = $("ov").querySelector(".main"); if (m) m.style.display = "none"; autoPress(() => $("ov").classList.contains("on") && $("ov").querySelector(".main"), "つぎへ"); } return x;
};
const bar0 = bar; bar = function (h, p, b, f) { bar0(h, p, b, f); if (NET.on && spec() && b === "結果を見る") { $("bar").querySelector(".main").style.display = "none"; } if (NET.on && spec() && b === "結果を見る") autoPress(() => !$("bar").hidden && $("bar").querySelector(".main"), "結果を見る"); };
function autoPress(get, t) { setTimeout(() => { const m = NET.on && get(); if (m && !m.disabled && m.textContent === t) m.click(); }, 3000); }   // 観戦中は 結果を 3 秒見せてから 自動で進む
setInterval(() => { try { for (const k of ["go", "re", "up"]) $(k).style.visibility = NET.on && spec() ? "hidden" : ""; autoSpec(); if (NET.on && spec() && busy && !S.end && !done && B && B.over === null && (S.watch || 0) !== NET.watchK) NET.go(); } catch {} }, 300);   // 観戦中に 対戦表で ほかの組を選んだら そちらを見る   // ui() が呼ばれないあいだも 見のがさないように
function autoSpec() {   // 観戦中は、見ている組の戦いが来たら 自動で見はじめる（カットインのあと）
  const ok = () => NET.on && spec() && !busy && !S.end && !NET.pending && NET.seen !== S.r && !$("ov").classList.contains("on") && $("bar").hidden && $("ti").hidden && !!fights()[S.watch || 0];
  if (NET.asR === S.r || !ok()) return; NET.asR = S.r; setTimeout(() => { if (ok()) NET.go(); else NET.asR = 0; }, 2200);
}
buy = function (i) { if (NET.on && NET.pending) return tell("次の回戦の募集を待っています"); return buy0(i); };
NET.go = function () {   // 「たたかう！」
  if (spec()) { if (busy && (S.watch || 0) === NET.watchK) return; NET.watchK = S.watch || 0; if (!fights()[S.watch || 0]) return tell("まだ この組の戦いが始まっていません"); NET.seen = S.r; B = mkBattle(S.watch || 0); snd("start"); busy = true; done = false; acc = 0; fx = []; sel = null; look = null; return ui(); }
  if (NET.pending) return tell("ほかの対局が終わるのを待っています");
  if (busy || !board().length) return; if (board().length < S.lv && bench().length && !$("go").warn) { $("go").warn = 1; tell("まだ出せるよ！（もう一度押すと始まる）"); return; } $("go").warn = 0;
  const d = { r: S.r, units: pick(board()), lv: S.lv, gold: S.gold }; NET.wait = true; busy = true; sel = null; look = null; snd("tap");
  if (NET.host) gotBoard(0, d); else act.board.send(d, { target: NET.hostPeer }); achBattle(board()); ui();   // 実績（盤に出したキャラ・グループ）も数える
};
const ending0 = ending; ending = function () { if (NET.on) rec(); return ending0(); };   // 観戦していた人も 最後の順位を 履歴に残す
NET.ui = function () {   // ui() の最後に呼ばれる。右下は「たたかう！」のボタンなので、押したあと 相手を待つときだけ 書きかえる（ほかの待ちは ポップアップに出る）
  autoSpec(); const g = $("go"); g.style.visibility = spec() ? "hidden" : ""; for (const k of ["re", "up"]) $(k).style.visibility = spec() ? "hidden" : "";   // 観戦中の「結果を見る」「タイトルへ戻る」も出さない（自動で進む・部屋へは右上から）   // 観戦は自動なので ボタンは出さない
  if (NET.wait) { g.disabled = true; g.innerHTML = `相手を待っています<small>${nameOf(S.next)}${S.ghost ? " のかげ" : ""}</small>`; }
  else if (NET.hold || NET.pending) g.disabled = true;
};
function netBack() {   // 合戦が終わった（または脱落した）あと、部屋へ戻る。1 人用の保存から元の画面にもどす
  NET.on = false; NET.wait = NET.hold = NET.pending = NET.waitEnd = false; document.body.classList.remove("net"); $("ov").classList.remove("on"); $("bar").hidden = true; B = null; busy = false; done = false; look = null; sel = null; fx = [];
  let T = null; try { T = JSON.parse(localStorage.getItem(KEY)); } catch {} S = !okSave(T) || T.out === 1 || (T.out && alive8(T).length < 2) ? fresh() : T;
  title(); NET.here = true; lobbyShow();
  if (NET.host) { if (NET.A?.ended) NET.A = null; lobbyOut(); } else act.here.send({}, { target: NET.hostPeer });
}
function netLeave() { try { room?.leave(); } catch {} location.href = location.pathname; }   // 部屋から出る。1 人用の保存は さわっていないので、読みなおすと元どおり
NET.quit = (ask) => ask ? over0("部屋から抜けますか？", NET.host ? "あなたはホストなので、抜けると この合戦は終わります。" : "抜けたあとは、ライバルが代わりに戦います。", "抜ける", netLeave, [["つづける", () => {}]]) : netBack();
// 開始画面のボタンと、?room= で開いたとき
$("net").onclick = () => lobbyOpen("");
{ const q = new URLSearchParams(location.search).get("room"); if (q) { const t = setInterval(() => { if (!document.body.classList.contains("load")) { clearInterval(t); lobbyOpen(q); } }, 200); } }
{ const st = document.createElement("style"); st.textContent = CSS; document.head.append(st); }
