"""Fails if any name from the raw exports appears in a tracked file or in the built site.

Usage: python privacy_scan.py [--dist ../web/dist]
Needs CNG_SCAN_KEY (from .env locally, from a repository secret in CI).
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from cng.privacy import built_files, scan, tracked_files

ROOT = Path(__file__).resolve().parent.parent
FORBIDDEN_TRACKED = ("raw/", "data/", "analysis/private/")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", type=Path, default=ROOT / "web" / "dist")
    args = parser.parse_args()
    load_dotenv(ROOT / ".env")
    key = os.environ.get("CNG_SCAN_KEY")
    if not key:
        print("CNG_SCAN_KEY is not set: cannot run the privacy scan.", file=sys.stderr)
        return 2

    hashes = set((ROOT / "privacy" / "name_hashes.txt").read_text(encoding="utf-8").split())
    tracked = tracked_files(ROOT)
    bad_paths = [p for p in tracked if p.relative_to(ROOT).as_posix().startswith(FORBIDDEN_TRACKED)]
    bad_paths += [
        p
        for p in tracked
        if p.suffix.lower() in {".csv", ".xlsx"} and not p.relative_to(ROOT).as_posix().startswith("web/public/sample/")
    ]
    bad_paths += [p for p in tracked if p.name == "cleaned_connections.json"]
    files = [p for p in tracked if p.name != "name_hashes.txt"] + built_files(args.dist)
    found = scan(files, hashes, key.encode())

    for p in bad_paths:
        print(f"FORBIDDEN FILE TRACKED: {p.relative_to(ROOT)}")
    for path, h in found:
        print(f"NAME FOUND: {path.relative_to(ROOT) if path.is_relative_to(ROOT) else path} (hash {h})")
    dist_count = len(built_files(args.dist))
    print(f"scanned {len(files)} files ({dist_count} from the built site) against {len(hashes)} name hashes")
    if not dist_count:
        print("note: no built site found; build web/ first to scan the bundle")
    return 1 if found or bad_paths else 0


if __name__ == "__main__":
    sys.exit(main())
