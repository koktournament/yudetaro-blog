function artp(n){ return (window.PW_ART && window.PW_ART[n]) || ('art/' + n + '.jpg'); }
// プロレス野郎ゼ！ UI層（DOM操作・セーブ管理）
(function () {
'use strict';
var SAVE_KEY = 'puroresuYaroSaveV1';
var S = null; // ゲーム状態
var ui = { screen: 'title', bg: 'wrestling', lines: [], notices: [], panel: 'main', scene: artp('hero')};
var app = document.getElementById('app');

function esc(s) { return String(s == null? '': s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];});}
function save() { try { if (S) localStorage.setItem(SAVE_KEY, JSON.stringify(S));} catch (e) {}}
function loadSave() { try { var raw = localStorage.getItem(SAVE_KEY); return raw? JSON.parse(raw): null;} catch (e) { return null;}}
function clearSave() { try { localStorage.removeItem(SAVE_KEY);} catch (e) {}}
function promo() { return S && S.promotionId? PW_PROMOTIONS[S.promotionId]: null;}
function fans(n) { return Number(n).toLocaleString('ja-JP');}

// ---------- 画面遷移 ----------
function render() {
if (ui.screen === 'title') return renderTitle();
if (ui.screen === 'create') return renderCreate();
if (!S) { ui.screen = 'title'; return renderTitle();}
if (S.phase === 'entry') return renderEntry();
if (S.phase === 'finished') return renderEnding();
return renderMain();
}

function heroImg(src, caption) {
return '<div class="hero"><img src="' + src + '" alt="" onerror="this.remove()"><div class="hero-caption">' + caption + '</div></div>';
}

function renderTitle() {
var has =!!loadSave();
app.innerHTML =
'<div style="padding-top:26px"><h1 class="game-title">プロレス野郎ゼ！</h1>' +
'<p class="subtitle">1995年、団体乱立の時代。無名の若者の、20年のプロレス人生。</p></div>' +
heroImg(artp('hero'), '学生時代の選択、入門テスト、スカウト。デビュー、王座、移籍、異種格闘技戦、そして引退とその後の人生。毎回変わるのは、主人公の人生だけ。') +
'<div class="center" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
'<button class="primary" style="font-size:17px;padding:14px 28px" onclick="PWUI.newGame()">新しい人生を始める</button>' +
(has? '<button style="font-size:17px;padding:14px 28px" onclick="PWUI.continueGame()">つづきから</button>': '') +
'</div>' +
'<p class="footer-note">育成シミュレーション ／ セーブはこのブラウザに自動保存されます</p>';
}

function renderCreate() {
var cards = Object.keys(PW_BACKGROUNDS).map(function (id) {
var b = PW_BACKGROUNDS[id];
return '<div class="card' + (ui.bg === id? ' selected': '') + '" onclick="PWUI.pickBg(\'' + id + '\')">' +
'<div class="c-name">' + b.icon + ' ' + esc(b.name) + '</div><div class="c-desc">' + esc(b.desc) + '</div></div>';
}).join('');
app.innerHTML =
'<h1 class="game-title" style="font-size:34px">主人公を作る</h1>' +
'<p class="subtitle">1995年4月。プロレスラーを目指す若者が、ここから生まれる。</p>' +
'<div class="panel mt"><h2>リングネーム</h2><input type="text" id="pname" maxlength="14" placeholder="例：若獅子たかし"></div>' +
'<div class="panel"><h2>学生時代は？</h2><div class="cards">' + cards + '</div>' +
'<p style="font-size:13px;color:var(--ink-dim);margin-top:10px">学生時代で初期能力が決まる。実績の格はランダム――弱小高校の補欠から全国大会優勝まで。そして低確率で、天才が生まれる。</p></div>' +
'<div class="center"><button class="primary" style="font-size:16px;padding:12px 30px" onclick="PWUI.generate()">この若者で始める</button></div>';
}

