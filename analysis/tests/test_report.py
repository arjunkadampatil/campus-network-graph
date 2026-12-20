import json
from pathlib import Path

from cng.report import write_report

RESULTS = Path(__file__).resolve().parents[2] / "web" / "src" / "data" / "results.json"


def test_report_states_the_published_numbers(tmp_path):
    results = json.loads(RESULTS.read_text(encoding="utf-8"))
    out = tmp_path / "results.md"
    write_report(results, out)
    text = out.read_text(encoding="utf-8")
    assert text.startswith("# Results")
    for section in ["Name collisions", "Student graph", "Small-world test", "Random walks vs BFS"]:
        assert f"## {section}" in text
    assert f"{results['reciprocity']['mutual_pairs']:,} mutual" in text
    assert f"σ = {results['small_world']['sigma']:.4f}" in text
    assert f"{results['overview']['students']} nodes" in text
