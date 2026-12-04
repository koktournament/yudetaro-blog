function artp(n){ return (window.PW_ART && window.PW_ART[n]) || ('art/' + n + '.jpg'); }
// プロレス野郎ゼ！ UI層（DOM操作・セーブ管理）
// v1.2：画面は「場面カード式」――固定シェルを廃止し、1画面＝1場面。
// ヘッダーは1行サマリーだけ。結果は場面カードに出て、行動で場面ごと入れ替わる。
// ステータス詳細は「能力」オーバーレイ、試合は全画面の実況モード、
// 月末イベント・選択肢などの判断ものはポップアップ、入門・移籍は検討ページ方式。
(function () {
'use strict';
var SAVE_KEY = 'puroresuYaroSaveV1';
var S = null; // ゲーム状態
var ui = { screen: 'title', bg: 'wrestling', view: 'main', panel: 'main',
  orgId: null, orgMode: 'entry', lines: [], notices: [], statChanges: {},
  dismissed: [], match: null, overlay: null, sceneArt: null, sceneOverride: null,
  lastDateLabel: '', _scrollTop: false, _matchLines: null, _matchBeats: null, _matchTitle: '試合'};
var app = document.getElementById('app');

function esc(s) { return String(s == null? '': s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];});}
function save() { try { if (S) localStorage.setItem(SAVE_KEY, JSON.stringify(S));} catch (e) {}}
function loadSave() { try { var raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; var s = JSON.parse(raw); if (!s || s.version !== (window.PW_SAVE_VERSION || 2)) { clearSave(); return null;} return s;} catch (e) { return null;}}
function clearSave() { try { localStorage.removeItem(SAVE_KEY);} catch (e) {}}

// ---------- BGM（feedback 57：Uのテーマ風オリジナル曲、js/bgm.js の data URI） ----------
// 設定はセーブデータとは別キーで保持する。読み込み・再生に失敗しても本体は止めない。
var BGM_MUTE_KEY = 'puroresuYaroBgmMuted';
var bgmAudio = null;
function bgmMuted() { try { return localStorage.getItem(BGM_MUTE_KEY) === '1';} catch (e) { return false;}}
function bgmEnsure() {
if (bgmAudio) return bgmAudio;
try {
if (!window.PW_BGM) return null;
bgmAudio = new Audio(window.PW_BGM);
bgmAudio.loop = true;
bgmAudio.volume = 0.5;
bgmAudio.preload = 'auto';
} catch (e) { bgmAudio = null;}
return bgmAudio;
}
function bgmPlay() { var a = bgmEnsure(); if (!a) return; try { var p = a.play(); if (p && p.catch) p.catch(function () {});} catch (e) {}}
function bgmStart() { try { if (!bgmMuted()) bgmPlay();} catch (e) {}}
function bgmUpdateBtn() { var b = document.getElementById('bgm-toggle'); if (b) b.textContent = bgmMuted()? '🔇 BGM': '🔊 BGM';}
function bgmToggle() {
try {
var m = !bgmMuted();
try { localStorage.setItem(BGM_MUTE_KEY, m? '1': '0');} catch (e) {}
var a = bgmEnsure();
if (a) { if (m) { try { a.pause();} catch (e) {}} else bgmPlay();}
bgmUpdateBtn();
} catch (e) {}
}
function bgmInit() {
try {
if (!window.PW_BGM) return;
var b = document.createElement('button');
b.id = 'bgm-toggle';
b.className = 'bgm-toggle';
b.type = 'button';
b.setAttribute('aria-label', 'BGMのオン・オフ');
b.addEventListener('click', function (ev) { if (ev.stopPropagation) ev.stopPropagation(); bgmToggle();});
document.body.appendChild(b);
bgmUpdateBtn();
// 自動再生制限対策：最初のタップを契機に再生開始する
var kick = function () { bgmStart(); document.removeEventListener('pointerdown', kick); document.removeEventListener('click', kick);};
document.addEventListener('pointerdown', kick);
document.addEventListener('click', kick);
} catch (e) {}
}
function promo() { return S && S.promotionId? PWEngine.promoDef(S, S.promotionId): null;}
function pdef(pid) { return S? (PWEngine.promoDef(S, pid) || PW_PROMOTIONS[pid] || null): PW_PROMOTIONS[pid] || null;}
function fans(n) { return Number(n).toLocaleString('ja-JP');}
function lineDiv(l) { return '<div class="line">' + esc(l) + '</div>';}
function storyHTML(lines) { return '<div class="story">' + lines.map(lineDiv).join('') + '</div>';}
var STYLE_LABEL = { oudou: '王道', ukei: 'U系', death: 'デスマッチ', indie: 'インディー', lucha: 'ルチャ', america: 'アメリカ'};

// ---------- 数値変化の検出（差分チップ用） ----------
function snapStats() { return S? Object.assign({}, S.player.stats): null;}
function diffStats(before) {
if (!before ||!S) return {};
var d = {};
PW_STAT_KEYS.forEach(function (k) { var dv = S.player.stats[k] - (before[k] || 0); if (dv) d[k] = dv;});
return d;
}
function diffChipsHTML() {
var keys = Object.keys(ui.statChanges);
if (!keys.length) return '';
return '<div class="chips">' + keys.map(function (k) {
var v = ui.statChanges[k];
return '<span class="chip ' + (v > 0? 'up': 'down') + '">' + PW_STAT_NAMES[k] + ' ' + (v > 0? '+': '') + v + '</span>';
}).join('') + '</div>';
}

// ---------- 場面アート ----------
function sceneFor() {
if (ui.sceneOverride) return ui.sceneOverride;
var pr = promo();
if (!S) return artp('arena');
if (S.phase === 'rookie') return artp('dojo');
if (S.player.injury > 0) return artp('injury');
if (!pr) return artp('arena');
if (pr.style === 'death') return artp('deathmatch');
if (pr.tier === 3) return artp('dome');
return artp('arena');
}

// ---------- 1行サマリー ----------
function summaryHTML() {
var p = S.player, pr = promo();
var phaseName = { rookie: '新弟子', retirement: '引退へ'}[S.phase] || '';
var h = '<header class="summary">' +
'<span class="sum-date">' + PWEngine.dateStr(S.date) + '</span>' +
(pr? '<span class="sum-org" style="color:' + pr.color + '">' + esc(pr.short) + '</span>': '') +
(phaseName? '<span class="sum-phase">' + phaseName + '</span>': '') +
'<span class="sum-fans">ファン <b>' + fans(p.fans) + '</b></span>' +
'<span class="sum-hp">HP <b>' + PWEngine.hpNow(S) + '</b>/' + PWEngine.hpMax(S) + '</span>' +
(p.isChampion? '<span class="badge gold">🏆 王者</span>': '') +
(p.acePromo && p.acePromo === S.promotionId? '<span class="badge gold">⭐ エース</span>': '') +
(p.injury > 0? '<span class="badge">負傷・残り約' + Math.ceil(p.injury / 2) + 'ヶ月</span>': '') +
(PWEngine.hpNow(S) < 10? '<span class="badge">HP不足・練習不可</span>': '') +
(PWEngine.isFatigued(S)? '<span class="badge">疲労・練習不可</span>': '') +
(S.feud? '<span class="badge">抗争中</span>': '') +
'</header>';
return h;
}

