# RiC-O export: mapping (TODO 4l)

## 2026-12-10: first mapping table, before code

Why this matters (research): neither ArchivesSpace nor AtoM core exports RiC-O, and the reference converter
(ArchivesNationalesFR/rico-converter 3.0.0, RiC-O 1.1) reads EAD 2002 / EAC-CPF only, not the EAD3 that archives-lite
writes (the comparison log (not published), 2026-12-10). A RiC-O export written straight from a small system's own data model, with every
term tested against the official ontology file, is the part of archives-lite with research novelty (the user, 2026-12-10).

Claim candidate: a lightweight catalogue can publish RiC-O 1.1 directly from its database, following the reference
converter's mapping, without going through EAD 2002. Evidence: this table, then the term test and a comparison with
rico-converter's output on the same records (not done yet).

Sources read (clones in a local scratch folder, not kept):
- rico-converter tag 3.0.0 (7da6bbb), `ricoconverter-convert/src/main/resources/xslt_ead/ead2rico.xslt`,
  `ead2rico-uris.xslt`, `xslt_eac/eac2rico.xslt`. The spreadsheet `docs/EAD_to_RiC-O_1.1_documentation.xlsx` was not
  opened (no openpyxl); the XSLT was read instead.
- ICA-EGAD/RiC-O tag v1.1, `ontology/current-version/RiC-O_1-1.rdf`. Every `rico:` term below was found there as an
  `rdf:about`. Not in 1.1 (so not used): `hasProvenance`, `existenceDates`, `dateRangeLabel`.

### Records (table `records`)

| archives-lite | EAD 2002 element | rico-converter 3.0.0 output | Note |
|---|---|---|---|
| a record | `archdesc` / `c` | `rico:RecordResource` at `recordResource/<id>`, plus one `rico:Instantiation` at `instantiation/<id>-i1` linked by `hasOrHadInstantiation` / `isOrWasInstantiationOf` | every description gets an instantiation |
| level fonds | `@level` | `rdf:type rico:RecordSet` + `hasRecordSetType` recordSetTypes#Fonds | |
| level subfonds | | `rico:RecordSet`, no set type | |
| level series, subseries | | `rico:RecordSet` + #Series | |
| level file | | `rico:RecordSet` + #File | |
| level item | | `rico:Record` | |
| parent_id (parent is a RecordSet) | nesting of `c` | `isDirectlyIncludedIn` / `directlyIncludes` | |
| parent_id (parent is an item) | | `isOrWasConstituentOf` / `hasOrHadConstituent` | rare here |
| position (siblings) | order of `c` | `directlyFollowsInSequence` / `directlyPrecedesInSequence` | |
| title | `unittitle` | `rico:title` and `rdfs:label`, with `xml:lang` | on the resource and the instantiation |
| identifier | `unitid` | `rico:identifier` **on the Instantiation only** | rico-converter treats the reference code as the instantiation's; see choice C1 |
| date_expression | `unitdate` text | `rico:date` with `xml:lang` | |
| date_begin, date_end | `unitdate/@normal` | `rico:beginningDate`, `rico:endDate` (typed); `rico:date` typed when both are equal | datatype by form (YYYY, YYYY-MM, YYYY-MM-DD) |
| extent | `physdesc/extent` | `rico:instantiationExtent` on the Instantiation | |
| creator_note | `origination` text | part of `rico:history` (heading "Origine") | |
| scope_content | `scopecontent` | `rico:scopeAndContent` | |
| arrangement | `arrangement` | `rico:structure` | |
| access_conditions | `accessrestrict` | `rico:conditionsOfAccess` | resource and instantiation |
| reproduction_conditions | `userestrict` | `rico:conditionsOfUse` | resource and instantiation |
| custodial_history | `custodhist` | `rico:history` on the Instantiation | |
| notes | `odd` | **not mapped** by rico-converter | choice C2 |
| repository | `repository` | `rico:hasOrHadHolder` an Agent | choice C3 |
| (whole finding aid) | `eadheader` | a `rico:Record` at `record/<faId>`, `describesOrDescribed` | choice C4 |

