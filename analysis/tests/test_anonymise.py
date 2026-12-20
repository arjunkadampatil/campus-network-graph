import json
import os
import re
import subprocess
import sys
from pathlib import Path

ANALYSIS = Path(__file__).resolve().parents[1]
NAMES = [
    "Qorvin Talmeer",
    "Zephyra Moltane",
    "Brixel Vantoor",
    "Ulmira Fenwhistle",
    "Ondrel Kasparu",
    "Yselde Marrowby",
]


def test_anonymise_writes_no_names(tmp_path):
    raw = tmp_path / "exports"
    raw.mkdir()
    rows = {
        "Qorvin_Talmeer - Qorvin Talmeer": [
            "Zephyra,Moltane,Acme",
            "Brixel,Vantoor,Acme",
            "Ondrel,Kasparu,",
            "Ondrel,Kasparu,Beta",
        ],
        "Zephyra_Moltane - Zephyra Moltane": ["Qorvin,Talmeer,Acme", "Ulmira,Fenwhistle,Gamma", "Zephyra,Moltane,"],
        "Brixel_Vantoor - Brixel Vantoor": ["Yselde,Marrowby,Acme", "Qorvin,Talmeer,"],
    }
    for stem, lines in rows.items():
        (raw / f"{stem}.csv").write_text("First Name,Last Name,Company\n" + "\n".join(lines) + "\n", encoding="utf-8")
    out, hashes = tmp_path / "anon.json", tmp_path / "hashes.txt"
    env = os.environ | {"CNG_SALT": "s" * 16, "CNG_SCAN_KEY": "k" * 16}
    cmd = [sys.executable, "anonymise.py", "--raw", str(raw), "--out", str(out), "--hashes", str(hashes)]
    subprocess.run(cmd, cwd=ANALYSIS, env=env, check=True, capture_output=True)

    text = out.read_text(encoding="utf-8") + hashes.read_text(encoding="utf-8")
    for name in NAMES:
        for part in name.lower().split():
            assert not re.search(rf"\b{part}\b", text.lower())
    anon = json.loads(out.read_text(encoding="utf-8"))
    assert sorted(anon["students"]) == ["S001", "S002", "S003"]
    assert anon["quality"]["self_loops"] == 1
    assert anon["quality"]["duplicate_rows_within_export"] == 1  # "Ondrel Kasparu" twice in one export
    targets = {t for _, t, _ in anon["edges"]}
    assert {t for t in targets if t.startswith("M")} == {"M00001", "M00002", "M00003"}
    assert sum(1 for s, t, _ in anon["edges"] if t.startswith("S")) == 4
    assert anon["nodes"][next(t for s, t, n in anon["edges"] if n == 2)][0] == 2
    assert len(hashes.read_text().split()) == len(NAMES)

    # Same salt, same IDs.
    first = out.read_text(encoding="utf-8")
    subprocess.run(cmd, cwd=ANALYSIS, env=env, check=True, capture_output=True)
    assert out.read_text(encoding="utf-8") == first


def test_company_display_name_matches_the_grouped_key():
    from collections import Counter

    from anonymise import display_name

    spellings = Counter({"Northwind Institute, East Campus": 9, "Northwind Institute": 2})
    assert display_name("northwind institute", spellings) == "Northwind Institute"
    assert display_name("fabrikam r d india", Counter({"Fabrikam R&D India": 1})) == "Fabrikam R&D India"
    assert display_name("contoso", Counter({"Contoso (Labs)": 4})) == "Contoso"
    assert display_name("tailspin toys", Counter({"tailspin-toys!": 1})) == "tailspin-toys!"
    assert display_name("wide world", Counter({"Wide World, Remote": 2})) == "Wide World"
