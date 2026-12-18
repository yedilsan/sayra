"""Russian: IPA phones from stressed spelling, judged against ZIPA's output.

Pronunciations come from ``data/ru_words.txt``: every word the app uses, with its
stressed vowel in capitals (``ракЕта``). ``ru_g2p`` turns that into standard (Moscow)
pronunciation: soft consonants before е ё и ю я ь, vowel reduction away from stress
(молоко = məlɐˈko), voicing assimilation and final devoicing (дуб = dup, автобус =
ɐfˈtobʊs). Words the rules get wrong (что, солнце, сегодня) are written out by hand in
the same file. ZIPA learnt Russian from CharsiuG2P's dictionary, which follows the same
standard; ``tests/data/ru_charsiu_reference.tsv`` checks the two agree.

Words not in the file are read by the rules only when their stress is certain: one
vowel, a ё, or a stress mark typed in the card text (раке́та, U+0301 after the vowel).
"""

from __future__ import annotations

from pathlib import Path

from .base import LexiconEntry
from .table import SOFT, TableLanguage, Tables, parse_groups

DATA = Path(__file__).resolve().parent / "data" / "ru_words.txt"

VOWEL_LETTERS = set("аеёиоуыэюя")
SIGNS = set("ьъ")
CONSONANTS = {
    "б": "b", "в": "v", "г": "g", "д": "d", "ж": "ʐ", "з": "z", "й": "j", "к": "k",
    "л": "l", "м": "m", "н": "n", "п": "p", "р": "r", "с": "s", "т": "t", "ф": "f",
    "х": "x", "ц": "ts", "ч": "tɕ", "ш": "ʂ", "щ": "ɕ",
}
ALWAYS_HARD = {"ʐ", "ʂ", "ts"}
ALWAYS_SOFT = {"tɕ", "ɕ", "j"}
SOFTENING = set("еёиюяь")

STRESSED = {"а": "a", "о": "o", "у": "u", "ы": "ɨ", "э": "ɛ", "и": "i", "е": "e", "ё": "o", "ю": "u", "я": "a"}

DEVOICE = {"b": "p", "v": "f", "g": "k", "d": "t", "z": "s", "ʐ": "ʂ"}
VOICE = {voiceless: voiced for voiced, voiceless in DEVOICE.items() if voiced != "v"}
VOICED = set(DEVOICE)
VOICELESS = set(DEVOICE.values()) | {"ts", "tɕ", "ɕ", "x"}

VOWELS = {"a", "o", "u", "ɨ", "i", "e", "ɛ", "ɐ", "ə", "ɪ", "ʊ"}

_LOOSE_A = {"ɐ", "a", "ə", "ʌ", "ɑ", "o", "ɔ", "æ", "ɤ"}
_LOOSE_SCHWA = {"ə", "ɐ", "a", "ʌ", "ɪ", "ɨ", "ɘ", "ɛ", "e", "o", "ʊ", "ɵ", "ɤ"}
_LOOSE_I = {"ɪ", "i", "e", "ɛ", "ɨ", "ə", "ɘ", "æ"}
_LOOSE_U = {"ʊ", "u", "ʉ", "o", "ə", "ɵ"}

