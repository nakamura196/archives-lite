#!/usr/bin/env python3
"""Export records from an ArchivesSpace backend API to JSON Lines (read-only).

Usage:
  op item get "<1Password item>" --fields password --reveal | \
    python3 -I scripts/export-aspace.py --api http://127.0.0.1:18090/staff/api --out scratch/aspace [--repo 2 --repo 3]

The password is read from stdin (never from argv). Writes one file per type:
  repositories.jsonl, resources.jsonl, archival_objects.jsonl, digital_objects.jsonl,
  agents_people.jsonl, agents_corporate_entities.jsonl, agents_families.jsonl, subjects.jsonl
Each line is the record exactly as the API returns it, with "_repo" added for repository-scoped types.
"""
import argparse, json, os, sys, time, urllib.parse, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument("--api", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--user", default="admin")
ap.add_argument("--repo", type=int, action="append")
ap.add_argument("--batch", type=int, default=250)
a = ap.parse_args()

pw = sys.stdin.readline().rstrip("\n")
req = urllib.request.Request(f"{a.api}/users/{a.user}/login", data=urllib.parse.urlencode({"password": pw}).encode())
session = json.load(urllib.request.urlopen(req))["session"]
del pw


def get(path, **params):
    url = f"{a.api}{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params, doseq=True)
    for attempt in range(5):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"X-ArchivesSpace-Session": session}), timeout=120)
            return json.load(r)
        except Exception as e:  # retry transient errors
            if attempt == 4:
                raise
            print(f"retry {path}: {e}", file=sys.stderr)
            time.sleep(2 * (attempt + 1))


def dump(name, path, extra=None):
    ids = get(path, all_ids="true")
    fn = os.path.join(a.out, f"{name}.jsonl")
    mode = "a" if extra else "w"
    with open(fn, mode, encoding="utf-8") as f:
        for i in range(0, len(ids), a.batch):
            for rec in get(path, **{"id_set[]": ids[i : i + a.batch]}):
                if extra:
                    rec.update(extra)
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(f"{name} {min(i + a.batch, len(ids))}/{len(ids)}", file=sys.stderr, flush=True)
    return len(ids)


os.makedirs(a.out, exist_ok=True)
repos = get("/repositories")
with open(os.path.join(a.out, "repositories.jsonl"), "w", encoding="utf-8") as f:
    for r in repos:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")
wanted = a.repo or [int(r["uri"].rsplit("/", 1)[1]) for r in repos]

for t in ("resources", "archival_objects", "digital_objects", "accessions"):
    open(os.path.join(a.out, f"{t}.jsonl"), "w").close()
    for rid in wanted:
        dump(t, f"/repositories/{rid}/{t}", {"_repo": rid})
for t in ("people", "corporate_entities", "families"):
    dump(f"agents_{t}", f"/agents/{t}")
dump("subjects", "/subjects")
print("done", file=sys.stderr)