function profileHTML() {
var p = S.player, bg = PW_BACKGROUNDS[p.background];
return '<div class="kv">' +
'<div><span>名前</span><b>' + esc(p.name) + '</b></div>' +
'<div><span>学生時代</span><span>' + esc(bg.name) + '</span></div>' +
'<div><span>実績</span><span>' + esc(p.achLabel) + '</span></div>' +
'<div><span>身長</span><span>' + p.height + 'cm</span></div>' +
(p.genius? '<div><span>素質</span><b style="color:var(--accent2)">★ 天才の片鱗がある</b></div>': '') +
'</div>' + statsHTML();
}
function statsHTML() {
var p = S.player;
var rows = PW_STAT_KEYS.map(function (k) {
var v = p.stats[k];
return '<div class="stat-row"><span class="sname">' + PW_STAT_NAMES[k] + '</span><span class="bar"><i style="width:' + v + '%"></i></span><span class="sval">' + v + '</span></div>';
}).join('');
return '<div class="stats-grid mt">' + rows + '</div>';
}

function renderEntry() {
var html = '<h1 class="game-title" style="font-size:30px">入門</h1>' +
'<p class="subtitle">' + PWEngine.dateStr(S.date) + ' ― どの団体の門を叩くか。</p>';
html += '<div class="layout"><div>';
html += '<div class="scene mb"><img src="' + artp('training') + '" alt="" onerror="this.remove()"><div class="scene-fallback">自主トレの日々。落ちても、鍛えて叩き直せばいい。</div></div>';
if (ui.lines.length) html += '<div class="panel"><div class="story">' + ui.lines.map(function (l) { return '<div class="line">' + esc(l) + '</div>';}).join('') + '</div></div>';
html += noticesHTML();
// スカウト
if (S.scout) {
var sp = PW_PROMOTIONS[S.scout.promotionId];
html += '<div class="notice world"><div class="n-title">📩 スカウトが来た</div>' +
esc(sp.name) + 'が、学生時代の実績を見て声をかけてきた。スカウトなら能力は問われず、そのまま入門できる。' +
'<div class="n-btns"><button class="gold" onclick="PWUI.acceptScout()">スカウトを受けて入門する</button>' +
'<button class="ghost" onclick="PWUI.declineScout()">断って実力で挑む</button></div></div>';
}
// 団体カード
html += '<div class="panel"><h2>入門先を選ぶ</h2><div class="cards">';
PW_PROMOTION_ORDER.forEach(function (pid) {
var pr = PW_PROMOTIONS[pid];
if (pr.region!== 'domestic') return;
var info = PWEngine.testInfo(S, pid);
var failed =!!S.failedTests[pid];
var meta;
if (!info) meta = '';
else if (info.noTest) meta = '<span class="pass">テストなし（受け皿）</span>';
else if (info.heightBlock) meta = '<span class="fail">身長が足りない（' + pr.test.heightMin + 'cm以上が必要）</span>';
else meta = 'テスト：' + pr.test.stats.map(function (s) { return PW_STAT_NAMES[s];}).join('＋') + ' 合計' + info.total + '／合格' + info.threshold + '　' + (info.pass? '<span class="pass">合格見込み</span>': '<span class="fail">あと' + (info.threshold - info.total) + '</span>');
html += '<div class="card"><div class="c-name" style="color:' + pr.color + '">' + esc(pr.name) + '</div>' +
'<div class="c-desc">' + esc(pr.desc) + '</div><div class="c-meta">' + meta + '</div>' +
'<div class="mt"><button ' + (failed? '': 'class="primary"') + ' onclick="PWUI.tryTest(\'' + pid + '\')">' + (failed? 'もう一度挑戦する': '入門テストを受ける') + '</button></div></div>';
});
html += '</div>';
if (S.mexicoOffered) {
html += '<div class="card mt" style="border-color:var(--accent2)"><div class="c-name">🇲🇽 メキシコでデビューする</div>' +
'<div class="c-desc">国内の門が身長で閉ざされても、道はある。CLMLでデビューし、名を上げて逆輸入されるルート。成功すれば大きな箔が付く。</div>' +
'<div class="mt"><button class="gold" onclick="PWUI.mexico()">メキシコへ渡る</button></div></div>';
}
html += '</div>';
// 自主トレ
html += '<div class="panel"><h2>自主トレ（1回で旬が進む）</h2><p style="font-size:13px;color:var(--ink-dim);margin-bottom:8px">落ちても諦めるな。鍛えてから叩き直せばいい。ただし時間は流れ、デビューは遅れる。</p><div class="actions">' +
Object.keys(PW_TRAINING).map(function (m) { return '<button onclick="PWUI.act({type:\'train\',menu:\'' + m + '\'})">' + esc(PW_TRAINING[m].name) + '</button>';}).join('') +
'</div></div>';
html += '</div><div><div class="panel"><h2>若者の記録</h2>' + profileHTML() + '</div></div></div>';
app.innerHTML = html;
}

