// プロレス野郎ゼ！ ゲームエンジン（DOM非依存・Nodeでも動作）
// 仕様の正本：world-draft.md / protagonist-draft.md（本人の決定を実装）
(function (g) {
'use strict';
var R = Math.random;
function rnd() { return R();}
function ri(a, b) { return a + Math.floor(R() * (b - a + 1));}
function pick(arr) { return arr[Math.floor(R() * arr.length)];}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v));}

var PROMOS = g.PW_PROMOTIONS, BGS = g.PW_BACKGROUNDS, TRAIN = g.PW_TRAINING;
function wrestlers() { return g.PW_WRESTLERS || [];}
function eventsData() { return g.PW_EVENTS || PW_FALLBACK_EVENTS;}
// events.js が無い場合の最小限フォールバック（グレイシーショックと解散系のみ）
var PW_FALLBACK_EVENTS = [
{ y: 1996, m: 12, scope: 'ufw', kind: 'dissolve', title: 'UFWインターナショナル解散', text: '後楽園ホールで最終興行が開かれ、UFWインターナショナルは解散した。'},
{ y: 1997, m: 10, scope: 'world', kind: 'world', title: 'グレイシーショック', text: '東京ドームの総合格闘技イベントで、グレイシー一族の最強の男が高田伸彦を腕ひしぎ十字固めで破った。プロレスは本当に強いのか――全団体の控室に、重い空気が流れ始める。'},
{ y: 1998, m: 1, scope: 'wra', kind: 'dissolve', title: 'WRA、所属選手の契約解除', text: 'WRAが所属選手全員の契約解除を発表した。団体は興行会社として細く残る道を選んだ。'},
{ y: 2002, m: 2, scope: 'rings', kind: 'dissolve', title: 'リングズ活動停止', text: 'リングズ最終興行が横浜で行われ、同日をもってリングズは活動を停止した。'},
{ y: 2002, m: 2, scope: 'fwm', kind: 'dissolve', title: 'FWM倒産', text: 'FWMの最終興行が行われ、団体は事実上倒産した。'}
];

function absOf(y, m) { return y * 12 + (m - 1);}
function dateStr(d) { return d.y + '年' + d.m + '月' + (g.PW_PERIODS[d.t] || '下旬');}
function dateStrM(d) { return d.y + '年' + d.m + '月';}

// 解散済み団体マップ（eventsデータから構築）
function dissolveAbs() {
var map = {};
eventsData().forEach(function (e) { if (e.kind === 'dissolve') { var a = absOf(e.y, e.m); if (!(e.scope in map) || a < map[e.scope]) map[e.scope] = a; } });
return map;
}

// ---------- NPC選手の移籍（時代イベントの moves を所属に実体化） ----------
// events.js の各イベントに moves:[{name, to}] がある場合、その年月以降は所属が変わる。
// state.npcMoves（名前→団体ID）に保持し、現在日付までの moves を時系列順に適用する。
function syncNpcMoves(st) {
var abs = absOf(st.date.y, st.date.m);
if (st._movesAbs === abs && st.npcMoves) return;
st._movesAbs = abs;
var moves = [];
eventsData().forEach(function (e) {
if (e.moves) e.moves.forEach(function (mv) { moves.push({ abs: absOf(e.y, e.m), name: mv.name, to: mv.to }); });
});
moves.sort(function (a, b) { return a.abs - b.abs; });
var map = {};
moves.forEach(function (mv) { if (mv.abs <= abs) map[mv.name] = mv.to; });
st.npcMoves = map;
}
function effPromo(st, w) {
return (st.npcMoves && st.npcMoves[w.name]) || w.promotion;
}
// ---------- NPC選手の引退・死去（時代イベントの retires / returns を実体化） ----------
// events.js の各イベントに retires:[名前...]（引退・死去で表舞台から消える）/
// returns:[名前...]（復帰）がある場合、その年月以降の在籍状態が変わる。
// npcMoves と同じ再構築方式：現在日付までのマーカーを時系列順に適用し、
// state.npcRetired（名前→true）に保持する。旧セーブでも日付から復元できる。
function syncNpcRetire(st) {
var abs = absOf(st.date.y, st.date.m);
if (st._retireAbs === abs && st.npcRetired) return;
st._retireAbs = abs;
var marks = [];
eventsData().forEach(function (e) {
var ea = absOf(e.y, e.m);
if (e.retires) e.retires.forEach(function (n) { marks.push({ abs: ea, name: n, on: true }); });
if (e.returns) e.returns.forEach(function (n) { marks.push({ abs: ea, name: n, on: false }); });
});
marks.sort(function (a, b) { return a.abs - b.abs; });
var map = {};
marks.forEach(function (mk) { if (mk.abs <= abs) { if (mk.on) map[mk.name] = true; else delete map[mk.name]; } });
st.npcRetired = map;
// 引退・死去した王者は、その団体の王座を空位にする
if (st.champions) {
Object.keys(st.champions).forEach(function (pid) {
var c = st.champions[pid];
if (c && c!== 'PLAYER' && map[c]) st.champions[pid] = null;
});
}
}
function isRetired(st, name) {
syncNpcRetire(st);
return!!(st.npcRetired && st.npcRetired[name]);
}
function rosterOf(st, pid) {
syncNpcMoves(st);
syncNpcRetire(st);
return wrestlers().filter(function (w) { return effPromo(st, w) === pid &&!st.npcRetired[w.name]; });
}

// ---------- 能力の成長（天井は「伸びが三分の一になるライン」、本当の限界は天井+40） ----------
// amt>0 の成長を適用し、実際に増えた整数分を返す。
// 天井未満の部分は通常通り、天井を超える部分は三分の一になる（2026-11-30、本人が
// 「半分」から「三分の一」に変更を決定。超過距離による追加の減衰はなし＝フラット）。
// ただし天井+40が「本当の限界」で、練習や通常の成長ではそこを超えられない。
// 超えられるのは限界突破イベント等で天井自体が上がったときだけ（壁も一緒に上がる）。
// 端数は player.growthFrac に蓄積されるため、伸びが毎回0に潰れることはない。
var PW_TRUE_CAP_PLUS = 40;
function trueCapOf(st, k) {
var cap = (st.player.potential && st.player.potential[k] != null)? st.player.potential[k]: 99;
return Math.min(99, cap + PW_TRUE_CAP_PLUS);
}
function growStat(st, k, amt) {
var cur = st.player.stats[k];
if (amt <= 0 || cur >= 99) return 0;
var cap = (st.player.potential && st.player.potential[k] != null)? st.player.potential[k]: 99;
var trueCap = trueCapOf(st, k);
// v1.4：プロレス脳は練習・通常成長では天井を超えられない（突破は試合のみ）
var growCap = k === 'brain'? cap: trueCap;
if (cur >= growCap) return 0;
var eff;
if (cur >= cap) eff = k === 'brain'? 0: amt / 3;
else if (cur + amt <= cap) eff = amt;
else eff = (cap - cur) + (k === 'brain'? 0: (amt - (cap - cur)) / 3);
if (!st.player.growthFrac) st.player.growthFrac = {};
var tot = (st.player.growthFrac[k] || 0) + eff;
var whole = Math.floor(tot);
st.player.growthFrac[k] = tot - whole;
var nv = clamp(cur + whole, 5, growCap);
if (nv >= growCap) st.player.growthFrac[k] = 0;
st.player.stats[k] = nv;
return nv - cur;
}
// 試合によるプロレス脳の成長（天井を突破できる唯一の経路。天井+40は超えない）
function growBrainByMatch(st) {
var cur = st.player.stats.brain;
var tc = trueCapOf(st, 'brain');
if (cur >= tc) return 0;
var d = Math.min(ri(1, 2), tc - cur);
st.player.stats.brain = cur + d;
return d;
}

// ---------- HP（行動力） ----------
// 能力値 stats.hp とは別に、行動リソースとしての現在HPを player.hpNow に持つ。
// 上限は能力値HPと同値。練習コスト10、休養で+50、試合はコスト0、月替わり回復なし。
var PW_TRAIN_COST = 10, PW_REST_HEAL = 50;
function hpMax(st) { return st.player.stats.hp;}
function hpNow(st) {
var v = st.player.hpNow;
if (v == null) v = st.player.stats.hp; // 旧セーブは満タン扱い
return clamp(v, 0, hpMax(st));
}
function ensureHp(st) {
if (st.player.hpNow == null) st.player.hpNow = st.player.stats.hp;
st.player.hpNow = clamp(st.player.hpNow, 0, hpMax(st));
}

