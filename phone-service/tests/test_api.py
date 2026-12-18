import io
import shutil
import subprocess
import wave

import numpy as np
import pytest
from fastapi.testclient import TestClient

import app as service
from sayra_phones.audio import load_audio
from sayra_phones.languages.en import English


class Fake:
    name = "fake/model.onnx"

    def __init__(self):
        self.seen = []

    def recognize(self, samples):
        self.seen.append(samples)
        return list("▁wæbət")


def tone_wav(seconds=1.0, rate=44100, amplitude=0.3) -> bytes:
    t = np.arange(int(seconds * rate)) / rate
    pcm = (amplitude * np.sin(2 * np.pi * 220 * t) * 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


@pytest.fixture()
def client(monkeypatch):
    fake = Fake()
    lang = English()
    lang.add_pronunciation("rabbit", "R AE1 B AH0 T".split())
    monkeypatch.setattr(service, "get_recognizer", lambda: fake)
    monkeypatch.setattr(service, "get_english", lambda: lang)
    with TestClient(service.app) as c:
        c.fake = fake
        yield c


def test_load_audio_resamples_to_16k_mono():
    samples = load_audio(tone_wav(1.0, 44100))
    assert samples.dtype == np.float32
    assert abs(samples.size - 16000) < 200
    assert 0.2 < np.abs(samples).max() < 0.35


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg needed to make an m4a")
def test_load_audio_reads_m4a_from_phone(tmp_path):
    wav = tmp_path / "in.wav"
    wav.write_bytes(tone_wav(1.0, 48000))
    m4a = tmp_path / "rec.m4a"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-c:a", "aac", str(m4a)], check=True)
    samples = load_audio(m4a.read_bytes())
    assert abs(samples.size - 16000) < 1200  # AAC adds a little padding


def test_analyze_endpoint(client):
    res = client.post(
        "/analyze",
        data={"word": "rabbit", "language": "EN"},
        files={"audio": ("recording.m4a", tone_wav(), "audio/m4a")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["isCorrect"] is False
    assert body["score"] == 80.0
    assert body["heard"] == ["w", "æ", "b", "ə", "t"]
    assert body["errors"][0] == {"index": 0, "expected": "ɹ", "heard": "w", "type": "substituted"}
    assert [p["ipa"] for p in body["expected"]] == ["ɹ", "æ", "b", "ə", "t"]
    assert client.fake.seen[0].size > 15000
    assert body["heardSpeech"] is True


def test_unknown_word_is_422(client):
    res = client.post("/analyze", data={"word": "qwzx"}, files={"audio": ("a.wav", tone_wav(), "audio/wav")})
    assert res.status_code == 422


def test_planned_language_is_422(client):
    res = client.post(
        "/analyze", data={"word": "ねこ", "language": "JA"}, files={"audio": ("a.wav", tone_wav(), "audio/wav")}
    )
    assert res.status_code == 422
    assert "planned" in res.json()["detail"]


def test_bad_audio_is_400(client):
    res = client.post("/analyze", data={"word": "rabbit"}, files={"audio": ("a.m4a", b"not audio", "audio/m4a")})
    assert res.status_code == 400


def test_silent_recording_is_no_speech_not_a_score(client):
    res = client.post(
        "/analyze",
        data={"word": "rabbit", "language": "EN"},
        files={"audio": ("recording.webm", tone_wav(amplitude=0.0005), "audio/webm")},
    )
    assert res.status_code == 422
    assert res.json()["detail"]["code"] == "no_speech"
    assert res.json()["detail"]["reason"] == "too_quiet"


def test_nothing_word_like_heard_is_no_speech(client):
    client.fake.recognize = lambda samples: ["▁", "ʔ"]
    res = client.post(
        "/analyze",
        data={"word": "rabbit", "language": "EN"},
        files={"audio": ("recording.webm", tone_wav(), "audio/webm")},
    )
    assert res.status_code == 422
    assert res.json()["detail"]["reason"] == "nothing_heard"


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["languages"] == ["en", "ru", "kk"]
    assert body["lexiconWordsByLanguage"]["ru"] > 100


def test_lexicon_known_splits_words_the_service_can_score(client):
    r = client.post("/lexicon/known", json={"language": "EN", "words": ["Rabbit", "qwzx", "r"]})
    assert r.status_code == 200
    body = r.json()
    assert body["language"] == "en"
    assert body["known"] == ["Rabbit"]
    # A bare sound is not a word to practise; unknown words would fail /analyze.
    assert body["unknown"] == ["qwzx", "r"]


def test_lexicon_known_rejects_unsupported_language(client):
    r = client.post("/lexicon/known", json={"language": "ja", "words": ["ねこ"]})
    assert r.status_code == 422


def test_lexicon_known_russian_and_kazakh(client):
    r = client.post("/lexicon/known", json={"language": "RU", "words": ["Мама", "ракета", "абракадабра", "р"]})
    assert r.status_code == 200
    assert r.json() == {"language": "ru", "known": ["Мама", "ракета"], "unknown": ["абракадабра", "р"]}
    r = client.post("/lexicon/known", json={"language": "RU", "words": ["бараба\u0301н", "барабан"]})
    assert r.json() == {"language": "ru", "known": ["бараба\u0301н"], "unknown": ["барабан"]}
    r = client.post("/lexicon/known", json={"language": "KZ", "words": ["Қоян", "Ана", "hello", "қ"]})
    assert r.json() == {"language": "kk", "known": ["Қоян", "Ана"], "unknown": ["hello", "қ"]}


def test_analyze_russian(client):
    client.fake.recognize = lambda samples: list("▁lɨbə")
    res = client.post(
        "/analyze",
        data={"word": "рыба", "language": "RU", "target": "р"},
        files={"audio": ("recording.m4a", tone_wav(), "audio/m4a")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["language"] == "ru"
    assert body["score"] == 0.0
    assert body["expected"][0] == {"phone": "r", "ipa": "r", "letters": "р"}
    assert body["feedback"] == "Хорошая попытка! В слове «рыба» звук «р» прозвучал как «л»."


def test_analyze_kazakh(client):
    client.fake.recognize = lambda samples: list("▁qojɑn")
    res = client.post(
        "/analyze",
        data={"word": "қоян", "language": "KZ"},
        files={"audio": ("recording.m4a", tone_wav(), "audio/m4a")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["language"] == "kk"
    assert body["isCorrect"] is True
    assert [e["letters"] for e in body["expected"]] == ["қ", "о", "я", "", "н"]


def test_analyze_with_target_scores_only_that_sound(client):
    res = client.post(
        "/analyze",
        data={"word": "rabbit", "language": "EN", "target": "r"},
        files={"audio": ("recording.m4a", tone_wav(), "audio/m4a")},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["score"] == 0.0
    assert body["target"]["position"] == "start"
    assert body["errors"] == [{"index": 0, "expected": "ɹ", "heard": "w", "type": "substituted"}]


def test_analyze_target_not_in_word_is_422(client):
    res = client.post(
        "/analyze",
        data={"word": "rabbit", "language": "EN", "target": "sh"},
        files={"audio": ("recording.m4a", tone_wav(), "audio/m4a")},
    )
    assert res.status_code == 422
