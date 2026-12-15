"""Align expected phones with the sounds ZIPA heard.

A weighted edit distance (Needleman-Wunsch) between the expected phone list and the
heard segments, with three extra moves so that normal variation is not counted as a
mistake:

* one expected phone heard as two symbols (CH = t+ʃ, AY = a+ɪ, ER = ə+ɹ);
* an expected vowel + R heard as one r-coloured vowel (``ɑ˞`` for "ar");
* reduced forms of diphthongs (``e`` for EY).

Every expected phone ends up ``correct``, ``substituted`` or ``deleted``; heard
segments that match nothing are reported as ``inserted``.
"""

from __future__ import annotations

from dataclasses import dataclass

from .languages.base import Language
from .phones import Segment

CORRECT_MAX_COST = 0.25
DELETE_COST = 1.0
INSERT_COST = 1.0
SAME_KIND_SUB_COST = 1.0
CROSS_KIND_SUB_COST = 1.3
UNKNOWN_SUB_COST = 1.15


@dataclass
class AlignedPhone:
    status: str  # correct | substituted | deleted | inserted
    expected: str | None = None  # language phone, e.g. "R" or "AH0"
    expected_ipa: str | None = None
    heard: str | None = None  # IPA as ZIPA wrote it, e.g. "w" or "tʃ"
    index: int | None = None  # position in the expected list
    # Heard segments this phone was matched to: heard[seg_start:seg_end]. For a deleted
    # phone both are the position in the heard list where it would have been.
    seg_start: int | None = None
    seg_end: int | None = None
    # How likely ZIPA thought the expected sound was here (see confidence.py).
    expected_prob: float | None = None

    def to_dict(self) -> dict:
        out = {
            "status": self.status,
            "expected": self.expected,
            "expectedIpa": self.expected_ipa,
            "heard": self.heard,
            "index": self.index,
        }
        if self.expected_prob is not None:
            out["expectedProb"] = round(self.expected_prob, 4)
        return out


def _sub_cost(lang: Language, phone: str, seg: Segment) -> float:
    target = lang.strip(phone)
    classes = lang.symbol_classes(seg.base)
    if target in classes:
        return 0.0
    if lang.rhotic_vowel_phone(phone) and seg.rhotic:
        return 0.0
    if target == "ER" or seg.rhotic:
        heard = lang.heard_classes(seg.ipa)
        if heard and target not in heard:
            return SAME_KIND_SUB_COST if lang.is_vowel(phone) else CROSS_KIND_SUB_COST
    if seg.base in lang.reduced_forms(phone):
        return 0.2
    if not classes:
        return UNKNOWN_SUB_COST
    if lang.is_vowel(phone) == lang.symbol_is_vowel(seg.base):
        return SAME_KIND_SUB_COST
    return CROSS_KIND_SUB_COST


def _one_to_two_ok(lang: Language, phone: str, a: Segment, b: Segment) -> bool:
    return (a.base, b.base) in lang.two_symbol_forms(phone)


def _one_to_two_sub_cost(lang: Language, phone: str, a: Segment, b: Segment) -> float | None:
    """Two heard symbols that spell another phone (o+ʊ = OW for an expected AH)."""
    other = lang.two_symbol_phone(a.base, b.base)
    if other is None or other == lang.strip(phone):
        return None
    return SAME_KIND_SUB_COST if lang.is_vowel(phone) == lang.is_vowel(other) else CROSS_KIND_SUB_COST


def _two_to_one_ok(lang: Language, vowel: str, r: str, seg: Segment) -> bool:
    return (
        lang.is_rhotic_target(r)
        and lang.is_vowel(vowel)
        and seg.rhotic
        and lang.strip(vowel) in lang.symbol_classes(seg.base)
    )


def align(lang: Language, expected: list[str], heard: list[Segment]) -> list[AlignedPhone]:
    n, m = len(expected), len(heard)
    free = lang.free_insertions()
    inf = float("inf")
    cost = [[inf] * (m + 1) for _ in range(n + 1)]
    back: list[list[tuple[str, int, int] | None]] = [[None] * (m + 1) for _ in range(n + 1)]
    cost[0][0] = 0.0

    def ins_cost(seg: Segment) -> float:
        return 0.0 if seg.base in free else INSERT_COST

    for i in range(n + 1):
        for j in range(m + 1):
            here = cost[i][j]
            if here == inf:
                continue
            moves: list[tuple[float, str, int, int]] = []
            if i < n and j < m:
                moves.append((here + _sub_cost(lang, expected[i], heard[j]), "sub", 1, 1))
            if i < n and j + 1 < m:
                if _one_to_two_ok(lang, expected[i], heard[j], heard[j + 1]):
                    moves.append((here, "one_two", 1, 2))
                else:
                    pair_cost = _one_to_two_sub_cost(lang, expected[i], heard[j], heard[j + 1])
                    if pair_cost is not None:
                        moves.append((here + pair_cost, "one_two_sub", 1, 2))
            if i + 1 < n and j < m and _two_to_one_ok(lang, expected[i], expected[i + 1], heard[j]):
                moves.append((here, "two_one", 2, 1))
            if i < n:
                moves.append((here + DELETE_COST, "del", 1, 0))
            if j < m:
                moves.append((here + ins_cost(heard[j]), "ins", 0, 1))
            for new_cost, kind, di, dj in moves:
                ti, tj = i + di, j + dj
                # Strict "<" keeps the first move found, so substitutions win ties.
                if new_cost < cost[ti][tj] - 1e-9:
                    cost[ti][tj] = new_cost
                    back[ti][tj] = (kind, i, j)

    ops: list[AlignedPhone] = []
    i, j = n, m
    while i > 0 or j > 0:
        step = back[i][j]
        assert step is not None, "alignment back-pointer missing"
        kind, pi, pj = step
        if kind == "sub":
            phone, seg = expected[pi], heard[pj]
            ok = _sub_cost(lang, phone, seg) <= CORRECT_MAX_COST
            ops.append(_phone(lang, "correct" if ok else "substituted", phone, pi, seg.ipa, pj, pj + 1))
        elif kind == "one_two":
            phone = expected[pi]
            ops.append(_phone(lang, "correct", phone, pi, heard[pj].ipa + heard[pj + 1].ipa, pj, pj + 2))
        elif kind == "one_two_sub":
            phone = expected[pi]
            ops.append(_phone(lang, "substituted", phone, pi, heard[pj].ipa + heard[pj + 1].ipa, pj, pj + 2))
        elif kind == "two_one":
            # Report the r-coloured vowel on the vowel, and R as heard inside it.
            ops.append(_phone(lang, "correct", expected[pi + 1], pi + 1, heard[pj].ipa, pj, pj + 1))
            ops.append(_phone(lang, "correct", expected[pi], pi, heard[pj].ipa, pj, pj + 1))
        elif kind == "del":
            ops.append(_phone(lang, "deleted", expected[pi], pi, None, pj, pj))
        else:  # ins
            seg = heard[pj]
            if seg.base not in free:
                ops.append(AlignedPhone(status="inserted", heard=seg.ipa, seg_start=pj, seg_end=pj + 1))
        i, j = pi, pj
    ops.reverse()
    return ops


def _phone(
    lang: Language, status: str, phone: str, index: int, heard: str | None, start: int, end: int
) -> AlignedPhone:
    return AlignedPhone(
        status=status,
        expected=phone,
        expected_ipa=lang.phone_ipa(phone),
        heard=heard,
        index=index,
        seg_start=start,
        seg_end=end,
    )
