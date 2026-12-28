#!/usr/bin/env python3
"""Synthesize the demo drum kit, pad, and bass in examples/BackTrack/Samples.

Standard library only. The output is committed, so you only need this to
regenerate or tweak the sounds.
"""
import math
import random
import struct
import wave
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "examples" / "BackTrack" / "Samples"
TAU = 2 * math.pi


def write(rel, rate, seconds, fn, peak=0.8):
    n = int(rate * seconds)
    data = [fn(i / rate) for i in range(n)]
    fade = int(rate * 0.01)  # avoid a click at the end of the file
    for i in range(fade):
        data[n - 1 - i] *= i / fade
    scale = peak * 32767 / max(abs(x) for x in data)
    path = OUT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"".join(struct.pack("<h", int(x * scale)) for x in data))
    print(path.relative_to(OUT), f"{path.stat().st_size // 1024} KB")


def kick(t):
    phase = TAU * (48 * t + (110 / 28) * (1 - math.exp(-28 * t)))
    return math.sin(phase) * math.exp(-9 * t)


def snare(t):
    noise = random.uniform(-1, 1) * math.exp(-20 * t)
    return 0.7 * noise + 0.5 * math.sin(TAU * 190 * t) * math.exp(-28 * t)


_last = 0.0


def hat(t):
    global _last
    x = random.uniform(-1, 1)
    out, _last = x - _last, x  # crude high-pass
    return out * math.exp(-65 * t)


def pad(t):
    c = 261.626
    env = min(1, t / 0.04) * math.exp(-0.45 * t)
    tone = sum(
        math.sin(TAU * c * h * d * t) / h**1.6
        for h in (1, 2, 3, 4)
        for d in (0.998, 1.002)
    )
    return tone * env


def bass(t):
    c = 65.406
    env = min(1, t / 0.006) * math.exp(-1.6 * t)
    return env * sum(math.sin(TAU * c * h * t) / h**1.4 for h in (1, 2, 3))


if __name__ == "__main__":
    random.seed(1)  # reproducible noise
    write("drums/demo/kick.wav", 44100, 0.5, kick)
    write("drums/demo/snare.wav", 44100, 0.3, snare, 0.6)
    write("drums/demo/hh.wav", 44100, 0.09, hat, 0.35)
    write("pads/demo/pad_C.wav", 22050, 6.0, pad, 0.5)
    write("bass/demo/bass_C.wav", 22050, 2.5, bass, 0.8)