// ---------- ステータス詳細（能力オーバーレイ用） ----------
function atCap(k) {
var p = S.player;
return p.potential && p.potential[k] != null && p.stats[k] >= p.potential[k];
}
function statsHTML() {
var p = S.player;
var rows = PW_STAT_KEYS.map(function (k) {
var v = p.stats[k];
return '<div class="stat-row"><span class="sname">' + PW_STAT_NAMES[k] + '</span><span class="bar"><i style="width:' + v + '%"></i></span><span class="sval">' + v + '</span>' + (atCap(k)? '<span class="cap-label">限界</span>': '') + '</div>';
}).join('');
var anyCap = PW_STAT_KEYS.some(atCap);
return '<div class="stats-grid mt">' + rows + '</div>' +
(anyCap? '<p class="dim">「限界」は才能の天井。ここから先も練習で伸びるが、伸び幅は三分の一になる。天井+40が本当の限界で、そこから先は限界突破でしか超えられない。ただしプロレス脳だけは例外で、天井から先は練習では伸びず、試合を重ねることでだけ伸びる。</p>': '');
}
function profileKvHTML() {
var p = S.player, bg = PW_BACKGROUNDS[p.background];
return '<div class="kv">' +
'<div><span>名前</span><b>' + esc(p.name) + '</b></div>' +
'<div><span>学生時代</span><span>' + esc(bg.name) + '</span></div>' +
'<div><span>実績</span><span>' + esc(p.achLabel) + '</span></div>' +
'<div><span>身長</span><span>' + p.height + 'cm</span></div>' +
'<div><span>行動力HP</span><span>' + PWEngine.hpNow(S) + ' / ' + PWEngine.hpMax(S) + '（練習で-10、休養で+50）</span></div>' +
(p.genius? '<div><span>素質</span><b style="color:var(--accent2)">★ 天才の片鱗がある</b></div>': '') +
(p.trait && PW_TRAITS[p.trait]? '<div><span>形質</span><b>' + esc(PW_TRAITS[p.trait].name) + '</b></div>': '') +
(p.acePromo && pdef(p.acePromo)? '<div><span>肩書き</span><b style="color:var(--accent2)">⭐ ' + esc(pdef(p.acePromo).short) + 'のエース（団体の顔）</b></div>': '') +
'</div>';
}
function profileHTML() {
var p = S.player;
var h = profileKvHTML();
if (p.trait && PW_TRAITS[p.trait]) h += '<p class="dim">' + esc(PW_TRAITS[p.trait].desc) + '</p>';
return h + statsHTML();
}
function recordHTML() {
var p = S.player, pr = promo();
var tPid = S.promotionId === 'free'? 'bride': S.promotionId; // フリーが狙う王座はブライド王座
var champ = tPid? S.champions[tPid]: null;
return '<div class="kv">' +
'<div><span>戦績</span><span>' + p.matches + '戦 ' + p.wins + '勝 ' + p.losses + '敗 ' + p.draws + '分</span></div>' +
'<div><span>王座獲得</span><span>' + p.titlesWon + '回（防衛 ' + p.titleDefenses + '回）</span></div>' +
((function () { var tw = p.tourneyWins || {}; var names = Object.keys(tw); if (!names.length) return ''; var total = names.reduce(function (a, k) { return a + tw[k]; }, 0); return '<div><span>トーナメント優勝</span><span>' + total + '回（' + names.map(function (k) { return esc(k) + ' ' + tw[k] + '回'; }).join('、') + '）</span></div>'; })()) +
'<div><span>VT戦績</span><span>' + p.vtWins + '勝 ' + p.vtLosses + '敗</span></div>' +
((p.brideWins || p.brideLosses)? '<div><span>ブライド戦績</span><span>' + (p.brideWins || 0) + '勝 ' + (p.brideLosses || 0) + '敗</span></div>': '') +
((p.stageWins || p.stageLosses)? '<div><span>各地の舞台</span><span>' + (p.stageWins || 0) + '勝 ' + (p.stageLosses || 0) + '敗</span></div>': '') +
((p.contendersWins || p.contendersLosses || p.contendersDraws)? '<div><span>コンテンダーズ</span><span>' + (p.contendersWins || 0) + '勝 ' + (p.contendersLosses || 0) + '敗 ' + (p.contendersDraws || 0) + '分</span></div>': '') +
'<div><span>ピーク人気</span><span>ファン ' + fans(p.peakFans) + '人</span></div>' +
'<div><span>怪我の回数</span><span>' + p.injuryCount + '回</span></div>' +
(pr? '<div><span>' + esc((pdef(tPid) || {}).short || '') + 'の現王者</span><span>' + (champ === 'PLAYER'? '自分': esc(champ || '空位')) + '</span></div>': '') +
(pr? '<div><span>王座挑戦の条件</span><span>ファン ' + fans(pr.titleGate) + '人' + (S.promotionId === 'free'? '＋ブライド2勝': '') + '</span></div>': '') +
'</div>';
}

// ---------- 通知（情報系は場面の下にカード、判断系はポップアップへ） ----------
function isDecision(n) {
return!!(n.splitChoice || n.uwfSplit || n.kind === 'mandatory' || n.kind === 'monthlyChoice' || n.kind === 'spotChoice' || n.kind === 'sceneChoice' || n.kind === 'brideOffer' || n.kind === 'stageOffer' || n.kind === 'quiz' || n.mustTransfer);
}
function noticeCardHTML(n) {
return '<div class="notice' + (n.kind === 'world'? ' world': '') + (n.kind === 'debut'? ' debut': '') + '"><div class="n-title">' + esc(n.title || 'ニュース') + '</div>' + esc(n.text || '') + '</div>';
}
function infoNoticesHTML() {
return ui.notices.filter(function (n) { return!isDecision(n) && n.kind!== 'monthly';}).map(noticeCardHTML).join('');
}

// ---------- 場面カード ----------
function sceneCardHTML(art, caption) {
var body = ui.lines.length? storyHTML(ui.lines): '<div class="story"><div class="line dim">行動を選ぶと、ここに結果が出る。</div></div>';
return '<div class="scene-card">' +
'<div class="scene-art"><img src="' + art + '" alt="" onerror="this.remove()"><div class="scene-cap">' + esc(caption) + '</div></div>' +
'<div class="scene-body">' + body + diffChipsHTML() + '</div></div>';
}

