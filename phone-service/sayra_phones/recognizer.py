"""ZIPA phone recognizer (CTC model exported to ONNX), CPU only.

Follows ``inference/inference.py`` from github.com/lingjzhu/zipa: 80-bin Kaldi fbank
(dither 0, snip_edges False) -> ONNX model -> greedy CTC decoding. The fbank is computed
with kaldi-native-fbank instead of lhotse + torch; on test audio the two agree to within
0.002 on log-mel values of about 6, so the model sees the same input it was trained on.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

import kaldi_native_fbank as knf
import numpy as np
import onnxruntime as ort

from .audio import SAMPLE_RATE

BLANK_ID = 0


def load_tokens(path: str | os.PathLike) -> dict[int, str]:
    vocab: dict[int, str] = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split()
            if not parts:
                continue
            idx = int(parts[1]) if len(parts) > 1 else len(vocab)
            vocab[idx] = parts[0]
    return vocab


def fbank(samples: np.ndarray) -> np.ndarray:
    opts = knf.FbankOptions()
    opts.frame_opts.dither = 0.0
    opts.frame_opts.snip_edges = False
    opts.frame_opts.samp_freq = SAMPLE_RATE
    opts.mel_opts.num_bins = 80
    # lhotse's FbankConfig defaults; kaldi-native-fbank's own high_freq default (0) differs.
    opts.mel_opts.low_freq = 20.0
    opts.mel_opts.high_freq = -400.0
    extractor = knf.OnlineFbank(opts)
    extractor.accept_waveform(SAMPLE_RATE, samples.tolist())
    extractor.input_finished()
    frames = [extractor.get_frame(i) for i in range(extractor.num_frames_ready)]
    return np.asarray(frames, dtype=np.float32)


@dataclass
class Decoded:
    """Greedy CTC output plus what is needed to ask the model how sure it was."""

    tokens: list[str]
    spans: list[tuple[int, int]]  # first and last frame of each token (inclusive)
    log_probs: np.ndarray  # (frames, vocab), log-softmax


def ctc_greedy_spans(log_probs: np.ndarray, vocab: dict[int, str]) -> tuple[list[str], list[tuple[int, int]]]:
    best = np.argmax(log_probs, axis=-1)
    tokens: list[str] = []
    spans: list[list[int]] = []
    prev = -1
    for t, idx in enumerate(best.tolist()):
        if idx != BLANK_ID:
            if idx != prev:
                tokens.append(vocab.get(idx, ""))
                spans.append([t, t])
            else:
                spans[-1][1] = t
        prev = idx
    return tokens, [(a, b) for a, b in spans]


def ctc_greedy(log_probs: np.ndarray, vocab: dict[int, str]) -> list[str]:
    return ctc_greedy_spans(log_probs, vocab)[0]


def log_softmax(x: np.ndarray) -> np.ndarray:
    x = x - x.max(axis=-1, keepdims=True)
    return x - np.log(np.exp(x).sum(axis=-1, keepdims=True))


class ZipaRecognizer:
    def __init__(self, model_path: str | os.PathLike, tokens_path: str | os.PathLike, threads: int = 0):
        model_path, tokens_path = Path(model_path), Path(tokens_path)
        if not model_path.exists():
            raise FileNotFoundError(
                f"ZIPA model not found at {model_path}. Run: python scripts/download_assets.py"
            )
        options = ort.SessionOptions()
        if threads:
            options.intra_op_num_threads = threads
        self.session = ort.InferenceSession(
            str(model_path), sess_options=options, providers=["CPUExecutionProvider"]
        )
        self.vocab = load_tokens(tokens_path)
        self.symbol_ids = {sym: idx for idx, sym in self.vocab.items()}
        self.input_names = [i.name for i in self.session.get_inputs()]
        self.name = model_path.parent.name + "/" + model_path.name

    def decode(self, samples: np.ndarray) -> Decoded:
        """ZIPA's raw tokens (one IPA character each), their frames and the log-probs."""
        if samples.size < SAMPLE_RATE // 10:
            return Decoded([], [], np.zeros((0, len(self.vocab)), dtype=np.float32))
        feats = fbank(samples)[np.newaxis, :, :]
        lens = np.array([feats.shape[1]], dtype=np.int64)
        outputs = self.session.run(None, {self.input_names[0]: feats, self.input_names[1]: lens})
        # Normalise again so the values are log-probabilities whatever the export emits.
        log_probs = log_softmax(np.asarray(outputs[0][0], dtype=np.float32))
        tokens, spans = ctc_greedy_spans(log_probs, self.vocab)
        return Decoded(tokens, spans, log_probs)

    def recognize(self, samples: np.ndarray) -> list[str]:
        return self.decode(samples).tokens
