"""Privacy scan: proves that no name from the raw exports appears in the repository or the built site.

The committed list holds keyed hashes (HMAC-SHA256) of every name, never the names. The key is a
secret (CNG_SCAN_KEY, a GitHub Actions secret in CI), so the list can't be used to test guesses.
The scan breaks each file into runs of 2 to 5 words and checks the hash of every run.
"""

from __future__ import annotations

import hashlib
import hmac
import re
import subprocess
from collections.abc import Iterable, Iterator
from pathlib import Path

WORD = re.compile(r"[^\W\d_]+", re.UNICODE)
MAX_WORDS = 5
# The author's own name appears in the README and footer by design.
OWNER_ALLOWLIST = {"arjun kadam"}
TEXT_SUFFIXES = {
    ".py",
    ".ts",
    ".tsx",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".md",
    ".html",
    ".css",
    ".svg",
    ".txt",
    ".yml",
    ".yaml",
    ".toml",
    ".cfg",
    ".ini",
    ".ipynb",
    ".csv",
    ".map",
    ".xml",
    ".example",
    "",
}


def words(text: str) -> list[str]:
    return WORD.findall(text.casefold())


def phrases_of_name(key: str) -> set[str]:
    """The phrase the scan looks for: a name of at least two words with enough letters to be specific."""
    w = words(key)
    if len(w) < 2 or len(w) > MAX_WORDS or sum(len(x) >= 2 for x in w) < 2 or len("".join(w)) < 6:
        return set()
    return {" ".join(w)}


def hash_phrase(key: bytes, phrase: str) -> str:
    return hmac.new(key, phrase.encode("utf-8"), hashlib.sha256).hexdigest()[:32]


def runs(text: str) -> Iterator[str]:
    w = words(text)
    for n in range(2, MAX_WORDS + 1):
        for i in range(len(w) - n + 1):
            yield " ".join(w[i : i + n])


def pdf_text(path: Path) -> str:
    from pypdf import PdfReader

    return "\n".join(page.extract_text() or "" for page in PdfReader(path).pages)


def file_text(path: Path) -> str | None:
    if path.suffix.lower() == ".pdf":
        return pdf_text(path)
    if path.suffix.lower() not in TEXT_SUFFIXES:
        return None
    return path.read_text(encoding="utf-8", errors="ignore")


def scan(paths: Iterable[Path], hashes: set[str], key: bytes) -> list[tuple[Path, str]]:
    """Files containing a hashed name, with the matching hash (never the phrase itself)."""
    found = []
    for path in paths:
        text = file_text(path)
        if not text:
            continue
        seen = set()
        for phrase in runs(text):
            if phrase in OWNER_ALLOWLIST:
                continue
            h = hash_phrase(key, phrase)
            if h in hashes and h not in seen:
                seen.add(h)
                found.append((path, h))
    return found


def tracked_files(root: Path) -> list[Path]:
    out = subprocess.run(["git", "ls-files", "-z"], cwd=root, capture_output=True, check=True).stdout
    return [root / p for p in out.decode("utf-8").split("\0") if p]


def built_files(folder: Path) -> list[Path]:
    return [p for p in folder.rglob("*") if p.is_file()] if folder.exists() else []