// ---------- 行動ボタン（メインパネル） ----------
function mainActionsHTML() {
var p = S.player, pr = promo();
var abs = S.date.y * 12 + S.date.m;
var retireFrom = PW_RETIRE_CHOICE_FROM.y * 12 + PW_RETIRE_CHOICE_FROM.m;
var h = '';
if (S.phase === 'retirement') {
return '<button class="primary big" onclick="PWUI.retireMatch()">引退試合に臨む</button>';
}
if (p.injury > 0) {
h += '<button class="primary big" onclick="PWUI.act({type:\'rehab\'})">リハビリに励む<span class="sub">回復を早め、耐久を少し鍛える</span></button>';
h += '<button onclick="PWUI.act({type:\'rest\'})">安静にする</button>';
h += '<button onclick="PWUI.panel(\'train\')">軽い練習</button>';
return h;
}
if (S.phase === 'rookie') {
h += '<button class="primary big" onclick="PWUI.panel(\'train\')">練習する<span class="sub">新弟子期間は10ヶ月。道場で基礎を叩き込む</span></button>';
h += '<button onclick="PWUI.act({type:\'rest\'})">休養する</button>';
return h;
}
// active
var matchSub = S.promotionId === 'free'? 'フリーは各地の舞台への参戦オファーで試合をする': S.promotionId === 'bride'? 'ブライドの試合はVTルール。勝敗が全てを決める': '勝敗と出来は別々に決まる。人気の動きは団体次第';
h += '<button class="primary big" onclick="PWUI.act({type:\'match\'})">試合に出る' + (S.feud? '<span class="sub">抗争戦：' + esc(S.feud.target) + '（残り' + S.feud.left + '戦）</span>': '<span class="sub">' + matchSub + '</span>') + '</button>';
h += '<button onclick="PWUI.panel(\'train\')">練習する</button>';
if (!p.isChampion) {
if (S.promotionId === 'free') h += '<button class="gold" ' + ((p.fans >= pr.titleGate && (p.brideWins || 0) >= 2)? '': 'disabled') + ' onclick="PWUI.act({type:\'title\'})">🏆 ブライド王座に挑戦<span class="sub">条件：ファン' + fans(pr.titleGate) + '人＋ブライド2勝（現在' + fans(p.fans) + '人・' + (p.brideWins || 0) + '勝）</span></button>';
else h += '<button class="gold" ' + (p.fans >= pr.titleGate? '': 'disabled') + ' onclick="PWUI.act({type:\'title\'})">🏆 王座に挑戦<span class="sub">' + esc(pr.title) + '／条件：ファン' + fans(pr.titleGate) + '人（現在' + fans(p.fans) + '）</span></button>';
}
if (!S.feud && S.promotionId!== 'free') h += '<button onclick="PWUI.panel(\'feud\')">🔥 抗争を始める<span class="sub">相手を選んで3戦の抗争へ</span></button>';
var vtOk = pr.style === 'ukei';
if (vtOk) h += '<button onclick="PWUI.act({type:\'vt\'})">⚔ 異種格闘技戦（VT）<span class="sub">勝敗が全て。若手ほど失うものは少ない</span></button>';
h += '<button onclick="PWUI.panel(\'transfer\')">移籍する<span class="sub">所属を変えれば、評価のされ方も変わる</span></button>';
if (!S.ownPromo && PWEngine.canFoundPromo(S)) h += '<button class="gold" onclick="PWUI.act({type:\'found\'})">🏳 自分の団体を旗揚げする<span class="sub">実績を積んだ今なら、自分の旗を掲げられる</span></button>';
h += '<button onclick="PWUI.act({type:\'rest\'})">休養する</button>';
if (abs >= retireFrom) h += '<button class="ghost" onclick="PWUI.act({type:\'retire\'})">引退を表明する</button>';
return h;
}

// ---------- サブパネル（練習・抗争・移籍先一覧） ----------
function panelHTML() {
var h = '';
if (ui.panel === 'train') {
var hpOk = PWEngine.hpNow(S) >= 10, fat = PWEngine.isFatigued(S);
h += '<div class="panel-head">練習メニュー（HP-10／現在 ' + PWEngine.hpNow(S) + '）</div>' +
(fat? '<p class="note-line">疲労が残っていて練習できない。休養しよう。</p>':!hpOk? '<p class="note-line">HP（行動力）が足りない。休養して回復しよう。</p>': '') +
'<div class="actions stack">' +
Object.keys(PW_TRAINING).map(function (m) {
return '<button ' + ((!hpOk || fat)? 'disabled': '') + ' onclick="PWUI.act({type:\'train\',menu:\'' + m + '\'})">' + esc(PW_TRAINING[m].name) + '<span class="sub">' + esc(PW_TRAINING[m].desc) + '</span></button>';
}).join('') + '</div>';
}
else if (ui.panel === 'feud') {
var roster = PWEngine.rosterOf(S, S.promotionId);
h += '<div class="panel-head">抗争相手を選ぶ</div><div class="actions stack">' +
roster.map(function (w) { return '<button onclick="PWUI.act({type:\'feudStart\',target:\'' + esc(w.name) + '\'})">' + esc(w.name) + ' と抗争を始める</button>';}).join('') + '</div>';
}
else if (ui.panel === 'transfer') {
var transferRow = function (pid) {
var d = pdef(pid);
var okGate = transferOk(pid);
var st8 = PWEngine.promoState(S, pid);
var meta = st8 === 'unfounded'? '<span class="fail">まだ旗揚げされていない</span>': st8 === 'dissolved'? '<span class="fail">活動停止済み</span>': okGate? '<span class="pass">移籍可能</span>': '<span class="fail">実績不足（ファン' + fans(d.transferGate) + '人が目安）</span>';
return orgRowHTML(pid, meta, 'transfer');
};
h += '<div class="panel-head">移籍先を検討する</div>' +
PW_PROMOTION_ORDER.filter(function (pid) { return pid!== S.promotionId && PW_PROMOTIONS[pid].playable;}).map(transferRow).join('') +
(S.promotionId!== 'free'? transferRow('free'): '') + // フリーは順序表の外に別枠で出す
(S.ownPromo && S.promotionId!== 'own'? transferRow('own'): '') + // 設立した自分の団体へ戻る道
foundingHTML();
}
h += '<button class="ghost wide mt" onclick="PWUI.panel(\'main\')">← 戻る</button>';
return h;
}
function transferOk(pid) {
var p = S.player, d = pdef(pid);
if (!d) return false;
return PWEngine.transferablePromos(S).indexOf(pid) >= 0 && (S.mustTransfer || p.fans >= d.transferGate);
}
// 新団体設立の導線（移籍パネル内）。条件の進み具合を見せ、満たせばその場で旗揚げできる
function foundingHTML() {
if (!S || S.ownPromo || S.phase!== 'active') return '';
var p = S.player;
var careerM = S.debutAbs? ((S.date.y * 12 + S.date.m) - S.debutAbs): 0;
var can = S.mustTransfer || PWEngine.canFoundPromo(S);
var row = function (label, ok, now) { return '<div><span>' + label + '</span><span>' + (ok? '<span class="pass">達成</span>': '<span class="fail">' + now + '</span>') + '</span></div>'; };
var h = '<div class="panel mt"><h2>🏳 自分の団体を旗揚げする</h2>' +
'<p class="dim">他所の看板ではなく、自分の旗で戦う道。誰がついてくるかは、カリスマと実績が決める。</p>' +
'<div class="kv">' +
row('ファン8,000人以上の人気', p.fans >= 8000, '現在 ' + fans(p.fans) + '人') +
row('デビュー8年以上のキャリア', careerM >= 96, '現在 ' + Math.floor(careerM / 12) + '年') +
row('王座を獲った実績', (p.titlesWon || 0) >= 1, 'まだ王座がない') +
'</div>' +
(S.mustTransfer? '<p>所属を失った今は、条件を問わず旗揚げできる。</p>': '') +
'<button class="gold wide mt" ' + (can? '': 'disabled') + ' onclick="PWUI.act({type:\'found\'})">自分の団体を旗揚げする</button></div>';
return h;
}
function orgRowHTML(pid, metaHTML, mode) {
var pr = pdef(pid);
return '<div class="org-row"><div class="org-main"><div class="o-name" style="color:' + pr.color + '">' + esc(pr.name) + '</div>' +
'<div class="o-desc">' + esc(pr.desc) + '</div><div class="o-meta">' + metaHTML + '</div></div>' +
'<button class="org-btn" onclick="PWUI.openOrg(\'' + pid + '\',\'' + mode + '\')">' + (mode === 'entry'? '入門を検討': '検討する') + '</button></div>';
}

