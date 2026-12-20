"""Turns the raw LinkedIn exports into an anonymised graph. Runs only on the author's machine.

Reads the exports from the original assignment folder, which stays outside this repository
(its data/ folder, given by --raw or CNG_RAW_DIR in .env, with cleaned_connections.json next
to it), and the salt in .env (gitignored). Writes
analysis/private/anon.json (gitignored). Nothing written here contains a name:
students become S001.., everyone else M00001.., numbered in the order of a salted
HMAC so the numbering reveals nothing (not even alphabetical order).

Also writes privacy/name_hashes.txt (committed): keyed hashes of every name, which the
privacy scan in CI uses to prove no name has leaked into the repository or the site.

Usage: python anonymise.py [--raw <assignment folder>/data]
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import re
from collections import Counter, defaultdict
from pathlib import Path

from dotenv import load_dotenv

from cng.load import read_exports
from cng.names import name_key
from cng.privacy import OWNER_ALLOWLIST, hash_phrase, phrases_of_name

ROOT = Path(__file__).resolve().parent.parent
COMPANY_MIN_PEOPLE = 10


def _hmac(key: bytes, text: str) -> str:
    return hmac.new(key, text.encode("utf-8"), hashlib.sha256).hexdigest()


def display_name(key: str, spellings: Counter) -> str:
    """The most common spelling that says exactly what the key groups (so "X, Campus" never labels all of X)."""
    bare = re.sub(r"\W", "", key)
    for spelling, _ in spellings.most_common():
        for candidate in (spelling, re.sub(r"\s*\([^)]*\)", "", spelling).strip()):
            if re.sub(r"\W", "", candidate.casefold()) == bare:
                return candidate
    return key.title()


def naive_key(raw: str) -> str:
    """What v1 did: replace underscores, collapse spaces, capitalise words."""
    return " ".join(w.capitalize() for w in raw.replace("_", " ").split()).casefold()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", type=Path, help="folder of raw exports (default: CNG_RAW_DIR from .env)")
    parser.add_argument("--out", type=Path, default=ROOT / "analysis" / "private" / "anon.json")
    parser.add_argument("--hashes", type=Path, default=ROOT / "privacy" / "name_hashes.txt")
    args = parser.parse_args()

    load_dotenv(ROOT / ".env")
    if args.raw is None:
        if not os.environ.get("CNG_RAW_DIR"):
            parser.error("give --raw or set CNG_RAW_DIR in .env")
        args.raw = Path(os.environ["CNG_RAW_DIR"])
    if args.raw.resolve().is_relative_to(ROOT):
        parser.error("the raw exports must stay outside the repository folder")
    salt = os.environ["CNG_SALT"].encode()
    scan_key = os.environ["CNG_SCAN_KEY"].encode()

    exports = read_exports(args.raw)

    # Students, numbered by salted hash of their file.
    order = sorted(range(len(exports)), key=lambda i: _hmac(salt, "student:" + exports[i].file))
    sid = {i: f"S{n + 1:03d}" for n, i in enumerate(order)}

    alias_owners: dict[str, set[int]] = defaultdict(set)
    for i, e in enumerate(exports):
        for a in e.aliases:
            alias_owners[a].add(i)
    shared_aliases = {a for a, owners in alias_owners.items() if len(owners) > 1}
    student_of = {a: next(iter(o)) for a, o in alias_owners.items() if len(o) == 1}

    # Quality counters.
    q = Counter()
    naive_keys, new_keys = set(), set()
    symbol = re.compile(r"[^\w\s'.,\-()|]", re.UNICODE)

    edges: dict[tuple[int, str], int] = {}  # (student index, target key) -> rows
    person_companies: dict[str, set[str]] = defaultdict(set)
    company_people: dict[str, set[str]] = defaultdict(set)
    company_spelling: dict[str, Counter] = defaultdict(Counter)
    for i, e in enumerate(exports):
        own = set(e.aliases)
        for r in e.rows:
            q["rows"] += 1
            if symbol.search(r.raw_name):
                q["rows_with_symbols"] += 1
            nk = naive_key(r.raw_name)
            if nk:
                naive_keys.add(nk)
            if r.key is None:
                q["rows_unusable"] += 1
                continue
            new_keys.add(r.key)
            if nk != r.key:
                q["rows_changed_by_normalisation"] += 1
            if r.key in own:
                q["self_loops"] += 1
                continue
            if r.key in shared_aliases:
                q["rows_ambiguous_student_name"] += 1
            edges[(i, r.key)] = edges.get((i, r.key), 0) + 1
            if r.company:
                person_companies[r.key].add(r.company)
                company_people[r.company].add(r.key)
                company_spelling[r.company][r.company_name] += 1
    q["naive_unique_names"] = len(naive_keys)
    q["normalised_unique_names"] = len(new_keys)
    q["duplicate_rows_within_export"] = sum(k - 1 for k in edges.values())

    # Everyone who is not a student gets an M id, numbered by salted hash of the name.
    others = sorted({k for (_, k) in edges if k not in student_of}, key=lambda k: _hmac(salt, "person:" + k))
    mid = {k: f"M{n + 1:05d}" for n, k in enumerate(others)}

    def node_of(key: str) -> str:
        return sid[student_of[key]] if key in student_of else mid[key]

    max_rows: dict[str, int] = defaultdict(int)
    for (_, k), n in edges.items():
        max_rows[k] = max(max_rows[k], n)

    out = {
        "students": [sid[i] for i in order],
        "edges": [
            [sid[i], node_of(k), n]
            for (i, k), n in sorted(edges.items(), key=lambda x: (sid[x[0][0]], node_of(x[0][1])))
        ],
        # Per target node: the most rows with this name in one export (>= 2 proves a collision),
        # and how many different companies appear next to the name across all exports.
        "nodes": {node_of(k): [max_rows[k], len(person_companies.get(k, ()))] for k in sorted(max_rows, key=node_of)},
        "student_name_shared_by_two_students": len(shared_aliases),
        "students_found_as_connections": len({student_of[k] for (_, k) in edges if k in student_of}),
        "quality": dict(q),
        "v1": {"students": None, "rows": None, "unique_names": None},
        "companies": sorted(
            (
                [display_name(c, company_spelling[c]), len(p)]
                for c, p in company_people.items()
                if len(p) >= COMPANY_MIN_PEOPLE
            ),
            key=lambda x: (-x[1], x[0]),
        ),
        "companies_total": len(company_people),
        "rows_with_company": sum(1 for e in exports for r in e.rows if r.key and r.company),
    }

    v1 = args.raw.parent / "cleaned_connections.json"
    if v1.exists():
        d = json.loads(v1.read_text(encoding="utf-8"))
        out["v1"] = {
            "students": len(d),
            "rows": sum(map(len, d.values())),
            "unique_names": len({n for v in d.values() for n in v}),
        }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out), encoding="utf-8")

    # Keyed hashes of every name (and student alias) for the privacy scan.
    phrases = set()
    for k in new_keys | set(alias_owners):
        phrases |= phrases_of_name(k)
    for e in exports:
        for r in e.rows:
            if r.raw_name:
                k = name_key(r.raw_name)
                if k:
                    phrases |= phrases_of_name(k)
    phrases -= OWNER_ALLOWLIST
    hashes = sorted(hash_phrase(scan_key, p) for p in phrases)
    args.hashes.parent.mkdir(parents=True, exist_ok=True)
    args.hashes.write_text("\n".join(hashes) + "\n", encoding="utf-8")

    print(f"{len(exports)} students, {len(mid)} other people, {len(edges)} edges; {len(hashes)} name hashes")


if __name__ == "__main__":
    main()
