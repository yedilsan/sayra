"""Decode any audio the app sends (m4a from phones, webm, wav, ...) to 16 kHz mono."""

from __future__ import annotations

import io

import av
import numpy as np

SAMPLE_RATE = 16000


def load_audio(data: bytes | str) -> np.ndarray:
    """Return float32 samples in [-1, 1] at 16 kHz, mono."""
    source = io.BytesIO(data) if isinstance(data, (bytes, bytearray)) else data
    chunks: list[np.ndarray] = []
    with av.open(source) as container:
        stream = next((s for s in container.streams if s.type == "audio"), None)
        if stream is None:
            raise ValueError("no audio stream in the file")
        resampler = av.AudioResampler(format="flt", layout="mono", rate=SAMPLE_RATE)
        for frame in container.decode(stream):
            for out in resampler.resample(frame):
                chunks.append(out.to_ndarray().reshape(-1))
        for out in resampler.resample(None):
            chunks.append(out.to_ndarray().reshape(-1))
    if not chunks:
        raise ValueError("audio file is empty")
    return np.concatenate(chunks).astype(np.float32)