// ---------- 検討ページ（団体詳細） ----------
var STAT_SHORT = { hp: 'HP', sta: 'スタ', dur: '耐久', pow: 'パワ', spd: '速', stand: '立ち', throw: '投げ', ground: '寝技', cha: 'カリ', brain: '脳' };
function rosterNamesHTML(pid) {
var roster = PWEngine.rosterOf(S, pid);
if (!roster.length) return '<span class="dim">所属選手データなし</span>';
var champ = S.champions[pid];
return '<div class="roster-detail">' + roster.map(function (w) {
var es = PWEngine.effStats(S, w);
var tag = PWEngine.phaseTagOf(S, w.name);
var badges = (w.ace? '<span class="badge plain">エース格</span>': '') +
(champ === w.name? '<span class="badge gold">王者</span>': '') +
(tag? '<span class="badge ' + (tag.indexOf('衰え') === 0? 'phase-down': 'phase-up') + '">' + tag + '</span>': '');
var stats = PW_STAT_KEYS.map(function (k) { return STAT_SHORT[k] + ' ' + es[k]; }).join('／');
var sigs = (w.sigs && w.sigs.length)? '<div class="r-stats">得意技：' + w.sigs.map(function (s) { var d = (typeof PW_MOVE_DESCS !== 'undefined' && PW_MOVE_DESCS[s])? '（' + PW_MOVE_DESCS[s] + '）': ''; return esc(s) + d; }).join('、') + '</div>': '';
return '<div class="r-row"><div class="r-head"><b>' + esc(w.name) + '</b>' + badges + '</div>' +
'<div class="r-stats">' + stats + '</div>' + sigs + '</div>';
}).join('') + '</div>' +
'<p class="dim">能力は現在の値。時代とともに覚醒したり、衰えたりする選手もいる。</p>';
}
function examineHTML() {
var pid = ui.orgId, pr = pdef(pid);
var mode = ui.orgMode;
var h = '<button class="ghost" onclick="PWUI.orgBack()">← 戻る</button>';
h += '<div class="exam-card mt"><div class="exam-name" style="color:' + pr.color + '">' + esc(pr.name) + '</div>' +
'<div class="exam-tags"><span class="badge plain">' + (STYLE_LABEL[pr.style] || '') + '</span><span class="badge plain">王座：' + esc(pr.title) + '</span></div>' +
'<p class="exam-desc">' + esc(pr.desc) + '</p>' +
'<div class="exam-sec"><h3>所属選手</h3><p>' + rosterNamesHTML(pid) + '</p></div>';
if (mode === 'entry') {
var info = PWEngine.testInfo(S, pid);
var failed =!!S.failedTests[pid];
h += '<div class="exam-sec"><h3>入門テスト</h3>';
if (!info) h += '<p>この団体は入門先に選べない。</p>';
else if (info.noTest) h += '<p><span class="pass">テストなし（受け皿）</span>。そのまま入門できる。</p>';
else {
h += '<p>見られる能力：' + pr.test.stats.map(function (s) { return PW_STAT_NAMES[s] + '（現在 ' + S.player.stats[s] + '）';}).join('、') + '</p>' +
'<p class="dim">入門テストで見られるのは基礎体力だけ。寝技・立ち技・投げ技などの技術は、入門してから教わる。</p>' +
'<p>合計 <b>' + info.total + '</b> ／ 合格ライン <b>' + info.threshold + '</b>' +
(pr.test.heightMin? ' ／ 身長 ' + pr.test.heightMin + 'cm以上が必要（現在 ' + S.player.height + 'cm）': '') + '</p>';
if (info.heightBlock) h += '<p><span class="fail">身長が足りないため、今は入門できない。</span></p>';
else if (info.pass) h += '<p><span class="pass">合格見込み</span>。今の実力で門をくぐれる。</p>';
else h += '<p><span class="fail">あと ' + (info.threshold - info.total) + ' 足りない</span>。自主トレで鍛えてから挑もう。</p>';
if (failed) h += '<p class="dim">前回は不合格だった。鍛え直して再挑戦できる。</p>';
}
h += '</div>';
h += '<button class="primary big-btn mt" ' + (info &&!info.heightBlock? '': 'disabled') + ' onclick="PWUI.tryTest(\'' + pid + '\')">' + (failed? 'もう一度挑戦する': '入門テストを受ける') + '</button>';
} else { // transfer
var okGate = transferOk(pid);
var st8 = PWEngine.promoState(S, pid);
h += '<div class="exam-sec"><h3>移籍の条件</h3>';
if (st8 === 'unfounded') h += '<p><span class="fail">この団体はまだ旗揚げされていない。</span></p>';
else if (st8 === 'dissolved') h += '<p><span class="fail">この団体は活動を停止している。</span></p>';
else if (S.mustTransfer) h += '<p>所属を失ったため、実績を問わず移籍できる。<br>やむを得ない移籍のため、ファンは減らない。</p>';
else h += '<p>目安：ファン <b>' + fans(pr.transferGate) + '</b>人（現在 ' + fans(S.player.fans) + '人）</p>' +
'<p>自ら移籍すると、ファンの恨みで人気が減る。約 <b>' + fans(S.player.fans) + '</b>人 → 約 <b>' + fans(PWEngine.transferFanAfter(S)) + '</b>人（カリスマが高いほど減りは少ない）。</p>' +
(okGate? '<p><span class="pass">移籍可能</span>。</p>': '<p><span class="fail">実績不足で今は移籍できない</span>。</p>');
h += '</div>';
h += '<button class="primary big-btn mt" ' + (okGate? '': 'disabled') + ' onclick="PWUI.act({type:\'transfer\',to:\'' + pid + '\'})">' + esc(pr.name) + 'へ移籍する</button>';
}
h += '</div>';
return h;
}

// ---------- 年表・記録（別画面） ----------
function recordsHTML() {
var h = '<button class="ghost" onclick="PWUI.backToScene()">← 戻る</button>';
h += '<div class="panel mt"><h2>📖 キャリア年表</h2><div class="chronicle no-limit">' +
(S.history.length? S.history.slice().reverse().map(function (e) { return '<div><span class="cdate">' + esc(e.date) + '</span>' + esc(e.text) + '</div>';}).join(''): '<div class="dim">まだ何も起きていない。</div>') +
'</div></div>';
h += '<div class="panel"><h2>記録</h2>' + recordHTML() + '</div>';
h += '<div class="panel"><h2>世界の王座</h2><div class="roster-list">' +
PW_PROMOTION_ORDER.filter(function (pid) { return PWEngine.promoState(S, pid)!== 'unfounded';}).map(function (pid) {
var pr = PW_PROMOTIONS[pid], c = S.champions[pid];
return '<div><span style="color:' + pr.color + '">' + esc(pr.short) + '</span><span>' + (PWEngine.promoState(S, pid) === 'dissolved'? '活動停止': c === 'PLAYER'? '🏆 ' + esc(S.player.name): esc(c || '空位')) + '</span></div>';
}).join('') +
(S.ownPromo? '<div><span style="color:' + esc(pdef('own').color) + '">' + esc(pdef('own').short) + '</span><span>' + (S.champions.own === 'PLAYER'? '🏆 ' + esc(S.player.name): esc(S.champions.own || '空位')) + '</span></div>': '') +
'</div></div>';
h += '<div class="center"><button class="ghost" style="font-size:12px" onclick="PWUI.wipe()">セーブを消して最初から</button></div>';
return h;
}

