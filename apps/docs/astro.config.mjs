import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { PRODUCT_NAME } from "./src/site.config.ts";
import { productName } from "./src/plugins/product-name.mjs";

// For GitHub Pages at <owner>.github.io/<repo>/ set DOCS_SITE=https://<owner>.github.io and DOCS_BASE=/<repo>.
const site = process.env.DOCS_SITE || "https://example.invalid";
const base = process.env.DOCS_BASE || "/";

export default defineConfig({
  site,
  base,
  markdown: { remarkPlugins: [productName] },
  integrations: [
    starlight({
      title: PRODUCT_NAME,
      description: "Documentation for a static archival-description site built from a CSV file.",
      favicon: "/favicon.svg",
      components: { Hero: "./src/components/Hero.astro" },
      customCss: ["./src/styles/landing.css"],
      defaultLocale: "root",
      locales: {
        root: { label: "English", lang: "en" },
        ja: { label: "日本語", lang: "ja" },
      },
      sidebar: [
        { label: "Getting started", translations: { ja: "はじめに" }, slug: "getting-started" },
        {
          label: "Preparing your data",
          translations: { ja: "データの準備" },
          items: [
            { label: "CSV columns", translations: { ja: "CSV の列" }, slug: "data/columns" },
            { label: "Excel and character encoding", translations: { ja: "Excel と文字コード" }, slug: "data/excel" },
            { label: "Shelves and the shelf report", translations: { ja: "棚と棚の報告" }, slug: "data/locations" },
            { label: "Images", translations: { ja: "画像" }, slug: "data/images" },
            { label: "Standards crosswalk", translations: { ja: "標準との対応表" }, slug: "data/crosswalk" },
            { label: "Import from EAD and MARC", translations: { ja: "EAD と MARC から取り込む" }, slug: "data/import-xml" },
          ],
        },
        { label: "Search and browsing", translations: { ja: "検索と閲覧" }, slug: "search" },
        { label: "Printable finding aid", translations: { ja: "印刷用の目録" }, slug: "finding-aid" },
        { label: "Harvesting (OAI-PMH)", translations: { ja: "ハーベスト（OAI-PMH）" }, slug: "oai-pmh" },
        { label: "Display and About page", translations: { ja: "表示と About ページ" }, slug: "display" },
        { label: "Site configuration", translations: { ja: "サイトの設定" }, slug: "configuration" },
        {
          label: "Deploying",
          translations: { ja: "公開する" },
          items: [
            { label: "GitHub Pages", slug: "deploy/github-pages" },
            { label: "Cloudflare", slug: "deploy/cloudflare" },
            { label: "Other hosts", translations: { ja: "その他のホスト" }, slug: "deploy/other" },
          ],
        },
        { label: "Editor app", translations: { ja: "編集アプリ" }, slug: "editor" },
        { label: "Importing from ArchivesSpace", translations: { ja: "ArchivesSpace から取り込む" }, slug: "aspace-import" },
        { label: "Comparison with ArchivesSpace", translations: { ja: "ArchivesSpace との比較" }, slug: "comparison" },
        { label: "About", translations: { ja: "このプロジェクトについて" }, slug: "about" },
      ],
    }),
  ],
});
