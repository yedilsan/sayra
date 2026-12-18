"""What a language module must provide. Add a language by subclassing ``Language``
(or ``table.TableLanguage`` for one written in IPA, as Russian and Kazakh are)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass
class LexiconEntry:
    phones: list[str]
    # True when the target is a single sound ("r", "sh"), not a word.
    is_sound: bool = False
    # Letters of the word that spell each phone ("" for a phone that shares the letters
    # before it, as й in я = j + a). None when unknown (English).
    letters: list[str] | None = None
    # Other accepted pronunciations; the one closest to what was heard is scored.
    variants: list["LexiconEntry"] = field(default_factory=list)


class Language(ABC):
    code: str

    @abstractmethod
    def lookup(self, text: str) -> LexiconEntry | None: ...

    @abstractmethod
    def strip(self, phone: str) -> str:
        """Phone without stress or other markers, as used for comparison."""

    @abstractmethod
    def is_vowel(self, phone: str) -> bool: ...

    @abstractmethod
    def phone_ipa(self, phone: str) -> str: ...

    @abstractmethod
    def symbol_classes(self, symbol: str) -> set[str]:
        """Expected phones that one heard IPA base symbol counts as."""

    @abstractmethod
    def symbol_is_vowel(self, symbol: str) -> bool: ...

    def sound_phones(self, sound: str) -> list[str] | None:
        """Phones of a practice sound id ("r", "sh"), or None if the language lacks it."""
        return None

    def is_confusion(self, expected: str, heard: str | None) -> bool:
        """Heard sound is a typical speech error for the expected one (с as ш)."""
        return False

    def two_symbol_forms(self, phone: str) -> set[tuple[str, str]]:
        return set()

    def two_symbol_phone(self, a: str, b: str) -> str | None:
        """The phone that two heard symbols spell together (e.g. t + ʃ = CH), if any."""
        return None

    def heard_classes(self, ipa: str) -> set[str]:
        """Phones that a heard IPA string (one or two segments) counts as."""
        from ..phones import merge_tokens

        segs = merge_tokens(list(ipa))
        if len(segs) == 2:
            pair = self.two_symbol_phone(segs[0].base, segs[1].base)
            if pair:
                return {pair}
        out: set[str] = set()
        for seg in segs:
            out |= self.symbol_classes(seg.base)
        return out

    def reduced_forms(self, phone: str) -> set[str]:
        return set()

    def accepted_symbols(self, phone: str) -> set[str]:
        """Single ZIPA tokens whose probability counts as evidence for ``phone``.

        Used by ``confidence.py`` to ask how likely the model thought the expected sound
        was. Without it a language simply gets no confidence values.
        """
        return set()

    def free_insertions(self) -> set[str]:
        return set()

    def is_rhotic_target(self, phone: str) -> bool:
        return False

    def rhotic_vowel_phone(self, phone: str) -> bool:
        return False

    @abstractmethod
    def tip(self, phone: str) -> str: ...

    # --- feedback in the word's language (English defaults) ------------------------

    def target_key(self, phone: str) -> str:
        """What must match for a phone to be the practice sound (``strip`` by default)."""
        return self.strip(phone)

    def message(self, key: str) -> str | None:
        """Feedback template for ``key`` (see table.MESSAGE_KEYS), or None for English."""
        return None

    def sound_label(self, phone: str, letters: str | None = None) -> str:
        """How an expected sound is named in feedback: "/ɹ/" in English."""
        return f"/{self.phone_ipa(phone)}/"

    def heard_label(self, ipa: str | None) -> str:
        """How a heard sound is named in feedback: "/w/" in English."""
        return f"/{ipa}/"
