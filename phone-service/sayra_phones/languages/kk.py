"""Kazakh: IPA phones read from spelling, judged against ZIPA's output.

Kazakh spelling is close to pronunciation, so ``kk_g2p`` reads most words letter by
letter: ә = æ, ө = ø, ұ = ʊ, ү = ʏ, і = ɪ, ы = ə, қ = q, ғ = ʁ, ң = ŋ, һ = h. Two letters
are vowel + glide in speech and are judged as one sound that may be heard as one or two
symbols: и (ɪj / əj, written ``i``) and у (ʊw / ʏw, written ``u``; after a vowel it is
just w). Initial е and о are often said with a glide (je, wo); that counts as right.

``data/kk_words.txt`` lists every word the app uses; words the rules get wrong (Russian
loans such as велосипед, nasal assimilation in жаңбыр) are written out by hand there.

ZIPA learnt Kazakh from Epitran's rules, which write both ө and ү as ʏ, and from a noisy
dictionary. So ZIPA cannot tell ө from ү (or reliably from ұ, у): those vowels are
accepted for each other here, and feedback on Kazakh vowels is kept loose. Consonants
(қ, ғ, ң, ш, ж, р, л, с) are judged strictly.
"""

from __future__ import annotations

from pathlib import Path

from .base import LexiconEntry
from .table import TableLanguage, Tables, parse_groups

DATA = Path(__file__).resolve().parent / "data" / "kk_words.txt"

VOWEL_LETTERS = set("аәеёиоөұүуыіэюя")
SIGNS = set("ьъ")
CONSONANTS = {
    "б": "b", "в": "v", "г": "g", "ғ": "ʁ", "д": "d", "ж": "ʒ", "з": "z", "й": "j",
    "к": "k", "қ": "q", "л": "l", "м": "m", "н": "n", "ң": "ŋ", "п": "p", "р": "r",
    "с": "s", "т": "t", "ф": "f", "х": "χ", "һ": "h", "ц": "ts", "ч": "tʃ", "ш": "ʃ",
    "щ": "ɕ",
}
VOWELS_MAP = {
    "а": "ɑ", "ә": "æ", "е": "e", "и": "i", "о": "o", "ө": "ø", "ұ": "ʊ", "ү": "ʏ",
    "ы": "ə", "і": "ɪ", "э": "e",
}
# Letters that are й + a vowel.
IOTATED = {"я": "ɑ", "ю": "u", "ё": "o"}

VOWELS = {"ɑ", "æ", "e", "ə", "ɪ", "i", "o", "ø", "ʊ", "ʏ", "u"}

_ROUNDED_FRONT = {"ʏ", "y", "ø", "ɵ", "œ", "ʉ", "u", "ʊ"}

