import pandas as pd

from cng.load import read_export, read_exports


def test_csv_variants(tmp_path):
    (tmp_path / "A_One - A One.csv").write_text(
        "First Name,Last Name,Company,,\nB,Two,Acme,,\nC,Three,,,\n", encoding="utf-8"
    )
    (tmp_path / "B_Two - B Two.csv").write_text("First Name;Last Name;Company\nA;One;Acme\n", encoding="utf-8")
    (tmp_path / "C_Three - C Three.csv").write_bytes("First Name,Last Name,Company\nZ\xe9,Four,\n".encode("latin1"))
    pd.DataFrame({"First Name": ["A"], "Last Name": ["One"], "Company": ["Beta"]}).to_excel(
        tmp_path / "D_Four - D Four.xlsx", index=False
    )
    (tmp_path / "notes.txt").write_text("ignored")
    exports = read_exports(tmp_path)
    assert [e.file for e in exports] == [
        "A_One - A One.csv",
        "B_Two - B Two.csv",
        "C_Three - C Three.csv",
        "D_Four - D Four.xlsx",
    ]
    assert [r.key for r in exports[0].rows] == ["b two", "c three"]
    assert exports[0].rows[0].company == "acme"
    assert [r.key for r in exports[1].rows] == ["a one"]
    assert [r.key for r in exports[2].rows] == ["zé four"]
    assert exports[3].rows[0].company == "beta"


def test_preamble_lines_are_skipped(tmp_path):
    p = tmp_path / "E_Five - E Five.csv"
    p.write_text(
        'Notes:\n"Some note"\n\nFirst Name,Last Name,URL,Email Address,Company,Position,Connected On\nF,Six,,,Acme,Dev,01 Jan 2024\n',
        encoding="utf-8",
    )
    assert [r.key for r in read_export(p).rows] == ["f six"]
