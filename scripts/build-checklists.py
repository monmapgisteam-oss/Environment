"""
ХЯНАЛТЫН ХУУДАС — Survey123 маягт ба Word маягтаас JSON (хэрэглэгч 2026-11-27:
"hynaltiin huudas … doc helbereer harna"; "survey asuumj dotor hynaltiin huudas
heseg bga herwee ene buglugdwul doc duudaj harj boldog").

Эх сурвалж:
  1. "Хяналт шалгалт" Survey123 маягтын XLSForm (`esriinfo/form.xlsx`) — АСУУЛТ БҮРИЙН
     ТАЛБАРЫН НЭР, оноо (шошгын "(20 оноо)"), хууль (hint), хэсэг (note). Бөглөсөн
     бүртгэлийн хариултыг doc-д байрлуулах цорын ганц холбоос нь талбарын нэр.
     `PORTAL_TOKEN` өгвөл порталын form item-аас (db032e12…) татна; эс бөгөөс
     `--form <form.xlsx>`.
  2. Word маягт (`ХХ/hynaltiin huudas/*.docx`) — 01.1.4-ийн албан бичвэр (хуулийн нүдний
     нэгтгэл, тушаалын хавсралтын мөр, толгойн талбар, арга хэмжээ, баталгаажуулалт).
     Асуултын эрэмбэ маягттай 1:1 — тоо, оноо зөрвөл бүтээлт ЗОГСОНО.
  3. `ХХ/survey/Hyanaltiin huudas final.xlsx` — хуудас бүрийн БҮТЭН гарчиг.
Гаралт: `src/lib/checklists.json`.

⚠ Бичвэрт ЗАСВАР ОРОХГҮЙ — зөвхөн илүүц зай, HTML шошго ("<b>", "<i>(20 оноо)</i>").
⚠ Эх файл олдохгүй бол чимээгүй гарна — бүтээлт унахгүй.

Ажиллуулах: PORTAL_TOKEN=… python -I -X utf8 scripts/build-checklists.py
"""

import glob
import io
import json
import os
import re
import sys
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "lib", "checklists.json")
DOCX = "D:/Environment/*/hynaltiin huudas/*.docx"
FINAL = "D:/Environment/*/survey/Hyanaltiin*final.xlsx"
FORM_ITEM = "db032e12cbd446839be1138da7cc3c95"
SHARING = "https://environment.ub.gov.mn/gis/sharing/rest"

# Маягтын угтвар → хуудасны код (`zr_hs_huudas` домэйн), товч нэр
PREFIX = {
    "0114": ("h_01_1_4", "01.1.4"),
    "0115": ("h_01_1_5", "01.1.5"),
    "0112": ("h_01_1_2", "01.1.2"),
    "0121": ("h_01_2_1", "01.2.1"),
    "0122": ("h_01_2_2", "01.2.2"),
    "0123": ("h_01_2_3", "01.2.3"),
    "0124": ("h_01_2_4", "01.2.4"),
    "0125": ("h_01_2_5", "01.2.5"),
    "tes": ("h_tesreh", "Тэсрэх бодис"),
    "ilu": ("h_il_uurhai", "6.1 Ил уурхай"),
    "geo": ("h_geologi", "Геологи, хайгуул"),
}
# final.xlsx-ийн хуудасны нэр
SHEET = {"tes": "Тэсрэх", "ilu": "6.1 Ил уурхай", "geo": "Геологи хайгуулын ажил"}

ROMAN = re.compile(r"^(?P<n>[IVXLC]+)\.\s*(?P<t>.+)$")
FIELDS = [
    "Хяналтын байгууллага",
    "Удирдамжийн дугаар",
    "Шалгуулагч этгээдийн нэр",
    "Хяналт шалгалт эхэлсэн огноо",
    "Объектын нэр",
    "Хяналт шалгалт дууссан огноо",
    "Регистрийн дугаар",
    "Шаардлага хангасан асуултын тоо",
    "Шаардлага хангаагүй нийт оноо",
]
RATES = ["Хууль сахин мөрдөлтийн хувь", "Эрсдэл үүсэх магадлалын хувь"]


def clean(s):
    return re.sub(r"\s+", " ", str(s or "").replace("\u00a0", " ")).strip()


def strip_html(s):
    return clean(re.sub(r"<[^>]+>", " ", str(s or "")))


# ---------------------------------------------------------------- маягт


