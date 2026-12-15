"""ZIPA phone recognizer (CTC model exported to ONNX), CPU only.

Follows ``inference/inference.py`` from github.com/lingjzhu/zipa: 80-bin Kaldi fbank
(dither 0, snip_edges False) -> ONNX model -> greedy CTC decoding. The fbank is computed
with kaldi-native-fbank instead of lhotse + torch; on test audio the two agree to within
0.002 on log-mel values of about 6, so the model sees the same input it was trained on.
"""

from __future__ import annotations

import os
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


def ctc_greedy(log_probs: np.ndarray, vocab: dict[int, str]) -> list[str]:
    best = np.argmax(log_probs, axis=-1)
    tokens: list[str] = []
    prev = -1
    for idx in best.tolist():
        if idx != BLANK_ID and idx != prev:
            tokens.append(vocab.get(idx, ""))
        prev = idx
    return tokens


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
        self.input_names = [i.name for i in self.session.get_inputs()]
        self.name = model_path.parent.name + "/" + model_path.name

    def recognize(self, samples: np.ndarray) -> list[str]:
        """Return ZIPA's raw tokens (one IPA character each) for 16 kHz mono audio."""
        if samples.size < SAMPLE_RATE // 10:
            return []
        feats = fbank(samples)[np.newaxis, :, :]
        lens = np.array([feats.shape[1]], dtype=np.int64)
        outputs = self.session.run(None, {self.input_names[0]: feats, self.input_names[1]: lens})
        return ctc_greedy(outputs[0][0], self.vocab)
