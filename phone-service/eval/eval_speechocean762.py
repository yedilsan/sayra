"""How well does ZIPA + alignment find mispronounced sounds? Checked on speechocean762.

speechocean762 (CC BY 4.0): 5,000 English sentences by Mandarin speakers, half of them
children aged 5-15. Five experts scored every phone 0 (wrong or missing), 1 (heavy
accent) or 2 (correct); the corpus stores the average.

For each test sentence we run ZIPA, align what it heard with the sentence's expected
phones, and compare our verdict per phone ("correct" vs "substituted / deleted") with the
experts:

* a phone counts as truly mispronounced when the average expert score is below 1.0
  ("strict") or below 1.5 ("loose", includes heavy accent);
* precision = of the phones we flagged, how many the experts flagged too;
* recall = of the phones the experts flagged, how many we found;
* false alarms = share of phones all experts scored 2.0 that we flagged anyway;
* PCC = Pearson correlation between our 0/1 verdict and the expert score (the usual
  phone-level number in papers on this corpus);
* diagnosis = for phones where experts wrote down what was said instead (e.g. TH -> S),
  how often our "heard" sound is that same phone.

Results are split into children (< 18) and adults.

Error threshold: greedy decoding flags every sound where ZIPA's top guess differs from
the expected one, even when it was torn. The script also records how likely ZIPA thought
the expected sound was (sayra_phones/confidence.py) and prints a table of precision,
recall and false alarms for a range of thresholds, plus the one it recommends: the best
F1 on children among thresholds that flag at most --max-false-alarms of their clean
sounds. Set the chosen value as ZIPA_ERROR_THRESHOLD for the service.

Usage:
  git clone https://github.com/jimbozhang/speechocean762    # or download from openslr.org/101
  python eval/eval_speechocean762.py --data path/to/speechocean762 [--limit 300]
  python eval/eval_speechocean762.py --data ... --oracle      # pipeline self-check, no model
  python eval/eval_speechocean762.py --rescore eval/results/zipa-cr-small-500k-test-details.jsonl
                                                             # new tables from a saved run, no model
"""

from __future__ import annotations

import argparse
import json
import math
import random
import sys
import time
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from sayra_phones.align import align
from sayra_phones.audio import load_audio
from sayra_phones.confidence import annotate, keep_error, word_was_heard
from sayra_phones.languages.en import PHONE_IPA, English
from sayra_phones.phones import merge_tokens, merge_tokens_with_spans

STRICT, LOOSE = 1.0, 1.5
# 1.0 = plain greedy decoding (every mismatch is a mistake).
THRESHOLDS = (1.0, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001, 0.0005, 0.0002, 0.0001)
CHILDREN = "Children (<18)"
# How ZIPA writes these phones (its vocabulary has no ɝ or ɡ).
ORACLE_SPELLING = {"ER": "ə˞", "G": "g"}


@dataclass
class Utterance:
    uid: str
    wav: Path
    age: int
    phones: list[str]
    scores: list[float]
    # index -> what the experts heard instead ("<DEL>" for missing)
    pronounced: dict[int, str]
    sentence_accuracy: float


def load_split(root: Path, split: str) -> list[Utterance]:
    scores = json.loads((root / "resource" / "scores.json").read_text(encoding="utf-8"))
    utt2spk = dict(line.split() for line in (root / split / "utt2spk").read_text().splitlines() if line.strip())
    spk2age = {k: int(v) for k, v in (line.split() for line in (root / split / "spk2age").read_text().splitlines() if line.strip())}
    wavs = dict(line.split() for line in (root / split / "wav.scp").read_text().splitlines() if line.strip())
    out: list[Utterance] = []
    for uid, rel in wavs.items():
        info = scores[uid]
        phones: list[str] = []
        phone_scores: list[float] = []
        pronounced: dict[int, str] = {}
        for word in info["words"]:
            base = len(phones)
            phones.extend(word["phones"])
            phone_scores.extend(float(s) for s in word["phones-accuracy"])
            for mis in word.get("mispronunciations", []):
                pronounced[base + int(mis["index"])] = mis["pronounced-phone"]
        wav = root / rel
        if not wav.exists():  # some copies use lower-case .wav
            wav = wav.with_suffix(".wav")
        out.append(
            Utterance(uid, wav, spk2age[utt2spk[uid]], phones, phone_scores, pronounced, float(info["accuracy"]))
        )
    return sorted(out, key=lambda u: u.uid)


