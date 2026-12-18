"""Kazakh: pronunciations from spelling, and scoring against ZIPA symbols."""

import csv
from pathlib import Path

import numpy as np
import pytest

from sayra_phones.align import align
from sayra_phones.analyzer import analyze
from sayra_phones.languages.kk import Kazakh, kk_g2p
from sayra_phones.phones import merge_tokens

SILENCE = np.zeros(16000, dtype=np.float32)

# Epitran's kaz-Cyrl letter map (github.com/dmort27/epitran, MIT licence), which ZIPA's
# Kazakh training labels came from.
EPITRAN = {
    "а": "ɑ", "ә": "æ", "б": "b", "в": "v", "г": "ɡ", "ғ": "ʁ", "д": "d", "е": "je",
    "ё": "jo", "ж": "ʒ", "з": "z", "и": "ij", "й": "j", "к": "k", "қ": "q", "л": "l",
    "м": "m", "н": "n", "ң": "ŋ", "о": "o", "ө": "ʏ", "п": "p", "р": "r", "с": "s",
    "т": "t", "у": "w", "ұ": "ʊ", "ф": "f", "х": "χ", "һ": "h", "ц": "ts", "ч": "tɕ",
    "ш": "ʃ", "щ": "ɕː", "ы": "ə", "і": "ɪ", "э": "e", "ю": "juw", "я": "jɑ", "ү": "ʏ",
}


class Fake:
    name = "fake"

    def __init__(self, ipa: str):
        self.tokens = ["▁"] + [ch for ch in ipa if ch != " "]

    def recognize(self, samples):
        return self.tokens


@pytest.fixture(scope="module")
def kk():
    return Kazakh()


@pytest.mark.parametrize(
    "word, ipa",
    [
        ("қоян", "qojɑn"),
        ("күн", "kʏn"),
        ("шам", "ʃɑm"),
        ("балық", "bɑləq"),
        ("ағаш", "ɑʁɑʃ"),
        ("таң", "tɑŋ"),
        ("көз", "køz"),
        ("құс", "qʊs"),
        ("ит", "it"),
        ("су", "su"),  # у after a consonant: ʊw, one sound
        ("ауыз", "ɑwəz"),  # у after a vowel: w
        ("аю", "ɑju"),
        ("сәлем", "sælem"),
        ("ірімшік", "ɪrɪmʃɪk"),
        ("һ", "h"),
    ],
)
def test_rules(word, ipa):
    assert "".join(kk_g2p(word)[0]) == ipa


def test_letters_spell_the_word():
    phones, letters = kk_g2p("қоян")
    assert letters == ["қ", "о", "я", "", "н"]
    assert len(phones) == len(letters)


def test_every_app_word_is_in_the_lexicon(kk):
    assert kk.lexicon_size >= 140
    for word in ["қоян", "күн", "шам", "балық", "сары", "мысық", "доп", "банан", "машина", "аяқкиім"]:
        assert word in kk.words, word


def test_any_cyrillic_word_is_read(kk):
    assert kk.lookup("бала") is not None
    assert kk.lookup("hello") is None


def test_stress_mark_is_ignored(kk):
    assert kk.lookup("қоя\u0301н").phones == kk.lookup("қоян").phones


def test_epitran_labels_score_all_correct(kk):
    """Each word as ZIPA's Kazakh training labels write it must count as said right."""
    failures = []
    for word in kk.words:
        if any(ch * 2 in word for ch in set(word)):
            continue  # Epitran writes double letters twice (ванна = vɑnnɑ); speech has one
        ref = "".join(EPITRAN.get(ch, "") for ch in word)
        good = any(
            all(a.status == "correct" for a in align(kk, e.phones, merge_tokens(list(ref))))
            for e in kk.pronunciations(word)
        )
        if not good:
            failures.append((word, ref))
    assert failures == []


def run(kk, word, ipa, target=None):
    return analyze(kk, Fake(ipa), SILENCE, word, target=target).to_dict()