### Agents and subjects

| archives-lite | rico-converter 3.0.0 output | Note |
|---|---|---|
| agent kind person / corporate / family | `rico:Person` / `rico:CorporateBody` / `rico:Family` (with `rico:Agent`) | |
| agent name | `rico:hasOrHadAgentName` → `rico:AgentName` with `rico:textualValue`; `rdfs:label` | |
| agent authority_uri | EAC: `owl:sameAs` (ISNI, Wikidata) | |
| agent description | EAC `biogHist`: `rico:history` | |
| agent dates (free text) | EAC `existDates`: `rico:beginningDate` / `rico:endDate` from normalised dates | ours are free text; choice C5 |
| role creator | `origination/*name` → `rico:hasOrganicProvenance` (not `hasCreator`) | |
| role subject | `controlaccess/*name` → `rico:hasOrHadSubject` | |
| role source | no equivalent | choice C6 |
| subject with authority_uri | `controlaccess/subject[@authfilenumber]` → `rico:hasOrHadSubject` → `thing/<source>-<id>` | |
| subject without authority_uri | not mapped (only `@authfilenumber` subjects are) | choice C7 |

### Digital objects (table `digital_objects`)

| archives-lite | rico-converter 3.0.0 output | Note |
|---|---|---|
| each published file | `daogrp` → a second `rico:Instantiation` at `instantiation/<id>-i<n+2>`, `hasOrHadDigitalInstantiation`, `isOrWasDerivedFromInstantiation` the `-i1` | |
| url / R2 file | `rdfs:seeAlso` the file URL | |
| mime | `dc:format` | rico-converter writes image/jpeg fixed |
| title | (daodesc) `rico:generalDescription` | |
| IIIF manifest of the record | none | choice C8 |

### Our own choices (to decide with the user)

- C1 identifier: follow rico-converter (Instantiation only), or also put `rico:identifier` on the RecordResource.
  Proposal: both, because the public pages and search treat it as the record's reference code.
- C2 notes: `rico:generalDescription` (the closest general property).
- C3 repository: one `rico:CorporateBody` per repository at `agent/repository-<code>`, `hasOrHadHolder` on the root
  record and its instantiation.
- C4 finding aid record: leave out at first (there is no separate finding aid object in archives-lite).
- C5 agent dates: `rico:date` with `xml:lang` (text only), no typed dates.
- C6 role source: proposal `rico:hasOrHadOwner` on the Instantiation (a former owner). Not certain; needs the user.
- C7 subjects without authority: still a `rico:Concept` at `thing/<id>` with `rdfs:label`, so that no subject is lost.
- C8 IIIF: `rdfs:seeAlso` from the digital instantiation (or the record) to `/iiif/3/<id>/manifest.json`.
- URIs: base = the public site (`https://example.org/rico/`), paths as rico-converter
  (`recordResource/<id>`, `instantiation/<id>-i1`, `agent/<id>`, `thing/<id>`), ids = archives-lite ids.
- Language: `xml:lang="ja"` on literals (the data are Japanese).
- Output: Turtle (or RDF/XML as rico-converter), one file per collection in the static build. Only published records.

Next: the user reviews C1–C8; then a test that loads RiC-O_1-1.rdf and checks every term the exporter writes.

## 2026-12-10: choices decided with the user

Measured first, for C6: role counts in the local D1 (a 33k-record ArchivesSpace test set): creator 27,318, subject 721, source 295.
The source agents are donors of personal papers (20 links) and transferring offices
(15 links). So "source" is the immediate source of acquisition, not always an owner.

- C1: `rico:identifier` on both the RecordResource and the Instantiation (deviation from rico-converter;
  the reference code identifies the description in our pages and search).