class OracleRecognizer:
    """Pretends to hear exactly what the experts wrote down. Checks the pipeline only."""

    name = "oracle"

    def tokens_for(self, utt: Utterance) -> list[str]:
        tokens: list[str] = []
        for i, phone in enumerate(utt.phones):
            said = utt.pronounced.get(i, phone)
            if said == "<DEL>":
                continue
            if said == "<unk>":
                tokens.append("ʘ")  # a sound outside English, never counted as correct
                continue
            for part in said.split():
                part = "".join(ch for ch in part if not ch.isdigit() and ch != "*")
                tokens.extend(list(ORACLE_SPELLING.get(part, PHONE_IPA.get(part, part.lower()))))
        return tokens


def pearson(xs: list[float], ys: list[float]) -> float:
    n = len(xs)
    if n < 2:
        return float("nan")
    mx, my = sum(xs) / n, sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    if sxx == 0 or syy == 0:
        return float("nan")
    return sxy / math.sqrt(sxx * syy)


def evaluate(results: list[dict]) -> dict:
    """results: one dict per utterance with phones, scores, predicted, heard, pronounced."""
    report: dict = {"utterances": len(results)}
    flags, scores, utt_ours, utt_experts = [], [], [], []
    diag_total = diag_hit = 0
    lang = English()
    for r in results:
        utt_ours.append(r["ourScore"])
        utt_experts.append(r["sentenceAccuracy"])
        for i, (phone, score) in enumerate(zip(r["phones"], r["scores"])):
            flagged = r["predicted"][i] in ("substituted", "deleted")
            flags.append(flagged)
            scores.append(score)
            said = r["pronounced"].get(str(i)) or r["pronounced"].get(i)
            # Diagnosis only where experts named one clear English phone (or a deletion).
            simple = said and said != "<unk>" and " " not in said and "*" not in said
            if simple and score < STRICT and flagged:
                diag_total += 1
                heard = r["heard"][i]
                said_base = "".join(ch for ch in said if not ch.isdigit())
                if said_base == "<DEL>":
                    diag_hit += int(r["predicted"][i] == "deleted")
                elif heard:
                    diag_hit += int(said_base in lang.heard_classes(heard))
    report["phones"] = len(scores)
    for name, threshold in (("strict", STRICT), ("loose", LOOSE)):
        truth = [s < threshold for s in scores]
        tp = sum(1 for f, t in zip(flags, truth) if f and t)
        fp = sum(1 for f, t in zip(flags, truth) if f and not t)
        fn = sum(1 for f, t in zip(flags, truth) if not f and t)
        precision = tp / (tp + fp) if tp + fp else float("nan")
        recall = tp / (tp + fn) if tp + fn else float("nan")
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else float("nan")
        report[name] = {
            "trueErrors": sum(truth),
            "flagged": sum(flags),
            "precision": precision,
            "recall": recall,
            "f1": f1,
        }
    clean = [f for f, s in zip(flags, scores) if s >= 2.0]
    report["falseAlarmOnCleanPhones"] = sum(clean) / len(clean) if clean else float("nan")
    report["phonePCC"] = pearson([0.0 if f else 1.0 for f in flags], scores)
    report["sentencePCC"] = pearson(utt_ours, utt_experts)
    report["diagnosisAccuracy"] = diag_hit / diag_total if diag_total else float("nan")
    report["diagnosisCases"] = diag_total
    return report


def run_one(utt: Utterance, lang: English, recognizer, oracle: bool) -> dict:
    if oracle:
        tokens = recognizer.tokens_for(utt)
        segments = merge_tokens(tokens)
        alignment = align(lang, utt.phones, segments)
    else:
        decoded = recognizer.decode(load_audio(str(utt.wav)))
        tokens = decoded.tokens
        segments, seg_spans = merge_tokens_with_spans(decoded.tokens, decoded.spans)
        alignment = align(lang, utt.phones, segments)
        annotate(lang, alignment, seg_spans, decoded.log_probs, recognizer.symbol_ids)
    predicted = ["deleted"] * len(utt.phones)
    heard: list[str | None] = [None] * len(utt.phones)
    expected_prob: list[float | None] = [None] * len(utt.phones)
    for a in alignment:
        if a.index is not None:
            predicted[a.index] = a.status
            heard[a.index] = a.heard
            if a.expected_prob is not None:
                expected_prob[a.index] = round(a.expected_prob, 5)
    correct = sum(1 for p in predicted if p == "correct")
    return {
        "uid": utt.uid,
        "age": utt.age,
        "phones": utt.phones,
        "scores": utt.scores,
        "pronounced": {str(k): v for k, v in utt.pronounced.items()},
        "sentenceAccuracy": utt.sentence_accuracy,
        "tokens": tokens,
        "predicted": predicted,
        "heard": heard,
        "expectedProb": expected_prob,
        "ourScore": correct / max(1, len(utt.phones)),
    }