def test_correct_word(kk):
    out = run(kk, "қоян", "qojɑn")
    assert out["isCorrect"]
    assert out["feedback"] == "Жарайсың! «қоян» сөзіндегі барлық дыбыс анық шықты."


def test_q_as_k_is_a_mistake(kk):
    out = run(kk, "қоян", "kojɑn")
    assert not out["isCorrect"]
    assert out["feedback"] == "Жақсы талпыныс! «қ» дыбысы «к» болып естілді."
    assert "тереңірек" in out["tips"]


def test_ng_as_n_is_a_mistake(kk):
    assert not run(kk, "таң", "tɑn")["isCorrect"]


def test_ө_and_ү_are_not_told_apart(kk):
    # ZIPA writes both as ʏ: neither is called a mistake.
    assert run(kk, "көз", "kʏz")["isCorrect"]
    assert run(kk, "күн", "kʏn")["isCorrect"]


def test_glides_are_fine(kk):
    assert run(kk, "екі", "jekɪ")["isCorrect"]  # е said with й
    assert run(kk, "су", "sʊw")["isCorrect"]  # у as two symbols
    assert run(kk, "ит", "ɪjt")["isCorrect"]  # и as two symbols


def test_nasal_assimilation_variant(kk):
    assert run(kk, "жаңбыр", "ʒɑmbər")["isCorrect"]


def test_practice_sound(kk):
    out = run(kk, "қоян", "kojɑn", target="қ")
    assert out["score"] == 0.0
    assert out["feedback"] == "Жақсы талпыныс! «қоян» сөзінде «қ» дыбысы «к» болып естілді."
    assert run(kk, "қ", "q")["isCorrect"]


def test_expected_items_carry_letters(kk):
    out = run(kk, "балық", "bɑləq")
    assert [e["letters"] for e in out["expected"]] == ["б", "а", "л", "ы", "қ"]


def test_a_different_word_is_not_forgiven(kk):
    # Asked for «ойнау», said «айту»: four of five sounds line up with something, and
    # ZIPA gave the expected sounds 2 % nearby. Before, every mistake was forgiven (100 %).
    from test_confidence import FakeDecoder, frames

    rows = [{}, {"ɑ": 0.9, "o": 0.02, "n": 0.02}, {}, {"j": 0.9, "o": 0.02, "n": 0.02},
            {"t": 0.9, "n": 0.02, "ɑ": 0.02}, {}, {"u": 0.9, "w": 0.02}, {}]
    result = analyze(kk, FakeDecoder(frames(*rows)), np.zeros(16000, dtype=np.float32), "ойнау",
                     error_threshold=0.01)
    assert not result.is_correct
    assert result.score < 50
    assert result.feedback == "Басқа сөз естілген сияқты. «ойнау» деп айтып көр."


def test_a_short_different_word_scores_low(kk):
    # Asked for «мысық», said «ит».
    from test_confidence import FakeDecoder, frames

    rows = [{}, {"ɪ": 0.9, "ə": 0.02}, {"j": 0.5}, {}, {"t": 0.9, "s": 0.02}, {}]
    result = analyze(kk, FakeDecoder(frames(*rows)), np.zeros(16000, dtype=np.float32), "мысық",
                     error_threshold=0.01)
    assert result.score < 30  # no star in the app
    assert result.feedback == "Басқа сөз естілген сияқты. «мысық» деп айтып көр."


def test_vowel_swap_is_kept(kk):
    # қоян said as қойон: a Kazakh vowel is not reduced, so ɑ heard as o is a mistake
    # even when ZIPA gave ɑ a little probability.
    from test_confidence import FakeDecoder, frames

    rows = [{}, {"q": 0.9}, {"o": 0.9}, {"j": 0.9}, {"o": 0.85, "ɑ": 0.1}, {"n": 0.9}, {}]
    out = analyze(kk, FakeDecoder(frames(*rows)), SILENCE, "қоян", error_threshold=0.01)
    assert [e["heard"] for e in out.errors] == ["o"]