TABLES = Tables(
    vowels=VOWELS,
    accept={
        "ɑ": {"ɑ", "a", "ɐ", "ʌ", "ɒ", "ə"},
        "æ": {"æ", "ɛ", "e", "a"},
        "e": {"e", "ɛ", "ɪ", "æ", "i"},
        "ə": {"ə", "ɨ", "ɯ", "ɪ", "ʌ", "ɤ", "ɘ", "ɐ", "ʊ"},
        "ɪ": {"ɪ", "i", "ɨ", "e", "ə", "ɘ", "ɛ"},
        "i": {"i", "ɪ", "ɨ", "ɯ", "ə", "e"},
        "o": {"o", "ɔ", "ɵ", "ʊ"},
        # ZIPA writes ө and ү alike (ʏ) and mixes them with ұ and у
        "ø": _ROUNDED_FRONT | {"o", "ɔ", "e"},
        "ʏ": _ROUNDED_FRONT | {"i"},
        "ʊ": {"ʊ", "u", "ʉ", "o", "ɵ", "ʏ", "y", "ə"},
        "u": _ROUNDED_FRONT | {"w", "o"},
        # consonants
        "p": {"p"}, "b": {"b", "β"}, "t": {"t"}, "d": {"d"},
        "k": {"k", "c"}, "g": {"g", "ɡ", "ɟ"},
        # қ and ғ are back sounds; plain к and г for them count as mistakes
        "q": {"q", "χ", "ɢ"},
        "ʁ": {"ʁ", "ɣ", "ɢ", "ʀ", "χ"},
        "f": {"f", "ɸ"}, "v": {"v", "ʋ", "w", "β", "f"},
        "s": {"s"}, "z": {"z"},
        "ʃ": {"ʃ", "ʂ", "ɕ"}, "ʒ": {"ʒ", "ʐ", "ʑ"},
        "ɕ": {"ɕ", "ʃ"},
        "χ": {"χ", "x", "h", "ħ", "q"},
        "h": {"h", "ɦ", "x", "χ"},
        "m": {"m"}, "n": {"n", "ɲ"},
        # ң: an n for it counts as a mistake
        "ŋ": {"ŋ", "ɴ"},
        "l": {"l", "ɫ", "ʎ"},
        # trill or tap; a throaty ʁ, an English ɹ, l or j for р count as mistakes
        "r": {"r", "ɾ"},
        "j": {"j", "ʝ"},
        "w": {"w", "ʋ", "β", "v", "u", "ʊ", "ʉ", "ʏ", "y"},
    },
    two_symbol={
        "i": {("ɪ", "j"), ("i", "j"), ("ə", "j"), ("ɨ", "j"), ("ɯ", "j"), ("e", "j")},
        "u": {("ʊ", "w"), ("u", "w"), ("ʏ", "w"), ("y", "w"), ("ʉ", "w"), ("ə", "w"), ("ɪ", "w")},
        "e": {("j", "e"), ("j", "ɛ"), ("i", "e"), ("ɪ", "e"), ("j", "ɪ")},
        "o": {("w", "o"), ("u", "o"), ("ʊ", "o"), ("w", "ɔ")},
        "ø": {("w", "ø"), ("w", "ɵ"), ("w", "ʏ"), ("u", "ø"), ("ʊ", "ø")},
        "ʒ": {("d", "ʒ")},
        "ts": {("t", "s")},
        "tʃ": {("t", "ʃ"), ("t", "ɕ")},
    },
    reduced={"j": {"i", "ɪ"}},
    confusions={
        "s": {"ʃ", "ʂ", "ɕ", "θ", "f"}, "z": {"ʒ", "ʐ", "ʑ", "ð"},
        "ʃ": {"s", "f"}, "ʒ": {"z", "dʒ"},
        "r": {"l", "j", "ʁ", "ʀ", "ɣ", "w", "ɹ", "ɻ", "v", "ʋ"},
        "l": {"j", "w", "ʋ", "v", "r", "ɾ"},
        "q": {"k", "t"}, "ʁ": {"g", "ɡ", "d"}, "ŋ": {"n"},
        "k": {"t"}, "g": {"d"},
    },
    # Kazakh vowels are not reduced: one said as another (бал as бол) changes the word
    strict_vowels=VOWELS,
    sounds={
        "р": ["r"], "л": ["l"], "ш": ["ʃ"], "ж": ["ʒ"], "с": ["s"], "з": ["z"],
        "қ": ["q"], "ғ": ["ʁ"], "ң": ["ŋ"], "к": ["k"], "г": ["g"], "х": ["χ"],
        "һ": ["h"], "ч": ["tʃ"], "ц": ["ts"],
    },
    phone_labels={
        "ɑ": "а", "æ": "ә", "e": "е", "ə": "ы", "ɪ": "і", "i": "и", "o": "о", "ø": "ө",
        "ʊ": "ұ", "ʏ": "ү", "u": "у", "w": "у",
        "p": "п", "b": "б", "t": "т", "d": "д", "k": "к", "g": "г", "q": "қ", "ʁ": "ғ",
        "f": "ф", "v": "в", "s": "с", "z": "з", "ʃ": "ш", "ʒ": "ж", "ɕ": "щ", "χ": "х",
        "h": "һ", "m": "м", "n": "н", "ŋ": "ң", "l": "л", "r": "р", "j": "й",
        "ts": "ц", "tʃ": "ч",
    },
    heard_labels={
        "a": "а", "ɑ": "а", "ɐ": "а", "ʌ": "а", "ɒ": "а", "æ": "ә", "ɛ": "е", "e": "е",
        "ə": "ы", "ɨ": "ы", "ɯ": "ы", "ɤ": "ы", "ɘ": "ы", "ɪ": "і", "i": "и",
        "o": "о", "ɔ": "о", "ø": "ө", "ɵ": "ө", "œ": "ө", "ʊ": "ұ", "u": "у", "ʉ": "ү",
        "ʏ": "ү", "y": "ү",
        "p": "п", "b": "б", "β": "в", "t": "т", "d": "д", "k": "к", "c": "к", "g": "г",
        "ɡ": "г", "ɟ": "г", "q": "қ", "ɢ": "ғ", "ʁ": "ғ", "ɣ": "ғ", "ʀ": "ғ",
        "f": "ф", "ɸ": "ф", "v": "в", "ʋ": "в", "w": "у", "s": "с", "z": "з",
        "ʃ": "ш", "ʂ": "ш", "ɕ": "щ", "ʒ": "ж", "ʐ": "ж", "ʑ": "ж",
        "χ": "х", "x": "х", "ħ": "х", "h": "һ", "ɦ": "һ",
        "m": "м", "n": "н", "ɲ": "н", "ŋ": "ң", "ɴ": "ң", "l": "л", "ɫ": "л", "ʎ": "л",
        "r": "р", "ɾ": "р", "ɹ": "ағылшын r", "j": "й", "ʝ": "й",
        "θ": "тіс арасындағы с", "ð": "тіс арасындағы з", "ʔ": "үзіліс",
        "ts": "ц", "tʃ": "ч", "tɕ": "ч", "dʒ": "ж",
    },
    tips={
        "r": "Тілдің ұшын жоғарғы тістердің артына көтеріп, үрле, тіл дірілдесін: р-р-р.",
        "l": "Тілдің ұшын жоғарғы тістерге тигізіп, созып айт: л-л-л.",
        "s": "Күліп, тілдің ұшын төменгі тістерге тіре де, жіңішке үрле: с-с-с.",
        "z": "«С» дыбысын айтып, дауысыңды қос: з-з-з.",
        "ʃ": "Тіліңді кесе сияқты таңдайға көтеріп, ерніңді алға созып үрле: ш-ш-ш.",
        "ʒ": "«Ш» дыбысын айтып, дауысыңды қос: ж-ж-ж.",
        "q": "Тілдің түбін таңдайдың ең артына тигізіп, қатты айт: қ. Ол «к» дыбысынан тереңірек шығады.",
        "ʁ": "Тамақтың тереңінен, дауыспен айт: ғ-ғ-ғ. Ол «г» дыбысынан тереңірек шығады.",
        "ŋ": "Тілдің артын таңдайға тигізіп, дыбысты мұрыннан шығар: ң-ң-ң. Тілдің ұшы тістерге тимейді.",
        "k": "Тілдің артқы бөлігін таңдайға көтеріп, қысқа үрле: к.",
        "g": "«К» сияқты, бірақ дауыспен айт: г.",
        "χ": "Аузыңды ашып, қолыңды жылытқандай үрле: х-х-х.",
        "h": "Жеңіл ғана демал, тамақтан ақырын шығар: һ.",
        "tʃ": "Тілді таңдайға қысып, тез үрле: ч.",
        "ts": "Алдымен қысқа «т», сосын бірден «с», бірге айт: ц.",
    },
    messages={
        "not_heard": "Ештеңе естілмеді. Батырманы басып тұрып, сөзді қаттырақ айт.",
        "not_heard_tip": "Телефонды жақын ұстап, тыныш жерде қайталап көр.",
        "all_correct": "Жарайсың! «{word}» сөзіндегі барлық дыбыс анық шықты.",
        "other_word": "Басқа сөз естілген сияқты. «{word}» деп айтып көр.",
        "substituted": "Жақсы талпыныс! «{exp}» дыбысы «{heard}» болып естілді.",
        "deleted": "Жақсы талпыныс! «{exp}» дыбысы естілмеді.",
        "more": " Тағы {n} дыбысты жаттықтыру керек.",
        "target_correct": "Жарайсың! «{word}» сөзіндегі «{exp}» дыбысы анық шықты.",
        "target_substituted": "Жақсы талпыныс! «{word}» сөзінде «{exp}» дыбысы «{heard}» болып естілді.",
        "target_deleted": "Жақсы талпыныс! «{word}» сөзінде «{exp}» дыбысы естілмеді.",
        "generic_tip": "Сөзді баяу айтып, «{exp}» дыбысына құлақ сал.",
    },
)


