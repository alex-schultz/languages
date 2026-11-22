#!/usr/bin/env python3
"""Rebuild data/phrases.js from the CSVs in data/csv.

    python3 tools/build-data.py

Sources, all in data/csv:

- <Language>.csv: one row per phrase. Columns: #, Category, English, <Language>,
  <phonetic column>[, Sounds Like], Register, Situation, Usage notes.
  Register says when the phrase fits: Any setting, Formal, Polite or Informal.
  Situation narrows an ambiguous English prompt ("getting someone's attention").
- variants/<Language>.csv: other ways to say a phrase. Columns: #, English, Type, Form,
  <Language>, <phonetic column>[, Sounds Like]. Any number of rows per phrase.
  Type is "Same meaning" (formal / informal, man or woman speaking or addressed) or
  "Other situation" (a different phrase for a different moment); Form is the label shown.
- Start Here.csv: the pronunciation guide.
- Usage Guide.csv: etiquette notes per language (Language, Note).
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "csv"
OUT = ROOT / "data" / "phrases.js"

# id, name, speech-synthesis language tag
LANGUAGES = [
    ("arabic", "Arabic", "ar-SA"),
    ("french", "French", "fr-FR"),
    ("german", "German", "de-DE"),
    ("hebrew", "Hebrew", "he-IL"),
    ("italian", "Italian", "it-IT"),
    ("japanese", "Japanese", "ja-JP"),
    ("korean", "Korean", "ko-KR"),
    ("mandarin", "Mandarin", "zh-CN"),
    ("russian", "Russian", "ru-RU"),
    ("spanish", "Spanish", "es-MX"),  # the phonetics are Latin American
    ("thai", "Thai", "th-TH"),
]


def rows(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return [[c.replace("\r\n", "\n").strip() for c in r] for r in csv.reader(f)]


def guides():
    """Pronunciation notes per language name, pulled from Start Here.csv."""
    lines = [c for r in rows(SRC / "Start Here.csv")[1:] for c in r if c]
    start = lines.index("Hebrew pronunciation and usage")
    end = lines.index("Hebrew reference checks")
    general, hebrew = lines[:start], lines[start + 1:end]
    out = {name: [l.lstrip("• ") for l in general if l.startswith("•") and name in l]
           for _, name, _ in LANGUAGES}
    out["Hebrew"] = hebrew
    return out


def table_of(path):
    """Header and non-empty body rows, skipping a spreadsheet-export title row if present."""
    table = rows(path)
    if table[0][:1] == ["Table 1"]:
        table = table[1:]
    return table[0], [r + [""] * (len(table[0]) - len(r)) for r in table[1:] if any(r)]


def usage_guides():
    out = {}
    for lang, note in table_of(SRC / "Usage Guide.csv")[1]:
        out.setdefault(lang, []).append(note)
    return out


def variants(name, phon_label):
    """{phrase number: [{form, native, phon[, like][, sit]}]}; sit marks "Other situation" rows."""
    path = SRC / "variants" / f"{name}.csv"
    if not path.exists():
        return {}
    header, body = table_of(path)
    if header[:6] != ["#", "English", "Type", "Form", name, phon_label]:
        sys.exit(f"variants/{name}: unexpected header {header}")
    out = {}
    for r in body:
        if r[2] not in ("Same meaning", "Other situation"):
            sys.exit(f"variants/{name}: Type must be 'Same meaning' or 'Other situation', got {r[2]!r}")
        alt = {"form": r[3], "native": r[4], "phon": r[5]}
        if len(r) > 6 and r[6]:
            alt["like"] = r[6]
        if r[2] == "Other situation":
            alt["sit"] = True
        if not (alt["form"] and alt["native"] and alt["phon"]):
            sys.exit(f"variants/{name}: incomplete row {r}")
        out.setdefault(int(r[0]), []).append(alt)
    return out


def main():
    guide, usage = guides(), usage_guides()
    categories, languages, count = [], [], None
    for lang_id, name, tag in LANGUAGES:
        header, body = table_of(SRC / f"{name}.csv")
        col = {h: i for i, h in enumerate(header)}
        if header[:4] != ["#", "Category", "English", name]:
            sys.exit(f"{name}: unexpected header {header}")
        like, notes, reg, sit = (col.get(h) for h in ("Sounds Like", "Usage notes", "Register", "Situation"))
        alts = variants(name, header[4])
        phrases = []
        for r in body:
            if r[1] not in categories:
                categories.append(r[1])
            phrases.append({
                "n": int(r[0]),
                "cat": categories.index(r[1]),
                "en": r[2],
                "native": r[3],
                "phon": r[4],
                **({"like": r[like]} if like is not None and r[like] else {}),
                **({"reg": r[reg]} if reg is not None and r[reg] else {}),
                **({"sit": r[sit]} if sit is not None and r[sit] else {}),
                **({"note": r[notes]} if notes is not None and r[notes] else {}),
                **({"alts": alts[int(r[0])]} if int(r[0]) in alts else {}),
            })
        if [p["n"] for p in phrases] != list(range(1, len(phrases) + 1)):
            sys.exit(f"{name}: phrase numbers are not 1..{len(phrases)}")
        if set(alts) - {p["n"] for p in phrases}:
            sys.exit(f"variants/{name}: unknown phrase numbers {set(alts) - {p['n'] for p in phrases}}")
        if count not in (None, len(phrases)):
            sys.exit(f"{name}: {len(phrases)} phrases, but earlier languages have {count}")
        count = len(phrases)
        languages.append({
            "id": lang_id, "name": name, "tag": tag,
            "phonLabel": header[4],
            "guide": guide[name],
            "usage": usage.get(name, []),
            "phrases": phrases,
        })
        print(f"{name}: {len(phrases)} phrases")

    data = {"categories": categories, "languages": languages}
    OUT.write_text(
        "// Generated by tools/build-data.py from data/csv. Edit the CSVs and rebuild.\n"
        "window.PHRASES = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