- C2: notes → `rico:generalDescription`.
- C3: one `rico:CorporateBody` per repository at `agent/repository-<code>`, `rico:hasOrHadHolder`.
- C4: no finding-aid `rico:Record` for now.
- C5: agent dates as `rico:date` text with `xml:lang`.
- C6: role source → `rico:hasOrHadHolder` on the RecordResource (changed from `hasOrHadOwner`, which does not
  fit transferring offices). Limit: a former holder and the current repository (C3) use the same property;
  telling them apart would need the n-ary `rico:RecordResourceHoldingRelation` with dates. Not done for now.
- C7: subjects without an authority URI → `rico:Concept` at `thing/<id>` with `rdfs:label`.
- C8: `rdfs:seeAlso` from the digital Instantiation to `/iiif/3/<id>/manifest.json`.

Claim candidate: three deviations from the reference converter (C1, C6, C7) are forced by data that EAD 2002
round-tripping would lose or flatten; each is backed by counts in the 33k-record test set (above).

## 2026-12-10: exporter and term test

- `packages/core/src/rico.ts` (`toRicoTurtle`, a pure function like `toEad3`) and the static route
  `apps/public/src/pages/rico/[id].ttl.ts`: one Turtle file per published collection at `/rico/<id>.ttl`,
  linked next to the EAD3 download on record pages.
- Term test `packages/core/test/rico.test.ts`: the fixture `test/fixtures/rico-1.1-terms.txt` lists the 662 terms
  declared in RiC-O_1-1.rdf (v1.1 = 49db95e; 107 classes, 480 object properties, 75 datatype properties).
  The test checks that every `rico:` term in the output is declared, that classes follow `a`, datatype properties
  take literals and object properties take IRIs. 35 terms are used; all were found.
- Checked against rico-converter's `daogrp` template while writing it; corrected two links of mine: a file is
  `hasOrHadDigitalInstantiation` / `isOrWasDigitalInstantiationOf` of the RecordResource, and `-i1`
  `hasOrHadDerivedInstantiation` the file (not `hasOrHadInstantiation`). Dates follow the converter's
  `dateWithDatatype` by form: `xsd:gYear`, `xsd:gYearMonth`, `xsd:date`.

Measured (Astro build, then rdflib 7.5.0 parsing every file):
- Small sample: 2 files, 228 + 154 triples, both parse.
- 33k-record test set: 700 files, 665,099 triples, 0 parse errors; the whole build (7,248 pages) took about 10 s.
  The largest collection (3013: 17,986 items) gave 352,193 triples.
- File size: with absolute IRIs, 3013.ttl was 27 MB, over the Workers Assets limit of 25 MiB per file
  (its EAD3 is 9.0 MB). Writing own IRIs relative to `@base` brought it to 21.3 MB; all files 39 MB.
  The margin is about 20 %; a larger collection would need splitting.

Not done / limits:
- Every literal is tagged `@ja`, but some imported text is English (an extent "2 volumes"). The data have no
  language per field.
- The `/rico/recordResource/<id>` URIs do not resolve to anything yet (only the per-collection files exist).
- C6 is visible in the output: record 1 has two `hasOrHadHolder` (the source agent and the repository).
- The comparison with rico-converter's own output on the same records (EAD 2002 from the local ArchivesSpace)
  is still to do; it is the evidence for the claim candidate above.

## 2026-12-10: comparison with rico-converter 3.0.0 on the same small-sample records

Setup: local ArchivesSpace 4.2.1 (localhost:8090), repository 2, resources 1 (PH-001) and 2 (DOC-001), which are
archives-lite collections 1 and 9. EAD 2002 from `resource_descriptions/<id>.xml` (published only, with DAOs).
rico-converter 3.0.0 release jar, run in `eclipse-temurin:17-jre` (no local Java). Ours: `apps/public/dist/rico/{1,9}.ttl`.
Script: `scripts/rico-compare/run.zsh` (export → convert → compare; reran from an empty folder, same numbers),
`adapt_ead.py`, `compare.py`. Nodes are matched by the ArchivesSpace URI (our importer's note; the converter writes
`unitid type="aspace_uri"` as a second `rico:identifier`), agents and subjects by label, files by file name;
XMLLiterals are reduced to text with their inner `xml:lang`.

