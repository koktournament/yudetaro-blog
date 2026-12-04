// プロレス野郎ゼ！ 基本データ（団体・学生時代・練習メニュー等）
// 設計の正本：~/workspace/puroresu-yaro/world-draft.md / protagonist-draft.md

var PW_STAT_KEYS = ['hp', 'sta', 'dur', 'pow', 'spd', 'stand', 'throw', 'ground', 'cha', 'brain'];
var PW_STAT_NAMES = {
  hp: 'HP', sta: 'スタミナ', dur: '耐久', pow: 'パワー', spd: 'スピード',
  stand: '立ち技', throw: '投げ技', ground: '寝技', cha: 'カリスマ', brain: 'プロレス脳'
};

// axisWin: ファン増減における「勝敗」の比重（残りは試合内容の比重）
//   VT=1.0 / U系=0.8 / 王道=0.35 / デスマッチ・インディー=ほぼ0（world-draft の勾配）
// playable: 主人公が所属できる団体（U系のみ）。真日本・善日本は対抗戦の相手としてだけ存在する。
// founded: 旗揚げ年月。これより前は団体として存在しない（移籍・入門の対象にならない）。
var PW_PROMOTIONS = {
  uwf: {
    name: '新生UWF', short: 'UWF', style: 'ukei', tier: 2, region: 'domestic', playable: true,
    axisWin: 0.8, title: 'UWFヘビー級王座', color: '#5d6d7e',
    test: { stats: ['hp', 'sta', 'dur', 'pow', 'spd'], threshold: 242, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '「プロレスこそ最強」を掲げた、Uの源流。1990年、その熱気は最高潮にある。だが、終わりの足音も近づいている。'
  },
  ufw: {
    name: 'UFWインターナショナル', short: 'UFW', style: 'ukei', tier: 2, region: 'domestic', playable: true,
    founded: { y: 1991, m: 5 },
    axisWin: 0.8, title: 'UFWヘビー級王座', color: '#7d3c98',
    test: { stats: ['hp', 'sta', 'dur', 'pow', 'spd'], threshold: 242, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: 'U系の本流。「プロレスこそ最強」を掲げる。勝敗の比重が異常に高い団体。'
  },
  rings: {
    name: 'リングズ', short: 'リングズ', style: 'ukei', tier: 2, region: 'domestic', playable: true,
    founded: { y: 1991, m: 5 },
    axisWin: 0.8, title: '無差別級王座', color: '#616a6b',
    test: { stats: ['hp', 'sta', 'dur', 'pow', 'spd'], threshold: 242, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '前田月明が「世界最強はリングズが決める」と掲げる、世界ネットワークの団体。'
  },
  pancrase: {
    name: 'バンクラス', short: 'バンクラス', style: 'ukei', tier: 2, region: 'domestic', playable: true,
    founded: { y: 1993, m: 9 },
    axisWin: 0.8, title: 'キング・オブ・バンクラス', color: '#b7950b',
    test: { stats: ['hp', 'sta', 'dur', 'pow', 'spd'], threshold: 242, heightMin: 0 },
    titleGate: 1400, transferGate: 700,
    desc: '完全実力主義の道場型団体。創業者でも実力で倒せば王座が届く。'
  },
  fujihara: {
    name: '藤腹組', short: '藤腹組', style: 'ukei', tier: 1, region: 'domestic', playable: true,
    founded: { y: 1991, m: 2 },
    axisWin: 0.8, title: '藤腹杯王座', color: '#6e5100',
    test: { stats: ['hp', 'sta', 'dur', 'pow', 'spd'], threshold: 230, heightMin: 0 },
    titleGate: 700, transferGate: 0,
    desc: 'U系最小・最古参。「関節技の鬼」藤腹喜明を組長に戴く少数精鋭。'
  },
  bride: {
    name: 'ブライド', short: 'ブライド', style: 'ukei', tier: 3, region: 'domestic', playable: true, noJoin: true,
    founded: { y: 1997, m: 10 },
    axisWin: 1.0, title: 'ブライド王座', color: '#a93226',
    titleGate: 2500, transferGate: 1500,
    desc: '総合格闘技の大舞台。1997年に産声を上げた「呼ばれる場所」は、やがて専属で契約する舞台にもなった。試合は全てVTルール。王座はブライド王座。'
  },
  free: {
    name: 'フリー', short: 'フリー', style: 'ukei', tier: 1, region: 'domestic', playable: true, noJoin: true,
    axisWin: 1.0, title: 'ブライド王座', color: '#7f8c8d',
    titleGate: 2500, transferGate: 0,
    desc: 'どの団体にも属さない、フリーの身。定期興行はなく、各地の舞台への参戦オファーでリングに上がる。王座はブライド王座だけが狙える。'
  },
  shinnihon: {
    name: '真日本プロレス', short: '真日本', style: 'oudou', tier: 3, region: 'domestic', playable: false,
    axisWin: 0.35, title: '真日本ヘビー級王座', color: '#c0392b',
    test: { stats: ['pow', 'dur', 'sta'], threshold: 148, heightMin: 168 },
    titleGate: 2000, transferGate: 1500,
    desc: '王道メジャー。ドームに6万人を集める日本最大の団体。Uの側からは、対抗戦で戦う「外の世界」の頂点。'
  },
  zennihon: {
    name: '善日本プロレス', short: '善日本', style: 'oudou', tier: 3, region: 'domestic', playable: false,
    axisWin: 0.35, title: '三冠ヘビー級王座', color: '#2471a3',
    test: { stats: ['pow', 'dur', 'sta'], threshold: 148, heightMin: 168 },
    titleGate: 2000, transferGate: 1500,
    desc: '王道メジャー。四天王の激闘で武道館を沸かせる、もう一つの頂点。Uの側からは、対抗戦で戦う「外の世界」。'
  }
};
var PW_PROMOTION_ORDER = ['uwf', 'ufw', 'rings', 'fujihara', 'pancrase', 'bride', 'shinnihon', 'zennihon'];

// 対抗戦のライバル関係（団体ID→対戦相手の団体ID）。イベントとしての対抗戦でのみ使う。
// UFW↔真日本は1995年の全面対抗戦の構図。リングズ↔バンクラスはU系同士の実力主義の競い合い。
// 藤腹組はU系の系譜の古巣・UFWインターナショナルを相手に取る。
var PW_RIVALS = {
  ufw: 'shinnihon', shinnihon: 'ufw',
  rings: 'pancrase', pancrase: 'rings',
  fujihara: 'ufw', uwf: 'shinnihon'
};

// 団体の長（節目シーンで方針や言葉を語る人物）。グレイシーショック後の対応シーンの長役と同一人物。
// 実名の長が引退・死去した後は、engine.js の leaderName が所属ロスターのエース格に差し替える。
var PW_LEADERS = {
  uwf: '前田月明', ufw: '高田伸彦', rings: '前田月明',
  pancrase: '船木政勝', fujihara: '組長',
  shinnihon: '象徴', zennihon: 'ジャイアンツ馬場'
};

// 学生時代（選択で初期ステが決まる）
var PW_BACKGROUNDS = {
  furyou: {
    name: '不良だった', icon: '🚬',
    base: { hp: 48, sta: 41, dur: 48, pow: 50, spd: 42, stand: 44, throw: 28, ground: 26, cha: 44, brain: 28 },
    achCap: 4,
    achLabels: ['パシリだった', '喧嘩はそこそこ名が知れた', '地元では名の知れた喧嘩屋', '地域の強豪を倒した男', '地元最強の喧嘩屋'],
    achStats: { pow: 3, dur: 3, cha: 2 },
    scoutFit: ['uwf'],
    desc: '喧嘩と度胸で生きてきた。パワーと瞬発力は本物だが、鍛えた体ではないからスタミナと丈夫さは人並み以下。技術もこれから。'
  },
  wrestling: {
    name: 'レスリング部だった', icon: '🤼',
    base: { hp: 57, sta: 55, dur: 50, pow: 44, spd: 40, stand: 28, throw: 52, ground: 52, cha: 30, brain: 28 },
    achCap: 4,
    achLabels: ['弱小高校の補欠', '県大会出場', '県大会優勝', '全国大会出場', '全国大会優勝'],
    achStats: { throw: 4, ground: 4 },
    scoutFit: ['uwf'],
    desc: '投げと寝技の基礎は叩き込まれている。走り込みと補強で作った基礎体力も本物で、Uの道場が目をつけるタイプ。'
  },
  karate: {
    name: '空手をやってた', icon: '🥋',
    base: { hp: 55, sta: 48, dur: 42, pow: 44, spd: 50, stand: 54, throw: 26, ground: 24, cha: 36, brain: 30 },
    achCap: 4,
    achLabels: ['町の道場通い', '県大会出場', '県大会優勝', '全国大会出場', '全国大会優勝'],
    achStats: { stand: 4, spd: 3 },
    scoutFit: ['uwf'],
    desc: '打撃の間合いとスピードが武器。寝技は白紙からのスタート。'
  },
  kitaku: {
    name: '帰宅部だった', icon: '📺',
    base: { hp: 52, sta: 44, dur: 30, pow: 28, spd: 30, stand: 24, throw: 24, ground: 24, cha: 40, brain: 54 },
    achCap: 1,
    achLabels: ['実績なし（プロレス観戦だけは人一倍）', '後楽園ホールの常連だった'],
    achStats: { brain: 4 },
    scoutFit: ['uwf'],
    desc: '体は平凡。だがテレビで観続けたプロレスの「流れ」を読む目は、誰にも負けない。'
  },
  athlete: {
    name: 'プロレスラーになりたくて運動してた', icon: '🏃',
    base: { hp: 56, sta: 50, dur: 44, pow: 42, spd: 42, stand: 40, throw: 40, ground: 40, cha: 38, brain: 38 },
    achCap: 3,
    achLabels: ['独学トレーニングの日々', '地元のジムで頭角を現した', 'アマレス大会入賞', 'アマレス全国大会出場'],
    achStats: { pow: 2, spd: 2, stand: 2, throw: 2, ground: 2 },
    scoutFit: ['uwf'],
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
// tag は画面表示用の一言（覚醒／上昇／急成長／衰え／復活）。base（wrestlers.js）は1990年時点の数字。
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
// 小橋建太：90年代半ばに四天王の一角へ上がり、1997年以降に段階的に上昇して「絶対王者」の数字へ
'小橋建太': [
  { from: { y: 1996, m: 7 }, tag: '上昇', stats: { hp: 88, sta: 90, dur: 92, pow: 92, spd: 68, stand: 90, throw: 80, ground: 55, cha: 82, brain: 80 } },
  { from: { y: 1997, m: 7 }, tag: '上昇', stats: { stand: 92, brain: 86, cha: 86 } },
  { from: { y: 2000, m: 6 }, tag: '覚醒', stats: { hp: 90, sta: 93, dur: 95, pow: 95, spd: 70, stand: 94, throw: 82, ground: 60, cha: 90, brain: 90 } }
],
// 三沢光明：1990年に素顔で再出発し、90年代半ばに四天王の中心の数字へ
'三沢光明': [
  { from: { y: 1995, m: 1 }, tag: '上昇', stats: { hp: 90, sta: 92, dur: 94, pow: 88, spd: 70, stand: 93, throw: 86, ground: 68, cha: 88, brain: 94 } }
],
// 川田利昭：90年代半ばに四天王の一角の数字へ
'川田利昭': [
  { from: { y: 1995, m: 1 }, tag: '上昇', stats: { hp: 86, sta: 88, dur: 90, pow: 86, spd: 66, stand: 92, throw: 78, ground: 60, cha: 78, brain: 84 } }
],
// 佐々木健助：1997年夏に新エースの数字へ
'佐々木健助': [
  { from: { y: 1997, m: 8 }, tag: '上昇', stats: { hp: 84, sta: 82, dur: 86, pow: 90, spd: 60, stand: 82, throw: 76, ground: 52, cha: 74, brain: 68 } }
],
// 山本義久：1997年のトーナメント制覇で覚醒
'山本義久': [
  { from: { y: 1997, m: 12 }, tag: '覚醒', stats: { hp: 78, sta: 86, dur: 78, pow: 72, spd: 82, stand: 88, throw: 62, ground: 88, cha: 70, brain: 74 } }
],
// 前田月明：膝を痛めながらも、エースとして試合に出続けなければならない悲哀。
// スピードと耐久は2段に分けて、合計でちょうど−8ずつ低下していく（1999年2月の引退に地続き）
'前田月明': [
  { from: { y: 1997, m: 4 }, tag: '衰え（膝）', stats: { hp: 84, sta: 82, dur: 84, pow: 86, spd: 78, stand: 92, ground: 89 } },
  { from: { y: 1998, m: 7 }, tag: '衰え（膝）', stats: { hp: 82, sta: 76, dur: 80, pow: 84, spd: 74, stand: 90, ground: 86 } }
],
// 鈴木実：1998年以降、腰の怪我で明確に低下。腰が言うことを聞かず、
// かつてのキレも踏ん張りも失われていく
'鈴木実': [
  { from: { y: 1998, m: 1 }, tag: '衰え（腰）', stats: { hp: 72, sta: 72, dur: 70, pow: 70, spd: 70, stand: 78, ground: 86 } }
],
// 船木政勝：90年代末、蓄積したダメージが一気に表面化する（2000年5月の引退へ）
'船木政勝': [
  { from: { y: 1999, m: 9 }, tag: '衰え', stats: { hp: 74, sta: 77, dur: 68, pow: 72, spd: 77, stand: 82, ground: 84 } }
],
// 近藤有巳：1999年頃に急成長。バンクラスの王座戦線の中心に食い込み、
// のちにUFS（UFC）のリングにも上がる強豪の数字へ
'近藤有巳': [
  { from: { y: 1999, m: 1 }, tag: '急成長', stats: { hp: 78, sta: 86, dur: 78, pow: 74, spd: 82, stand: 86, throw: 68, ground: 90, cha: 66, brain: 72 } }
],
// 武藤啓司：90年代半ばに三銃士の中心の数字へ → 後半に膝で低下 → 2002年の善日本移籍で復活
'武藤啓司': [
  { from: { y: 1995, m: 1 }, tag: '上昇', stats: { hp: 82, sta: 84, dur: 80, pow: 78, spd: 82, stand: 85, throw: 82, ground: 72, cha: 88, brain: 86 } },
  { from: { y: 1999, m: 1 }, tag: '衰え', stats: { hp: 76, sta: 76, dur: 72, spd: 70, stand: 80, throw: 78 } },
  { from: { y: 2002, m: 1 }, tag: '復活', stats: { hp: 80, sta: 82, dur: 78, spd: 76, stand: 88, throw: 84, cha: 92, brain: 90 } }
],
// --- フリー参戦プール（wrestlers.js の PW_FREELANCE）の時代変化 ---
// 高坂剛：リングスの中堅から、90年代後半に世界の強豪へ
'高坂剛': [
  { from: { y: 1999, m: 1 }, tag: '上昇', stats: { hp: 82, sta: 84, dur: 82, pow: 80, spd: 66, stand: 78, throw: 86, ground: 84, cha: 66, brain: 76 } }
],
// セーム・シュルツ：1999年のキング・オブ・バンクラス獲得で最強格寄りへ
'セーム・シュルツ': [
  { from: { y: 1999, m: 5 }, tag: '上昇', stats: { stand: 94, throw: 76, ground: 70, brain: 68 } }
],
// ダン・スバーン：1995年のUFC制覇で最強格寄りへ
'ダン・スバーン': [
  { from: { y: 1995, m: 12 }, tag: '上昇', stats: { stand: 74, throw: 95, ground: 84, cha: 82 } }
],
// ダン・ヘンダースン：2000年代半ば、ブライド2階級制覇の頃に最強格へ
'ダン・ヘンダースン': [
  { from: { y: 2005, m: 1 }, tag: '覚醒', stats: { stand: 84, ground: 80, pow: 90, cha: 74, brain: 80 } }
]
};

// ---------- ブライド（総合格闘技の舞台） ----------
// PRIDEにあたる総合格闘技の舞台。旗揚げ当初は「呼ばれる場所」だったが、
// 1997年10月以降は専属で所属（移籍）することもできる（PW_PROMOTIONS.bride）。
// 所属ファイターはブライドのリングの対戦相手として現れる。
var PW_BRIDE = { name: 'ブライド', founded: { y: 1997, m: 10 } };

// ---------- 参戦先の舞台（フリー／ブライド所属／U団体所属へのオファー先） ----------
// 2000年代の総合格闘技の舞台群。名称は実名を避けたもじり。
// from/to: 舞台が存在する期間。gate: オファーが来るためのファン数の門番。
// fanMult: 勝利時のファン倍率（敗北時はその3割）。weight: オファー先の抽選の重み。
// opp: 対戦相手のプール（pancrase=バンクラス所属選手／vt=汎用VT相手／bride=ブライド所属／brideTop=ブライド最強格）。
// oomisoka は12月専用の特別枠で、rollStageOffer が個別に扱う（ここでは倍率と相手だけ持つ）。
var PW_STAGES = {
  pancrase: { name: 'バンクラス参戦', from: { y: 1993, m: 9 }, fanMult: 3, gate: 200, weight: 30, opp: 'pancrase' },
  deep:     { name: 'ディープ', from: { y: 2001, m: 1 }, fanMult: 4, gate: 600, weight: 22, opp: 'vt' },
  ufo:      { name: 'ユーフォー', from: { y: 2002, m: 1 }, to: { y: 2003, m: 12 }, fanMult: 6, gate: 1500, weight: 12, opp: 'bride' },
  heroz:    { name: "HERO'Z", from: { y: 2005, m: 1 }, to: { y: 2007, m: 12 }, fanMult: 7, gate: 2000, weight: 14, opp: 'bride' },
  ufs:      { name: 'UFS', from: { y: 2000, m: 1 }, fanMult: 10, gate: 4000, weight: 5, opp: 'brideTop' },
  oomisoka: { name: '大晦日の大舞台', fanMult: 10, gate: 0, weight: 0, opp: 'brideTop' },
  // feedback 55件目：宇野薫プロデュース「THE CONTENDERS」（1999〜2003）。
  // 団体・ジム横断の中立イベントで、打撃なしのグラップリング専門大会。
  // 招待は rollContendersOffer が専用に扱う（汎用の舞台抽選には混ぜない）。
  contenders: { name: 'コンテンダーズ', from: { y: 1999, m: 1 }, to: { y: 2003, m: 12 }, fanMult: 4, gate: 0, weight: 0, opp: 'grapplers' }
};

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

// ゲームの時間軸（1990年開始・U系特化への作り替え）
var PW_START = { y: 1990, m: 4 };
var PW_END = { y: 2010, m: 3 };      // 現役20年で区切り
var PW_RETIRE_CHOICE_FROM = { y: 2005, m: 4 }; // 15年目から引退を選べる
var PW_PERIODS = ['上旬', '下旬']; // v1.4：月2回行動（中旬を廃止）
var PW_SAVE_VERSION = 2; // セーブ形式の版。1995年開始前提の旧セーブ（version 1）は読み込まない
