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
{ y: 1990, m: 12, scope: 'uwf', kind: 'dissolve', title: 'UWF解散', text: 'UWFが解散を発表した。前田月明は新団体「リングズ」の旗揚げを、高田延彦は「UFWインターナショナル」の旗揚げを、藤腹喜明は「藤腹組」の旗揚げを、それぞれ宣言している。'},
{ y: 1996, m: 12, scope: 'ufw', kind: 'dissolve', title: 'UFWインターナショナル解散', text: '後楽園ホールで最終興行が開かれ、UFWインターナショナルは解散した。'},
{ y: 1996, m: 12, scope: 'fujihara', kind: 'dissolve', title: '藤腹組、看板を下ろす', text: '藤腹組が正式に活動を終え、看板を下ろした。'},
{ y: 1997, m: 10, scope: 'world', kind: 'world', title: 'グレイシーショック', text: '東京ドームの総合格闘技イベントで、グレイシー一族の最強の男が高田伸彦を腕ひしぎ十字固めで破った。プロレスは本当に強いのか――全団体の控室に、重い空気が流れ始める。'},
{ y: 2002, m: 2, scope: 'rings', kind: 'dissolve', title: 'リングズ活動停止', text: 'リングズ最終興行が横浜で行われ、同日をもってリングズは活動を停止した。'}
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
syncNpcMoves(st);
// 物語側の上書き（設立団体についてきた選手など）は、史実の移籍より優先する
if (st.npcOverrides && st.npcOverrides[w.name]) return st.npcOverrides[w.name];
return (st.npcMoves && st.npcMoves[w.name]) || w.promotion;
}

// ---------- プレイヤー設立団体（新団体設立＋ついてくる選手） ----------
// 設立した団体は固定ID 'own' で扱う。PW_PROMOTIONS は静的データなので、
// 動的団体の定義は state.ownPromo から都度組み立て、promoDef 経由で引く。
var OWN_PID = 'own';
function ownPromoDef(st) {
if (!st || !st.ownPromo) return null;
var o = st.ownPromo;
var nf = (o.followers || []).length;
return {
name: o.name, short: o.short, style: 'ukei', tier: 2, region: 'domestic', playable: true, noJoin: true, own: true,
axisWin: 0.8, title: o.title, color: o.color,
titleGate: 1000, transferGate: 0,
desc: '自分の旗を掲げた団体。' + o.foundedY + '年' + o.foundedM + '月に旗揚げ。' +
(nf? '旗揚げについてきた選手は ' + nf + '人。': 'ついてきた選手はいなかったが、無名の若手たちが集まった。') +
'小さな団体だが、歴史はここから自分で書く。'
};
}
function promoDef(st, pid) {
if (pid === OWN_PID) return ownPromoDef(st);
return PROMOS[pid] || null;
}

// 自発的な旗揚げの条件（所属団体が潰れたときの必須移籍では、この条件を問わず選べる）
var PW_FOUND_REQ = { fans: 8000, careerMonths: 96, titles: 1 }; // ファン8,000人以上／デビュー8年以上／王座獲得経験
function canFoundPromo(st) {
if (!st || st.ownPromo) return false;
if (st.phase!== 'active' ||!st.debutAbs) return false;
if (absOf(st.date.y, st.date.m) - st.debutAbs < PW_FOUND_REQ.careerMonths) return false;
if (st.player.fans < PW_FOUND_REQ.fans) return false;
if ((st.player.titlesWon || 0) < PW_FOUND_REQ.titles) return false;
return true;
}
function foundReqText(st) {
var lack = [];
if (!st.debutAbs || absOf(st.date.y, st.date.m) - st.debutAbs < PW_FOUND_REQ.careerMonths) lack.push('デビュー8年以上のキャリア');
if (st.player.fans < PW_FOUND_REQ.fans) lack.push('ファン8,000人以上の人気（現在' + st.player.fans + '人）');
if ((st.player.titlesWon || 0) < PW_FOUND_REQ.titles) lack.push('王座を獲った実績');
return '自分の団体を旗揚げするには、まだ足りないものがある。必要なのは――' + lack.join('／') + '。';
}
// 団体名は主人公の名前から自動で付ける（藤腹組のような「名前＋組」系を中心に、既存の団体名と並んで浮かない形）
function buildOwnPromo(st) {
var pn = st.player.name;
var patterns = [
{ name: pn + '組', short: pn + '組', title: pn + '杯王座' },
{ name: '道場 ' + pn, short: pn + '道場', title: '無差別級王座' },
{ name: pn + 'プロレス', short: pn + 'プロレス', title: pn + '認定ヘビー級王座' },
{ name: 'TEAM ' + pn, short: 'TEAM ' + pn, title: '無差別級王座' }
];
var pat = patterns[ri(0, patterns.length - 1)];
var colors = ['#922b21', '#1a5276', '#7d6608', '#4a235a', '#935116', '#0e6655'];
return { name: pat.name, short: pat.short, title: pat.title, color: colors[ri(0, colors.length - 1)] };
}
// ついてくる選手の判定：カリスマを主軸に、プロレス脳と実績（王座経験・人気）を加えた「人望」で決まる。
// 若手・中堅ほどついてきやすく、エース格と現王者は腰が重い（カリスマが非常に高い場合は別）。
// pool は「同じ団体にいた選手（フリーの場合はブライドのリングを共にした選手）」のロスター。
function rollFollowers(st, pool, champPid) {
if (!pool || !pool.length) return [];
var cha = st.player.stats.cha, brain = st.player.stats.brain;
var score = cha * 0.7 + brain * 0.3 + (st.player.titlesWon || 0) * 4 + Math.min(10, (st.player.peakFans || 0) / 1000);
var comps = pool.map(function (w) { return composite(effStats(st, w), 'ukei'); });
var out = [];
pool.forEach(function (w, i) {
if (out.length >= 6) return; // ついてくるのは最大6人まで
var need = 48 + (comps[i] - 50) * 0.5; // 強い選手ほど、簡単にはついてこない
if (w.ace) need += 24;
if (st.champions[champPid] === w.name) need += 10;
var p = clamp((score - need) / 90, 0.02, 0.92);
if (cha >= 85 && w.ace) p = Math.max(p, 0.45); // カリスマが非常に高ければ、エース格の心も動く
if (R() < p) out.push(w.name);
});
return out;
}
// 設立団体に集まる無名の若手。実在選手・若手ライバルと名前が被らないよう生成する
var PW_OWN_MEMBER_NAMES = ['大河原誠', '霧島隼人', '天城亮', '黒瀬丈', '真島圭', '荒巻徹', '瀬戸直樹', '榊涼介', '鬼塚蓮', '早乙女翔'];
function genOwnMembers(st, count) {
var used = {};
wrestlers().forEach(function (w) { used[w.name] = true; });
PW_YOUNG_NAMES.forEach(function (n) { used[n] = true; });
if (st.player.youngRival) used[st.player.youngRival.name] = true;
used[st.player.name] = true;
var pool = PW_OWN_MEMBER_NAMES.filter(function (n) { return!used[n]; });
var members = [];
while (members.length < count && pool.length) {
var name = pool.splice(ri(0, pool.length - 1), 1)[0];
var base = ri(42, 58), stats = {};
PW_STAT_KEYS.forEach(function (k) { stats[k] = clamp(base + ri(-8, 8), 30, 70); });
members.push({ name: name, stats: stats, ownGeneric: true });
}
if (members.length) { // 一番強い若手を、旗揚げ団体のエース格（看板）として立てる
var best = members[0], bc = -1;
members.forEach(function (m) { var c = composite(m.stats, 'ukei'); if (c > bc) { bc = c; best = m; } });
best.ace = true;
}
return members;
}
// 旗揚げの実行。waived=true は所属団体が潰れた必須移籍の分岐（条件を問わず、ファンも減らない）
function foundPromotion(st, out, waived) {
var abs = absOf(st.date.y, st.date.m);
var fromPid = st.promotionId;
var fromDef = fromPid? promoDef(st, fromPid): null;
// ついてくる選手の母集団：同じ団体の選手。フリーには仲間がいないので、ブライドのリングを共にした選手が対象
var poolPid = fromPid === 'free'? 'bride': fromPid;
var followers = fromPid? rollFollowers(st, rosterOf(st, poolPid), poolPid): [];
if (st.player.isChampion) { vacateTitle(st); out.lines.push('保持していたベルトは、旗を上げる前に団体へ返上した。'); }
if (fromPid && st.player.acePromo === fromPid) st.player.acePromo = null;
var built = buildOwnPromo(st);
st.ownPromo = { name: built.name, short: built.short, title: built.title, color: built.color,
foundedAbs: abs, foundedY: st.date.y, foundedM: st.date.m, fromPid: fromPid || null, followers: followers.slice() };
if (!st.npcOverrides) st.npcOverrides = {};
followers.forEach(function (n) { st.npcOverrides[n] = OWN_PID; }); // 以後の史実移籍より、設立の物語を優先する
st.ownMembers = genOwnMembers(st, followers.length >= 4? 3: followers.length > 0? 4: 5);
st.champions[OWN_PID] = null; // 新団体の王座は空位から始まる
st.promotionId = OWN_PID;
st.mustTransfer = false;
st.tourney = null;
st.player.lastTransferAbs = abs;
if (waived) out.lines.push((fromDef? fromDef.name + 'が活動を終えた。': '所属を失った。') + '拾ってくれる団体を待つ道もあった。だが、選んだのは自分で旗を上げる道だった。');
else out.lines.push('他所の看板で戦う年月は、もう十分だった。自分の旗を上げる時が来た。');
out.lines.push('旗揚げ会見。集まった報道陣の前で、新団体の名前が発表された。――「' + built.name + '」。');
if (followers.length) out.lines.push('同じ釜の飯を食った仲間が、ついてきた。' + followers.join('、') + '。旗揚げのリングに、知った顔が並ぶ。');
else out.lines.push('ついてくる選手は、いなかった。それでも旗は上がる。集まったのは、無名の若手たちだ。');
out.lines.push('旗揚げ興行の夜。客席は満員とは言えない。それでも、ゴングが鳴った瞬間の熱は本物だった。この小さな団体が、自分の居場所になる。');
out.lines.push('団体の頂点として「' + built.title + '」を新設した。初代王者の座は、まだ空いている。');
if (!waived) { // 自発的な独立は、自発的移籍と同じくファンの反発を買う
var fansBefore = st.player.fans;
st.player.fans = transferFanAfter(st);
if (st.player.fans < fansBefore) out.lines.push('独立への反発で、ファンが離れた。（ファン ' + fansBefore + ' → ' + st.player.fans + '）');
}
pushHistory(st, '新団体「' + built.name + '」を旗揚げ。' + (followers.length? 'ついてきたのは ' + followers.join('、') + '。': 'ついてきた選手はいなかった。'));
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
var abs = absOf(st.date.y, st.date.m);
var list = wrestlers().filter(function (w) {
if (effPromo(st, w)!== pid || st.npcRetired[w.name]) return false;
// appear（登場年月）がある選手は、その年月になるまで現れない（桜庭の1993年デビュー等）
if (w.appear && absOf(w.appear.y, w.appear.m) > abs) return false;
return true;
});
// 設立団体のロスターには、生成した無名の若手（ownMembers）も並ぶ
if (pid === OWN_PID && st.ownMembers) st.ownMembers.forEach(function (m) { list.push(m); });
return list;
}

// ---------- 団体の「今」：旗揚げ前／現役／解散済み ----------
// founded（data.js）があれば、その年月より前は団体として存在しない。
// 解散は events の kind:'dissolve' の年月（dissolveAbs）で判定する。
function promoFoundedAbs(pid) {
var p = PROMOS[pid];
return (p && p.founded)? absOf(p.founded.y, p.founded.m): -Infinity;
}
function promoState(st, pid) {
if (pid === OWN_PID) { // プレイヤー設立団体：旗揚げ前は存在せず、解散もしない
if (!st.ownPromo) return 'gone';
return absOf(st.date.y, st.date.m) >= st.ownPromo.foundedAbs? 'active': 'unfounded';
}
var p = PROMOS[pid];
if (!p) return 'gone';
var abs = absOf(st.date.y, st.date.m);
if (abs < promoFoundedAbs(pid)) return 'unfounded';
var d = dissolveAbs()[pid];
if (d !== undefined && abs >= d) return 'dissolved';
return 'active';
}
// 入門先として選べるか：U系（playable）で、旗揚げ済み・未解散の団体だけ。
// ただし入門フェーズでUWF解散後に限り、後継3団体（＋旗揚げ後のバンクラス）への入門を許す
// （分裂の選択で行き先を決めた練習生が、旗揚げを待って入門する形）。
function joinablePromos(st) {
var abs = absOf(st.date.y, st.date.m);
return Object.keys(PROMOS).filter(function (pid) {
var p = PROMOS[pid];
if (!p.playable || p.noJoin) return false; // ブライド・フリーは入門先にはならない（移籍でのみ所属する）
if (promoState(st, pid) === 'active') return true;
if (st.phase === 'entry' && st.dissolved.uwf && abs >= promoFoundedAbs(pid) && promoState(st, pid)!== 'dissolved') return true;
return false;
});
}
// 移籍先として選べるか：U系（playable）で、旗揚げ済み・未解散・現在と別の団体
function transferablePromos(st) {
var list = Object.keys(PROMOS).filter(function (pid) {
return PROMOS[pid].playable && pid!== st.promotionId && promoState(st, pid) === 'active';
});
// 設立した自分の団体も、一度離れたら移籍先として戻れる
if (st.ownPromo && st.promotionId!== OWN_PID && promoState(st, OWN_PID) === 'active') list.push(OWN_PID);
return list;
}

// ---------- NPC選手の能力の時代変化（覚醒・衰え・復活） ----------
// data.js の PW_STAT_PHASES（名前→[{from, tag, stats}]）を、npcMoves と同じ再構築方式で
// 現在日付まで適用し、state.npcPhases（名前→{stats, tag}）に保持する。旧セーブでも日付から復元できる。
// stats は base への部分上書きで、複数の段階は時系列順に重なる（小橋の段階的上昇など）。
function syncNpcPhases(st) {
var abs = absOf(st.date.y, st.date.m);
if (st._phaseAbs === abs && st.npcPhases) return;
st._phaseAbs = abs;
var phases = g.PW_STAT_PHASES || {};
var map = {};
wrestlers().concat(freelancers()).forEach(function (w) {
var list = phases[w.name];
if (!list) return;
var merged = null, tag = null;
list.forEach(function (ph) {
if (absOf(ph.from.y, ph.from.m) <= abs) {
if (!merged) merged = Object.assign({}, w.stats);
Object.assign(merged, ph.stats);
tag = ph.tag;
}
});
if (merged) map[w.name] = { stats: merged, tag: tag };
});
st.npcPhases = map;
}
// 選手の「今の」能力値（時代変化を反映）。フェイズ対象外の選手は base のまま
function effStats(st, w) {
if (!w) return {};
syncNpcPhases(st);
var e = st.npcPhases && st.npcPhases[w.name];
return e? e.stats: w.stats;
}
// 現在その選手が覚醒・衰え等の途上にある場合、その一言（tag）を返す。なければ null
function phaseTagOf(st, name) {
syncNpcPhases(st);
var e = st.npcPhases && st.npcPhases[name];
return e? e.tag: null;
}

