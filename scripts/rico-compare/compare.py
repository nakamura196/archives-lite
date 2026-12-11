#!/usr/bin/env python3
"""Compare archives-lite's RiC-O export with rico-converter 3.0.0's output, triple by triple.

Usage:
  python3 -I compare.py <ours.ttl> <converter.rdf> [--list]

The two exports use different URIs for the same things, so every node is first given a key:
  record resources and their -i1 instantiations  -> by ArchivesSpace URI
      (ours: the "ArchivesSpace: <uri>" note the importer keeps; converter: the unitid type=aspace_uri,
       which it writes as a second rico:identifier on the instantiation)
  digital instantiations -> DIG:<aspace uri> (ours has one per file, the converter one per daogrp)
  agents, agent names, subjects -> by label; the repository -> REPO (its label differs between the two)
  file URLs -> FILE:<file name> (ours point to R2, ArchivesSpace's to its own /dip path)
Literals: rdf:XMLLiteral is reduced to its text; whitespace is normalised.
The two alignment traces themselves (our note, the converter's aspace_uri identifier) are counted
separately as "trace" and left out of the comparison.
"""
import os, re, sys, collections
from urllib.parse import unquote
import rdflib
from rdflib import URIRef, BNode, Literal, RDF, RDFS

RICO = rdflib.Namespace("https://www.ica.org/standards/RiC/ontology#")
DC_FORMAT = URIRef("http://purl.org/dc/elements/1.1/format")
ASPACE = re.compile(r"^/repositories/\d+/(resources|archival_objects)/\d+$")

ours_path, conv_path = sys.argv[1], sys.argv[2]
LIST = "--list" in sys.argv
ours = rdflib.Graph().parse(ours_path, format="turtle")
conv = rdflib.Graph().parse(conv_path, format="xml")


def text(lit):
    if lit.datatype == RDF.XMLLiteral:
        s = re.sub(r"<[^>]+>", " ", str(lit))
    else:
        s = str(lit)
    return re.sub(r"\s+", " ", s).strip()


def label(g, n):
    for o in g.objects(n, RDFS.label):
        return text(o)
    for o in g.objects(n, RICO.textualValue):
        return text(o)
    return None


def keys_ours(g):
    k = {}
    for s, o in g.subject_objects(RICO.generalDescription):
        m = re.match(r"ArchivesSpace: (\S+)", str(o))
        if m and "/recordResource/" in str(s):
            k[s] = "RR:" + m.group(1)
    for s in list(k):
        for i in g.objects(s, RICO.hasOrHadInstantiation):
            k[i] = "I1:" + k[s][3:]
        for i in g.objects(s, RICO.hasOrHadDigitalInstantiation):
            k[i] = "DIG:" + k[s][3:]
    return k


def keys_conv(g):
    k = {}
    for i, o in g.subject_objects(RICO.identifier):
        if ASPACE.match(str(o)) and (i, RICO.isOrWasInstantiationOf, None) in g:
            k[i] = "I1:" + str(o)
            k[g.value(i, RICO.isOrWasInstantiationOf)] = "RR:" + str(o)
    for s in [s for s, v in k.items() if v.startswith("RR:")]:
        for i in g.objects(s, RICO.hasOrHadDigitalInstantiation):
            k[i] = "DIG:" + k[s][3:]
    return k


# Repository labels that differ by design between the two outputs (ours vs the ArchivesSpace repository name);
# set REPO_LABELS="Label A|Label B" to match your data.
REPO_LABELS = set(os.environ.get("REPO_LABELS", "Demo Archives").split("|"))


def node(g, n, k):
    if n in k:
        return k[n]
    if isinstance(n, URIRef):
        u = str(n)
        if u.endswith("/agent/repository-main"):
            return "REPO"
        if "/files/records/" in u or "/dip/" in u:
            return "FILE:" + re.sub(r"^[0-9a-f-]{36}-", "", unquote(u.rsplit("/", 1)[1]))
        if (n, RDF.type, None) not in g or u.startswith("https://www.ica.org/"):
            return u  # vocabulary terms, outside links
    types = {t.split("#")[-1] for t in g.objects(n, RDF.type)}
    lab = label(g, n)
    if types & {"Agent", "Person", "CorporateBody", "Family"}:
        return "REPO" if lab in REPO_LABELS else "AG:" + str(lab)
    if "AgentName" in types:
        return "AN:" + ("REPO" if lab in REPO_LABELS else str(lab))
    if "Concept" in types:
        return "TH:" + str(lab)
    return ("BNODE" if isinstance(n, BNode) else str(n).split("/rico/")[-1]) + (f"[{lab}]" if lab else "")


def canon(g, k):
    out, trace = set(), 0
    for s, p, o in g:
        if p == RICO.generalDescription and str(o).startswith("ArchivesSpace: "):
            trace += 1
            continue
        if p == RICO.identifier and ASPACE.match(str(o)):
            trace += 1
            continue
        if isinstance(o, Literal):
            if o.datatype == RDF.XMLLiteral:
                m = re.search(r'xml:lang="([^"]+)"', str(o))
                ov = f'"{text(o)}"' + (f"@{m.group(1)}" if m else "")
            elif o.datatype:
                ov = f'"{o}"^^{o.datatype.split("#")[-1]}'
            else:
                ov = f'"{text(o)}"' + (f"@{o.language}" if o.language else "")
        else:
            ov = node(g, o, k)
        out.add((node(g, s, k), p.split("#")[-1].split("/")[-1] if p != RDF.type else "a", ov))
    return out, trace


A, ta = canon(ours, keys_ours(ours))
B, tb = canon(conv, keys_conv(conv))
# where the label is the repository, the label text itself differs by design (our repository name vs the AS name)
A = {t for t in A if not (t[0] in ("REPO", "AN:REPO") and t[1] in ("label", "textualValue"))}
B = {t for t in B if not (t[0] in ("REPO", "AN:REPO") and t[1] in ("label", "textualValue"))}
both = A & B
print(f"triples: ours {len(ours)}, converter {len(conv)}; trace ours {ta}, converter {tb}")
print(f"canonical: ours {len(A)}, converter {len(B)}, shared {len(both)}, only ours {len(A - B)}, only converter {len(B - A)}")
by = collections.defaultdict(lambda: [0, 0, 0])
for t in both:
    by[t[1]][0] += 1
for t in A - B:
    by[t[1]][1] += 1
for t in B - A:
    by[t[1]][2] += 1
print(f"\n{'property':42} shared  only-ours  only-converter")
for p, (x, y, z) in sorted(by.items(), key=lambda kv: (-sum(kv[1]), kv[0])):
    print(f"{p:42} {x:6} {y:10} {z:15}")
if LIST:
    print("\n--- only ours")
    for t in sorted(A - B):
        print("  ", *t)
    print("\n--- only converter")
    for t in sorted(B - A):
        print("  ", *t)
