"""Language registry. English, Russian and Kazakh are implemented; ja is planned."""

from __future__ import annotations

from .base import Language, LexiconEntry
from .en import English
from .kk import Kazakh
from .ru import Russian

SUPPORTED = ("en", "ru", "kk")
PLANNED = ("ja",)

# The app sends KZ for Kazakh; ISO 639-1 is kk.
ALIASES = {"kz": "kk"}


def normalize_code(code: str) -> str:
    code = code.strip().lower()
    return ALIASES.get(code, code)


__all__ = [
    "Language",
    "LexiconEntry",
    "English",
    "Russian",
    "Kazakh",
    "SUPPORTED",
    "PLANNED",
    "normalize_code",
]