function noticesHTML() {
if (!ui.notices.length) return '';
return ui.notices.map(function (n) {
var btns = '';
if (n.splitChoice) btns = '<div class="n-btns"><button class="primary" onclick="PWUI.split(false)">団体に残る</button><button onclick="PWUI.split(true)">離れて新天地へ</button></div>';
if (n.kind === 'nomination') btns = '<div class="n-btns"><button class="primary" onclick="PWUI.act({type:\'vtAccept\'})">指名を受ける</button><button class="ghost" onclick="PWUI.refuseNom()">断る</button></div>';
if (n.kind === 'mexicoChoice') btns = '<div class="n-btns"><button class="primary" onclick="PWUI.mexicoChoice(\'stay\')">メキシコに残る</button>' +
['shinnihon', 'zennihon', 'ufw', 'rings'].map(function (pid) { return '<button onclick="PWUI.mexicoChoice(\'' + pid + '\')">' + esc(PW_PROMOTIONS[pid].name) + 'へ逆輸入</button>';}).join('') + '</div>';
if (n.mustTransfer) btns = '<div class="n-btns"><span style="color:var(--bad);font-weight:700">所属がなくなった。下の「移籍」から次の団体を選ぶこと。</span></div>';
return '<div class="notice' + (n.kind === 'world'? ' world': '') + '"><div class="n-title">' + esc(n.title || 'ニュース') + '</div>' + esc(n.text || '') + btns + '</div>';
}).join('');
}

function statusBarHTML() {
var p = S.player, pr = promo();
var phaseName = { rookie: '新弟子', mexico: 'メキシコ修行中', active: '現役', retirement: '引退へ'}[S.phase] || '';
return '<header class="statusbar">' +
'<span class="date">' + PWEngine.dateStr(S.date) + '</span>' +
'<span>' + esc(p.name) + '（' + PWEngine.playerAge(S) + '歳）</span>' +
(pr? '<span style="color:' + pr.color + ';font-weight:700">' + esc(pr.name) + '</span>': '') +
'<span>' + phaseName + '</span>' +
'<span>ファン <b>' + fans(p.fans) + '</b>人</span>' +
'<span>' + p.wins + '勝 ' + p.losses + '敗' + (p.draws? ' ' + p.draws + '分': '') + '</span>' +
(p.isChampion? '<span class="badge gold">🏆 ' + esc(pr.title) + ' 王者</span>': '') +
(p.injury > 0? '<span class="badge">負傷・欠場中（残り約' + Math.ceil(p.injury / 3) + 'ヶ月）</span>': '') +
(S.feud? '<span class="badge">抗争中：' + esc(S.feud.target) + '</span>': '') +
'</header>';
}

