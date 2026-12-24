#!/usr/bin/env python3
"""Genera el índice que usa el selector de fuentes del sitio estático."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "fonts"
MANIFEST = FONT_DIR / "fonts.json"
SUPPORTED_EXTENSIONS = {".ttf", ".otf", ".woff", ".woff2"}
KNOWN_FAMILIES = {
    "dejavusans": "DejaVu Sans",
    "dejavuserif": "DejaVu Serif",
    "dejavusansmono": "DejaVu Sans Mono",
    "libertario": "LIBERTARIO",
}


def family_name(path: Path) -> str:
    stem = path.stem
    known_name = KNOWN_FAMILIES.get(stem.casefold())
    if known_name:
        return known_name
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", stem)
    spaced = re.sub(r"[_-]+", " ", spaced)
    safe_name = re.sub(r"[^\w .-]", "", spaced, flags=re.UNICODE).strip(" .-")
    return safe_name or "Fuente local"


def main() -> None:
    fonts = [
        {"family": family_name(path), "file": path.relative_to(ROOT).as_posix()}
        for path in sorted(FONT_DIR.iterdir(), key=lambda item: item.name.casefold())
        if path.is_file() and path.suffix.casefold() in SUPPORTED_EXTENSIONS
    ]
    MANIFEST.write_text(json.dumps(fonts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generado {MANIFEST.relative_to(ROOT)} con {len(fonts)} tipografía(s).")


if __name__ == "__main__":
    main()
