// Container inventory of a collection: its records listed by container ("Box 3, Folder 12"), in natural
// numeric order (Box 2 before Box 10). One page per collection that has at least one container:
// /collections/<id>/containers/. A record with several containers is listed under each of them.
import { containerList, type ArchivalRecord } from "@archives-lite/core";
import { roots, subtree } from "./data.ts";
import { lang } from "./site.ts";

export interface ContainerGroup { name: string; records: ArchivalRecord[] }

const collator = new Intl.Collator(lang === "ja" ? "ja" : "en", { numeric: true, sensitivity: "base" });

export const containersPath = (rootId: number) => `/collections/${rootId}/containers/`;

/** The records of a subtree grouped by container text, containers in natural order, records in tree order. */
export function inventory(records: ArchivalRecord[]): ContainerGroup[] {
  const groups = new Map<string, ArchivalRecord[]>();
  for (const r of records) for (const c of containerList(r.container)) groups.set(c, [...(groups.get(c) ?? []), r]);
  return [...groups].sort(([a], [b]) => collator.compare(a, b)).map(([name, rs]) => ({ name, records: rs }));
}

/** Collections that have containers, with their inventories. */
export const inventories = roots.flatMap((root) => {
  const groups = inventory(subtree(root.id));
  return groups.length ? [{ root, groups }] : [];
});
export const inventoryOf = new Map(inventories.map((i) => [i.root.id, i.groups]));
