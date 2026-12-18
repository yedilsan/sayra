"""Say Ra phone service: POST audio + target word, get per-sound pronunciation results.

Run:  uvicorn app:app --host 127.0.0.1 --port 8001
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from sayra_phones import debug
from sayra_phones.analyzer import UnknownWordError, analyze
from sayra_phones.audio import load_audio
from sayra_phones.languages import PLANNED, SUPPORTED, English, Kazakh, Russian, normalize_code
from sayra_phones.recognizer import ZipaRecognizer
from sayra_phones.speech import loudest_rms, too_quiet

HERE = Path(__file__).resolve().parent
logger = logging.getLogger("uvicorn.error")
DEFAULT_MODEL = HERE / "models" / "zipa-cr-small-500k" / "model.onnx"
MODEL_PATH = Path(os.environ.get("ZIPA_MODEL_PATH", DEFAULT_MODEL))
# The model folder's own tokens.txt if the download brought one, else the copy shipped here
# (identical to ipa_simplified/tokens.txt in github.com/lingjzhu/zipa, MIT licence).
_model_tokens = MODEL_PATH.parent / "tokens.txt"
TOKENS_PATH = Path(
    os.environ.get(
        "ZIPA_TOKENS_PATH",
        _model_tokens if _model_tokens.exists() else HERE / "sayra_phones" / "zipa_tokens.txt",
    )
)
CMUDICT_PATH = Path(os.environ.get("CMUDICT_PATH", HERE / "models" / "cmudict.dict"))
THREADS = int(os.environ.get("ZIPA_THREADS", "0"))
# Report a sound as wrong only when ZIPA gave the expected sound less than this
# probability. 1.0 = every greedy mismatch (most mistakes, most false alarms). 0.01 was
# picked on speechocean762 test (zipa-cr-small-500k, 2026-12-15): children's false alarms
# 21.3% -> 4.6%, recall of real mistakes 84.8% -> 41.7%, precision 9.3% -> 17.0%.
ERROR_THRESHOLD = float(os.environ.get("ZIPA_ERROR_THRESHOLD", "0.01"))
# When set, every request's audio and what ZIPA heard are saved in this folder.
DEBUG_DIR = os.environ.get("PHONE_DEBUG_DIR")
MAX_AUDIO_SECONDS = 15
NO_SPEECH_MESSAGE = "No speech heard: the recording is silent or the microphone gives no signal."


def no_speech(reason: str) -> HTTPException:
    """422 the backend turns into "I couldn't hear you, try again" instead of a score."""
    return HTTPException(422, {"code": "no_speech", "reason": reason, "message": NO_SPEECH_MESSAGE})


@lru_cache(maxsize=1)
def get_recognizer() -> ZipaRecognizer:
    return ZipaRecognizer(MODEL_PATH, TOKENS_PATH, threads=THREADS)


@lru_cache(maxsize=1)
def get_english() -> English:
    if not CMUDICT_PATH.exists():
        raise FileNotFoundError(
            f"CMUdict not found at {CMUDICT_PATH}. Run: python scripts/download_assets.py"
        )
    return English(CMUDICT_PATH)


@lru_cache(maxsize=1)
def get_russian() -> Russian:
    return Russian()


@lru_cache(maxsize=1)
def get_kazakh() -> Kazakh:
    return Kazakh()


def get_language(code: str):
    code = normalize_code(code)
    if code == "en":
        return get_english()
    if code == "ru":
        return get_russian()
    if code == "kk":
        return get_kazakh()
    if code in PLANNED:
        raise HTTPException(422, f"language '{code}' is planned but not supported yet")
    raise HTTPException(422, f"unknown language '{code}'")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Load once at start so the first child doesn't wait; missing files show up in the log.
    try:
        get_recognizer()
        get_english()
        get_russian()
        get_kazakh()
    except FileNotFoundError as exc:
        print(f"[phone-service] {exc}")
    yield


app = FastAPI(title="Say Ra phone service", lifespan=lifespan)


@app.get("/health")
def health() -> dict:
    status = {"languages": list(SUPPORTED), "planned": list(PLANNED), "errorThreshold": ERROR_THRESHOLD}
    try:
        status["model"] = get_recognizer().name
        status["lexiconWords"] = get_english().lexicon_size
        status["lexiconWordsByLanguage"] = {
            "en": get_english().lexicon_size,
            "ru": get_russian().lexicon_size,
            "kk": get_kazakh().lexicon_size,
        }
        status["status"] = "ok"
    except FileNotFoundError as exc:
        status["status"] = "missing-assets"
        status["error"] = str(exc)
    return status


class LexiconQuery(BaseModel):
    language: str = "en"
    words: list[str] = Field(default_factory=list, max_length=1000)


@app.post("/lexicon/known")
def lexicon_known(query: LexiconQuery) -> dict:
    """Which of these words can be scored (the backend uses it to pick practice words)."""
    try:
        lang = get_language(query.language)
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc)) from exc
    known: list[str] = []
    unknown: list[str] = []
    for word in query.words:
        entry = lang.lookup(word)
        (known if entry is not None and not entry.is_sound else unknown).append(word)
    return {"language": normalize_code(query.language), "known": known, "unknown": unknown}


@app.post("/analyze")
async def analyze_endpoint(
    audio: UploadFile = File(...),
    word: str = Form(...),
    language: str = Form("en"),
    # Optional practice sound ("r", "sh"): score only that sound in the word.
    target: str | None = Form(None),
) -> dict:
    lang = get_language(language)
    try:
        recognizer = get_recognizer()
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc)) from exc

    data = await audio.read()
    try:
        samples = load_audio(data)
    except Exception as exc:  # PyAV raises many error types for bad files
        raise HTTPException(400, f"could not read audio: {exc}") from exc
    if samples.size > MAX_AUDIO_SECONDS * 16000:
        raise HTTPException(400, f"audio longer than {MAX_AUDIO_SECONDS} s")

    try:
        result = analyze(lang, recognizer, samples, word, ERROR_THRESHOLD, target or None)
    except UnknownWordError as exc:
        raise HTTPException(422, str(exc)) from exc
    out = result.to_dict()
    quiet = too_quiet(samples)
    logger.info(
        "%r%s: heard /%s/, score %s, loudest %.4f%s",
        word,
        f" (sound {target})" if target else "",
        " ".join(out["heard"]),
        out["score"],
        loudest_rms(samples),
        " (too quiet)" if quiet else "",
    )
    if DEBUG_DIR:
        info = {"upload": debug.probe(data), **debug.describe(recognizer, samples), "result": out}
        saved = debug.save(Path(DEBUG_DIR), data, audio.filename or "", samples, word, info)
        logger.info("saved %s", saved)
    if quiet:
        raise no_speech("too_quiet")
    if not result.heard_speech:
        raise no_speech("nothing_heard")
    return out
