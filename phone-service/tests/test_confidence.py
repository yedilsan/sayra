from pathlib import Path

import numpy as np
import pytest

from sayra_phones.analyzer import analyze
from sayra_phones.languages.en import English
from sayra_phones.recognizer import Decoded, ctc_greedy_spans, load_tokens, log_softmax

TOKENS = load_tokens(Path(__file__).resolve().parent.parent / "sayra_phones" / "zipa_tokens.txt")
IDS = {sym: idx for idx, sym in TOKENS.items()}


def frames(*rows: dict[str, float]) -> np.ndarray:
    """One frame per dict of symbol -> probability; the rest goes to blank."""
    out = np.full((len(rows), len(TOKENS)), 1e-6, dtype=np.float64)
    for t, row in enumerate(rows):
        for sym, p in row.items():
            out[t, IDS[sym]] = p
        out[t, 0] = max(1e-6, 1.0 - sum(row.values()))
    out /= out.sum(axis=1, keepdims=True)
    return np.log(out).astype(np.float32)


class FakeDecoder:
    name = "fake/model.onnx"
    symbol_ids = IDS

    def __init__(self, log_probs: np.ndarray):
        self.log_probs = log_probs

    def decode(self, samples):
        tokens, spans = ctc_greedy_spans(self.log_probs, TOKENS)
        return Decoded(tokens, spans, self.log_probs)

    def recognize(self, samples):
        return self.decode(samples).tokens


@pytest.fixture()
def en():
    lang = English()
    lang.add_pronunciation("rabbit", "R AE1 B AH0 T".split())
    return lang


# "rabbit" where the first sound is w (60 %) but ZIPA also gave ɹ 35 %.
TORN = frames({}, {"w": 0.6, "ɹ": 0.35}, {}, {"æ": 0.9}, {}, {"b": 0.9}, {"ə": 0.9}, {"t": 0.9}, {})
# The same, but ZIPA was sure it was w.
SURE = frames({}, {"w": 0.97, "ɹ": 0.001}, {}, {"æ": 0.9}, {}, {"b": 0.9}, {"ə": 0.9}, {"t": 0.9}, {})


def test_greedy_spans_follow_repeated_frames():
    lp = frames({"w": 0.9}, {"w": 0.9}, {}, {"æ": 0.9})
    tokens, spans = ctc_greedy_spans(lp, TOKENS)
    assert tokens == ["w", "æ"]
    assert spans == [(0, 1), (3, 3)]


def test_log_softmax_keeps_log_probs():
    lp = frames({"w": 0.6})
    assert np.allclose(log_softmax(lp), lp, atol=1e-5)


def test_expected_prob_is_recorded_on_mistakes(en):
    result = analyze(en, FakeDecoder(TORN), np.zeros(16000, dtype=np.float32), "rabbit")
    first = result.alignment[0]
    assert first.status == "substituted" and first.heard == "w"
    assert first.expected_prob == pytest.approx(0.35, abs=0.01)
    assert result.to_dict()["alignment"][0]["expectedProb"] == pytest.approx(0.35, abs=0.01)
    # Correct phones carry no value.
    assert all(a.expected_prob is None for a in result.alignment[1:])


def test_threshold_drops_unsure_mistakes_only(en):
    torn = analyze(en, FakeDecoder(TORN), np.zeros(16000, dtype=np.float32), "rabbit", error_threshold=0.1)
    assert torn.is_correct and not torn.errors and torn.score == 100.0
    sure = analyze(en, FakeDecoder(SURE), np.zeros(16000, dtype=np.float32), "rabbit", error_threshold=0.1)
    assert not sure.is_correct
    assert sure.errors[0]["heard"] == "w"


def test_threshold_one_keeps_every_mistake(en):
    result = analyze(en, FakeDecoder(TORN), np.zeros(16000, dtype=np.float32), "rabbit", error_threshold=1.0)
    assert result.errors and result.errors[0]["type"] == "substituted"


def test_deleted_phone_looks_in_the_gap(en):
    # B missing: ZIPA gave b only 0.2 % in the gap between æ and ə.
    lp = frames({"ɹ": 0.9}, {}, {"æ": 0.9}, {"b": 0.002}, {"ə": 0.9}, {"t": 0.9})
    result = analyze(en, FakeDecoder(lp), np.zeros(16000, dtype=np.float32), "rabbit")
    deleted = [a for a in result.alignment if a.status == "deleted"]
    assert [a.expected for a in deleted] == ["B"]
    assert deleted[0].expected_prob == pytest.approx(0.002, rel=0.1)
    kept = analyze(en, FakeDecoder(lp), np.zeros(16000, dtype=np.float32), "rabbit", error_threshold=0.01)
    assert [e["type"] for e in kept.errors] == ["deleted"]
    dropped = analyze(en, FakeDecoder(lp), np.zeros(16000, dtype=np.float32), "rabbit", error_threshold=0.001)
    assert not dropped.errors


def test_silence_with_a_little_noise_is_not_a_perfect_score(en):
    # Long silence, one noise blip, and the model giving r/æ/b 2 % here and there.
    rows = [{} for _ in range(40)]
    rows[5] = {"ɹ": 0.02}
    rows[15] = {"ʔ": 0.9}
    rows[25] = {"æ": 0.02, "b": 0.02, "ə": 0.02, "t": 0.02}
    result = analyze(en, FakeDecoder(frames(*rows)), np.zeros(16000, dtype=np.float32), "rabbit",
                     error_threshold=0.01)
    assert not result.is_correct
    assert result.score < 50  # the glottal blip may count as the final t


def test_missing_sound_is_not_found_far_away(en):
    # "rabbi" + a long pause; the t only shows up 2 s later in background noise.
    rows = [{"ɹ": 0.9}, {"æ": 0.9}, {"b": 0.9}, {"ə": 0.9}] + [{} for _ in range(50)] + [{"t": 0.05}, {}]
    result = analyze(en, FakeDecoder(frames(*rows)), np.zeros(16000, dtype=np.float32), "rabbit",
                     error_threshold=0.01)
    assert [e["type"] for e in result.errors] == ["deleted"]


def test_a_different_word_is_not_forgiven(en):
    # "dog" instead of "rabbit": each sound lines up with one of rabbit's, and ZIPA gave
    # the expected sounds 2 % here and there. That must not be forgiven into 100 %.
    bg = {"ɹ": 0.02, "æ": 0.02, "b": 0.02, "ə": 0.02, "t": 0.02}
    rows = [{}, {"d": 0.9, **bg}, {}, {"ɑ": 0.9, **bg}, {}, {"ɡ" if "ɡ" in IDS else "g": 0.9, **bg}, {}]
    result = analyze(en, FakeDecoder(frames(*rows)), np.zeros(16000, dtype=np.float32), "rabbit",
                     error_threshold=0.01)
    assert not result.is_correct
    assert result.score < 50
    assert result.feedback == 'That sounded like a different word. Try saying "rabbit".'
