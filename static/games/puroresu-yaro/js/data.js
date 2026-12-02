// プロレス野郎ゼ！ 基本データ（団体・学生時代・練習メニュー等）
// 設計の正本：~/workspace/puroresu-yaro/world-draft.md / protagonist-draft.md

var PW_STAT_KEYS = ['hp', 'sta', 'dur', 'pow', 'spd', 'stand', 'throw', 'ground', 'cha', 'brain'];
var PW_STAT_NAMES = {
  hp: 'HP', sta: 'スタミナ', dur: '耐久', pow: 'パワー', spd: 'スピード',
  stand: '立ち技', throw: '投げ技', ground: '寝技', cha: 'カリスマ', brain: 'プロレス脳'
};

// axisWin: ファン増減における「勝敗」の比重（残りは試合内容の比重）
//   VT=1.0 / U系=0.8 / 王道=0.35 / デスマッチ・インディー=ほぼ0（world-draft の勾配）
var PW_PROMOTIONS = {
  shinnihon: {
    name: '真日本プロレス', short: '真日本', style: 'oudou', tier: 3, region: 'domestic',
    axisWin: 0.35, title: '真日本ヘビー級王座', color: '#c0392b',
    test: { stats: ['pow', 'dur', 'sta'], threshold: 148, heightMin: 168 },
    titleGate: 2000, transferGate: 1500,
    desc: '王道メジャー。ドームに6万人を集める日本最大の団体。負けても内容で客が増える場所。'
  },
  zennihon: {
    name: '善日本プロレス', short: '善日本', style: 'oudou', tier: 3, region: 'domestic',
    axisWin: 0.35, title: '三冠ヘビー級王座', color: '#2471a3',
    test: { stats: ['pow', 'dur', 'sta'], threshold: 148, heightMin: 168 },
    titleGate: 2000, transferGate: 1500,
    desc: '王道メジャー。四天王の激闘で武道館を沸かせる、もう一つの頂点。'
  },
  ufw: {
    name: 'UFWインターナショナル', short: 'UFW', style: 'ukei', tier: 2, region: 'domestic',
    axisWin: 0.8, title: 'UFWヘビー級王座', color: '#7d3c98',
    test: { stats: ['ground', 'stand', 'sta'], threshold: 132, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: 'U系の本流。「プロレスこそ最強」を掲げる。勝敗の比重が異常に高い団体。'
  },
  rings: {
    name: 'リングズ', short: 'リングズ', style: 'ukei', tier: 2, region: 'domestic',
    axisWin: 0.8, title: '無差別級王座', color: '#616a6b',
    test: { stats: ['ground', 'stand', 'sta'], threshold: 132, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '前田月明が「世界最強はリングズが決める」と掲げる、世界ネットワークの団体。'
  },
  pancrase: {
    name: 'バンクラス', short: 'バンクラス', style: 'ukei', tier: 2, region: 'domestic',
    axisWin: 0.8, title: 'キング・オブ・バンクラス', color: '#b7950b',
    test: { stats: ['ground', 'stand', 'sta'], threshold: 132, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '完全実力主義の道場型団体。創業者でも実力で倒せば王座が届く。'
  },
  fujihara: {
    name: '藤腹組', short: '藤腹組', style: 'ukei', tier: 1, region: 'domestic',
    axisWin: 0.8, title: '藤腹杯王座', color: '#6e5100',
    test: { stats: ['ground', 'stand', 'sta'], threshold: 118, heightMin: 0 },
    titleGate: 700, transferGate: 0,
    desc: 'U系最小・最古参。「関節技の鬼」藤腹喜明を組長に戴く少数精鋭。'
  },
  fwm: {
    name: 'FWM', short: 'FWM', style: 'death', tier: 2, region: 'domestic',
    axisWin: 0.05, title: 'FWM統一王座', color: '#922b21',
    test: { stats: ['hp', 'dur'], threshold: 88, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '有刺鉄線と電流爆破のデスマッチ団体。勝ち負けは誰も覚えていない。'
  },
  wra: {
    name: 'WRA', short: 'WRA', style: 'indie', tier: 1, region: 'domestic',
    axisWin: 0.1, title: 'WRAヘビー級王座', color: '#1e8449',
    test: null,
    titleGate: 700, transferGate: 0,
    desc: '天竜源一郎の一枚看板で他団体のリングに乗り込む、外征型インディー。テストなし。'
  },
  michinoku: {
    name: 'みちのぐプロレス', short: 'みちのぐ', style: 'indie', tier: 1, region: 'domestic',
    axisWin: 0.1, title: '東北王座', color: '#148f77',
    test: null,
    titleGate: 700, transferGate: 0,
    desc: '東北の町々にプロレスを持ち込んだ地域密着インディー。ルチャの華やかさ。テストなし。'
  },
  wfw: {
    name: 'WFW', short: 'WFW', style: 'america', tier: 3, region: 'overseas',
    axisWin: 0.3, title: 'WFW世界王座', color: '#b03a2e',
    test: null,
    titleGate: 2500, transferGate: 2500,
    desc: 'アメリカ最大の団体。行けたら一人前。だが序列は体格とキャラクターで決まる。'
  },
  clml: {
    name: 'CLML', short: 'CLML', style: 'lucha', tier: 2, region: 'overseas',
    axisWin: 0.2, title: 'CLML世界王座', color: '#ca6f1e',
    test: null,
    titleGate: 1400, transferGate: 1200,
    desc: 'メキシコの老舗。ルチャ・リブレの本家。技術と流儀を盗みに行く修行の地。'
  }
};
var PW_PROMOTION_ORDER = ['shinnihon', 'zennihon', 'ufw', 'rings', 'pancrase', 'fujihara', 'fwm', 'wra', 'michinoku', 'wfw', 'clml'];

// 対抗戦のライバル関係（団体ID→対戦相手の団体ID）。イベントとしての対抗戦でのみ使う。
// 真日本↔UFWは1995年の全面対抗戦の構図。善日本↔WRAは外征型インディーが王道に乗り込む構図。
// FWM↔みちのぐは大仁田とサスケの抗争の構図。藤腹組はU系の系譜の古巣・UFWを相手に取る。
// 海外2団体（wfw/clml）は対抗戦の対象外。
var PW_RIVALS = {
  shinnihon: 'ufw', ufw: 'shinnihon',
  zennihon: 'wra', wra: 'zennihon',
  rings: 'pancrase', pancrase: 'rings',
  fujihara: 'ufw',
  fwm: 'michinoku', michinoku: 'fwm'
};

// 団体の長（節目シーンで方針や言葉を語る人物）。グレイシーショック後の対応シーンの長役と同一人物。
// 実名の長が引退・死去した後は、engine.js の leaderName が所属ロスターのエース格に差し替える。
var PW_LEADERS = {
  shinnihon: '象徴', zennihon: 'ジャイアンツ馬場', ufw: '高田伸彦', rings: '前田月明',
  pancrase: '船木政勝', fujihara: '組長', fwm: '大仁田篤', wra: '天竜源一郎',
  michinoku: 'ザ・グレート・サースケ', wfw: 'オーナー', clml: '会長'
};

// 学生時代（選択で初期ステが決まる）
var PW_BACKGROUNDS = {
  furyou: {
    name: '不良だった', icon: '🚬',
    base: { hp: 56, sta: 48, dur: 52, pow: 50, spd: 42, stand: 44, throw: 28, ground: 26, cha: 44, brain: 28 },
    achCap: 4,
    achLabels: ['パシリだった', '喧嘩はそこそこ名が知れた', '地元では名の知れた喧嘩屋', '地域の強豪を倒した男', '地元最強の喧嘩屋'],
    achStats: { pow: 3, dur: 3, cha: 2 },
    scoutFit: ['fwm', 'shinnihon', 'wra'],
    desc: '喧嘩と度胸で生きてきた。パワーと耐久は本物だが、技術はこれから。'
  },
  wrestling: {
    name: 'レスリング部だった', icon: '🤼',
    base: { hp: 55, sta: 50, dur: 44, pow: 44, spd: 40, stand: 28, throw: 52, ground: 52, cha: 30, brain: 28 },
    achCap: 4,
    achLabels: ['弱小高校の補欠', '県大会出場', '県大会優勝', '全国大会出場', '全国大会優勝'],
    achStats: { throw: 4, ground: 4 },
    scoutFit: ['shinnihon', 'rings', 'ufw'],
    desc: '投げと寝技の基礎は叩き込まれている。真日本のVT指名で名前が挙がるタイプでもある。'
  },
  karate: {
    name: '空手をやってた', icon: '🥋',
    base: { hp: 55, sta: 48, dur: 42, pow: 44, spd: 50, stand: 54, throw: 26, ground: 24, cha: 36, brain: 30 },
    achCap: 4,
    achLabels: ['町の道場通い', '県大会出場', '県大会優勝', '全国大会出場', '全国大会優勝'],
    achStats: { stand: 4, spd: 3 },
    scoutFit: ['pancrase', 'ufw', 'rings'],
    desc: '打撃の間合いとスピードが武器。寝技は白紙からのスタート。'
  },
  kitaku: {
    name: '帰宅部だった', icon: '📺',
    base: { hp: 52, sta: 44, dur: 30, pow: 28, spd: 30, stand: 24, throw: 24, ground: 24, cha: 40, brain: 54 },
    achCap: 1,
    achLabels: ['実績なし（プロレス観戦だけは人一倍）', '後楽園ホールの常連だった'],
    achStats: { brain: 4 },
    scoutFit: ['michinoku', 'wra'],
    desc: '体は平凡。だがテレビで観続けたプロレスの「流れ」を読む目は、誰にも負けない。'
  },
  athlete: {
    name: 'プロレスラーになりたくて運動してた', icon: '🏃',
    base: { hp: 56, sta: 50, dur: 44, pow: 42, spd: 42, stand: 40, throw: 40, ground: 40, cha: 38, brain: 38 },
    achCap: 3,
    achLabels: ['独学トレーニングの日々', '地元のジムで頭角を現した', 'アマレス大会入賞', 'アマレス全国大会出場'],
    achStats: { pow: 2, spd: 2, stand: 2, throw: 2, ground: 2 },
    scoutFit: ['zennihon', 'shinnihon', 'pancrase'],
    desc: '全部が平均点。だが欠点もない。伸びしろは努力次第。'
  }
};
// 実績グレードの出目（0が最弱）。capで頭打ち
var PW_ACH_WEIGHTS = [30, 35, 20, 11, 4];

// 練習メニュー
var PW_TRAINING = {
  kiso:   { name: '基礎体力トレ', gains: { hp: 3, sta: 4 }, desc: '走り込みと補強。地味だが全ての土台。' },
  power:  { name: 'パワートレーニング', gains: { pow: 5 }, desc: 'ウェイトで体を作る。' },
  speed:  { name: 'スピード練習', gains: { spd: 5 }, desc: 'ダッシュとロープワーク。' },
  stand:  { name: '打撃練習', gains: { stand: 5 }, desc: 'エルボー、蹴り、掌底の反復。' },
  throw:  { name: '投げ技練習', gains: { throw: 5 }, desc: '受け身と投げの型を繰り返す。' },
  ground: { name: '寝技練習', gains: { ground: 5 }, desc: '関節と絞めの攻防。U系の命綱。' },
  dur:    { name: '受け身・耐久練習', gains: { dur: 5 }, desc: '痛みに体を慣らす。' },
  brain:  { name: '試合研究', gains: { brain: 5, cha: 1 }, desc: 'ビデオで名勝負を観て、流れを読む目を養う。' },
  cha:    { name: 'マイクと魅せ方', gains: { cha: 5 }, desc: '入場、表情、客への煽り。人気の技術。' }
};

// 通常試合用の汎用対戦相手（固有名なし）。能力は lo〜hi の範囲で毎回生成され、
// 団体のスタイルに合った能力に少し寄せる（engine.js の genericOpponent）。
var PW_GENERIC_OPPONENTS = {
  rookie:    { name: '無名の新人', lo: 35, hi: 55 },
  foreigner: { name: '無名の外国人選手', lo: 45, hi: 65 }
};

// VT（異種格闘技）用の汎用対戦相手プール
var PW_VT_OPPONENTS = [
  { name: 'グレイシー一族の柔術家', stats: { hp: 80, sta: 88, dur: 78, pow: 70, spd: 74, stand: 62, throw: 84, ground: 97, cha: 70, brain: 60 } },
  { name: 'オランダのキックボクサー', stats: { hp: 84, sta: 82, dur: 84, pow: 90, spd: 80, stand: 96, throw: 40, ground: 45, cha: 66, brain: 55 } },
  { name: 'ロシアのサンビスト', stats: { hp: 82, sta: 84, dur: 86, pow: 82, spd: 70, stand: 70, throw: 92, ground: 90, cha: 55, brain: 58 } },
  { name: 'アメリカの強豪レスラー', stats: { hp: 86, sta: 86, dur: 84, pow: 88, spd: 66, stand: 66, throw: 94, ground: 82, cha: 62, brain: 56 } },
  { name: 'ブラジルのバーリトゥードファイター', stats: { hp: 84, sta: 80, dur: 88, pow: 86, spd: 72, stand: 84, throw: 70, ground: 88, cha: 60, brain: 52 } }
];

// ---------- NPC選手の能力の時代変化（覚醒・衰え・復活） ----------
// 日付が from に達すると、その選手の能力値が stats（部分上書き）で切り替わる。
// 複数の段階がある場合は時系列順に重ねて適用される（engine.js の syncNpcPhases）。
// tag は画面表示用の一言（覚醒／上昇／衰え／復活）。base（wrestlers.js）は1995年時点の数字。
var PW_STAT_PHASES = {
// 田村潔史：UFW時代は中堅（baseを中堅に設計）→ 1996年6月のリングズ移籍で覚醒
'田村潔史': [
  { from: { y: 1996, m: 6 }, tag: '覚醒', stats: { hp: 80, sta: 88, dur: 78, pow: 72, spd: 86, stand: 92, throw: 64, ground: 95, cha: 72, brain: 78 } }
],
// 桜庭和志：UFW時代は平凡 → 1997年10月のブライド行きで覚醒し、最強格へ
'桜庭和志': [
  { from: { y: 1997, m: 10 }, tag: '覚醒', stats: { hp: 80, sta: 85, dur: 76, pow: 70, spd: 83, stand: 84, throw: 70, ground: 93, cha: 84, brain: 88 } }
],
// 高田伸彦：UFW時代はエース級（base）→ ブライドの新ルールに適応できず衰える
'高田伸彦': [
  { from: { y: 1997, m: 10 }, tag: '衰え', stats: { hp: 80, sta: 78, dur: 76, pow: 78, spd: 70, stand: 82, throw: 60, ground: 76, cha: 84, brain: 64 } }
],
// 蝶野昌洋：1996年末〜97年、黒い軍団（nWo）でカリスマ覚醒
'蝶野昌洋': [
  { from: { y: 1997, m: 1 }, tag: '覚醒', stats: { cha: 96, brain: 90, stand: 84 } }
],
// 小橋建太：1997年以降に段階的に上昇し「絶対王者」の数字へ
'小橋建太': [
  { from: { y: 1997, m: 7 }, tag: '上昇', stats: { stand: 92, brain: 86, cha: 86 } },
  { from: { y: 2000, m: 6 }, tag: '覚醒', stats: { hp: 90, sta: 93, dur: 95, pow: 95, spd: 70, stand: 94, throw: 82, ground: 60, cha: 90, brain: 90 } }
],
// 山本義久：1997年のトーナメント制覇で覚醒
'山本義久': [
  { from: { y: 1997, m: 12 }, tag: '覚醒', stats: { hp: 78, sta: 86, dur: 78, pow: 72, spd: 82, stand: 88, throw: 62, ground: 88, cha: 70, brain: 74 } }
],
// ハヤブーサ：1997〜99年にFWMのエース級へ上昇（2001年の事故で引退するまで）
'ハヤブーサ': [
  { from: { y: 1998, m: 1 }, tag: '上昇', stats: { dur: 70, stand: 90, cha: 88, brain: 84 } },
  { from: { y: 1999, m: 9 }, tag: '覚醒', stats: { hp: 76, dur: 74, pow: 70, stand: 92, throw: 82, cha: 90, brain: 86 } }
],
// 前田月明：1997年以降、怪我でゆっくり低下（1999年2月の引退に地続き）
'前田月明': [
  { from: { y: 1997, m: 4 }, tag: '衰え', stats: { hp: 82, sta: 78, dur: 80, pow: 84, spd: 72, stand: 90, ground: 86 } },
  { from: { y: 1998, m: 7 }, tag: '衰え', stats: { hp: 80, sta: 70, dur: 74, pow: 80, spd: 64, stand: 86, ground: 82 } }
],
// ヨコズナ：体重で低下（2000年10月の死去に地続き）
'ヨコズナ': [
  { from: { y: 1997, m: 1 }, tag: '衰え', stats: { sta: 52, spd: 26, dur: 92, stand: 74 } },
  { from: { y: 1999, m: 1 }, tag: '衰え', stats: { hp: 84, sta: 44, spd: 22, stand: 70, throw: 66 } }
],
// 鈴木実：1998年以降、腰の怪我で低下
'鈴木実': [
  { from: { y: 1998, m: 1 }, tag: '衰え', stats: { hp: 74, sta: 76, dur: 74, spd: 74, stand: 80, ground: 90 } }
],
// 武藤啓司：90年代後半に膝で低下 → 2002年の善日本移籍で復活（二段の変化）
'武藤啓司': [
  { from: { y: 1999, m: 1 }, tag: '衰え', stats: { hp: 76, sta: 76, dur: 72, spd: 70, stand: 80, throw: 78 } },
  { from: { y: 2002, m: 1 }, tag: '復活', stats: { hp: 80, sta: 82, dur: 78, spd: 76, stand: 88, throw: 84, cha: 92, brain: 90 } }
]
};

// ---------- ブライド（総合格闘技の舞台） ----------
// PRIDEにあたる総合格闘技の舞台。所属団体ではなく「呼ばれる場所」。
// 入門・移籍先にはならず、所属ファイターはブライド参戦の対戦相手としてのみ現れる。
var PW_BRIDE = { name: 'ブライド', founded: { y: 1997, m: 10 } };

// ---------- 主人公への問いかけ（デビュー3年目）と形質 ----------
// いくつかの質問に答えていく形で、回答の組み合わせ（軸の合計）から形質が定まる。
// axis: jissen=実戦志向 / nekkyo=熱狂志向 / champion=頂点志向
var PW_QUIZ = [
  { q: 'リングに上がる理由は、何だと思う？',
    choices: [
      { label: '勝つためだ', axis: 'jissen' },
      { label: '客を熱狂させるためだ', axis: 'nekkyo' } ] },
  { q: '強い相手との地味な名勝負と、派手な相手との大歓声。どちらを選ぶ？',
    choices: [
      { label: '強い相手との名勝負', axis: 'jissen' },
      { label: '派手な相手との大歓声', axis: 'nekkyo' } ] },
  { q: 'ベルトについて、どう思う？',
    choices: [
      { label: '獲るためにここにいる', axis: 'champion' },
      { label: '客が喜ぶなら、それでいい', axis: 'nekkyo' } ] },
  { q: '十年後、自分のことをどう語られたい？',
    choices: [
      { label: '最強だった男、と', axis: 'jissen' },
      { label: '団体の顔だった男、と', axis: 'champion' } ] },
  { q: '最後に聞く。お前のプロレスは、誰のものだ？',
    choices: [
      { label: '自分のものだ。頂点に立つためのものだ', axis: 'champion' },
      { label: '客のものだ。熱狂してもらうためのものだ', axis: 'nekkyo' } ] }
];
var PW_TRAITS = {
  jissen:   { name: '実戦の求道者', desc: '勝つためにリングに上がる。寝技・立ち技の練習の伸びが良くなり、VTとブライドでの勝利の重みが増す。' },
  nekkyo:   { name: '客を熱狂させるプロ', desc: '客の歓声こそが答え。カリスマ・プロレス脳の練習の伸びが良くなり、試合の出来とファンの伸びが良くなる。' },
  champion: { name: '頂点を獲る男', desc: 'ベルトのために生きる。パワー・投げ技の練習の伸びが少し良くなり、王座戦でのファンの伸びが大きくなる。' }
};

// ゲームの時間軸
var PW_START = { y: 1995, m: 4 };
var PW_END = { y: 2015, m: 3 };      // 現役20年で区切り
var PW_RETIRE_CHOICE_FROM = { y: 2010, m: 4 }; // 15年目から引退を選べる
var PW_PERIODS = ['上旬', '下旬']; // v1.4：月2回行動（中旬を廃止）
