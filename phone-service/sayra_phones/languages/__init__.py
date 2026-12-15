"""Language registry. Only English is implemented; ru, kk and ja are planned."""

from __future__ import annotations

from .base import Language, LexiconEntry
from .en import English

SUPPORTED = ("en",)
PLANNED = ("ru", "kk", "ja")

# The app sends KZ for Kazakh; ISO 639-1 is kk.
ALIASES = {"kz": "kk"}


def normalize_code(code: str) -> str:
    code = code.strip().lower()
    return ALIASES.get(code, code)


__all__ = ["Language", "LexiconEntry", "English", "SUPPORTED", "PLANNED", "normalize_code"]
