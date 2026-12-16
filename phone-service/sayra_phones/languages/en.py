"""English: CMUdict phones (ARPAbet, 39 phones) and how ZIPA's IPA output maps onto them."""

from __future__ import annotations

import os
import re
from pathlib import Path

from .base import Language, LexiconEntry

VOWELS = {
    "AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY",
    "IH", "IY", "OW", "OY", "UH", "UW",
}

# How each expected phone is shown to people. AH0 / ER0 (unstressed) get the schwa forms.
PHONE_IPA = {
    "AA": "ɑ", "AE": "æ", "AH": "ʌ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ",
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "EH": "ɛ", "ER": "ɝ",
    "EY": "eɪ", "F": "f", "G": "ɡ", "HH": "h", "IH": "ɪ", "IY": "i",
    "JH": "dʒ", "K": "k", "L": "l", "M": "m", "N": "n", "NG": "ŋ",
    "OW": "oʊ", "OY": "ɔɪ", "P": "p", "R": "ɹ", "S": "s", "SH": "ʃ",
    "T": "t", "TH": "θ", "UH": "ʊ", "UW": "u", "V": "v", "W": "w",
    "Y": "j", "Z": "z", "ZH": "ʒ",
}
UNSTRESSED_IPA = {"AH": "ə", "ER": "ɚ"}

# Which English phone(s) a single ZIPA base symbol counts as. A set means "any of these".
SYMBOL_CLASSES: dict[str, set[str]] = {
    # vowels
    "i": {"IY"}, "ɪ": {"IH"}, "ɨ": {"IH"}, "e": {"EY", "EH"}, "ɛ": {"EH"},
    "æ": {"AE"}, "a": {"AA"}, "ɑ": {"AA"}, "ɒ": {"AA", "AO"}, "ɔ": {"AO"},
    "o": {"OW"}, "ʊ": {"UH"}, "u": {"UW"}, "ʉ": {"UW"}, "ʌ": {"AH"},
    "ə": {"AH"}, "ɐ": {"AH"}, "ɘ": {"AH"}, "ɜ": {"ER"}, "ɵ": {"OW"},
    # consonants
    "b": {"B"}, "d": {"D"}, "ð": {"DH"}, "f": {"F"}, "g": {"G"}, "ɡ": {"G"},
    "h": {"HH"}, "ɦ": {"HH"}, "ç": {"HH"}, "k": {"K"}, "l": {"L"}, "ɫ": {"L"},
    "m": {"M"}, "n": {"N"}, "ŋ": {"NG"}, "p": {"P"}, "ɹ": {"R"}, "ɻ": {"R"},
    "r": {"R"}, "s": {"S"}, "ʃ": {"SH"}, "t": {"T"}, "θ": {"TH"}, "v": {"V"},
    "w": {"W"}, "ʍ": {"W"}, "j": {"Y"}, "z": {"Z"}, "ʒ": {"ZH"},
    # allophones that are normal in American English
    "ɾ": {"T", "D"},  # flap in "water", "ladder"
    "ʔ": {"T"},  # glottal stop in "button"
}

# Expected phones that ZIPA may write as two symbols.
TWO_SYMBOL_FORMS: dict[str, set[tuple[str, str]]] = {
    "CH": {("t", "ʃ")},
    "JH": {("d", "ʒ")},
    "AY": {("a", "ɪ"), ("ɑ", "ɪ"), ("a", "i"), ("ʌ", "ɪ")},
    "AW": {("a", "ʊ"), ("ɑ", "ʊ"), ("æ", "ʊ"), ("a", "u")},
    "EY": {("e", "ɪ"), ("e", "i"), ("ɛ", "ɪ")},
    "OW": {("o", "ʊ"), ("ə", "ʊ"), ("o", "u"), ("ɔ", "ʊ")},
    "OY": {("ɔ", "ɪ"), ("o", "ɪ"), ("ɔ", "i")},
    "ER": {("ə", "ɹ"), ("ɜ", "ɹ"), ("ʌ", "ɹ"), ("ɝ", "ɹ")},
}

PAIR_TO_PHONE = {pair: phone for phone, pairs in TWO_SYMBOL_FORMS.items() for pair in pairs}

