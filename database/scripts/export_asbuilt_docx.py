"""Export docs/database/marketplace-blueprint-v3.md (as-built) to a Word file.

Usage: python -I database/scripts/export_asbuilt_docx.py <NovaRoot>
Writes docs/database/Nova_Marketplace_Blueprint_v3.0_AsBuilt.docx. The original requirement document
(Nova_Marketplace_Blueprint_v3.0.docx) is never opened or modified. Supports the Markdown subset used
in the file: headings, paragraphs, blockquotes, bullet lists, tables, inline **bold** and `code`.
"""
import pathlib
import re
import sys

from docx import Document
from docx.shared import Pt

INLINE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")


def add_runs(par, text):
    for part in INLINE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            par.add_run(part[2:-2]).bold = True
        elif part.startswith("`") and part.endswith("`"):
            run = par.add_run(part[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt(9)
        else:
            par.add_run(part)


def cells(line):
    return [c.strip().replace("\\|", "|") for c in line.strip().strip("|").split("|")]


def main():
    root = pathlib.Path(sys.argv[1])
    src = (root / "docs/database/marketplace-blueprint-v3.md").read_text(encoding="utf-8").splitlines()
    doc = Document()
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(10.5)
    i = 0
    tables = 0
    while i < len(src):
        line = src[i]
        if line.startswith("#"):
            level = len(line) - len(line.lstrip("#"))
            doc.add_heading(line.lstrip("#").strip(), level=min(level - 1, 3) if level > 1 else 0)
        elif line.startswith("|") and i + 1 < len(src) and re.match(r"^\|[-| :]+\|$", src[i + 1].strip()):
            header = cells(line)
            rows = []
            i += 2
            while i < len(src) and src[i].startswith("|"):
                rows.append(cells(src[i]))
                i += 1
            table = doc.add_table(rows=1, cols=len(header))
            table.style = "Light Grid Accent 1"
            for c, h in enumerate(header):
                table.rows[0].cells[c].text = ""
                add_runs(table.rows[0].cells[c].paragraphs[0], f"**{h}**")
            for r in rows:
                cells_ = table.add_row().cells
                for c in range(len(header)):
                    add_runs(cells_[c].paragraphs[0], r[c] if c < len(r) else "")
            tables += 1
            continue
        elif line.startswith("> "):
            add_runs(doc.add_paragraph(style="Intense Quote"), line[2:])
        elif re.match(r"^\s*[-*] ", line):
            add_runs(doc.add_paragraph(style="List Bullet"), re.sub(r"^\s*[-*] ", "", line))
        elif line.strip():
            add_runs(doc.add_paragraph(), line)
        i += 1
    out = root / "docs/database/Nova_Marketplace_Blueprint_v3.0_AsBuilt.docx"
    doc.save(out)
    check = Document(out)
    print(f"{out.name}: {len(check.paragraphs)} paragraphs, {len(check.tables)} tables (expected {tables})")


if __name__ == "__main__":
    main()
