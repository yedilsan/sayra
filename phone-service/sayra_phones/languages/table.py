"""A language whose phones are written in IPA and judged with lookup tables.

Russian and Kazakh use it. Their lexicon gives each word as IPA phones (``"rʲ"``,
``"ɐ"``, ``"ʂ"``), each with the letters of the word that spell it, so the app can colour
the written word sound by sound. How a heard ZIPA symbol is judged is set by three tables:

* ``accept``: for each expected phone (without ``ʲ``), the single heard symbols that
  count as that phone. Hard and soft consonants share one entry, so ``л`` heard as ``ль``
  (or the other way round) is never called a mistake: children often blur the two and
  ZIPA does not mark softness reliably.
* ``two_symbol``: phones that ZIPA writes as two symbols (``ц`` = t + s).
* ``reduced``: symbols that are a close, acceptable way of saying a phone (``i`` for
  ``j``). They cost a little in the alignment but count as correct.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .base import Language, LexiconEntry

SOFT = "ʲ"

# Every vowel symbol ZIPA can write (its vocabulary is in zipa_tokens.txt).
VOWEL_SYMBOLS = set("aeiouyæøœɐɑɒɔɘəɛɜɞɤɨɪɯɵɶʉʊʌʏ")

# Feedback in the language of the word. ``{exp}`` and ``{heard}`` are sound labels,
# ``{word}`` the word, ``{n}`` a number.
MESSAGE_KEYS = (
    "not_heard",
    "not_heard_tip",
    "all_correct",
    "substituted",
    "deleted",
    "more",
    "target_correct",
    "target_substituted",
    "target_deleted",
    "generic_tip",
)


@dataclass
class Tables:
    vowels: set[str]
    accept: dict[str, set[str]]
    two_symbol: dict[str, set[tuple[str, str]]] = field(default_factory=dict)
    reduced: dict[str, set[str]] = field(default_factory=dict)
    # Practice sound id (a letter, "р") -> the phones it stands for.
    sounds: dict[str, list[str]] = field(default_factory=dict)
    # Expected phone (without ʲ) -> letter label for feedback, when the word's own
    # letters are not known.
    phone_labels: dict[str, str] = field(default_factory=dict)
    # Heard IPA symbol -> letter label for feedback ("w" -> "у").
    heard_labels: dict[str, str] = field(default_factory=dict)
    tips: dict[str, str] = field(default_factory=dict)
    messages: dict[str, str] = field(default_factory=dict)
    free_insertions: set[str] = field(default_factory=lambda: {"ʔ"})
    # Expected phone (without ʲ) -> heard symbols that are a speech-therapy error for it
    # (с said as ш, р as л). Such a swap is reported unless ZIPA was really torn, even
    # when the error threshold would forgive other mistakes (see confidence.py).
    confusions: dict[str, set[str]] = field(default_factory=dict)
    # Expected vowels whose swap for another vowel (стол said as стул) is treated like
    # a confusion: any heard vowel outside accept[vowel] counts.
    strict_vowels: set[str] = field(default_factory=set)


def base_of(phone: str) -> str:
    """Phone without the softness mark: "rʲ" -> "r"."""
    return phone.replace(SOFT, "")


_GROUP = re.compile(r"^(?P<letters>[^=]*)=(?P<phones>.*)$")


def parse_groups(text: str) -> tuple[list[str], list[str]]:
    """Parse a hand-written pronunciation: ``"ч=ʂ т=t о=o"`` -> phones and letters.

    Each group is ``letters=phone`` or ``letters=phone+phone``; the letters of all groups
    joined must spell the word. A phone with no letters of its own gets ``""``.
    """
    phones: list[str] = []
    letters: list[str] = []
    for group in text.split():
        match = _GROUP.match(group)
        if not match:
            raise ValueError(f"bad pronunciation group {group!r} in {text!r}")
        for k, phone in enumerate(match.group("phones").split("+")):
            if phone:
                phones.append(phone)
                letters.append(match.group("letters") if k == 0 else "")
            elif k == 0 and phones:
                # "ь=" : a silent letter joins the sound before it.
                letters[-1] += match.group("letters")
    return phones, letters


class TableLanguage(Language):
    """Base for Russian and Kazakh. Subclasses set ``code``, ``tables`` and ``_g2p``."""

    code = ""
    tables: Tables

    def __init__(self) -> None:
        self._lexicon: dict[str, list[LexiconEntry]] = {}
        self._pairs: dict[tuple[str, str], list[str]] = {}
        for phone, pairs in self.tables.two_symbol.items():
            for pair in pairs:
                self._pairs.setdefault(pair, []).append(phone)
        self._classes: dict[str, set[str]] = {}
        for phone, symbols in self.tables.accept.items():
            for symbol in symbols:
                self._classes.setdefault(symbol, set()).add(phone)

    # --- lexicon -----------------------------------------------------------------

    @staticmethod
    def normalize(text: str) -> str:
        return text.strip().lower().replace("\u0301", "")

    @staticmethod
    def mark_stress(text: str) -> str:
        """Lower case, with a typed stress mark kept as a capital vowel: раке́та -> ракЕта.

        Card texts can carry the combining acute (U+0301) after the stressed vowel, so a
        Russian word missing from the lexicon can still be read by the rules.
        """
        out: list[str] = []
        for ch in text.strip().lower():
            if ch == "\u0301":
                if out:
                    out[-1] = out[-1].upper()
                continue
            out.append(ch)
        return "".join(out)

    def add_entry(self, word: str, variants: list[tuple[list[str], list[str]]]) -> None:
        entries = [LexiconEntry(phones=list(p), letters=list(l)) for p, l in variants]
        self._lexicon[self.normalize(word)] = entries

    @property
    def lexicon_size(self) -> int:
        return len(self._lexicon)

    @property
    def words(self) -> list[str]:
        return sorted(self._lexicon)

    def pronunciations(self, word: str) -> list[LexiconEntry]:
        """Every listed pronunciation of one word (the first is the main one)."""
        entries = self._lexicon.get(self.normalize(word))
        if entries:
            return entries
        try:
            generated = self._g2p(self.mark_stress(word))
        except ValueError:  # e.g. two stress marks in one word
            generated = None
        return [generated] if generated else []

    def _g2p(self, word: str) -> LexiconEntry | None:
        """Pronunciation from spelling for a word not in the lexicon, or None.

        ``word`` is lower case except for a vowel the card text marked as stressed.
        """
        return None

    def lookup(self, text: str) -> LexiconEntry | None:
        target = self.normalize(text)
        if target in self.tables.sounds:
            return LexiconEntry(phones=list(self.tables.sounds[target]), is_sound=True, letters=[target])
        words = text.split()
        if not words:
            return None
        parts = [self.pronunciations(w) for w in words]
        if any(not p for p in parts):
            return None
        if len(parts) == 1:
            main, *rest = parts[0]
            return LexiconEntry(phones=main.phones, letters=main.letters, variants=rest)
        phones: list[str] = []
        letters: list[str] = []
        for part in parts:
            phones += part[0].phones
            letters += part[0].letters or [""] * len(part[0].phones)
        return LexiconEntry(phones=phones, letters=letters)

    def sound_phones(self, sound: str) -> list[str] | None:
        phones = self.tables.sounds.get(self.normalize(sound))
        return list(phones) if phones else None

    # --- phones ------------------------------------------------------------------

    def strip(self, phone: str) -> str:
        return phone

    def target_key(self, phone: str) -> str:
        # Practising р also checks рь: hard and soft are judged as one sound.
        return base_of(phone)

    def is_vowel(self, phone: str) -> bool:
        return phone in self.tables.vowels

    def phone_ipa(self, phone: str) -> str:
        return phone

    def symbol_classes(self, symbol: str) -> set[str]:
        out: set[str] = set()
        for phone in self._classes.get(symbol, set()):
            out.add(phone)
            if phone not in self.tables.vowels:
                out.add(phone + SOFT)
        return out

    def symbol_is_vowel(self, symbol: str) -> bool:
        return symbol in VOWEL_SYMBOLS

    def is_confusion(self, expected: str, heard: str | None) -> bool:
        if not heard:
            return False
        from ..phones import merge_tokens

        segs = merge_tokens(list(heard))
        heard_bases = {seg.base for seg in segs}
        base = base_of(expected)
        if heard_bases & self.tables.confusions.get(base, set()):
            return True
        if base in self.tables.strict_vowels:
            accepted = self.tables.accept.get(base, {base})
            return any(h in VOWEL_SYMBOLS and h not in accepted for h in heard_bases)
        return False

    def two_symbol_forms(self, phone: str) -> set[tuple[str, str]]:
        forms = set(self.tables.two_symbol.get(base_of(phone), set()))
        if SOFT in phone and not self.is_vowel(phone):
            # A soft consonant is often heard as the hard one plus j: кухня = /kuxnja/.
            base = base_of(phone)
            forms |= {(symbol, "j") for symbol in self.tables.accept.get(base, {base})}
        return forms

    def two_symbol_phone(self, a: str, b: str) -> str | None:
        phones = self._pairs.get((a, b))
        return phones[0] if phones else None

    def heard_classes(self, ipa: str) -> set[str]:
        from ..phones import merge_tokens

        segs = merge_tokens(list(ipa))
        if len(segs) == 2:
            phones = self._pairs.get((segs[0].base, segs[1].base))
            if phones:
                return set(phones)
        out: set[str] = set()
        for seg in segs:
            out |= self.symbol_classes(seg.base)
        return out

    def reduced_forms(self, phone: str) -> set[str]:
        return set(self.tables.reduced.get(base_of(phone), set()))

    def accepted_symbols(self, phone: str) -> set[str]:
        base = base_of(phone)
        out = set(self.tables.accept.get(base, set()))
        out |= self.reduced_forms(phone)
        out |= {a for a, _ in self.two_symbol_forms(phone)}
        return out

    def free_insertions(self) -> set[str]:
        return self.tables.free_insertions

    # --- feedback ----------------------------------------------------------------

    def message(self, key: str) -> str | None:
        return self.tables.messages.get(key)

    def sound_label(self, phone: str, letters: str | None = None) -> str:
        if letters:
            return letters.lower()
        base = base_of(phone)
        label = self.tables.phone_labels.get(base)
        if label is None:
            return f"/{phone}/"
        return label + ("ь" if phone.endswith(SOFT) and self.code == "ru" else "")

    def heard_label(self, ipa: str | None) -> str:
        if not ipa:
            return ""
        from ..phones import merge_tokens

        segs = merge_tokens(list(ipa))
        if len(segs) == 2:
            pair = self.tables.heard_labels.get(segs[0].base + segs[1].base)
            if pair:
                return pair
        out = ""
        for seg in segs:
            label = self.tables.heard_labels.get(seg.base)
            if label is None:
                return f"/{ipa}/"
            out += label
            if SOFT in seg.modifiers and self.code == "ru" and seg.base not in VOWEL_SYMBOLS:
                out += "ь"
        return out

    def tip(self, phone: str) -> str:
        tip = self.tables.tips.get(base_of(phone))
        if tip:
            return tip
        return self.tables.messages["generic_tip"].format(exp=self.sound_label(phone))
