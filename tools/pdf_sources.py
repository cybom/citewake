"""Convert trusted, text-based PDFs to a Citewake notebook. No network, no OCR."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from pypdf import PdfReader
from pypdf.errors import PyPdfError


def length(text: str) -> int:
    """Use the same UTF-16 code unit count as the browser."""
    return len(text.encode("utf-16-le")) // 2


def extract(path: Path) -> str:
    if not path.is_file() or path.stat().st_size > 40_000_000:
        raise ValueError("Expected a PDF under 40 MB.")
    with path.open("rb") as handle:
        pdf = PdfReader(handle)
        if pdf.is_encrypted:
            raise ValueError("Use an unencrypted PDF.")
        pages: list[str] = []
        total = 0
        for i, page in enumerate(pdf.pages, 1):
            if i > 500:
                raise ValueError("Split documents over 500 pages first.")
            text = (page.extract_text() or "").replace("\f", " ").strip()
            if not text:
                print(f"Warning: no text on page {i} of {path.name}.", file=sys.stderr)
            total += length(text) + (3 if i > 1 else 0)
            if total > 350_000:
                raise ValueError("Source too long. Split the document into smaller files.")
            pages.append(text)
        if not any(pages):
            raise ValueError("No searchable text. Apply OCR separately and verify its output.")
        return "\n\f\n".join(pages)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", nargs="+", type=Path)
    parser.add_argument("--previous", type=Path, help="Earlier edition of one PDF")
    parser.add_argument("--title", default="PDF sources")
    parser.add_argument("-o", "--out", type=Path, required=True)
    args = parser.parse_args()
    if len(args.pdf) > 24 or (args.previous and len(args.pdf) != 1):
        parser.error("Choose up to 24 sources, or one source and one previous edition.")
    if not args.title.strip() or length(args.title) > 160:
        parser.error("Provide a notebook title with 1–160 characters.")
    sources = []
    total = 0
    try:
        for i, path in enumerate(args.pdf, 1):
            entry = {"id": f"S{i}", "title": path.name, "text": extract(path)}
            if args.previous:
                entry["previous"] = extract(args.previous)
            total += length(entry["text"]) + length(entry.get("previous", ""))
            if total > 1_200_000 or length(path.name) > 180:
                raise ValueError("Too much text or a filename over 180 characters.")
            sources.append(entry)
        data = {"format": "citewake/v1", "title": args.title, "sources": sources, "claims": []}
        encoded = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        with args.out.open("x", encoding="utf-8", newline="\n") as output:
            output.write(encoded)
        return 0
    except (PyPdfError, OSError, ValueError) as exc:
        print(f"citewake: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
