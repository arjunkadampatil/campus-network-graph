"""Reads the raw LinkedIn exports (one file per student). Runs only on the author's machine."""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

from .names import company_key, name_key

GENERIC = {"connections", "connection", "linkedin", "linkdin", "linked", "in", "list", "cleaned", "csv"}


@dataclass
class Row:
    key: str | None  # normalised name, None when unusable
    company: str | None
    raw_name: str
    company_name: str = ""  # as typed, for display of large companies only


@dataclass
class Export:
    file: str
    aliases: list[str]  # normalised names the owner may appear under in other exports
    rows: list[Row] = field(default_factory=list)


def _split_camel(text: str) -> str:
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", text)


def owner_aliases(stem: str) -> list[str]:
    """Names a student may go by, from the upload filename "<original file> - <name typed in the form>"."""
    parts = [p for p in re.split(r"\s+-\s+", stem) if p]
    candidates = []
    for part in reversed(parts):  # the typed name first
        part = re.sub(r"\.csv$", "", part, flags=re.IGNORECASE)
        words = [w for w in re.split(r"[\s_]+", _split_camel(part)) if w]
        words = [w for w in words if w.lower().strip("-0123456789") not in GENERIC and not re.fullmatch(r"[\d-]+", w)]
        words = [w for w in words if w.upper() != "NO-LASTNAME"]
        key = name_key(" ".join(words))
        if key:
            candidates.append(key)
    multi = [c for c in dict.fromkeys(candidates) if " " in c]
    return multi or list(dict.fromkeys(candidates))


def _read_table(path: Path) -> pd.DataFrame:
    if path.suffix.lower() == ".xlsx":
        return pd.read_excel(path, dtype=str).fillna("")
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin1")
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines[:20]) if "First Name" in line)
    header = lines[start]
    sep = max([",", ";", "\t"], key=header.count)
    return pd.read_csv(
        io.StringIO("\n".join(lines[start:])), sep=sep, dtype=str, keep_default_na=False, on_bad_lines="skip"
    )


def read_export(path: Path) -> Export:
    df = _read_table(path)
    df.columns = [str(c).strip() for c in df.columns]
    first = df.get("First Name", pd.Series([""] * len(df)))
    last = df.get("Last Name", pd.Series([""] * len(df)))
    company = df.get("Company", pd.Series([""] * len(df)))
    rows = [
        Row(
            key=name_key(f, ln),
            company=company_key(c),
            raw_name=f"{f} {ln}".strip(),
            company_name=" ".join(str(c).split()) if company_key(c) else "",
        )
        for f, ln, c in zip(first, last, company, strict=True)
    ]
    return Export(file=path.name, aliases=owner_aliases(path.stem), rows=rows)


def read_exports(folder: Path) -> list[Export]:
    files = sorted(p for p in folder.iterdir() if p.suffix.lower() in {".csv", ".xlsx"})
    return [read_export(p) for p in files]