// ---------- 主人公生成 ----------
function rollAchievement(bg) {
var w = g.PW_ACH_WEIGHTS, total = 0, i;
for (i = 0; i < w.length; i++) total += w[i];
var x = R() * total, grade = 0;
for (i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) { grade = i; break;} grade = i;}
return Math.min(grade, bg.achCap);
}
function rollHeight() {
var v = (R() + R() + R()) / 3; // 0..1 中央寄り
return Math.round(158 + v * 38); // 158..196
}
function createPlayer(opts) {
var bg = BGS[opts.background];
if (!bg) throw new Error('unknown background: ' + opts.background);
var stats = {}, k;
for (k in bg.base) stats[k] = bg.base[k] + ri(-4, 4);
var grade = rollAchievement(bg);
for (k in bg.achStats) stats[k] += bg.achStats[k] * grade;
var height = rollHeight();
if (height >= 185) stats.pow += 4;
if (height <= 167) { stats.pow -= 4; stats.spd += 3;}
var genius = R() < 0.04;
if (genius) { PW_STAT_KEYS.forEach(function (s) { stats[s] += 12;});}
PW_STAT_KEYS.forEach(function (s) { stats[s] = clamp(Math.round(stats[s]), 5, 99);});
// 素質の天井（潜在能力）。この値を超えると伸びが三分の一になる（止まりはしない）。天才は天井も高い
var potential = {};
PW_STAT_KEYS.forEach(function (s) {
potential[s] = genius? clamp(stats[s] + ri(30, 44), 78, 99): clamp(stats[s] + ri(8, 40), 42, 97);
});

var st = {
version: 1,
date: { y: g.PW_START.y, m: g.PW_START.m, t: 0},
phase: 'entry', // entry | rookie | mexico | active | retirement | finished
player: {
name: opts.name || '名無しの若者', background: opts.background,
achGrade: grade, achLabel: bg.achLabels[grade], height: height, genius: genius,
stats: stats, potential: potential, fans: 0, peakFans: 0,
wins: 0, losses: 0, draws: 0, matches: 0,
titlesWon: 0, titleDefenses: 0, isChampion: false,
vtWins: 0, vtLosses: 0, injuryCount: 0, injury: 0, // injury: 残り旬
promMonths: {}, lastMatchAbs: -99, lastTitleAbs: -99, lastTransferAbs: -99, lastVtAbs: -99,
fatigueUntilAbs: -1, // 疲労で練習できない最終月（abs）。-1は疲労なし
growthFrac: {}, // 天井超過分の半減成長の端数蓄積（能力key→0以上1未満）
hpNow: stats.hp // 行動力としての現在HP（上限＝能力値HP）
},
promotionId: null, scout: null, failedTests: {}, mexicoOffered: false,
firedSpot: {}, pendingSpot: null, // 団体独自スポットイベントの発生管理（v1.4）
npcMoves: {}, // NPC選手の所属上書き（名前→団体ID）。時代イベントの移籍を実体化する
npcRetired: {}, // NPC選手の引退・死去（名前→true）。時代イベントの retires/returns を実体化する
rookieStartAbs: 0, debutAbs: 0, mexicoStartAbs: 0,
champions: {}, feud: null, mustTransfer: false, pendingSplit: null, pendingMonthly: null,
pendingNomination: false, nominationCooldownAbs: -99,
gracieShock: false, dissolved: {}, history: [], retireMatchDone: false
};
wrestlers().forEach(function (w) { if (w.champion) st.champions[w.promotion] = w.name;});
st.scout = rollScout(st);
pushHistory(st, '学生時代：' + bg.name + '。実績は「' + st.player.achLabel + '」。身長' + height + 'cm。' + (genius? '――そして、明らかに只者ではない光るものがあった。': ''));
return st;
}
function rollScout(st) {
var bg = BGS[st.player.background], grade = st.player.achGrade;
var chance = 0, pool = bg.scoutFit;
if (grade >= 4) chance = 1.0;
else if (grade === 3) chance = 0.6;
else if (grade === 2 && st.player.height >= 183) chance = 0.3;
if (chance > 0 && R() < chance) return { promotionId: pick(pool)};
return null;
}

// ---------- 入門 ----------
function testInfo(st, pid) {
var p = PROMOS[pid];
if (!p || p.region!== 'domestic') return null;
if (!p.test) return { pid: pid, noTest: true, pass: true};
var sum = 0;
p.test.stats.forEach(function (s) { sum += st.player.stats[s];});
var bonus = 0;
if (st.player.achGrade >= 3) bonus += 8;
if (st.player.height >= 183) bonus += 6;
var heightBlock = p.test.heightMin > 0 && st.player.height < p.test.heightMin;
return { pid: pid, sum: sum, bonus: bonus, total: sum + bonus, threshold: p.test.threshold, heightBlock: heightBlock, pass:!heightBlock && (sum + bonus) >= p.test.threshold};
}
function joinPromotion(st, pid, via) {
st.promotionId = pid;
st.phase = 'rookie';
st.rookieStartAbs = absOf(st.date.y, st.date.m);
st.mustTransfer = false;
var p = PROMOS[pid];
pushHistory(st, p.name + 'に入門（' + via + '）。新弟子生活が始まる。');
return { lines: [p.name + 'への入門が決まった。ここからは全員が同じ新弟子。過去の実績は、もう通用しない。']};
}
function attemptTest(st, pid) {
var info = testInfo(st, pid);
if (!info) return { ok: false, lines: ['その団体は入門先に選べない。']};
var p = PROMOS[pid];
if (info.noTest) { var j = joinPromotion(st, pid, 'テストなし'); return { ok: true, lines: j.lines};}
if (info.pass) { var j2 = joinPromotion(st, pid, '入門テスト合格'); return { ok: true, lines: ['入門テスト合格。' + j2.lines[0]]};}
st.failedTests[pid] = true;
var lines = [];
if (info.heightBlock) lines.push(p.name + 'の入門テスト：身長が足りず、門前で落とされた。');
else lines.push(p.name + 'の入門テストは不合格だった。（合計' + info.total + '／合格ライン' + info.threshold + '）');
// メキシコ逆輸入ルートの提示条件：身長で弾かれた
if (st.player.height < 168 && info.heightBlock) {
st.mexicoOffered = true;
lines.push('――だが、道は国内だけじゃない。メキシコでデビューして、逆輸入で帰ってくるレスラーもいる。');
}
return { ok: false, lines: lines};
}
function acceptScout(st) {
if (!st.scout) return { ok: false, lines: ['スカウトは来ていない。']};
var pid = st.scout.promotionId; st.scout = null;
var j = joinPromotion(st, pid, 'スカウト');
return { ok: true, lines: [PROMOS[pid].name + 'からスカウトが来た。能力は問われない。実績が開いた門だ。', j.lines[0]]};
}
function takeMexicoRoute(st) {
st.phase = 'mexico';
st.promotionId = 'clml';
st.mexicoStartAbs = absOf(st.date.y, st.date.m);
st.player.promMonths.clml = 0;
pushHistory(st, '国内の門が閉ざされ、メキシコへ渡った。CLMLでデビューを目指す。');
return { lines: ['メキシコへ渡った。言葉も流儀も違う場所で、覆面の世界の門を叩く。ここでデビューして、名を上げて帰る――逆輸入の道だ。']};
}
function mexicoChoice(st, choice) {
st.mexicoChoicePending = false;
// 6ヶ月の修行後：'stay' CLML所属で本格デビュー / それ以外は日本団体ID（逆輸入）
if (choice === 'stay') {
st.phase = 'active'; st.debutAbs = absOf(st.date.y, st.date.m);
st.player.fans = Math.max(st.player.fans, 60);
pushHistory(st, 'メキシコに残る道を選んだ。CLMLのレスラーとして生きていく。');
return { lines: ['メキシコに残った。アレナの熱気の中で、ルチャドールとして本格デビューする。']};
}
var pid = choice, p = PROMOS[pid];
st.promotionId = pid; st.phase = 'active'; st.debutAbs = absOf(st.date.y, st.date.m);
st.player.fans = Math.max(st.player.fans + 250, 300);
st.player.reverseImport = true;
pushHistory(st, 'メキシコで名を上げ、' + p.name + 'へ逆輸入された。');
return { lines: ['メキシコ帰りの逆輸入レスラーとして、' + p.name + 'と契約した。入門の門前で落とされた男が、箔を付けて帰ってきた。']};
}

