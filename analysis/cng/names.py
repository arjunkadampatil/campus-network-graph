"""Name normalisation.

LinkedIn exports carry names exactly as people typed them: mixed case, extra spaces,
emojis, honorifics, credentials after a comma and placeholder last names such as ".".
Two rows refer to the same node only if their normalised keys are equal.
"""

from __future__ import annotations

import re
import unicodedata

HONORIFICS = {"dr", "mr", "mrs", "ms", "miss", "er", "prof", "ca", "adv", "sir"}
PLACEHOLDER_LAST = {"", ".", "..", "-", "_", "no-lastname", "nolastname", "na", "n/a"}
# Treated as missing: LinkedIn shows these for people who hide their name.
HIDDEN = {"linkedin member", "unknown", "first name last name"}  # the last is a header row pasted into data

_KEEP = re.compile(r"[^\w\s'\-.]", re.UNICODE)
_SPACE = re.compile(r"\s+")


def _strip_symbols(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    out = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat.startswith("S") or cat in {"Cf", "Cs", "Co", "Cn"}:
            out.append(" ")  # emojis, pictographs, zero-width joiners
        else:
            out.append(ch)
    return "".join(out)


def clean_part(part: object) -> str:
    """One name field, cleaned of symbols and surrounding punctuation."""
    if part is None:
        return ""
    text = str(part)
    if text.strip().lower() in {"nan", "none"}:
        return ""
    text = re.split(r"[,|]", text)[0]  # "Name, MBA" and "Name | headline" -> "Name"
    text = _strip_symbols(text).replace("_", " ")
    text = re.sub(r"\(.*?\)", " ", text)  # "(She/Her)", nicknames
    text = _KEEP.sub(" ", text)
    text = _SPACE.sub(" ", text).strip(" .-'")
    return text


def name_key(first: object, last: object = "") -> str | None:
    """Normalised key for a person, or None if no usable name is left."""
    first_c, last_c = clean_part(first), clean_part(last)
    if last_c.lower() in PLACEHOLDER_LAST:
        last_c = ""
    words = f"{first_c} {last_c}".casefold().split()
    while words and words[0].rstrip(".") in HONORIFICS and len(words) > 1:
        words.pop(0)
    words = [w.strip(".'-") for w in words]
    words = [w for w in words if w]
    key = " ".join(words)
    if not key or key in HIDDEN or not any(ch.isalpha() for ch in key):
        return None
    return key


def company_key(company: object) -> str | None:
    text = clean_part(company).casefold()
    text = re.sub(r"\b(pvt|private|ltd|limited|inc|llp|llc|co)\b\.?", " ", text)
    text = _SPACE.sub(" ", text).strip(" .-&")
    if not text or text in {"nan", "none", "-", "na", "self employed", "self-employed", "freelance", "student"}:
        return None
    return text