**ArchivesSpace's EAD does not go into the converter as exported.** On the raw export the converter reports
"2 files in success" and writes 0 triples. Three adaptations were needed, nothing else changed:
1. drop the EAD namespace (the XSLT matches `/ead/eadheader`, i.e. the DTD form of EAD 2002; ArchivesSpace writes the
   schema form `urn:isbn:1-931666-22-9`);
2. drop the xlink namespace on attributes (the XSLT reads `@href`; ArchivesSpace writes `xlink:href`); without this the
   4 file links of the `daogrp` are lost;
3. fill the empty `eadid` (ArchivesSpace leaves it empty; the finding-aid URIs are built from it).
Also set in a copy of `main.xslt`: BASE_URI, AUTHOR_URI (= our repository agent) and LITERAL_LANG=ja.

Result (triples): ours 228 + 154, converter 246 + 191. After matching: ours 326, converter 373, **shared 267**;
only ours 59, only converter 106. Every differing triple was given a cause:

| cause | only ours | only converter | kind |
|---|---:|---:|---|
| C4 finding-aid `rico:Record` and its instantiation | | 46 | our choice |
| superclass written out (`a rico:RecordResource`, `a rico:Agent`) | | 22 | converter style; entailed by RiC-O |
| dates copied onto the `-i1` Instantiation | | 22 | converter style |
| C1 `rico:identifier` on the RecordResource | 17 | | our choice |
| converter has no template for a single `<dao>` (only `daogrp`): the item's file is lost | 12 | | **converter gap** |
| C7 subjects without an authority number are dropped by the converter (3 + 1 subjects) | 12 | | our choice, confirmed |
| inverse `isOrWasAgentNameOf` | 5 | | our style |
| creator copied onto the top Instantiation | | 3 | converter style |
| Archives nationales vocabularies leak in (language `FRAN_RI_100-…`, production technique on data.culture.fr) | | 3 | converter, not portable |
| digital instantiation literals (title, `@en` on dc:format) | 3 | 1 | style |
| one-paragraph `scopecontent` becomes an empty `<html:p/>` | 2 | 2 | **converter bug** |
| extent: ours "2 volumes", "3 linear_feet"; converter "2 冊", "3 リニアフィート" | 2 | 2 | **our importer bug** |
| level: ours Fonds, converter Collection | 2 | 2 | **our importer** (no `collection` level) |
| C6 the source agent: ours `hasOrHadHolder`; converter `hasOrganicProvenance` **and** `hasOrHadSubject` | 1 | 2 | our choice, confirmed |
| repository typed `CorporateBody` (converter: plain `Agent`) | 2 | | our style |
| digitisation agent = holder (AUTHOR_URI) | | 1 | converter style |
| C8 IIIF manifest | 1 | | our choice |

Findings:
- The scopecontent loss is the converter's, not the adaptation's: on its own sample `FRAN_IR_054639.xml` the same
  happens, and its bundled samples hold 258 such one-paragraph plain-text scopecontents. Cause: `ead2rico.xslt`
  line 707 applies `p/*` (child elements only), so plain text is dropped. Still the same line on upstream main
  (checked 2026-12-10). Already reported as point 5 of issue #89 (open), with Calames data; point 2 of the same issue
  is the unhandled agent roles, which is what C6 is about.
- C6 is confirmed by the output: ArchivesSpace writes the source agent as `origination label="source"` and as
  `controlaccess/corpname role="fmo"`; the converter turns the donor 試験記念館 into both a creator
  (`hasOrganicProvenance`) and a subject. Through EAD 2002 the distinction creator / source is lost.