// ---------- 時間 ----------
function pushHistory(st, text) {
st.history.push({ date: dateStrM(st.date), text: text});
if (st.history.length > 240) st.history.shift();
}
function advancePeriod(st, out) {
st.date.t++;
if (st.date.t > 1) { // v1.4：1ヶ月は上旬・下旬の2期（旧セーブの t=2 もここで月送りに丸める）
st.date.t = 0; st.date.m++;
if (st.date.m > 12) { st.date.m = 1; st.date.y++;}
monthRollover(st, out);
}
// 怪我の回復
if (st.player.injury > 0) st.player.injury--;
}
function monthRollover(st, out) {
var abs = absOf(st.date.y, st.date.m);
syncNpcMoves(st);
syncNpcRetire(st);
// 所属月数の記録
if (st.promotionId && (st.phase === 'rookie' || st.phase === 'active' || st.phase === 'mexico')) {
st.player.promMonths[st.promotionId] = (st.player.promMonths[st.promotionId] || 0) + 1;
}
// 世界イベント
eventsData().forEach(function (e) {
if (e.y === st.date.y && e.m === st.date.m) fireEvent(st, e, out);
});
// NPC王座移動
npcTitleChanges(st);
// 月末ランダムイベント（所属がある場合のみ）
rollMonthlyEvent(st, out);
// 団体独自スポットイベント／年表イベント（v1.4、月末とは別枠）
rollSpotEvent(st, out);
// ファンの自然減（試合から遠ざかると忘れられる）
if (st.phase === 'active' && abs - st.player.lastMatchAbs >= 2 && st.player.fans > 0) {
st.player.fans = Math.floor(st.player.fans * 0.97);
}
// 年齢と衰え（4月が年次境界）
if (st.date.m === g.PW_START.m) {
var age = playerAge(st);
if (age >= 35) {
var d = age >= 38? 2: 1, s = st.player.stats;
s.pow = Math.max(10, s.pow - d); s.spd = Math.max(10, s.spd - d); s.sta = Math.max(10, s.sta - d);
out.notices.push({ kind: 'age', title: '衰え', text: age + '歳。体のキレが、少しずつ落ちていくのを感じる。'});
}
}
// 新弟子期間の終了 → デビュー
if (st.phase === 'rookie' && abs - st.rookieStartAbs >= 10) doDebut(st, out);
// メキシコ修行の終了 → 進路選択
if (st.phase === 'mexico' && abs - st.mexicoStartAbs >= 6 &&!st.mexicoChoicePending) {
st.mexicoChoicePending = true;
out.notices.push({ kind: 'mexicoChoice', title: 'メキシコでの半年が過ぎた', text: 'アレナで名前を覚えられ始めた。メキシコに残るか、日本へ逆輸入されるか。進路を選ぶ時が来た。'});
}
// 真日本のVT指名
maybeNomination(st, out, abs);
// 現役20年の区切り
if (abs > absOf(g.PW_END.y, g.PW_END.m) && st.phase!== 'retirement' && st.phase!== 'finished') {
st.phase = 'retirement';
out.notices.push({ kind: 'retire', title: '20年の区切り', text: '現役20年。区切りの時が来た。引退試合のリングが待っている。'});
}
}
function playerAge(st) {
return 18 + Math.floor((absOf(st.date.y, st.date.m) - absOf(g.PW_START.y, g.PW_START.m)) / 12);
}
function fireEvent(st, e, out) {
var mine = e.scope === st.promotionId;
// v1.4：所属団体向けの「反応」テキストがあればニュースに続けて出す（当事者感の補強）
var dispText = e.text;
if (mine && e.reaction) dispText += '\n' + e.reaction;
if (e.reactionByOrg && st.promotionId && e.reactionByOrg[st.promotionId]) dispText += '\n' + e.reactionByOrg[st.promotionId];
var notice = { kind: e.kind, scope: e.scope, title: e.title, text: dispText, mine: mine};
if (e.kind === 'world') { st.gracieShock = true;}
if (e.kind === 'dissolve') {
st.dissolved[e.scope] = true;
if (st.champions[e.scope] === 'PLAYER') st.champions[e.scope] = null;
if (mine && (st.phase === 'active' || st.phase === 'rookie')) {
st.mustTransfer = true;
notice.mustTransfer = true;
if (st.player.isChampion && st.promotionId === e.scope) { st.player.isChampion = false;}
}
}
if (e.kind === 'split' && mine && st.phase === 'active') {
st.pendingSplit = e.scope;
notice.splitChoice = true;
}
out.notices.push(notice);
if (mine || e.kind === 'world') pushHistory(st, '' + e.text);
}
function npcTitleChanges(st) {
PROMO_IDS.forEach(function (pid) {
if (st.dissolved[pid]) return;
var cur = st.champions[pid];
if (cur === 'PLAYER') return;
var roster = rosterOf(st, pid);
if (!roster.length) return;
if (!cur) { // 空位：王座決定戦で新王者が決まることがある
if (R() < 0.3) st.champions[pid] = weightedWrestler(roster, PROMOS[pid].style).name;
return;
}
if (R() < 0.05) {
var others = roster.filter(function (w) { return w.name!== cur; });
if (others.length) st.champions[pid] = weightedWrestler(others, PROMOS[pid].style).name;
}
});
}
var PROMO_IDS = Object.keys(PROMOS);

