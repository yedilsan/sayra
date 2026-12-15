"""What ZIPA actually got and heard, for chasing a wrong result.

``describe`` returns the audio's level and length plus, for every sound ZIPA wrote down,
its time and the model's top guesses at that moment. ``save`` writes the recording as
it arrived, the 16 kHz audio the model saw (wav) and that description (json), so a
wrong score can be traced to the microphone, the decoding or the model.
"""

from __future__ import annotations

import json
import time
import wave
from pathlib import Path

import numpy as np

from .audio import SAMPLE_RATE



def probe(raw: bytes) -> dict:
    """Codec, sample rate and channels of the upload as it arrived."""
    import io

    import av

    try:
        with av.open(io.BytesIO(raw)) as container:
            stream = next(s for s in container.streams if s.type == "audio")
            return {
                "format": container.format.name,
                "codec": stream.codec_context.name,
                "sampleRate": stream.codec_context.sample_rate,
                "channels": stream.codec_context.channels,
                "bytes": len(raw),
            }
    except Exception as exc:  # report, never fail the request
        return {"error": str(exc), "bytes": len(raw)}


def audio_stats(samples: np.ndarray) -> dict:
    if samples.size == 0:
        return {"seconds": 0.0}
    win = SAMPLE_RATE // 50  # 20 ms
    n = samples.size // win
    rms = np.sqrt((samples[: n * win].reshape(n, win) ** 2).mean(axis=1)) if n else np.zeros(1)
    loud = np.flatnonzero(rms > max(0.01, rms.max() * 0.1))
    spectrum = np.abs(np.fft.rfft(samples)) ** 2
    freqs = np.fft.rfftfreq(samples.size, 1 / SAMPLE_RATE)
    total = spectrum.sum() or 1.0
    return {
        "seconds": round(samples.size / SAMPLE_RATE, 2),
        "peak": round(float(np.abs(samples).max()), 4),
        "rms": round(float(np.sqrt((samples**2).mean())), 4),
        "clippedShare": round(float((np.abs(samples) > 0.99).mean()), 5),
        "speechFrom": round(float(loud[0] * 0.02), 2) if loud.size else None,
        "speechTo": round(float((loud[-1] + 1) * 0.02), 2) if loud.size else None,
        # Share of energy above 4 kHz: /s/, /ʃ/, /f/ live there; noise suppression removes it.
        "energyAbove4kHz": round(float(spectrum[freqs > 4000].sum() / total), 4),
    }


def describe(recognizer, samples: np.ndarray, top: int = 3) -> dict:
    decoded = recognizer.decode(samples)
    vocab = recognizer.vocab
    frames = max(1, decoded.log_probs.shape[0])
    frame_seconds = samples.size / SAMPLE_RATE / frames
    tokens = []
    for token, (start, end) in zip(decoded.tokens, decoded.spans):
        frame = decoded.log_probs[start : end + 1].max(axis=1).argmax() + start
        probs = np.exp(decoded.log_probs[frame])
        best = np.argsort(probs)[::-1][:top]
        tokens.append(
            {
                "token": token,
                "time": round(start * frame_seconds, 2),
                "top": [[vocab.get(int(i), "?"), round(float(probs[i]), 3)] for i in best],
            }
        )
    blank = np.exp(decoded.log_probs[:, 0]) if decoded.log_probs.size else np.zeros(0)
    return {
        "audio": audio_stats(samples),
        "frames": int(decoded.log_probs.shape[0]),
        "blankFrames": int((blank > 0.5).sum()),
        "tokens": tokens,
    }


def write_wav(path: Path, samples: np.ndarray) -> None:
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(SAMPLE_RATE)
        fh.writeframes(pcm.tobytes())


def save(folder: Path, raw: bytes, filename: str, samples: np.ndarray, word: str, info: dict) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    safe_word = "".join(ch for ch in word if ch.isalnum())[:30] or "word"
    stem = f"{time.strftime('%Y%m%d-%H%M%S')}-{safe_word}"
    ext = Path(filename or "").suffix or ".bin"
    (folder / f"{stem}-upload{ext}").write_bytes(raw)
    write_wav(folder / f"{stem}-16k.wav", samples)
    (folder / f"{stem}.json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    return folder / f"{stem}.json"
