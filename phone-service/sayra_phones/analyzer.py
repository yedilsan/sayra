"""From audio + target word to a per-sound result the app can show."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

import numpy as np

from .align import AlignedPhone, align
from .confidence import annotate, apply_threshold
from .languages.base import Language
from .phones import merge_tokens, merge_tokens_with_spans


class Recognizer(Protocol):
    name: str

    def recognize(self, samples: np.ndarray) -> list[str]: ...


class UnknownWordError(ValueError):
    pass


@dataclass
class Analysis:
    word: str
    language: str
    expected: list[str]
    expected_ipa: list[str]
    heard: list[str]
    alignment: list[AlignedPhone]
    score: float
    is_correct: bool
    feedback: str
    tips: str
    model: str
    errors: list[dict] = field(default_factory=list)
    # False when ZIPA heard nothing that could be the word (no sound, or no vowel in a word).
    heard_speech: bool = True

    def to_dict(self) -> dict:
        return {
            "word": self.word,
            "language": self.language,
            "expected": [
                {"phone": p, "ipa": ipa} for p, ipa in zip(self.expected, self.expected_ipa)
            ],
            "heard": self.heard,
            "alignment": [a.to_dict() for a in self.alignment],
            "errors": self.errors,
            "score": self.score,
            "isCorrect": self.is_correct,
            "feedback": self.feedback,
            "tips": self.tips,
            "model": self.model,
            "heardSpeech": self.heard_speech,
        }


def score_alignment(alignment: list[AlignedPhone], expected_count: int, is_sound: bool) -> float:
    """Share of expected sounds said correctly, minus extra sounds, as 0-100."""
    if expected_count == 0:
        return 0.0
    correct = sum(1 for a in alignment if a.status == "correct")
    inserted = 0 if is_sound else sum(1 for a in alignment if a.status == "inserted")
    return round(100.0 * correct / (expected_count + inserted), 1)


def heard_speech(lang: Language, segments: list, is_sound: bool) -> bool:
    """Something word-like was heard: any sound for a single-sound target, else a vowel.

    Noise and breathing come out as nothing, a glottal stop or a lone consonant; every
    English word has a vowel, so a word with none heard is treated as not said.
    """
    if not segments:
        return False
    return is_sound or any(lang.symbol_is_vowel(s.base) for s in segments)


def _feedback(lang: Language, word: str, alignment: list[AlignedPhone], heard_any: bool) -> tuple[str, str]:
    if not heard_any:
        return (
            "I couldn't hear anything. Hold the button and say the word a bit louder.",
            "Keep the phone close and try again in a quiet place.",
        )
    mistakes = [a for a in alignment if a.status in ("substituted", "deleted")]
    if not mistakes:
        return (f'Great job! Every sound in "{word}" was clear.', "")
    first = mistakes[0]
    target = f"/{first.expected_ipa}/"
    if first.status == "substituted":
        text = f"Nice try! The {target} sound came out like /{first.heard}/."
    else:
        text = f"Nice try! The {target} sound was missing."
    if len(mistakes) > 1:
        text += f" {len(mistakes) - 1} more sound(s) to practise."
    return text, lang.tip(first.expected or "")


def analyze(
    lang: Language,
    recognizer: Recognizer,
    samples: np.ndarray,
    word: str,
    error_threshold: float = 1.0,
) -> Analysis:
    """``error_threshold`` < 1 drops mistakes ZIPA was unsure about (see confidence.py)."""
    entry = lang.lookup(word)
    if entry is None:
        raise UnknownWordError(f'no pronunciation for "{word}" in the {lang.code} lexicon')
    decode = getattr(recognizer, "decode", None)
    if decode is not None:
        decoded = decode(samples)
        segments, seg_spans = merge_tokens_with_spans(decoded.tokens, decoded.spans)
        alignment = align(lang, entry.phones, segments)
        annotate(lang, alignment, seg_spans, decoded.log_probs, recognizer.symbol_ids)
        alignment = apply_threshold(alignment, error_threshold)
    else:
        segments = merge_tokens(recognizer.recognize(samples))
        alignment = align(lang, entry.phones, segments)
    spoke = heard_speech(lang, segments, entry.is_sound)
    score = score_alignment(alignment, len(entry.phones), entry.is_sound) if spoke else 0.0
    errors = [
        {"index": a.index, "expected": a.expected_ipa, "heard": a.heard, "type": a.status}
        for a in alignment
        if a.status in ("substituted", "deleted")
    ]
    feedback, tips = _feedback(lang, word, alignment, spoke)
    return Analysis(
        word=word,
        language=lang.code,
        expected=entry.phones,
        expected_ipa=[lang.phone_ipa(p) for p in entry.phones],
        heard=[s.ipa for s in segments],
        alignment=alignment,
        score=score,
        is_correct=spoke and not errors,
        feedback=feedback,
        tips=tips,
        model=recognizer.name,
        errors=errors,
        heard_speech=spoke,
    )