// ---------- 試合 ----------
var STYLE_WEIGHTS = {
oudou: { pow:.18, throw:.18, stand:.14, ground:.10, spd:.10, sta:.16, dur:.14},
ukei: { ground:.30, stand:.24, sta:.18, spd:.08, pow:.10, dur:.10},
death: { dur:.24, pow:.20, stand:.14, spd:.14, throw:.10, sta:.12, ground:.06},
indie: { spd:.22, throw:.18, stand:.14, ground:.12, sta:.14, pow:.10, dur:.10},
lucha: { spd:.28, throw:.20, stand:.10, ground:.14, sta:.16, pow:.06, dur:.06},
america: { pow:.26, stand:.18, throw:.14, spd:.12, sta:.12, dur:.10, cha:.08}
};
function composite(stats, style) {
var w = STYLE_WEIGHTS[style] || STYLE_WEIGHTS.oudou, sum = 0, k;
for (k in w) sum += stats[k] * w[k];
return sum;
}
function weightedWrestler(roster, style) {
var total = 0, arr = roster.map(function (w) { var c = composite(w.stats, style); total += c; return { w: w, c: c};});
var x = R() * total;
for (var i = 0; i < arr.length; i++) { x -= arr[i].c; if (x <= 0) return arr[i].w;}
return arr[arr.length - 1].w;
}
// 決め技プール（団体のスタイル別 × 得意技術別）。U系はシュート寄りに絞り、
// ラリアットやボディプレスのような派手なプロレス技は入れない。
var FINISHERS_BY_STYLE = {
oudou: {
stand: ['エルボー・スマッシュ', 'ハイキック', '掌底ラッシュ', 'ラリアット', '延髄斬り'],
throw: ['バックドロップ', 'パワーボム', '垂直落下式ブレーンバスター', 'ジャーマンスープレックス'],
ground: ['腕ひしぎ十字固め', '脇固め', 'STF', '逆エビ固め'],
pow: ['パワーボム', 'ランニングラリアット', 'ボディプレス'],
spd: ['ドロップキック', 'スクールボーイ', '丸め込み', '首固め']
},
ukei: {
stand: ['掌底ラッシュ', 'ローキック', 'ミドルキック', '膝蹴り', 'ハイキック'],
throw: ['巴投げ', '背負い投げ', 'スープレックス', 'タックル'],
ground: ['腕ひしぎ十字固め', '三角絞め', 'アキレス腱固め', '裸絞め', 'ヒールホールド', '膝十字固め'],
pow: ['タックル', 'パウンド', 'グラウンドの膝蹴り'],
spd: ['タックル', 'ヒールホールド', '飛びつき腕ひしぎ十字固め']
},
death: {
stand: ['エルボー・スマッシュ', 'ラリアット', 'イス攻撃', '有刺鉄線バット'],
throw: ['バックドロップ', 'パワーボム', 'パイルドライバー'],
ground: ['腕ひしぎ十字固め', 'キャメルクラッチ', 'コブラツイスト'],
pow: ['ボディプレス', 'ランニングラリアット', 'パワーボム'],
spd: ['ドロップキック', 'ミサイルキック', 'トペ・スイシーダ']
},
indie: {
stand: ['エルボー・スマッシュ', 'ラリアット', 'ハイキック', 'チョップ連打'],
throw: ['バックドロップ', 'ジャーマンスープレックス', 'パワーボム', 'フィッシャーマンズスープレックス'],
ground: ['腕ひしぎ十字固め', 'エビ固め', '足四の字固め'],
pow: ['パワーボム', 'ボディプレス', 'ラリアット'],
spd: ['ドロップキック', '丸め込み', 'ラ・マヒストラル', 'トペ・アトミコ']
},
lucha: {
stand: ['ドロップキック', 'エルボー・スマッシュ', 'チョップ連打'],
throw: ['ウラカン・ラナ', 'タイガースープレックス', 'ジャーマンスープレックス'],
ground: ['ラ・マヒストラル', 'ラ・カセータ', '腕ひしぎ十字固め'],
pow: ['パワーボム', 'ボディプレス', 'ラリアット'],
spd: ['トペ・スイシーダ', 'ラ・ケブラーダ', 'プランチャ', 'ウラカン・ラナ']
},
america: {
stand: ['ラリアット', 'エルボー・スマッシュ', 'ビッグブーツ', 'パンチラッシュ'],
throw: ['パワーボム', 'スープレックス', 'パイルドライバー', 'ボディスラム'],
ground: ['シャープシューター', '足四の字固め', 'スリーパーホールド'],
pow: ['パワーボム', 'ランニングラリアット', 'ボディプレス', 'チョークスラム'],
spd: ['ドロップキック', '丸め込み', 'フライングボディアタック']
}
};
function finisherPool(st, kind) {
var style = kind === 'vt'? 'ukei': (PROMOS[st.promotionId] || {}).style;
return FINISHERS_BY_STYLE[style] || FINISHERS_BY_STYLE.oudou;
}
function bestTech(stats) {
var best = 'pow', bv = 0;
['stand', 'throw', 'ground', 'pow', 'spd'].forEach(function (k) { if (stats[k] > bv) { bv = stats[k]; best = k;}});
return best;
}
function resolveMatch(st, opp, kind) {
var promo = PROMOS[st.promotionId];
var style = kind === 'vt'? 'ukei': promo.style;
var axisWin = kind === 'vt'? 1.0: promo.axisWin;
var me = st.player.stats, op = opp.stats;
var myC = composite(me, style), opC = composite(op, style);
var diff = myC - opC;
if (kind === 'title') diff -= 7;
var p = 1 / (1 + Math.exp(-diff / 8));
p = clamp(p + (R() - 0.5) * 0.18, 0.04, 0.96);
var draw = false, win = false;
if ((promo.style === 'oudou' || promo.style === 'indie') && Math.abs(diff) < 6 && R() < 0.06 && kind === 'normal') draw = true;
else win = R() < p;
// 試合の出来（勝敗とは別に決まる）
var techAvg = (me.stand + me.throw + me.ground + op.stand + op.throw + op.ground) / 6;
var quality = (me.brain + op.brain) / 2 * 0.45 + techAvg * 0.25 + me.cha * 0.15 + R() * 26 - 8;
if (promo.style === 'death') quality += (me.dur + op.dur) / 2 * 0.18;
if (kind === 'title') quality += 8;
if (kind === 'feud') quality += 8;
if (kind === 'retirement') quality += 10;
quality = clamp(Math.round(quality), 3, 99);
// ファン増減
var winComp = win? 1: (draw? 0: -1);
var qualComp = (quality - 45) / 50;
var base = 34 * (0.6 + promo.tier * 0.25) * (1 + Math.sqrt(Math.max(0, st.player.fans)) / 40);
var mult = kind === 'title'? 3: kind === 'feud'? 1.8: kind === 'vt'? (win? 4: 1): kind === 'debut'? 1.5: 1;
var delta = base * (axisWin * winComp + (1 - axisWin) * qualComp * 1.8) * (0.7 + me.cha / 120) * mult;
if (kind === 'vt' &&!win &&!draw) {
var statusF = (st.player.titlesWon > 0 || st.player.fans > 6000)? 2.2: (absOf(st.date.y, st.date.m) - st.debutAbs < 24? 0.35: 1);
delta *= statusF;
}
if (st.player.isChampion && kind === 'normal') delta *= 1.3;
delta = Math.round(delta);
// 記録
st.player.matches++;
if (win) st.player.wins++; else if (draw) st.player.draws++; else st.player.losses++;
st.player.lastMatchAbs = absOf(st.date.y, st.date.m);
st.player.fans = Math.max(0, st.player.fans + delta);
st.player.peakFans = Math.max(st.player.peakFans, st.player.fans);
// 怪我
var inj = rollInjury(st, opp, kind, promo);
// v1.4：プロレス脳は試合を重ねると伸びる（天井突破は試合のみ。引退試合は対象外）
var brainGain = kind === 'retirement'? 0: growBrainByMatch(st);
var beats = matchBeats(st, opp, kind, win, draw, quality);
beats.push({ t: '試合の出来：' + qualityLabel(quality) + '（' + quality + '）', shake: false });
if (delta > 0) beats.push({ t: 'ファン +' + delta + '（現在 ' + st.player.fans + '）', shake: false });
else if (delta < 0) beats.push({ t: 'ファン ' + delta + '（現在 ' + st.player.fans + '）', shake: false });
if (brainGain > 0) beats.push({ t: '試合の経験が、プロレス脳を磨いた。（プロレス脳 +' + brainGain + '）', shake: false });
if (inj > 0) beats.push({ t: '⚠ 試合で負傷した。全治約' + inj + 'ヶ月。欠場に入る。', shake: false });
var lines = beats.map(function (b) { return b.t; });
return { win: win, draw: draw, quality: quality, fanDelta: delta, injury: inj, lines: lines, beats: beats, brainGain: brainGain, opponent: opp.name};
}
function rollInjury(st, opp, kind, promo) {
var baseP = { oudou:.02, ukei:.03, death:.08, indie:.025, lucha:.03, america:.025}[promo.style] ||.025;
if (kind === 'vt') baseP =.06;
baseP += (opp.stats.pow - st.player.stats.dur) / 800;
if (R() < Math.max(0.01, baseP)) {
var table = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6];
var months = pick(table); // 最大半年
st.player.injury = months * 2; // v1.4：怪我の単位は期（月2期）
st.player.injuryCount++;
return months;
}
return 0;
}
function qualityLabel(q) { return q >= 85? '名勝負': q >= 70? '好試合': q >= 50? '凡戦': '駄試合';}
// ---------- 試合の攻防実況（v1.4） ----------
// 結果一行ではなく、攻防の流れを複数行で生成する。各行は { t:本文, shake:揺れ演出 }。
// 長さは試合の質（quality）に連動する。型文は3系統：シュート（U系・VT）／デスマッチ／通常。
function matchBeats(st, opp, kind, win, draw, quality) {
var me = st.player, my = me.name, op = opp.name;
var style = kind === 'vt'? 'ukei': (PROMOS[st.promotionId] || {}).style;
var fam = kind === 'vt' || style === 'ukei'? 'shoot': style === 'death'? 'death': 'std';
var pool = finisherPool(st, kind);
var fin = pick(pool[bestTech(me.stats)]);
var opFin = pick(pool[bestTech(opp.stats)]);
function mv() { return pick(pool[pick(['stand', 'throw', 'ground', 'pow', 'spd'])]); }
var B = [];
B.push({ t: '対 ' + op, shake: false });
// 導入
if (fam === 'shoot') B.push({ t: pick([
'ゴング。両者、低い姿勢のまま距離を測る。張り詰めた沈黙が、アリーナを支配した。',
'ゴングと同時に、静かな火花が散った。派手な動きはない。だが一瞬の油断が命取りになる。',
'向き合った瞬間、空気が変わった。触れれば関節、離れれば打撃。神経の削り合いが始まる。']), shake: false });
else if (fam === 'death') B.push({ t: pick([
'ゴング。だが、戦いはリングの中だけでは終わらない。観客の悲鳴と歓声が、最初から交じり合っていた。',
'ゴングと同時に場外の気配。イス、有刺鉄線、そして客席――全部が凶器になる場所で、試合が始まった。']), shake: false });
else B.push({ t: pick([
'ゴング！　リングの中央で睨み合い、様子見の探り合いが始まった。',
'ゴング。ロックアップから力比べ。客席が、静かに熱を持ち始める。',
'ゴング！　先に仕掛けたのはどちらか――会場の視線がリングに集まった。']), shake: false });
// 攻防の往復（本数＝質に連動）
var nEx = quality >= 85? 5: quality >= 70? 4: quality >= 50? 3: 2;
var myTurn = R() < 0.5;
for (var i = 0; i < nEx; i++) {
var mine = (i % 2 === 0) === myTurn;
if (fam === 'shoot') {
B.push({ t: mine? pick([
op + 'のタックルをスプロールで切った' + my + '。すかさずバックを狙うが、' + op + 'も体を入れ替える。',
my + 'の' + mv() + 'が入った。' + op + 'の動きが、一瞬止まった。',
'グラウンドの攻防。' + my + 'が' + mv() + 'を狙うが、' + op + 'は冷静にエスケープした。',
my + 'の打撃が' + op + 'の顔面をかすめた。距離の支配権が、少しずつ動き始める。']):
pick([
op + 'の' + mv() + 'が深く入った。' + my + 'はロープに手を伸ばし、間一髪でブレイクに持ち込んだ。',
'組み際の攻防で' + op + 'が上を取った。' + my + 'は下から関節を狙い、辛うじて凌ぐ。',
op + 'のプレッシャーが増していく。' + my + 'は受けに回りながら、カウンターの隙を窺った。',
op + 'の' + mv() + '。会場がどよめいた。だが' + my + 'は、まだ目が死んでいない。']), shake: false });
} else if (fam === 'death') {
B.push({ t: mine? pick([
my + 'の' + mv() + '！　有刺鉄線が軋む音が、会場に響いた。',
'場外で' + my + 'がイスを掴んだ。振り下ろす一撃に、客席から悲鳴が上がる。',
my + 'が' + op + 'を場外に投げ落とした。コンクリートの床に、重い音がした。']):
pick([
op + 'の' + mv() + '！　' + my + 'の体が、有刺鉄線に沈んだ。',
op + 'が凶器を手にした。' + my + 'は間一髪でかわしたが、額から血が流れている。',
'場外の攻防で' + op + 'が主導権を握った。' + my + 'は鉄柵に叩きつけられ、うずくまった。']), shake: i === nEx - 1 });
} else {
B.push({ t: mine? pick([
my + 'の' + mv() + '！　' + op + 'が大きくよろけた。客席が沸く。',
'攻める' + my + '。' + mv() + 'の連打で、' + op + 'をロープ際まで追い込んだ。',
my + 'が流れを掴んだ。' + op + 'の攻めを読み切り、' + mv() + 'で切り返した。']):
pick([
op + 'の' + mv() + '！　' + my + 'はカウント2で何とか返した。',
op + 'の攻めが止まらない。' + my + 'は防戦一方で、ロープに縋る場面が増えていく。',
'流れは' + op + '。' + mv() + 'を浴びた' + my + 'が、膝をついた。会場にざわめきが広がる。']), shake: false });
}
}
// 終盤の山場（ニアフォール／極め際）
if (!draw) {
if (win) B.push({ t: fam === 'shoot'?
op + 'の' + opFin + 'が極まりかけた――だが' + my + 'は最後の力で体を捻り、エスケープした。流れが、決定的に変わった。':
op + 'の' + opFin + '！　カウント……2！　' + my + '、間一髪で肩を上げた。会場が爆発した。', shake: true });
else B.push({ t: fam === 'shoot'?
my + 'の' + fin + 'が入ったかに見えた。だが' + op + 'は紙一重で外し、カウンターの体勢に入った。':
my + 'の' + fin + '！　カウント……2！　' + op + 'が跳ね返した。あと一歩が、届かない。', shake: true });
}
// 決着
if (draw) B.push({ t: '時間切れのゴング。決着はつかなかった。だが、両者の意地は客席に届いていた。', shake: false });
else if (win) B.push({ t: fin + 'で勝利！　' + (kind === 'vt'? '真剣勝負のリングで、プロレスラーの意地を見せた。': 'リングの上で、自分のプロレスを貫いた。'), shake: true });
else B.push({ t: '敗れた。' + op + 'の' + opFin + 'の前に沈んだ。', shake: true });
return B;
}
// ---------- 汎用対戦相手（無名の新人／無名の外国人選手） ----------
// 固有名を持たない相手の層。若いうちは格下・同格と当たって勝ちを拾える興行の形を作る。
function genericOpponent(st, kindKey) {
var conf = (g.PW_GENERIC_OPPONENTS || {})[kindKey] || { name: '無名の新人', lo: 35, hi: 55 };
var style = (PROMOS[st.promotionId] || {}).style || 'oudou';
var w = STYLE_WEIGHTS[style] || STYLE_WEIGHTS.oudou;
var tilt = Object.keys(w).sort(function (a, b) { return w[b] - w[a]; }).slice(0, 2);
var stats = {};
PW_STAT_KEYS.forEach(function (k) { stats[k] = ri(conf.lo, conf.hi); });
tilt.forEach(function (k) { stats[k] = clamp(stats[k] + ri(3, 7), 5, conf.hi + 5); });
return { name: conf.name, generic: kindKey, stats: stats };
}
function genericChance(st, careerM) {
var gp;
if (careerM < 0) gp = 0.60;        // デビュー前（メキシコ修行中など）
else if (careerM < 12) gp = 0.55;  // デビュー後1年
else if (careerM < 36) gp = 0.35;  // 〜3年
else if (careerM < 72) gp = 0.20;  // 〜6年
else gp = 0.10;
if (st.player.isChampion) gp *= 0.4;
return gp;
}
function pickOpponent(st) {
var pid = st.promotionId;
var roster = rosterOf(st, pid);
if (st.feud) {
var f = roster.filter(function (w) { return w.name === st.feud.target;});
if (f.length) return f[0];
st.feud = null; // 抗争相手が引退・死去などで表舞台を去った場合、抗争は立ち消える
}
// キャリア序盤ほど汎用相手（無名の新人／無名の外国人選手）の比率が高い
var careerM = st.debutAbs? (absOf(st.date.y, st.date.m) - st.debutAbs): -6;
if (R() < genericChance(st, careerM)) {
var rookieShare = careerM < 12? 0.7: 0.45;
return genericOpponent(st, R() < rookieShare? 'rookie': 'foreigner');
}
// キャリア初期は格下中心
var sorted = roster.slice().sort(function (a, b) { return composite(a.stats, PROMOS[pid].style) - composite(b.stats, PROMOS[pid].style);});
var pool = careerM >= 0 && careerM < 12 && sorted.length > 2? sorted.slice(0, Math.ceil(sorted.length * 0.6)): sorted;
if (R() < 0.15) { // 他団体からの参戦
var others = wrestlers().filter(function (w) { var ep = effPromo(st, w); return ep!== pid && PROMOS[ep] && PROMOS[ep].region === 'domestic' &&!st.npcRetired[w.name]; });
if (others.length) return pick(others);
}
return pick(pool);
}

