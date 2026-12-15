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

from dataclasses import replace

import numpy as np

from .align import AlignedPhone
from .languages.base import Language

# Extra frames on each side of a heard sound. ZIPA outputs one frame per 40 ms.
PAD_FRAMES = 1
ERROR_STATUSES = ("substituted", "deleted")


def _window(a: AlignedPhone, seg_spans: list[tuple[int, int]], frames: int) -> tuple[int, int]:
    """First and last frame (inclusive) where the expected phone should be."""
    start, end = a.seg_start, a.seg_end
    if start is None or end is None:
        return 0, frames - 1
    if end > start:  # matched to heard sounds
        lo = seg_spans[start][0] - PAD_FRAMES
        hi = seg_spans[end - 1][1] + PAD_FRAMES
    else:  # deleted: the gap between the neighbouring heard sounds
        lo = seg_spans[start - 1][1] if start > 0 else 0
        hi = seg_spans[start][0] if start < len(seg_spans) else frames - 1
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
        lo, hi = _window(a, seg_spans, frames)
        probs = np.exp(log_probs[lo : hi + 1, ids]).sum(axis=1)
        a.expected_prob = float(min(1.0, probs.max()))


def apply_threshold(alignment: list[AlignedPhone], threshold: float) -> list[AlignedPhone]:
    """Copy of the alignment where unsure mistakes count as correct."""
    if threshold >= 1.0:
        return list(alignment)
    out = []
    for a in alignment:
        if a.status in ERROR_STATUSES and a.expected_prob is not None and a.expected_prob >= threshold:
            a = replace(a, status="correct")
        out.append(a)
    return out


def keep_error(status: str, expected_prob: float | None, threshold: float) -> bool:
    """Same rule as ``apply_threshold`` for one phone (used by the evaluation)."""
    if status not in ERROR_STATUSES:
        return False
    return threshold >= 1.0 or expected_prob is None or expected_prob < threshold
