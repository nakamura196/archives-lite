"""Minimal adaptation of ArchivesSpace EAD 2002 for rico-converter 3.0.0.
(1) drop the EAD namespace (the XSLT matches /ead/eadheader without namespace);
(2) drop the xlink namespace from attributes (the XSLT reads @href, the DTD form of EAD 2002;
ArchivesSpace writes the schema form xlink:href);
(3) fill an empty eadid with the archdesc unitid (rico-converter builds the finding-aid URI from it).
Nothing else is changed."""
import sys, xml.etree.ElementTree as ET
NS = "{urn:isbn:1-931666-22-9}"
XL = "{http://www.w3.org/1999/xlink}"
src, dst = sys.argv[1], sys.argv[2]
tree = ET.parse(src)
for el in tree.iter():
    if isinstance(el.tag, str) and el.tag.startswith(NS):
        el.tag = el.tag[len(NS):]
    for k in list(el.attrib):
        if k.startswith(XL):
            el.attrib[k[len(XL):]] = el.attrib.pop(k)
root = tree.getroot()
for k in list(root.attrib):
    if k.endswith("schemaLocation"):
        del root.attrib[k]
eadid = root.find("eadheader/eadid")
if not (eadid.text or "").strip():
    uid = [u for u in root.findall("archdesc/did/unitid") if u.get("type") != "aspace_uri"][0]
    eadid.text = uid.text.strip()
tree.write(dst, encoding="utf-8", xml_declaration=True)
