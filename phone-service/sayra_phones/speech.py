"""Was anything said at all? Stops a silent or dead-microphone recording from being scored."""

from __future__ import annotations

import numpy as np

from .audio import SAMPLE_RATE

# Loudest 20 ms of the recording below this RMS (about -50 dBFS) = nothing was said, or the
# microphone gives no signal. Quiet speech close to a phone is still around 0.01 and above.
MIN_SPEECH_RMS = 0.003


def loudest_rms(samples: np.ndarray) -> float:
    """RMS of the loudest 20 ms window."""
    win = SAMPLE_RATE // 50
    n = samples.size // win
    if n == 0:
        return float(np.sqrt((samples**2).mean())) if samples.size else 0.0
    frames = samples[: n * win].reshape(n, win).astype(np.float64)
    return float(np.sqrt((frames**2).mean(axis=1)).max())


def too_quiet(samples: np.ndarray, min_rms: float = MIN_SPEECH_RMS) -> bool:
    return loudest_rms(samples) < min_rms