TABLES = Tables(
    vowels=VOWELS,
    accept={
        # stressed vowels
        "a": {"a", "ɑ", "æ", "ɐ"},
        "o": {"o", "ɔ", "ɵ"},
        "u": {"u", "ʉ", "ʊ"},
        "ɨ": {"ɨ", "ɯ", "ɘ", "ɪ"},
        "i": {"i", "ɪ"},
        "e": {"e", "ɛ"},
        "ɛ": {"ɛ", "e", "æ"},
        # unstressed vowels vary a lot in normal speech: any nearby vowel is fine
        "ɐ": _LOOSE_A,
        "ə": _LOOSE_SCHWA,
        "ɪ": _LOOSE_I,
        "ʊ": _LOOSE_U,
        # consonants (hard and soft alike)
        "p": {"p"}, "b": {"b", "β"}, "t": {"t"}, "d": {"d"},
        "k": {"k", "c"}, "g": {"g", "ɡ", "ɟ"},
        "f": {"f", "ɸ"}, "v": {"v", "ʋ", "β"},
        "s": {"s"}, "z": {"z"},
        "ʂ": {"ʂ", "ʃ"}, "ʐ": {"ʐ", "ʒ"},
        "ɕ": {"ɕ", "ʃ"},
        "x": {"x", "χ", "ç"},
        "m": {"m"}, "n": {"n", "ɲ"},
        "l": {"l", "ɫ", "ʎ"},
        # trill or tap; a throaty ʁ, an English ɹ, l or j for р count as mistakes
        "r": {"r", "ɾ"},
        "j": {"j", "ʝ"},
    },
    two_symbol={
        "ts": {("t", "s")},
        # a harder ч (ʈʂ, tʂ) is a common variant, not a speech error
        "tɕ": {("t", "ɕ"), ("t", "ʃ"), ("t", "ʂ"), ("ʈ", "ʂ")},
    },
    reduced={"j": {"i", "ɪ"}},
    confusions={
        "s": {"ʃ", "ʂ", "ɕ", "θ", "f"}, "z": {"ʒ", "ʐ", "ʑ", "ð"},
        "ts": {"t", "s", "ʂ", "ʃ", "θ"},
        "ʂ": {"s", "ɕ", "f"}, "ʐ": {"z", "ʑ"}, "ɕ": {"s", "ʂ"}, "tɕ": {"t", "s", "ʂ"},
        "r": {"l", "j", "ʁ", "ʀ", "ɣ", "w", "ɹ", "ɻ", "v", "ʋ"},
        "l": {"j", "w", "ʋ", "v", "r", "ɾ"},
        "k": {"t", "q"}, "g": {"d"},
    },
    # a stressed vowel said as another one (стол as стул) changes the word
    strict_vowels={"a", "o", "u", "ɨ", "i", "e", "ɛ"},
    sounds={
        "р": ["r"], "рь": ["rʲ"], "л": ["l"], "ль": ["lʲ"], "с": ["s"], "сь": ["sʲ"],
        "з": ["z"], "зь": ["zʲ"], "ц": ["ts"], "ш": ["ʂ"], "ж": ["ʐ"], "ч": ["tɕ"],
        "щ": ["ɕ"], "к": ["k"], "г": ["g"], "х": ["x"], "т": ["t"], "д": ["d"],
        "ф": ["f"], "в": ["v"], "м": ["m"], "н": ["n"], "п": ["p"], "б": ["b"], "й": ["j"],
    },
    phone_labels={
        "a": "а", "o": "о", "u": "у", "ɨ": "ы", "i": "и", "e": "е", "ɛ": "э",
        "ɐ": "а", "ə": "а", "ɪ": "и", "ʊ": "у",
        "p": "п", "b": "б", "t": "т", "d": "д", "k": "к", "g": "г", "f": "ф", "v": "в",
        "s": "с", "z": "з", "ʂ": "ш", "ʐ": "ж", "ɕ": "щ", "x": "х", "m": "м", "n": "н",
        "l": "л", "r": "р", "j": "й", "ts": "ц", "tɕ": "ч",
    },
    heard_labels={
        "a": "а", "ɑ": "а", "æ": "я", "ɐ": "а", "ʌ": "а", "o": "о", "ɔ": "о", "ɵ": "ё",
        "u": "у", "ʊ": "у", "ʉ": "ю", "ɨ": "ы", "ɯ": "ы", "i": "и", "ɪ": "и", "e": "е",
        "ɛ": "э", "ə": "а", "y": "ю", "ø": "ё",
        "p": "п", "b": "б", "t": "т", "d": "д", "k": "к", "c": "к", "g": "г", "ɡ": "г",
        "f": "ф", "v": "в", "ʋ": "в", "w": "у", "β": "в", "s": "с", "z": "з", "ʂ": "ш",
        "ʃ": "ш", "ʐ": "ж", "ʒ": "ж", "ɕ": "щ", "ʑ": "жь", "x": "х", "χ": "х", "h": "х",
        "m": "м", "n": "н", "ɲ": "нь", "ŋ": "нг", "l": "л", "ɫ": "л", "ʎ": "ль",
        "r": "р", "ɾ": "р", "ʁ": "горловое р", "ʀ": "горловое р", "ɹ": "английское r",
        "j": "й", "θ": "с между зубами", "ð": "з между зубами", "ʔ": "пауза",
        "ts": "ц", "tɕ": "ч", "tʃ": "ч", "dʒ": "дж", "dz": "дз",
        # Kazakh қ, which a bilingual child may bring into Russian words
        "q": "қ",
    },
    tips={
        "r": "Подними кончик языка к бугоркам за верхними зубами и подуй, чтобы он задрожал: р-р-р.",
        "l": "Прижми кончик языка к верхним зубам и протяни: л-л-л.",
        "s": "Улыбнись, упри кончик языка в нижние зубы и подуй тонкой струйкой: с-с-с.",
        "z": "Скажи «с» и включи голос, чтобы зазвенело: з-з-з.",
        "ts": "Сначала коротко «т», потом сразу «с», слитно: ц.",
        "ʂ": "Подними язык чашечкой к нёбу, вытяни губы вперёд и подуй: ш-ш-ш.",
        "ʐ": "Скажи «ш» и включи голос, чтобы зажужжало: ж-ж-ж.",
        "tɕ": "Прижми язык к нёбу за зубами и резко выдохни, мягко: ч.",
        "ɕ": "Улыбнись, подними язык к нёбу и подуй мягко и долго: щ-щ-щ.",
        "k": "Подними заднюю часть языка к нёбу и резко выдохни: к.",
        "g": "Как «к», только с голосом: г.",
        "x": "Открой рот и выдохни, будто греешь руки: х-х-х.",
    },
    messages={
        "not_heard": "Не получилось расслышать. Удерживай кнопку и скажи слово чуть громче.",
        "not_heard_tip": "Держи телефон поближе и попробуй ещё раз в тихом месте.",
        "all_correct": "Отлично! Все звуки в слове «{word}» прозвучали чётко.",
        "other_word": "Похоже, прозвучало другое слово. Скажи «{word}».",
        "substituted": "Хорошая попытка! Звук «{exp}» прозвучал как «{heard}».",
        "deleted": "Хорошая попытка! Звук «{exp}» пропал.",
        "more": " Ещё звуков потренировать: {n}.",
        "target_correct": "Отлично! Звук «{exp}» в слове «{word}» прозвучал чётко.",
        "target_substituted": "Хорошая попытка! В слове «{word}» звук «{exp}» прозвучал как «{heard}».",
        "target_deleted": "Хорошая попытка! В слове «{word}» звук «{exp}» пропал.",
        "generic_tip": "Скажи слово медленно и прислушайся к звуку «{exp}».",
    },
)