// ---------- デビュー ----------
function doDebut(st, out) {
st.phase = 'active';
st.debutAbs = absOf(st.date.y, st.date.m);
var roster = rosterOf(st, st.promotionId).filter(function (w) { return!w.ace; });
var opp = roster.length? pick(roster): rosterOf(st, st.promotionId)[0];
var promo = PROMOS[st.promotionId];
st.player.fans = Math.max(st.player.fans, promo.tier === 3? 120: promo.tier === 2? 60: 25);
var res = resolveMatch(st, opp, 'debut');
out.notices.push({ kind: 'debut', title: 'デビュー戦', text: res.lines.join('\n'), beats: res.beats });
pushHistory(st, promo.name + 'でデビュー。対 ' + opp.name + '、' + (res.win? '勝利': res.draw? '引き分け': '敗北') + '。');
}

// ---------- 真日本のVT指名 ----------
function maybeNomination(st, out, abs) {
if (st.phase!== 'active' || st.promotionId!== 'shinnihon' ||!st.gracieShock) return;
if (st.pendingNomination || abs < st.nominationCooldownAbs || st.player.injury > 0) return;
var bg = BGS[st.player.background];
var ama = (st.player.background === 'wrestling' && st.player.achGrade >= 2) || (st.player.stats.ground + st.player.stats.throw) / 2 >= 62;
if (ama && R() < 0.10) {
st.pendingNomination = true;
out.notices.push({ kind: 'nomination', title: '象徴からの指名', text: '「プロレスは最強だ。真日本こそ最強だ」――象徴の思想のもと、異種格闘技戦への出場者に、お前の名前が挙がった。受けるか、断るか。'});
}
}

// ---------- 月末ランダムイベント ----------
function monthlyEventsData() { return g.PW_MONTHLY_EVENTS || [];}
function isFatigued(st) { return (st.player.fatigueUntilAbs || -1) >= absOf(st.date.y, st.date.m);}
function monthlyReqOk(st, e) {
if (!e.req) return true;
var r = e.req;
if (r.phase && st.phase!== r.phase) return false;
if (r.minFans && st.player.fans < r.minFans) return false;
if (r.injured && st.player.injury <= 0) return false;
if (r.style && PROMOS[st.promotionId] && PROMOS[st.promotionId].style!== r.style) return false;
if (e.star && isRetired(st, e.star)) return false; // 主役の選手が引退・死去した後は発生しない
return true;
}
function senpaiName(st) {
var roster = rosterOf(st, st.promotionId);
if (!roster.length) return '先輩';
return pick(roster).name;
}
function fillSenpai(st, text) { return String(text || '').split('{senpai}').join(senpaiName(st));}
// fx を適用し、変化の要約文字列を返す。fatigueRoll は疲労が発動したら true
function applyMonthlyFx(st, fx) {
var notes = [], fatigueHit = false;
if (!fx) return { notes: notes, fatigueHit: false};
if (fx.potentialPlus) { // 特定能力の天井そのものを押し上げる（ゴッチ式など）
for (var pk in fx.potentialPlus) {
if (st.player.potential && st.player.potential[pk] != null && st.player.potential[pk] < 99) {
st.player.potential[pk] = Math.min(99, st.player.potential[pk] + fx.potentialPlus[pk]);
notes.push(g.PW_STAT_NAMES[pk] + 'の才能の限界が引き上がった');
}
}
}
if (fx.stats) {
for (var k in fx.stats) {
var cur = st.player.stats[k];
if (fx.stats[k] > 0) {
// 上昇は練習と同じ規則：天井を超える分は三分の一になる（天井自体を上げるのは potentialUp / potentialPlus の役目）
var dUp = growStat(st, k, fx.stats[k]);
if (dUp > 0) notes.push(g.PW_STAT_NAMES[k] + '+' + dUp);
} else {
var nv = clamp(cur + fx.stats[k], 5, 99);
if (nv!== cur) { st.player.stats[k] = nv; notes.push(g.PW_STAT_NAMES[k] + (nv - cur));}
}
}
}
if (fx.fans) {
st.player.fans = Math.max(0, st.player.fans + fx.fans);
st.player.peakFans = Math.max(st.player.peakFans, st.player.fans);
notes.push('ファン' + (fx.fans > 0? '+': '') + fx.fans);
}
if (fx.heal && st.player.injury > 0) {
st.player.injury = Math.max(0, st.player.injury - fx.heal);
notes.push('怪我が回復した');
}
if (fx.injury) {
st.player.injury = Math.max(st.player.injury, fx.injury * 2); // v1.4：期単位
st.player.injuryCount++;
notes.push('全治約' + fx.injury + 'ヶ月の怪我');
}
if (fx.potentialUp) {
// v1.4：プロレス脳の天井はイベントでも動かさない（突破は試合のみ、Cの規則）
var cand = PW_STAT_KEYS.filter(function (s) { return s!== 'brain' && (st.player.potential && st.player.potential[s] || 99) < 99;});
if (cand.length) {
var s2 = pick(cand), amt = ri(4, 8);
st.player.potential[s2] = Math.min(99, st.player.potential[s2] + amt);
notes.push(g.PW_STAT_NAMES[s2] + 'の才能の限界が引き上がった');
}
}
if (fx.fatigueChance && R() < fx.fatigueChance) {
st.player.fatigueUntilAbs = absOf(st.date.y, st.date.m);
fatigueHit = true;
}
return { notes: notes, fatigueHit: fatigueHit};
}
function rollMonthlyEvent(st, out) {
if (!st.promotionId || st.pendingMonthly) return;
if (st.phase!== 'rookie' && st.phase!== 'active' && st.phase!== 'mexico') return;
var pool = monthlyEventsData().filter(function (e) {
if (e.pool === 'org' && e.org!== st.promotionId) return false;
return monthlyReqOk(st, e);
});
if (!pool.length) return;
var total = 0;
pool.forEach(function (e) { total += e.w || 10;});
var x = R() * total, ev = pool[pool.length - 1];
for (var i = 0; i < pool.length; i++) { x -= pool[i].w || 10; if (x <= 0) { ev = pool[i]; break;}}
var text = fillSenpai(st, ev.text);
if (ev.choices) {
st.pendingMonthly = { id: ev.id, title: ev.title, text: text};
out.notices.push({ kind: 'monthlyChoice', title: '月末 ― ' + ev.title, text: text,
choices: ev.choices.map(function (c) { return c.label;})});
return;
}
var res = applyMonthlyFx(st, ev.fx);
var body = text;
if (res.fatigueHit) body += '\nだが、体は悲鳴を上げていた。翌月は疲労が抜けず、練習ができない。';
if (res.notes.length) body += '\n（' + res.notes.join('、') + '）';
out.notices.push({ kind: 'monthly', monthlyPool: ev.pool, title: '月末 ― ' + ev.title, text: body});
if (ev.pool === 'rare' || ev.pool === 'bad' || ev.id === 'o_rings_gotch') pushHistory(st, '【月末】' + ev.title + '。' + (res.notes.length? '（' + res.notes.join('、') + '）': ''));
}
function resolveMonthlyChoice(st, idx) {
var pend = st.pendingMonthly;
if (!pend) return { lines: []};
st.pendingMonthly = null;
var ev = null;
monthlyEventsData().forEach(function (e) { if (e.id === pend.id) ev = e;});
if (!ev ||!ev.choices ||!ev.choices[idx]) return { lines: []};
var c = ev.choices[idx];
var res = applyMonthlyFx(st, c.fx);
var lines = [fillSenpai(st, c.text)];
if (res.fatigueHit) lines.push('だが、体は悲鳴を上げていた。翌月は疲労が抜けず、練習ができない。');
if (res.notes.length) lines.push('（' + res.notes.join('、') + '）');
pushHistory(st, '【月末】' + ev.title + ' ― ' + c.label + 'を選んだ。');
return { lines: lines};
}