# Single symbols that are an acceptable (if reduced) way to say a two-part phone.
REDUCED_FORMS: dict[str, set[str]] = {
    "AY": {"a", "ɑ"},
    "AW": {"a", "æ"},
    "OY": {"ɔ"},
    "EY": {"e"},
    "OW": {"o"},
}

# Unstressed vowels that are normally said as a weak "uh" or "ih".
UNSTRESSED_REDUCIBLE = {"AH0", "IH0", "UH0", "EH0"}
REDUCED_VOWELS = {"ə", "ɪ", "ɨ", "ɐ", "ʌ", "ɘ"}

# Vowels that, with the rhotic hook (ə˞, ɜ˞), are the ER sound.
RHOTIC_SCHWAS = {"ə", "ɜ", "ʌ", "ɐ"}

# Symbols that may appear anywhere without counting as an extra sound.
FREE_INSERTIONS = {"ʔ"}

# What a child is asked to say when the target is a single sound, not a word.
SOUND_TARGETS = {
    "r": ["R"], "sh": ["SH"], "l": ["L"], "s": ["S"], "th": ["TH"],
    "z": ["Z"], "ch": ["CH"], "j": ["JH"], "k": ["K"], "g": ["G"],
    "f": ["F"], "v": ["V"], "w": ["W"], "y": ["Y"], "zh": ["ZH"],
}

# Sounds the "Sounds" practice teaches, step by step (syllables, then words).
PRACTICE_SOUNDS = ("r", "sh", "l", "s", "th")
# Syllables for that practice: the sound + a, o or u, said "rah", "roh", "roo". They are
# not words, so CMUdict lacks some ("sho", "tha") or has another sound ("tho" = DH OW).
SYLLABLE_VOWELS = {"a": "AA1", "o": "OW1", "u": "UW1"}
SYLLABLES: dict[str, list[str]] = {
    sound + vowel: [*SOUND_TARGETS[sound], phone]
    for sound in PRACTICE_SOUNDS
    for vowel, phone in SYLLABLE_VOWELS.items()
}

TIPS = {
    "R": "Pull your tongue back and round your lips a little, without touching the roof of your mouth.",
    "L": "Touch the tip of your tongue to the bump just behind your top teeth.",
    "S": "Keep your teeth close together and blow a thin stream of air over your tongue.",
    "Z": "Make the S sound, then turn your voice on so it buzzes.",
    "SH": "Round your lips and push the air out softly, like telling someone to be quiet.",
    "ZH": "Make the SH sound and turn your voice on.",
    "CH": "Start with your tongue on the roof of your mouth, then let the air pop out: t-sh.",
    "JH": "Like CH, but with your voice on: d-zh.",
    "TH": "Put the tip of your tongue gently between your teeth and blow.",
    "DH": "Put your tongue between your teeth and turn your voice on.",
    "F": "Rest your top teeth on your bottom lip and blow.",
    "V": "Rest your top teeth on your bottom lip and turn your voice on.",
    "K": "Lift the back of your tongue up and let the air pop out.",
    "G": "Lift the back of your tongue up and pop it with your voice on.",
    "T": "Tap the tip of your tongue behind your top teeth.",
    "D": "Tap the tip of your tongue behind your top teeth with your voice on.",
    "W": "Round your lips into a small circle, then open them.",
    "Y": "Start with your tongue high, like in 'ee', then glide.",
    "NG": "Lift the back of your tongue and let the sound come out of your nose.",
}

_STRESS = re.compile(r"\d")
_CMUDICT_LINE = re.compile(r"^(\S+?)(?:\(\d+\))?\s+(.+?)(?:\s+#.*)?$")


