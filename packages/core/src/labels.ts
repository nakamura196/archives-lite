// Display labels. English is the source; Japanese is the localisation.
// ISAD(G) element numbers are kept so that cataloguers can map fields to the standard.

export type Lang = "en" | "ja";

type Dict = Record<string, { en: string; ja: string }>;

export const FIELD_LABELS: Dict = {
  level: { en: "Level of description (3.1.4)", ja: "記述レベル（3.1.4）" },
  identifier: { en: "Reference code (3.1.1)", ja: "参照コード（3.1.1）" },
  title: { en: "Title (3.1.2)", ja: "タイトル（3.1.2）" },
  date_expression: { en: "Date(s) (3.1.3)", ja: "年代（3.1.3）" },
  date_begin: { en: "Date, begin (ISO 8601)", ja: "年代の始まり（ISO 8601）" },
  date_end: { en: "Date, end (ISO 8601)", ja: "年代の終わり（ISO 8601）" },
  extent: { en: "Extent and medium (3.1.5)", ja: "数量と媒体（3.1.5）" },
  creator_note: { en: "Name of creator(s), as written (3.2.1)", ja: "作成者（記載どおり、3.2.1）" },
  scope_content: { en: "Scope and content (3.3.1)", ja: "範囲と内容（3.3.1）" },
  arrangement: { en: "System of arrangement (3.3.4)", ja: "編成（3.3.4）" },
  access_conditions: { en: "Conditions governing access (3.4.1)", ja: "利用条件（3.4.1）" },
  reproduction_conditions: { en: "Conditions governing reproduction (3.4.2)", ja: "複製条件（3.4.2）" },
  custodial_history: { en: "Archival history (3.2.3)", ja: "伝来（3.2.3）" },
  notes: { en: "Note (3.6.1)", ja: "注記（3.6.1）" },
  admin_history: { en: "Administrative / biographical history (3.2.2)", ja: "組織歴・履歴（3.2.2）" },
  acquisition_source: { en: "Immediate source of acquisition or transfer (3.2.4)", ja: "受入れの直接の出所（3.2.4）" },
  appraisal: { en: "Appraisal, destruction and scheduling information (3.3.2)", ja: "評価選別、廃棄、保存期間（3.3.2）" },
  accruals: { en: "Accruals (3.3.3)", ja: "追加受入（3.3.3）" },
  language: { en: "Language of material (3.4.3)", ja: "資料の言語（3.4.3）" },
  language_note: { en: "Language / scripts of material (3.4.3)", ja: "資料の言語・文字（3.4.3）" },
  physical_characteristics: { en: "Physical characteristics and technical requirements (3.4.4)", ja: "物理的特徴と技術的要件（3.4.4）" },
  finding_aids: { en: "Finding aids (3.4.5)", ja: "検索手段（3.4.5）" },
  originals_location: { en: "Existence and location of originals (3.5.1)", ja: "原本の存在と所在（3.5.1）" },
  copies_location: { en: "Existence and location of copies (3.5.2)", ja: "複製の存在と所在（3.5.2）" },
  related_materials: { en: "Related units of description (3.5.3)", ja: "関連する記述単位（3.5.3）" },
  publication_note: { en: "Publication note (3.5.4)", ja: "出版物注記（3.5.4）" },
  archivist_note: { en: "Archivist's note (3.7.1)", ja: "アーキビストの注記（3.7.1）" },
  rules_conventions: { en: "Rules or conventions (3.7.2)", ja: "規則または慣行（3.7.2）" },
  description_dates: { en: "Date(s) of descriptions (3.7.3)", ja: "記述の日付（3.7.3）" },
  abstract: { en: "Abstract", ja: "要旨" },
  dimensions: { en: "Dimensions", ja: "寸法" },
  physical_facet: { en: "Physical facet", ja: "材質・技法" },
  material_specifics: { en: "Material specific details", ja: "資料種別ごとの記述" },
  legal_status: { en: "Legal status", ja: "法的地位" },
  preferred_citation: { en: "Preferred citation", ja: "推奨される引用形式" },
  separated_material: { en: "Separated material", ja: "分離された資料" },
  file_plan: { en: "File plan", ja: "ファイル編成表" },
  bibliography: { en: "Bibliography", ja: "参考文献" },
  index: { en: "Index", ja: "索引" },
  container: { en: "Container", ja: "容器" },
  container_barcode: { en: "Container barcode", ja: "容器のバーコード" },
  location: { en: "Location", ja: "保管場所" },
  place: { en: "Place", ja: "場所" },
  latitude: { en: "Latitude", ja: "緯度" },
  longitude: { en: "Longitude", ja: "経度" },
  published: { en: "Published", ja: "公開" },
};

export const LEVEL_LABELS: Dict = {
  fonds: { en: "Fonds", ja: "フォンド" },
  collection: { en: "Collection", ja: "コレクション" },
  subfonds: { en: "Sub-fonds", ja: "サブフォンド" },
  series: { en: "Series", ja: "シリーズ" },
  subseries: { en: "Sub-series", ja: "サブシリーズ" },
  file: { en: "File", ja: "ファイル" },
  item: { en: "Item", ja: "アイテム" },
};

export const AGENT_KIND_LABELS: Dict = {
  person: { en: "Person", ja: "人物" },
  corporate: { en: "Corporate body", ja: "団体" },
  family: { en: "Family", ja: "家" },
};

export const AGENT_ROLE_LABELS: Dict = {
  creator: { en: "Creator", ja: "作成者" },
  subject: { en: "Subject", ja: "主題" },
  source: { en: "Source", ja: "出所" },
};

export function label(dict: Dict, key: string, lang: Lang): string {
  return dict[key]?.[lang] ?? key;
}
