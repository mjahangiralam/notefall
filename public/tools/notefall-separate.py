#!/usr/bin/env python3
"""Local, user-invoked Demucs launcher. No server, uploads or shell execution."""
import argparse
import importlib.util
import pathlib
import shutil
import subprocess
import sys
import tempfile

def main():
    parser = argparse.ArgumentParser(description="Create aligned Demucs WAV stems for NoteFall.")
    parser.add_argument("input", type=pathlib.Path, help="Local audio or video file")
    parser.add_argument("--model", choices=["htdemucs", "htdemucs_ft", "htdemucs_6s"], default="htdemucs_ft")
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    parser.add_argument("--out", type=pathlib.Path, default=pathlib.Path("notefall-stems"))
    args = parser.parse_args()
    source = args.input.expanduser().resolve(strict=True)
    if not source.is_file():
        parser.error("Choose one audio or video file.")
    if importlib.util.find_spec("demucs") is None:
        parser.error("Demucs is not installed in this Python environment. See the NoteFall setup guide.")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        parser.error("FFmpeg is needed to decode the input. Install it using your normal package manager.")
    out = args.out.expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    destination = out / (source.stem + "-" + args.model)
    if destination.exists():
        parser.error(f"Output already exists: {destination}. Choose a different --out to avoid overwriting.")
    with tempfile.TemporaryDirectory(prefix="notefall-demucs-") as tmp:
        temp = pathlib.Path(tmp)
        wav = temp / "input.wav"
        # Decode audio only, preserving time zero and stereo alignment.
        subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-i", str(source), "-map", "0:a:0", "-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", str(wav)], check=True)
        subprocess.run([sys.executable, "-m", "demucs", "-n", args.model, "-d", args.device, "-o", str(temp / "separated"), str(wav)], check=True)
        stem_dir = temp / "separated" / args.model / "input"
        expected = {"vocals", "bass", "drums", "other"}
        if args.model == "htdemucs_6s":
            expected.update(["piano", "guitar"])
        actual = {f.stem for f in stem_dir.glob("*.wav")}
        if not expected.issubset(actual):
            raise RuntimeError("Demucs did not produce all expected WAV stems.")
        shutil.copytree(stem_dir, destination)
    print(f"\nStems saved to: {destination}")
    print("Open NoteFall > Audio to MIDI > High Accuracy, select the WAV stems, then Transcribe stems.")

if __name__ == "__main__":
    main()