// ---------- 団体独自スポットイベント／年表イベント（v1.4） ----------
// 月末プールとは別枠。所属・在籍期間・ファン数・日付（年表）で条件が付く。
// 各キャリアで一度だけ発生する（st.firedSpot で管理）。
function spotEventsData() { return g.PW_SPOT_EVENTS || [];}
function spotReqOk(st, e) {
if (!st.promotionId || e.org!== st.promotionId) return false;
if (st.firedSpot && st.firedSpot[e.id]) return false;
var r = e.req || {};
var ph = r.phase || 'active';
if (ph!== 'any' && st.phase!== ph) {
if (!(st.phase === 'mexico' && ph === 'active')) return false; // メキシコ修行中はCLML所属として扱う
}
if (r.minMonths && (st.player.promMonths[st.promotionId] || 0) < r.minMonths) return false;
if (r.minFans && st.player.fans < r.minFans) return false;
if (r.at) { var a = absOf(st.date.y, st.date.m), ta = absOf(r.at.y, r.at.m); if (a < ta || a > ta + 1) return false;}
if (e.star && isRetired(st, e.star)) return false; // 主役の選手が引退・死去した後は発生しない
return true;
}
function rollSpotEvent(st, out) {
if (!st.promotionId || st.pendingSpot || st.pendingMonthly) return;
if (st.phase!== 'rookie' && st.phase!== 'active' && st.phase!== 'mexico') return;
if (!st.firedSpot) st.firedSpot = {};
var pool = spotEventsData().filter(function (e) { return spotReqOk(st, e);});
if (!pool.length) return;
var timed = pool.filter(function (e) { return e.req && e.req.at;});
var ev = null;
if (timed.length) ev = timed[0]; // 年表イベントは時期が来たら確実に発生
else if (R() < 0.45) ev = pick(pool);
if (!ev) return;
st.firedSpot[ev.id] = true;
var text = fillSenpai(st, ev.text);
if (ev.choices) {
st.pendingSpot = { id: ev.id, title: ev.title, text: text };
out.notices.push({ kind: 'spotChoice', title: ev.title, text: text,
choices: ev.choices.map(function (c) { return c.label;})});
return;
}
var res = applyMonthlyFx(st, ev.fx);
var body = text;
if (res.fatigueHit) body += '\nだが、体は悲鳴を上げていた。翌月は疲労が抜けず、練習ができない。';
if (res.notes.length) body += '\n（' + res.notes.join('、') + '）';
out.notices.push({ kind: 'spot', title: ev.title, text: body });
pushHistory(st, '【' + ev.title + '】' + (res.notes.length? '（' + res.notes.join('、') + '）': ''));
}
function resolveSpotChoice(st, idx) {
var pend = st.pendingSpot;
if (!pend) return { lines: []};
st.pendingSpot = null;
var ev = null;
spotEventsData().forEach(function (e) { if (e.id === pend.id) ev = e;});
if (!ev ||!ev.choices ||!ev.choices[idx]) return { lines: []};
var c = ev.choices[idx];
var res = applyMonthlyFx(st, c.fx);
var lines = [fillSenpai(st, c.text)];
if (res.fatigueHit) lines.push('だが、体は悲鳴を上げていた。翌月は疲労が抜けず、練習ができない。');
if (res.notes.length) lines.push('（' + res.notes.join('、') + '）');
pushHistory(st, '【' + ev.title + '】' + c.label + 'を選んだ。');
return { lines: lines};
}
// 潜在能力のヒント（数値は出さず、方向だけを文章化する）
var PW_POTENTIAL_PHRASES = {
hp: '体そのものが頑丈そうだ', sta: 'スタミナには底力がありそうだ', dur: '打たれ強さは本物になりそうだ',
pow: 'パワーは本物になりそうだ', spd: '足の速さが武器になりそうだ', stand: '打撃が得意のようだ',
throw: '投げ技に光るものがありそうだ', ground: '寝技のセンスがありそうだ',
cha: '客を惹きつける華がありそうだ', brain: 'プロレスの流れを読む目がありそうだ'
};
function potentialHints(st) {
var pot = st.player.potential || {};
var keys = PW_STAT_KEYS.slice().sort(function (a, b) { return (pot[b] || 0) - (pot[a] || 0);});
var hints = [];
for (var i = 0; i < keys.length && hints.length < 2; i++) {
if ((pot[keys[i]] || 0) >= 68) hints.push(PW_POTENTIAL_PHRASES[keys[i]]);
}
if (!hints.length) hints.push('際立った武器はまだ見えない。努力で作っていくタイプかもしれない');
return hints;
}

// ---------- 練習 ----------
function applyTraining(st, menuId, out) {
var menu = TRAIN[menuId];
if (!menu) return { lines: ['知らない練習メニューだ。']};
var age = playerAge(st);
var ageF = age <= 25? 1.2: age <= 30? 1.0: age <= 34? 0.7: 0.4;
var ctxF = st.phase === 'rookie'? 1.3: st.phase === 'entry'? 0.9: 1.0;
var genF = st.player.genius? 1.6: 1.0;
var gained = [], cappedNames = [], wallNames = [], brainCap = false;
for (var k in menu.gains) {
var cur = st.player.stats[k];
var dim = cur >= 85? 0.15: cur >= 75? 0.35: cur >= 65? 0.6: 1;
var amt = Math.max(0, Math.round(menu.gains[k] * ageF * ctxF * genF * dim + (R() - 0.3)));
if (amt > 0) {
var dTr = growStat(st, k, amt);
if (dTr > 0) gained.push(g.PW_STAT_NAMES[k] + '+' + dTr);
}
// 天井（潜在能力）に達している能力は「伸びが三分の一」の域として知らせる。
// 本当の限界（天井+40）に達した能力は「壁」として別に知らせる。
// プロレス脳だけは例外：天井から先は練習では伸びない（試合でのみ突破できる）
if (k === 'brain' && st.player.potential && st.player.potential[k] != null && st.player.stats[k] >= st.player.potential[k]) brainCap = true;
else if (st.player.stats[k] >= trueCapOf(st, k)) wallNames.push(g.PW_STAT_NAMES[k]);
else if (st.player.potential && st.player.potential[k] != null && st.player.stats[k] >= st.player.potential[k]) cappedNames.push(g.PW_STAT_NAMES[k]);
}
var lines = [menu.name + 'に励んだ。' + (gained.length? '（' + gained.join('、') + '）': '（伸びは感じなかった）')];
if (cappedNames.length) lines.push('（' + cappedNames.join('、') + 'は才能の限界に達した。ここから先の伸びは三分の一になるが、諦めなければまだ伸びる）');
if (brainCap) lines.push('（プロレス脳は才能の限界に達した。練習ではもう伸びない。この先は、リングに上がって試合を重ねることでしか開けない）');
if (wallNames.length) lines.push('（' + wallNames.join('、') + 'は努力だけでは超えられない壁に達した。限界突破の機会を待つしかない）');
if (R() < 0.008) { // 練習中の小怪我
st.player.injury = Math.max(st.player.injury, ri(1, 2) * 2);
st.player.injuryCount++;
lines.push('⚠ 練習中に痛めた。全治約' + Math.ceil(st.player.injury / 2) + 'ヶ月。');
}
return { lines: lines};
}

