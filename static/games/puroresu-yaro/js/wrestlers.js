// プロレス野郎ゼ！ 固定選手データ（1990年時点の顔ぶれ・パロディ名）
// U系特化：新生UWFの1990年ロスターを起点に、旗揚げ・移籍・引退は events.js の
// moves／retires と、ここでの appear（登場年月）で再現する。
// appear がある選手は、その年月になるまで所属ロスターに現れない（桜庭の1993年デビュー等）。
var PW_WRESTLERS = [
  // ===== 新生UWF (uwf) ― 1990年4月のロスター =====
  { name:'前田月明', promotion:'uwf', ace:true, champion:true,
    stats:{ hp:88, sta:88, dur:88, pow:90, spd:82, stand:95, throw:84, ground:92, cha:94, brain:90 } },
  { name:'高田伸彦', promotion:'uwf', ace:true,
    stats:{ hp:84, sta:88, dur:84, pow:82, spd:80, stand:93, throw:66, ground:89, cha:90, brain:74 } },
  { name:'藤腹喜明', promotion:'uwf', ace:true,
    stats:{ hp:82, sta:78, dur:86, pow:82, spd:62, stand:86, throw:80, ground:96, cha:82, brain:84 } },
  { name:'船木政勝', promotion:'uwf', ace:true,
    stats:{ hp:80, sta:85, dur:78, pow:78, spd:85, stand:88, throw:66, ground:90, cha:80, brain:72 } },
  { name:'鈴木実', promotion:'uwf',
    stats:{ hp:78, sta:83, dur:80, pow:74, spd:82, stand:82, throw:70, ground:92, cha:72, brain:76 } },
  { name:'安生洋次', promotion:'uwf',
    stats:{ hp:78, sta:78, dur:78, pow:74, spd:72, stand:80, throw:62, ground:82, cha:70, brain:64 } },
  { name:'山崎一夫', promotion:'uwf',
    stats:{ hp:76, sta:80, dur:76, pow:70, spd:70, stand:84, throw:58, ground:80, cha:62, brain:66 } },
  { name:'中野龍夫', promotion:'uwf',
    stats:{ hp:74, sta:76, dur:74, pow:72, spd:68, stand:78, throw:60, ground:76, cha:58, brain:62 } },
  { name:'佐野友飛', promotion:'uwf',
    stats:{ hp:76, sta:78, dur:76, pow:72, spd:70, stand:80, throw:66, ground:80, cha:60, brain:66 } },
  { name:'田村潔史', promotion:'uwf',
    stats:{ hp:74, sta:80, dur:72, pow:66, spd:82, stand:80, throw:58, ground:78, cha:60, brain:64 } },
  { name:'垣原賢人', promotion:'uwf',
    stats:{ hp:72, sta:78, dur:70, pow:64, spd:78, stand:76, throw:56, ground:76, cha:58, brain:62 } },
  { name:'長井満也', promotion:'uwf',
    stats:{ hp:74, sta:76, dur:74, pow:72, spd:66, stand:78, throw:64, ground:74, cha:56, brain:60 } },
  { name:'山本義久', promotion:'uwf',
    stats:{ hp:68, sta:74, dur:66, pow:60, spd:76, stand:72, throw:54, ground:72, cha:52, brain:58 } },
  // UFWインターナショナルに後から現れる選手（入門・デビューの年月に appear）
  { name:'高山善樹', promotion:'ufw', appear:{ y:1992, m:6 },
    stats:{ hp:84, sta:80, dur:84, pow:88, spd:58, stand:80, throw:70, ground:66, cha:76, brain:64 } },
  { name:'金原弘光', promotion:'ufw', appear:{ y:1993, m:1 },
    stats:{ hp:74, sta:80, dur:72, pow:68, spd:74, stand:80, throw:60, ground:84, cha:58, brain:64 } },
  { name:'桜庭和志', promotion:'ufw', appear:{ y:1993, m:8 },
    stats:{ hp:72, sta:78, dur:70, pow:64, spd:76, stand:74, throw:62, ground:76, cha:62, brain:66 } },
  { name:'ベイダー', promotion:'ufw', appear:{ y:1993, m:12 },
    stats:{ hp:92, sta:76, dur:92, pow:97, spd:55, stand:88, throw:88, ground:60, cha:88, brain:70 } },
  { name:'ゲーリー・オブライト', promotion:'ufw', appear:{ y:1994, m:6 },
    stats:{ hp:90, sta:78, dur:90, pow:96, spd:50, stand:84, throw:94, ground:78, cha:78, brain:66 } },
  // 藤腹組に後から現れる選手
  { name:'ウェイン・シャムロック', promotion:'fujihara', appear:{ y:1991, m:2 },
    stats:{ hp:84, sta:86, dur:84, pow:86, spd:74, stand:84, throw:84, ground:90, cha:70, brain:68 } },
  { name:'臼田勝己', promotion:'fujihara', appear:{ y:1991, m:2 },
    stats:{ hp:72, sta:80, dur:70, pow:62, spd:74, stand:76, throw:58, ground:82, cha:56, brain:64 } },
  { name:'石川雄貴', promotion:'fujihara', appear:{ y:1992, m:5 },
    stats:{ hp:76, sta:78, dur:78, pow:72, spd:64, stand:80, throw:66, ground:84, cha:62, brain:68 } },
  // リングズに後から現れる選手（世界のネットワークと若手）
  { name:'ヴォルフ・ハン', promotion:'rings', appear:{ y:1991, m:12 },
    stats:{ hp:82, sta:82, dur:84, pow:84, spd:66, stand:84, throw:88, ground:94, cha:72, brain:76 } },
  { name:'アンドレイ・コピィロフ', promotion:'rings', appear:{ y:1992, m:1 },
    stats:{ hp:84, sta:80, dur:84, pow:88, spd:58, stand:80, throw:90, ground:88, cha:56, brain:64 } },
  { name:'クリス・ドールマン', promotion:'rings', appear:{ y:1992, m:6 },
    stats:{ hp:86, sta:78, dur:86, pow:90, spd:55, stand:78, throw:88, ground:84, cha:60, brain:62 } },
  { name:'成瀬昌由', promotion:'rings', appear:{ y:1992, m:8 },
    stats:{ hp:74, sta:80, dur:72, pow:68, spd:74, stand:82, throw:60, ground:78, cha:62, brain:64 } },
  { name:'坂田亘', promotion:'rings', appear:{ y:1994, m:4 },
    stats:{ hp:72, sta:78, dur:70, pow:64, spd:76, stand:80, throw:58, ground:76, cha:60, brain:62 } },
  { name:'ニコライ・ズーエフ', promotion:'rings', appear:{ y:1995, m:1 },
    stats:{ hp:82, sta:80, dur:82, pow:84, spd:60, stand:76, throw:84, ground:86, cha:54, brain:62 } },
  { name:'ビターゼ', promotion:'rings', appear:{ y:1996, m:1 },
    stats:{ hp:88, sta:76, dur:88, pow:94, spd:52, stand:82, throw:86, ground:80, cha:58, brain:58 } },
  // バンクラスに後から現れる選手
  { name:'バス・ルッテン', promotion:'pancrase', appear:{ y:1993, m:9 },
    stats:{ hp:84, sta:84, dur:84, pow:88, spd:78, stand:95, throw:56, ground:84, cha:80, brain:72 } },
  { name:'フランク・シャムロック', promotion:'pancrase', appear:{ y:1994, m:12 },
    stats:{ hp:80, sta:84, dur:78, pow:76, spd:80, stand:82, throw:72, ground:90, cha:66, brain:74 } },
  { name:'ガイ・メッツァー', promotion:'pancrase', appear:{ y:1995, m:6 },
    stats:{ hp:80, sta:82, dur:78, pow:78, spd:76, stand:86, throw:66, ground:82, cha:60, brain:66 } },
  { name:'近藤有巳', promotion:'pancrase', appear:{ y:1996, m:1 },
    stats:{ hp:72, sta:78, dur:70, pow:66, spd:76, stand:78, throw:60, ground:80, cha:58, brain:62 } },
  // ===== 真日本プロレス (shinnihon) ― 所属できない「外の世界」。対抗戦の相手として現れる =====
  { name:'橋本晋也', promotion:'shinnihon', ace:true,
    stats:{ hp:86, sta:84, dur:90, pow:93, spd:64, stand:88, throw:76, ground:54, cha:86, brain:80 } },
  { name:'武藤啓司', promotion:'shinnihon',
    stats:{ hp:78, sta:82, dur:76, pow:74, spd:84, stand:82, throw:80, ground:70, cha:84, brain:84 } },
  { name:'蝶野昌洋', promotion:'shinnihon',
    stats:{ hp:78, sta:80, dur:80, pow:78, spd:70, stand:80, throw:68, ground:76, cha:78, brain:86 } },
  { name:'長洲力', promotion:'shinnihon', champion:true,
    stats:{ hp:80, sta:72, dur:84, pow:90, spd:60, stand:86, throw:74, ground:52, cha:88, brain:80 } },
  { name:'藤波辰二', promotion:'shinnihon',
    stats:{ hp:78, sta:70, dur:80, pow:78, spd:66, stand:82, throw:86, ground:70, cha:84, brain:86 } },
  { name:'雷神サンダー・ライガー', promotion:'shinnihon',
    stats:{ hp:74, sta:86, dur:72, pow:58, spd:95, stand:88, throw:80, ground:70, cha:84, brain:92 } },
  { name:'佐々木健助', promotion:'shinnihon',
    stats:{ hp:80, sta:80, dur:82, pow:86, spd:62, stand:78, throw:72, ground:50, cha:66, brain:62 } },
  // ===== 善日本プロレス (zennihon) ― 所属できない「外の世界」。対抗戦の相手として現れる =====
  { name:'三沢光明', promotion:'zennihon', ace:true,
    stats:{ hp:86, sta:88, dur:90, pow:84, spd:72, stand:90, throw:82, ground:64, cha:82, brain:90 } },
  { name:'川田利昭', promotion:'zennihon',
    stats:{ hp:82, sta:84, dur:86, pow:82, spd:68, stand:88, throw:74, ground:56, cha:70, brain:78 } },
  { name:'田上晃', promotion:'zennihon',
    stats:{ hp:84, sta:80, dur:86, pow:90, spd:55, stand:84, throw:74, ground:48, cha:72, brain:72 } },
  { name:'小橋建太', promotion:'zennihon',
    stats:{ hp:84, sta:86, dur:88, pow:88, spd:70, stand:86, throw:76, ground:52, cha:74, brain:74 } },
  { name:'ジャイアンツ馬場', promotion:'zennihon',
    stats:{ hp:72, sta:55, dur:80, pow:88, spd:28, stand:78, throw:70, ground:45, cha:95, brain:90 } },
  { name:'スタン・バンセン', promotion:'zennihon', champion:true,
    stats:{ hp:86, sta:78, dur:88, pow:96, spd:52, stand:95, throw:68, ground:40, cha:84, brain:70 } },
  // ===== ブライド (bride) ― 総合格闘技の舞台の所属ファイター =====
  // ブライドのリングの対戦相手。1997年10月以降は主人公も専属で所属（移籍）できる。
  // 高田伸彦・桜庭和志・金原弘光・垣原賢人・高山善樹は時代イベントの moves でここへ移る。
  { name:'ヒクソン・グレイシ', promotion:'bride', ace:true,
    stats:{ hp:82, sta:88, dur:80, pow:72, spd:76, stand:70, throw:80, ground:97, cha:78, brain:84 } },
  { name:'ホイス・グレイシ', promotion:'bride',
    stats:{ hp:76, sta:86, dur:74, pow:62, spd:74, stand:58, throw:76, ground:93, cha:74, brain:80 } },
  { name:'ヘンゾ・グレイシ', promotion:'bride',
    stats:{ hp:78, sta:82, dur:76, pow:70, spd:72, stand:74, throw:72, ground:90, cha:66, brain:76 } },
  { name:'ホイラー・グレイシ', promotion:'bride',
    stats:{ hp:74, sta:80, dur:72, pow:64, spd:78, stand:66, throw:70, ground:88, cha:60, brain:72 } },
  { name:'マーク・コルマン', promotion:'bride',
    stats:{ hp:86, sta:82, dur:86, pow:94, spd:60, stand:78, throw:95, ground:84, cha:64, brain:62 } },
  { name:'モーリス・スミズ', promotion:'bride',
    stats:{ hp:82, sta:80, dur:82, pow:84, spd:82, stand:96, throw:44, ground:55, cha:70, brain:64 } },
  { name:'雷電', promotion:'bride',
    stats:{ hp:95, sta:55, dur:94, pow:96, spd:30, stand:70, throw:80, ground:50, cha:76, brain:55 } },
  { name:'小川直哉', promotion:'bride',
    stats:{ hp:84, sta:80, dur:82, pow:88, spd:62, stand:72, throw:90, ground:78, cha:80, brain:66 } },
  { name:'バンダレイ・シルバ', promotion:'bride',
    stats:{ hp:84, sta:84, dur:86, pow:90, spd:78, stand:94, throw:64, ground:72, cha:84, brain:66 } },
  { name:'イゴール・ボフチャンチン', promotion:'bride',
    stats:{ hp:86, sta:84, dur:90, pow:95, spd:66, stand:92, throw:70, ground:68, cha:58, brain:60 } },
  { name:'須藤ゲンキ', promotion:'bride',
    stats:{ hp:74, sta:82, dur:70, pow:62, spd:90, stand:80, throw:66, ground:82, cha:88, brain:78 } }
];

