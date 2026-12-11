#!/usr/bin/env python3
"""Write scripts/lib/aspace-labels.json: the display names ArchivesSpace shows for its codes.

ArchivesSpace's API returns codes only (extent type `volumes`, `linear_feet`); the names shown on screen and in
its EAD export come from the locale files. The importer (import-aspace.mjs) needs the names, so they are taken here
from the same files, once, and kept in git.

Usage: python3 scripts/lib/make-aspace-labels.py <archivesspace checkout> [<extra ja/en yml> ...]
  e.g. python3 scripts/lib/make-aspace-labels.py <archivesspace checkout> \
       <path>/ja-fixes.yml
Later files override earlier ones (an instance's own values, such as `items`, are only in its plugin's file).
"""
import json, sys, pathlib, yaml

ENUMS = ["extent_extent_type"]
root = pathlib.Path(sys.argv[1])
files = [root / "locales/enums/en.yml", root / "locales/enums/ja.yml"] + [pathlib.Path(p) for p in sys.argv[2:]]
out = {e: {"en": {}, "ja": {}} for e in ENUMS}
for f in files:
    data = yaml.safe_load(f.read_text())
    for lang, tree in data.items():
        if lang not in ("en", "ja"):
            continue
        for e in ENUMS:
            out[e][lang].update((tree.get("enumerations") or {}).get(e) or {})
for e in ENUMS:
    for lang in out[e]:
        out[e][lang] = dict(sorted(out[e][lang].items()))
dest = pathlib.Path(__file__).with_name("aspace-labels.json")
dest.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
print(dest, {e: {l: len(v) for l, v in out[e].items()} for e in ENUMS})