// ---------- ブライド（総合格闘技の舞台） ----------
function brideFounded(st) {
var f = (g.PW_BRIDE || {}).founded || { y: 1997, m: 10 };
return absOf(st.date.y, st.date.m) >= absOf(f.y, f.m);
}
function bridePool(st) { return rosterOf(st, 'bride'); }
// ---------- フリー参戦の格闘家プール（wrestlers.js の PW_FREELANCE） ----------
// どの団体の現役ロスターにも属さず、活動年代の窓（from〜to）の中だけで、
// 客演の対戦相手として現れる。状態を持たないので旧セーブでも日付から復元できる。
function freelancers() { return g.PW_FREELANCE || []; }
function freelanceActive(st, f) {
var abs = absOf(st.date.y, st.date.m);
if (f.from && abs < absOf(f.from.y, f.from.m)) return false;
if (f.to && abs > absOf(f.to.y, f.to.m)) return false;
return true;
}
// 舞台プールへの参加（key: 'bride'／'ufs'／'deep'／'heroz'／'ufo'／'pancrase'）
function freelancePool(st, key) {
return freelancers().filter(function (f) { return freelanceActive(st, f) && (f.pools || []).indexOf(key) >= 0; });
}
// その団体のリングにフリー参戦してくる選手たち（通常試合の客演枠）
function guestPool(st, pid) {
return freelancers().filter(function (f) { return freelanceActive(st, f) && f.guest === pid; });
}
// ブライドのリングの相手プール全体（所属ファイター＋フリー参戦の格闘家）
function mmaPool(st) { return bridePool(st).concat(freelancePool(st, 'bride')); }
// 王座の所属先：フリーの選手が保持・挑戦できる王座はブライド王座だけなので、
// 王座まわりの処理（防衛戦・陥落・返上・表彰）では所属の読み替えにこれを使う。
function titlePidOf(st) { return st.promotionId === 'free'? 'bride': st.promotionId;}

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
version: g.PW_SAVE_VERSION || 2,
date: { y: g.PW_START.y, m: g.PW_START.m, t: 0},
phase: 'entry', // entry | rookie | active | retirement | finished
player: {
name: opts.name || '名無しの若者', background: opts.background,
achGrade: grade, achLabel: bg.achLabels[grade], height: height, genius: genius,
stats: stats, potential: potential, fans: 0, peakFans: 0,
wins: 0, losses: 0, draws: 0, matches: 0,
titlesWon: 0, titleDefenses: 0, isChampion: false,
vtWins: 0, vtLosses: 0, injuryCount: 0, injury: 0, // injury: 残り旬
brideWins: 0, brideLosses: 0, lastBrideAbs: -99, lastBrideOfferAbs: -99, // ブライド参戦の記録と間隔
stageWins: 0, stageLosses: 0, lastStageOfferAbs: -99, lastStageAbs: -99, lastOomisokaY: 0, // 各地の舞台への参戦の記録と間隔／大晦日に出場した年
contendersWins: 0, contendersLosses: 0, contendersDraws: 0, lastContendersOfferAbs: -99, lastContendersAbs: -99, // コンテンダーズ（feedback 55件目）の戦績と間隔
tourneyWins: {}, // トーナメント優勝の記録（大会名→回数）。王座とは別のキャリアの節目
finishers: null, // 主人公の決め技（[{name, tech}]。先頭が看板技。デビュー時に決まり、成長で増える）
trait: null, // デビュー3年目の問いかけで定まる形質（jissen/nekkyo/champion）
acePromo: null, aceBeaten: {}, // 団体のエース（到達した団体ID／各団体のエース格を破った記録）
nextDefenseAbs: null, lastChallenger: null, reignDefenses: 0, // 強制防衛戦の予定月（abs）／前回の挑戦者／現在の王座での防衛数
youngRival: null, youngChallenged: false, retiredAsChamp: false, // 王者を目標に掲げる若手／その若手の挑戦を受けたか／王者のまま引退したか
lastInjurySceneAbs: -99, // 大怪我シーンのクールダウン管理（節目シーン集）
promMonths: {}, lastMatchAbs: -99, lastTitleAbs: -99, lastTransferAbs: -99, lastVtAbs: -99,
fatigueUntilAbs: -1, // 疲労で練習できない最終月（abs）。-1は疲労なし
growthFrac: {}, // 天井超過分の半減成長の端数蓄積（能力key→0以上1未満）
hpNow: stats.hp // 行動力としての現在HP（上限＝能力値HP）
},
promotionId: null, scout: null, failedTests: {},
firedSpot: {}, pendingSpot: null, // 団体独自スポットイベントの発生管理（v1.4）
firedScenes: {}, pendingScene: null, sceneQueue: [], // 節目シーン集の発生管理（1回きり管理・表示待ち・キュー）
policies: {}, // 団体方針フラグ（団体ID→方針ID）。グレイシーショック後の対応シーンで立ち、所属中のみ効く
npcMoves: {}, // NPC選手の所属上書き（名前→団体ID）。時代イベントの移籍を実体化する
npcOverrides: {}, // 史実より優先する所属上書き（名前→団体ID）。設立団体についてきた選手など、物語側の移籍を実体化する（syncNpcMoves の再構築では消えない）
npcRetired: {}, // NPC選手の引退・死去（名前→true）。時代イベントの retires/returns を実体化する
npcPhases: {}, // NPC選手の能力の時代変化（名前→{stats, tag}）。PW_STAT_PHASES を日付から再構築する
rookieStartAbs: 0, debutAbs: 0,
champions: {}, feud: null, mustTransfer: false, pendingSplit: null, pendingMonthly: null,
pendingUwfSplit: false, // 1990年12月のUWF解散時、練習生のまま誰につくか選ぶ必須イベント
pendingMandatory: null, // 断れない必須試合のキュー（対抗戦の代表選出など）。{kind, id, oppPromo, fanMult, title}
pendingBrideOffer: false, // ブライド参戦オファー（断れる通常オファー）
pendingStageOffer: null, // 各地の舞台への参戦オファー（フリーの命綱／大晦日含む）。{stageId, name, fanMult}
pendingQuiz: null, // デビュー3年目の問いかけ（{step, scores, firstAxis}）
recentBeats: [], // 実況の多様化用：直近の試合で使った実況文（重複回避）
gracieShock: false, dissolved: {}, history: [], retireMatchDone: false,
flags: {}, // イベントの選択で立つ物語フラグ（仇討ちの誓い・田村への後押しなど）
tourney: null, tourneyDone: {}, // 進行中のトーナメント（{tid, org, stage}）／その年の出場済み管理（団体ID→年）
ownPromo: null, // プレイヤーが設立した団体（{name, short, title, color, foundedAbs, foundedY, foundedM, fromPid, followers}）。固定ID 'own' で扱う
ownMembers: [] // 設立団体に集まった無名の若手（生成選手オブジェクト）。rosterOf('own') に followers（実在選手）と並んで入る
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
if (!p || p.region!== 'domestic' ||!p.playable) return null;
if (joinablePromos(st).indexOf(pid) < 0) return null; // 旗揚げ前・解散済みの団体には入門できない
if (!p.test) return { pid: pid, noTest: true, pass: true};
var sum = 0;
p.test.stats.forEach(function (s) { sum += st.player.stats[s];});
var bonus = 0;
if (st.player.achGrade >= 3) bonus += 8;
if (st.player.height >= 183) bonus += 6;
var heightBlock = p.test.heightMin > 0 && st.player.height < p.test.heightMin;
return { pid: pid, stats: p.test.stats, sum: sum, bonus: bonus, total: sum + bonus, threshold: p.test.threshold, heightBlock: heightBlock, pass:!heightBlock && (sum + bonus) >= p.test.threshold};
}
function joinPromotion(st, pid, via) {
st.promotionId = pid;
st.phase = 'rookie';
st.rookieStartAbs = absOf(st.date.y, st.date.m);
st.mustTransfer = false;
var p = PROMOS[pid];
pushHistory(st, p.name + 'に入門（' + via + '）。新弟子生活が始まる。');
fireScene(st, null, 'join', { once: 'join', ctx: { org: pid } }); // 節目シーン：入門の日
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
lines.push('門はまだ閉ざされていない。自主トレで力を付けて、もう一度叩けばいい。');
return { ok: false, lines: lines};
}
function acceptScout(st) {
if (!st.scout) return { ok: false, lines: ['スカウトは来ていない。']};
var pid = st.scout.promotionId; st.scout = null;
var j = joinPromotion(st, pid, 'スカウト');
return { ok: true, lines: [PROMOS[pid].name + 'からスカウトが来た。能力は問われない。実績が開いた門だ。', j.lines[0]]};
}
// ---------- UWF分裂の選択（1990年12月、練習生のまま誰につくか） ----------
// 行き先は旗揚げ前の団体でもよい（旗揚げを待ってデビューする）。所属は即座に移し、
// デビューは「新弟子10ヶ月」と「行き先の旗揚げ」の遅い方でゲートされる（monthRollover）。
var UWF_SPLIT_DESTS = ['rings', 'ufw', 'fujihara'];
function chooseUwfSplit(st, dest) {
if (!st.pendingUwfSplit) return { lines: [] };
if (UWF_SPLIT_DESTS.indexOf(dest) < 0) return { lines: [] };
st.pendingUwfSplit = false;
st.promotionId = dest;
var p = PROMOS[dest];
var lines = [];
if (dest === 'ufw') lines.push('高田延彦について行くことにした。一期上の田村潔史も、同じ道を選んだ。旗揚げは1991年5月。それまで、練習生として体を作り続ける。');
else if (dest === 'rings') lines.push('前田月明について行くことにした。田村潔史は高田と共にUFWインターナショナルへ行く。先輩とは、別のリングで戦うことになる。旗揚げは1991年5月。');
else lines.push('藤腹喜明について行くことにした。船木政勝、鈴木実も藤腹組へ。田村潔史は高田と共にUFWインターナショナルへ行く。旗揚げは1991年2月。関節の道場で、練習生として再出発だ。');
pushHistory(st, 'UWF解散。練習生のまま、' + p.name + 'へついていく道を選んだ。');
return { lines: lines };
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
// トーナメント改名（feedback 55件目）に伴う、旧セーブの優勝記録のキー移行
var TOURNEY_RENAME_55 = { 'コンテンダーズ': 'メガバトル・トーナメント', '最強決定トーナメント': '1億円トーナメント', '挑戦者決定トーナメント': 'ネオブラッド・トーナメント' };
// 第2弾で増えた状態（フラグ・トーナメント・優勝記録）を、旧セーブでも欠けていれば補う
function ensureNewState(st) {
if (!st.flags) st.flags = {};
if (st.tourney === undefined) st.tourney = null;
if (!st.tourneyDone) st.tourneyDone = {};
if (!st.player.tourneyWins) st.player.tourneyWins = {};
for (var rk in TOURNEY_RENAME_55) { // 改名した大会の優勝記録は、新しい大会名へ引き継ぐ
if (st.player.tourneyWins[rk]) {
st.player.tourneyWins[TOURNEY_RENAME_55[rk]] = (st.player.tourneyWins[TOURNEY_RENAME_55[rk]] || 0) + st.player.tourneyWins[rk];
delete st.player.tourneyWins[rk];
}
}
if (st.player.contendersWins == null) st.player.contendersWins = 0;
if (st.player.contendersLosses == null) st.player.contendersLosses = 0;
if (st.player.contendersDraws == null) st.player.contendersDraws = 0;
if (st.player.lastContendersOfferAbs == null) st.player.lastContendersOfferAbs = -99;
if (st.player.lastContendersAbs == null) st.player.lastContendersAbs = -99;
if (st.ownPromo === undefined) st.ownPromo = null; // プレイヤー設立団体（第3弾。新フィールドなしの旧セーブでは未設立として扱う）
if (!st.ownMembers) st.ownMembers = [];
if (!st.npcOverrides) st.npcOverrides = {};
}
function monthRollover(st, out) {
ensureNewState(st);
var abs = absOf(st.date.y, st.date.m);
syncNpcMoves(st);
syncNpcRetire(st);
// 所属月数の記録
if (st.promotionId && (st.phase === 'rookie' || st.phase === 'active')) {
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
// 王者・到達者向けの月末イベント（重圧・嫉妬など。王座保持中またはエースの間だけ）
rollChampEvent(st, out);
// 団体独自スポットイベント／年表イベント（v1.4、月末とは別枠）
rollSpotEvent(st, out);
// 対抗戦（1995年10月の当事者化／汎用の代表選出。どちらも「断れない試合」キューを使う）
checkInterprom95(st, out);
// ブライド参戦オファー／デビュー3年目の問いかけ／エース到達の判定
rollBrideOffer(st, out);
rollStageOffer(st, out); // 各地の舞台への参戦オファー（フリーの命綱・大晦日）
rollContendersOffer(st, out); // コンテンダーズへの招待（1999〜2003・グラップリング。feedback 55件目）
checkQuiz(st, out);
checkAce(st, out);
// 強制防衛戦の指名／王者を目標にする若手の台頭／年末の年間表彰
checkDefense(st, out);
checkYoungster(st, out);
checkAward(st, out);
rollInterprom(st, out);
checkTournament(st, out); // 年1回のトーナメント（王座とは別の頂点）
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
// デビューのゲート：新弟子10ヶ月と、所属団体の旗揚げの遅い方
// （UWF分裂で旗揚げ前の団体を選んだ練習生は、旗揚げ時点で新弟子期間を終えた扱いになる）
var debutGateAbs = st.rookieStartAbs + 10;
if (st.promotionId) debutGateAbs = Math.max(debutGateAbs, promoFoundedAbs(st.promotionId));
// デビュー前夜シーン（デビューする月の直前に、先輩の一言）
if (st.phase === 'rookie' && abs === debutGateAbs - 1) fireScene(st, out, 'debut_eve', { once: 'debut_eve' });
// 新弟子期間の終了 → デビュー
if (st.phase === 'rookie' && abs >= debutGateAbs) doDebut(st, out);
// 現役20年の区切り
if (abs > absOf(g.PW_END.y, g.PW_END.m) && st.phase!== 'retirement' && st.phase!== 'finished') {
st.phase = 'retirement';
out.notices.push({ kind: 'retire', title: '20年の区切り', text: '現役20年。区切りの時が来た。引退試合のリングが待っている。'});
if (st.player.isChampion) st.player.retiredAsChamp = true; // 王者のまま引退する
fireScene(st, out, st.player.isChampion? 'retire_champ': 'retire', { once: 'retire' }); // 節目シーン：引退を伝えるとき
}
// 節目シーンのキューを流す（ポップアップ枠が空いていれば）
drainSceneQueue(st, out);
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
if (mine && st.phase === 'rookie' && e.scope === 'uwf') {
// 1990年12月のUWF解散：まだ練習生。移籍ではなく「誰について行くか」の必須選択になる
st.pendingUwfSplit = true;
notice.uwfSplit = true;
} else if (mine && (st.phase === 'active' || st.phase === 'rookie')) {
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
var pids = PROMO_IDS.slice();
if (st.ownPromo) pids.push(OWN_PID); // 設立団体の王座も、世界の王座として動く
pids.forEach(function (pid) {
if (st.dissolved[pid]) return;
if (promoState(st, pid) === 'unfounded') return; // 旗揚げ前の団体の王座はまだ存在しない（ブライド等）
var cur = st.champions[pid];
if (cur === 'PLAYER') return;
var roster = rosterOf(st, pid);
if (!roster.length) return;
var style = (promoDef(st, pid) || {}).style || 'oudou';
if (!cur) { // 空位：王座決定戦で新王者が決まることがある
if (R() < 0.3) st.champions[pid] = weightedWrestler(roster, style, st).name;
return;
}
if (R() < 0.05) {
var others = roster.filter(function (w) { return w.name!== cur; });
if (others.length) st.champions[pid] = weightedWrestler(others, style, st).name;
}
});
}
var PROMO_IDS = Object.keys(PROMOS);

// ---------- 試合 ----------
var STYLE_WEIGHTS = {
oudou: { pow:.18, throw:.18, stand:.14, ground:.10, spd:.10, sta:.16, dur:.14},
ukei: { ground:.26, stand:.22, throw:.10, sta:.16, spd:.06, pow:.10, dur:.10},
death: { dur:.24, pow:.20, stand:.14, spd:.14, throw:.10, sta:.12, ground:.06},
indie: { spd:.22, throw:.18, stand:.14, ground:.12, sta:.14, pow:.10, dur:.10},
lucha: { spd:.28, throw:.20, stand:.10, ground:.14, sta:.16, pow:.06, dur:.06},
america: { pow:.26, stand:.18, throw:.14, spd:.12, sta:.12, dur:.10, cha:.08},
// feedback 55件目：コンテンダーズのグラップリングルール。打撃（立ち技）は一切
// 勝敗に関与せず、寝技が主役。投げ・体力まわりが脇を固める。
grappling: { ground:.44, throw:.12, sta:.16, dur:.12, spd:.08, pow:.08}
};
function composite(stats, style) {
var w = STYLE_WEIGHTS[style] || STYLE_WEIGHTS.oudou, sum = 0, k;
for (k in w) sum += stats[k] * w[k];
return sum;
}
function weightedWrestler(roster, style, st) {
var total = 0, arr = roster.map(function (w) { var c = composite(st? effStats(st, w): w.stats, style); total += c; return { w: w, c: c};});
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
// feedback 55件目：グラップリングでは、どの技術系統から引いても決め技は
// 関節・絞めだけになるよう、全キーにサブミッションだけを置く。
grappling: {
stand: ['腕ひしぎ十字固め', '三角絞め', '裸絞め', 'ギロチンチョーク'],
throw: ['腕ひしぎ十字固め', 'キムラロック', '三角絞め', '脇固め'],
ground: ['腕ひしぎ十字固め', '三角絞め', '裸絞め', 'ヒールホールド', 'アキレス腱固め', '膝十字固め', 'アンクルホールド', 'ギロチンチョーク', 'キムラロック', '脇固め', 'スリーパーホールド', '逆エビ固め'],
pow: ['スリーパーホールド', '裸絞め', '脇固め', '腕ひしぎ十字固め'],
spd: ['飛びつき腕ひしぎ十字固め', '三角絞め', 'ヒールホールド', '腕ひしぎ十字固め']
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
if (kind === 'grappling') return FINISHERS_BY_STYLE.grappling;
var style = (kind === 'vt' || kind === 'bride')? 'ukei': (promoDef(st, st.promotionId) || {}).style;
return FINISHERS_BY_STYLE[style] || FINISHERS_BY_STYLE.oudou;
}
function bestTech(stats) {
var best = 'pow', bv = 0;
['stand', 'throw', 'ground', 'pow', 'spd'].forEach(function (k) { if (stats[k] > bv) { bv = stats[k]; best = k;}});
return best;
}
// ---------- 選手ごとの得意技（feedback 51件目） ----------
// 固定選手は wrestlers.js の sigs（看板技が先頭）を持つ。持たない相手
// （無名の新人・外国人選手、設立団体の生成メンバー）は null を返し、
// 実況側は従来のスタイル別プールにフォールバックする。
function sigsOf(w) {
return (w && w.sigs && w.sigs.length)? w.sigs: null;
}
// ---------- グラップリング（コンテンダーズ）の技の分類（feedback 55件目） ----------
// コンテンダーズは打撃のないグラップリング専門の大会。決着は関節・絞めのみで、
// 実況にも打撃を表す文・技を一切出さない。技名の分類はここで一元管理する。
var SUBMISSION_MOVES = {};
['腕ひしぎ十字固め', '飛びつき腕ひしぎ十字固め', '脇固め', '藤原アームバー', 'キムラロック', 'キーロック',
'アンクルホールド', 'ヒールホールド', 'アキレス腱固め', '膝十字固め', 'サカタロック', 'サンボの複合関節技',
'三角絞め', '裸絞め', 'スリーパーホールド', 'ギロチンチョーク', 'アナコンダチョーク', 'スピニングチョーク',
'ドラゴンスリーパー', 'STF', '足4の字固め', '足四の字固め', 'サソリ固め', 'ストレッチプラム', '逆エビ固め', 'TKシザース'
].forEach(function (n) { SUBMISSION_MOVES[n] = true; });
function isSubmissionMove(name) { return!!SUBMISSION_MOVES[name]; }
// 投げは決着にはしないが、ポイント要素として攻防（{W}）には出してよい
var GRAPPLE_THROW_MOVES = {};
['巴投げ', '背負い投げ', 'スープレックス', '豪快なスープレックス', 'ジャーマンスープレックス', 'ドラゴンスープレックス',
'ハーフネルソン・スープレックス', 'ベリトゥベリー・スープレックス', 'エベレストジャーマン', 'バックドロップ', 'タックル',
'キャプチュード', '河津落とし', 'STO'
].forEach(function (n) { GRAPPLE_THROW_MOVES[n] = true; });
function isGrappleLegalMove(name) { return isSubmissionMove(name) ||!!GRAPPLE_THROW_MOVES[name]; }
// グラップリングの攻防で使う技プール（関節・絞め＋投げ）
var GRAPPLE_W_MOVES = Object.keys(SUBMISSION_MOVES).concat(Object.keys(GRAPPLE_THROW_MOVES));
// グラップリングの実況文に紛れ込んではいけない打撃の語（検証でも使う）
var GRAPPLE_BANNED = ['パウンド', '掌底', 'パンチ', '蹴り', '膝蹴り', '肘打ち', 'ハイキック', 'ミドルキック', 'ローキック', '打撃', 'キック', 'エルボー', 'チョップ', '頭突き', '張り手', '踏みつけ', 'ラリアット', 'ボディプレス'];
function grappleTextOk(t) {
for (var i = 0; i < GRAPPLE_BANNED.length; i++) if (String(t).indexOf(GRAPPLE_BANNED[i]) >= 0) return false;
return true;
}
// ---------- 決め台詞コール（feedback 52件目） ----------
// 看板技が見せ場・決着で決まる場面に流れる、その選手だけの実況コール。
// 固定選手は wrestlers.js の call（PW_CALLS）を持つ。持たない相手は null。
function callOf(w) {
return (w && w.call)? w.call: null;
}
// ---------- 技の説明（feedback 53件目） ----------
// 技名から一言説明を引く（wrestlers.js の PW_MOVE_DESCS）。無い技は null。
function moveDescOf(name) {
return (typeof PW_MOVE_DESCS !== 'undefined' && PW_MOVE_DESCS[name])? PW_MOVE_DESCS[name]: null;
}
// 主人公のコールは書き下ろしではなく、形質→得意技術の順で型から作る。
function playerCall(st, finName) {
var me = st.player;
if (!me.finishers ||!me.finishers.length) return null;
var tech = me.finishers[0].tech;
var T = {
jissen: '{F}！　求道者の一手が、今極まる！',
nekkyo: '{F}！　会場の熱が爆発する！',
champion: '{F}！　頂点を獲る男の必殺技！'
};
var K = {
ground: '{F}！　必殺の関節技が炸裂する！',
stand: '{F}！　必殺の打撃が炸裂する！',
throw: '{F}！　必殺の投げが炸裂する！',
pow: '{F}！　必殺のパワーが炸裂する！',
spd: '{F}！　必殺のスピードが炸裂する！'
};
var t = (me.trait && T[me.trait]) || K[tech] || K.ground;
return t.split('{F}').join(finName).split('{M}').join(me.name);
}
// 主人公の決め技：デビュー時（最初の試合）に、所属スタイル×最も高い技術の
// プールから1つ決めて固定する。旧セーブ（フィールドなし）でも最初の試合で補完される。
function ensureFinishers(st, kind) {
var me = st.player;
if (me.finishers && me.finishers.length) return;
var tech = bestTech(me.stats);
me.finishers = [{ name: pick(finisherPool(st, kind || 'normal')[tech]), tech: tech }];
}
// 技術の成長で得意分野が変わったら、新しい決め技が武器に加わる（最大3つまで）。
// 追加された技名を返す（なければ null）。
function checkFinisherGrowth(st, kind) {
var me = st.player;
if (!me.finishers ||!me.finishers.length || me.finishers.length >= 3) return null;
var bt = bestTech(me.stats);
for (var i = 0; i < me.finishers.length; i++) if (me.finishers[i].tech === bt) return null;
if (me.stats[bt] < 72) return null; // 本物の得意分野と呼べる伸びがあったときだけ
var name = pick(finisherPool(st, kind || 'normal')[bt]);
me.finishers.push({ name: name, tech: bt });
return name;
}
// feedback 54件目：対抗戦のスタイル選択が使える必須試合かどうか。
// 王道スタイル（真日本・善日本）の相手のときだけ、「貫く／合わせる」を選べる。
function canChooseInterpromStyle(pm) {
if (!pm || (pm.kind || 'interprom')!== 'interprom' ||!pm.oppPromo) return false;
var d = PROMOS[pm.oppPromo];
return !!(d && d.style === 'oudou');
}
function resolveMatch(st, opp, kind, opts) {
opts = opts || {};
var promo = promoDef(st, st.promotionId) || PROMOS.uwf;
var style = (kind === 'vt' || kind === 'bride' || kind === 'stage')? 'ukei': promo.style;
var axisWin = (kind === 'vt' || kind === 'bride' || kind === 'stage')? 1.0: promo.axisWin;
// feedback 55件目：コンテンダーズはグラップリングルールで計算する
// （立ち技の重みゼロ・寝技主体の中立ルール。勝敗の比重は真剣勝負の舞台並み）。
if (kind === 'grappling') { style = 'grappling'; axisWin = 1.0; }
// feedback 54件目：対抗戦で「相手に合わせる」を選んだ場合、総合力は王道の重みで
// 両者を計算し直し、ファンの勝敗比重も王道寄り（内容重視）にする。
// 相手の土俵で戦う分、試合の出来には小さなボーナスが付く（quality 側で加算）。
var oppPromoDef54 = (kind === 'interprom' && opts.oppPromo)? PROMOS[opts.oppPromo]: null;
var styleMatched = !!(oppPromoDef54 && oppPromoDef54.style === 'oudou' && opts.styleChoice === 'match');
if (styleMatched) { style = 'oudou'; axisWin = oppPromoDef54.axisWin; }
var me = st.player.stats, op = effStats(st, opp); // 相手の能力は時代変化を反映した現在値
var myC = composite(me, style), opC = composite(op, style);
var diff = myC - opC;
if (kind === 'title') diff -= 7;
var p = 1 / (1 + Math.exp(-diff / 8));
p = clamp(p + (R() - 0.5) * 0.18, 0.04, 0.96);
var draw = false, win = false;
// グラップリングは極めきれなければポイント判定に委ねられるため、
// 実力が拮抗した試合では判定決着（引き分け）が通常よりずっと多い。
if (kind === 'grappling' && Math.abs(diff) < 9 && R() < 0.20) draw = true;
else if ((promo.style === 'oudou' || promo.style === 'indie') && Math.abs(diff) < 6 && R() < 0.06 && kind === 'normal') draw = true;
else win = R() < p;
// 試合の出来（勝敗とは別に決まる）
var techAvg = (me.stand + me.throw + me.ground + op.stand + op.throw + op.ground) / 6;
var quality = (me.brain + op.brain) / 2 * 0.45 + techAvg * 0.25 + me.cha * 0.15 + R() * 26 - 8;
if (promo.style === 'death') quality += (me.dur + op.dur) / 2 * 0.18;
if (kind === 'title') quality += 8;
if (kind === 'feud') quality += 8;
if (kind === 'tournament') quality += 6; // トーナメントの勝ち抜き戦も注目度が高い
if (kind === 'interprom') quality += 6;
if (styleMatched) quality += 4; // feedback 54：相手の土俵に上がる分、出来が評価されやすい
if (kind === 'bride') quality += 6; // 大舞台の注目度
if (kind === 'stage') quality += (opts.qualityPlus || 5); // 参戦先の舞台の注目度
if (kind === 'grappling') quality += 5; // コンテンダーズの注目度
if (kind === 'retirement') quality += 10;
if (st.player.trait === 'nekkyo') quality += 4; // 形質：客を熱狂させるプロは試合の出来が上向く
quality = clamp(Math.round(quality), 3, 99);
// ファン増減
var winComp = win? 1: (draw? 0: -1);
var qualComp = (quality - 45) / 50;
var base = 34 * (0.6 + promo.tier * 0.25) * (1 + Math.sqrt(Math.max(0, st.player.fans)) / 40);
var mult = kind === 'title'? 3: kind === 'feud'? 1.8: kind === 'tournament'? 1.8: kind === 'interprom'? (opts.fanMult || 2.2): kind === 'vt'? (win? 4: 1): kind === 'bride'? (win? 6: 1.5): kind === 'stage'? (win? (opts.fanMult || 3): (opts.fanMult || 3) * 0.3): kind === 'grappling'? (win? (opts.fanMult || 4): (opts.fanMult || 4) * 0.25): kind === 'debut'? 1.5: 1;
var delta = base * (axisWin * winComp + (1 - axisWin) * qualComp * 1.8) * (0.7 + me.cha / 120) * mult;
if ((kind === 'vt' || kind === 'bride' || kind === 'stage') &&!win &&!draw) {
var statusF = (st.player.titlesWon > 0 || st.player.fans > 6000)? 2.2: (absOf(st.date.y, st.date.m) - st.debutAbs < 24? 0.35: 1);
delta *= statusF;
}
if (st.player.isChampion && kind === 'normal') delta *= 1.3;
delta = Math.round(delta);
// 団体方針（グレイシーショック後の対応）の実効。ファンが増える場合にだけ、控えめに乗る

// 形質（デビュー3年目の問いかけ）の実効
if (st.player.trait === 'jissen' && (kind === 'vt' || kind === 'bride' || kind === 'stage') && win) delta = Math.round(delta * 1.25); // 実戦の求道者：真剣勝負での勝利の重み
if (st.player.trait === 'nekkyo' && delta > 0) delta = Math.round(delta * 1.1); // 熱狂させるプロ：ファンの伸び
if (st.player.trait === 'champion' && kind === 'title' && delta > 0) delta = Math.round(delta * 1.3); // 頂点を獲る男：王座戦の重み
// エースの実効：団体の顔として、王座戦・防衛戦でのファンの伸びが良くなる
if (delta > 0 && st.player.acePromo && st.player.acePromo === st.promotionId && (kind === 'title' || opts.defense)) delta = Math.round(delta * 1.2);
// 記録
st.player.matches++;
if (win) st.player.wins++; else if (draw) st.player.draws++; else st.player.losses++;
if (kind === 'bride') { if (win) st.player.brideWins = (st.player.brideWins || 0) + 1; else if (!draw) st.player.brideLosses = (st.player.brideLosses || 0) + 1;}
// 所属団体のエース格を破った記録（エース到達の条件の一つ）
if (win && opp.ace && st.promotionId && effPromo(st, opp) === st.promotionId) {
if (!st.player.aceBeaten) st.player.aceBeaten = {};
st.player.aceBeaten[st.promotionId] = true;
}
st.player.lastMatchAbs = absOf(st.date.y, st.date.m);
st.player.fans = Math.max(0, st.player.fans + delta);
st.player.peakFans = Math.max(st.player.peakFans, st.player.fans);
// 怪我
var inj = rollInjury(st, opp, kind, promo);
// 節目シーン：全治3ヶ月以上の大怪我で、見舞いの場面（クールダウン12ヶ月。引退試合は除く）
if (inj >= 3 && kind!== 'retirement') {
var lastIS = st.player.lastInjurySceneAbs == null? -99: st.player.lastInjurySceneAbs;
var nowAbsI = absOf(st.date.y, st.date.m);
if (nowAbsI - lastIS >= 12) {
st.player.lastInjurySceneAbs = nowAbsI;
fireScene(st, null, 'injury', { ctx: { months: inj } });
}
}
// v1.4：プロレス脳は試合を重ねると伸びる（天井突破は試合のみ。引退試合は対象外）
var brainGain = kind === 'retirement'? 0: growBrainByMatch(st);
// 主人公の決め技の固定（初試合で決定）と、成長による新しい決め技の追加
ensureFinishers(st, kind);
var newFin = kind === 'retirement'? null: checkFinisherGrowth(st, kind);
var beats = matchBeats(st, opp, kind, win, draw, quality, opts);
beats.push({ t: '試合の出来：' + qualityLabel(quality) + '（' + quality + '）', shake: false });
if (delta > 0) beats.push({ t: 'ファン +' + delta + '（現在 ' + st.player.fans + '）', shake: false });
else if (delta < 0) beats.push({ t: 'ファン ' + delta + '（現在 ' + st.player.fans + '）', shake: false });
if (brainGain > 0) beats.push({ t: '試合の経験が、プロレス脳を磨いた。（プロレス脳 +' + brainGain + '）', shake: false });
if (newFin) beats.push({ t: '戦いの中で手応えを掴んだ。新しい決め技「' + newFin + '」が、' + st.player.name + 'の武器に加わった。', shake: false });
if (inj > 0) beats.push({ t: '⚠ 試合で負傷した。全治約' + inj + 'ヶ月。欠場に入る。', shake: false });
var lines = beats.map(function (b) { return b.t; });
return { win: win, draw: draw, quality: quality, fanDelta: delta, injury: inj, lines: lines, beats: beats, brainGain: brainGain, opponent: opp.name, skeleton: beats.skeleton || 'standard'};
}
function rollInjury(st, opp, kind, promo) {
var baseP = { oudou:.02, ukei:.03, death:.08, indie:.025, lucha:.03, america:.025}[promo.style] ||.025;
if (kind === 'vt' || kind === 'bride' || kind === 'stage') baseP =.06;
baseP += (effStats(st, opp).pow - st.player.stats.dur) / 800;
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
// ---------- 試合の攻防実況 ----------
// v1.4で「攻防の流れ＋揺れ＋スキップ」を導入。v1.5で骨格（試合の型）ごと変える作りに刷新：
// 骨格は勝敗・実力差（composite差）・試合の質・引き分けかから選ばれる。
//   standard 標準型／squash 秒殺・圧勝型／comeback 劣勢逆転型／peaks 山場連続型／
//   sudden あっけない決着型／attrition 消耗戦型／quick シュートの早い一本／long シュートの長いグラウンド戦
// 文は系統別プール（シュート＝U系・VT／デスマッチ／通常）＋種別専用文（王座戦・防衛戦・
// 抗争戦・対抗戦・引退試合・VT）から引く。{M}=自分 {O}=相手 {W}=技 {F}=自分の決め技
// {G}=相手の決め技 {T}=王座名。1試合内での重複と、直近の試合で使った文（st.recentBeats）は避ける。
var BEAT_POOLS = {
std: {
intro: [
'ゴング！　リング中央でロックアップ。様子見の探り合いが始まった。',
'ゴング。両者、リングを一周しながら相手の出方を窺う。静かな立ち上がりだ。',
'ゴングと同時に客席の熱が一段上がった。視線は全て、リングの真ん中に集まっている。',
'睨み合いのまま数秒。先に手を出したのは――。',
'ゴング。まずはグラウンドの奪い合いから。地味だが、技術の差が出る序盤戦。',
'ロックアップ、押し合い、離れてまた睨み合い。王道の序盤、そのままの光景だ。',
'ゴング！　いきなり{O}が距離を詰めた。奇襲気味の幕開けに、会場がどよめる。',
'入場の熱が冷めやらぬまま、ゴングが鳴った。両者とも、表情は硬い。'],
atk: [
'{M}の{W}！　{O}が大きくよろけた。客席が沸く。',
'攻める{M}。{W}の連打で、{O}をロープ際まで追い込んだ。',
'{M}が流れを掴んだ。{O}の攻めを読み切り、{W}で切り返した。',
'{M}の{W}がクリーンヒット。{O}の膝が一瞬、崩れた。',
'コーナーに追い込んで、{M}の猛攻。{O}はガードを固めるのが精一杯だ。',
'{M}が{W}を叩き込んだ。場内に重い音が響き、客席がざわめいた。',
'流れるような連係から、{M}の{W}。{O}の意識の外から入った一撃だった。',
'{M}、攻めの手を緩めない。{W}、さらに{W}。{O}の表情に焦りが見えた。'],
def: [
'{O}の{W}！　{M}はカウント2で何とか返した。',
'{O}の攻めが止まらない。{M}は防戦一方で、ロープに縋る場面が増えていく。',
'流れは{O}。{W}を浴びた{M}が、膝をついた。会場にざわめきが広がる。',
'{O}の{W}が深く入った。{M}の動きが、目に見えて鈍っていく。',
'{O}が主導権を握った。{M}はコーナーに追い込まれ、反撃の糸口を探している。',
'{O}の猛攻。{M}は受け続ける。耐える時間の長さが、そのままダメージになっていく。',
'{W}！　{O}の狙いは正確だった。{M}が場外に転がり落ち、客席が騒然となる。',
'{O}に流れが傾いた。{M}の反撃は読まれ、{W}で迎え撃たれた。'],
climaxWin: [
'{O}の{G}！　カウント……2！　{M}、間一髪で肩を上げた。会場が爆発した。',
'{O}の{G}が決まったか――だが{M}はロープに足をかけた。あと一秒遅ければ終わっていた。',
'決まったと思った{G}。だが{M}は執念で体を捻り、フォールを逃れた。流れが決定的に変わった。',
'カウント2.9！　{M}が跳ね返した。{O}の表情に、初めて焦りが浮かんだ。',
'{O}の{G}を、{M}は紙一重で返した。客席の悲鳴と歓声が交錯する。',
'終わった、と思った瞬間。{M}の肩がわずかに浮いた。まだ終わらない。'],
climaxLose: [
'{M}の{F}！　カウント……2！　{O}が跳ね返した。あと一歩が、届かない。',
'{M}の{F}が決まったかに見えた。だが{O}は最後の力でロープを掴んだ。',
'カウント2.9で{O}が返した。{M}は天を仰いだ。決めきれなかった代償は大きい。',
'{F}！　場内は総立ち。だが{O}の肩は、カウント3の直前に上がっていた。',
'あと一押し。だが{M}の{F}は、{O}の執念に跳ね返された。',
'{M}、渾身の{F}。しかし{O}はカウント2で体を捻り、フォールを逃れた。'],
finishWin: [
'{F}で勝利！　リングの上で、自分のプロレスを貫いた。',
'最後は{F}。カウント3が入り、{M}の腕が天に上がった。',
'{F}が決め手になった。{O}は動けない。文句なしの勝利だ。',
'決着は{F}。客席の歓声が、{M}の名前を呼んでいた。',
'{F}！　これが決め手。{M}、堂々の勝利を掴んだ。',
'最後まで攻め切った{M}。{F}で、長い攻防に終止符を打った。'],
finishLose: [
'敗れた。{O}の{G}の前に沈んだ。',
'{O}の{G}が決め手になった。{M}は立ち上がれなかった。',
'カウント3。{M}はマットに大の字のまま、しばらく動けなかった。',
'最後は{G}。実力の差を、体に刻み込まれる敗北だった。',
'{O}の攻勢の前に、{M}の意地もここまでだった。敗北。',
'決め手は{G}。{M}は悔しさを噛み締めながら、リングを降りた。'],
finishDraw: [
'時間切れのゴング。決着はつかなかった。だが、両者の意地は客席に届いていた。',
'両者リングアウトの引き分け。客席からは、惜しみない拍手が送られた。',
'時間切れ。勝敗はつかなかったが、会場の誰もが頷く内容だった。',
'ゴングが両者を引き離した。決着は、また次回に持ち越された。'],
suddenWin: [
'流れが傾いたかに見えた次の瞬間――{O}の反撃を読み切った{M}が、丸め込んだ！　カウント3！　あっけない幕切れだった。',
'{O}の一瞬の隙。{M}が首固めで丸め込み、そのまま3カウント。会場が「えっ」という顔のまま沸いた。',
'カウンターの{F}！　誰もが予想しないタイミングで決着がついた。',
'{M}がロープ際の攻防から一気に丸め込んだ。レフェリーの手が3つ、マットを叩いた。'],
suddenLose: [
'{M}の攻めが空を切った。その一瞬、{O}に丸め込まれた。カウント3。何が起きたか、分からないままの敗北だった。',
'決まったと思った{F}は、紙一重でかわされた。逆に丸め込まれて、そのまま3カウント。',
'{O}のカウンターが、全てを終わらせた。{M}は起き上がっても、まだ信じられない顔をしていた。',
'一瞬の判断の遅れ。それだけで十分だった。{O}の{G}に、{M}は反応できなかった。'],
squashWin: [
'{M}の攻めが一方的に続く。{O}には、ほとんど何もさせてもらえない。',
'実力差は明らかだった。{M}は自分のペースで、{O}を料理し続けた。',
'{O}の反撃は全て読まれていた。試合は、最初から最後まで{M}のものだった。'],
squashLose: [
'{O}の攻めが一方的に続く。{M}には、ほとんど何もさせてもらえない。',
'実力差は明らかだった。{M}は{O}のペースに呑まれ、何もできなかった。',
'{M}の反撃は全て読まれていた。試合は、最初から最後まで{O}のものだった。'],
grind: [
'両者とも息が上がっている。技のキレが落ち、意地と意地のぶつかり合いになってきた。',
'長い攻防で、両者の動きが目に見えて重くなっていく。それでも手は止まらない。',
'{M}も{O}も、汗で視界が霞む。それでもリングの真ん中で、真っ向からぶつかり合った。',
'消耗戦の様相。派手な技は減り、一発一発の重みだけが増していく。',
'両者の体力が底を見せ始めた。ここからは技術より、折れない心の勝負だ。',
'リング上の二人だけが分かる、長い時間。客席も息を呑んで見守り続けている。'],
turn: [
'だが{M}は、まだ目が死んでいない。{O}の一瞬の緩みを、見逃さなかった。',
'{M}が渾身の力を振り絞り、流れを掴み返した。客席の声援が、一気に膨れ上がる。',
'ここまで押され続けた{M}。だが最後の最後に、眠っていた何かが目を覚ました。',
'{O}の攻めが一瞬止んだ。その隙に、{M}が全てを賭けた反撃に出た。']
},
shoot: {
intro: [
'ゴング。両者、低い姿勢のまま距離を測る。張り詰めた沈黙が、アリーナを支配した。',
'ゴングと同時に、静かな火花が散った。派手な動きはない。だが一瞬の油断が命取りになる。',
'向き合った瞬間、空気が変わった。触れれば関節、離れれば打撃。神経の削り合いが始まる。',
'ゴング。まずは組み際の探り合い。手首の取り合いから、既に勝負は始まっている。',
'静かな入場、静かなゴング。だがリングの上の緊張は、どの試合よりも濃い。',
'両者とも表情を変えない。距離、呼吸、重心――全てを読み合う時間だ。',
'ゴングと同時に{O}が圧力をかけてきた。真正面から、真剣勝負の圧が押し寄せる。',
'セコンドの声だけが響く静寂。両者はまだ、本当の意味では触れ合っていない。'],
atk: [
'{O}のタックルをスプロールで切った{M}。すかさずバックを狙うが、{O}も体を入れ替える。',
'{M}の{W}が入った。{O}の動きが、一瞬止まった。',
'グラウンドの攻防。{M}が{W}を狙うが、{O}は冷静にエスケープした。',
'{M}の打撃が{O}の顔面をかすめた。距離の支配権が、少しずつ動き始める。',
'{M}が組み勝った。{O}をロープ際まで押し込み、圧をかけ続ける。',
'{M}の{W}が深く入った。{O}の呼吸が乱れ、足取りが重くなっていく。',
'下から{M}が関節を狙い続ける。{O}は対応に追われ、攻め手が止まった。',
'{M}の打撃が的確に当たり始めた。ポイントでも、ダメージでも、{M}が先行している。'],
def: [
'{O}の{W}が深く入った。{M}はロープに手を伸ばし、間一髪でブレイクに持ち込んだ。',
'組み際の攻防で{O}が上を取った。{M}は下から関節を狙い、辛うじて凌ぐ。',
'{O}のプレッシャーが増していく。{M}は受けに回りながら、カウンターの隙を窺った。',
'{O}の{W}。会場がどよめいた。だが{M}は、まだ目が死んでいない。',
'{O}に上を取られ、{M}は苦しい体勢で耐える時間が続く。関節への圧が、少しずつ増していく。',
'{O}の打撃が{M}を捉えた。{M}の足が止まり、距離を支配され始めた。',
'グラウンドで{O}が主導権を握った。{M}のエスケープは、回を追うごとに遅くなっていく。',
'{O}の{W}が立て続けに入る。{M}はクリンチで時間を稼ぐのが精一杯だ。'],
climaxWin: [
'{O}の{G}が極まりかけた――だが{M}は最後の力で体を捻り、エスケープした。流れが、決定的に変わった。',
'あと一寸で極まる{G}。{M}は関節の悲鳴に耐え、紙一重で抜け出した。',
'{O}の{G}が深く入った。だが{M}はタップしない。執念で体勢を入れ替え、危機を脱した。',
'極まったかに見えた。だが{M}の体は、まだ関節の可動域の外に逃げていた。',
'{O}、渾身の{G}。しかし{M}は最後の最後で腕を引き抜いた。会場にどよめきが走る。'],
climaxLose: [
'{M}の{F}が入ったかに見えた。だが{O}は紙一重で外し、カウンターの体勢に入った。',
'{M}の{F}が深く入った。だが{O}はタップしない。時間をかけて、少しずつ抜け出してきた。',
'あと一歩で極まる{F}。だが{O}の体の柔らかさが、最後の数センチを許さなかった。',
'{M}、渾身の{F}。だが{O}は冷静に体重を逃がし、極めを不発に終わらせた。',
'決まったと思った{F}。{O}のエスケープが、それより一瞬だけ速かった。'],
finishWin: [
'{F}で一本！　真剣勝負のリングで、プロレスラーの意地を見せた。',
'最後は{F}。{O}の手が、ついにマットを叩いた。',
'{F}が極まった。文句なしの一本勝ちだ。',
'決着は{F}。{O}に逃げる余地は、もう残っていなかった。',
'{M}の{F}が、長い神経戦に終止符を打った。一本。',
'タップアウト。{M}の技術が、{O}を上回った。'],
finishLose: [
'敗れた。{O}の{G}に、タップせざるを得なかった。',
'{O}の{G}が極まった。{M}の手が、悔しさと共にマットを叩いた。',
'一本負け。{O}の技術の前に、{M}の意地は届かなかった。',
'最後は{G}。真剣勝負の非情さが、{M}の体に刻まれた。',
'{O}の攻勢の前に、{M}はエスケープの糸口を見つけられなかった。敗北。',
'決め手は{G}。あと一歩の差が、勝敗を分けた。'],
finishDraw: [
'時間切れ。決着はつかなかったが、両者の技術は客席に深く刻まれた。',
'判定は引き分け。真剣勝負の重みだけが、リングに残った。'],
suddenWin: [
'{O}のタックルに、{M}のカウンターの{F}が合った。そのまま極まる。一瞬の決着だった。',
'組み際の一瞬。{M}が{F}に滑り込んだ。{O}が気づいたときには、もう逃げられなかった。',
'{O}の打撃の打ち終わり。{M}の{F}が、吸い付くように極まった。'],
suddenLose: [
'{M}のタックルが読まれていた。{O}のカウンターの{G}。一瞬で意識が遠のいた。',
'攻めたはずの{M}が、逆に{G}に捕らえられた。真剣勝負の怖さは、この一瞬にある。',
'{M}の一瞬の判断ミス。{O}はそれを見逃さず、{G}で試合を終わらせた。'],
quickWin: [
'ゴングから、ほとんど時間が経っていない。{M}の{F}が一気に極まった。秒殺の一本だ。',
'開始早々、{M}が組み付いてそのまま{F}。{O}に何もさせない、圧倒的な幕切れだった。',
'{O}の出鼻をくじく{M}の猛攻。そして{F}。試合は、あっという間に終わった。'],
quickLose: [
'ゴングから、ほとんど時間が経っていない。{O}の{G}が一気に極まった。{M}は為す術がなかった。',
'開始早々、{O}の圧に呑まれた。{G}が極まり、試合はあっという間に終わった。',
'{M}が出鼻をくじかれた。そのまま{G}。実力差を、残酷なまでに見せつけられた。'],
squashWin: [
'{M}の圧が一方的に続く。{O}には、反撃の糸口すら見えない。',
'実力差は明らかだった。{M}は全ての局面で{O}を上回り続けた。',
'{M}の攻めが一方的に続く。{O}は防戦一方で、自分の形を作れない。'],
squashLose: [
'{O}の圧が一方的に続く。{M}には、反撃の糸口すら見えない。',
'実力差は明らかだった。{M}は全ての局面で{O}に上回られ続けた。',
'{O}の攻めが一方的に続く。{M}は防戦一方で、自分の形を作れない。'],
grind: [
'グラウンドの攻防が続く。ポジションの取り合いは、地味だが一寸の差が命取りになる。',
'両者とも呼吸が荒い。関節の掛け合い、逃げ合い。技術の削り合いが続いている。',
'{M}も{O}も、汗だくで組み合い続ける。決め手のない時間が、体力を確実に奪っていく。',
'長いグラウンド戦。観客の息を呑む音だけが、会場に響いている。',
'体勢が何度も入れ替わる。どちらも決めきれない。だが疲労は、確実に蓄積していた。',
'関節の攻防は泥仕合の様相を呈してきた。ここからは、技術と根性の総力戦だ。'],
turn: [
'だが{M}は、まだ諦めていない。{O}の攻めのリズムの乱れを、見逃さなかった。',
'押され続けた{M}。だが下からの狙いは、一度も消えていなかった。',
'{O}の圧が一瞬緩んだ。その隙に、{M}が体勢を入れ替えた。']
},
// feedback 55件目：グラップリング専用の実況プール。タックル、パスガード、
// スイープ、ポジションの取り合い、極めの攻防だけを描く。
// 打撃を表す文・技名は一切入れない（検証で機械チェックする）。
grapple: {
intro: [
'ゴング。コンテンダーズのマット。決着は関節と絞め、そしてポイントだけだ。',
'ゴング。両者とも低い姿勢で距離を測る。ここでは派手さは要らない。ポジションの一つひとつが、勝敗に直結する。',
'宇野薫が用意した中立のマット。所属も流派も関係ない。寝技の技術だけが物を言う場所だ。',
'ゴングと同時に組み合った。投げ、タックル、ポジションの奪い合い。地味に見えて、一瞬の油断が命取りになる。',
'静かなゴング。だが組み合った瞬間の圧は、どの試合にも負けていない。'],
atk: [
'{M}の{W}が入った。{O}の体勢が崩れ、ポイントが動いた。',
'{M}がタックルを決めて上を取った。そのままパスガードを狙い、圧をかけ続ける。',
'下から{M}が{W}を狙い続ける。{O}は対応に追われ、攻め手が止まった。',
'{M}が組み勝った。{O}をマットの端まで押し込み、ポジションを支配し始めた。',
'{M}の{W}が深く入った。{O}の呼吸が乱れ、エスケープが遅れ始める。',
'スイープ。{M}が下から体勢を入れ替え、一気に上を奪った。',
'{M}がバックを狙う。{O}は体を入れ替えながら、必死に背中を守った。'],
def: [
'{O}の{W}が深く入った。{M}は体を捻りながら、間一髪でエスケープした。',
'組み際の攻防で{O}が上を取った。{M}は下から関節を狙い、辛うじて凌ぐ。',
'{O}のプレッシャーが増していく。{M}は受けに回りながら、スイープの隙を窺った。',
'{O}に上を取られ、{M}は苦しい体勢で耐える時間が続く。関節への圧が、少しずつ増していく。',
'グラウンドで{O}が主導権を握った。{M}のエスケープは、回を追うごとに遅くなっていく。',
'{O}の{W}。会場がどよめいた。だが{M}は、まだ目が死んでいない。',
'{O}がパスガードを決めた。{M}はハーフガードで粘り、フルガードへ戻そうと足を絡めた。'],
climaxWin: [
'{O}の{G}が極まりかけた――だが{M}は最後の力で体を捻り、エスケープした。流れが、決定的に変わった。',
'あと一寸で極まる{G}。{M}は関節の悲鳴に耐え、紙一重で抜け出した。',
'{O}の{G}が深く入った。だが{M}はタップしない。執念で体勢を入れ替え、危機を脱した。',
'{O}、渾身の{G}。しかし{M}は最後の最後で腕を引き抜いた。会場にどよめきが走る。'],
climaxLose: [
'{M}の{F}が入ったかに見えた。だが{O}は紙一重で外し、体勢を立て直した。',
'{M}の{F}が深く入った。だが{O}はタップしない。時間をかけて、少しずつ抜け出してきた。',
'あと一歩で極まる{F}。だが{O}の体の柔らかさが、最後の数センチを許さなかった。',
'決まったと思った{F}。{O}のエスケープが、それより一瞬だけ速かった。'],
finishWin: [
'{F}で一本！　グラップリングのマットで、{M}の技術が実を結んだ。',
'最後は{F}。{O}の手が、ついにマットを叩いた。',
'{F}が極まった。文句なしの一本勝ちだ。',
'{M}の{F}が、長いポジションの奪い合いに終止符を打った。一本。'],
finishLose: [
'敗れた。{O}の{G}に、タップせざるを得なかった。',
'{O}の{G}が極まった。{M}の手が、悔しさと共にマットを叩いた。',
'一本負け。{O}の技術の前に、{M}の意地は届かなかった。',
'決め手は{G}。あと一歩の差が、勝敗を分けた。'],
finishDraw: [
'判定は引き分け。両者とも極めきれなかったが、ポジションの攻防は一分の隙もなかった。',
'時間いっぱい、決着はつかなかった。ポイントは互角。グラップリングらしい、重い引き分けだ。',
'判定ドロー。極めの応酬に、客席からは惜しみない拍手が送られた。'],
suddenWin: [
'{O}のタックルに、{M}のカウンターの{F}が合った。そのまま極まる。一瞬の決着だった。',
'組み際の一瞬。{M}が{F}に滑り込んだ。{O}が気づいたときには、もう逃げられなかった。'],
suddenLose: [
'{M}のタックルが読まれていた。{O}のカウンターの{G}。一瞬で体勢が固定された。',
'攻めたはずの{M}が、逆に{G}に捕らえられた。グラップリングの怖さは、この一瞬にある。'],
quickWin: [
'ゴングから、ほとんど時間が経っていない。{M}の{F}が一気に極まった。秒殺の一本だ。',
'開始早々、{M}が組み付いてそのまま{F}。{O}に何もさせない、圧倒的な幕切れだった。'],
quickLose: [
'ゴングから、ほとんど時間が経っていない。{O}の{G}が一気に極まった。{M}は為す術がなかった。',
'開始早々、{O}の圧に呑まれた。{G}が極まり、試合はあっという間に終わった。'],
squashWin: [
'{M}の圧が一方的に続く。{O}には、反撃の糸口すら見えない。',
'実力差は明らかだった。{M}は全ての局面で{O}を上回り続けた。'],
squashLose: [
'{O}の圧が一方的に続く。{M}には、反撃の糸口すら見えない。',
'実力差は明らかだった。{M}は全ての局面で{O}に上回られ続けた。'],
grind: [
'グラウンドの攻防が続く。ポジションの取り合いは、地味だが一寸の差が命取りになる。',
'両者とも呼吸が荒い。関節の掛け合い、逃げ合い。技術の削り合いが続いている。',
'体勢が何度も入れ替わる。どちらも決めきれない。だが疲労は、確実に蓄積していた。',
'長いグラウンド戦。観客の息を呑む音だけが、会場に響いている。'],
turn: [
'だが{M}は、まだ諦めていない。{O}の攻めのリズムの乱れを、見逃さなかった。',
'押され続けた{M}。だが下からの狙いは、一度も消えていなかった。',
'{O}の圧が一瞬緩んだ。その隙に、{M}が体勢を入れ替えた。']
},
death: {
intro: [
'ゴング。だが、戦いはリングの中だけでは終わらない。観客の悲鳴と歓声が、最初から交じり合っていた。',
'ゴングと同時に場外の気配。イス、有刺鉄線、そして客席――全部が凶器になる場所で、試合が始まった。',
'ゴング。有刺鉄線のきらめきが、照明に光る。今夜も、血と汗の匂いがする試合になる。',
'入場ゲートから、既に客席は異様な熱気。デスマッチの夜は、始まる前から始まっている。',
'ゴングと同時に両者が場外へなだれ込んだ。戦場は、リングの外に広がっていた。',
'レフェリーの制止など、誰も聞いていない。ゴングが、無法地帯の開幕を告げた。'],
atk: [
'{M}の{W}！　有刺鉄線が軋む音が、会場に響いた。',
'場外で{M}がイスを掴んだ。振り下ろす一撃に、客席から悲鳴が上がる。',
'{M}が{O}を場外に投げ落とした。コンクリートの床に、重い音がした。',
'{M}の{W}が{O}を捉えた。流血しながらも、{O}は笑っている。デスマッチの狂気だ。',
'{M}が有刺鉄線に{O}を押し付けた。鉄線の食い込む音に、客席が沸き上がる。',
'場外乱闘。{M}の{W}が炸裂し、{O}は鉄柵にもたれかかった。',
'{M}、凶器を手にした。振り下ろすたびに、会場の悲鳴と歓声が交じり合う。'],
def: [
'{O}の{W}！　{M}の体が、有刺鉄線に沈んだ。',
'{O}が凶器を手にした。{M}は間一髪でかわしたが、額から血が流れている。',
'場外の攻防で{O}が主導権を握った。{M}は鉄柵に叩きつけられ、うずくまった。',
'{O}の{W}。{M}の体に、赤い線が何本も走った。',
'{O}に有刺鉄線へ投げ込まれた{M}。起き上がるたびに、鉄線が体に食い込んだ。',
'{O}の猛攻。{M}は場外の床に転がり、客席の手が届く場所で倒れ伏した。',
'流血は{M}の方が激しい。{O}は容赦なく、傷口を狙い続けた。'],
climaxWin: [
'{O}の{G}！　カウント……2！　{M}、血まみれのまま肩を上げた。会場が爆発した。',
'{O}の{G}が決まったか――だが{M}は、執念でロープに手を伸ばした。',
'決まったと思った{G}。だが{M}は流血しながらも跳ね返した。デスマッチの意地だ。',
'カウント2.9！　{M}が返した。{O}の顔に、信じられないという表情が浮かんだ。',
'{O}の{G}を、{M}は紙一重で逃れた。体はボロボロでも、目はまだ死んでいない。'],
climaxLose: [
'{M}の{F}！　カウント……2！　{O}が跳ね返した。あと一歩が、届かない。',
'{M}の{F}が決まったかに見えた。だが{O}は血まみれのまま、最後の力で返した。',
'カウント2.9で{O}が返した。{M}は天を仰いだ。この一歩の差が、あまりに遠い。',
'{F}！　場内は総立ち。だが{O}の肩は、カウント3の直前に上がっていた。',
'あと一押し。だが{M}の{F}は、{O}の狂気に跳ね返された。'],
finishWin: [
'{F}で勝利！　血と汗にまみれても、最後に立っていたのは{M}だった。',
'最後は{F}。カウント3。{M}は流血しながら、両腕を天に突き上げた。',
'{F}が決め手になった。{O}は動けない。デスマッチの夜に、{M}の名前が残った。',
'決着は{F}。客席の狂乱が、{M}を英雄として迎えていた。',
'{F}！　ボロボロの体で掴んだ勝利。だがその輝きは、本物だった。',
'最後まで立っていたのは{M}だった。{F}で、凄惨な攻防に幕が下りた。'],
finishLose: [
'敗れた。{O}の{G}の前に、{M}は沈んだ。担架の上で、遠く客席の声を聞いた。',
'{O}の{G}が決め手になった。{M}は血まみれのまま、立ち上がれなかった。',
'カウント3。{M}はマットに倒れ伏し、しばらく動けなかった。',
'最後は{G}。デスマッチの代償を、全身で払う敗北だった。',
'{O}の狂気の前に、{M}の意地もここまでだった。敗北。',
'決め手は{G}。{M}は医務室へ運ばれながら、悔しさを噛み締めた。'],
finishDraw: [
'両者、血まみれで動けなくなった。レフェリーが試合を止めた。勝敗を超えた夜だった。',
'時間切れ。両者とも満身創痍。客席からは、割れんばかりの拍手が送られた。'],
suddenWin: [
'{O}の凶器の一撃をかわした{M}が、そのまま丸め込んだ！　カウント3！　あっけない幕切れに、会場が騒然となる。',
'場外の攻防の最中、{M}が一瞬の隙を突いて{F}。そのまま3カウントが入った。',
'カウンターの{F}！　流血戦が、一瞬で終わった。'],
suddenLose: [
'{M}の凶器の一撃は空を切った。その隙を、{O}が見逃すはずがなかった。丸め込まれて3カウント。',
'決まったと思った{F}は紙一重でかわされた。逆に{G}を浴びて、{M}は沈んだ。',
'{O}のカウンターが全てを終わらせた。{M}は起き上がっても、まだ信じられない顔をしていた。'],
squashWin: [
'{M}の攻めが一方的に続く。{O}は凶器を手にする暇すら与えられない。',
'実力差は明らかだった。{M}は{O}を、リングの内外で圧倒し続けた。',
'{M}の猛攻に、{O}は為す術がない。デスマッチのリングで、力の差が露わになった。'],
squashLose: [
'{O}の攻めが一方的に続く。{M}は凶器を手にする暇すら与えられない。',
'実力差は明らかだった。{M}は{O}に、リングの内外で圧倒され続けた。',
'{O}の猛攻に、{M}は為す術がない。デスマッチのリングで、力の差が露わになった。'],
grind: [
'両者とも流血し、動きが重くなっていく。それでも凶器を手放そうとしない。',
'長い場外戦。両者の体は傷だらけで、客席の熱だけが上がり続けている。',
'{M}も{O}も、満身創痍。それでも目だけは、相手を捉え続けていた。',
'消耗戦の様相。ここからは、痛みに耐える覚悟の勝負だ。',
'両者の体力が底を見せ始めた。だがデスマッチに、引くという選択肢はない。'],
turn: [
'だが{M}は、まだ目が死んでいない。血で霞む視界の先に、{O}の隙を見た。',
'{M}が最後の力を振り絞り、流れを掴み返した。客席の声援が、一気に膨れ上がる。',
'ここまで痛めつけられた{M}。だが最後の最後に、眠っていた狂気が目を覚ました。']
}
};
// 種別専用の導入・決着文（王座戦／防衛戦／抗争戦／対抗戦／引退試合／VT）
var BEAT_KIND = {
titleIntro: [
'ゴング。懸かっているのは、{T}のベルト。リングの空気が、普段の試合とはまるで違う。',
'王座戦のゴングが鳴った。勝てば頂点、負ければ全てを失う一戦だ。',
'ベルトを懸けた一戦。入場の時点で、会場の熱は最高潮に達していた。'],
defenseIntro: [
'王座防衛戦のゴング。王者として迎え撃つ一戦。ベルトの重さが、肩にのしかかる。',
'防衛戦。挑戦者の目は、ベルトしか見ていない。王者{M}は、それを正面から受け止めた。',
'王者のリングに、挑戦者が上がってきた。{T}を守る戦いが始まる。'],
titleFinishWin: [
'{F}で勝利！　王座戦の重圧の中で、{M}が最高の結果を掴んだ。',
'最後は{F}。ベルトを懸けた戦いは、{M}の勝利で幕を閉じた。',
'{F}が決め手。王座戦にふさわしい激闘を、{M}が制した。'],
titleFinishLose: [
'敗れた。ベルトは遠かった。{O}の{G}の前に、{M}の挑戦は終わった。',
'{O}の{G}が決め手に。王座には、あと一歩届かなかった。',
'カウント3。王座戦の厳しさを、{M}は全身で味わった。'],
feudIntro: [
'ゴング。因縁の相手、{O}との一戦。客席の空気も、普段とは違う熱を持っている。',
'抗争戦のゴング。{O}との因縁に、決着をつける時が来た。',
'向き合った瞬間、言葉は要らなかった。{M}と{O}の間には、積もった因縁だけがあった。'],
feudFinishWin: [
'{F}で勝利！　因縁の相手に、リングの上で答えを出した。',
'最後は{F}。{O}との因縁に、ひとまずの決着がついた。',
'{F}が決め手。抗争の行方はまだ分からない。だが今夜は{M}の夜だった。'],
feudFinishLose: [
'敗れた。{O}の{G}の前に沈み、因縁はさらに深くなった。',
'{O}の{G}が決め手に。因縁の決着は、持ち越しになった。',
'カウント3。{M}の悔しさが、抗争をさらに燃え上がらせる。'],
interpromIntro: [
'ゴング。団体の看板を背負う対抗戦。負ければ、団体の格が問われる一戦だ。',
'対抗戦のゴングが鳴った。{M}の背中には、団体全員の視線があった。',
'団体の誇りを懸けた一戦。客席の熱も、声援の質も、普段とは違う。'],
interpromFinishWin: [
'{F}で勝利！　団体の看板を守り切った。控室では、仲間たちが待っていた。',
'最後は{F}。対抗戦の大一番を制し、{M}は団体の誇りを証明した。',
'{F}が決め手。{O}を下し、{M}は対抗戦の主役になった。'],
interpromFinishLose: [
'敗れた。{O}の{G}の前に沈み、団体の看板を守れなかった。',
'{O}の{G}が決め手に。対抗戦の厳しさを、{M}は全身で味わった。',
'カウント3。控室に戻る{M}を、誰も責めなかった。だが悔しさは、消えなかった。'],
retireFinishWin: [
'{F}で有終の勝利！　最後のリングで、{M}は全てを出し切った。',
'最後は{F}。引退試合を勝利で飾り、{M}は満員の拍手に包まれた。'],
retireFinishLose: [
'敗れた。だが{M}の戦いぶりに、会場中が総立ちで拍手を送った。悔いのない、最後のリングだった。',
'{O}の{G}で敗れた。それでも、最後まで自分のプロレスを貫いた{M}に、惜しみない拍手が降り注いだ。'],
vtFinishWin: [
'{F}で一本！　真剣勝負のリングで、プロレスラーの意地を見せた。',
'最後は{F}。異種格闘技のリングで、{M}がプロレスの強さを証明した。',
'{F}が極まった。プロレスラーが、真剣勝負の場で勝った。'],
brideIntro: [
'ゴング。総合格闘技「ブライド」のリング。プロレスの常識が通用しない場所で、{M}の真剣勝負が始まる。',
'ブライドのリングに上がった。観客の質も、空気も、プロレスの会場とはまるで違う。懸かっているのは、プロレスラーの威信だ。',
'大舞台のゴングが鳴った。対するは、総合の世界で生きてきた男。逃げ場のない真剣勝負が始まる。'],
// feedback 55件目：コンテンダーズ専用の導入と、判定決着の文。
// 極めきれなかった試合はポイント判定で勝敗がつく（グラップリングの現実）。
contendersIntro: [
'ゴング。宇野薫プロデュース「コンテンダーズ」。団体もジムも違う者同士が、中立のマットで組み合う。',
'コンテンダーズのマットに上がった。決着は関節と絞め、届かなければポイント判定だ。',
'招待されたのは、寝技に自信のある者だけ。{M}のグラウンドが、他流派の前で試される。'],
grappleJudgeWin: [
'判定――{M}のポイント勝ち！　極めきれなかったが、攻め続けた姿勢が評価された。',
'判定は{M}に軍配。テイクダウンとポジションの支配で、ポイントを積み上げた勝利だ。',
'時間いっぱい。判定は{M}の勝ち。地味だが、グラップリングでは立派な勝ち方だ。'],
grappleJudgeLose: [
'判定負け。極めきれなかった分、ポイントで{O}に及ばなかった。',
'判定は{O}に軍配。ポジションを取られ続けた時間が、最後に響いた。',
'時間いっぱい。判定で敗れた。あと一つの攻めが、{M}には足りなかった。']
};
function chooseBeatSkeleton(fam, kind, win, draw, quality, diff) {
if (draw) return 'attrition';
var favWin = (diff > 0) === win; // 勝者が格上か
if (fam === 'shoot' || fam === 'grapple') {
if (Math.abs(diff) >= 16 && favWin && R() < 0.8) return 'quick';
if (quality >= 75 && R() < 0.75) return 'long';
if (quality <= 32 && R() < 0.4) return 'sudden';
return 'standard';
}
if (Math.abs(diff) >= 18 && favWin && R() < 0.75) return 'squash';
if (win && diff <= -6 && R() < 0.7) return 'comeback';
if (!win && diff >= 8 && R() < 0.5) return 'sudden';
if (quality >= 82 && R() < 0.7) return 'peaks';
if (quality >= 70 && Math.abs(diff) <= 8 && R() < 0.4) return 'attrition';
if (quality <= 32 && R() < 0.45) return 'sudden';
return 'standard';
}
function matchBeats(st, opp, kind, win, draw, quality, opts) {
opts = opts || {};
var me = st.player, my = me.name, op = opp.name;
var isGrap = kind === 'grappling'; // feedback 55件目：コンテンダーズのグラップリング戦
var style = (kind === 'vt' || kind === 'bride')? 'ukei': (promoDef(st, st.promotionId) || {}).style;
if (isGrap) style = 'grappling';
// feedback 54件目：「相手に合わせる」を選んだ対抗戦では、実況の系統も王道に寄せる
// （resolveMatch の総合力計算と一致させる）。
if (kind === 'interprom' && opts.styleChoice === 'match' && opts.oppPromo && (PROMOS[opts.oppPromo] || {}).style === 'oudou') style = 'oudou';
var fam = isGrap? 'grapple': kind === 'vt' || kind === 'bride' || style === 'ukei'? 'shoot': style === 'death'? 'death': 'std';
var F = BEAT_POOLS[fam];
var pool = finisherPool(st, kind);
// 得意技（feedback 51件目）：自分の決め技は固定された看板技（finishers[0]）を優先し、
// 相手の決め技はその選手の sigs を優先する。どちらも無ければ従来プールから引く。
// 1試合の中で同じ技名が何度も出ないよう、使った技は usedMoves に記録して避ける。
var mySigs = (me.finishers || []).map(function (f) { return f.name; });
var oSigs = sigsOf(opp) || [];
var usedMoves = {};
function pickMove(list, avoidUsed) {
if (!list ||!list.length) return null;
for (var mi = 0; mi < 5; mi++) { var mc = pick(list); if (!avoidUsed ||!usedMoves[mc]) { usedMoves[mc] = true; return mc; } }
return null;
}
var fin = mySigs.length? (R() < 0.72? mySigs[0]: pickMove(mySigs, true) || mySigs[0]): pick(pool[bestTech(me.stats)]);
if (fin) usedMoves[fin] = true;
var opFin = oSigs.length? (R() < 0.72? oSigs[0]: pickMove(oSigs, true) || oSigs[0]): pick(pool[bestTech(effStats(st, opp))]);
if (opFin) usedMoves[opFin] = true;
function mv(side) {
var sigs = side === 'me'? mySigs: side === 'opp'? oSigs: null;
if (isGrap) { // グラップリングでは、攻防の技も関節・絞め＋投げだけに限る
var gsigs = (sigs || []).filter(isGrappleLegalMove);
if (gsigs.length && R() < 0.38) { var gsm = pickMove(gsigs, true); if (gsm) return gsm; }
return pickMove(GRAPPLE_W_MOVES, true) || pick(GRAPPLE_W_MOVES);
}
if (sigs && sigs.length && R() < 0.38) { var sm = pickMove(sigs, true); if (sm) return sm; }
var gm = pickMove(pool[pick(['stand', 'throw', 'ground', 'pow', 'spd'])], true);
return gm || pick(pool[pick(['stand', 'throw', 'ground', 'pow', 'spd'])]);
}
if (isGrap) {
// グラップリングの決着は関節・絞めのみ。両者の決め技をサブミッションに差し替える。
// 看板技（先頭）がサブミッションならそれを優先し、そうでなければ得意技の中の
// サブミッション、無ければグラップリングの決め技プールから引く。
usedMoves = {};
var mySubs = mySigs.filter(isSubmissionMove);
fin = mySubs.length? ((mySigs[0] === mySubs[0] && R() < 0.72)? mySubs[0]: pickMove(mySubs, true) || mySubs[0]): pick(pool.ground);
if (fin) usedMoves[fin] = true;
var opSubs = oSigs.filter(isSubmissionMove);
opFin = opSubs.length? ((oSigs[0] === opSubs[0] && R() < 0.72)? opSubs[0]: pickMove(opSubs, true) || opSubs[0]): pick(pool.ground);
if (opFin) usedMoves[opFin] = true;
}
function fill(t, side) {
var s = String(t).split('{M}').join(my).split('{O}').join(op)
.split('{F}').join(fin).split('{G}').join(opFin)
.split('{T}').join((promoDef(st, st.promotionId) || {}).title || '王座');
while (s.indexOf('{W}') >= 0) s = s.replace('{W}', mv(side));
return s;
}
if (!st.recentBeats) st.recentBeats = [];
var usedHere = {};
function take(p, side) {
if (!p ||!p.length) return '';
var txt = '', tries = 0;
do { txt = fill(pick(p), side); tries++; }
while (tries < 7 && (usedHere[txt] || st.recentBeats.indexOf(txt) >= 0));
usedHere[txt] = true;
return txt;
}
function line(p, shake, side) { return { t: take(p, side), shake:!!shake }; }
// 骨格の選択（実力差は勝敗決定と同じ総合力で測る。王座戦の補正も合わせる）
var diff = composite(me.stats, style) - composite(effStats(st, opp), style);
if (kind === 'title') diff -= 7;
var skel = chooseBeatSkeleton(fam, kind, win, draw, quality, diff);
var B = [];
B.push({ t: '対 ' + op, shake: false });
var introPool = F.intro;
if (kind === 'title') introPool = BEAT_KIND.titleIntro;
else if (opts.defense) introPool = BEAT_KIND.defenseIntro;
else if (kind === 'feud') introPool = BEAT_KIND.feudIntro;
else if (kind === 'interprom') introPool = BEAT_KIND.interpromIntro;
else if (kind === 'bride') introPool = BEAT_KIND.brideIntro;
else if (isGrap) introPool = BEAT_KIND.contendersIntro;
B.push(line(introPool, false));
// feedback 54件目：スタイル選択を実況の導入に反映する（王道の相手のときだけ）
if (kind === 'interprom' && opts.oppPromo && (PROMOS[opts.oppPromo] || {}).style === 'oudou' && opts.styleChoice) {
var scIntro = opts.styleChoice === 'match'? [
'{M}は相手の土俵に上がる。パワーと投げの、真っ向勝負だ。',
'{M}は王道のスタイルに合わせにいった。力と技の正面衝突になる。',
'「お前の土俵で戦ってやる」――{M}が王道の間合いを受けて立った。'
]: [
'{M}はUのスタイルを貫く構えだ。寝技と関節で、王道の土俵を崩しにいく。',
'{M}は己のスタイルを曲げない。シュートの間合いで、{O}を仕留めにいく。',
'「合わせる気はない」――{M}はUの戦い方で、真っ向からぶつかりにいった。'
];
B.push({ t: fill(pick(scIntro)), shake: false });
}
function ex(mine) { return line(mine? F.atk: F.def, false, mine? 'me': 'opp'); }
// 得意技の見せ場：その選手の看板以外の得意技が、名前を呼ばれて飛び出す一拍。
// 決め技（fin／opFin）とは別の技を使い、1試合に最大1回まで。
var SIG_SHOW_ME = [
'{M}の得意技、{S}！　{O}の体が大きく泳いだ。',
'ここで{M}の得意技、{S}が出た！　会場のボルテージが跳ね上がる。',
'{M}が得意の{S}を叩き込んだ。{O}の表情が歪む。'];
var SIG_SHOW_OPP = [
'{O}の得意技、{S}！　{M}は紙一重でしのいだ。',
'ここで{O}の得意技、{S}が出た！　{M}の体が大きくぐらついた。',
'{O}が得意の{S}を叩き込んだ。{M}の表情が歪む。'];
// 決め台詞コール（feedback 52件目）：看板技（sigs／finishers の先頭）が
// この試合の決め技になっているとき、見せ場か決着のどちらかで、その選手の
// コールを1回だけ主役として流す。中盤の通常の攻防では流さない。
// feedback 53件目：コールは指定文を核に、前振りと余韻の一文で膨らませる。
// 前振り・余韻は場面（見せ場／決着）でプールを分け、核の文そのものは変えない。
var CALL_LEAD_SHOW = [
'会場の視線が、一気に集まった。',
'空気が変わった。誰もが「来る」と分かった。',
'客席がざわついた。あの構えだ。',
'リングの空気が、一瞬で張り詰めた。'];
var CALL_LEAD_FINISH = [
'決着の時が来た。',
'もう逃げ場はない。',
'全てを終わらせる一手が、来る。',
'リング中央、逃げ場のない距離で――。'];
var CALL_AFTER_SHOW = [
'会場のボルテージが跳ね上がった。',
'客席から、大きなどよめきが漏れた。',
'場内に重い音が響き、ざわめきが広がった。'];
var CALL_AFTER_FINISH = [
'会場は一瞬、静まり返った。',
'客席が息を呑んだ。',
'誰もが、終わりを悟った。',
'リングに、ピンと張った沈黙が落ちた。'];
function pushWrap(pool) {
for (var wi = 0; wi < 4; wi++) {
var wt = pick(pool);
if (!usedHere[wt] && st.recentBeats.indexOf(wt) < 0) { usedHere[wt] = true; B.push({ t: wt, shake: false }); return true; }
}
return false;
}
var callDone = { me: false, opp: false };
function fireCall(mine, phase) {
var key = mine? 'me': 'opp';
if (callDone[key]) return false;
var isSig = mine? (mySigs.length && fin === mySigs[0]): (oSigs.length && opFin === oSigs[0]);
if (!isSig) return false;
var c = mine? playerCall(st, fin): callOf(opp);
if (!c) return false;
// グラップリングでは、コール文にも打撃の語が入っていないものだけを流す
// （決め技がサブミッションの看板技のときだけ、という条件は isSig が担保する）。
if (isGrap && !grappleTextOk(c)) return false;
callDone[key] = true;
if (usedHere[c] || st.recentBeats.indexOf(c) >= 0) return false;
usedHere[c] = true;
if (R() < 0.65) pushWrap(phase === 'finish'? CALL_LEAD_FINISH: CALL_LEAD_SHOW);
B.push({ t: c, shake: true });
if (R() < 0.55) pushWrap(phase === 'finish'? CALL_AFTER_FINISH: CALL_AFTER_SHOW);
return true;
}
// 技の説明（feedback 53件目）：看板技が決着になったとき、そのキャリアで
// その技の説明がまだ出ていなければ、決着の直後に一言だけ添える。
// 見た技は st.player.seenMoves に記録し、キャリア内で技ごとに初回限定。
function finishDesc() {
if (draw) return;
var move = win? fin: opFin;
var isSig = win? (mySigs.length && fin === mySigs[0]): (oSigs.length && opFin === oSigs[0]);
if (!isSig || !move) return;
var d = moveDescOf(move);
if (!d) return;
if (!st.player.seenMoves) st.player.seenMoves = {};
if (st.player.seenMoves[move]) return;
st.player.seenMoves[move] = true;
B.push({ t: move + '――' + d + '。', shake: false });
}
// グラップリングの見せ場は、サブミッション系の得意技だけ・専用の文で出す
var SIG_SHOW_GRAP_ME = [
'{M}の得意技、{S}！　{O}の体勢が大きく崩れた。',
'ここで{M}の得意技、{S}が襲う！　{O}はエスケープに必死だ。',
'{M}が得意の{S}を仕掛けた。極まるか――{O}が体を捻って逃げた。'];
var SIG_SHOW_GRAP_OPP = [
'{O}の得意技、{S}！　{M}は紙一重でエスケープした。',
'ここで{O}の得意技、{S}が襲う！　{M}の体勢が大きく崩れた。',
'{O}が得意の{S}を仕掛けた。極まるか――{M}が体を捻って逃げた。'];
var showcaseUsed = false;
function showcase(mine) {
if (showcaseUsed) return;
var sigs = mine? mySigs: oSigs;
if (isGrap) sigs = sigs.filter(isSubmissionMove); // 打撃系の看板技はこの試合では出さない
if (!sigs.length) return;
if (R() < 0.5 && fireCall(mine, 'show')) { showcaseUsed = true; return; }
var s = pickMove(sigs, true);
if (!s) return;
var t = pick(isGrap? (mine? SIG_SHOW_GRAP_ME: SIG_SHOW_GRAP_OPP): (mine? SIG_SHOW_ME: SIG_SHOW_OPP)).split('{M}').join(my).split('{O}').join(op).split('{S}').join(s);
if (usedHere[t] || st.recentBeats.indexOf(t) >= 0) return;
usedHere[t] = true;
showcaseUsed = true;
B.push({ t: t, shake: true });
}
function exchanges(n) { var first = R() < 0.5; for (var i = 0; i < n; i++) B.push(ex((i % 2 === 0) === first)); }
function climax() { B.push(line(win? F.climaxWin: F.climaxLose, true)); }
function finish() {
var p;
// グラップリングは極めきれない試合も多い。決着の半分近くはポイント判定でつく
// （その場合は決め技のコールも技の説明も出さない）。
if (isGrap && !draw && R() < 0.45) {
B.push(line(win? BEAT_KIND.grappleJudgeWin: BEAT_KIND.grappleJudgeLose, false));
return;
}
if (draw) p = F.finishDraw;
else if (kind === 'title') p = win? BEAT_KIND.titleFinishWin: BEAT_KIND.titleFinishLose;
else if (kind === 'interprom') p = win? BEAT_KIND.interpromFinishWin: BEAT_KIND.interpromFinishLose;
else if (kind === 'feud') p = win? BEAT_KIND.feudFinishWin: BEAT_KIND.feudFinishLose;
else if (kind === 'retirement') p = win? BEAT_KIND.retireFinishWin: BEAT_KIND.retireFinishLose;
else if ((kind === 'vt' || kind === 'bride') && win) p = BEAT_KIND.vtFinishWin;
else p = win? F.finishWin: F.finishLose;
if (!draw) fireCall(win, 'finish'); // 勝者の看板技が決め手なら、決着の直前にコールを主役にする
B.push(line(p,!draw));
finishDesc(); // 看板技が決着なら、初回だけ技の説明を添える（feedback 53件目）
}
if (skel === 'squash') { // 秒殺・圧勝：支配の文＋攻め1本＋決着
B.push(line(win? F.squashWin: F.squashLose, false));
B.push(ex(win));
finish();
} else if (skel === 'quick') { // シュートの早い一本
B.push(ex(win));
fireCall(win, 'finish');
B.push(line(win? F.quickWin: F.quickLose, true));
finishDesc();
} else if (skel === 'sudden') { // あっけない決着：山場なしにふっと終わる
exchanges(ri(1, 2));
B.push(line(win? F.suddenWin: F.suddenLose, true));
} else if (skel === 'comeback') { // 劣勢逆転：押され続け、最後にひっくり返す
for (var ci = 0; ci < 3; ci++) B.push(ex(false));
B.push(line(F.turn, false));
climax();
finish();
} else if (skel === 'peaks') { // 山場連続：両者の決め技が何度も返される
exchanges(2);
if (R() < 0.5) showcase(R() < 0.5);
B.push(line(F.climaxLose, true));
B.push(ex(win));
B.push(line(F.climaxWin, true));
finish();
} else if (skel === 'attrition') { // 消耗戦：疲弊の文を挟む長い試合
var na = ri(4, 6);
for (var ai = 0; ai < na; ai++) {
if (ai % 2 === 1) B.push(line(F.grind, false));
else B.push(ex(ai % 4 === 0));
}
if (!draw && R() < 0.5) climax();
finish();
} else if (skel === 'long') { // シュートの長いグラウンド戦
B.push(line(F.grind, false));
exchanges(2);
if (R() < 0.5) showcase(R() < 0.5);
B.push(line(F.grind, false));
B.push(ex(win));
if (!draw) climax();
finish();
} else { // standard
var nEx = quality >= 85? 5: quality >= 70? 4: quality >= 50? 3: 2;
exchanges(nEx);
if (R() < 0.55) showcase(R() < 0.5);
if (!draw) climax();
finish();
}
// 直近の使用文を記録し、次の試合以降の重複回避に使う
B.forEach(function (b) { st.recentBeats.push(b.t); });
if (st.recentBeats.length > 16) st.recentBeats = st.recentBeats.slice(-16);
B.skeleton = skel;
return B;
}
// ---------- 汎用対戦相手（無名の新人／無名の外国人選手） ----------
// 固有名を持たない相手の層。若いうちは格下・同格と当たって勝ちを拾える興行の形を作る。
function genericOpponent(st, kindKey) {
var conf = (g.PW_GENERIC_OPPONENTS || {})[kindKey] || { name: '無名の新人', lo: 35, hi: 55 };
var style = (promoDef(st, st.promotionId) || {}).style || 'oudou';
var w = STYLE_WEIGHTS[style] || STYLE_WEIGHTS.oudou;
var tilt = Object.keys(w).sort(function (a, b) { return w[b] - w[a]; }).slice(0, 2);
var stats = {};
PW_STAT_KEYS.forEach(function (k) { stats[k] = ri(conf.lo, conf.hi); });
tilt.forEach(function (k) { stats[k] = clamp(stats[k] + ri(3, 7), 5, conf.hi + 5); });
return { name: conf.name, generic: kindKey, stats: stats };
}
function genericChance(st, careerM) {
var gp;
if (careerM < 0) gp = 0.60;        // デビュー前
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
if (!roster.length) return genericOpponent(st, 'foreigner'); // 所属選手が全員去った団体では、無名の外国人選手が相手になる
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
// フリー参戦の他流派選手が団体のリングに上がることがある（現役ロスターとは別の客演枠）
var guests = guestPool(st, pid);
if (guests.length && R() < 0.16) return weightedWrestler(guests, 'ukei', st);
// キャリア初期は格下中心
var pstyle = (promoDef(st, pid) || {}).style || 'oudou';
var sorted = roster.slice().sort(function (a, b) { return composite(effStats(st, a), pstyle) - composite(effStats(st, b), pstyle);});
var pool = careerM >= 0 && careerM < 12 && sorted.length > 2? sorted.slice(0, Math.ceil(sorted.length * 0.6)): sorted;
return pick(pool);
}

// ---------- デビュー ----------
function doDebut(st, out) {
st.phase = 'active';
st.debutAbs = absOf(st.date.y, st.date.m);
var roster = rosterOf(st, st.promotionId).filter(function (w) { return!w.ace; });
var opp = roster.length? pick(roster): rosterOf(st, st.promotionId)[0];
var promo = promoDef(st, st.promotionId) || PROMOS.uwf;
st.player.fans = Math.max(st.player.fans, promo.tier === 3? 120: promo.tier === 2? 60: 25);
var res = resolveMatch(st, opp, 'debut');
out.notices.push({ kind: 'debut', title: 'デビュー戦', text: res.lines.join('\n'), beats: res.beats });
pushHistory(st, promo.name + 'でデビュー。対 ' + opp.name + '、' + (res.win? '勝利': res.draw? '引き分け': '敗北') + '。');
}

// ---------- 対抗戦と「断れない試合」（必須試合キュー） ----------
// 他団体との試合は、文脈（史実の対抗戦・代表選出イベント）がある形でだけ入れる。
// 代表に選ばれた試合は断れない：st.pendingMandatory に積み、UIは出場ボタンだけを出す。
// 後から他の必須試合でも使い回せるよう、キューは {kind:'interprom', oppPromo, fanMult} の形に汎用化してある。
function rivalOf(pid) { return (g.PW_RIVALS || {})[pid] || null;}
function pickInterpromOpponent(st, pid) {
var roster = rosterOf(st, pid);
if (!roster.length) return null;
var champName = st.champions[pid];
if (champName && champName!== 'PLAYER') {
var c = roster.filter(function (w) { return w.name === champName;});
if (c.length) return c[0];
}
var ace = roster.filter(function (w) { return w.ace;});
if (ace.length) return ace[0];
return weightedWrestler(roster, (promoDef(st, st.promotionId) || {}).style || 'oudou', st);
}
function queueMandatory(st, out, m, notice) {
st.pendingMandatory = m;
out.notices.push(notice);
pushHistory(st, '【' + notice.title + '】' + PROMOS[m.oppPromo].name + 'との対抗戦の代表に選ばれた。断る道はない。');
}
// 1995年10月「真日本対UFW全面対抗戦」の当事者化。
// UFW所属でデビュー済みなら代表戦（断れない試合）。他のU団体所属時は見届ける側の物語イベント。
function checkInterprom95(st, out) {
if (st.date.y!== 1995 || st.date.m!== 10) return;
if (!st.promotionId) return;
if (!st.firedSpot) st.firedSpot = {};
if (st.firedSpot.pw_taikou95) return;
st.firedSpot.pw_taikou95 = true;
if (st.promotionId === 'ufw' && st.phase === 'active' &&!st.pendingMandatory && st.player.injury === 0 && rosterOf(st, 'shinnihon').length) {
var txt = '東京ドーム、真日本プロレスとの全面対抗戦。その代表の一人に、お前の名前が挙がった。「最強」の看板を背負う一戦だ。選ばれた以上、断る道はない。';
queueMandatory(st, out, { kind: 'interprom', id: 'taikou95', oppPromo: 'shinnihon', fanMult: 2.6, title: '全面対抗戦・代表戦' },
{ kind: 'mandatory', mandatoryId: 'taikou95', title: '全面対抗戦――代表に選ばれた', text: txt });
return;
}
// 見届ける側（UFWの新弟子／他のU団体所属）
var watch = st.promotionId === 'ufw'?
'東京ドーム。真日本プロレスとの全面対抗戦を、新弟子のお前はセコンドの手伝いをしながら見つめた。結果は真日本の5勝3敗。メインでは大将・高田伸彦が武藤啓司に敗れた。控室に戻る先輩たちの、誰も口を開かない重い空気。「最強」を掲げる団体の現実を、デビュー前の体に刻み込んだ夜だった。':
'東京ドーム。真日本プロレス対UFWインターナショナルの全面対抗戦が開かれた。結果は真日本の5勝3敗、メインでは武藤啓司が高田伸彦を破った。Uの本流が王道に挑んだ夜の熱は、テレビ越しでも伝わってきた。――外の世界の頂点は、まだ遠い。';
var res = applyMonthlyFx(st, { stats: { brain: 2 }});
var body = watch;
if (res.notes.length) body += '\n（' + res.notes.join('、') + '）';
out.notices.push({ kind: 'taikouWatch', title: '東京ドームの全面対抗戦', text: body });
pushHistory(st, '東京ドームの全面対抗戦を見届けた。');
}
// 汎用の対抗戦スポット：全面対抗戦が組まれ、団体の代表に選ばれる（キャリアで1回まで・断れない）
function rollInterprom(st, out) {
if (st.phase!== 'active' || st.pendingMandatory || st.mustTransfer) return;
if (!st.firedSpot) st.firedSpot = {};
if (st.firedSpot.pw_taikou_generic) return;
var rival = rivalOf(st.promotionId);
if (!rival || st.dissolved[rival]) return;
if (st.player.fans < 1500 || st.player.injury > 0) return;
if (!rosterOf(st, rival).length) return;
// 王者やエースは、対抗戦の代表に選ばれやすい（団体の顔への注目）
var ipChance = (st.player.isChampion || st.player.acePromo === st.promotionId)? 0.16: 0.07;
if (R() >= ipChance) return;
st.firedSpot.pw_taikou_generic = true;
var txt = PROMOS[rival].name + 'との全面対抗戦が組まれ、' + PROMOS[st.promotionId].name + 'の代表に選ばれた。団体の看板を背負う大一番だ。この指名に、断るという選択肢はなかった。';
queueMandatory(st, out, { kind: 'interprom', id: 'taikouGen', oppPromo: rival, fanMult: 2.2, title: '全面対抗戦・代表戦' },
{ kind: 'mandatory', mandatoryId: 'taikouGen', title: '全面対抗戦――代表に選ばれた', text: txt });
}

// ---------- トーナメント（王座とは別の頂点） ----------
// 各U団体の年1回の勝ち抜き戦。大会名は実在のものに寄せた（feedback 55件目で是正：
// リングズ＝メガバトル・トーナメント／UFW＝1億円トーナメント／バンクラス＝ネオブラッド・トーナメント。
// 「コンテンダーズ」は宇野薫プロデュースの中立グラップリングイベントで、別枠で実装する）。
// 他の試合は結果だけが語られ、プレイヤーは準決勝と決勝の2試合を戦う（必須試合キューに乗る）。
// 優勝は player.tourneyWins に記録され、キャリアの節目としてサマリーに残る。
var PW_TOURNAMENTS = {
rings: { name: 'メガバトル・トーナメント', month: 1, gate: 500 },
ufw: { name: '1億円トーナメント', month: 8, gate: 500 },
pancrase: { name: 'ネオブラッド・トーナメント', month: 11, gate: 500 },
own: { name: '旗揚げ記念トーナメント', month: 5, gate: 300 }
};
function tourneyOpp(st, stage) {
var roster = rosterOf(st, st.promotionId);
if (!roster.length) return null;
var style = (promoDef(st, st.promotionId) || {}).style || 'ukei';
var sorted = roster.slice().sort(function (a, b) { return composite(effStats(st, a), style) - composite(effStats(st, b), style);});
if (stage >= 2) return sorted[sorted.length - 1]; // 決勝の相手は団体の最強格
var myC = composite(st.player.stats, style);
var mid = sorted.filter(function (w) { return composite(effStats(st, w), style) <= myC + 10;});
return weightedWrestler(mid.length? mid: sorted, style, st);
}
function queueTourneyMatch(st, out, stage) {
var def = PW_TOURNAMENTS[st.tourney.org];
var opp = tourneyOpp(st, stage);
if (!opp) { st.tourney = null; return;}
st.pendingMandatory = { kind: 'tournament', id: st.tourney.tid, tourneyStage: stage, oppName: opp.name, title: def.name + (stage >= 2? '・決勝': '・準決勝') };
if (stage >= 2) {
out.notices.push({ kind: 'mandatory', mandatoryId: st.tourney.tid, title: def.name + '――決勝',
text: '決勝の相手は ' + opp.name + '。トーナメントの頂点まで、あと一勝だ。' });
} else {
out.notices.push({ kind: 'mandatory', mandatoryId: st.tourney.tid, title: def.name + '――出場が決まった',
text: (promoDef(st, st.promotionId) || {}).name + 'の年一回のトーナメント「' + def.name + '」への出場が決まった。王座とは別の、もう一つの頂点だ。他の試合は既に消化され、準決勝の相手は ' + opp.name + '。勝ち抜けば、決勝が待っている。' });
pushHistory(st, def.name + 'への出場が決まった。');
}
}
function checkTournament(st, out) {
ensureNewState(st);
if (st.tourney && st.tourney.org!== st.promotionId) st.tourney = null; // 移籍・分裂で所属が変われば大会は流れる
if (st.phase!== 'active' ||!st.promotionId || st.mustTransfer) return;
if (st.pendingMandatory || st.player.injury > 0) return; // 試合の予定や怪我がある間は組まない（翌月に回る）
if (st.tourney) { queueTourneyMatch(st, out, st.tourney.stage); return;}
var def = PW_TOURNAMENTS[st.promotionId];
if (!def) return;
if (st.date.m!== def.month) return;
if (st.tourneyDone[st.promotionId] === st.date.y) return;
if (st.player.fans < def.gate) return;
if (rosterOf(st, st.promotionId).length < 3) return;
st.tourneyDone[st.promotionId] = st.date.y;
st.tourney = { tid: 'tourney_' + st.promotionId, org: st.promotionId, stage: 1 };
queueTourneyMatch(st, out, 1);
}

// ---------- ブライド参戦（オファー制） ----------
// ブライドは所属団体ではなく「呼ばれる場所」。参戦はオファーの形で届き、断ることもできる
// （対抗戦の代表選出のような必須試合とは別扱い。ただし真日本のVT指名経由は指名制のまま）。
// 門番：ファン800人以上＋寝技・立ち技の平均が一定以上（または王座獲得経験）。
// 藤腹組の方針 shomei（証明の場）があると門が下がり、誘いの確率も上がる。形質 jissen も門が少し下がる。
function brideGateOk(st) {
var skill = (st.player.stats.ground + st.player.stats.stand) / 2;
var gate = orgPolicy(st) === 'shomei'? 50: st.player.trait === 'jissen'? 54: 58;
var fansGate = 800;
if (st.flags && st.flags.vowGracie) { gate -= 6; fansGate = 500;} // 高田の仇を討つ誓い（1997年の敗北の場面）で、門が少し下がる
return st.player.fans >= fansGate && (skill >= gate || st.player.titlesWon > 0);
}
function rollBrideOffer(st, out) {
if (!brideFounded(st)) return;
if (st.promotionId === 'bride') return; // ブライド所属中は自団体の試合が本線。参戦オファーは来ない
if (st.phase!== 'active' || st.pendingBrideOffer || st.pendingMandatory || st.mustTransfer) return;
if (st.player.injury > 0) return;
var abs = absOf(st.date.y, st.date.m);
if (abs - (st.player.lastBrideOfferAbs == null? -99: st.player.lastBrideOfferAbs) < 6) return; // 誘いの間隔
if (abs - (st.player.lastBrideAbs == null? -99: st.player.lastBrideAbs) < 2) return; // 参戦直後は空ける
if (!brideGateOk(st)) return;
if (!bridePool(st).length) return;
// 王者やエースには、ブライドからの声も増える
var chance = orgPolicy(st) === 'shomei'? 0.22: (st.player.isChampion || st.player.acePromo === st.promotionId)? 0.18: 0.11;
if (R() >= chance) return;
st.player.lastBrideOfferAbs = abs;
st.pendingBrideOffer = true;
out.notices.push({ kind: 'brideOffer', title: 'ブライドからの参戦オファー', text: '総合格闘技「ブライド」から、参戦のオファーが届いた。プロレスのリングとは違う、本物の強さだけが問われる舞台だ。受けるか、断るかは自分で決められる。' });
pushHistory(st, 'ブライドから参戦オファーが届いた。');
}
function declineBride(st) {
st.pendingBrideOffer = false;
return { lines: ['ブライドからのオファーを断った。今は、自分のリングに集中する。'] };
}
// ブライドのリングでの対戦相手の選出（格が足りなければ最強格は来ない）
// 相手プールは所属ファイター＋フリー参戦の格闘家（mmaPool）
function pickBrideOpponent(st) {
var pool = mmaPool(st);
if (!pool.length) return null;
var myC = composite(st.player.stats, 'ukei');
var sorted = pool.slice().sort(function (a, b) { return composite(effStats(st, a), 'ukei') - composite(effStats(st, b), 'ukei'); });
var cand = sorted.filter(function (w) { return composite(effStats(st, w), 'ukei') <= myC + 16; });
if (!cand.length) cand = [sorted[0]];
if (myC >= 76) cand = sorted; // 強者には最強格（ヒクソン・桜庭級）も立ちはだかる
return weightedWrestler(cand, 'ukei', st);
}
// ブライド参戦の試合を実行する（相手はブライド所属ファイターから）
function doBrideMatch(st, out) {
var opp = pickBrideOpponent(st);
if (!opp) return null;
var res = resolveMatch(st, opp, 'bride');
st.player.lastBrideAbs = absOf(st.date.y, st.date.m);
pushHistory(st, 'ブライドに参戦。対 ' + opp.name + '、' + (res.win? '勝利': res.draw? '引き分け': '敗北') + '。');
return res;
}

// ---------- 各地の舞台への参戦オファー（フリーの命綱／大晦日） ----------
// フリーの選手は定期興行を持たないため、試合はこのオファーで確保する（頻度は高め＋
// 2ヶ月試合がなければ必ず届く保証つき）。ブライド所属・U団体所属にも低頻度で届く。
// 舞台の定義は data.js の PW_STAGES（期間・門番・ファン倍率・相手プール）。
// 大晦日は12月専用の特別枠：ブライド所属／フリー／ブライド実績や人気のある選手に年1回。
function stageDefs() { return g.PW_STAGES || {}; }
function stageWindowOk(st, def) {
var abs = absOf(st.date.y, st.date.m);
if (def.from && abs < absOf(def.from.y, def.from.m)) return false;
if (def.to && abs > absOf(def.to.y, def.to.m)) return false;
return true;
}
function oomisokaEligible(st) {
if (st.date.y < 2000) return false;
if ((st.player.lastOomisokaY || 0) === st.date.y) return false;
return st.promotionId === 'bride' || st.promotionId === 'free' ||
(st.player.brideWins || 0) >= 2 || st.player.fans >= 8000;
}
function rollStageOffer(st, out) {
if (st.phase!== 'active' || st.pendingStageOffer || st.pendingMandatory || st.mustTransfer) return;
if (st.pendingBrideOffer) return; // オファーは同時に一つまで
if (st.player.injury > 0) return;
var abs = absOf(st.date.y, st.date.m);
var isFree = st.promotionId === 'free';
var defs = stageDefs();
// 大晦日（12月・2000年以降）：条件を満たす選手へ、年に一度の大舞台の誘い
if (st.date.m === 12 && defs.oomisoka && oomisokaEligible(st)) {
if (isFree || st.promotionId === 'bride' || R() < 0.8) {
var oname = (st.date.y % 2 === 0)? 'ブライドの大晦日大会': '大晦日――猪木祭りの系譜';
st.pendingStageOffer = { stageId: 'oomisoka', name: oname, fanMult: defs.oomisoka.fanMult };
st.player.lastStageOfferAbs = abs;
out.notices.push({ kind: 'stageOffer', title: '大晦日の大舞台への出場オファー',
text: '大晦日の格闘技の大舞台から、出場のオファーが届いた。一年で一番大きな夜。相手には最強格が用意される。受けるか、断るかは自分で決められる。' });
pushHistory(st, '大晦日の大舞台から出場オファーが届いた。');
return;
}
}
var lastOffer = st.player.lastStageOfferAbs == null? -99: st.player.lastStageOfferAbs;
var gap = isFree? 1: 3; // フリーは試合が生きる糧。間隔を詰めて枯らさない
if (abs - lastOffer < gap) return;
var chance = isFree? 0.8: st.promotionId === 'bride'? 0.10: 0.06;
if (isFree && abs - st.player.lastMatchAbs >= 2) chance = 1; // 2ヶ月試合がなければ必ず届く
if (R() >= chance) return;
var cands = [];
Object.keys(defs).forEach(function (sid) {
if (sid === 'oomisoka') return;
if (sid === 'contenders') return; // コンテンダーズの招待は rollContendersOffer が専用に扱う
var def = defs[sid];
if (!stageWindowOk(st, def)) return;
if (st.player.fans < (def.gate || 0)) return;
if (!isFree && sid === 'pancrase') return; // 団体所属の選手の他団体参戦は、対抗戦の役目
cands.push({ sid: sid, def: def });
});
if (!cands.length) return;
var total = 0; cands.forEach(function (c) { total += c.def.weight || 10; });
var x = R() * total, chosen = cands[cands.length - 1];
for (var i = 0; i < cands.length; i++) { x -= cands[i].def.weight || 10; if (x <= 0) { chosen = cands[i]; break; } }
st.pendingStageOffer = { stageId: chosen.sid, name: chosen.def.name, fanMult: chosen.def.fanMult };
st.player.lastStageOfferAbs = abs;
out.notices.push({ kind: 'stageOffer', title: chosen.def.name + 'からの参戦オファー', text: stageOfferText(chosen.sid, chosen.def) });
pushHistory(st, chosen.def.name + 'から参戦オファーが届いた。');
}
function stageOfferText(sid, def) {
switch (sid) {
case 'pancrase': return 'バンクラスから、一大会限りの参戦オファーが届いた。完全実力主義のリングは、フリーの実力を測る物差しになる。受けるか、断るかは自分で決められる。';
case 'deep': return '新興の総合格闘技「ディープ」から参戦オファーが届いた。中堅の登竜門として知られる舞台だ。受けるか、断るかは自分で決められる。';
case 'ufo': return '猪木が絡む新団体「ユーフォー」から参戦オファーが届いた。短命に終わるかもしれないが、話題と規模は大きい。受けるか、断るかは自分で決められる。';
case 'heroz': return '話題の総合格闘技「HERO\'Z」から参戦オファーが届いた。テレビの注目度が高く、勝てば名前が一気に広まる舞台だ。受けるか、断るかは自分で決められる。';
case 'ufs': return '海の向こうの総合格闘技「UFS」から、めったにない大きなオファーが届いた。世界最強を決める金網の舞台だ。受けるか、断るかは自分で決められる。';
}
return def.name + 'から参戦オファーが届いた。受けるか、断るかは自分で決められる。';
}
function declineStageOffer(st) {
var o = st.pendingStageOffer;
st.pendingStageOffer = null;
return { lines: [(o? o.name: '舞台') + 'からのオファーを断った。'] };
}
// 参戦先ごとの対戦相手の選出
function pickStageOpponent(st, sid) {
var def = stageDefs()[sid] || {};
var poolType = def.opp || 'bride';
if (poolType === 'grapplers') return pickContendersOpponent(st);
if (poolType === 'pancrase') {
var pr = rosterOf(st, 'pancrase').concat(freelancePool(st, 'pancrase'));
if (pr.length) return weightedWrestler(pr, 'ukei', st);
poolType = 'vt';
}
if (poolType === 'vt') { // ディープ：中堅の登竜門。フリーの実名選手が相手になることもある
var deepFl = freelancePool(st, 'deep');
if (deepFl.length && R() < 0.55) return weightedWrestler(deepFl, 'ukei', st);
var vopp = pick(g.PW_VT_OPPONENTS);
var scaled = { name: vopp.name, stats: {} };
var yrBoost = clamp((st.date.y - 2001) * 1.2, 0, 10);
for (var k in vopp.stats) scaled.stats[k] = clamp(Math.round(vopp.stats[k] * 0.92 + yrBoost), 5, 99);
return scaled;
}
var pool = mmaPool(st);
if (!pool.length) return null;
if (poolType === 'brideTop') { // UFS・大晦日：最強格が相手になる
var sorted = pool.slice().sort(function (a, b) { return composite(effStats(st, b), 'ukei') - composite(effStats(st, a), 'ukei'); });
return weightedWrestler(sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2))), 'ukei', st);
}
return pickBrideOpponent(st);
}
// ---------- コンテンダーズ（feedback 55件目） ----------
// 宇野薫プロデュース「THE CONTENDERS」（1999〜2003）。団体・ジムの垣根を越えた
// 中立イベントで、打撃なしのグラップリング専門大会。リングズの大会ではない。
// 招待は年に1〜2回ほど、寝技テクニック60以上かファン1,000人以上の選手に届く。
// 相手は他流派・他団体のグラップラー（フリー参戦プール＋各団体の寝技系選手）。
function contendersWindowOk(st) {
var def = stageDefs().contenders;
if (!def) return false;
return stageWindowOk(st, def);
}
function rollContendersOffer(st, out) {
if (!contendersWindowOk(st)) return;
if (st.phase!== 'active' ||!st.debutAbs) return; // デビューした現役選手だけが招かれる
if (st.pendingStageOffer || st.pendingBrideOffer || st.pendingMandatory || st.mustTransfer) return;
if (st.player.injury > 0) return;
if (!(st.player.stats.ground >= 60 || st.player.fans >= 1000)) return; // 招待の条件
var abs = absOf(st.date.y, st.date.m);
if (abs - (st.player.lastContendersOfferAbs == null? -99: st.player.lastContendersOfferAbs) < 5) return; // 招待の間隔
if (abs - (st.player.lastContendersAbs == null? -99: st.player.lastContendersAbs) < 4) return; // 参戦直後は空ける
if (!pickContendersOpponent(st)) return;
if (R() >= 0.45) return; // 月次の抽選。間隔と合わせて年に1〜2回ほどの招待になる
var def = stageDefs().contenders;
st.pendingStageOffer = { stageId: 'contenders', name: def.name, fanMult: def.fanMult };
st.player.lastContendersOfferAbs = abs;
st.player.lastStageOfferAbs = abs; // 他の舞台オファーとも間隔を空ける
out.notices.push({ kind: 'stageOffer', title: 'コンテンダーズへの招待',
text: '宇野薫プロデュースのグラップリングイベント「コンテンダーズ」から、招待が届いた。団体もジムも違う者同士が中立のマットで組み合う、寝技だけの大会だ。相手は他流派のグラップラー。受けるか、断るかは自分で決められる。' });
pushHistory(st, 'コンテンダーズから招待が届いた。');
}
// コンテンダーズの対戦相手：フリー参戦プール全員＋自団体以外の寝技系選手
function pickContendersOpponent(st) {
var pool = [], seen = {};
function add(w) { if (w &&!seen[w.name]) { seen[w.name] = true; pool.push(w); } }
freelancers().forEach(function (f) { if (freelanceActive(st, f)) add(f); });
PROMO_IDS.forEach(function (pid) {
if (pid === st.promotionId) return; // 同じ団体の選手とは当たらない（他流派との勝負）
rosterOf(st, pid).forEach(function (w) { if (effStats(st, w).ground >= 62) add(w); });
});
if (!pool.length) return null;
var myC = composite(st.player.stats, 'grappling');
var sorted = pool.slice().sort(function (a, b) { return composite(effStats(st, a), 'grappling') - composite(effStats(st, b), 'grappling'); });
var cand = sorted.filter(function (w) { return composite(effStats(st, w), 'grappling') <= myC + 18; });
if (!cand.length) cand = [sorted[0]];
if (myC >= 72) cand = sorted; // 強者には最強格のグラップラーも立ちはだかる
// 高坂剛はコンテンダーズで優勝して名を上げ、海の向こうのUFSのレギュラーになった男
// （史実の補足、feedback 55件目の追加指定）。この舞台では目玉級の強豪として、
// 格の範囲の外にいても候補に入り、登場の重みも大きくする。能力は1999年の
// 「上昇」フェイズでグラップリングでも最強格寄りになる既存の配分のまま。
var tk = pool.filter(function (w) { return w.name === '高坂剛'; });
if (tk.length) {
if (cand.indexOf(tk[0]) < 0) cand = cand.concat(tk);
cand = cand.concat(tk, tk); // 重み3倍で目玉級の登場率にする
}
return weightedWrestler(cand, 'grappling', st);
}
// 参戦オファーを受けた試合を実行する
function doStageMatch(st, out) {
var o = st.pendingStageOffer;
if (!o) return null;
st.pendingStageOffer = null;
if (o.stageId === 'contenders') { // コンテンダーズはグラップリングルールで戦う
var copp = pickStageOpponent(st, 'contenders');
if (!copp) return null;
var cres = resolveMatch(st, copp, 'grappling', { fanMult: o.fanMult || 4 });
var cabs = absOf(st.date.y, st.date.m);
st.player.lastStageAbs = cabs;
st.player.lastContendersAbs = cabs;
if (cres.win) st.player.contendersWins = (st.player.contendersWins || 0) + 1;
else if (cres.draw) st.player.contendersDraws = (st.player.contendersDraws || 0) + 1;
else st.player.contendersLosses = (st.player.contendersLosses || 0) + 1;
pushHistory(st, 'コンテンダーズに参戦。対 ' + copp.name + '、' + (cres.win? '勝利': cres.draw? '引き分け': '敗北') + '。');
return cres;
}
var opp = pickStageOpponent(st, o.stageId);
if (!opp) return null;
var res = resolveMatch(st, opp, 'stage', { fanMult: o.fanMult, qualityPlus: o.stageId === 'oomisoka'? 10: 5 });
st.player.lastStageAbs = absOf(st.date.y, st.date.m);
if (res.win) st.player.stageWins = (st.player.stageWins || 0) + 1;
else if (!res.draw) st.player.stageLosses = (st.player.stageLosses || 0) + 1;
if (o.stageId === 'oomisoka') { // 大晦日はブライドの系譜の大舞台。ブライド戦績にも刻む
st.player.lastOomisokaY = st.date.y;
if (res.win) st.player.brideWins = (st.player.brideWins || 0) + 1;
else if (!res.draw) st.player.brideLosses = (st.player.brideLosses || 0) + 1;
st.player.lastBrideAbs = absOf(st.date.y, st.date.m);
}
pushHistory(st, o.name + 'に参戦。対 ' + opp.name + '、' + (res.win? '勝利': res.draw? '引き分け': '敗北') + '。');
return res;
}

// ---------- 主人公への問いかけ（デビュー3年目）と形質 ----------
// デビューから36ヶ月が経った月送りで1回だけ発火する。旧セーブでその月を過ぎていれば
// abs - debutAbs === 36 を満たさないため、遡って発火することはない（節目シーンと同じ扱い）。
function checkQuiz(st, out) {
if (st.phase!== 'active' ||!st.debutAbs) return;
if (st.player.trait || st.pendingQuiz) return;
if (absOf(st.date.y, st.date.m) - st.debutAbs!== 36) return;
st.pendingQuiz = { step: 0, scores: { jissen: 0, nekkyo: 0, champion: 0 }, firstAxis: null };
out.notices.push({ kind: 'quiz', title: 'デビュー3年――自分はどうしたいのか', text: 'デビューから3年が経った。若手の時間は、終わりつつある。――自分は、どういうレスラーになりたいのか。' });
}
function answerQuiz(st, idx) {
var qz = st.pendingQuiz;
if (!qz) return { lines: [] };
var qs = g.PW_QUIZ || [];
var q = qs[qz.step];
if (!q) { st.pendingQuiz = null; return { lines: [] }; }
var c = q.choices[idx] || q.choices[0];
if (qz.step === 0) qz.firstAxis = c.axis;
qz.scores[c.axis] = (qz.scores[c.axis] || 0) + 1;
var lines = ['「' + c.label + '」――そう答えた。'];
qz.step++;
if (qz.step < qs.length) return { lines: lines };
// 形質の決定：最多の軸。同点の場合は最初の問いの答え、それも並べば jissen→champion→nekkyo の順
var order = ['jissen', 'champion', 'nekkyo'];
var best = null, bs = -1;
order.forEach(function (ax) {
var s = qz.scores[ax] || 0;
if (s > bs || (s === bs && ax === qz.firstAxis)) { best = ax; bs = s; }
});
st.pendingQuiz = null;
st.player.trait = best;
var tr = (g.PW_TRAITS || {})[best];
lines.push('問いへの答えが、一つの形に結晶した。――自分のプロレスは、ここから変わっていく。');
lines.push('【形質：' + (tr? tr.name: best) + '】' + (tr? tr.desc: ''));
pushHistory(st, 'デビュー3年の問いかけを経て、形質「' + (tr? tr.name: best) + '」が定まった。');
return { lines: lines };
}

// ---------- 主人公が団体のエースになる展開 ----------
// 到達条件（全てを満たす）：
//   1. その団体の現王者である（st.champions[pid] === 'PLAYER'）
//   2. 王座防衛を1回以上果たしている
//   3. その団体のエース格の選手に勝利したことがある（aceBeaten）
//   4. ファン数が、その団体の王座挑戦条件（titleGate）の2倍以上
// 就任は月送りで判定し、シーンを出す。移籍すると座を失う（transfer で解除）。
function checkAce(st, out) {
if (st.phase!== 'active' ||!st.promotionId) return;
var pid = st.promotionId;
if (st.player.acePromo === pid) return;
var promo = promoDef(st, pid);
if (!promo) return;
if (st.champions[pid]!== 'PLAYER') return;
if ((st.player.titleDefenses || 0) < 1) return;
if (!(st.player.aceBeaten && st.player.aceBeaten[pid])) return;
if (st.player.fans < promo.titleGate * 2) return;
st.player.acePromo = pid;
pushHistory(st, promo.name + 'のエース――団体の顔として認められた。');
fireScene(st, out, 'ace', { once: 'ace_' + pid, ctx: { org: pid } });
}

// ---------- 強制防衛戦（王者になってから先の話） ----------
// 王座は獲ったら終わりではない。保持中は団体から防衛戦が指名され、必須試合として来る。
// 予定は戴冠時と防衛成功のたびに2〜3ヶ月先へ置き直す（st.player.nextDefenseAbs）。
// 時期が来たら pendingMandatory（kind:'defense'）に入れる。怪我で欠場中は回復後に回す。
// 挑戦者は所属ロスターの現在値（effStats）で最上位の者。直前の挑戦者とは別の者を優先する。
// 王者を目標に掲げる若手（youngRival）が育ってきた頃には、その若手が名前つきで挑戦してくる。
var PW_YOUNG_NAMES = ['新井隼人', '森下翔太', '高梨大輔', '小野寺誠', '沢田蓮', '工藤颯', '三島海斗', '榊原悠'];
function pickDefenseChallenger(st) {
var pid = titlePidOf(st); // フリーの王者はブライド王座の防衛戦になる
var roster = rosterOf(st, pid);
if (!roster.length) return null;
var style = (promoDef(st, pid) || {}).style || 'ukei';
var sorted = roster.slice().sort(function (a, b) { return composite(effStats(st, b), style) - composite(effStats(st, a), style);});
var last = st.player.lastChallenger;
var cand = sorted.filter(function (w) { return w.name!== last;});
return (cand.length? cand: sorted)[0];
}
// 若手の挑戦者オブジェクトを、その時点の主人公の実力に少し及ばない強さで組み立てる
function buildYoungChallenger(st) {
var name = (st.player.youngRival && st.player.youngRival.name) || '若き挑戦者';
var style = (promoDef(st, titlePidOf(st)) || {}).style || 'ukei';
var target = composite(st.player.stats, style) - ri(4, 9);
var stats = {};
PW_STAT_KEYS.forEach(function (k) { stats[k] = clamp(Math.round(target + ri(-5, 5)), 25, 96);});
stats.cha = clamp(Math.round(target - ri(8, 16)), 20, 90); // 華はまだ王者に及ばない
stats.brain = clamp(Math.round(target - ri(4, 10)), 20, 92);
var best = pick(['stand', 'throw', 'ground', 'pow', 'spd']);
stats[best] = clamp(stats[best] + 6, 25, 97); // 一つだけ、光る武器がある
return { name: name, stats: stats };
}
function checkDefense(st, out) {
if (st.phase!== 'active' ||!st.promotionId) return;
if (!st.player.isChampion || st.champions[titlePidOf(st)]!== 'PLAYER') {
if (st.player.nextDefenseAbs != null) st.player.nextDefenseAbs = null; // 王座を失えば義務は終わる
return;
}
if (st.pendingMandatory || st.mustTransfer) return;
if (st.player.injury > 0) return; // 怪我で欠場中は、防衛戦は回復後に回す
var abs = absOf(st.date.y, st.date.m);
if (st.player.nextDefenseAbs == null) { st.player.nextDefenseAbs = abs + ri(2, 3); return;} // 旧セーブ等で未設定なら、ここから起算する
if (abs < st.player.nextDefenseAbs) return;
// 挑戦者の決定：育った若手が名前を挙げることがある
var youngFight = false, oppName = null;
if (st.player.youngRival &&!st.player.youngChallenged && (st.player.reignDefenses || 0) >= 1 && R() < 0.45) {
youngFight = true; oppName = st.player.youngRival.name;
} else {
var ch = pickDefenseChallenger(st);
if (!ch) { st.player.nextDefenseAbs = abs + 1; return;}
oppName = ch.name;
}
st.player.nextDefenseAbs = null; // 試合の結果を受けて、防衛成功なら onDefenseResult が次の予定を置く
st.player.lastChallenger = oppName;
st.pendingMandatory = { kind: 'defense', id: 'defense', oppPromo: titlePidOf(st), oppName: oppName, young: youngFight, title: (promoDef(st, titlePidOf(st)) || {}).title + '防衛戦' };
// 挑戦者の挑発：防衛戦の前に、その挑戦者が王者を名指しで挑発する場面を挟む
fireScene(st, out, pick(['provoke', 'provoke2', 'provoke3']), { ctx: { challenger: oppName, org: titlePidOf(st) } });
out.notices.push({ kind: 'mandatory', mandatoryId: 'defense', title: '王座防衛戦――挑戦者の指名',
text: '団体から、次期防衛戦の指名が正式に届いた。挑戦者は ' + oppName + '。\n王座を持つ者である以上、この指名に断る道はない。ベルトを守る戦いが、始まる。' });
pushHistory(st, '王座防衛戦の指名を受けた。挑戦者は ' + oppName + '。');
}
// 防衛戦の結果処理（必須防衛戦と、通常試合に紛れて来る防衛戦で共用）
// 勝ち・引き分けは防衛成功。成功したら次の防衛戦を2〜3ヶ月後に予定し、節目（3・5・10回）で式典シーンを出す。
function onDefenseResult(st, out, res, opp, opts) {
opts = opts || {};
if (res.win || res.draw) {
if (res.win || opts.countDraw) {
st.player.titleDefenses++;
st.player.reignDefenses = (st.player.reignDefenses || 0) + 1;
}
if (res.win) out.lines.push('王座を防衛した！（防衛' + st.player.titleDefenses + '回）');
else out.lines.push('引き分け――王座は守られた。（防衛' + st.player.titleDefenses + '回）');
st.player.nextDefenseAbs = absOf(st.date.y, st.date.m) + ri(2, 3);
var rd = st.player.reignDefenses || 0;
if ((rd === 3 || rd === 5 || rd === 10) && (res.win || opts.countDraw)) {
fireScene(st, out, 'reign', { once: 'reign_' + st.player.titlesWon + '_' + rd, ctx: { count: rd, org: titlePidOf(st) } });
}
} else {
loseTitle(st, opp);
out.lines.push('王座から陥落した……。');
}
}

// ---------- 王者・到達者向けの月末イベント（重圧と嫉妬） ----------
// 王座保持中またはエースである間だけ、月末に一定確率で起きる。定義は events.js の PW_CHAMP_EVENTS。
// 表示と選択の解決は月末イベントの仕組み（pendingMonthly）を共用する。
function champEventsData() { return g.PW_CHAMP_EVENTS || [];}
function rollChampEvent(st, out) {
if (st.phase!== 'active' ||!st.promotionId || st.pendingMonthly) return;
if (!st.player.isChampion && st.player.acePromo!== st.promotionId) return;
if (R() >= 0.4) return;
var pool = champEventsData();
if (!pool.length) return;
var ev = pick(pool);
var text = fillSenpai(st, ev.text);
if (ev.choices) {
st.pendingMonthly = { id: ev.id, title: ev.title, text: text };
out.notices.push({ kind: 'monthlyChoice', title: '月末 ― ' + ev.title, text: text,
choices: ev.choices.map(function (c) { return c.label;})});
return;
}
var res = applyMonthlyFx(st, ev.fx);
var body = text;
if (res.fatigueHit) body += '\nだが、体は悲鳴を上げていた。翌月は疲労が抜けず、練習ができない。';
if (res.notes.length) body += '\n（' + res.notes.join('、') + '）';
out.notices.push({ kind: 'monthly', monthlyPool: 'champ', title: '月末 ― ' + ev.title, text: body });
pushHistory(st, '【月末】' + ev.title + '。' + (res.notes.length? '（' + res.notes.join('、') + '）': ''));
}

// ---------- 王者を目標にする若手の台頭 ----------
// 王座保持中またはエースの頃に、主人公を目標に掲げる若手が一人、名前を持って現れる。
// その若手は、やがて強制防衛戦の挑戦者として再登場する（checkDefense が指名する）。
function checkYoungster(st, out) {
if (st.phase!== 'active' ||!st.promotionId) return;
if (st.player.youngRival) return;
if (!st.player.isChampion && st.player.acePromo!== st.promotionId) return;
if (R() >= 0.22) return;
var used = {}; wrestlers().forEach(function (w) { used[w.name] = true;});
var names = PW_YOUNG_NAMES.filter(function (n) { return!used[n];});
if (!names.length) return;
var name = pick(names);
st.player.youngRival = { name: name, sinceAbs: absOf(st.date.y, st.date.m) };
fireScene(st, out, 'young', { once: 'young', ctx: { young: name, org: st.promotionId } });
pushHistory(st, '若手の ' + name + ' が、王者の背中を目標に掲げ始めた。');
}

// ---------- 年末の年間表彰 ----------
// 12月に王者でいると、年末の表彰式で年間の顔として讃えられる場面が出る（年1回）。
function checkAward(st, out) {
if (st.phase!== 'active' ||!st.promotionId) return;
if (st.date.m!== 12) return;
if (!st.player.isChampion || st.champions[titlePidOf(st)]!== 'PLAYER') return;
fireScene(st, out, 'award', { once: 'award_' + st.date.y, ctx: { org: titlePidOf(st) } });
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
if (r.style && promoDef(st, st.promotionId) && promoDef(st, st.promotionId).style!== r.style) return false;
if (e.star && isRetired(st, e.star)) return false; // 主役の選手が引退・死去した後は発生しない
return true;
}
function senpaiName(st) { return senpaiNameOf(st, st.promotionId);}
function senpaiNameOf(st, pid) {
var roster = rosterOf(st, pid || st.promotionId);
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
if (st.phase!== 'rookie' && st.phase!== 'active') return;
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
monthlyEventsData().concat(champEventsData()).forEach(function (e) { if (e.id === pend.id) ev = e;});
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
// 団体方針フラグ（グレイシーショック後の対応シーンで立つ）。現在所属中の団体の方針だけが効く。
// sogo（リングズ／バンクラス）：寝技・立ち技の練習効率+20%。shomei（藤腹組）：VT出場間隔が短くなる。
function orgPolicy(st) { return (st.policies && st.promotionId)? (st.policies[st.promotionId] || null): null;}
function spotReqOk(st, e) {
if (!st.promotionId) return false;
if (e.org && e.org!== 'any' && e.org!== st.promotionId) return false; // org:'any' は所属を問わない（選手個人のイベント・新弟子エピソード等）
if (st.firedSpot && st.firedSpot[e.id]) return false;
var r = e.req || {};
if (r.excludeOrgs && r.excludeOrgs.indexOf(st.promotionId) >= 0) return false; // 特定の所属だけを外す
if (r.flag && !(st.flags && st.flags[r.flag])) return false; // 以前の選択で立ったフラグが要る
if (r.hadOrg && !(st.player.promMonths[r.hadOrg] > 0)) return false; // 過去にその団体にいた者だけ
if (r.notHadOrg && (st.player.promMonths[r.notHadOrg] > 0)) return false;
var ph = r.phase || 'active';
if (ph!== 'any' && st.phase!== ph) return false;
if (r.minMonths && (st.player.promMonths[st.promotionId] || 0) < r.minMonths) return false;
if (r.minFans && st.player.fans < r.minFans) return false;
if (r.at) { var a = absOf(st.date.y, st.date.m), ta = absOf(r.at.y, r.at.m); var win = r.windowMonths != null? r.windowMonths: 11; if (a < ta || a > ta + win) return false;} // 年表イベントの発火窓（既定は当月＋11ヶ月）。時機が命のイベントは windowMonths で締める
if (e.star && isRetired(st, e.star)) return false; // 主役の選手が引退・死去した後は発生しない
return true;
}
function rollSpotEvent(st, out) {
if (!st.promotionId || st.pendingSpot) return;
if (st.phase!== 'rookie' && st.phase!== 'active') return;
if (!st.firedSpot) st.firedSpot = {};
var pool = spotEventsData().filter(function (e) { return spotReqOk(st, e);});
if (!pool.length) return;
var timed = pool.filter(function (e) { return e.req && e.req.at;});
timed.sort(function (a, b) { return absOf(a.req.at.y, a.req.at.m) - absOf(b.req.at.y, b.req.at.m);}); // 年表は古い順に捌く
var ev = null;
if (timed.length) ev = timed[0]; // 年表イベントは時期が来たら確実に発生（月末イベントの選択待ちがあっても遅らせない）
else if (st.pendingMonthly) return; // ランダムなスポットは、月末イベントの選択待ちがある月には重ねない
else if (R() < 0.45) ev = pick(pool);
if (!ev) return;
st.firedSpot[ev.id] = true;
if (ev.policy) { if (!st.policies) st.policies = {}; st.policies[ev.org] = ev.policy;}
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
// 物語フラグ（仇討ちの誓い・選手への後押しなど。後続イベントや門番に効く）
if (c.setFlag) { if (!st.flags) st.flags = {}; st.flags[c.setFlag] = true; }
// 選手の誘いに付いていく移籍（船木のバンクラス旗揚げなど。NPCの史実は変えず、プレイヤーだけが動く）
if (c.followTo && PROMOS[c.followTo] && c.followTo!== st.promotionId && promoState(st, c.followTo)!== 'unfounded') {
var fromName = promoDef(st, st.promotionId)? promoDef(st, st.promotionId).name: '';
if (st.player.isChampion) vacateTitle(st);
st.promotionId = c.followTo;
st.mustTransfer = false;
st.tourney = null;
st.player.lastTransferAbs = absOf(st.date.y, st.date.m);
lines.push(fromName + 'を離れ、' + PROMOS[c.followTo].name + 'へ移籍した。');
pushHistory(st, PROMOS[c.followTo].name + 'へ移籍。');
}
pushHistory(st, '【' + ev.title + '】' + c.label + 'を選んだ。');
return { lines: lines};
}

// ---------- 節目シーン集 ----------
// キャリアの節目（入門・デビュー前夜・初挑戦・初戴冠・大怪我・移籍・引退表明）に、
// 所属団体の長や先輩が喋る場面を挟む。定義は events.js の PW_SCENES。
// 選択肢つきシーンは st.pendingScene に積んでポップアップで出す（spotChoice と同方式）。
// 表示枠が埋まっている場合は st.sceneQueue に貯め、月送りや選択解決の後に流す。
function scenesData() { return g.PW_SCENES || [];}
function sceneDef(id) { var d = null; scenesData().forEach(function (e) { if (e.id === id) d = e;}); return d;}
function ensureSceneState(st) {
if (!st.firedScenes) st.firedScenes = {};
if (st.pendingScene === undefined) st.pendingScene = null;
if (!st.sceneQueue) st.sceneQueue = [];
}
// 団体の長。実名の長が引退・死去した後は、所属ロスターのエース格が長役を引き継ぐ
// （例：1999年1月に馬場が死去した後の善日本では、三沢光明が言葉を語る）。
function leaderName(st, pid) {
pid = pid || st.promotionId;
if (pid === OWN_PID) return st.player.name; // 自分の団体の長は、自分自身
var name = (g.PW_LEADERS || {})[pid];
if (!name) return '団体の長';
if (isRetired(st, name)) {
var roster = rosterOf(st, pid);
if (roster.length) { var ace = roster.filter(function (w) { return w.ace;}); return (ace[0] || roster[0]).name;}
return '先輩たち';
}
return name;
}
function fillSceneText(st, def, ctx, raw) {
ctx = ctx || {};
var pid = ctx.org || st.promotionId;
var t = String(raw || '');
t = t.split('{leaderLine}').join((def.leaderLines && def.leaderLines[pid]) || def.leaderLineDefault || '');
t = t.split('{leader}').join(leaderName(st, pid));
t = t.split('{senpai}').join(senpaiNameOf(st, pid));
t = t.split('{promo}').join(pid && promoDef(st, pid)? promoDef(st, pid).name: '');
t = t.split('{months}').join(ctx.months != null? String(ctx.months): '');
t = t.split('{challenger}').join(ctx.challenger || '挑戦者');
t = t.split('{young}').join(ctx.young || '若手');
t = t.split('{count}').join(ctx.count != null? String(ctx.count): '');
return t;
}
function buildSceneText(st, def, ctx) {
return fillSceneText(st, def, ctx, (ctx && ctx.mandatory && def.textForced)? def.textForced: def.text);
}
// シーンを1件表示する。表示できたら true（ポップアップ枠が埋まっていれば false）
function deliverScene(st, out, entry) {
var def = sceneDef(entry.id);
if (!def) return true;
var text = buildSceneText(st, def, entry.ctx);
if (def.choices || !out) {
// 選択肢つき、または通知の受け皿がない場合はポップアップ（pendingScene）で出す
if (st.pendingScene) return false;
st.pendingScene = { id: def.id, title: def.title, text: text, ctx: entry.ctx || null };
if (out) out.notices.push({ kind: 'sceneChoice', title: def.title, text: text,
choices: def.choices? def.choices.map(function (c) { return c.label;}): [] });
return true;
}
var res = applyMonthlyFx(st, def.fx);
var body = text;
if (res.notes.length) body += '\n（' + res.notes.join('、') + '）';
out.notices.push({ kind: 'scene', title: def.title, text: body });
pushHistory(st, '【' + def.title + '】');
return true;
}
// 節目シーンの発火。opts.once は1回きり管理のキー（st.firedScenes）、opts.ctx は文面差し替え用の文脈
function fireScene(st, out, id, opts) {
opts = opts || {};
ensureSceneState(st);
if (opts.once) {
if (st.firedScenes[opts.once]) return;
st.firedScenes[opts.once] = true;
}
var entry = { id: id, ctx: opts.ctx || null };
if (!deliverScene(st, out, entry)) st.sceneQueue.push(entry);
}
function drainSceneQueue(st, out) {
ensureSceneState(st);
while (st.sceneQueue.length) {
var entry = st.sceneQueue[0];
if (!deliverScene(st, out, entry)) break;
st.sceneQueue.shift();
}
}
function resolveSceneChoice(st, idx) {
ensureSceneState(st);
var pend = st.pendingScene;
if (!pend) return { lines: []};
st.pendingScene = null;
var def = sceneDef(pend.id);
if (!def) return { lines: []};
var lines = [];
if (def.choices && def.choices[idx]) {
var c = def.choices[idx];
var res = applyMonthlyFx(st, c.fx);
lines = [fillSceneText(st, def, pend.ctx, c.text)];
if (res.notes.length) lines.push('（' + res.notes.join('、') + '）');
pushHistory(st, '【' + def.title + '】' + c.label + 'を選んだ。');
} else if (def.fx) {
var res2 = applyMonthlyFx(st, def.fx);
if (res2.notes.length) lines.push('（' + res2.notes.join('、') + '）');
pushHistory(st, '【' + def.title + '】');
}
// キューに残っているシーンを続けて流す（選択肢なしは lines に、選択肢ありは次のポップアップに）
var guard = 0;
while (st.sceneQueue.length && guard++ < 8) {
var entry = st.sceneQueue[0];
var nd = sceneDef(entry.id);
if (!nd) { st.sceneQueue.shift(); continue;}
if (nd.choices) {
if (st.pendingScene) break;
st.sceneQueue.shift();
st.pendingScene = { id: nd.id, title: nd.title, text: buildSceneText(st, nd, entry.ctx), ctx: entry.ctx || null };
break;
}
st.sceneQueue.shift();
var nres = applyMonthlyFx(st, nd.fx);
var nbody = buildSceneText(st, nd, entry.ctx);
if (nres.notes.length) nbody += '\n（' + nres.notes.join('、') + '）';
lines.push('【' + nd.title + '】', nbody);
pushHistory(st, '【' + nd.title + '】');
}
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
var polF = (orgPolicy(st) === 'sogo' && (k === 'ground' || k === 'stand'))? 1.2: 1; // 団体方針：総合への舵
// 形質（デビュー3年目の問いかけ）の実効：志向に合った練習の伸びが良くなる
var traitF = 1;
if (st.player.trait === 'jissen' && (k === 'ground' || k === 'stand')) traitF = 1.25;
else if (st.player.trait === 'nekkyo' && (k === 'cha' || k === 'brain')) traitF = 1.25;
else if (st.player.trait === 'champion' && (k === 'pow' || k === 'throw')) traitF = 1.15;
var amt = Math.max(0, Math.round(menu.gains[k] * ageF * ctxF * genF * dim * polF * traitF + (R() - 0.3)));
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
ensureNewState(st);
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
if (st.phase !== 'active') { out.lines = ['今は試合ができない。']; break; }
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。']; break;}
if (st.mustTransfer) { out.lines = ['所属団体がない。移籍先を決めなければならない。']; break;}
if (st.promotionId === 'free') {
// フリーに定期興行はない。届いている参戦オファーがあればそれが試合になる
if (st.pendingStageOffer) {
var soff = st.pendingStageOffer;
var sres = doStageMatch(st, out);
if (!sres) { out.lines = ['オファーのあった大会は、今は開かれていない。']; consume(); break;}
out.lines = sres.lines; out.beats = sres.beats; out.skeleton = sres.skeleton;
out.lines.push('（' + soff.name + 'への参戦）');
consume(); break;
}
out.lines = ['フリーに定期興行はない。今は参戦オファーを待つ身だ。'];
consume(); break;
}
if (st.promotionId === 'bride') {
// ブライド所属：自団体の試合はVTルール（kind:'bride'）が本線
var bopp = null;
if (st.feud) {
var bf = bridePool(st).filter(function (w) { return w.name === st.feud.target;});
if (bf.length) bopp = bf[0]; else st.feud = null; // 抗争相手が去れば抗争は立ち消える
}
if (!bopp) bopp = pickBrideOpponent(st);
if (!bopp) { out.lines = ['今は対戦相手が見つからない。']; consume(); break;}
var bDefense = st.player.isChampion && R() < 0.15;
var bres = resolveMatch(st, bopp, 'bride', bDefense? { defense: true }: null);
out.lines = bres.lines; out.beats = bres.beats; out.skeleton = bres.skeleton;
st.player.lastBrideAbs = abs;
if (bDefense) {
out.lines.splice(1, 0, '（ブライド王座防衛戦）');
onDefenseResult(st, out, bres, bopp, { countDraw: false });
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
var opp = pickOpponent(st);
var kind = 'normal';
if (st.feud) kind = 'feud';
var wasChamp = st.player.isChampion;
var defense = wasChamp && kind === 'normal' && R() < 0.15;
if (defense) { var droster = rosterOf(st, st.promotionId); if (droster.length) opp = weightedWrestler(droster, (promoDef(st, st.promotionId) || {}).style || 'ukei', st); }
var res = resolveMatch(st, opp, kind, defense? { defense: true }: null);
out.lines = res.lines; out.beats = res.beats; out.skeleton = res.skeleton;
if (defense) {
out.lines.splice(1, 0, '（王座防衛戦）');
onDefenseResult(st, out, res, opp, { countDraw: false }); // 防衛の記録・次の指名予定・節目シーンは必須防衛戦と共用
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
var tPid = titlePidOf(st); // フリーの挑戦先はブライド王座のみ
var promo = promoDef(st, tPid);
if (st.phase !== 'active') { out.lines = ['今は王座に挑戦できない。']; break; }
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。']; break;}
if (st.player.isChampion) { out.lines = ['既に王者だ。防衛は通常の試合で回ってくる。']; break;}
if (st.promotionId === 'free') { // フリーの挑戦条件：人気に加えて、ブライドでの実績が要る
if (!brideFounded(st)) { out.lines = ['ブライドはまだ産声を上げていない。フリーが狙える王座は、まだ存在しない。']; break;}
if (st.player.fans < promo.titleGate || (st.player.brideWins || 0) < 2) {
out.lines = ['ブライド王座への挑戦には実績が足りない。ファン' + promo.titleGate + '人以上と、ブライドでの2勝以上が必要だ。（現在ファン' + st.player.fans + '人・ブライド' + (st.player.brideWins || 0) + '勝）'];
break;
}
} else if (st.player.fans < promo.titleGate) { out.lines = ['実績（人気）が足りない。ファン' + promo.titleGate + '人以上で挑戦権が得られる。（現在' + st.player.fans + '）']; break;}
if (abs - st.player.lastTitleAbs < 9) { out.lines = ['王座戦の間隔が近すぎる。少し時間を置こう。']; break;}
var champName = st.champions[tPid];
var champ = null;
if (champName) { // 王者は所属ロスター（設立団体の生成メンバー含む）から引く
champ = rosterOf(st, tPid).filter(function (w) { return w.name === champName;})[0] ||
wrestlers().filter(function (w) { return w.name === champName;})[0] || null;
}
var vacant =!champ;
if (vacant) { // 空位の場合は王座決定戦：団体のエース格とベルトを争う
var vroster = rosterOf(st, tPid);
champ = vroster.filter(function (w) { return w.ace; })[0] || (vroster.length? weightedWrestler(vroster, promo.style, st): null);
if (!champ) { out.lines = ['王座は空位だが、決定戦の相手もいない。']; break;}
champName = champ.name;
}
// 節目シーン：王座への初挑戦の前に、長の言葉（挑戦したことがない場合だけ＝旧セーブでも遡らない）
if (st.player.titlesWon === 0 && st.player.lastTitleAbs <= -99) fireScene(st, out, 'title_first', { once: 'title_first' });
st.player.lastTitleAbs = abs;
var winsBefore = st.player.titlesWon;
var r2 = resolveMatch(st, champ, 'title');
out.lines = r2.lines; out.beats = r2.beats; out.skeleton = r2.skeleton;
if (vacant) out.lines.splice(1, 0, '（空位の' + promo.title + '王座決定戦）');
if (r2.win) {
st.champions[tPid] = 'PLAYER';
st.player.isChampion = true; st.player.titlesWon++;
st.player.reignDefenses = 0; // 新しい王座の防衛カウント
st.player.nextDefenseAbs = abs + ri(2, 3); // 王者には、2〜3ヶ月後に最初の防衛戦の指名が来る
st.player.fans += 150;
out.lines.push('🏆 ' + promo.title + 'を獲得した！！　' + (st.promotionId === 'free'? 'フリーの身で、総合格闘技の頂点に立った。': '団体の頂点に立った。'));
pushHistory(st, promo.title + 'を獲得。' + champName + 'を破って頂点に立った。');
} else {
if (vacant) { st.champions[tPid] = champName; out.lines.push('王座決定戦は' + champName + 'が制し、新王者になった。');}
pushHistory(st, promo.title + 'に挑戦し、' + champName + 'に敗れた。');
}
// 節目シーン：王座を初めて獲った夜
if (r2.win && winsBefore === 0) fireScene(st, out, 'title_win', { once: 'title_win' });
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
var vtCd = orgPolicy(st) === 'shomei'? 1: 3; // 団体方針：藤腹組は証明の場への門戸が広い
if (abs - st.player.lastVtAbs < vtCd) { out.lines = ['VTの間隔が近すぎる。']; break;}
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
case 'mandatory': {
// 断れない必須試合（対抗戦の代表選出・王座の強制防衛戦）。pendingMandatory を消化して試合を行う
var pm = st.pendingMandatory;
if (!pm) { out.lines = ['予定されている必須試合はない。']; break;}
if (st.phase!== 'active') { out.lines = ['今は出場できない。']; break;}
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。回復するまで試合は延期される。']; consume(); break;} // 延期でも時間は進む（回復を待つ間に詰まらないように）
st.pendingMandatory = null;
if (pm.kind === 'defense') {
// 王座防衛戦：指名された挑戦者と、王座戦のルール（実況・倍率・エース効果）で戦う
// フリーの王者はブライド王座の防衛戦になるため、相手と王座名は pm.oppPromo（王座の所属先）で引く
var dPid = pm.oppPromo || st.promotionId;
var dopp = null;
if (pm.young) { dopp = buildYoungChallenger(st); st.player.youngChallenged = true; }
else {
var droster2 = rosterOf(st, dPid);
dopp = droster2.filter(function (w) { return w.name === pm.oppName;})[0] || pickDefenseChallenger(st);
}
if (!dopp) { st.player.nextDefenseAbs = abs + 1; out.lines = ['挑戦者が決まらず、防衛戦は流れた。']; consume(); break;}
var rd3 = resolveMatch(st, dopp, 'title', { defense: true });
out.lines = rd3.lines; out.beats = rd3.beats; out.skeleton = rd3.skeleton;
out.lines.splice(1, 0, '（' + (promoDef(st, dPid) || {}).title + '防衛戦――挑戦者は ' + dopp.name + '）');
pushHistory(st, (promoDef(st, dPid) || {}).title + '防衛戦。対 ' + dopp.name + '、' + (rd3.win? '勝利し防衛': rd3.draw? '引き分けで防衛': '敗れて陥落') + '。');
onDefenseResult(st, out, rd3, dopp, { countDraw: true });
consume(); break;
}
if (pm.kind === 'tournament') {
// トーナメントの勝ち抜き戦（準決勝→決勝）。優勝はキャリアの記録に残る
var tDef = PW_TOURNAMENTS[st.promotionId];
var troster = rosterOf(st, st.promotionId);
var topp = troster.filter(function (w) { return w.name === pm.oppName;})[0] || (troster.length? weightedWrestler(troster, (promoDef(st, st.promotionId) || {}).style || 'ukei', st): null);
if (!topp ||!tDef) { st.tourney = null; out.lines = ['トーナメントは流れた。']; consume(); break;}
var rt = resolveMatch(st, topp, 'tournament');
out.lines = rt.lines; out.beats = rt.beats; out.skeleton = rt.skeleton;
var tStage = pm.tourneyStage || 1;
out.lines.splice(1, 0, '（' + tDef.name + (tStage >= 2? '・決勝': '・準決勝') + '――対 ' + topp.name + '）');
if (rt.win && tStage < 2) {
if (st.tourney) st.tourney.stage = 2;
out.lines.push('決勝進出を決めた。トーナメントの頂点まで、あと一勝だ。');
pushHistory(st, tDef.name + 'の準決勝で ' + topp.name + ' を破り、決勝へ進んだ。');
} else if (rt.win) {
st.tourney = null;
if (!st.player.tourneyWins) st.player.tourneyWins = {};
st.player.tourneyWins[tDef.name] = (st.player.tourneyWins[tDef.name] || 0) + 1;
st.player.fans += 200; st.player.peakFans = Math.max(st.player.peakFans, st.player.fans);
out.lines.push('🏆 ' + tDef.name + '優勝！！　王座とは別の頂点に、名前が刻まれた。（ファン +200）');
pushHistory(st, tDef.name + 'で優勝。王座とは別の頂点を獲った。');
} else {
st.tourney = null;
out.lines.push(tStage >= 2? '決勝で敗れた。優勝まで、あと一歩が届かなかった。': '準決勝で敗れた。トーナメントはここで終わった。');
pushHistory(st, tDef.name + 'は' + (tStage >= 2? '決勝': '準決勝') + 'で ' + topp.name + ' に敗れた。');
}
consume(); break;
}
var mopp = pickInterpromOpponent(st, pm.oppPromo) || genericOpponent(st, 'foreigner');
// feedback 54件目：王道の相手なら、選んだスタイルを試合計算へ渡す（選ばなければ「貫く」＝従来通り）
var sc54 = canChooseInterpromStyle(pm)? (action.styleChoice === 'match'? 'match': 'ukei'): null;
var rm = resolveMatch(st, mopp, pm.kind || 'interprom', { fanMult: pm.fanMult, oppPromo: pm.oppPromo, styleChoice: sc54 });
out.lines = rm.lines; out.beats = rm.beats; out.skeleton = rm.skeleton;
out.lines.push('（' + PROMOS[pm.oppPromo].name + 'との対抗戦・代表戦）');
pushHistory(st, PROMOS[pm.oppPromo].name + 'との対抗戦（代表戦）。対 ' + mopp.name + '、' + (rm.win? '勝利': rm.draw? '引き分け': '敗北') + '。' + (sc54 === 'match'? '（相手のスタイルに合わせた）': sc54 === 'ukei'? '（Uのスタイルを貫いた）': ''));
consume(); break;
}
case 'bride': {
// ブライド参戦（オファーを受けた場合のみ。通常オファーなので断ることもできる）
if (!st.pendingBrideOffer) { out.lines = ['ブライドからのオファーは来ていない。']; break;}
if (st.phase!== 'active') { out.lines = ['今は参戦できない。']; break;}
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。オファーは回復を待ってくれない。']; st.pendingBrideOffer = false; break;}
st.pendingBrideOffer = false;
var rb = doBrideMatch(st, out);
if (!rb) { out.lines = ['ブライドの大会は、今は開かれていない。']; break;}
out.lines = rb.lines; out.beats = rb.beats; out.skeleton = rb.skeleton;
out.lines.push('（総合格闘技「ブライド」への参戦）');
consume(); break;
}
case 'stage': {
// 各地の舞台への参戦（オファーを受けた場合のみ。通常オファーなので断ることもできる）
if (!st.pendingStageOffer) { out.lines = ['参戦オファーは来ていない。']; break;}
if (st.phase!== 'active') { out.lines = ['今は参戦できない。']; break;}
if (st.player.injury > 0) { out.lines = ['怪我で欠場中だ。オファーは回復を待ってくれない。']; st.pendingStageOffer = null; break;}
var soff2 = st.pendingStageOffer;
var rs = doStageMatch(st, out);
if (!rs) { out.lines = ['その大会は、今は開かれていない。']; break;}
out.lines = rs.lines; out.beats = rs.beats; out.skeleton = rs.skeleton;
out.lines.push('（' + soff2.name + 'への参戦）');
consume(); break;
}
case 'found': {
// 新団体設立（第3弾）。所属が潰れた必須移籍の分岐では条件を問わず選べる
if (st.ownPromo) { out.lines = ['既に自分の団体を持っている。']; break; }
var fWaived = st.mustTransfer;
if (st.phase !== 'active' && !fWaived) { out.lines = ['今は旗揚げできない。']; break; }
if (st.pendingMandatory) { out.lines = ['指名された試合が残っている。まず、それを果たしてからだ。']; break; }
if (!fWaived && !canFoundPromo(st)) { out.lines = [foundReqText(st)]; break; }
foundPromotion(st, out, fWaived);
consume(); break;
}
case 'transfer': {
if (st.phase !== 'active' && !st.mustTransfer) { out.lines = ['今は移籍できない。']; break; }
var dest = promoDef(st, action.to);
if (!dest || action.to === st.promotionId) { out.lines = ['移籍先が不正だ。']; break;}
if (transferablePromos(st).indexOf(action.to) < 0) {
var pstate = promoState(st, action.to);
out.lines = [pstate === 'unfounded'? dest.name + 'はまだ旗揚げされていない。': pstate === 'dissolved'? dest.name + 'は既に活動を終えている。': dest.name + 'へは移籍できない。'];
break;
}
var waived = st.mustTransfer;
var gate = dest.transferGate;
if (!waived && st.player.fans < gate) {
out.lines = ['実績（人気）が足りない。' + dest.name + 'への移籍にはファン' + gate + '人が目安だ。（現在' + st.player.fans + '）']; break;
}
if (!waived && abs - st.player.lastTransferAbs < 3) { out.lines = ['移籍の間隔が近すぎる。']; break;}
if (st.player.isChampion) { vacateTitle(st); out.lines.push('王座を返上した。');}
var from = promoDef(st, st.promotionId);
var fromId = st.promotionId;
if (st.player.acePromo === fromId) { // エースの座は移籍で失う。新しい団体ではまた登り直し
st.player.acePromo = null;
out.lines.push('団体の顔――エースの座は、置いていくことになった。');
}
st.promotionId = action.to;
st.tourney = null; // 移籍すれば進行中のトーナメントは流れる
st.player.lastTransferAbs = abs;
if (!waived) { // 自発的移籍はファンの恨みを買う（必須移籍は減らない）
var fansBefore = st.player.fans;
st.player.fans = transferFanAfter(st);
if (st.player.fans < fansBefore) out.lines.push('移籍への反発で、ファンが離れた。（ファン ' + fansBefore + ' → ' + st.player.fans + '）');
}
st.mustTransfer = false;
out.lines.push((from? from.name + 'を離れ、': '') + dest.name + 'へ移籍した。新しい空気、新しい評価軸が待っている。');
pushHistory(st, dest.name + 'へ移籍。');
// 節目シーン：送り出す側（移籍元の長）との場面。自発的移籍と必須移籍で文面を変える
fireScene(st, out, 'transfer', { ctx: { org: fromId, mandatory: waived } });
consume(); break;
}
case 'retire': {
if (st.phase === 'retirement' || st.phase === 'finished') { out.lines = ['既に引退を表明している。']; break;}
if (abs < absOf(g.PW_RETIRE_CHOICE_FROM.y, g.PW_RETIRE_CHOICE_FROM.m)) { out.lines = ['まだ引退は早い。']; break;}
st.phase = 'retirement';
out.lines = ['引退を決めた。最後の試合――引退試合が組まれる。'];
out.notices.push({ kind: 'retire', title: '引退表明', text: '引退を表明した。引退試合のリングが待っている。'});
if (st.player.isChampion) st.player.retiredAsChamp = true; // 王者のまま引退する
fireScene(st, out, st.player.isChampion? 'retire_champ': 'retire', { once: 'retire' }); // 節目シーン：引退を伝えるとき（王者版あり）
consume(); break;
}
default:
out.lines = ['不明な行動だ。'];
}
return out;
}
function loseTitle(st, opp) {
st.champions[titlePidOf(st)] = opp.name;
st.player.isChampion = false;
st.player.nextDefenseAbs = null; // ベルトを失えば防衛の義務は終わる（獲り直せば再開する）
st.player.reignDefenses = 0;
}
function vacateTitle(st) {
var roster = rosterOf(st, titlePidOf(st));
var ace = roster.filter(function (w) { return w.ace;})[0] || roster[0];
if (ace) st.champions[titlePidOf(st)] = ace.name;
st.player.isChampion = false;
st.player.nextDefenseAbs = null;
st.player.reignDefenses = 0;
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
// ---------- 引退試合とその後 ----------
function doRetirementMatch(st) {
var roster = rosterOf(st, st.promotionId);
var opp = roster.filter(function (w) { return w.ace;})[0] || roster[0] ||
{ name: '若き挑戦者', stats: { hp: 70, sta: 70, dur: 70, pow: 70, spd: 70, stand: 70, throw: 70, ground: 70, cha: 70, brain: 70}};
var res = resolveMatch(st, opp, 'retirement');
st.retireMatchDone = true;
st.phase = 'finished';
pushHistory(st, '引退試合。対 ' + opp.name + '。' + (res.win? '有終の勝利。': '敗れたが、リングに悔いはない。'));
if (st.player.retiredAsChamp) {
// 王者のまま迎える引退興行は、ひときわ大きい。ベルトは試合の後に団体へ返上される
st.player.fans += 300;
st.player.peakFans = Math.max(st.player.peakFans, st.player.fans);
var openBeat = { t: '王者のまま迎える引退興行。会場は超満員札止めで、ゴングの前から自分の名前のコールが鳴り止まない。', shake: false };
var closeBeat = { t: '試合後、リングの真ん中でベルトを団体に返上した。10カウントゴングが、王者のキャリアに幕を引いた。', shake: true };
if (res.beats) { res.beats.unshift(openBeat); res.beats.push(closeBeat); }
res.lines = [openBeat.t].concat(res.lines, [closeBeat.t]);
st.champions[st.promotionId] = opp.name; // ベルトは次の時代の男へ
st.player.isChampion = false;
pushHistory(st, '王者のまま引退。引退興行は超満員札止めとなり、ベルトは返上された。');
}
return res;
}
function pickAfterlife(st) {
var p = st.player;
var yrs = function (pid) { return p.promMonths[pid] || 0;};
var ukeiYrs = yrs('uwf') + yrs('ufw') + yrs('rings') + yrs('pancrase') + yrs('fujihara');
var freeYrs = yrs('free');
var cha = (p.stats && p.stats.cha) || 0;
var tWins = 0; if (p.tourneyWins) for (var tk in p.tourneyWins) tWins += p.tourneyWins[tk] || 0;
var patterns = [
{ id: 'champ_throne', pri: 120, ok: function () { return!!p.retiredAsChamp;},
title: '王者のままリングを降りた男', text: 'ベルトを巻いたままリングを降りた男の第二の人生は、引く手あまただった。解説席には常に自分の席があり、団体の要職にも就いた。大きな大会のたびに「王者の目」で時代を見続け、後輩たちにとっては生きる道標であり続けた。'},
{ id: 'founder', pri: 115, ok: function () { return!!st.ownPromo;},
title: '団体経営者・旗揚げた男', text: '自分で旗揚げした団体は、引退した後も自分の場所だった。経営者として興行を打ち、若手を育て、客が少なくて頭を抱える日もあった。それでも、自分の旗の下でプロレスに関わり続ける人生は、現役の延長ではなく、もう一つの現役だった。'},
{ id: 'legend', pri: 100, ok: function () { return (p.titlesWon >= 3 || p.titleDefenses >= 8) && p.peakFans >= 15000;},
title: '解説者・団体の顔', text: '引退後は解説者として、そして団体の顔として生きていく。大きな大会のたびに、あの時代を知る男として声がかかる。リングを降りても、プロレスの真ん中に居続けた。'},
{ id: 'champion', pri: 90, ok: function () { return p.titlesWon >= 1 && cha >= 60;},
title: '道場主・若手の育成者', text: '王座を巻いた男の後半生は、道場の主になった。自分の受けた理不尽も優しさも、全部を若い新弟子たちに返していく。「入門したら全員一緒だ」と笑うのが口癖になった。'},
{ id: 'oomisoka', pri: 88, ok: function () { return (p.lastOomisokaY || 0) > 0;},
title: '大晦日の男', text: '大晦日のリングに上がった男の名前は、年末が来るたびに蘇る。引退後は年末の大会や特番に「あの夜を知る男」として声がかかり続けた。一年で一番大きな夜を戦った記憶は、一生ものの肩書きになった。'},
{ id: 'mma', pri: 85, ok: function () { return (p.brideWins || 0) >= 2 || (p.stageWins || 0) >= 3;},
title: '格闘技の指導者', text: 'ブライドやUFS、大舞台の真剣勝負で戦った経験は、引退後も武器になった。総合格闘技のジムで指導にあたり、プロレスしか知らない者にも、格闘技しか知らない者にも教えられる、数少ない存在として重宝された。'},
{ id: 'vt', pri: 80, ok: function () { return p.vtWins >= 4;},
title: '格闘技ジムの経営者', text: '真剣勝負のリングで名を上げた男は、格闘技ジムを開いた。プロレスラーと格闘家の両方から門を叩かれる、時代の橋渡しのような存在になった。'},
{ id: 'tourney', pri: 78, ok: function () { return tWins >= 2 || (tWins >= 1 && p.titlesWon === 0);},
title: 'トーナメント覇者の肩書き', text: 'トーナメントを勝ち抜いた実績は、引退しても色あせなかった。「あの大会の覇者」として、大会のたびに名前が呼ばれ、若い選手の目標でい続けた。ベルトとは違う形で、勝ち取ったものが人生に残った。'},
{ id: 'referee', pri: 75, ok: function () { return p.titlesWon >= 1 && (p.matches || 0) >= 140;},
title: 'レフェリー・リングの番人', text: '長く戦った男は、引退後レフェリーとしてリングに戻った。選手の痛みも意地も分かる裁定は、若い選手たちに信頼された。戦う側から、戦いを守る側へ。場所は変わっても、生きる場所はやっぱりリングの上だった。'},
{ id: 'wanderer', pri: 70, ok: function () { return freeYrs >= 36;},
title: '流浪のレスラー、その後', text: 'フリーとして渡り歩いた年月は、引退後も終わらなかった。地方の小さな興行、海外のリング、呼ばれればどこへでも顔を出す。定まった場所はない代わりに、あちこちに「お帰り」と言ってくれる人たちがいる人生だった。'},
{ id: 'talent', pri: 65, ok: function () { return p.peakFans >= 8000 && cha >= 66;},
title: 'テレビの人気者', text: 'リングで培った存在感は、テレビの世界でも通用した。バラエティに呼ばれ、解説席に座り、「元プロレスラー」の肩書きがいつまでも仕事を運んでくる。目立つことが一番難しい世界で、目立ち続けた男の後半生。'},
{ id: 'popular', pri: 60, ok: function () { return p.peakFans >= 4000;},
title: '人気者の解説者', text: '王座には届かなくても、愛された男には居場所がある。解説席とバラエティで「あの選手は面白かった」と言われ続ける後半生。プロレス脳は、リングの外でも武器になった。'},
{ id: 'trainer', pri: 50, ok: function () { return p.injuryCount >= 11;},
title: 'トレーナー・リハビリの指導者', text: '怪我と付き合い続けたキャリアは、体の専門知識に変わった。若い選手の故障を未然に防ぐトレーナーとして、第二の人生でもリングのそばにいる。'},
{ id: 'body', pri: 45, ok: function () { return p.injuryCount >= 8;},
title: '満身創痍の第二の人生', text: '怪我の数だけ、体には傷が残った。引退後は古傷と付き合う毎日で、現役時代の無理が体に回ってくる。それでも本人は笑う。「この体で、あの時代を戦ったんだ」。痛みは、勲章の裏側だった。'},
{ id: 'gather', pri: 42, ok: function () { return cha >= 72;},
title: '人の集まる場所の主', text: '人を引きつける男の周りには、引退後も人が集まった。道場を開けば若者が集まり、店を持てば客が集まる。強さとは別の才能が、第二の人生を賑やかなものにした。'},
{ id: 'ukei', pri: 40, ok: function () { return ukeiYrs >= 96 && p.vtLosses > p.vtWins;},
title: '静かな道場の師範', text: '「最強」を追い続けた年月は、静かな道場に帰着した。勝ち負けの先にあるものを、少数の弟子たちにだけ伝えていく。'},
{ id: 'quiet', pri: 10, ok: function () { return p.titlesWon === 0 && p.peakFans < 2000;},
title: '静かな第二の人生', text: '大きな王座も、大きな人気もなかった。引退後は地元に戻り、静かに第二の人生を歩む。たまに後輩の試合を客席から見て、あの頃を思い出す。誰の記憶にも強くは残らないかもしれない。それでも二十年近くリングに上がり続けた日々は、本人の中で確かな誇りだった。'},
{ id: 'salaryman', pri: 0, ok: function () { return true;},
title: '会社員、そして週末のリング', text: '引退後は普通の会社員になった。だが週末は草プロレスのリングに、今もひょっこり上がる。20年の現役生活は、履歴書には書けないけれど、確かに人生の真ん中にあった。'}
];
// 優先順位の最上位帯（最高priから8以内）に残った候補から選ぶ。
// 専用条件（王者・設立者）→歩みの条件→汎用の順は保ちつつ、同じ歩みでも毎回同じ結末に寄せない。
var matched = patterns.filter(function (x) { return x.ok();});
if (!matched.length) matched = [patterns[patterns.length - 1]];
var maxPri = Math.max.apply(null, matched.map(function (x) { return x.pri;}));
var cands = matched.filter(function (x) { return x.pri >= maxPri - 8;});
return cands[Math.floor(R() * cands.length)];
}

var PWEngine = {
createPlayer: createPlayer, testInfo: testInfo, attemptTest: attemptTest,
acceptScout: acceptScout, chooseUwfSplit: chooseUwfSplit,
doAction: doAction, handleSplit: handleSplit,
resolveMonthlyChoice: resolveMonthlyChoice, resolveSpotChoice: resolveSpotChoice,
resolveSceneChoice: resolveSceneChoice, leaderName: leaderName,
potentialHints: potentialHints, isFatigued: isFatigued,
hpNow: hpNow, hpMax: hpMax, transferFanAfter: transferFanAfter, transferLossRate: transferLossRate,
doRetirementMatch: doRetirementMatch, pickAfterlife: pickAfterlife,
effStats: effStats, phaseTagOf: phaseTagOf, brideFounded: brideFounded,
answerQuiz: answerQuiz, declineBride: declineBride, declineStageOffer: declineStageOffer,
freelancePool: freelancePool, guestPool: guestPool, mmaPool: mmaPool,
pickBrideOpponent: pickBrideOpponent, pickStageOpponent: pickStageOpponent, pickOpponent: pickOpponent,
rosterOf: rosterOf, effPromo: effPromo, isRetired: isRetired, orgPolicy: orgPolicy,
promoState: promoState, joinablePromos: joinablePromos, transferablePromos: transferablePromos,
promoDef: promoDef, canFoundPromo: canFoundPromo, foundReqText: foundReqText, ownPid: OWN_PID,
playerAge: playerAge, composite: composite, dateStr: dateStr, dateStrM: dateStrM,
resolveMatch: resolveMatch, canChooseInterpromStyle: canChooseInterpromStyle,
setRng: function (fn) { R = fn;}
};
g.PWEngine = PWEngine;
if (typeof module!== 'undefined' && module.exports) module.exports = PWEngine;
})(typeof window!== 'undefined'? window: globalThis);
