#!/usr/bin/env python3
"""Print concise, machine-readable metadata and silence intervals for local videos."""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path


def run(command: list[str]) -> str:
    result = subprocess.run(command, check=True, capture_output=True, text=True)
    return result.stdout


def inspect(path: Path) -> dict:
    raw = run([
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_streams", "-show_format", str(path),
    ])
    payload = json.loads(raw)
    streams = payload.get("streams", [])
    fmt = payload.get("format", {})
    return {
        "file": str(path),
        "size_bytes": path.stat().st_size,
        "duration_seconds": float(fmt.get("duration", 0) or 0),
        "format": fmt.get("format_name"),
        "streams": [
            {
                "type": stream.get("codec_type"),
                "codec": stream.get("codec_name"),
                "width": stream.get("width"),
                "height": stream.get("height"),
                "fps": stream.get("avg_frame_rate"),
                "sample_rate": stream.get("sample_rate"),
                "channels": stream.get("channels"),
            }
            for stream in streams
        ],
    }


def silences(path: Path, threshold: str, minimum: str) -> str:
    result = subprocess.run([
        "ffmpeg", "-hide_banner", "-i", str(path), "-af",
        f"silencedetect=noise={threshold}:d={minimum}", "-f", "null", "-",
    ], capture_output=True, text=True)
    lines = [line.strip() for line in result.stderr.splitlines() if "silence_" in line]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("videos", nargs="+", type=Path)
    parser.add_argument("--silence-threshold", default="-35dB")
    parser.add_argument("--silence-minimum", default="0.25")
    args = parser.parse_args()
    for video in args.videos:
        print(json.dumps(inspect(video), ensure_ascii=False, indent=2))
        print("--- silences ---")
        print(silences(video, args.silence_threshold, args.silence_minimum) or "(none detected)")


if __name__ == "__main__":
    main()
