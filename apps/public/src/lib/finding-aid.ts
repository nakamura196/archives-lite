// Printable finding aid: one page per collection (or several parts for a very large one).
// /collections/<id>/finding-aid/ is the whole collection when it has at most FA_MAX records,
// otherwise an index of parts /collections/<id>/finding-aid/part/<n>/, each FA_MAX records of tree order.
// PUBLIC_FINDING_AID=off turns the pages off (they add one file per collection plus parts).
import type { ArchivalRecord } from "@archives-lite/core";
import { roots, subtree } from "./data.ts";

export const findingAidOn = (process.env.PUBLIC_FINDING_AID ?? "on") !== "off";
/** Records per page. 1,500 entries is about 1 MB of HTML (3 pages of A4 per 25 entries, so roughly 100 printed pages). */
export const FA_MAX = Number(process.env.PUBLIC_FINDING_AID_MAX ?? 1500);

export const findingAidPath = (rootId: number, part?: number) =>
  part ? `/collections/${rootId}/finding-aid/part/${part}/` : `/collections/${rootId}/finding-aid/`;

export interface FaPlan { root: ArchivalRecord; all: ArchivalRecord[]; parts: ArchivalRecord[][] }
/** The plan for one collection: all its records in tree order, split into parts when over FA_MAX. */
export function plan(root: ArchivalRecord): FaPlan {
  const all = subtree(root.id);
  const parts: ArchivalRecord[][] = [];
  if (all.length > FA_MAX) for (let i = 0; i < all.length; i += FA_MAX) parts.push(all.slice(i, i + FA_MAX));
  return { root, all, parts };
}
export const plans = findingAidOn ? roots.map(plan) : [];
export const planOf = new Map(plans.map((p) => [p.root.id, p]));
