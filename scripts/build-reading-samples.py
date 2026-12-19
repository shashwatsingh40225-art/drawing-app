"""Rebuild Kin's original sample editions with only Python's standard library."""
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
from textwrap import wrap

OUT = Path(__file__).resolve().parents[1] / "public" / "reading-room"
OUT.mkdir(parents=True, exist_ok=True)
ESSAYS = [
    ("Before the Shutters", [
        "At six the street belongs to the people with keys. A man unlocks the tea stall, lifts the shutter to his shoulder and leaves it there. For another minute the room is all ankles and furniture legs. Steam escapes at pavement level.",
        "Across the road a woman tips yesterday's dust out of a blue mat. She does not shake it very hard. Two pigeons move out of range, but only just. I have passed this door a hundred times. Until today I could not have told you the colour of the mat.",
        "My notebook has a list of grand things I meant to notice: the old cinema sign, the tree growing through a wall. What goes into it this morning is half a shutter and a rectangle of blue. These are not discoveries. They are things that were available before I was ready to see them.",
        "By the time the kettle sings, the shutter is all the way up. Someone takes the first glass. The little room at ankle height is gone for the day."
    ]),
    ("A Window Seat", [
        "The bus arrives wearing the reflection of the sky. From the pavement I can see the clouds slide along its side. From my window seat I can see the scratches in the glass instead. My hand makes a clean patch in the dust, hardly larger than a coin.",
        "At a red light a bicycle comes alongside. The rider holds a flat box on one palm. For the length of the light the two vehicles are perfectly still. It is the buildings that appear to move as I lean forward to read the lettering on the box.",
        "A drawing teacher once asked us to sketch the spaces between the legs of a chair. This was useful advice for a bus ride. I stopped trying to draw the shops. I drew the strip of daylight between one awning and the next. By the terminus I had a line like a badly cut fringe, and a map no one else could use."
    ]),
    ("What Stays", [
        "In the evening the street has put everything back except the light. The tea stall is busy. Glasses touch the saucers with a sound like coins in a shirt pocket. A child has arranged three bottle caps on the kerb in order of size.",
        "I look for the blue mat. It is inside now, its edge just visible under the door. I would not have noticed it if I had not written it down. This may be the only point of keeping a notebook: not to keep the day, which is impossible, but to be a slightly different witness on the way home.",
        "On the last page I leave a space. Tomorrow there may be a fourth bottle cap, or the street cleaner may have swept the game away. Either way there will be something the list did not predict."
    ]),
]
CSS = """body{font-family:Georgia,serif;line-height:1.55;margin:0}h1{font-size:1.7em;margin:.25em 0 .7em;font-weight:normal;line-height:1.12}p{margin:0 0 1em}.folio{font:normal .72em sans-serif;letter-spacing:.14em;color:#81543f}"""
def make_epub():
    files = {"mimetype": "application/epub+zip",
             "META-INF/container.xml": '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
             "book/print.css": CSS}
    items = []; refs = []; links = []
    for i, (title, paras) in enumerate(ESSAYS, 1):
        items.append(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>')
        refs.append(f'<itemref idref="c{i}"/>')
        links.append(f'<li><a href="c{i}.xhtml">{title}</a></li>')
        body = "".join("<p>" + escape(v) + "</p>" for v in paras)
        files[f"book/c{i}.xhtml"] = f'''<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>{title}</title><link rel="stylesheet" href="print.css" type="text/css"/></head><body><p class="folio">KIN EDITIONS / 0{i}</p><h1>{title}</h1>{body}</body></html>'''
    files["book/contents.xhtml"] = '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en"><head><title>Contents</title></head><body><nav epub:type="toc"><h1>Contents</h1><ol>' + "".join(links) + '</ol></nav></body></html>'
    files["book/content.opf"] = '''<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:kin-editions:quiet-hours</dc:identifier><dc:title>The Quiet Hours</dc:title><dc:creator>Kin Editions</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" properties="nav" href="contents.xhtml" media-type="application/xhtml+xml"/><item id="css" href="print.css" media-type="text/css"/>''' + "".join(items) + '</manifest><spine>' + "".join(refs) + '</spine></package>'
    with ZipFile(OUT / "quiet-hours.epub", "w") as z:
        for name, data in files.items():
            entry = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            z.writestr(entry, data, compress_type=ZIP_STORED if name == "mimetype" else ZIP_DEFLATED)

def ps(text):
    return text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
def label(font, pts, x, y, text):
    return f"BT /{font} {pts} Tf 1 0 0 1 {x} {y} Tm ({ps(text)}) Tj ET\n"

def make_pdf():
    entries = [
        ("A Field Guide", "to Looking", "Three pocket exercises for a slow walk.", "A field notebook is not an inventory. Try one exercise on a familiar street and stop after five minutes. What changed: the place, or the way you looked at it?"),
        ("01 / Shape", "Find the gap", "Draw what the object leaves empty.", "Choose a chair, a gate, or a bicycle. Ignore what you know it is called. Trace the patch of sky between two spokes, then the one beside it. The missing pieces will give you the shape."),
        ("02 / Light", "Borrow a shadow", "Find an edge that no hand has drawn.", "Look for the shadow of one object falling across another. Trace only where the shadow changes direction. Come back an hour later. The object has stayed still but your drawing has moved."),
        ("03 / Memory", "Look away", "Draw first. Verify last.", "Choose an ordinary object and look at it for thirty seconds. Turn away and draw just three lines. Look again. Find one detail your memory confidently invented, and one it kept exactly right."),
    ]
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"", b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", b"<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>"]
    kids = []
    for i, (kicker, title, subtitle, body) in enumerate(entries):
        idx = len(objects) + 1; kids.append(f"{idx} 0 R")
        marks = ["58 404 m 336 404 l S\n80 415 m 185 500 l 275 415 l S\n",
                 "94 420 126 61 re S\n135 450 126 61 re S\n",
                 "106 420 m 197 504 l 290 420 l h S\n164 420 m 197 504 l 252 420 l h f\n",
                 "88 432 m 142 503 l S\n178 492 m 224 419 l S\n220 436 m 292 467 l S\n"][i]
        stream = "0.97 0.95 0.90 rg 0 0 420 594 re f\n0.31 0.20 0.22 rg\n"
        stream += label("F1", 9, 42, 551, "KIN  /  FIELD EDITIONS") + label("F1", 9, 351, 551, f"0{i+1}")
        stream += "0.65 0.39 0.24 RG 0.74 0.48 0.29 rg 1.1 w\n" + marks
        stream += "0.31 0.20 0.22 rg\n" + label("F2", 21, 42, 360, kicker) + label("F2", 37, 42, 319, title)
        stream += label("F1", 11, 42, 281, subtitle)
        for j, line in enumerate(wrap(body, 52)):
            stream += label("F2", 13, 42, 238 - j * 19, line)
        stream += "0.72 0.63 0.56 RG .6 w 42 64 m 378 64 l S\n" + label("F1", 8, 42, 45, "A FIELD GUIDE TO LOOKING")
        data = stream.encode("ascii")
        objects += [f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 594] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {idx+1} 0 R >>".encode(), f"<< /Length {len(data)} >>\nstream\n".encode() + data + b"endstream"]
    objects[1] = f"<< /Type /Pages /Count 4 /Kids [{' '.join(kids)}] >>".encode()
    # A real PDF outline targets page objects (not page numbers). Reader search operates
    # on the selectable text layer; the outline offers a second route to each exercise.
    outline = len(objects) + 1
    first, last = outline + 1, outline + 3
    objects[0] = f"<< /Type /Catalog /Pages 2 0 R /Outlines {outline} 0 R >>".encode()
    objects.append(f"<< /Type /Outlines /First {first} 0 R /Last {last} 0 R /Count 3 >>".encode())
    for j, (title, dest) in enumerate(zip(("Shape: Find the gap", "Light: Borrow a shadow", "Memory: Look away"), kids[1:])):
        idx = first + j
        neighbours = (f" /Prev {idx-1} 0 R" if j else "") + (f" /Next {idx+1} 0 R" if idx != last else "")
        objects.append(f"<< /Title ({ps(title)}) /Parent {outline} 0 R /Dest [{dest} /Fit]{neighbours} >>".encode())
    out = bytearray(b"%PDF-1.4\n"); offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(out)); out += f"{i} 0 obj\n".encode()+obj+b"\nendobj\n"
    cross = len(out); out += f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode()
    for offset in offsets[1:]: out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{cross}\n%%EOF\n".encode()
    (OUT / "field-guide.pdf").write_bytes(out)
if __name__ == "__main__":
    make_epub()
    make_pdf()
