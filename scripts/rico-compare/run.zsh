#!/usr/bin/env zsh
# Compare /rico/<id>.ttl with rico-converter 3.0.0 on the same records (TODO 4l, docs/notes/rico-mapping.md).
#
# Needs: a running ArchivesSpace with the backend under <api> (local: http://localhost:8090/staff/api),
# docker (rico-converter runs in eclipse-temurin:17-jre; no local Java), python3 with rdflib,
# and apps/public/dist built (npm run build in apps/public).
#
# Usage (password on stdin, never in argv):
#   print -r -- admin | zsh scripts/rico-compare/run.zsh <work dir> <api> <repo> <resource id>:<archives-lite id> ...
#   e.g. ... /tmp/x http://localhost:8090/staff/api 2 1:1 2:9
#
# Set RICO_BASE to your site's /rico/ URL (default https://example.org/rico/).
# Steps: download rico-converter 3.0.0; export EAD 2002 from ArchivesSpace; run the converter on it as exported
# (expected: 0 triples), then on the adapted EAD (adapt_ead.py) with BASE_URI, AUTHOR_URI and LITERAL_LANG set;
# then compare.py per collection. Outputs stay in <work dir>.
set -euo pipefail
here=${0:A:h}
work=${1:A}; api=$2; repo=$3; shift 3
mkdir -p $work/ead-in $work/ead-adapted
cd $work

if [[ ! -d ricoconverter-3.0.0 ]]; then
  gh release download 3.0.0 -R ArchivesNationalesFR/rico-converter -p ricoconverter-3.0.0-release.zip
  unzip -q ricoconverter-3.0.0-release.zip
fi
rico_base=${RICO_BASE:-https://example.org/rico/}
sed -e 's|<xsl:param name="BASE_URI">[^<]*<|<xsl:param name="BASE_URI">'"$rico_base"'<|' \
    -e 's|<xsl:param name="LITERAL_LANG">fr<|<xsl:param name="LITERAL_LANG">ja<|' \
    -e 's|<xsl:param name="AUTHOR_URI">[^<]*<|<xsl:param name="AUTHOR_URI">'"$rico_base"'agent/repository-main<|' \
    ricoconverter-3.0.0/xslt_ead/main.xslt > ricoconverter-3.0.0/xslt_ead/main-al.xslt

read -r pw
session=$(curl -sf -X POST "$api/users/admin/login" --data-urlencode "password=$pw" | python3 -c 'import sys,json;print(json.load(sys.stdin)["session"])')
unset pw
for pair in "$@"; do
  res=${pair%%:*}
  curl -sf -H "X-ArchivesSpace-Session: $session" -o ead-in/r$res.xml \
    "$api/repositories/$repo/resource_descriptions/$res.xml?include_unpublished=false&include_daos=true&numbered_cs=false&ead3=false"
  python3 -I $here/adapt_ead.py ead-in/r$res.xml ead-adapted/r$res.xml
done

conv() {  # <input dir> <output dir> [xslt]
  rm -rf $2
  { print "input=../$1"; print "output=../$2"; print "error=../err-$2"; [[ -n ${3:-} ]] && print "xslt=$3" } > $2.properties
  docker run --rm -v "$PWD":/w -w /w/ricoconverter-3.0.0 eclipse-temurin:17-jre \
    java -Xmx1200M -jar ricoconverter-cli-3.0.0-onejar.jar convert_ead @../$2.properties | grep "files in"
}
conv ead-in out-raw
conv ead-adapted out-al xslt_ead/main-al.xslt
python3 -c 'import rdflib,glob,sys
for f in sorted(glob.glob("out-raw/*.rdf")+glob.glob("out-al/*.rdf")): print(f, len(rdflib.Graph().parse(f, format="xml")), "triples")'

dist=$here/../../apps/public/dist/rico
for pair in "$@"; do
  res=${pair%%:*}; al=${pair##*:}
  python3 $here/compare.py $dist/$al.ttl out-al/r$res.rdf --list > compare-$al.txt
  print "== collection $al (ArchivesSpace resource $res): $work/compare-$al.txt"; head -2 compare-$al.txt
done
