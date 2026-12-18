"""From audio + target word to a per-sound result the app can show."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

import numpy as np

from .align import AlignedPhone, align
from .confidence import annotate, apply_threshold, word_was_heard
from .languages.base import Language, LexiconEntry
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
    # Set when only one sound of the word is scored ("Sounds" practice): which sound,
    # where it is in the word and how many of its places were said right.
    target: dict | None = None
    # Letters of the word for each expected phone (Russian, Kazakh), else None.
    letters: list[str] | None = None

    def to_dict(self) -> dict:
        expected = [{"phone": p, "ipa": ipa} for p, ipa in zip(self.expected, self.expected_ipa)]
        if self.letters is not None:
            for item, letters in zip(expected, self.letters):
                item["letters"] = letters
        return {
            "word": self.word,
            "language": self.language,
            "expected": expected,
            "heard": self.heard,
            "alignment": [a.to_dict() for a in self.alignment],
            "errors": self.errors,
            "score": self.score,
            "isCorrect": self.is_correct,
            "feedback": self.feedback,
            "tips": self.tips,
            "model": self.model,
            "heardSpeech": self.heard_speech,
            "target": self.target,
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


def _msg(lang: Language, key: str, english: str, **values) -> str:
    template = lang.message(key)
    if isinstance(values.get("word"), str):
        # The child sees «рыба»; the stress mark (U+0301) only helps read the word.
        values["word"] = values["word"].replace("\u0301", "")
    return (template or english).format(**values)


def _label(lang: Language, a: AlignedPhone, letters: list[str] | None) -> str:
    own = letters[a.index] if letters and a.index is not None and a.index < len(letters) else None
    return lang.sound_label(a.expected or "", own)


def _feedback(
    lang: Language,
    word: str,
    alignment: list[AlignedPhone],
    heard_any: bool,
    letters: list[str] | None = None,
) -> tuple[str, str]:
    if not heard_any:
        return (
            _msg(lang, "not_heard", "I couldn't hear anything. Hold the button and say the word a bit louder."),
            _msg(lang, "not_heard_tip", "Keep the phone close and try again in a quiet place."),
        )
    mistakes = [a for a in alignment if a.status in ("substituted", "deleted")]
    if not mistakes:
        return _msg(lang, "all_correct", 'Great job! Every sound in "{word}" was clear.', word=word), ""
    first = mistakes[0]
    exp = _label(lang, first, letters)
    if first.status == "substituted":
        text = _msg(
            lang, "substituted", "Nice try! The {exp} sound came out like {heard}.",
            exp=exp, heard=lang.heard_label(first.heard),
        )
    else:
        text = _msg(lang, "deleted", "Nice try! The {exp} sound was missing.", exp=exp)
    if len(mistakes) > 1:
        text += _msg(lang, "more", " {n} more sound(s) to practise.", n=len(mistakes) - 1)
    return text, lang.tip(first.expected or "")


def target_indices(lang: Language, phones: list[str], sound: str) -> list[int]:
    """Where the practice sound (``"r"``) is in the word's phones; errors if nowhere."""
    sound_phones = lang.sound_phones(sound)
    if not sound_phones:
        raise UnknownWordError(f'unknown target sound "{sound}" in {lang.code}')
    wanted = {lang.target_key(p) for p in sound_phones}
    indices = [i for i, p in enumerate(phones) if lang.target_key(p) in wanted]
    if not indices:
        raise UnknownWordError(f'the word has no "{sound}" sound')
    return indices


def _target_feedback(
    lang: Language,
    word: str,
    mistakes: list[AlignedPhone],
    phone: str,
    heard_any: bool,
    exp: str | None = None,
) -> tuple[str, str]:
    exp = exp or lang.sound_label(phone)
    if not heard_any:
        return _feedback(lang, word, [], heard_any)
    if not mistakes:
        return _msg(lang, "target_correct", 'Great job! The {exp} sound in "{word}" was clear.', exp=exp, word=word), ""
    first = mistakes[0]
    if first.status == "substituted":
        text = _msg(
            lang, "target_substituted", 'Nice try! In "{word}" the {exp} sound came out like {heard}.',
            exp=exp, word=word, heard=lang.heard_label(first.heard),
        )
    else:
        text = _msg(lang, "target_deleted", 'Nice try! In "{word}" the {exp} sound was missing.', exp=exp, word=word)
    return text, lang.tip(phone)