def kk_g2p(word: str) -> tuple[list[str], list[str]]:
    """``"қоян"`` -> (["q", "o", "j", "ɑ", "n"], ["қ", "о", "я", "", "н"])."""
    word = word.lower()
    n = len(word)
    phones: list[str] = []
    letters: list[str] = []
    i = 0
    while i < n:
        ch = word[i]
        double = i + 1 < n and word[i + 1] == ch
        if ch in SIGNS or ch not in CONSONANTS and ch not in VOWEL_LETTERS:
            # ь, ъ, hyphens: no sound of their own
            if letters:
                letters[-1] += ch
            i += 1
            continue
        if ch in CONSONANTS:
            phones.append(CONSONANTS[ch])
            letters.append(ch * 2 if double else ch)  # ванна, касса: one sound
            i += 2 if double else 1
            continue
        prev = word[i - 1] if i > 0 else ""
        if ch in IOTATED:
            phones += ["j", IOTATED[ch]]
            letters += [ch, ""]
        elif ch == "у":
            phones.append("w" if prev in VOWEL_LETTERS else "u")
            letters.append("уу" if double else ch)
            i += 2 if double else 1
            continue
        else:
            phones.append(VOWELS_MAP[ch])
            letters.append(ch)
        i += 1
    return phones, letters


