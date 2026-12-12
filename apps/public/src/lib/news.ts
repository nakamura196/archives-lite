// The site's news, read once per build. Empty without a news file or without items: then no page, menu entry or top-page list is made.
import { readFileSync } from "node:fs";
import { newsFile } from "../components/AboutFile.ts";
import { parseNews, type NewsItem } from "./news-file.ts";

const path = newsFile();
export const news: NewsItem[] = path ? parseNews(readFileSync(path, "utf8"), path) : [];
/** How many of them the top page lists. */
export const TOP_NEWS = 3;
