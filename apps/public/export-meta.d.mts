export const exportPath: string;
export const exportDir: string;
export function readExportMeta(): {
  site?: {
    name?: string;
    agency?: string;
    language?: "ja" | "en";
    base?: string;
    url?: string;
    theme?: "ldas" | "aspace";
    roleLabels?: Record<string, { en: string; ja: string }>;
    searchVariants?: string;
    hero?: { file: string; credit: string; creditUrl?: string };
  };
  download?: Record<string, string>;
  fileKeys?: string[];
};