// ---------- 移籍のファン減（v1.4） ----------
// 自発的移籍ではファンが50%減る。ただしカリスマが高いほど減りは少ない。
// 減少率 = 50% × (1 − カリスマ/250)。カリスマ50で40%減、99で約30%減。
// 団体解散・分裂による必須移籍（mustTransfer）では減らない。
function transferLossRate(st) { return 0.5 * (1 - st.player.stats.cha / 250);}
function transferFanAfter(st) { return Math.floor(st.player.fans * (1 - transferLossRate(st))); }

// ---------- メインの行動処理 ----------
function doAction(st, action) {
var out = { lines: [], notices: []};
syncNpcMoves(st);
syncNpcRetire(st);
ensureHp(st);
var abs = absOf(st.date.y, st.date.m);
function consume() { advancePeriod(st, out);}
switch (action.type) {
case 'train': {
if (isFatigued(st)) { out.lines = ['体に疲労が残っていて、練習ができない。休養するか、試合で体を動かすしかない。']; break;}
if (hpNow(st) < PW_TRAIN_COST) { out.lines = ['HP（行動力）が足りない。これ以上は体が持たない。休養して回復するしかない。（HP ' + hpNow(st) + '／練習には' + PW_TRAIN_COST + '必要）']; break;}
var t = applyTraining(st, action.menu, out);
st.player.hpNow = hpNow(st) - PW_TRAIN_COST;
out.lines = t.lines; consume(); break;
}
case 'rest': {
var before = hpNow(st);
st.player.hpNow = Math.min(hpMax(st), before + PW_REST_HEAL);
var healed = st.player.hpNow - before;
out.lines = ['体を休めた。コンディションを整える。' + (healed > 0? '（HP +' + healed + ' → ' + st.player.hpNow + '）': '（HPは満タンだ）')];
consume(); break;
}
case 'rehab': {
if (hpNow(st) < PW_TRAIN_COST) { out.lines = ['HP（行動力）が足りない。リハビリも体力仕事だ。安静にして回復を待とう。（HP ' + hpNow(st) + '）']; break;}
if (st.player.injury > 0 && R() < 0.25) st.player.injury = Math.max(0, st.player.injury - 1);
var t2 = applyTraining(st, 'dur', out);
st.player.hpNow = hpNow(st) - PW_TRAIN_COST;
out.lines = ['リハビリに励んだ。' + t2.lines[0]];
consume(); break;
}
case 'match': {
if (st.phase === 'rookie') { out.lines = ['まだデビューしていない。新弟子は練習あるのみ。']; break; }
if (st.phase !== 'active' && st.phase !== 'mexico') { out.lines = ['今は試合ができない。']; break; }
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。']; break;}
if (st.mustTransfer) { out.lines = ['所属団体がない。移籍先を決めなければならない。']; break;}
var opp = pickOpponent(st);
var kind = 'normal';
if (st.feud) kind = 'feud';
var wasChamp = st.player.isChampion;
var defense = wasChamp && kind === 'normal' && R() < 0.15;
if (defense) { var droster = rosterOf(st, st.promotionId); if (droster.length) opp = weightedWrestler(droster, PROMOS[st.promotionId].style); }
var res = resolveMatch(st, opp, kind);
out.lines = res.lines; out.beats = res.beats;
if (defense) {
out.lines.splice(1, 0, '（王座防衛戦）');
if (res.win) { st.player.titleDefenses++; out.lines.push('王座を防衛した！（防衛' + st.player.titleDefenses + '回）');}
else if (!res.draw) { loseTitle(st, opp); out.lines.push('王座から陥落した……。');}
}
if (st.feud) {
st.feud.left--;
if (st.feud.left <= 0) {
out.lines.push('抗争に区切りがついた。' + st.feud.target + 'との戦いは、キャリアに刻まれた。');
pushHistory(st, st.feud.target + 'との抗争が決着。');
st.feud = null;
}
}
consume(); break;
}
case 'title': {
var promo = PROMOS[st.promotionId];
if (st.phase !== 'active') { out.lines = ['今は王座に挑戦できない。']; break; }
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。']; break;}
if (st.player.isChampion) { out.lines = ['既に王者だ。防衛は通常の試合で回ってくる。']; break;}
if (st.player.fans < promo.titleGate) { out.lines = ['実績（人気）が足りない。ファン' + promo.titleGate + '人以上で挑戦権が得られる。（現在' + st.player.fans + '）']; break;}
if (abs - st.player.lastTitleAbs < 9) { out.lines = ['王座戦の間隔が近すぎる。少し時間を置こう。']; break;}
var champName = st.champions[st.promotionId];
var champ = champName? wrestlers().filter(function (w) { return w.name === champName;})[0]: null;
var vacant =!champ;
if (vacant) { // 空位の場合は王座決定戦：団体のエース格とベルトを争う
var vroster = rosterOf(st, st.promotionId);
champ = vroster.filter(function (w) { return w.ace; })[0] || (vroster.length? weightedWrestler(vroster, promo.style): null);
if (!champ) { out.lines = ['王座は空位だが、決定戦の相手もいない。']; break;}
champName = champ.name;
}
st.player.lastTitleAbs = abs;
var r2 = resolveMatch(st, champ, 'title');
out.lines = r2.lines; out.beats = r2.beats;
if (vacant) out.lines.splice(1, 0, '（空位の' + promo.title + '王座決定戦）');
if (r2.win) {
st.champions[st.promotionId] = 'PLAYER';
st.player.isChampion = true; st.player.titlesWon++;
st.player.fans += 150;
out.lines.push('🏆 ' + promo.title + 'を獲得した！！　団体の頂点に立った。');
pushHistory(st, promo.title + 'を獲得。' + champName + 'を破って頂点に立った。');
} else {
if (vacant) { st.champions[st.promotionId] = champName; out.lines.push('王座決定戦は' + champName + 'が制し、新王者になった。');}
pushHistory(st, promo.title + 'に挑戦し、' + champName + 'に敗れた。');
}
consume(); break;
}
case 'feudStart': {
if (st.phase !== 'active') { out.lines = ['今は抗争を始められない。']; break; }
if (st.feud) { out.lines = ['既に抗争中だ。']; break;}
if (isRetired(st, action.target)) { out.lines = [action.target + 'は既に表舞台を去っている。抗争の相手にはならない。']; break;}
st.feud = { target: action.target, left: 3};
out.lines = [action.target + 'との抗争が始まった。3戦で決着をつける。'];
pushHistory(st, action.target + 'との抗争開始。');
consume(); break;
}
case 'vt': {
if (st.phase !== 'active') { out.lines = ['今はVTに出られない。']; break; }
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。']; break;}
if (abs - st.player.lastVtAbs < 3) { out.lines = ['VTの間隔が近すぎる。']; break;}
st.player.lastVtAbs = abs;
var vopp = pick(g.PW_VT_OPPONENTS);
var scaled = { name: vopp.name, stats: {}};
var yrBoost = clamp((st.date.y - 1997) * 1.5, 0, 12);
for (var k2 in vopp.stats) scaled.stats[k2] = clamp(Math.round(vopp.stats[k2] + yrBoost), 5, 99);
var r3 = resolveMatch(st, scaled, 'vt');
out.lines = r3.lines; out.beats = r3.beats;
if (r3.win) { st.player.vtWins++; pushHistory(st, '異種格闘技戦で ' + vopp.name + ' に勝利。');}
else { st.player.vtLosses++; pushHistory(st, '異種格闘技戦で ' + vopp.name + ' に敗北。');}
consume(); break;
}
case 'vtAccept': {
if (!st.pendingNomination) { out.lines = ['指名は来ていない。']; break;}
st.pendingNomination = false;
out.lines = ['象徴の指名を受けた。逃げ場はない。'];
var saveAbs = st.player.lastVtAbs; st.player.lastVtAbs = -99;
var rr = doAction(st, { type: 'vt'});
st.player.lastVtAbs = Math.max(saveAbs, st.player.lastVtAbs);
out.lines = out.lines.concat(rr.lines); out.notices = out.notices.concat(rr.notices);
if (rr.beats) out.beats = rr.beats;
break;
}
case 'transfer': {
if (st.phase !== 'active' && !st.mustTransfer) { out.lines = ['今は移籍できない。']; break; }
var dest = PROMOS[action.to];
if (!dest || action.to === st.promotionId) { out.lines = ['移籍先が不正だ。']; break;}
var dmap = dissolveAbs();
if (dmap[action.to] && absOf(st.date.y, st.date.m) > dmap[action.to]) { out.lines = [dest.name + 'は既に活動を終えている。']; break;}
var waived = st.mustTransfer;
var gate = dest.transferGate;
if (!waived && st.player.fans < gate &&!(dest.region === 'overseas' && st.player.titlesWon > 0)) {
out.lines = ['実績（人気）が足りない。' + dest.name + 'への移籍にはファン' + gate + '人が目安だ。（現在' + st.player.fans + '）']; break;
}
if (!waived && abs - st.player.lastTransferAbs < 3) { out.lines = ['移籍の間隔が近すぎる。']; break;}
if (st.player.isChampion) { vacateTitle(st); out.lines.push('王座を返上した。');}
var from = PROMOS[st.promotionId];
st.promotionId = action.to;
st.player.lastTransferAbs = abs;
if (!waived) { // 自発的移籍はファンの恨みを買う（必須移籍は減らない）
var fansBefore = st.player.fans;
st.player.fans = transferFanAfter(st);
if (st.player.fans < fansBefore) out.lines.push('移籍への反発で、ファンが離れた。（ファン ' + fansBefore + ' → ' + st.player.fans + '）');
}
st.mustTransfer = false;
out.lines.push((from? from.name + 'を離れ、': '') + dest.name + 'へ移籍した。新しい空気、新しい評価軸が待っている。');
pushHistory(st, dest.name + 'へ移籍。');
consume(); break;
}
case 'retire': {
if (abs < absOf(g.PW_RETIRE_CHOICE_FROM.y, g.PW_RETIRE_CHOICE_FROM.m)) { out.lines = ['まだ引退は早い。']; break;}
st.phase = 'retirement';
out.lines = ['引退を決めた。最後の試合――引退試合が組まれる。'];
out.notices.push({ kind: 'retire', title: '引退表明', text: '引退を表明した。引退試合のリングが待っている。'});
consume(); break;
}
default:
out.lines = ['不明な行動だ。'];
}
return out;
}
function loseTitle(st, opp) {
st.champions[st.promotionId] = opp.name;
st.player.isChampion = false;
}
function vacateTitle(st) {
var roster = rosterOf(st, st.promotionId);
var ace = roster.filter(function (w) { return w.ace;})[0] || roster[0];
if (ace) st.champions[st.promotionId] = ace.name;
st.player.isChampion = false;
}
// 分裂イベントの選択（時間は進まない）
function handleSplit(st, leave) {
var scope = st.pendingSplit; st.pendingSplit = null;
if (!scope) return { lines: []};
if (leave) {
st.mustTransfer = true;
st.player.fans = Math.floor(st.player.fans * 1.1);
pushHistory(st, '分裂で団体を離れた。新天地を探す。');
return { lines: ['袂を分かった。旗揚げメンバーとして新天地を目指す。移籍先を選ぼう。']};
}
pushHistory(st, '分裂でも団体に残った。');
return { lines: ['残る道を選んだ。残留組の中心として、団体の再建を背負う。']};
}
function refuseNomination(st) {
st.pendingNomination = false;
st.nominationCooldownAbs = absOf(st.date.y, st.date.m) + 6;
st.player.fans = Math.floor(st.player.fans * 0.98);
return { lines: ['指名を断った。控室の空気が、少し冷たくなった気がした。']};
}