- C7 is confirmed: all 4 subject links are dropped (no `@authfilenumber` in ArchivesSpace's local subjects).
- Two importer bugs found (they are in `scripts/import-aspace.mjs`, not in the exporter): extent writes the
  ArchivesSpace code (`volumes`, `linear_feet`) instead of its label; level `collection` is mapped to `fonds`
  because archives-lite has no `collection` level (`packages/core/src/model.ts` LEVELS).

Claim candidate: a RiC-O export written directly from the catalogue's own data keeps information that the reference
path ArchivesSpace → EAD 2002 → rico-converter loses or distorts on the same records: subject links (4 of 4 lost),
a single digital object (lost), the scope note (emptied), and the creator/source distinction (the donor becomes a
creator and a subject). Evidence: the table above; the raw export alone gives 0 triples.

Limits: 2 collections, 17 records, one ArchivesSpace version. The 33k-record test set (700 collections) were not run through the
converter. Matching relies on the ArchivesSpace URI kept by our importer.

## 2026-12-10: decisions after the comparison (with the user)

- Superclasses written out, as the converter does: every record resource also `a rico:RecordResource`, every agent
  and the repository also `a rico:Agent`, so that queries without inference find them. Rerun: shared 154 + 135 = 289
  (was 267); only converter 53 + 31. Test-set build: 703,877 triples (was 665,099), 0 parse errors; 3013.ttl 20.9 MiB
  (limit 25 MiB per file).
- C9: dates and the creator are **not** copied onto the `-i1` Instantiation (they stay on the RecordResource; copying
  adds 25 triples on these 17 records and no information). Deviation from the converter, kept on purpose.
- The two importer bugs (extent codes, no `collection` level) are a separate task (TODO 4o).
- The converter's problems go to issue #89 as a comment, after the user reads the text.

## 2026-12-10: the two importer bugs fixed (TODO 4o)

- **Level `collection` added** to archives-lite (`LEVELS`; label Collection / コレクション; EAD3 `level="collection"`;
  RiC-O `RecordSet` + `recordSetTypes#Collection`, as the converter). ArchivesSpace `collection` is no longer mapped to
  fonds; `recordgrp` still is. In the test-set export, 9 records use it (3 resources, 6 archival objects).
- **Extent names.** ArchivesSpace's API gives only the code (`volumes`); the name comes from its locale files, and an
  instance's own values exist only in its plugin (`items` → 点 is in archivesspace-ja's `ja-fixes.yml`, not upstream).
  `scripts/lib/make-aspace-labels.py` copies the names from upstream `locales/enums/{en,ja}.yml` plus the plugin
  file into `scripts/lib/aspace-labels.json` (in git); the importer uses `--lang` (default ja), falls back to the
  English name, then to the code, and lists codes without a name. 13 en / 14 ja names.
- **Re-import without rewriting everything:** `import-aspace.mjs --update [--columns a,b]` finds records by the
  ArchivesSpace URI kept in notes and writes only the columns that differ.
  Local D1 (39,823 records), all descriptive columns compared: 709 records differ, and only in level (9) and extent
  (703). Nothing else changed, so the refactor of the row building kept every other value. After the update, a second
  dry run finds 0.
  Remote D1 of a small deployment (17 records), `--columns level,extent`: 2 records, 2 rows written (ids 1 and 9).
- Local build of the small site: `/rico/1.ttl` and `/rico/9.ttl` now have `recordSetTypes#Collection` and
  "2 冊" / "3 リニアフィート", the converter's values. Not done: rerunning `scripts/rico-compare/run.zsh` (needs the
  local ArchivesSpace, not running); expected: the 4 + 4 triples of the two "our importer" rows of the table become shared.

## 2026-12-10: optional ISAD(G) fields and places (C10, C11)

