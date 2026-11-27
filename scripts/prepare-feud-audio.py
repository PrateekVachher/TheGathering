"""Build Party Feud's original instrumental score and effects, never speech."""
import array
import json
import math
import random
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "public" / "audio" / "feud"
RATE = 22050
TAU = math.tau


def empty(seconds):
    return array.array("d", [0.0]) * round(seconds * RATE)


def frequency(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def tone(buffer, start, duration, midi, level, instrument="brass"):
    offset, length = round(start * RATE), round(duration * RATE)
    hz = frequency(midi)
    for index in range(min(length, len(buffer) - offset)):
        t = index / RATE
        envelope = min(1, t / .009) * min(1, (duration - t) / .055)
        phase = TAU * hz * t
        if instrument == "bass":
            value = math.sin(phase) + .21 * math.sin(phase * 2) + .05 * math.sin(phase * 3)
            envelope *= math.exp(-t * 2)
        elif instrument == "keys":
            value = math.sin(phase + .45 * math.sin(phase * 2) * math.exp(-t * 5))
            value += .14 * math.sin(phase * 3) * math.exp(-t * 7)
            envelope *= math.exp(-t * 2.8)
        elif instrument == "bell":
            value = math.sin(phase) + .21 * math.sin(phase * 3)
            envelope *= math.exp(-t * 3.2)
        else:
            vibrato = .008 * math.sin(TAU * 5.2 * t) * min(1, t * 9)
            value = math.sin(phase + vibrato) + .37 * math.sin(phase * 2) + .18 * math.sin(phase * 3)
            value += .055 * math.sin(phase * 4)
            envelope *= math.exp(-t * 1.8)
        buffer[offset + index] += value * level * envelope


def percussion(buffer, start, kind, level, seed):
    offset = round(start * RATE)
    duration = {"kick": .24, "snare": .17, "hat": .055, "clap": .14}[kind]
    generator, previous = random.Random(seed), 0.0
    for index in range(min(round(duration * RATE), len(buffer) - offset)):
        t, noise = index / RATE, generator.uniform(-1, 1)
        high, previous = noise - previous, noise
        if kind == "kick":
            value = math.sin(TAU * (45 * t + 5.4 * (1 - math.exp(-t * 29)))) * math.exp(-t * 22)
        elif kind == "snare":
            value = (noise * .68 + math.sin(TAU * 176 * t) * .32) * math.exp(-t * 29)
        elif kind == "clap":
            pulses = sum(math.exp(-abs(t - beat) * 190) for beat in (.006, .023, .041))
            value = high * pulses * .45
        else:
            value = high * math.exp(-t * 92)
        buffer[offset + index] += value * level * min(1, t / .001)


def save(relative, buffer):
    target = TARGET / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    peak = max(abs(value) for value in buffer) or 1
    output, edge = array.array("h"), round(.007 * RATE)
    for index, value in enumerate(buffer):
        fade = min(1, index / edge, (len(buffer) - 1 - index) / edge)
        output.append(round(max(-1, min(1, value * .79 / peak * fade)) * 32767))
    if sys.byteorder != "little":
        output.byteswap()
    with wave.open(str(target), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(RATE)
        stream.writeframes(output.tobytes())


def score():
    beat = 60 / 112
    bars = 32
    buffer = empty(bars * 4 * beat)
    progression = [
        (36, (60, 64, 67, 71, 74)), (45, (60, 64, 67, 71)),
        (38, (60, 65, 69, 72, 76)), (43, (59, 64, 65, 69, 74)),
        (41, (60, 64, 67, 69, 72)), (40, (59, 62, 67, 71)),
        (38, (60, 65, 69, 72)), (43, (59, 64, 69, 74)),
    ]
    hooks = [
        ((.5, 76), (1.25, 79), (2.5, 81), (3.25, 76)),
        ((.75, 79), (1.5, 76), (2.75, 72)),
        ((.25, 77), (1.75, 81), (2.5, 79), (3.5, 76)),
        ((.5, 74), (1.5, 76), (2.75, 71)),
    ]
    for bar in range(bars):
        start, (root, chord) = bar * 4 * beat, progression[bar % 8]
        section = bar // 8
        for i, position in enumerate((0, .75, 1.5, 2, 2.75, 3.5)):
            note = root + (12 if i == 4 else 7 if i in (2, 5) else 0)
            tone(buffer, start + position * beat, beat * .46, note, .25, "bass")
        for position in (0, 1.5, 2, 2.75):
            percussion(buffer, start + position * beat, "kick", .24, bar)
        for position in (1, 3):
            percussion(buffer, start + position * beat, "snare", .13, 30 + bar)
            percussion(buffer, start + position * beat + .012, "clap", .075, 80 + bar)
        for i in range(8):
            swing = .06 if i % 2 else 0
            percussion(buffer, start + (i / 2 + swing) * beat, "hat", .032 if i % 2 else .045, 700 + bar * 8 + i)
        for position in (.5, 1.75, 2.5, 3.5):
            for note in chord:
                tone(buffer, start + position * beat, beat * .72, note, .037, "keys")
        # Alternate a bright horn hook with room for conversation and the host.
        if section in (0, 2) and bar % 2 == 0:
            for position, note in hooks[(bar // 2) % 4]:
                tone(buffer, start + position * beat, beat * .48, note + (0 if section == 0 else -12), .095)
                tone(buffer, start + position * beat + .008, beat * .4, note - 5, .029)
        elif bar % 4 == 1:
            for i, note in enumerate((chord[-1] + 12, chord[-2] + 12, chord[-3] + 12)):
                tone(buffer, start + (2.5 + i * .38) * beat, .27, note, .045, "bell")
        if bar % 8 == 7:
            for i in range(4):
                percussion(buffer, start + (3 + i * .25) * beat, "snare", .055 + i * .012, 1500 + bar * 4 + i)
    save(Path("show.wav"), buffer)


def effects():
    correct = empty(.9)
    for index, note in enumerate((76, 79, 84)):
        tone(correct, index * .1, .6, note, .27, "bell")
    save(Path("effects") / "correct.wav", correct)
    strike = empty(.48)
    for i in range(len(strike)):
        t = i / RATE
        phase = TAU * (186 * t - 41 * t * t)
        envelope = min(1, t / .012) * min(1, (.48 - t) / .1)
        strike[i] = (math.sin(phase) + .26 * math.sin(phase * 3) + .12 * math.sin(phase * 5)) * envelope * math.exp(-t * 2.5)
    save(Path("effects") / "strike.wav", strike)
    flip, generator, previous = empty(.27), random.Random(619), 0
    for i in range(len(flip)):
        t, noise = i / RATE, generator.uniform(-1, 1)
        flip[i] = (noise - previous) * math.sin(math.pi * t / .27) ** 3 * .35
        previous = noise
    tone(flip, .12, .13, 84, .18, "bell")
    save(Path("effects") / "flip.wav", flip)
    steal, generator = empty(.85), random.Random(298)
    for i in range(len(steal)):
        t = i / RATE
        steal[i] = (math.sin(TAU * (230 * t + 670 * t * t)) * .21 + generator.uniform(-1, 1) * .13) * math.sin(math.pi * t / .85) ** 2
    for index, note in enumerate((67, 72, 79)):
        tone(steal, .32 + index * .11, .3, note, .16, "bell")
    save(Path("effects") / "steal.wav", steal)
    win = empty(2.7)
    for start, chord in ((0, (60, 64, 67)), (.33, (62, 67, 71)), (.66, (64, 69, 72)), (1.05, (60, 64, 67, 72, 76))):
        for note in chord:
            tone(win, start, 1.4 if start > 1 else .32, note, .13)
        percussion(win, start, "kick", .2, 617)
    for index, note in enumerate((79, 84, 88, 91)):
        tone(win, 1.2 + index * .16, .85, note, .13, "bell")
    save(Path("effects") / "win.wav", win)


def main():
    TARGET.mkdir(parents=True, exist_ok=True)
    path = TARGET / "manifest.json"
    previous = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    score()
    effects()
    inventory = []
    for item in sorted(TARGET.rglob("*.wav")):
        with wave.open(str(item), "rb") as stream:
            inventory.append({"file": item.relative_to(TARGET).as_posix(), "seconds": round(stream.getnframes() / stream.getframerate(), 4), "sampleRate": stream.getframerate(), "channels": stream.getnchannels(), "bits": stream.getsampwidth() * 8})
    manifest = {**previous, "title": "Party Feud — After Hours", "original": True, "music": "Original 32-bar 112 BPM lounge-funk score: electric keys, syncopated bass, brass call-and-response, live-style drums and fills. No speech or television samples.", "files": inventory}
    path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("Prepared an original 68.6-second, four-section instrumental game-show groove and five effects. No narrator recordings were created.")


if __name__ == "__main__":
    main()
