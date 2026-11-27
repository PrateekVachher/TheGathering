import math
import struct
import wave
from pathlib import Path
target = Path(__file__).resolve().parents[1] / "public" / "audio" / "chime.wav"
target.parent.mkdir(parents=True, exist_ok=True)
rate = 22050
with wave.open(str(target), "wb") as out:
    out.setnchannels(1)
    out.setsampwidth(2)
    out.setframerate(rate)
    frames = []
    for i in range(int(rate * 0.8)):
        t = i / rate
        first = math.sin(2 * math.pi * 523.25 * t) * math.exp(-7 * t)
        second = math.sin(2 * math.pi * 783.99 * (t - 0.16)) * math.exp(-7 * (t - 0.16)) if t > 0.16 else 0
        frames.append(struct.pack("<h", int((first + second) * 3800 * min(1, t * 80))))
    out.writeframes(b"".join(frames))
