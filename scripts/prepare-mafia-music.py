import math
import random
import struct
import wave
from pathlib import Path

root=Path(__file__).resolve().parents[1]/"public"/"audio"/"mafia"/"music"
root.mkdir(parents=True,exist_ok=True)
rate=22050
duration=40
for name,chord,tempo in [("night",(55,65.406,82.407,116.541),55),("day",(65.406,82.407,97.999,130.813),64),("verdict",(55,73.416,82.407,110),70)]:
    rng=random.Random(42)
    wind=0
    frames=bytearray()
    for i in range(rate*duration):
        t=i/rate
        wind=.985*wind+.015*rng.uniform(-1,1)
        pads=sum(math.sin(2*math.pi*f*t+.4*math.sin(2*math.pi*.07*t+j))*(.065+.012*math.sin(2*math.pi*.11*t+j)) for j,f in enumerate(chord))
        shimmer=sum(math.sin(2*math.pi*(f*4+.3)*t)*.015 for f in chord)
        beat=(t*tempo/60)%1
        pulse=math.sin(2*math.pi*47*t)*math.exp(-beat*19)*.105
        phrase=t%5
        bell_note=[220,261.626,329.628,293.665,220,196,246.942,164.814][int(t//5)%8]
        bell=math.sin(2*math.pi*bell_note*t)*math.exp(-phrase*1.6)*.07
        fade=min(1,t/2,(duration-t)/2)
        value=math.tanh((pads+shimmer+pulse+bell+wind*.65)*1.5)*fade
        frames.extend(struct.pack("<h",int(value*14500)))
    with wave.open(str(root/f"{name}.wav"),"wb") as out:
        out.setnchannels(1);out.setsampwidth(2);out.setframerate(rate);out.writeframes(frames)
    print(f"Created original {name} score: {len(frames)} bytes",flush=True)
