import pytest

from cng.load import owner_aliases
from cng.names import company_key, name_key


@pytest.mark.parametrize(
    ("first", "last", "key"),
    [
        ("Asha", "Verma", "asha verma"),
        ("  ASHA ", " verma  ", "asha verma"),
        ("Asha", ".", "asha"),
        ("Asha", "NO-LASTNAME", "asha"),
        ("Asha 🚀", "Verma ✨", "asha verma"),
        ("Dr. Asha", "Verma", "asha verma"),
        ("Asha", "Verma, MBA", "asha verma"),
        ("Asha", "Verma (She/Her)", "asha verma"),
        ("Asha", "Verma | Data", "asha verma"),
        ("Asha\u200d", "Verma", "asha verma"),
        ("LinkedIn", "Member", None),
        ("First Name", "Last Name", None),
        ("", "", None),
        ("🙂", ".", None),
        ("nan", "nan", None),
        ("Ásha", "Vérma", "ásha vérma"),
    ],
)
def test_name_key(first, last, key):
    assert name_key(first, last) == key


def test_dr_alone_is_kept_as_a_name():
    assert name_key("Dr", "") == "dr"


def test_company_key():
    assert company_key("Acme Pvt. Ltd.") == "acme"
    assert company_key("  ACME  ") == "acme"
    assert company_key("Self-employed") is None
    assert company_key("") is None


@pytest.mark.parametrize(
    ("stem", "aliases"),
    [
        ("Asha_Verma - Asha Verma", ["asha verma"]),
        ("Asha_Verma - ASHA VERMA", ["asha verma"]),
        ("Connections - Asha Verma", ["asha verma"]),
        ("Asha_Verma - Asha NO-LASTNAME", ["asha verma"]),
        ("AshaRaniVerma - Asha Verma", ["asha verma", "asha rani verma"]),
        ("Asha_Verma", ["asha verma"]),
        ("linkedin list - Asha", ["asha"]),
        ("Asha Verma Connections-1 - Asha Verma", ["asha verma"]),
    ],
)
def test_owner_aliases(stem, aliases):
    assert owner_aliases(stem) == aliases