def stressed_index(word: str) -> int | None:
    """Index of the stressed vowel: a capital vowel, else ё, else the only vowel."""
    capitals = [i for i, ch in enumerate(word) if ch.lower() in VOWEL_LETTERS and ch.isupper()]
    if len(capitals) == 1:
        return capitals[0]
    if capitals:
        raise ValueError(f"more than one stress in {word!r}")
    lower = word.lower()
    if "ё" in lower:
        return lower.index("ё")
    vowels = [i for i, ch in enumerate(lower) if ch in VOWEL_LETTERS]
    return vowels[0] if len(vowels) == 1 else None


class _Group:
    __slots__ = ("letters", "phone", "kind")

    def __init__(self, letters: str, phone: str, kind: str) -> None:
        self.letters, self.phone, self.kind = letters, phone, kind


def _base(phone: str) -> str:
    return phone.replace(SOFT, "")


def ru_g2p(marked: str) -> tuple[list[str], list[str]]:
    """``"ракЕта"`` -> (["r", "ɐ", "kʲ", "e", "t", "ə"], ["р", "а", "к", "е", "т", "а"])."""
    stress = stressed_index(marked)
    if stress is None:
        raise ValueError(f"stress unknown in {marked!r}: mark the stressed vowel in capitals")
    word = marked.lower()
    n = len(word)
    vowel_positions = [i for i, ch in enumerate(word) if ch in VOWEL_LETTERS]
    stress_rank = vowel_positions.index(stress)
    groups: list[_Group] = []
    i = 0
    while i < n:
        ch = word[i]
        if ch in SIGNS:
            if groups:
                groups[-1].letters += ch
            i += 1
            continue
        if ch in CONSONANTS:
            letters, phone = ch, CONSONANTS[ch]
            rest = word[i:]
            if ch == "т" and rest in ("ться", "тся"):
                letters, phone = rest[:-1], "ts"  # -ться, -тся = ц
            elif i + 1 < n and word[i + 1] == ch:
                letters = ch * 2  # ванна, касса: one sound
            j = i + len(letters)
            nxt = word[j] if j < n else ""
            if nxt in SOFTENING and phone not in ALWAYS_HARD | ALWAYS_SOFT:
                phone += SOFT
            groups.append(_Group(letters, phone, "C"))
            i = j
            continue
        if ch in VOWEL_LETTERS:
            prev = word[i - 1] if i > 0 else ""
            if i == 0:
                ctx = "start"
            elif prev in VOWEL_LETTERS:
                ctx = "vowel"
            elif prev in SIGNS:
                ctx = "sign"
            else:
                last = _base(groups[-1].phone)
                if groups[-1].phone.endswith(SOFT) or last in ALWAYS_SOFT:
                    ctx = "soft"
                elif last in ALWAYS_HARD:
                    ctx = "sib"
                else:
                    ctx = "hard"
            rank = vowel_positions.index(i)
            iotated = (ch in "еёюя" and ctx in ("start", "vowel", "sign")) or (ch == "и" and ctx == "sign")
            if rank == stress_rank:
                vowel = STRESSED[ch]
                if ch == "и" and ctx == "sib":
                    vowel = "ɨ"
                if ch == "е" and ctx == "sib":
                    vowel = "ɛ"
            else:
                pretonic = rank == stress_rank - 1
                before_stress = rank < stress_rank
                final = i == n - 1  # the very last letter: мама, кухня, платье
                soft_ctx = ctx == "soft" or iotated
                if ch in "ао":
                    vowel = "ɪ" if ctx == "soft" else ("ɐ" if pretonic or ctx == "start" else "ə")
                elif ch in "яё":
                    vowel = "ə" if final and not before_stress else "ɪ"
                elif ch == "е":
                    if ctx == "sib":
                        vowel = "ɨ"
                    else:
                        vowel = "ə" if final and not before_stress and soft_ctx and iotated else "ɪ"
                elif ch == "и":
                    vowel = "ɨ" if ctx == "sib" else "ɪ"
                elif ch == "э":
                    vowel = "ɪ"
                elif ch == "ы":
                    vowel = "ɨ"
                else:  # у, ю
                    vowel = "ʊ"
            if iotated:
                groups.append(_Group(ch, "j", "C"))
                groups.append(_Group("", vowel, "V"))
            else:
                groups.append(_Group(ch, vowel, "V"))
            i += 1
            continue
        # hyphens, apostrophes and anything else spell no sound
        if groups:
            groups[-1].letters += ch
        i += 1

    _assimilate_voicing(groups)
    _assimilate_softness(groups)
    groups = _merge_doubles(groups)
    return [g.phone for g in groups], [g.letters for g in groups]


