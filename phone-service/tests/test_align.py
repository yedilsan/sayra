import numpy as np
import pytest

from sayra_phones.analyzer import UnknownWordError, analyze
from sayra_phones.languages.en import English
from sayra_phones.phones import merge_tokens


@pytest.fixture()
def en():
    lang = English()
    for word, phones in {
        "rabbit": "R AE1 B AH0 T",
        "sunshine": "S AH1 N SH AY2 N",
        "car": "K AA1 R",
        "bird": "B ER1 D",
        "chair": "CH EH1 R",
        "fish": "F IH1 SH",
        "three": "TH R IY1",
        "yellow": "Y EH1 L OW0",
        "water": "W AO1 T ER0",
    }.items():
        lang.add_pronunciation(word, phones.split())
    return lang


class Fake:
    name = "fake"

    def __init__(self, ipa: str):
        self.tokens = ["▁"] + [ch for ch in ipa if ch != " "]

    def recognize(self, samples):
        return self.tokens


SILENCE = np.zeros(16000, dtype=np.float32)


def run(en, word, ipa):
    return analyze(en, Fake(ipa), SILENCE, word)


def statuses(result):
    return [(a.status, a.expected, a.heard) for a in result.alignment]


def test_merge_tokens_attaches_modifiers():
    segs = merge_tokens(["▁", "k", "ʰ", "ə", "˞", "ː"])
    assert [s.ipa for s in segs] == ["kʰ", "ə˞ː"]
    assert segs[1].rhotic


@pytest.mark.parametrize(
    "word, ipa",
    [
        ("rabbit", "ɹæbət"),
        ("rabbit", "ɹæbɪt"),  # weak vowel said as ɪ is fine
        ("sunshine", "sʌnʃaɪn"),
        ("car", "kɑɹ"),
        ("car", "kɑ˞"),  # r-coloured vowel covers both AA and R
        ("bird", "bə˞d"),
        ("bird", "bɜɹd"),
        ("chair", "tʃɛɹ"),
        ("water", "wɔɾə˞"),  # American flap for T
        ("yellow", "jɛloʊ"),
        ("yellow", "jɛlo"),
    ],
)
def test_correct_pronunciations(en, word, ipa):
    result = run(en, word, ipa)
    assert result.is_correct, statuses(result)
    assert result.score == 100.0
    assert result.errors == []


def test_r_said_as_w(en):
    result = run(en, "rabbit", "wæbət")
    assert not result.is_correct
    assert result.errors == [{"index": 0, "expected": "ɹ", "heard": "w", "type": "substituted"}]
    assert result.score == 80.0
    assert "/ɹ/" in result.feedback and "/w/" in result.feedback
    assert result.tips


def test_th_said_as_f_and_s(en):
    assert run(en, "three", "fɹi").errors[0]["heard"] == "f"
    assert run(en, "three", "sɹi").errors[0]["heard"] == "s"


def test_sh_said_as_s(en):
    result = run(en, "fish", "fɪs")
    assert [e["heard"] for e in result.errors] == ["s"]


def test_missing_sound(en):
    result = run(en, "car", "kɑ")
    assert result.errors == [{"index": 2, "expected": "ɹ", "heard": None, "type": "deleted"}]
    assert "missing" in result.feedback


def test_extra_sound_lowers_score_but_not_correctness(en):
    result = run(en, "fish", "fɪʃə")
    assert result.is_correct
    assert result.score == 75.0
    assert result.alignment[-1].status == "inserted"


def test_diphthong_heard_for_monophthong_is_one_substitution(en):
    result = run(en, "fish", "faɪʃ")
    assert result.errors == [{"index": 1, "expected": "ɪ", "heard": "aɪ", "type": "substituted"}]


def test_single_sound_target_ignores_added_vowel(en):
    result = run(en, "r", "ɹə")
    assert result.is_correct and result.score == 100.0
    assert not run(en, "r", "wə").is_correct


def test_nothing_heard(en):
    result = run(en, "rabbit", "")
    assert not result.is_correct
    assert result.score == 0.0
    assert "couldn't hear" in result.feedback
    assert result.heard_speech is False


def test_noise_without_a_vowel_is_not_speech(en):
    # Breathing or a click comes out as a glottal stop or a lone consonant.
    result = run(en, "yellow", "ʔ")
    assert result.heard_speech is False
    assert result.score == 0.0 and not result.is_correct
    assert "couldn't hear" in result.feedback


def test_a_word_with_a_vowel_is_speech(en):
    assert run(en, "yellow", "jɛloʊ").heard_speech is True
    assert run(en, "yellow", "jɛ").heard_speech is True


def test_single_sound_target_needs_no_vowel(en):
    assert run(en, "r", "ɹ").heard_speech is True


def test_unknown_word(en):
    with pytest.raises(UnknownWordError):
        run(en, "qwzx", "")


def test_cmudict_format(tmp_path):
    path = tmp_path / "cmudict.dict"
    path.write_text("rabbit R AE1 B AH0 T\nread R EH1 D\nread(2) R IY1 D # verb\n", encoding="utf-8")
    lang = English(path)
    assert lang.lookup("Rabbit").phones == ["R", "AE1", "B", "AH0", "T"]
    assert lang.lookup("read").phones == ["R", "EH1", "D"]
    assert lang.lookup("rabbit read").phones == ["R", "AE1", "B", "AH0", "T", "R", "EH1", "D"]


def test_ctc_greedy_collapses_repeats_and_blanks():
    from sayra_phones.recognizer import ctc_greedy

    vocab = {0: "<blk>", 1: "w", 2: "æ"}
    frames = np.array([[0, 5, 0], [0, 5, 0], [5, 0, 0], [0, 0, 5], [0, 0, 5]], dtype=np.float32)
    assert ctc_greedy(frames, vocab) == ["w", "æ"]
