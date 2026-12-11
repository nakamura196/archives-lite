import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Page, TreeNode } from "@archives-lite/core";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { api } from "../api.ts";
import { lang, t } from "../i18n.ts";

type Node = TreeNode & { child_count: number };

/** Children are loaded this many at a time; "Show more" / "Show earlier" fetch the next slice. */
const TREE_PAGE = 100;

/**
 * Lazy tree: loads children on expand, a page at a time. Nodes on the path to `currentId` start expanded,
 * and the page that holds the next node on the path is loaded first (so a record deep in a long list still shows).
 */
export function Tree({ rootId, currentId, openIds, version }: { rootId: number; currentId: number; openIds: number[]; version: number }) {
  const [root, setRoot] = useState<Node | null>(null);
  useEffect(() => {
    api.get<Node>(`/api/records/${rootId}/node`).then(setRoot, () => setRoot(null));
  }, [rootId, version]);
  if (!root) return null;
  return (
    <ul className="tree">
      <Branch node={root} currentId={currentId} openIds={openIds} version={version} />
    </ul>
  );
}

function Branch({ node, currentId, openIds, version }: { node: Node; currentId: number; openIds: number[]; version: number }) {
  const onPath = openIds.includes(node.id);
  const [open, setOpen] = useState(onPath);
  const [kids, setKids] = useState<Node[] | null>(null);
  const [start, setStart] = useState(0);
  const [total, setTotal] = useState(0);
  // The child of this node that lies on the path to the current record, if any.
  const nextOnPath = onPath ? openIds[openIds.indexOf(node.id) + 1] : undefined;
  useEffect(() => {
    if (onPath) setOpen(true);
  }, [onPath]);
  // What the loaded slice was fetched for; moving to a sibling that is already loaded does not refetch.
  const loadedFor = useRef("");
  useEffect(() => {
    if (!open || node.child_count === 0) return;
    const key = `${node.id}:${version}`;
    if (loadedFor.current === key && (!nextOnPath || kids?.some((k) => k.id === nextOnPath))) return;
    loadedFor.current = key;
    const around = nextOnPath ? `&around=${nextOnPath}` : "";
    api.get<Page<Node>>(`/api/records/${node.id}/children?limit=${TREE_PAGE}${around}`).then((p) => {
      setKids(p.items);
      setStart(p.offset);
      setTotal(p.total);
    });
  }, [open, node.id, node.child_count, version, nextOnPath]);
  const loadEarlier = async () => {
    const offset = Math.max(0, start - TREE_PAGE);
    const p = await api.get<Page<Node>>(`/api/records/${node.id}/children?limit=${start - offset}&offset=${offset}`);
    setKids([...p.items, ...(kids ?? [])]);
    setStart(offset);
    setTotal(p.total);
  };
  const loadMore = async () => {
    const p = await api.get<Page<Node>>(`/api/records/${node.id}/children?limit=${TREE_PAGE}&offset=${start + (kids?.length ?? 0)}`);
    setKids([...(kids ?? []), ...p.items]);
    setTotal(p.total);
  };
  const end = start + (kids?.length ?? 0);
  return (
    <li>
      <span className={node.id === currentId ? "current" : ""}>
        {node.child_count > 0 ? (
          <button className="toggle" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "▾" : "▸"}</button>
        ) : (
          <span className="toggle" />
        )}
        <Link to={`/records/${node.id}`}>
          <small className="lv">{label(LEVEL_LABELS, node.level, lang)}</small> {node.title}
        </Link>
        {!node.published && <small className="unpub"> {t("unpublished")}</small>}
      </span>
      {open && kids && (
        <ul>
          {start > 0 && (
            <li className="more">
              <button type="button" className="link-btn" onClick={loadEarlier}>↑ {t("showEarlier")} ({start.toLocaleString()})</button>
            </li>
          )}
          {kids.map((k) => (
            <Branch key={k.id} node={k} currentId={currentId} openIds={openIds} version={version} />
          ))}
          {end < total && (
            <li className="more">
              <button type="button" className="link-btn" onClick={loadMore}>↓ {t("showMore")} ({(total - end).toLocaleString()})</button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
