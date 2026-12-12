// Container inventory of a collection: its records listed by container ("Box 3, Folder 12"), in natural
// numeric order (Box 2 before Box 10). One page per collection that has at least one container:
// /collections/<id>/containers/. A record with several containers is listed under each of them.
import { containerList, entryLocation, shelfKey, type ArchivalRecord } from "@archives-lite/core";
import { roots, shelfLabels, subtree } from "./data.ts";
import { lang } from "./site.ts";

/** `locations`: where the records say this container is (label, else code); empty unless site.yml has publish_locations. */
export interface ContainerGroup { name: string; records: ArchivalRecord[]; locations: string[] }

const collator = new Intl.Collator(lang === "ja" ? "ja" : "en", { numeric: true, sensitivity: "base" });

export const containersPath = (rootId: number) => `/collections/${rootId}/containers/`;

/** The records of a subtree grouped by container text, containers in natural order, records in tree order. */
export function inventory(records: ArchivalRecord[]): ContainerGroup[] {
  const groups = new Map<string, ArchivalRecord[]>();
  const where = new Map<string, Set<string>>();
  for (const r of records) {
    const list = containerList(r.container);
    list.forEach((c, i) => {
      groups.set(c, [...(groups.get(c) ?? []), r]);
      const code = entryLocation(r.location, list.length, i);
      if (code) where.set(c, (where.get(c) ?? new Set()).add(shelfLabels.get(shelfKey(code)) ?? code));
    });
  }
  return [...groups].sort(([a], [b]) => collator.compare(a, b)).map(([name, rs]) => ({ name, records: rs, locations: [...(where.get(name) ?? [])] }));
}

/** Collections that have containers, with their inventories. */
export const inventories = roots.flatMap((root) => {
  const groups = inventory(subtree(root.id));
  return groups.length ? [{ root, groups }] : [];
});
export const inventoryOf = new Map(inventories.map((i) => [i.root.id, i.groups]));