def with_threshold(r: dict, threshold: float) -> dict:
    """The same result with mistakes ZIPA was unsure about counted as correct."""
    probs = r.get("expectedProb") or [None] * len(r["predicted"])
    if not word_was_heard(r["predicted"]):
        return r
    predicted = [
        status if status not in ("substituted", "deleted") or keep_error(status, p, threshold) else "correct"
        for status, p in zip(r["predicted"], probs)
    ]
    correct = sum(1 for p in predicted if p == "correct")
    return {**r, "predicted": predicted, "ourScore": correct / max(1, len(predicted))}


def split_groups(results: list[dict]) -> dict[str, list[dict]]:
    groups = {
        "All": results,
        CHILDREN: [r for r in results if r["age"] < 18],
        "Adults": [r for r in results if r["age"] >= 18],
    }
    return {name: rs for name, rs in groups.items() if rs}


def sweep(results: list[dict], thresholds=THRESHOLDS) -> list[dict]:
    rows = []
    for t in thresholds:
        adjusted = [with_threshold(r, t) for r in results]
        rows.append({"threshold": t, "reports": {g: evaluate(rs) for g, rs in split_groups(adjusted).items()}})
    return rows


def recommend(rows: list[dict], max_false_alarms: float) -> dict:
    """Best children F1 among thresholds that keep children's false alarms low enough."""
    group = CHILDREN if CHILDREN in rows[0]["reports"] else "All"

    def fa(row):
        return row["reports"][group]["falseAlarmOnCleanPhones"]

    def f1(row):
        v = row["reports"][group]["strict"]["f1"]
        return -1.0 if v != v else v

    ok = [row for row in rows if fa(row) <= max_false_alarms]
    if ok:
        best = max(ok, key=f1)
        why = (
            f"best F1 for {group.lower()} among thresholds that flag at most "
            f"{100 * max_false_alarms:.0f}% of their correctly said sounds"
        )
    else:
        best = min(rows, key=fa)
        why = f"no threshold gets {group.lower()} false alarms under {100 * max_false_alarms:.0f}%; this one has the fewest"
    return {"threshold": best["threshold"], "group": group, "why": why}


def fmt(x: float) -> str:
    return "n/a" if x != x else f"{100 * x:.1f}%"