def load_form(args):
    token = os.environ.get("PORTAL_TOKEN", "").strip()
    if token:
        req = urllib.request.Request(
            f"{SHARING}/content/items/{FORM_ITEM}/data",
            data=f"token={token}".encode(),
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            blob = r.read()
        return zipfile.ZipFile(io.BytesIO(blob)).read("esriinfo/form.xlsx")
    if "--form" in args:
        with open(args[args.index("--form") + 1], "rb") as fh:
            return fh.read()
    return None


def parse_form(xlsx):
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(xlsx), read_only=True, data_only=True)
    rows = list(wb["survey"].iter_rows(values_only=True))
    ix = {str(h): i for i, h in enumerate(rows[0])}
    out = {}
    for r in rows[1:]:
        name = str(r[ix["name"]] or "")
        kind = str(r[ix["type"]] or "")
        m = re.match(r"hh_(\d{4}|tes|ilu|geo)_(s?\d+)(_u)?$", name)
        if not m:
            continue
        p = m.group(1)
        lst = out.setdefault(p, [])
        label = strip_html(r[ix["label"]])
        if kind == "note":
            lst.append({"type": "section", "title": label})
            continue
        pts = re.search(r"\((\d+)\s*оноо\)", str(r[ix["label"]] or ""))
        text = re.sub(r"\(\s*\d+\s*оноо\s*\)\s*$", "", label).strip()
        num = re.match(r"^(\d+[а-яa-z]?)\.\s*", text)
        lst.append({
            "type": "item",
            "field": name,
            "kind": "score" if name.endswith("_u") else "check",
            "no": num.group(1) if num else "",
            "question": text[num.end():] if num else text,
            "law": clean(r[ix["hint"]]),
            "points": int(pts.group(1)) if pts else None,
        })
    return out


def titles():
    """final.xlsx-ийн хуудас бүрийн эхний мөр — бүтэн гарчиг"""
    import openpyxl

    files = glob.glob(FINAL)
    if not files:
        return {}
    wb = openpyxl.load_workbook(files[0], read_only=True, data_only=True)
    out = {}
    for p, (key, label) in PREFIX.items():
        name = SHEET.get(p, label)
        if name not in wb.sheetnames:
            continue
        first = next(wb[name].iter_rows(max_row=1, values_only=True))
        t = clean(next((c for c in first if c), ""))
        t = re.sub(r"^№\s*", "", t)
        t = re.sub(r"^(\d+(\.\d+)*\.?)\s*", "", t)
        t = re.sub(r"\s*хяналтын хуудас\s*$", "", t, flags=re.I)
        out[p] = t
    return out


def from_form(p, items, title):
    key, label = PREFIX[p]
    intro, sections = [], []
    for x in items:
        if x["type"] == "section":
            m = ROMAN.match(x["title"])
            sections.append({
                "no": m.group("n") if m else "",
                "title": clean(m.group("t")) if m else x["title"],
                "items": [],
            })
            continue
        target = sections[-1]["items"] if sections else intro
        item = {
            "no": x["no"],
            "law": x["law"],
            "question": x["question"],
            "yes": 0,
            "no_": x["points"] if x["points"] is not None else "-",
            "field": x["field"],
            "kind": x["kind"],
        }
        if target and target[-1]["law"] and target[-1]["law"] == item["law"]:
            item["lawCont"] = True
        target.append(item)
    for s in sections:
        s["yes"] = 0
        s["no_"] = sum(i["no_"] for i in s["items"] if isinstance(i["no_"], int))
    total = sum(i["no_"] for i in intro if isinstance(i["no_"], int)) + sum(s["no_"] for s in sections)
    return {
        "key": key,
        "code": label,
        "title": title,
        "subtitle": "ХЯНАЛТЫН ХУУДАС",
        "order": [],
        "fields": FIELDS,
        "rates": RATES,
        "intro": intro,
        "sections": sections,
        "total": {"yes": 0, "no": total},
    }


# ---------------------------------------------------------------- Word


def text(el):
    out = []
    for n in el.iter():
        if n.tag == W + "t":
            out.append(n.text or "")
        elif n.tag in (W + "tab", W + "br"):
            out.append(" ")
    return "".join(out)


def cell(c):
    return clean(" ".join(text(p) for p in c.findall(W + "p")))


def merged(c):
    vm = c.find(f"{W}tcPr/{W}vMerge")
    return vm is not None and vm.get(W + "val") != "restart"


def score(s):
    s = s.strip()
    return int(s) if re.fullmatch(r"\d+", s) else s