function recordHTML() {
var p = S.player, pr = promo();
var champ = S.promotionId? S.champions[S.promotionId]: null;
return '<div class="kv">' +
'<div><span>戦績</span><span>' + p.matches + '戦 ' + p.wins + '勝 ' + p.losses + '敗 ' + p.draws + '分</span></div>' +
'<div><span>王座獲得</span><span>' + p.titlesWon + '回（防衛 ' + p.titleDefenses + '回）</span></div>' +
'<div><span>VT戦績</span><span>' + p.vtWins + '勝 ' + p.vtLosses + '敗</span></div>' +
'<div><span>ピーク人気</span><span>ファン ' + fans(p.peakFans) + '人</span></div>' +
'<div><span>怪我の回数</span><span>' + p.injuryCount + '回</span></div>' +
(pr? '<div><span>' + esc(pr.short) + 'の現王者</span><span>' + (champ === 'PLAYER'? '自分': esc(champ || '空位')) + '</span></div>': '') +
(pr? '<div><span>王座挑戦の条件</span><span>ファン ' + fans(pr.titleGate) + '人</span></div>': '') +
'</div>';
}

function sceneFor() {
var pr = promo();
if (S.phase === 'rookie') return artp('dojo');
if (S.phase === 'mexico') return artp('mexico');
if (S.player.injury > 0) return artp('injury');
if (!pr) return artp('arena');
if (pr.style === 'death') return artp('deathmatch');
if (pr.style === 'lucha') return artp('mexico');
if (pr.tier === 3) return artp('dome');
return artp('arena');
}

function actionsHTML() {
var p = S.player, pr = promo();
var abs = S.date.y * 12 + S.date.m;
var retireFrom = PW_RETIRE_CHOICE_FROM.y * 12 + PW_RETIRE_CHOICE_FROM.m;
var h = '';
if (ui.panel === 'train') {
h += Object.keys(PW_TRAINING).map(function (m) {
return '<button onclick="PWUI.act({type:\'train\',menu:\'' + m + '\'})">' + esc(PW_TRAINING[m].name) + '<span class="sub">' + esc(PW_TRAINING[m].desc) + '</span></button>';
}).join('') + '<button class="ghost" onclick="PWUI.panel(\'main\')">← 戻る</button>';
return h;
}
if (ui.panel === 'feud') {
var roster = PW_WRESTLERS.filter(function (w) { return w.promotion === S.promotionId;});
h += roster.map(function (w) { return '<button onclick="PWUI.act({type:\'feudStart\',target:\'' + esc(w.name) + '\'})">' + esc(w.name) + ' と抗争を始める</button>';}).join('') +
'<button class="ghost" onclick="PWUI.panel(\'main\')">← 戻る</button>';
return h;
}
if (ui.panel === 'transfer') {
h += PW_PROMOTION_ORDER.filter(function (pid) { return pid!== S.promotionId;}).map(function (pid) {
var d = PW_PROMOTIONS[pid];
var okGate = !S.dissolved[pid] && (S.mustTransfer || p.fans >= d.transferGate || (d.region === 'overseas' && p.titlesWon > 0));
return '<button ' + (okGate? '': 'disabled') + ' onclick="PWUI.act({type:\'transfer\',to:\'' + pid + '\'})">' + esc(d.name) +
'<span class="sub">' + (S.dissolved[pid]? '活動停止済み': okGate? esc(d.desc): '実績不足（ファン' + fans(d.transferGate) + '人が目安）') + '</span></button>';
}).join('') + '<button class="ghost" onclick="PWUI.panel(\'main\')">← 戻る</button>';
return h;
}
// main panel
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
if (S.phase === 'mexico') {
h += '<button class="primary big" onclick="PWUI.act({type:\'match\'})">試合に出る<span class="sub">アレナの前座で名を売る</span></button>';
h += '<button onclick="PWUI.panel(\'train\')">練習する</button>';
h += '<button onclick="PWUI.act({type:\'rest\'})">休養する</button>';
return h;
}
// active
h += '<button class="primary big" onclick="PWUI.act({type:\'match\'})">試合に出る' + (S.feud? '<span class="sub">抗争戦：' + esc(S.feud.target) + '（残り' + S.feud.left + '戦）</span>': '<span class="sub">勝敗と出来は別々に決まる。人気の動きは団体次第</span>') + '</button>';
h += '<button onclick="PWUI.panel(\'train\')">練習する</button>';
if (!p.isChampion) h += '<button class="gold" ' + (p.fans >= pr.titleGate? '': 'disabled') + ' onclick="PWUI.act({type:\'title\'})">🏆 王座に挑戦<span class="sub">' + esc(pr.title) + '／条件：ファン' + fans(pr.titleGate) + '人（現在' + fans(p.fans) + '）</span></button>';
if (!S.feud) h += '<button onclick="PWUI.panel(\'feud\')">🔥 抗争を始める<span class="sub">相手を選んで3戦の抗争へ</span></button>';
var vtOk = pr.style === 'ukei' || (S.gracieShock && S.promotionId!== 'shinnihon');
if (vtOk) h += '<button onclick="PWUI.act({type:\'vt\'})">⚔ 異種格闘技戦（VT）<span class="sub">勝敗が全て。若手ほど失うものは少ない</span></button>';
if (S.promotionId === 'shinnihon' && S.gracieShock) h += '<button disabled>⚔ VT<span class="sub">真日本では志願制ではない。象徴の指名を待て</span></button>';
h += '<button onclick="PWUI.panel(\'transfer\')">移籍する<span class="sub">所属を変えれば、評価のされ方も変わる</span></button>';
h += '<button onclick="PWUI.act({type:\'rest\'})">休養する</button>';
if (abs >= retireFrom) h += '<button class="ghost" onclick="PWUI.act({type:\'retire\'})">引退を表明する</button>';
return h;
}