// ---------- 画面本体 ----------
function heroImg(src, caption) {
return '<div class="hero"><img src="' + src + '" alt="" onerror="this.remove()"><div class="hero-caption">' + caption + '</div></div>';
}
function viewTitle() {
var has =!!loadSave();
return '<div style="padding-top:26px"><h1 class="game-title">プロレス野郎ゼ！</h1>' +
'<p class="subtitle">1990年、Uの時代。田村潔史の一期下として入門する若者の、20年のプロレス人生。</p></div>' +
heroImg(artp('hero'), '学生時代の選択、入門テスト、スカウト。デビュー、王座、移籍、異種格闘技戦、そして引退とその後の人生。毎回変わるのは、主人公の人生だけ。') +
'<div class="center" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
'<button class="primary" style="font-size:17px;padding:14px 28px" onclick="PWUI.newGame()">新しい人生を始める</button>' +
(has? '<button style="font-size:17px;padding:14px 28px" onclick="PWUI.continueGame()">つづきから</button>': '') +
'</div>' +
'<p class="footer-note">育成シミュレーション ／ セーブはこのブラウザに自動保存されます</p>';
}
function viewCreate() {
var cards = Object.keys(PW_BACKGROUNDS).map(function (id) {
var b = PW_BACKGROUNDS[id];
return '<div class="card' + (ui.bg === id? ' selected': '') + '" onclick="PWUI.pickBg(\'' + id + '\')">' +
'<div class="c-name">' + b.icon + ' ' + esc(b.name) + '</div><div class="c-desc">' + esc(b.desc) + '</div></div>';
}).join('');
return '<h1 class="game-title" style="font-size:34px">主人公を作る</h1>' +
'<p class="subtitle">1990年4月。プロレスラーを目指す若者が、ここから生まれる。</p>' +
'<div class="panel mt"><h2>リングネーム</h2><input type="text" id="pname" maxlength="14" placeholder="例：若獅子たかし"></div>' +
'<div class="panel"><h2>学生時代は？</h2><div class="cards">' + cards + '</div>' +
'<p style="font-size:13px;color:var(--ink-dim);margin-top:10px">学生時代で初期能力が決まる。実績の格はランダム――弱小高校の補欠から全国大会優勝まで。そして低確率で、天才が生まれる。才能の天井も一人ひとり違うが、素質の片鱗は生成時に少しだけ見える。</p></div>' +
'<div class="center"><button class="primary" style="font-size:16px;padding:12px 30px" onclick="PWUI.generate()">この若者で始める</button></div>';
}

function viewEntry() {
var h = '<header class="summary"><span class="sum-date">' + PWEngine.dateStr(S.date) + '</span><b>入門</b><span class="sum-hp">HP <b>' + PWEngine.hpNow(S) + '</b>/' + PWEngine.hpMax(S) + '</span><span class="dim">どの団体の門を叩くか</span></header>';
if (ui.view === 'org') return h + examineHTML();
h += sceneCardHTML(artp('training'), PWEngine.dateStr(S.date) + ' ― 自主トレの日々');
h += infoNoticesHTML();
var eHpOk = PWEngine.hpNow(S) >= 10;
h += '<div class="panel-head mt">自主トレ（1回で期が進む／HP-10）</div>' +
(eHpOk? '': '<p class="note-line">HP（行動力）が足りない。休養して回復しよう。</p>') +
'<div class="actions">' +
Object.keys(PW_TRAINING).map(function (m) { return '<button ' + (eHpOk? '': 'disabled') + ' onclick="PWUI.act({type:\'train\',menu:\'' + m + '\'})">' + esc(PW_TRAINING[m].name) + '</button>';}).join('') +
'<button onclick="PWUI.act({type:\'rest\'})">休養する<span class="sub">HP+50回復</span></button>' +
'</div><p class="note-line">落ちても諦めるな。鍛えてから叩き直せばいい。ただし時間は流れ、デビューは遅れる。</p>';
h += '<div class="panel"><h2>若者の記録 <button class="mini-btn" onclick="PWUI.openStats()">能力を見る</button></h2>' + profileKvHTML() + '</div>';
h += '<div class="panel-head">入門先を選ぶ</div>';
PW_PROMOTION_ORDER.forEach(function (pid) {
var pr = PW_PROMOTIONS[pid];
if (PWEngine.joinablePromos(S).indexOf(pid) < 0) return;
var info = PWEngine.testInfo(S, pid);
var meta;
if (!info) meta = '';
else if (info.noTest) meta = '<span class="pass">テストなし（受け皿）</span>';
else if (info.heightBlock) meta = '<span class="fail">身長が足りない（' + pr.test.heightMin + 'cm以上が必要）</span>';
else meta = 'テスト：' + pr.test.stats.map(function (s) { return PW_STAT_NAMES[s];}).join('＋') + ' 合計' + info.total + '／合格' + info.threshold + '　' + (info.pass? '<span class="pass">合格見込み</span>': '<span class="fail">あと' + (info.threshold - info.total) + '</span>');
h += orgRowHTML(pid, meta, 'entry');
});
return h;
}

function viewMain() {
var h = summaryHTML();
if (ui.view === 'records') return h + recordsHTML();
if (ui.view === 'org') return h + examineHTML();
if (ui.panel!== 'main') return h + panelHTML();
h += sceneCardHTML(ui.sceneArt || sceneFor(), PWEngine.dateStr(S.date) + ' ― ' + esc(promo()? promo().name: ''));
h += infoNoticesHTML();
h += '<div class="actions mt">' + mainActionsHTML() + '</div>';
h += '<div class="util-row"><button class="ghost" onclick="PWUI.openStats()">能力を見る</button>' +
'<button class="ghost" onclick="PWUI.openRecords()">年表・記録</button></div>';
return h;
}

function viewEnding() {
var p = S.player;
var after = PWEngine.pickAfterlife(S);
var html = '<h1 class="game-title" style="font-size:32px">引退</h1>' +
'<p class="subtitle">1990年に始まった一人のレスラーの人生が、幕を閉じた。</p>' +
'<div class="scene mb"><img src="' + artp('retirement') + '" alt="" onerror="this.remove()"><div class="scene-fallback">満員の拍手の中で、リングを降りる。</div></div>';
if (ui.lines.length) html += '<div class="panel">' + storyHTML(ui.lines) + '</div>';
html += '<div class="panel"><h2>その後の人生</h2><div class="afterlife-title">' + esc(after.title) + '</div><p class="mt">' + esc(after.text) + '</p></div>';
html += '<div class="panel"><h2>キャリア総括</h2>' + recordHTML() + '</div>';
html += '<div class="panel"><h2>能力（引退時）</h2>' + statsHTML() + '</div>';
html += '<div class="panel"><h2>📖 人生年表</h2><div class="chronicle" style="max-height:420px">' +
S.history.map(function (e) { return '<div><span class="cdate">' + esc(e.date) + '</span>' + esc(e.text) + '</div>';}).join('') + '</div></div>';
html += '<div class="center mt"><button class="primary" style="font-size:16px;padding:12px 30px" onclick="PWUI.wipe()">別の人生を始める</button></div>';
return html;
}

