"""Download what the phone service needs into phone-service/models/.

* ZIPA-CR small (ONNX, CC BY 4.0) from Hugging Face: anyspeech/zipa-small-crctc-500k
* CMUdict (BSD-style licence) from github.com/cmusphinx/cmudict

Usage:  python scripts/download_assets.py [--precision fp32|fp16|int8] [--repo REPO]
"""

from __future__ import annotations

import argparse
import shutil
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
MODELS = HERE / "models"
CMUDICT_URL = "https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict"
DEFAULT_REPO = "anyspeech/zipa-small-crctc-500k"
SUFFIX = {"fp32": "model.onnx", "fp16": "model.fp16.onnx", "int8": "model.int8.onnx"}


def download_model(repo: str, precision: str) -> Path:
    from huggingface_hub import HfApi, hf_hub_download

    wanted = SUFFIX[precision]
    files = HfApi().list_repo_files(repo)
    if wanted not in files:
        sys.exit(f"{wanted} not found in {repo}. Files there: {', '.join(files)}")
    target_dir = MODELS / repo.split("/")[-1].replace("zipa-small-crctc", "zipa-cr-small")
    target_dir.mkdir(parents=True, exist_ok=True)
    path = Path(hf_hub_download(repo, wanted))
    dest = target_dir / "model.onnx"
    shutil.copyfile(path, dest)
    if "tokens.txt" in files:
        shutil.copyfile(hf_hub_download(repo, "tokens.txt"), target_dir / "tokens.txt")
    print(f"ZIPA {precision} -> {dest}")
    return dest


def download_cmudict() -> Path:
    dest = MODELS / "cmudict.dict"
    MODELS.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(CMUDICT_URL, timeout=60) as resp, dest.open("wb") as out:
        shutil.copyfileobj(resp, out)
    print(f"CMUdict -> {dest}")
    return dest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--precision", choices=sorted(SUFFIX), default="fp32")
    args = parser.parse_args()
    download_cmudict()
    download_model(args.repo, args.precision)


if __name__ == "__main__":
    main()