class English(Language):
    code = "en"

    def __init__(self, cmudict_path: str | os.PathLike | None = None) -> None:
        self._lexicon: dict[str, list[list[str]]] = {}
        if cmudict_path and Path(cmudict_path).exists():
            self._load_cmudict(Path(cmudict_path))

    # --- lexicon -----------------------------------------------------------------

    def _load_cmudict(self, path: Path) -> None:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if not line.strip() or line.startswith(";;;"):
                    continue
                match = _CMUDICT_LINE.match(line.strip())
                if not match:
                    continue
                word, phones = match.group(1).lower(), match.group(2).split()
                self._lexicon.setdefault(word, []).append(phones)

    def add_pronunciation(self, word: str, phones: list[str]) -> None:
        self._lexicon.setdefault(word.lower(), []).append(phones)

    @property
    def lexicon_size(self) -> int:
        return len(self._lexicon)

    def lookup(self, text: str) -> LexiconEntry | None:
        target = text.strip().lower()
        if target in SOUND_TARGETS:
            return LexiconEntry(phones=list(SOUND_TARGETS[target]), is_sound=True)
        if target in SYLLABLES:
            return LexiconEntry(phones=list(SYLLABLES[target]), is_sound=False)

        words = re.findall(r"[a-z']+", target)
        if not words:
            return None
        phones: list[str] = []
        for word in words:
            prons = self._lexicon.get(word)
            if not prons:
                return None
            # First pronunciation is CMUdict's most common one.
            phones.extend(prons[0])
        return LexiconEntry(phones=phones, is_sound=False)

    def sound_phones(self, sound: str) -> list[str] | None:
        phones = SOUND_TARGETS.get(sound.strip().lower())
        return list(phones) if phones else None

    # --- phones ------------------------------------------------------------------

    def strip(self, phone: str) -> str:
        return _STRESS.sub("", phone)

    def is_vowel(self, phone: str) -> bool:
        return self.strip(phone) in VOWELS

    def phone_ipa(self, phone: str) -> str:
        base = self.strip(phone)
        if phone.endswith("0") and base in UNSTRESSED_IPA:
            return UNSTRESSED_IPA[base]
        return PHONE_IPA.get(base, base.lower())

    def symbol_classes(self, symbol: str) -> set[str]:
        return SYMBOL_CLASSES.get(symbol, set())

    def symbol_is_vowel(self, symbol: str) -> bool:
        return bool(self.symbol_classes(symbol) & VOWELS)

    def two_symbol_forms(self, phone: str) -> set[tuple[str, str]]:
        return TWO_SYMBOL_FORMS.get(self.strip(phone), set())

    def two_symbol_phone(self, a: str, b: str) -> str | None:
        return PAIR_TO_PHONE.get((a, b))

    def heard_classes(self, ipa: str) -> set[str]:
        from ..phones import merge_tokens

        segs = merge_tokens(list(ipa))
        if len(segs) == 1 and segs[0].rhotic and segs[0].base in RHOTIC_SCHWAS:
            return {"ER"}
        return super().heard_classes(ipa)

    def reduced_forms(self, phone: str) -> set[str]:
        forms = set(REDUCED_FORMS.get(self.strip(phone), set()))
        if phone in UNSTRESSED_REDUCIBLE:
            # "rabbit" is said ræbɪt as often as ræbət: unstressed vowels are not errors.
            forms |= REDUCED_VOWELS
        return forms

    def accepted_symbols(self, phone: str) -> set[str]:
        target = self.strip(phone)
        out = {sym for sym, phones in SYMBOL_CLASSES.items() if target in phones}
        out |= self.reduced_forms(phone)
        if target == "ER":
            # ER is the rhotic hook (ə˞) or ə + ɹ: the hook and ɹ carry the r-colour.
            out |= {"ɜ", "˞", "ɹ"}
        elif target == "R":
            out.add("˞")  # "car" said with an r-coloured vowel
        else:
            # First half of a two-symbol form (t of tʃ, a of aɪ).
            out |= {a for a, _ in self.two_symbol_forms(phone)}
        return out

    def free_insertions(self) -> set[str]:
        return FREE_INSERTIONS

    def is_rhotic_target(self, phone: str) -> bool:
        return self.strip(phone) == "R"

    def rhotic_vowel_phone(self, phone: str) -> bool:
        return self.strip(phone) == "ER"

    def tip(self, phone: str) -> str:
        return TIPS.get(
            self.strip(phone),
            f"Say it slowly and listen for the /{self.phone_ipa(phone)}/ sound.",
        )