// ---------- ポップアップ（判断もの・月末イベント） ----------
function findNotice(pred) {
for (var i = 0; i < ui.notices.length; i++) if (pred(ui.notices[i])) return ui.notices[i];
return null;
}
function currentPopup() {
if (!S || ui.match || ui.overlay || ui.view!== 'main') return null;
if (S.phase === 'entry') {
if (S.scout) return { type: 'scout'};
return null;
}
if (S.phase === 'finished' || ui.panel!== 'main') return null;
if (S.pendingMonthly) {
var ev = null;
(window.PW_MONTHLY_EVENTS || []).concat(window.PW_CHAMP_EVENTS || []).forEach(function (e) { if (e.id === S.pendingMonthly.id) ev = e;});
if (ev && ev.choices) return { type: 'monthly', ev: ev};
return { type: 'monthlyRaw'};
}
if (S.pendingSpot) {
var sev = null;
(window.PW_SPOT_EVENTS || []).forEach(function (e) { if (e.id === S.pendingSpot.id) sev = e;});
if (sev && sev.choices) return { type: 'spot', ev: sev};
return { type: 'spotRaw'};
}
if (S.pendingScene) {
var cev = null;
(window.PW_SCENES || []).forEach(function (e) { if (e.id === S.pendingScene.id) cev = e;});
if (cev && cev.choices) return { type: 'scene', ev: cev};
return { type: 'sceneRaw'};
}
var uwfN = findNotice(function (n) { return n.uwfSplit;});
if (uwfN || S.pendingUwfSplit) return { type: 'uwfSplit', notice: uwfN};
var splitN = findNotice(function (n) { return n.splitChoice;});
if (splitN || S.pendingSplit) return { type: 'split', notice: splitN};
var brideN = findNotice(function (n) { return n.kind === 'brideOffer';});
if (brideN || S.pendingBrideOffer) return { type: 'brideOffer', notice: brideN};
var stageN = findNotice(function (n) { return n.kind === 'stageOffer';});
if (stageN || S.pendingStageOffer) return { type: 'stageOffer', notice: stageN};
if (S.pendingQuiz) return { type: 'quiz', quiz: S.pendingQuiz};
var manN = findNotice(function (n) { return n.kind === 'mandatory';});
if (manN || S.pendingMandatory) return { type: 'mandatory', notice: manN};
var mtN = findNotice(function (n) { return n.mustTransfer;});
if (mtN || S.mustTransfer) return { type: 'mustTransfer', notice: mtN};
var monN = null;
ui.notices.forEach(function (n) { if (!monN && n.kind === 'monthly' && ui.dismissed.indexOf(n) < 0) monN = n;});
if (monN) return { type: 'monthlyInfo', notice: monN};
return null;
}
function popupHTML(pop) {
var title = '', text = '', btns = '';
if (pop.type === 'monthly') {
title = '月末 ― ' + esc(pop.ev.title);
text = esc(S.pendingMonthly.text || pop.ev.text);
btns = pop.ev.choices.map(function (c, i) { return '<button class="' + (i === 0? 'primary': '') + '" onclick="PWUI.monthlyChoice(' + i + ')">' + esc(c.label) + '</button>';}).join('');
} else if (pop.type === 'monthlyRaw') {
title = '月末 ― ' + esc(S.pendingMonthly.title || '');
text = esc(S.pendingMonthly.text || '');
btns = '<button class="primary" onclick="PWUI.monthlyChoice(0)">進む</button>';
} else if (pop.type === 'spot') {
title = esc(pop.ev.title);
text = esc(S.pendingSpot.text || pop.ev.text);
btns = pop.ev.choices.map(function (c, i) { return '<button class="' + (i === 0? 'primary': '') + '" onclick="PWUI.spotChoice(' + i + ')">' + esc(c.label) + '</button>';}).join('');
} else if (pop.type === 'spotRaw') {
title = esc(S.pendingSpot.title || '');
text = esc(S.pendingSpot.text || '');
btns = '<button class="primary" onclick="PWUI.spotChoice(0)">進む</button>';
} else if (pop.type === 'scene') {
title = esc(pop.ev.title);
text = esc(S.pendingScene.text || pop.ev.text);
btns = pop.ev.choices.map(function (c, i) { return '<button class="' + (i === 0? 'primary': '') + '" onclick="PWUI.sceneChoice(' + i + ')">' + esc(c.label) + '</button>';}).join('');
} else if (pop.type === 'sceneRaw') {
title = esc(S.pendingScene.title || '');
text = esc(S.pendingScene.text || '');
btns = '<button class="primary" onclick="PWUI.sceneChoice(0)">進む</button>';
} else if (pop.type === 'monthlyInfo') {
title = esc(pop.notice.title || '月末');
text = esc(pop.notice.text || '');
btns = '<button class="primary" onclick="PWUI.popupOk()">わかった</button>';
} else if (pop.type === 'split') {
title = esc((pop.notice && pop.notice.title) || '分裂');
text = esc((pop.notice && pop.notice.text) || '団体に分裂の動きがある。残って再建を背負うか、離れて新天地を目指すか。');
btns = '<button class="primary" onclick="PWUI.split(false)">団体に残る</button><button onclick="PWUI.split(true)">離れて新天地へ</button>';
} else if (pop.type === 'uwfSplit') {
title = 'UWF解散――誰について行くか';
text = esc((pop.notice && pop.notice.text) || 'UWFが解散した。まだ練習生のお前も、行き先を選ばなければならない。') +
'\n\n前田月明は言った。「世界最強は、リングズが決める。世界と戦いたい者は、ついて来い」' +
'\n高田延彦は言った。「プロレスこそ最強だ。その看板は、俺たちが引き継ぐ」――一期上の田村潔史は、高田について行くという。' +
'\n藤腹喜明は言った。「関節は嘘をつかん。小さい組だが、技術で生きていく」';
btns = '<button class="primary" onclick="PWUI.uwfSplit(\'rings\')">前田月明についていく（リングズ）</button>' +
'<button onclick="PWUI.uwfSplit(\'ufw\')">高田延彦についていく（UFWインターナショナル）</button>' +
'<button onclick="PWUI.uwfSplit(\'fujihara\')">藤腹喜明についていく（藤腹組）</button>';
} else if (pop.type === 'mandatory') {
var isDef = S.pendingMandatory && S.pendingMandatory.kind === 'defense';
// feedback 54件目：王道スタイルの相手との対抗戦では、試合前にスタイルを選べる
var ipChoice54 = !isDef && S.pendingMandatory && (S.pendingMandatory.kind || 'interprom') === 'interprom' && S.pendingMandatory.oppPromo && ((PW_PROMOTIONS[S.pendingMandatory.oppPromo] || {}).style === 'oudou');
title = esc((pop.notice && pop.notice.title) || (isDef? '王座防衛戦――挑戦者の指名': '全面対抗戦――代表に選ばれた'));
text = esc((pop.notice && pop.notice.text) || (isDef? '団体から防衛戦の指名が届いた。王座を持つ者である以上、この指名に断る道はない。': '団体の代表に選ばれた。団体の看板を背負う一戦だ。この指名に、断るという選択肢はない。'));
if (ipChoice54) {
text += '\n\n戦い方は選べる。Uのスタイルを貫けば、いつもの寝技・関節技の重みで勝負できる。相手に合わせれば、王道の土俵――パワーと投げが効く世界で戦うことになるが、試合の出来は評価されやすくなる。';
btns = '<button class="primary" onclick="PWUI.act({type:\'mandatory\', styleChoice:\'ukei\'})">Uのスタイルを貫く</button>' +
'<button onclick="PWUI.act({type:\'mandatory\', styleChoice:\'match\'})">相手に合わせる</button>';
} else {
btns = '<button class="primary" onclick="PWUI.act({type:\'mandatory\'})">' + (isDef? '防衛戦に出場する': '代表戦に出場する') + '</button>';
}
} else if (pop.type === 'brideOffer') {
title = esc((pop.notice && pop.notice.title) || 'ブライドからの参戦オファー');
text = esc((pop.notice && pop.notice.text) || '総合格闘技「ブライド」から、参戦のオファーが届いた。プロレスのリングとは違う、本物の強さだけが問われる舞台だ。このオファーは、断ることもできる。');
btns = '<button class="primary" onclick="PWUI.act({type:\'bride\'})">参戦する</button><button class="ghost" onclick="PWUI.brideDecline()">断る</button>';
} else if (pop.type === 'stageOffer') {
var so = S.pendingStageOffer || {};
title = esc((pop.notice && pop.notice.title) || (so.name? so.name + 'からの参戦オファー': '参戦オファー'));
text = esc((pop.notice && pop.notice.text) || '参戦のオファーが届いた。受けるか、断るかは自分で決められる。');
btns = '<button class="primary" onclick="PWUI.act({type:\'stage\'})">参戦する</button><button class="ghost" onclick="PWUI.stageDecline()">断る</button>';
} else if (pop.type === 'quiz') {
var qz2 = pop.quiz, qq = (window.PW_QUIZ || [])[qz2.step];
title = '自分への問いかけ（' + (qz2.step + 1) + '／' + (window.PW_QUIZ || []).length + '）';
text = (qz2.step === 0? 'デビューから3年が経った。若手の時間は、終わりつつある。――自分は、どういうレスラーになりたいのか。\n': '') + (qq? qq.q: '');
btns = qq? qq.choices.map(function (c, i) { return '<button class="' + (i === 0? 'primary': '') + '" onclick="PWUI.quizChoice(' + i + ')">' + esc(c.label) + '</button>';}).join(''): '';
} else if (pop.type === 'mustTransfer') {
title = esc((pop.notice && pop.notice.title) || '所属がなくなった');
text = esc((pop.notice && pop.notice.text) || '所属団体が活動を終えた。次の所属先を選ばなければならない。');
btns = '<button class="primary" onclick="PWUI.panel(\'transfer\')">移籍先を選ぶ</button>' +
(S.ownPromo? '': '<button onclick="PWUI.act({type:\'found\'})">🏳 自分の団体を旗揚げする</button>');
} else if (pop.type === 'scout') {
var sp = PW_PROMOTIONS[S.scout.promotionId];
title = '📩 スカウトが来た';
text = esc(sp.name) + 'が、学生時代の実績を見て声をかけてきた。スカウトなら能力は問われず、そのまま入門できる。';
btns = '<button class="gold" onclick="PWUI.acceptScout()">スカウトを受けて入門する</button><button class="ghost" onclick="PWUI.declineScout()">断って実力で挑む</button>';
}
return '<div class="overlay popup-wrap"><div class="popup-card"><div class="popup-title">' + title + '</div>' +
'<div class="popup-text">' + text + '</div><div class="popup-btns">' + btns + '</div></div></div>';
}

