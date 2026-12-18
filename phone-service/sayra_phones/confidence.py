"""How sure was ZIPA that a sound was said wrong?

Greedy CTC decoding keeps only the single most likely symbol, so a sound the model was
torn about ("ɹ" 40 %, "w" 55 %) comes out as a clear mistake. For children that means
too many "this sound was wrong" messages on sounds that were fine.

For every phone the alignment marked ``substituted`` or ``deleted`` we look at the
frames where it should be and take the highest probability ZIPA gave to any symbol that
counts as the expected sound (``Language.accepted_symbols``). With an error threshold
``t``, a mistake is kept only when that probability is below ``t``; otherwise the phone
counts as correct. ``t = 1`` keeps every mistake (plain greedy decoding); smaller values
report fewer, surer mistakes.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace

import numpy as np

from .align import AlignedPhone
from .languages.base import Language

# Extra frames on each side of a heard sound. ZIPA outputs one frame per 40 ms.
PAD_FRAMES = 1
# A missing sound is looked for at most this many frames from its heard neighbours, so
# that silence before or after a word cannot "find" it somewhere far away.
GAP_FRAMES = 4
ERROR_STATUSES = ("substituted", "deleted")
MATCHED_STATUSES = ("correct", "substituted")


def _window(a: AlignedPhone, seg_spans: list[tuple[int, int]], frames: int) -> tuple[int, int] | None:
    """First and last frame (inclusive) where the expected phone should be."""
    start, end = a.seg_start, a.seg_end
    if start is None or end is None or not seg_spans:
        return None
    if end > start:  # matched to heard sounds
        lo = seg_spans[start][0] - PAD_FRAMES
        hi = seg_spans[end - 1][1] + PAD_FRAMES
    else:  # deleted: the gap next to the neighbouring heard sounds, kept short
        prev_end = seg_spans[start - 1][1] if start > 0 else None
        next_start = seg_spans[start][0] if start < len(seg_spans) else None
        if prev_end is None:
            lo, hi = next_start - GAP_FRAMES, next_start
        elif next_start is None:
            lo, hi = prev_end, prev_end + GAP_FRAMES
        else:
            lo, hi = prev_end, min(next_start, prev_end + 2 * GAP_FRAMES)
    lo, hi = max(0, lo), min(frames - 1, hi)
    return (lo, hi) if lo <= hi else (hi, lo)


def annotate(
    lang: Language,
    alignment: list[AlignedPhone],
    seg_spans: list[tuple[int, int]],
    log_probs: np.ndarray,
    symbol_ids: dict[str, int],
) -> None:
    """Set ``expected_prob`` on every substituted or deleted phone, in place."""
    frames = log_probs.shape[0]
    if frames == 0:
        return
    for a in alignment:
        if a.status not in ERROR_STATUSES or a.expected is None:
            continue
        ids = sorted({symbol_ids[s] for s in lang.accepted_symbols(a.expected) if s in symbol_ids})
        if not ids:
            continue
        window = _window(a, seg_spans, frames)
        if window is None:
            continue
        lo, hi = window
        probs = np.exp(log_probs[lo : hi + 1, ids]).sum(axis=1)
        a.expected_prob = float(min(1.0, probs.max()))


def word_was_heard(statuses: list[str]) -> bool:
    """At least half of the expected sounds were heard right, before anything is forgiven.

    Otherwise the child most likely said nothing or another word, and no mistake is
    forgiven: silence or a different word must never score 100 %. A sound heard as some
    other sound does not count here, because any word of the same length lines up with
    the expected one sound for sound, and ZIPA nearly always gives the expected sound the
    1 % the threshold asks for. Extra heard sounds count against it, as in the score, so a
    long run of other sounds that happens to contain a few of the word's does not pass.
    """
    expected = [s for s in statuses if s != "inserted"]
    inserted = len(statuses) - len(expected)
    heard_right = sum(1 for s in expected if s == "correct")
    return bool(expected) and 2 * heard_right >= len(expected) + inserted


# A typical speech error (с said as ш, р as л) is forgiven only when ZIPA gave the
# expected sound at least this much: the swaps a speech therapist listens for must not
# disappear under the general threshold.
CONFUSION_THRESHOLD = 0.3


def apply_threshold(
    alignment: list[AlignedPhone],
    threshold: float,
    is_confusion: Callable[[AlignedPhone], bool] | None = None,
) -> list[AlignedPhone]:
    """Copy of the alignment where unsure mistakes count as correct."""
    if threshold >= 1.0 or not word_was_heard([a.status for a in alignment]):
        return list(alignment)
    out = []
    for a in alignment:
        if a.status in ERROR_STATUSES and a.expected_prob is not None:
            limit = threshold
            if is_confusion is not None and a.status == "substituted" and is_confusion(a):
                limit = max(threshold, CONFUSION_THRESHOLD)
            if a.expected_prob >= limit:
                a = replace(a, status="correct")
        out.append(a)
    return out


def keep_error(status: str, expected_prob: float | None, threshold: float) -> bool:
    """Same rule as ``apply_threshold`` for one phone (used by the evaluation)."""
    if status not in ERROR_STATUSES:
        return False
    return threshold >= 1.0 or expected_prob is None or expected_prob < threshold