function renderMain() {
var scene = ui.sceneOverride || sceneFor();
var html = statusBarHTML() + '<div class="layout"><div>';
html += '<div class="scene mb">' + (scene? '<img src="' + scene + '" alt="" onerror="this.remove()">': '') + '<div class="scene-fallback">' + PWEngine.dateStr(S.date) + ' ― ' + esc(promo()? promo().name: '') + '</div></div>';
html += noticesHTML();
if (ui.lines.length) html += '<div class="panel"><div class="story">' + ui.lines.map(function (l) { return '<div class="line">' + esc(l) + '</div>';}).join('') + '</div></div>';
html += '<div class="panel"><h2>行動を選ぶ（' + PWEngine.dateStr(S.date) + '）</h2><div class="actions">' + actionsHTML() + '</div></div>';
html += '<details class="panel"><summary>📖 キャリア年表</summary><div class="chronicle mt">' +
S.history.slice().reverse().map(function (e) { return '<div><span class="cdate">' + esc(e.date) + '</span>' + esc(e.text) + '</div>';}).join('') + '</div></details>';
html += '</div><div>';
html += '<div class="panel"><h2>能力</h2>' + statsHTML() + '</div>';
html += '<div class="panel"><h2>記録</h2>' + recordHTML() + '</div>';
html += '<div class="panel"><h2>世界の王座</h2><div class="roster-list">' +
PW_PROMOTION_ORDER.map(function (pid) {
var pr = PW_PROMOTIONS[pid], c = S.champions[pid];
return '<div><span style="color:' + pr.color + '">' + esc(pr.short) + '</span><span>' + (S.dissolved[pid]? '活動停止': c === 'PLAYER'? '🏆 ' + esc(S.player.name): esc(c || '空位')) + '</span></div>';
}).join('') + '</div></div>';
html += '<div class="center"><button class="ghost" style="font-size:12px" onclick="PWUI.wipe()">セーブを消して最初から</button></div>';
html += '</div></div>';
app.innerHTML = html;
window.scrollTo(0, 0);
}

