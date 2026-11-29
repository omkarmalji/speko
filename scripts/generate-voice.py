"""Record the Speko read-back clips with the open Kokoro TTS model (Apache-2.0).

One-time build step. The app only serves the resulting MP3 files, so it needs no API key.

    npm run voice:clips          # writes .voice-build/clips.json from lib/voice-clips.ts
    pip install kokoro-onnx soundfile
    python scripts/generate-voice.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin \
        --voice af_heart --pack heart

Model files: https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Requires ffmpeg on PATH.
"""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro


def trim(samples: np.ndarray, rate: int, threshold: float = 0.01, pad: float = 0.04) -> np.ndarray:
    loud = np.flatnonzero(np.abs(samples) > threshold)
    if not len(loud):
        return samples
    margin = int(rate * pad)
    return samples[max(0, loud[0] - margin): loud[-1] + margin]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--voices", required=True)
    parser.add_argument("--voice", default="af_heart")
    parser.add_argument("--pack", default="heart")
    parser.add_argument("--speed", type=float, default=1.0)
    parser.add_argument("--clips", default=".voice-build/clips.json")
    parser.add_argument("--out", default="public/voice")
    parser.add_argument("--only", nargs="*", help="Record only these clip ids")
    args = parser.parse_args()

    clips: dict[str, str] = json.loads(Path(args.clips).read_text(encoding="utf-8"))
    if args.only:
        clips = {key: clips[key] for key in args.only}
    out = Path(args.out) / args.pack
    out.mkdir(parents=True, exist_ok=True)
    kokoro = Kokoro(args.model, args.voices)

    for index, (clip, text) in enumerate(clips.items(), 1):
        samples, rate = kokoro.create(text, voice=args.voice, speed=args.speed, lang="en-us")
        audio = (np.clip(trim(samples, rate), -1, 1) * 32767).astype("<i2").tobytes()
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-",
             "-codec:a", "libmp3lame", "-b:a", "48k", str(out / f"{clip}.mp3")],
            input=audio, check=True,
        )
        print(f"{index}/{len(clips)} {clip}: {text}")


if __name__ == "__main__":
    main()