def parse_docx(path):
    root = ET.fromstring(zipfile.ZipFile(path).read("word/document.xml"))
    body = root.find(W + "body")
    flat = " ".join(clean(text(p)) for p in body.iter(W + "p"))
    for f in FIELDS:
        if f not in flat:
            raise SystemExit(f"Толгойн талбар олдсонгүй: {f} ({os.path.basename(path)})")

    top = [clean(text(p)) for p in body.findall(W + "p")]
    top = [t for t in top if t]
    heading = next(t for t in top if t.startswith("№"))
    code = re.match(r"№\s*([\d.]+)", heading).group(1)
    title = clean(re.sub(r"^№\s*[\d.]+", "", heading))
    order = [re.sub(r"\.{3,}|…+", "…", t) for t in top[: top.index(heading)]]

    sections, intro, after = [], [], []
    total = None
    law_open = False
    for tbl in body.findall(W + "tbl"):
        for tr in tbl.findall(W + "tr"):
            tcs = tr.findall(W + "tc")
            cells = [cell(c) for c in tcs]
            if total is not None:
                after.append(cells)
                continue
            if not any(cells):
                continue
            first = cells[0]
            if first == "№" or (not first and cells[1:3] == ["1", "2"]) or (merged(tcs[0]) and not first):
                continue
            if first.upper() == "НИЙТ ОНОО":
                total = {"yes": score(cells[1]), "no": score(cells[2])}
                continue
            m = ROMAN.match(first)
            if m and len(cells) <= 5:
                sections.append({"no": m.group("n"), "title": clean(m.group("t")),
                                 "yes": score(cells[1]), "no_": score(cells[2]), "items": []})
                law_open = False
                continue
            if len(cells) < 5:
                raise SystemExit(f"Танигдаагүй мөр: {cells}")
            item = {"no": first, "law": cells[1], "question": cells[2],
                    "yes": score(cells[3]), "no_": score(cells[4])}
            if merged(tcs[1]) and law_open:
                item["lawCont"] = True
            law_open = True
            (sections[-1]["items"] if sections else intro).append(item)

    measures, signers, sign_rows, in_sign = [], [], [], False
    for cells in after:
        if not any(cells):
            continue
        if cells[0].upper() == "БАТАЛГААЖУУЛАЛТ":
            in_sign = True
            continue
        if in_sign:
            sign_rows.append(cells)
        elif len(cells) == 2:
            measures.append({"label": cells[0].rstrip(":"), "result": cells[1].rstrip(":")})
    if sign_rows:
        for c in range(len(sign_rows[0])):
            lines = [r[c] for r in sign_rows if c < len(r) and r[c]]
            if lines:
                signers.append({"title": lines[0], "lines": lines[1:]})
    note = next((t for t in reversed(top) if t.startswith("Тайлбар")), None)
    return {"code": code, "title": title, "order": order, "intro": intro,
            "sections": sections, "total": total, "measures": measures,
            "signers": signers, "note": note}


def attach(doc, items, code):
    """Word-ын мөр бүрд маягтын талбарыг эрэмбээр нь — тоо, оноо таарах ёстой"""
    qs = [x for x in items if x["type"] == "item"]
    rows = doc["intro"] + [i for s in doc["sections"] for i in s["items"]]
    if len(rows) != len(qs):
        raise SystemExit(f"{code}: Word {len(rows)} асуулт, маягт {len(qs)} — зөрж байна")
    for row, q in zip(rows, qs):
        pts = q["points"] if q["points"] is not None else "-"
        if row["no_"] != pts:
            raise SystemExit(f"{code} №{row['no']}: Word {row['no_']} оноо, маягт {pts} ({q['field']})")
        row["field"] = q["field"]
        row["kind"] = q["kind"]


def main():
    args = sys.argv[1:]
    form = load_form(args)
    if form is None:
        print("Маягт олдсонгүй (PORTAL_TOKEN эсвэл --form) — алгасав")
        return
    parsed = parse_form(form)
    names = titles()
    docs = {}
    for f in glob.glob(DOCX):
        if not os.path.basename(f).startswith("~$"):
            d = parse_docx(f)
            docs[d["code"]] = d

    template = next(iter(docs.values()), None)
    lists = []
    for p, (key, label) in PREFIX.items():
        if p not in parsed:
            continue
        c = from_form(p, parsed[p], names.get(p) or label)
        word = docs.get(label)
        if word:
            attach(word, parsed[p], label)
            c.update({k: word[k] for k in ("title", "order", "intro", "sections", "total", "note")})
        if template:
            c["measures"] = template["measures"]
            c["signers"] = template["signers"]
            c.setdefault("note", template["note"])
        c.setdefault("measures", [])
        c.setdefault("signers", [])
        c.setdefault("note", None)
        lists.append(c)

    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"checklists": lists}, fh, ensure_ascii=False, indent=1)
    for c in lists:
        n = len(c["intro"]) + sum(len(s["items"]) for s in c["sections"])
        print(f"{c['code']:<18} {len(c['sections']):>2} хэсэг {n:>3} асуулт  нийт {c['total']['no']}  · {c['title'][:50]}")


main()
