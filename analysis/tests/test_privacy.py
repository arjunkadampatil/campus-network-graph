from pathlib import Path

from cng.privacy import hash_phrase, phrases_of_name, runs, scan

KEY = b"test-key"


def test_phrases_of_name():
    assert phrases_of_name("asha verma") == {"asha verma"}
    assert phrases_of_name("o'neil jean-luc") == {"o neil jean luc"}
    assert phrases_of_name("asha") == set()  # single words are too unspecific to scan for
    assert phrases_of_name("a b") == set()
    assert phrases_of_name("a b c d e f") == set()


def test_runs_cover_two_to_five_words():
    assert list(runs("One two, three!")) == ["one two", "two three", "one two three"]


def test_scan_finds_a_hashed_name_and_respects_the_allowlist(tmp_path: Path):
    hashes = {hash_phrase(KEY, "asha verma"), hash_phrase(KEY, "arjun kadam")}
    clean = tmp_path / "clean.ts"
    clean.write_text("const label = 'S001 lists S002';", encoding="utf-8")
    leak = tmp_path / "leak.json"
    leak.write_text('{"name": "Asha  VERMA"}', encoding="utf-8")
    author = tmp_path / "README.md"
    author.write_text("By Arjun Kadam.", encoding="utf-8")
    binary = tmp_path / "image.png"
    binary.write_bytes(b"asha verma")
    found = scan([clean, leak, author, binary], hashes, KEY)
    assert [(p.name, h) for p, h in found] == [("leak.json", hash_phrase(KEY, "asha verma"))]


def test_committed_hash_list_holds_only_hashes():
    path = Path(__file__).resolve().parents[2] / "privacy" / "name_hashes.txt"
    lines = path.read_text(encoding="utf-8").split()
    assert len(lines) > 1000
    assert all(len(h) == 32 and all(c in "0123456789abcdef" for c in h) for h in lines)