function renderEnding() {
var p = S.player;
var after = PWEngine.pickAfterlife(S);
var html = '<h1 class="game-title" style="font-size:32px">引退</h1>' +
'<p class="subtitle">1995年に始まった一人のレスラーの人生が、幕を閉じた。</p>' +
'<div class="scene mb"><img src="' + artp('retirement') + '" alt="" onerror="this.remove()"><div class="scene-fallback">満員の拍手の中で、リングを降りる。</div></div>';
if (ui.lines.length) html += '<div class="panel"><div class="story">' + ui.lines.map(function (l) { return '<div class="line">' + esc(l) + '</div>';}).join('') + '</div></div>';
html += '<div class="panel"><h2>その後の人生</h2><div class="afterlife-title">' + esc(after.title) + '</div><p class="mt">' + esc(after.text) + '</p></div>';
html += '<div class="layout"><div><div class="panel"><h2>キャリア総括</h2>' + recordHTML() + '</div></div>' +
'<div><div class="panel"><h2>能力（引退時）</h2>' + statsHTML() + '</div></div></div>';
html += '<div class="panel"><h2>📖 人生年表</h2><div class="chronicle" style="max-height:420px">' +
S.history.map(function (e) { return '<div><span class="cdate">' + esc(e.date) + '</span>' + esc(e.text) + '</div>';}).join('') + '</div></div>';
html += '<div class="center mt"><button class="primary" style="font-size:16px;padding:12px 30px" onclick="PWUI.wipe()">別の人生を始める</button></div>';
app.innerHTML = html;
window.scrollTo(0, 0);
}

// ---------- 操作 ----------
function afterEngine(res) {
ui.lines = (res && res.lines) || [];
ui.notices = (res && res.notices) || [];
ui.panel = 'main';
save();
render();
ui.sceneOverride = null;
}
var PWUI = {
newGame: function () { ui.screen = 'create'; ui.bg = 'wrestling'; render();},
continueGame: function () { S = loadSave(); ui.screen = 'game'; ui.lines = []; ui.notices = []; render();},
pickBg: function (id) { ui.bg = id; renderCreate();},
generate: function () {
var name = (document.getElementById('pname').value || '').trim() || '名無しの若者';
S = PWEngine.createPlayer({ name: name, background: ui.bg});
ui.screen = 'game';
ui.lines = ['プロレスラーを目指す若者、' + name + '。実績は「' + S.player.achLabel + '」、身長' + S.player.height + 'cm。' + (S.player.genius? 'そして只者ではない光るものがある。': '')];
ui.notices = [];
save(); render();
},
acceptScout: function () { afterEngine(PWEngine.acceptScout(S));},
declineScout: function () { S.scout = null; save(); render();},
tryTest: function (pid) { var r = PWEngine.attemptTest(S, pid); ui.lines = r.lines; ui.notices = []; save(); render();},
mexico: function () { var r = PWEngine.takeMexicoRoute(S); ui.lines = r.lines; ui.notices = []; save(); render();},
mexicoChoice: function (c) { var r = PWEngine.mexicoChoice(S, c); ui.lines = r.lines; ui.notices = []; save(); render();},
split: function (leave) { var r = PWEngine.handleSplit(S, leave); ui.lines = r.lines; ui.notices = ui.notices.filter(function (n) { return!n.splitChoice;}); save(); render();},
refuseNom: function () { var r = PWEngine.refuseNomination(S); ui.lines = r.lines; ui.notices = ui.notices.filter(function (n) { return n.kind!== 'nomination';}); save(); render();},
panel: function (p) { ui.panel = p; render();},
act: function (a) {
var r = PWEngine.doAction(S, a);
if (a.type === 'vt' || a.type === 'vtAccept') ui.sceneOverride = artp('vt');
if (a.type === 'title') ui.sceneOverride = artp('dome');
if (r.lines && r.lines.some(function (l) { return l.indexOf('戴冠') >= 0;})) ui.sceneOverride = artp('belt');
afterEngine(r);
if (ui.sceneOverride) { /* renderMain uses sceneFor; override below */}
},
retireMatch: function () {
var res = PWEngine.doRetirementMatch(S);
ui.lines = [''].concat(res.lines);
ui.notices = [];
save(); render();
},
wipe: function () {
if (confirm('セーブを消して、タイトルに戻りますか？')) { clearSave(); S = null; ui.screen = 'title'; ui.lines = []; ui.notices = []; render();}
}
};
// sceneOverride を renderMain に効かせるための小さなフック
var _sceneFor = sceneFor;
sceneFor = function () { return ui.sceneOverride || _sceneFor();};

window.PWUI = PWUI;
render();
})();