// ---------- オーバーレイ（能力・試合実況・ポップアップ） ----------
function overlaysHTML() {
var h = '';
if (ui.overlay === 'stats' && S) {
h += '<div class="overlay"><div class="overlay-inner">' +
'<div class="panel-head">' + esc(S.player.name) + '（' + PWEngine.playerAge(S) + '歳）の能力</div>' +
'<div class="panel">' + profileHTML() + '</div>' +
'<div class="panel"><h2>記録</h2>' + recordHTML() + '</div>' +
'</div><div class="overlay-foot"><button class="primary big-btn" onclick="PWUI.closeOverlay()">閉じる</button></div></div>';
}
if (ui.match) {
var m = ui.match;
var shown = m.beats.slice(0, m.idx + 1);
var last = m.idx >= m.beats.length - 1;
h += '<div class="overlay match-ov"><div class="match-art"><img src="' + m.art + '" alt="" onerror="this.remove()"></div>' +
'<div class="overlay-inner"><div class="match-title">' + esc(m.title) + '</div>' +
'<div class="match-lines">' + shown.map(function (b, i) { return '<div class="mline' + (i === shown.length - 1? ' last': '') + (b.shake && i === shown.length - 1? ' shake': '') + '">' + esc(b.t) + '</div>';}).join('') + '</div>' +
'<div class="match-progress">' + (m.idx + 1) + ' / ' + m.beats.length + '</div></div>' +
'<div class="overlay-foot"><div class="btn-row">' +
(last? '': '<button onclick="PWUI.matchSkip()">⏩ 結果まで飛ばす</button>') +
'<button class="primary" onclick="PWUI.matchNext()">' + (last? (S && S.phase === 'finished'? 'リングを降りる': '結果を受け取る'): '次へ') + '</button></div></div></div>';
}
var pop = currentPopup();
if (pop) h += popupHTML(pop);
return h;
}

function render() {
var html = '';
if (ui.screen === 'title') html = viewTitle();
else if (ui.screen === 'create') html = viewCreate();
else if (!S) { ui.screen = 'title'; html = viewTitle();}
else if (S.phase === 'entry') html = viewEntry();
else if (S.phase === 'finished') html = viewEnding();
else html = viewMain();
html += overlaysHTML();
app.innerHTML = html;
document.body.style.overflow = (ui.match || ui.overlay || currentPopup())? 'hidden': '';
if (ui._scrollTop) { window.scrollTo(0, 0); ui._scrollTop = false;}
}

// ---------- 結果の反映 ----------
function processResult(r) {
ui.lines = (r && r.lines) || [];
ui.notices = (r && r.notices) || [];
ui.dismissed = [];
ui.panel = 'main'; ui.view = 'main';
// デビュー戦の通知は実況モードで見せる
var debut = null;
ui.notices.forEach(function (n) { if (n.kind === 'debut') debut = n;});
var mBeats = null, mTitle = '試合';
if (ui._matchBeats) { mBeats = ui._matchBeats; mTitle = ui._matchTitle || '試合'; ui._matchBeats = null;}
else if (ui._matchLines) { mBeats = ui._matchLines.map(function (t) { return { t: t, shake: false };}); mTitle = ui._matchTitle || '試合'; ui._matchLines = null;}
else if (debut && debut.beats) { mBeats = debut.beats; mTitle = 'デビュー戦';}
else if (debut) { mBeats = String(debut.text || '').split('\n').map(function (t) { return { t: t, shake: false };}); mTitle = 'デビュー戦';}
ui.sceneArt = sceneFor();
if (mBeats && mBeats.length) ui.match = { beats: mBeats, idx: 0, art: ui.sceneArt, title: mTitle};
ui.sceneOverride = null;
save();
ui._scrollTop = true;
render();
}
function resetUiForGame() {
ui.view = 'main'; ui.panel = 'main'; ui.orgId = null; ui.lines = []; ui.notices = [];
ui.statChanges = {}; ui.dismissed = []; ui.match = null; ui.overlay = null;
ui.sceneArt = null; ui.sceneOverride = null; ui._matchLines = null; ui._matchBeats = null;
}

