"""Scoring one practice sound inside a syllable or word ("Sounds" practice)."""

import numpy as np
import pytest

from sayra_phones.analyzer import UnknownWordError, analyze, position_of
from sayra_phones.languages.en import PRACTICE_SOUNDS, SYLLABLES, English

SILENCE = np.zeros(16000, dtype=np.float32)


class Fake:
    name = "fake"

    def __init__(self, ipa: str):
        self.tokens = ["▁"] + [ch for ch in ipa if ch != " "]

    def recognize(self, samples):
        return self.tokens


@pytest.fixture()
def en():
    lang = English()
    for word, phones in {
        "rabbit": "R AE1 B AH0 T",
        "carrot": "K AE1 R AH0 T",
        "car": "K AA1 R",
        "fish": "F IH1 SH",
        "toothbrush": "T UW1 TH B R AH0 SH",
        "lamp": "L AE1 M P",
    }.items():
        lang.add_pronunciation(word, phones.split())
    return lang


def run(en, word, ipa, target):
    return analyze(en, Fake(ipa), SILENCE, word, target=target).to_dict()


def test_syllables_come_from_the_hand_lexicon(en):
    assert en.lookup("ra").phones == ["R", "AA1"]
    assert en.lookup("sho").phones == ["SH", "OW1"]
    # CMUdict says "tho" is DH OW; the practice syllable is the TH sound.
    assert en.lookup("tho").phones == ["TH", "OW1"]
    assert en.lookup("lu").is_sound is False
    assert len(SYLLABLES) == 3 * len(PRACTICE_SOUNDS)


def test_target_sound_right_rest_of_word_wrong_is_full_score(en):
    out = run(en, "carrot", "tæɹɪt", "r")  # k said as t, but r is fine
    assert out["score"] == 100.0
    assert out["isCorrect"] is True
    assert out["errors"] == []
    assert out["target"] == {
        "sound": "r", "ipa": "ɹ", "indices": [2], "position": "middle", "correct": 1, "total": 1,
    }


def test_target_sound_substituted(en):
    out = run(en, "carrot", "kæwət", "r")
    assert out["score"] == 0.0
    assert out["isCorrect"] is False
    assert out["errors"] == [{"index": 2, "expected": "ɹ", "heard": "w", "type": "substituted"}]
    assert "came out like /w/" in out["feedback"]
    assert out["tips"]


def test_target_at_start_in_syllable(en):
    out = run(en, "ra", "wɑ", "r")
    assert out["target"]["position"] == "start"
    assert out["score"] == 0.0
    out = run(en, "ra", "ɹɑ", "r")
    assert out["score"] == 100.0 and out["isCorrect"] is True


def test_r_at_end_heard_as_r_coloured_vowel(en):
    out = run(en, "car", "kɑ˞", "r")
    assert out["target"]["position"] == "end"
    assert out["score"] == 100.0


def test_r_at_end_dropped(en):
    out = run(en, "car", "kɑ", "r")
    assert out["score"] == 0.0
    assert out["errors"][0]["type"] == "deleted"
    assert "missing" in out["feedback"]


def test_target_in_the_middle_of_a_long_word(en):
    out = run(en, "toothbrush", "tufbwʌʃ", "th")
    assert out["target"]["indices"] == [2]
    assert out["errors"] == [{"index": 2, "expected": "θ", "heard": "f", "type": "substituted"}]


def test_word_without_the_sound_is_rejected(en):
    with pytest.raises(UnknownWordError):
        run(en, "fish", "fɪʃ", "r")
    with pytest.raises(UnknownWordError):
        run(en, "fish", "fɪʃ", "qq")


def test_nothing_heard_scores_zero(en):
    out = run(en, "rabbit", "ʔ", "r")
    assert out["heardSpeech"] is False
    assert out["score"] == 0.0
    assert out["target"]["correct"] == 0


def test_without_target_scoring_is_unchanged(en):
    out = run(en, "rabbit", "wæbət", None)
    assert out["target"] is None
    assert out["score"] == 80.0


def test_position_of():
    assert position_of([0], 4) == "start"
    assert position_of([3], 4) == "end"
    assert position_of([1, 3], 4) == "middle"
