"""The app's "Sounds" practice lists (mobile/src/content/sound-practice.ts) fit this service.

Every syllable and word of an English, Russian or Kazakh practice must be readable here,
and must have the practice sound exactly once, or the child gets an error or a score for
the wrong place. English is checked only when the CMUdict is downloaded (models/cmudict.dict);
Japanese is scored elsewhere (no ZIPA model).
"""

import re
from pathlib import Path

import pytest

from sayra_phones.analyzer import target_indices
from sayra_phones.languages import English, Kazakh, Russian

PRACTICE_FILE = Path(__file__).resolve().parents[2] / "mobile" / "src" / "content" / "sound-practice.ts"

CMUDICT = Path(__file__).resolve().parents[1] / "models" / "cmudict.dict"

LANGUAGES = {
    "RU": Russian,
    "KZ": Kazakh,
    "EN": lambda: English(CMUDICT),
}

# practice('р', {
#   syllables: ['ра', 'ро', 'ру'],
#   start: ['ры\u0301ба', 'рука\u0301', 'рак'],
#   ...
# }),
PRACTICE = re.compile(r"practice\(\s*'([^']+)',\s*\{(.*?)\}\s*\)", re.S)
STEP = re.compile(r"(\w+):\s*\[([^\]]*)\]")
BLOCK = re.compile(r"^  (EN|RU|KZ|JA): \[(.*?)^  \],", re.S | re.M)


def _js_string(text: str) -> str:
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), text)


def _strings(list_text: str) -> list[str]:
    return [_js_string(s) for s in re.findall(r"'([^']+)'", list_text)]


def _steps() -> list[tuple[str, str, str, list[str]]]:
    """(language, sound, step, words) for every step of every sound in the file."""
    if not PRACTICE_FILE.exists():
        return []
    source = PRACTICE_FILE.read_text(encoding="utf-8")
    out = []
    for lang, body in BLOCK.findall(source):
        for sound, lists in PRACTICE.findall(body):
            for step, words in STEP.findall(lists):
                out.append((lang, sound, step, _strings(words)))
    return out


def _practices() -> list[tuple[str, str, str]]:
    out = []
    for lang, sound, _step, words in _steps():
        if lang not in LANGUAGES or (lang == "EN" and not CMUDICT.exists()):
            continue
        out.extend((lang, sound, word) for word in words)
    return out


def test_every_language_has_practice_sounds():
    if not PRACTICE_FILE.exists():
        pytest.skip("mobile app not next to phone-service")
    langs = {lang for lang, _, _, _ in _steps()}
    assert langs == {"EN", "RU", "KZ", "JA"}


def test_each_step_has_three_items():
    # A practice run is 6 tries, so 3 items make each one come up twice.
    if not PRACTICE_FILE.exists():
        pytest.skip("mobile app not next to phone-service")
    for lang, sound, step, words in _steps():
        assert len(words) == 3, (lang, sound, step, words)


@pytest.mark.parametrize("lang_code,sound,word", _practices() if PRACTICE_FILE.exists() else [])
def test_practice_word_has_the_sound_once(lang_code, sound, word):
    lang = LANGUAGES[lang_code]()
    entry = lang.lookup(word)
    assert entry is not None, f"{lang_code} cannot read «{word}»"
    assert len(target_indices(lang, entry.phones, sound)) == 1, (word, entry.phones)
