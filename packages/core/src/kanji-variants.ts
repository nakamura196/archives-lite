// Old/new kanji folding (kyujitai -> shinjitai) for search.
//
// Why: records and queries use both spellings (國 / 国), and a user cannot know which one a
// record uses. Both the build-time index and the browser query fold every character through this
// table, so 国 finds 國 and the reverse. Nothing stored is rewritten; only the search keys are.
//
// The browser gets the table from /search-index/meta.json (field "fold"), generated from here,
// so there is a single source of truth.
//
// Provenance (copied from archivebase, libs/kanji-variants, 2026-12-10):
// 1. JOYO_OLD_FORMS: Unihan kJapaneseOldVariant (Unicode 18.0.0), the old forms printed in
//    parentheses in the Joyo kanji table (364), minus the 62 CJK compatibility ideographs
//    (e.g. U+FA4C), which NFKC in norm() already folds. 302 pairs. The 3 old forms of 弁
//    (辨 瓣 辯) are many-to-one, which is fine for folding.
// 2. OBSERVED_FORMS: glyph variants that the Joyo table does not list but that have separate
//    code points and were measured in OCR of a newspaper corpus (敎/教, 淸/清, 靑/青 ...).
//    姬 and 娛 were not observed but are the same kind of difference, so they are included.
//
// Deliberately NOT included: edge/island-type variants in general (邉/辺, 嶋/島; the 辺 pair
// 邊/辺 itself is in the Joyo list and is kept), jinmeiyo variants (冨, 峯), 巖 (old form of
// the jinmeiyo 巌, not of Joyo 岩), and 窗 (a variant of 窓, not a glyph-shape difference).
// They have many candidates and disputed pairs, so they would add false hits.
//
// Checked: no pair has a "new" side that is itself an old form (no chains), and no old form
// appears twice, so a single pass of the map gives the final form.

/** Old form -> new form, one entry = two characters "oldnew". 302 pairs. */
const JOYO_OLD_FORMS = `
萬万 與与 兩両 竝並 乘乗 亂乱 龜亀 豫予 爭争 亞亜 佛仏 假仮 會会 傳伝 體体 餘余
倂併 價価 儉倹 僞偽 兒児 黨党 圓円 寫写 處処 劍剣 劑剤 剩剰 勵励 勞労 效効 敕勅
勸勧 勳勲 區区 醫医 單単 卽即 嚴厳 參参 雙双 收収 敍叙 臺台 號号 營営 囑嘱 團団
圍囲 圖図 國国 圈圏 壓圧 墮堕 壘塁 鹽塩 增増 壞壊 壤壌 壯壮 聲声 壹壱 賣売 變変
奧奥 奬奨 孃嬢 學学 寶宝 實実 寬寛 寢寝 對対 壽寿 專専 將将 盡尽 屆届 屬属 嶽岳
峽峡 巢巣 卷巻 帶帯 歸帰 廳庁 廣広 廢廃 瓣弁 辨弁 辯弁 貳弐 彌弥 彈弾 當当 徑径
從従 德徳 徵徴 應応 戀恋 恆恒 惠恵 惱悩 惡悪 慘惨 愼慎 懷懐 戰戦 戲戯 戾戻 拂払
拔抜 擇択 擔担 拜拝 據拠 擴拡 擧挙 挾挟 插挿 搜捜 揭掲 搖揺 攝摂 擊撃 數数 齊斉
齋斎 斷断 舊旧 晝昼 晚晩 曉暁 曆暦 曾曽 條条 來来 樞枢 榮栄 櫻桜 棧桟 檢検 樓楼
樂楽 槪概 樣様 權権 橫横 缺欠 歐欧 歡歓 步歩 齒歯 歷歴 殘残 毆殴 殼殻 每毎 氣気
澤沢 淨浄 淺浅 濱浜 淚涙 渴渇 濟済 涉渉 澁渋 溪渓 溫温 灣湾 濕湿 滿満 瀧滝 滯滞
潛潜 瀨瀬 燈灯 爐炉 點点 爲為 燒焼 犧犠 狀状 獨独 狹狭 獵猟 獻献 獸獣 甁瓶 畫画
疊畳 瘦痩 癡痴 發発 盜盗 縣県 眞真 硏研 碎砕 禮礼 禪禅 祕秘 稱称 稻稲 穗穂 穩穏
竊窃 龍竜 粹粋 肅粛 絲糸 經経 繪絵 繼継 續続 總総 綠緑 緖緒 緣縁 繩縄 縱縦 纖繊
罐缶 飜翻 聽聴 膽胆 腦脳 臟臓 艷艶 藝芸 莖茎 莊荘 藏蔵 薰薫 藥薬 虛虚 蟲虫 蠶蚕
螢蛍 蠻蛮 衞衛 裝装 襃褒 霸覇 覺覚 覽覧 觀観 觸触 譯訳 證証 譽誉 讀読 謠謡 讓譲
豐豊 贊賛 踐践 轉転 輕軽 辭辞 邊辺 遞逓 遲遅 郞郎 鄕郷 醉酔 釀醸 釋釈 鐵鉄 鑛鉱
錢銭 鑄鋳 鍊錬 錄録 鎭鎮 關関 鬭闘 陷陥 險険 隨随 隱隠 雜雑 靈霊 靜静 賴頼 顯顕
餠餅 驛駅 驅駆 騷騒 驗験 髓髄 髮髪 鷄鶏 麥麦 麵麺 黃黄 黑黒 默黙 齡齢
`;

/** Observed glyph variants, old -> new, one entry = "oldnew". 18 pairs. */
const OBSERVED_FORMS = `
敎教 淸清 顏顔 靑青 强強 舍舎 鬪闘 飮飲 戶戸 沒没 旣既 冐冒 聰聡 吳呉 隸隷 舖舗
姬姫 娛娯
`;

const parse = (t: string): Array<[string, string]> =>
  t.split(/\s+/).filter(Boolean).map((p) => Array.from(p) as [string, string]);

/** Old form -> new form. */
export const KANJI_VARIANTS: ReadonlyMap<string, string> = new Map([
  ...parse(JOYO_OLD_FORMS),
  ...parse(OBSERVED_FORMS),
]);

/** The table as one string, "oldnew" repeated; what the browser downloads. */
export const KANJI_FOLD_TABLE: string = [...KANJI_VARIANTS].map(([o, n]) => o + n).join("");

/** Build a fold function from a table string (used by the build and by tests of the browser side). */
export function makeFolder(table: string): (s: string) => string {
  const c = Array.from(table);
  const m = new Map<string, string>();
  for (let i = 0; i + 1 < c.length; i += 2) m.set(c[i], c[i + 1]);
  return (s) => {
    let out = "";
    for (const ch of s) out += m.get(ch) ?? ch;
    return out;
  };
}

/** Replace every old form in s by its new form. Apply after NFKC. */
export const foldKanji: (s: string) => string = makeFolder(KANJI_FOLD_TABLE);