// ===== フリー参戦の格闘家プール（feedback 50件目） =====
// U系団体や初期の総合格闘技のリングに、フリー（他流派・他団体）で上がった選手たち。
// どの団体の現役ロスターにも入れず、客演としてだけ対戦相手に現れる。
//   guest: そのU団体の通常試合に、フリー参戦の相手として現れる（rings／ufw／fujihara）
//   pools: 舞台まわりの相手プールへの参加（bride=ブライドの相手プール／ufs／deep／heroz／ufo）
//   from／to: 活動年代の窓。この期間だけ登場する。
// 格付けは既存プール対比（最強格＝ヒクソン・覚醒桜庭級／強豪／中堅／門番）。
// 流派が配分に出るよう、空手勢は立ち技寄り、サンボ・レスリング勢は投げ・寝技寄りにしてある。
var PW_FREELANCE = [
  // --- リングスに上がった他流派勢（1991〜） ---
  { name:'木村浩二郎', guest:'rings', pools:[], from:{ y:1991, m:5 }, to:{ y:1992, m:12 }, // S.A.W.（シューティング系）。中堅
    stats:{ hp:76, sta:82, dur:76, pow:72, spd:72, stand:76, throw:68, ground:78, cha:56, brain:66 } },
  { name:'佐竹正昭', guest:'rings', pools:[], from:{ y:1991, m:12 }, to:{ y:1992, m:11 }, // 正道会館。中堅（打撃特化）
    stats:{ hp:84, sta:78, dur:84, pow:90, spd:74, stand:94, throw:50, ground:40, cha:84, brain:58 } },
  { name:'角田信昭', guest:'rings', pools:[], from:{ y:1991, m:12 }, to:{ y:1993, m:7 }, // 正道会館。門番
    stats:{ hp:80, sta:76, dur:82, pow:84, spd:62, stand:88, throw:44, ground:36, cha:70, brain:54 } },
  { name:'ウィリー・ウィリアムズ', guest:'rings', pools:[], from:{ y:1992, m:3 }, to:{ y:1996, m:12 }, // USA大山空手。中堅（打撃特化）
    stats:{ hp:88, sta:78, dur:90, pow:95, spd:60, stand:94, throw:48, ground:38, cha:78, brain:52 } },
  { name:'ハンス・ネイマン', guest:'rings', pools:[], from:{ y:1991, m:12 }, to:{ y:1997, m:12 }, // オランダ空手。中堅
    stats:{ hp:82, sta:80, dur:82, pow:84, spd:64, stand:88, throw:52, ground:48, cha:58, brain:56 } },
  { name:'ヘルマン・レンティンク', guest:'rings', pools:[], from:{ y:1991, m:12 }, to:{ y:1993, m:12 }, // オランダ空手。門番
    stats:{ hp:80, sta:76, dur:80, pow:82, spd:62, stand:86, throw:46, ground:40, cha:52, brain:52 } },
  { name:'ディック・ブライ', guest:'rings', pools:[], from:{ y:1993, m:1 }, to:{ y:1995, m:12 }, // オランダのシュート。中堅
    stats:{ hp:80, sta:84, dur:80, pow:78, spd:72, stand:76, throw:70, ground:76, cha:56, brain:64 } },
  { name:'ジェラルド・ゴルドゥ', guest:'rings', pools:['ufs'], from:{ y:1992, m:1 }, to:{ y:1995, m:12 }, // サバット／空手。中堅
    stats:{ hp:84, sta:78, dur:84, pow:88, spd:70, stand:90, throw:56, ground:52, cha:62, brain:54 } },
  // --- UFWインターナショナルに上がったアマレス勢 ---
  { name:'サルマン・ハスミコフ', guest:'ufw', pools:[], from:{ y:1993, m:7 }, to:{ y:1994, m:12 }, // フリースタイル・レスリング。強豪（投げ特化）
    stats:{ hp:88, sta:84, dur:88, pow:94, spd:58, stand:72, throw:96, ground:74, cha:66, brain:66 } },
  { name:'ヴィクトル・サンギエフ', guest:'ufw', pools:[], from:{ y:1994, m:4 }, to:{ y:1994, m:10 }, // フリースタイル・レスリング。中堅
    stats:{ hp:86, sta:84, dur:86, pow:90, spd:58, stand:68, throw:92, ground:68, cha:58, brain:62 } },
  { name:'ダン・スバーン', guest:'ufw', pools:['ufs', 'ufo'], from:{ y:1992, m:1 }, to:{ y:2003, m:12 }, // アマチュア・レスリング。強豪（1995年以降は data.js の phases で上昇）
    stats:{ hp:88, sta:88, dur:86, pow:90, spd:60, stand:70, throw:92, ground:80, cha:76, brain:70 } },
  // --- 藤腹組の外国人エース ---
  { name:'バート・ベイル', guest:'fujihara', pools:[], from:{ y:1991, m:2 }, to:{ y:1995, m:12 }, // シュートファイティング。中堅（藤腹組内ではエース格）
    stats:{ hp:82, sta:82, dur:82, pow:78, spd:68, stand:78, throw:72, ground:76, cha:64, brain:66 } },
  // --- リングスの世界ネットワーク（サンボ／レスリング／シュート） ---
  { name:'高坂剛', guest:'rings', pools:['ufs', 'deep'], from:{ y:1994, m:8 }, to:{ y:2006, m:12 }, // 柔道。中堅→強豪（phases で上昇）
    stats:{ hp:78, sta:80, dur:78, pow:74, spd:62, stand:72, throw:80, ground:78, cha:58, brain:68 } },
  { name:'ミハエル・イリューヒン', guest:'rings', pools:['heroz'], from:{ y:1994, m:6 }, to:{ y:2005, m:12 }, // コマンドサンボ。強豪
    stats:{ hp:82, sta:84, dur:82, pow:78, spd:68, stand:74, throw:84, ground:86, cha:54, brain:70 } },
  { name:'ギルバート・アイブラ', guest:'rings', pools:['bride'], from:{ y:1997, m:1 }, to:{ y:2003, m:12 }, // キックボクシング。強豪（打撃特化）
    stats:{ hp:86, sta:80, dur:84, pow:92, spd:74, stand:92, throw:60, ground:66, cha:66, brain:60 } },
  { name:'ヴァレンタイン・オーフレーム', guest:'rings', pools:['bride'], from:{ y:1999, m:1 }, to:{ y:2005, m:12 }, // オランダのシュート／キック。中堅
    stats:{ hp:84, sta:80, dur:80, pow:82, spd:78, stand:84, throw:64, ground:70, cha:60, brain:58 } },
  { name:'ランディ・クーツア', guest:'rings', pools:['ufs'], from:{ y:1997, m:12 }, to:{ y:2010, m:3 }, // グレコローマン・レスリング。強豪
    stats:{ hp:86, sta:88, dur:84, pow:88, spd:64, stand:74, throw:94, ground:80, cha:78, brain:78 } },
  { name:'ダン・ヘンダースン', guest:'rings', pools:['bride'], from:{ y:1999, m:1 }, to:{ y:2010, m:3 }, // グレコローマン・レスリング。強豪（2005年以降は phases で覚醒）
    stats:{ hp:84, sta:86, dur:86, pow:86, spd:72, stand:78, throw:88, ground:74, cha:62, brain:72 } },
  { name:'エメリヤネンコ・ヒョードル', guest:'rings', pools:['bride'], from:{ y:2000, m:1 }, to:{ y:2010, m:3 }, // サンボ／柔道。最強格
    stats:{ hp:86, sta:86, dur:88, pow:92, spd:72, stand:88, throw:84, ground:88, cha:70, brain:78 } },
  { name:'アントニオ・ホドリコ・ノゲイラ', guest:'rings', pools:['bride'], from:{ y:1999, m:1 }, to:{ y:2010, m:3 }, // ブラジリアン柔術。最強格
    stats:{ hp:84, sta:88, dur:90, pow:78, spd:66, stand:74, throw:72, ground:96, cha:64, brain:80 } },
  // --- 海の向こう・修斗・大道塾などのフリー勢（舞台プール中心） ---
  { name:'市原海木', guest:null, pools:['ufs'], from:{ y:1994, m:3 }, to:{ y:2001, m:12 }, // 大道塾（空道）。中堅（打撃寄り）
    stats:{ hp:84, sta:82, dur:86, pow:88, spd:66, stand:90, throw:64, ground:58, cha:66, brain:62 } },
  { name:'中井勇樹', guest:null, pools:['ufs'], from:{ y:1995, m:4 }, to:{ y:1999, m:12 }, // 修斗／柔道。中堅（軽量級・寝技寄り）
    stats:{ hp:70, sta:84, dur:78, pow:58, spd:76, stand:66, throw:74, ground:88, cha:58, brain:76 } },
  { name:'エンソン井上', guest:null, pools:['bride', 'ufs'], from:{ y:1997, m:5 }, to:{ y:2004, m:12 }, // 修斗／ブラジリアン柔術。強豪
    stats:{ hp:82, sta:84, dur:84, pow:80, spd:70, stand:74, throw:78, ground:88, cha:72, brain:74 } },
  { name:'桜井隼人', guest:null, pools:['deep', 'bride'], from:{ y:2002, m:3 }, to:{ y:2010, m:3 }, // 修斗。強豪（軽中量級）
    stats:{ hp:76, sta:84, dur:76, pow:70, spd:82, stand:84, throw:66, ground:84, cha:74, brain:76 } },
  { name:'セーム・シュルツ', guest:null, pools:['bride', 'ufs'], from:{ y:1996, m:5 }, to:{ y:2007, m:12 }, // 空手。強豪（1999年以降は phases で上昇）
    stats:{ hp:92, sta:82, dur:90, pow:94, spd:58, stand:90, throw:70, ground:62, cha:72, brain:62 } },
  { name:'マーク・ケーア', guest:null, pools:['bride', 'ufs'], from:{ y:1997, m:7 }, to:{ y:2004, m:12 }, // レスリング。最強格（全盛期）
    stats:{ hp:90, sta:78, dur:88, pow:97, spd:62, stand:80, throw:92, ground:84, cha:60, brain:58 } },
  { name:'ゲーリー・グッドリッチ', guest:null, pools:['bride', 'heroz'], from:{ y:1997, m:10 }, to:{ y:2007, m:12 }, // アームレスリング／ボクシング。中堅（番人枠）
    stats:{ hp:88, sta:76, dur:88, pow:94, spd:64, stand:90, throw:56, ground:46, cha:76, brain:50 } },
  { name:'タンク・アポット', guest:null, pools:['ufs'], from:{ y:1997, m:12 }, to:{ y:2003, m:12 }, // ピットファイティング。中堅（パワー特化・スタミナなし）
    stats:{ hp:88, sta:62, dur:88, pow:97, spd:58, stand:94, throw:60, ground:44, cha:80, brain:46 } }
];