var PWUI = {
newGame: function () { ui.screen = 'create'; ui.bg = 'wrestling'; resetUiForGame(); render();},
continueGame: function () {
S = loadSave();
if (S) { // 旧セーブの新フィールド補完（v1.4：2期制・HP・スポットイベント）
if (S.player.fatigueUntilAbs == null) S.player.fatigueUntilAbs = -1;
if (S.pendingMonthly === undefined) S.pendingMonthly = null;
if (S.date && S.date.t > 1) S.date.t = 1; // 中旬のある旧セーブは下旬に丸める
if (S.player.hpNow == null) S.player.hpNow = S.player.stats.hp; // HPは満タンで補完
if (S.firedSpot === undefined) S.firedSpot = {};
if (S.pendingSpot === undefined) S.pendingSpot = null;
if (S.pendingMandatory === undefined) S.pendingMandatory = null; // 対抗戦の必須試合キュー
if (!S.recentBeats) S.recentBeats = []; // 実況の重複回避用
if (S.policies === undefined) S.policies = {}; // 団体方針フラグ（グレイシーショック後の対応）
if (S.firedScenes === undefined) S.firedScenes = {}; // 節目シーン集（1回きり管理）
if (S.pendingScene === undefined) S.pendingScene = null; // 節目シーンのポップアップ
if (!S.sceneQueue) S.sceneQueue = []; // 節目シーンの表示待ちキュー
if (S.player.lastInjurySceneAbs == null) S.player.lastInjurySceneAbs = -99; // 大怪我シーンのクールダウン
if (S.player.brideWins === undefined) S.player.brideWins = 0; // ブライド参戦の記録
if (S.player.brideLosses === undefined) S.player.brideLosses = 0;
if (S.player.lastBrideAbs == null) S.player.lastBrideAbs = -99;
if (S.player.lastBrideOfferAbs == null) S.player.lastBrideOfferAbs = -99;
if (S.player.finishers === undefined) S.player.finishers = null; // 主人公の決め技（初試合でエンジンが補完）
if (S.player.seenMoves === undefined) S.player.seenMoves = {}; // 技の説明を見た記録（feedback 53件目。キャリア内で技ごとに初回だけ説明が出る）
if (S.player.trait === undefined) S.player.trait = null; // デビュー3年目の問いかけで定まる形質
if (S.player.acePromo === undefined) S.player.acePromo = null; // 団体のエース
if (!S.player.aceBeaten) S.player.aceBeaten = {}; // 各団体のエース格を破った記録
if (S.pendingBrideOffer === undefined) S.pendingBrideOffer = false; // ブライド参戦オファー
if (S.pendingStageOffer === undefined) S.pendingStageOffer = null; // 各地の舞台への参戦オファー
if (S.player.stageWins === undefined) S.player.stageWins = 0; // 各地の舞台への参戦の記録
if (S.player.stageLosses === undefined) S.player.stageLosses = 0;
if (S.player.contendersWins === undefined) S.player.contendersWins = 0; // コンテンダーズの戦績（feedback 55件目）
if (S.player.contendersLosses === undefined) S.player.contendersLosses = 0;
if (S.player.contendersDraws === undefined) S.player.contendersDraws = 0;
if (S.player.lastContendersOfferAbs == null) S.player.lastContendersOfferAbs = -99;
if (S.player.lastContendersAbs == null) S.player.lastContendersAbs = -99;
if (S.player.lastStageOfferAbs == null) S.player.lastStageOfferAbs = -99;
if (S.player.lastStageAbs == null) S.player.lastStageAbs = -99;
if (S.player.lastOomisokaY == null) S.player.lastOomisokaY = 0;
if (S.pendingQuiz === undefined) S.pendingQuiz = null; // デビュー3年目の問いかけ
if (S.player.nextDefenseAbs === undefined) S.player.nextDefenseAbs = null; // 強制防衛戦の予定（王者になった旧セーブはエンジン側で起算される）
if (S.player.lastChallenger === undefined) S.player.lastChallenger = null; // 前回の防衛戦の挑戦者
if (S.player.reignDefenses === undefined) S.player.reignDefenses = 0; // 現在の王座での防衛数
if (S.player.youngRival === undefined) S.player.youngRival = null; // 王者を目標に掲げる若手
if (S.player.youngChallenged === undefined) S.player.youngChallenged = false;
if (S.player.retiredAsChamp === undefined) S.player.retiredAsChamp = false; // 王者のまま引退したか
if (S.ownPromo === undefined) S.ownPromo = null; // プレイヤー設立団体（第3弾）
if (!S.ownMembers) S.ownMembers = []; // 設立団体の生成メンバー
if (!S.npcOverrides) S.npcOverrides = {}; // 史実より優先する所属上書き（ついてきた選手）
}
ui.screen = 'game'; resetUiForGame(); render();
},
pickBg: function (id) { ui.bg = id; render();},
generate: function () {
var name = (document.getElementById('pname').value || '').trim() || '名無しの若者';
S = PWEngine.createPlayer({ name: name, background: ui.bg});
ui.screen = 'game';
resetUiForGame();
ui.lastDateLabel = PWEngine.dateStr(S.date);
var hints = PWEngine.potentialHints(S);
ui.lines = ['プロレスラーを目指す若者、' + name + '。実績は「' + S.player.achLabel + '」、身長' + S.player.height + 'cm。' + (S.player.genius? 'そして只者ではない光るものがある。': ''),
'素質の片鱗：' + hints.join('／')];
save(); render();
},
acceptScout: function () { processResult(PWEngine.acceptScout(S));},
declineScout: function () { S.scout = null; save(); render();},
tryTest: function (pid) { ui.statChanges = {}; ui.lastDateLabel = PWEngine.dateStr(S.date); processResult(PWEngine.attemptTest(S, pid));},
uwfSplit: function (dest) { ui.statChanges = {}; processResult(PWEngine.chooseUwfSplit(S, dest));},
split: function (leave) { ui.statChanges = {}; processResult(PWEngine.handleSplit(S, leave));},
brideDecline: function () { ui.statChanges = {}; processResult(PWEngine.declineBride(S));},
stageDecline: function () { ui.statChanges = {}; processResult(PWEngine.declineStageOffer(S));},
quizChoice: function (i) {
var before = snapStats();
var r = PWEngine.answerQuiz(S, i);
ui.statChanges = diffStats(before);
processResult(r);
},
monthlyChoice: function (i) {
var before = snapStats();
var r = PWEngine.resolveMonthlyChoice(S, i);
ui.statChanges = diffStats(before);
processResult(r);
},
spotChoice: function (i) {
var before = snapStats();
var r = PWEngine.resolveSpotChoice(S, i);
ui.statChanges = diffStats(before);
processResult(r);
},
sceneChoice: function (i) {
var before = snapStats();
var r = PWEngine.resolveSceneChoice(S, i);
ui.statChanges = diffStats(before);
processResult(r);
},
panel: function (p) { ui.panel = p; ui.view = 'main'; ui.statChanges = {}; ui._scrollTop = true; render();},
openOrg: function (pid, mode) { ui.orgId = pid; ui.orgMode = mode; ui.view = 'org'; ui._scrollTop = true; render();},
orgBack: function () { ui.view = 'main'; if (ui.orgMode === 'transfer') ui.panel = 'transfer'; ui._scrollTop = true; render();},
openRecords: function () { ui.view = 'records'; ui._scrollTop = true; render();},
backToScene: function () { ui.view = 'main'; ui.panel = 'main'; ui._scrollTop = true; render();},
openStats: function () { ui.overlay = 'stats'; render();},
closeOverlay: function () { ui.overlay = null; render();},
popupOk: function () {
var pop = currentPopup();
if (pop && pop.type === 'monthlyInfo') ui.dismissed.push(pop.notice);
render();
},
matchNext: function () {
if (!ui.match) return;
ui.match.idx++;
if (ui.match.idx >= ui.match.beats.length) { ui.match = null; ui._scrollTop = true;}
render();
},
matchSkip: function () {
if (!ui.match) return;
ui.match.idx = ui.match.beats.length - 1;
render();
},
act: function (a) {
var before = snapStats();
ui.lastDateLabel = PWEngine.dateStr(S.date);
var manKind = (a.type === 'mandatory' && S.pendingMandatory)? S.pendingMandatory.kind: null; // doAction で消える前に必須試合の種別を控える
var stageName = (a.type === 'stage' && S.pendingStageOffer)? S.pendingStageOffer.name: null; // doAction で消える前に参戦先の名前を控える
var r = PWEngine.doAction(S, a);
ui.statChanges = diffStats(before);
if (a.type === 'vt' || a.type === 'bride' || a.type === 'stage') ui.sceneOverride = artp('vt');
if (a.type === 'title' || a.type === 'mandatory') ui.sceneOverride = artp('dome');
if (r.lines && r.lines.some(function (l) { return l.indexOf('獲得した') >= 0;})) ui.sceneOverride = artp('belt');
if (r.beats && r.beats.length) {
ui._matchBeats = r.beats;
ui._matchTitle = a.type === 'title'? '王座戦': a.type === 'mandatory'? (manKind === 'defense'? '王座防衛戦': '全面対抗戦・代表戦'): a.type === 'bride'? 'ブライド参戦': a.type === 'stage'? (stageName || '参戦'): a.type === 'vt'? '異種格闘技戦': '試合';
}
processResult(r);
},
retireMatch: function () {
var res = PWEngine.doRetirementMatch(S);
ui.statChanges = {};
ui._matchBeats = res.beats || null; ui._matchLines = res.beats? null: res.lines; ui._matchTitle = '引退試合';
processResult(res);
},
wipe: function () {
if (confirm('セーブを消して、タイトルに戻りますか？')) { clearSave(); S = null; ui.screen = 'title'; resetUiForGame(); render();}
}
};

window.PWUI = PWUI;
bgmInit();
render();
})();