// ---------- 引退試合とその後 ----------
function doRetirementMatch(st) {
var roster = rosterOf(st, st.promotionId);
var opp = roster.filter(function (w) { return w.ace;})[0] || roster[0] ||
{ name: '若き挑戦者', stats: { hp: 70, sta: 70, dur: 70, pow: 70, spd: 70, stand: 70, throw: 70, ground: 70, cha: 70, brain: 70}};
var res = resolveMatch(st, opp, 'retirement');
st.retireMatchDone = true;
st.phase = 'finished';
pushHistory(st, '引退試合。対 ' + opp.name + '。' + (res.win? '有終の勝利。': '敗れたが、リングに悔いはない。'));
return res;
}
function pickAfterlife(st) {
var p = st.player;
var yrs = function (pid) { return p.promMonths[pid] || 0;};
var ukeiYrs = yrs('ufw') + yrs('rings') + yrs('pancrase') + yrs('fujihara');
var indieYrs = yrs('wra') + yrs('michinoku');
var fwmYrs = yrs('fwm');
var patterns = [
{ id: 'legend', pri: 100, ok: function () { return (p.titlesWon >= 3 || p.titleDefenses >= 8) && p.peakFans >= 15000;},
title: '解説者・団体の顔', text: '引退後は解説者として、そして団体の顔として生きていく。大きな大会のたびに、あの時代を知る男として声がかかる。リングを降りても、プロレスの真ん中に居続けた。'},
{ id: 'champion', pri: 90, ok: function () { return p.titlesWon >= 1;},
title: '道場主・若手の育成者', text: '王座を巻いた男の後半生は、道場の主になった。自分の受けた理不尽も優しさも、全部を若い新弟子たちに返していく。「入門したら全員一緒だ」と笑うのが口癖になった。'},
{ id: 'vt', pri: 80, ok: function () { return p.vtWins >= 4;},
title: '格闘技ジムの経営者', text: '真剣勝負のリングで名を上げた男は、格闘技ジムを開いた。プロレスラーと格闘家の両方から門を叩かれる、時代の橋渡しのような存在になった。'},
{ id: 'mexico', pri: 75, ok: function () { return!!p.reverseImport || yrs('clml') >= 36;},
title: 'ルチャの伝道師', text: 'メキシコに縁を持った人生は、引退後も海を越えた。日本とメキシコの橋渡しとして若手をアレナへ送り込み、自分も年に一度は聖地の空気を吸いに行く。'},
{ id: 'death', pri: 70, ok: function () { return fwmYrs >= 48;},
title: 'デスマッチの語り部', text: '爆破の煙の中で青春を燃やした男は、その時代の語り部になった。若いファンが「あの頃」の話を聞きに来る。体の傷は勲章として、全部笑い話に変えていく。'},
{ id: 'indie', pri: 65, ok: function () { return indieYrs >= 72;},
title: '地元密着のプロモーター', text: 'インディーで長く生きた男は、地元のプロモーターになった。小さな体育館を満員にする喜びを知っている人間は、強い。町の祭りにリングが立つたび、自分の現役時代を思い出す。'},
{ id: 'popular', pri: 60, ok: function () { return p.peakFans >= 4000;},
title: '人気者の解説者', text: '王座には届かなくても、愛された男には居場所がある。解説席とバラエティで「あの選手は面白かった」と言われ続ける後半生。プロレス脳は、リングの外でも武器になった。'},
{ id: 'trainer', pri: 50, ok: function () { return p.injuryCount >= 11;},
title: 'トレーナー・リハビリの指導者', text: '怪我と付き合い続けたキャリアは、体の専門知識に変わった。若い選手の故障を未然に防ぐトレーナーとして、第二の人生でもリングのそばにいる。'},
{ id: 'ukei', pri: 40, ok: function () { return ukeiYrs >= 96 && p.vtLosses > p.vtWins;},
title: '静かな道場の師範', text: '「最強」を追い続けた年月は、静かな道場に帰着した。勝ち負けの先にあるものを、少数の弟子たちにだけ伝えていく。'},
{ id: 'salaryman', pri: 0, ok: function () { return true;},
title: '会社員、そして週末のリング', text: '引退後は普通の会社員になった。だが週末は草プロレスのリングに、今もひょっこり上がる。20年の現役生活は、履歴書には書けないけれど、確かに人生の真ん中にあった。'}
];
patterns.sort(function (a, b) { return b.pri - a.pri;});
for (var i = 0; i < patterns.length; i++) if (patterns[i].ok()) return patterns[i];
return patterns[patterns.length - 1];
}

var PWEngine = {
createPlayer: createPlayer, testInfo: testInfo, attemptTest: attemptTest,
acceptScout: acceptScout, takeMexicoRoute: takeMexicoRoute, mexicoChoice: mexicoChoice,
doAction: doAction, handleSplit: handleSplit, refuseNomination: refuseNomination,
resolveMonthlyChoice: resolveMonthlyChoice, resolveSpotChoice: resolveSpotChoice,
potentialHints: potentialHints, isFatigued: isFatigued,
hpNow: hpNow, hpMax: hpMax, transferFanAfter: transferFanAfter, transferLossRate: transferLossRate,
doRetirementMatch: doRetirementMatch, pickAfterlife: pickAfterlife,
rosterOf: rosterOf, effPromo: effPromo, isRetired: isRetired,
playerAge: playerAge, composite: composite, dateStr: dateStr, dateStrM: dateStrM,
setRng: function (fn) { R = fn;}
};
g.PWEngine = PWEngine;
if (typeof module!== 'undefined' && module.exports) module.exports = PWEngine;
})(typeof window!== 'undefined'? window: globalThis);