def parse_line(line: str) -> tuple[str, list[tuple[list[str], list[str]]]]:
    """One line of kk_words.txt -> (word, pronunciations, main first).

    ``қоян`` (rules) or ``жаңбыр<TAB>@ | ж=ʒ а=ɑ ң=m б=b ы=ə р=r`` (by hand; ``@`` is what
    the rules give).
    """
    word, _, manual = line.partition("\t")
    word = word.strip().lower()
    variants: list[tuple[list[str], list[str]]] = []
    if not manual.strip():
        variants.append(kk_g2p(word))
    else:
        for part in manual.split("|"):
            part = part.strip()
            if part == "@":
                variants.append(kk_g2p(word))
                continue
            phones, letters = parse_groups(part)
            if "".join(letters) != word:
                raise ValueError(f"letters {''.join(letters)!r} do not spell {word!r}")
            variants.append((phones, letters))
    return word, variants


class Kazakh(TableLanguage):
    code = "kk"
    tables = TABLES

    def __init__(self, words_path: str | Path | None = DATA) -> None:
        super().__init__()
        if words_path and Path(words_path).exists():
            for raw in Path(words_path).read_text(encoding="utf-8").splitlines():
                line = raw.split("#", 1)[0].rstrip()
                if line.strip():
                    word, variants = parse_line(line)
                    self.add_entry(word, variants)

    def _g2p(self, word: str) -> LexiconEntry | None:
        # Kazakh spelling is regular enough to read any Cyrillic word. Stress plays no part.
        word = word.lower()
        if not word or any(ch not in VOWEL_LETTERS and ch not in CONSONANTS and ch not in SIGNS for ch in word):
            return None
        if not any(ch in VOWEL_LETTERS for ch in word):
            return None
        phones, letters = kk_g2p(word)
        return LexiconEntry(phones=phones, letters=letters)
