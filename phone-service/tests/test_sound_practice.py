"""The app's "Sounds" practice lists (mobile/src/content/sound-practice.ts) fit this service.

Every syllable and word of a Russian or Kazakh practice must be readable here, and must
have the practice sound exactly once, or the child gets an error or a score for the wrong
place. English needs the downloaded CMUdict, so it is not checked here; Japanese is scored
elsewhere (no ZIPA model).
"""

import re
from pathlib import Path

import pytest

from sayra_phones.analyzer import target_indices
from sayra_phones.languages import Kazakh, Russian

PRACTICE_FILE = Path(__file__).resolve().parents[2] / "mobile" / "src" / "content" / "sound-practice.ts"

LANGUAGES = {"RU": Russian, "KZ": Kazakh}

# practice('р', ['ра', 'ро', 'ру'], ['ры\u0301ба', 'рука\u0301'], 'коро\u0301ва', 'топо\u0301р'),
PRACTICE = re.compile(
    r"practice\(\s*'([^']+)',\s*\[([^\]]*)\],\s*\[([^\]]*)\],\s*'([^']+)',\s*'([^']+)'\s*\)"
)
BLOCK = re.compile(r"^  (EN|RU|KZ|JA): \[(.*?)^  \],", re.S | re.M)


def _js_string(text: str) -> str:
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), text)


def _strings(list_text: str) -> list[str]:
    return [_js_string(s) for s in re.findall(r"'([^']+)'", list_text)]


def _practices() -> list[tuple[str, str, str]]:
    if not PRACTICE_FILE.exists():
        pytest.skip("mobile app not next to phone-service")
    source = PRACTICE_FILE.read_text(encoding="utf-8")
    out = []
    for lang, body in BLOCK.findall(source):
        if lang not in LANGUAGES:
            continue
        for sound, syllables, start, middle, end in PRACTICE.findall(body):
            for word in [*_strings(syllables), *_strings(start), _js_string(middle), _js_string(end)]:
                out.append((lang, sound, word))
    return out


def test_every_language_has_practice_sounds():
    langs = {lang for lang, _, _ in _practices()}
    assert langs == {"RU", "KZ"}


@pytest.mark.parametrize("lang_code,sound,word", _practices() if PRACTICE_FILE.exists() else [])
def test_practice_word_has_the_sound_once(lang_code, sound, word):
    lang = LANGUAGES[lang_code]()
    entry = lang.lookup(word)
    assert entry is not None, f"{lang_code} cannot read «{word}»"
    assert len(target_indices(lang, entry.phones, sound)) == 1, (word, entry.phones)