records.csv gained the 15 missing ISAD(G) elements and a place (crosswalk.md). Mapped as rico-converter 3.0.0's
`ead2rico.xslt` maps the EAD element, with the domains of RiC-O_1-1.rdf checked:
- C10: `accruals` → `rico:accruals` on RecordSets only (domain RecordSet). `finding_aids` (otherfindaid),
  `copies_location` (altformavail), `related_materials` (relatedmaterial), `publication_note` (bibliography) →
  `rico:generalDescription`, as the converter (it adds an HTML heading; we write plain literals, so the kind of note
  is not visible in the RDF). `acquisition_source` (acqinfo), `appraisal`, `archivist_note` (processinfo) →
  `rico:history` on the Instantiation `-i1` only: the converter also puts appraisal and processinfo on the
  RecordResource, but `rico:history`'s 1.1 domain (Agent, Event, Instantiation, Place, Rule) excludes it.
  For the same reason `originals_location` (converter: `rico:history` on the RecordResource) → `rico:generalDescription`.
  `physical_characteristics` → `rico:physicalCharacteristicsNote` on `-i1` (converter: physdesc text).
  `language` → as the converter: `rico:hasOrHadLanguage` (Record), `rico:hasOrHadAllMembersWithLanguage` (RecordSet,
  one language), `rico:hasOrHadSomeMembersWithLanguage` (several), to `language/<639-2/B code>`, typed `rico:Language`
  with `owl:sameAs` id.loc.gov iso639-2 (or iso639-1 for an unmapped 2-letter code).
  Left out: `admin_history` (the converter ignores `bioghist`; agents' description already gives `rico:history`),
  `language_note`, `rules_conventions`, `description_dates` (would belong to the finding-aid Record, C4).
  Noticed, not changed: the existing `creator_note` → `rico:history` on the RecordResource is outside the 1.1 domain
  as well (the converter does the same).
- C11: `place` / `latitude` / `longitude` → `rico:isAssociatedWithPlace` (neutral; the converter's geogname →
  `rico:hasOrHadSubject` assumes a subject, our column does not say so) to `place/<record id>`, a `rico:Place` with
  `rdfs:label`; with coordinates `rico:hasOrHadPhysicalLocation` → `rico:PhysicalLocation` →
  `rico:hasOrHadCoordinates` → `rico:Coordinates` with `rico:latitude` / `rico:longitude` as `xsd:decimal`.
  One Place per record (no merging of equal names).
- Term test: all new terms declared with the right kind (rico.test.ts, new case). The fixture's two Turtle files
  parse with rdflib.

2026-12-10: edited for the public release (test-data names and local paths removed).


## 2026-12-13: one file per record on hosts without a file limit

- What: added `toRicoRecordTurtle` and `toRicoAgentTurtle` in `packages/core/src/rico.ts` (sharing the record and agent builders and `@base` with `toRicoTurtle`) and static routes `/rico/recordResource/<id>.ttl` and `/rico/agent/<id>.ttl` in `apps/public`. Each per-record file holds all triples whose subject is that record or one of its instantiations (`instantiation/<id>-i<n>`), plus `rdfs:label` for every other local IRI it points to (parent, siblings, children, agents, repository, subjects, languages, place) so the file reads on its own. The per-collection `/rico/<id>.ttl` files stay in both modes. Record pages link to `/rico/recordResource/<id>.ttl` with `data-turtle` when enabled, and `/data/` lists the per-record and per-agent paths.
- Why: the `/rico/recordResource/<id>` IRIs did not resolve to anything, and a single collection file can be very large (24.7 MB for a 25,000-record collection, close to the 25 MiB Workers Assets limit).
- Mode rule: `ricoMode` (`"records" | "collections"`) in `apps/public/src/lib/data.ts`, controlled by `RICO=records|collections|auto` (default `auto`). Budget-dependent outputs are decided in order: leaf pages first, then EAC-CPF per-agent files, then RiC-O per-record and per-agent files. `auto` selects `"records"` when the running estimate (after leaf pages and EAC files) plus published records and agents fits `FILE_BUDGET` (always `"records"` with `HOSTING=static`); otherwise it falls back to `"collections"` with a build warning.
- Not done: HTTP content negotiation (serving Turtle on the extension-less IRI `/rico/recordResource/<id>` for `Accept: text/turtle`) is left to the web server. GitHub Pages cannot serve the extension-less IRI with content negotiation, so there the `.ttl` address is the one to use.