def _fit(alignment: list[AlignedPhone], wanted: list[int] | None) -> float:
    """How well one pronunciation explains what was heard: correct minus wrong sounds."""
    scored = [a for a in alignment if a.status != "inserted"]
    if wanted is not None:
        scored = [a for a in scored if a.index in wanted]
    correct = sum(1 for a in scored if a.status == "correct")
    inserted = sum(1 for a in alignment if a.status == "inserted")
    return correct - (len(scored) - correct) - 0.5 * inserted


def position_of(indices: list[int], length: int) -> str:
    """start, middle or end of the word, for the first place of the sound."""
    first = indices[0]
    if first == 0:
        return "start"
    return "end" if first == length - 1 else "middle"


def analyze(
    lang: Language,
    recognizer: Recognizer,
    samples: np.ndarray,
    word: str,
    error_threshold: float = 1.0,
    target: str | None = None,
) -> Analysis:
    """``error_threshold`` < 1 drops mistakes ZIPA was unsure about (see confidence.py).

    With ``target`` (a sound id such as ``"r"``) only that sound is scored: the rest of
    the word may be said loosely, as when a speech therapist checks one sound.
    """
    found = lang.lookup(word)
    if found is None:
        raise UnknownWordError(f'no pronunciation for "{word}" in the {lang.code} lexicon')
    candidates = [found, *found.variants]
    decode = getattr(recognizer, "decode", None)
    if decode is not None:
        decoded = decode(samples)
        segments, seg_spans = merge_tokens_with_spans(decoded.tokens, decoded.spans)
    else:
        segments = merge_tokens(recognizer.recognize(samples))
    best: tuple[float, LexiconEntry, list[AlignedPhone], list[int] | None] | None = None
    for k, entry in enumerate(candidates):
        try:
            wanted = target_indices(lang, entry.phones, target) if target else None
        except UnknownWordError:
            if k == 0:
                raise
            continue  # this variant lacks the practice sound
        alignment = align(lang, entry.phones, segments)
        if decode is not None:
            annotate(lang, alignment, seg_spans, decoded.log_probs, recognizer.symbol_ids)
            alignment = apply_threshold(
                alignment, error_threshold, lambda a: lang.is_confusion(a.expected or "", a.heard)
            )
        fit = _fit(alignment, wanted)
        # The first (main) pronunciation wins ties.
        if best is None or fit > best[0] + 1e-9:
            best = (fit, entry, alignment, wanted)
    assert best is not None
    _, entry, alignment, wanted = best
    spoke = heard_speech(lang, segments, entry.is_sound)
    mistakes = [
        a
        for a in alignment
        if a.status in ("substituted", "deleted") and (wanted is None or a.index in wanted)
    ]
    errors = [
        {"index": a.index, "expected": a.expected_ipa, "heard": a.heard, "type": a.status}
        for a in mistakes
    ]
    target_info = None
    if wanted is None:
        score = score_alignment(alignment, len(entry.phones), entry.is_sound) if spoke else 0.0
        if spoke and not entry.is_sound and not word_was_heard([a.status for a in alignment]):
            # Fewer than half the sounds were right: most likely another word was said.
            feedback = _msg(lang, "other_word", 'That sounded like a different word. Try saying "{word}".', word=word)
            tips = ""
        else:
            feedback, tips = _feedback(lang, word, alignment, spoke, entry.letters)
    else:
        correct = len(wanted) - len(mistakes) if spoke else 0
        score = round(100.0 * correct / len(wanted), 1)
        phone = entry.phones[wanted[0]]
        own = entry.letters[wanted[0]] if entry.letters else None
        feedback, tips = _target_feedback(
            lang, word, mistakes, phone, spoke, lang.sound_label(phone, own)
        )
        target_info = {
            "sound": target.strip().lower(),
            "ipa": lang.phone_ipa(phone),
            "indices": wanted,
            "position": position_of(wanted, len(entry.phones)),
            "correct": correct,
            "total": len(wanted),
        }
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
        target=target_info,
        letters=entry.letters,
    )