def to_markdown(reports: dict, meta: dict) -> str:
    lines = [
        f"# speechocean762 evaluation ({meta['model']})",
        "",
        f"Split: {meta['split']}, utterances: {meta['utterances']}, run: {meta['date']}, "
        f"time: {meta['seconds']:.0f} s",
        "",
        "| Group | Sentences | Phones | Expert errors (strict) | Precision | Recall | F1 | "
        "Recall (loose) | False alarms on clean phones | Phone PCC | Sentence PCC | Diagnosis |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for group, r in reports.items():
        s, lo = r["strict"], r["loose"]
        lines.append(
            f"| {group} | {r['utterances']} | {r['phones']} | {s['trueErrors']} | {fmt(s['precision'])} | "
            f"{fmt(s['recall'])} | {fmt(s['f1'])} | {fmt(lo['recall'])} | {fmt(r['falseAlarmOnCleanPhones'])} | "
            f"{r['phonePCC']:.3f} | {r['sentencePCC']:.3f} | {fmt(r['diagnosisAccuracy'])} (n={r['diagnosisCases']}) |"
        )
    lines += [
        "",
        "Strict: expert average below 1.0 (wrong or missing). Loose: below 1.5 (also heavy accent).",
        "Children: speakers under 18 (speechocean762 children are 5-15).",
    ]
    return "\n".join(lines) + "\n"


def sweep_markdown(rows: list[dict], rec: dict) -> str:
    lines = [
        "## Error threshold",
        "",
        "A sound is reported as wrong only if ZIPA gave the expected sound less than this "
        "probability. 1.0 = every mismatch (the table above). Strict expert errors.",
        "",
        "| Threshold | Precision | Recall | F1 | False alarms | Children precision | Children recall | "
        "Children false alarms | Sentence PCC | Children sentence PCC |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        a = row["reports"]["All"]
        c = row["reports"].get(CHILDREN, a)
        mark = " (recommended)" if row["threshold"] == rec["threshold"] else ""
        lines.append(
            f"| {row['threshold']:g}{mark} | {fmt(a['strict']['precision'])} | {fmt(a['strict']['recall'])} | "
            f"{fmt(a['strict']['f1'])} | {fmt(a['falseAlarmOnCleanPhones'])} | {fmt(c['strict']['precision'])} | "
            f"{fmt(c['strict']['recall'])} | {fmt(c['falseAlarmOnCleanPhones'])} | {a['sentencePCC']:.3f} | "
            f"{c['sentencePCC']:.3f} |"
        )
    lines += ["", f"Recommended: ZIPA_ERROR_THRESHOLD={rec['threshold']:g} ({rec['why']})."]
    return "\n".join(lines) + "\n"


def write_reports(results: list[dict], meta: dict, out: Path, tag: str, max_false_alarms: float) -> None:
    reports = {name: evaluate(rs) for name, rs in split_groups(results).items()}
    rows = sweep(results)
    rec = recommend(rows, max_false_alarms)
    (out / f"{tag}-report.json").write_text(
        json.dumps({"meta": meta, "reports": reports, "thresholds": rows, "recommended": rec}, indent=2),
        encoding="utf-8",
    )
    md = to_markdown(reports, meta) + "\n" + sweep_markdown(rows, rec)
    (out / f"{tag}-report.md").write_text(md, encoding="utf-8")
    print()
    print(md)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, help="speechocean762 folder")
    parser.add_argument("--rescore", type=Path, help="details .jsonl from an earlier run: redo the tables only")
    parser.add_argument(
        "--max-false-alarms", type=float, default=0.05,
        help="share of correctly said sounds children may see flagged (default 0.05 = 5%%)",
    )
    parser.add_argument("--split", default="test", choices=["test", "train"])
    parser.add_argument("--limit", type=int, default=0, help="random subset of this many sentences")
    parser.add_argument("--seed", type=int, default=762)
    parser.add_argument("--model", type=Path, default=HERE.parent / "models" / "zipa-cr-small-500k" / "model.onnx")
    parser.add_argument("--tokens", type=Path, default=HERE.parent / "sayra_phones" / "zipa_tokens.txt")
    parser.add_argument("--threads", type=int, default=0)
    parser.add_argument("--oracle", action="store_true", help="skip ZIPA; check the pipeline with expert labels")
    parser.add_argument("--out", type=Path, default=HERE / "results")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    if args.rescore:
        results = [json.loads(line) for line in args.rescore.read_text(encoding="utf-8").splitlines() if line.strip()]
        tag = args.rescore.name.removesuffix("-details.jsonl")
        meta = {"model": tag, "split": args.split, "utterances": len(results),
                "date": time.strftime("%Y-%m-%d %H:%M"), "seconds": 0.0}
        if not any(any(p is not None for p in r.get("expectedProb") or []) for r in results):
            print("This details file has no ZIPA probabilities (made before the threshold was added); "
                  "run the evaluation again to get a real threshold table.")
        write_reports(results, meta, args.out, tag, args.max_false_alarms)
        return
    if args.data is None:
        parser.error("--data is required (or --rescore)")

    utts = load_split(args.data, args.split)
    if args.limit:
        random.Random(args.seed).shuffle(utts)
        utts = sorted(utts[: args.limit], key=lambda u: u.uid)

    if args.oracle:
        recognizer = OracleRecognizer()
    else:
        from sayra_phones.recognizer import ZipaRecognizer

        recognizer = ZipaRecognizer(args.model, args.tokens, threads=args.threads)
    lang = English()

    tag = "oracle" if args.oracle else args.model.parent.name
    detail_path = args.out / f"{tag}-{args.split}-details.jsonl"
    started = time.time()
    results = []
    with detail_path.open("w", encoding="utf-8") as fh:
        for n, utt in enumerate(utts, 1):
            res = run_one(utt, lang, recognizer, args.oracle)
            results.append(res)
            fh.write(json.dumps(res, ensure_ascii=False) + "\n")
            if n % 100 == 0 or n == len(utts):
                rate = n / (time.time() - started)
                print(f"{n}/{len(utts)} sentences ({rate:.1f}/s)", flush=True)
    seconds = time.time() - started

    meta = {
        "model": recognizer.name,
        "split": args.split,
        "utterances": len(results),
        "date": time.strftime("%Y-%m-%d %H:%M"),
        "seconds": seconds,
    }
    write_reports(results, meta, args.out, f"{tag}-{args.split}", args.max_false_alarms)


if __name__ == "__main__":
    main()
