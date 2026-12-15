"""Score one audio file from the command line, with what ZIPA heard and its top guesses.

  python scripts/analyze_file.py recording.m4a fish
  python scripts/analyze_file.py debug/20261215-183300-fish-16k.wav fish

Useful to tell a microphone or browser problem from a model problem: record the same
word with the Windows Voice Recorder (m4a) and compare.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))

from app import CMUDICT_PATH, ERROR_THRESHOLD, MODEL_PATH, TOKENS_PATH  # noqa: E402
from sayra_phones import debug  # noqa: E402
from sayra_phones.analyzer import analyze  # noqa: E402
from sayra_phones.audio import load_audio  # noqa: E402
from sayra_phones.languages.en import English  # noqa: E402
from sayra_phones.recognizer import ZipaRecognizer  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("audio", type=Path)
    parser.add_argument("word")
    parser.add_argument("--threshold", type=float, default=ERROR_THRESHOLD)
    args = parser.parse_args()

    raw = args.audio.read_bytes()
    samples = load_audio(raw)
    recognizer = ZipaRecognizer(MODEL_PATH, TOKENS_PATH)
    lang = English(CMUDICT_PATH)
    result = analyze(lang, recognizer, samples, args.word, args.threshold).to_dict()
    info = {"upload": debug.probe(raw), **debug.describe(recognizer, samples)}
    print(json.dumps(info, ensure_ascii=False, indent=1))
    print()
    print(f"expected: /{' '.join(p['ipa'] for p in result['expected'])}/")
    print(f"heard:    /{' '.join(result['heard'])}/")
    print(f"score:    {result['score']}  {result['feedback']}")


if __name__ == "__main__":
    main()