def _assimilate_voicing(groups: list[_Group]) -> None:
    """Right to left: final devoicing, then each obstruent takes the voicing of the next."""
    for idx in range(len(groups) - 1, -1, -1):
        g = groups[idx]
        if g.kind != "C":
            continue
        base = _base(g.phone)
        soft = SOFT if g.phone.endswith(SOFT) else ""
        if base not in VOICED and base not in VOICELESS:
            continue
        nxt = groups[idx + 1] if idx + 1 < len(groups) else None
        if nxt is None:
            if base in DEVOICE:
                g.phone = DEVOICE[base] + soft
            continue
        if nxt.kind != "C":
            continue
        nbase = _base(nxt.phone)
        if nbase in VOICELESS and base in DEVOICE:
            g.phone = DEVOICE[base] + soft
        elif nbase in VOICED and nbase != "v" and base in VOICE:
            g.phone = VOICE[base] + soft


SOFT_DENTALS = {"tʲ", "dʲ", "nʲ", "sʲ", "zʲ"}


def _assimilate_softness(groups: list[_Group]) -> None:
    """с, з before a soft т, д, н, с, з are soft too: есть = jesʲtʲ, снег = sʲnʲek."""
    for idx in range(len(groups) - 2, -1, -1):
        g, nxt = groups[idx], groups[idx + 1]
        if g.kind == "C" and g.phone in ("s", "z") and nxt.kind == "C" and nxt.phone in SOFT_DENTALS:
            g.phone += SOFT


def _merge_doubles(groups: list[_Group]) -> list[_Group]:
    """Two same consonants in a row are one (longer) sound: идти = ɪˈtʲi, отдать."""
    out: list[_Group] = []
    for g in groups:
        prev = out[-1] if out else None
        if prev and prev.kind == "C" and g.kind == "C" and _base(prev.phone) == _base(g.phone) and _base(g.phone) != "j":
            prev.letters += g.letters
            prev.phone = g.phone
            continue
        out.append(g)
    return out


def parse_line(line: str) -> tuple[str, list[tuple[list[str], list[str]]]]:
    """One line of ru_words.txt -> (word, pronunciations, main first).

    ``ракЕта`` (rules) or ``скУчно<TAB>с=s к=k у=u ч=ʂ н=n о=ə | @`` (by hand; ``@`` adds
    what the rules give as another accepted pronunciation).
    """
    marked, _, manual = line.partition("\t")
    marked = marked.strip()
    word = marked.lower()
    variants: list[tuple[list[str], list[str]]] = []
    if not manual.strip():
        variants.append(ru_g2p(marked))
    else:
        for part in manual.split("|"):
            part = part.strip()
            if part == "@":
                variants.append(ru_g2p(marked))
                continue
            phones, letters = parse_groups(part)
            if "".join(letters) != word:
                raise ValueError(f"letters {''.join(letters)!r} do not spell {word!r}")
            variants.append((phones, letters))
    return word, variants


class Russian(TableLanguage):
    code = "ru"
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
        if not word or any(
            ch not in VOWEL_LETTERS and ch not in CONSONANTS and ch not in SIGNS for ch in word.lower()
        ):
            return None
        if stressed_index(word) is None:
            return None
        phones, letters = ru_g2p(word)
        return LexiconEntry(phones=phones, letters=letters)
