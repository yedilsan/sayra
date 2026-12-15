"""Turning ZIPA's raw IPA tokens into phone segments.

ZIPA emits one token per IPA character: base symbols (``ɹ``, ``ʃ``) and modifiers
(``˞`` rhotic hook, ``ː`` length, ``ʰ`` aspiration, ...) come out as separate tokens.
``merge_tokens`` glues every modifier onto the symbol before it, so ``ə ˞`` becomes one
segment ``ə˞``. Language modules then map each segment's base symbol to their own phone
set.
"""

from __future__ import annotations

from dataclasses import dataclass

# Tokens that never carry a sound of their own.
SKIP_TOKENS = {"▁", "<blk>", "<sos/eos>", "<unk>", ""}

# Tokens that modify the previous symbol (all single code points in ZIPA's vocabulary).
MODIFIERS = {
    "˞",  # rhotic hook: ə˞ = ɚ
    "ː",  # length
    "ʰ",  # aspiration
    "ʲ",  # palatalised
    "ʷ",  # labialised
    "ˠ",  # velarised
    "ˤ",  # pharyngealised
    "ʼ",  # ejective
    "̃",  # nasalised
    "̚",  # no audible release
    "̥",  # voiceless
    "̩",  # syllabic
    "̪",  # dental
    "̴",  # velarised / pharyngealised
    "̺",  # apical
}

RHOTIC = "˞"


@dataclass(frozen=True)
class Segment:
    """One heard sound: a base IPA symbol plus any modifiers ZIPA attached to it."""

    base: str
    modifiers: str = ""

    @property
    def ipa(self) -> str:
        return self.base + self.modifiers

    @property
    def rhotic(self) -> bool:
        return RHOTIC in self.modifiers


def merge_tokens(tokens: list[str]) -> list[Segment]:
    return merge_tokens_with_spans(tokens, [(0, 0)] * len(tokens))[0]


def merge_tokens_with_spans(
    tokens: list[str], spans: list[tuple[int, int]]
) -> tuple[list[Segment], list[tuple[int, int]]]:
    """Like ``merge_tokens``, also returning each segment's first and last frame."""
    segments: list[Segment] = []
    seg_spans: list[tuple[int, int]] = []
    for token, span in zip(tokens, spans):
        if token in SKIP_TOKENS:
            continue
        if token in MODIFIERS:
            if segments:
                last = segments[-1]
                segments[-1] = Segment(last.base, last.modifiers + token)
                seg_spans[-1] = (seg_spans[-1][0], max(seg_spans[-1][1], span[1]))
            continue
        segments.append(Segment(token))
        seg_spans.append(span)
    return segments, seg_spans
