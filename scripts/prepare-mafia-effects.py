import math
import random
import struct
import wave
from pathlib import Path

root=Path(__file__).resolve().parents[1]/"public"/"audio"
target=root/"mafia"/"effects"
target.mkdir(parents=True,exist_ok=True)
rate=22050
durations={"door":2.4,"thunder":4,"clock":2,"footsteps":2.5,"wind":4,"sting":1.8,"celebration":2.4}
for name,duration in durations.items():
    rng=random.Random(sum(map(ord,name)))
    brown=0
    frames=bytearray()
    for i in range(int(rate*duration)):
        t=i/rate
        noise=rng.uniform(-1,1)
        brown=.985*brown+.015*noise
        envelope=min(1,t/.08,(duration-t)/.18)
        if name=="door":
            frequency=83+33*t+8*math.sin(11*t)
            value=(math.sin(2*math.pi*frequency*t)*.22+math.sin(2*math.pi*frequency*2.03*t)*.1+brown*.7)*(.6+.4*math.sin(9*t))
        elif name=="thunder":
            value=(brown*2.6+math.sin(2*math.pi*37*t)*.1)*min(1,t/.6)*math.exp(-t*.35)
        elif name=="clock":
            age=t%.62
            value=(math.sin(2*math.pi*(1200 if int(t/.62)%2 else 1600)*t)*.18+noise*.24)*math.exp(-age*75)
        elif name=="footsteps":
            age=t%.56
            value=(math.sin(2*math.pi*82*t)*.4+brown*1.1+noise*.12)*math.exp(-age*24)
        elif name=="wind":
            value=(brown*1.8+math.sin(2*math.pi*(300+3*math.sin(t))*t)*.05)*(.55+.35*math.sin(t*2))
        elif name=="sting":
            value=(math.sin(2*math.pi*220*t)*.18+math.sin(2*math.pi*261.626*t)*.15+math.sin(2*math.pi*466.164*t)*.08)*math.exp(-t*1.6)
        else:
            value=0
            for start,note in [(0,261.626),(.18,329.628),(.36,391.995),(.6,523.251)]:
                if t>=start:
                    value+=math.sin(2*math.pi*note*(t-start))*.18*math.exp(-(t-start)*2.8)
        frames.extend(struct.pack("<h",int(math.tanh(value)*envelope*16000)))
    with wave.open(str(target/f"{name}.wav"),"wb") as out:
        out.setnchannels(1);out.setsampwidth(2);out.setframerate(rate);out.writeframes(frames)
    print(f"Created original effect: {name}",flush=True)
with wave.open(str(root/"silence.wav"),"wb") as out:
    out.setnchannels(1);out.setsampwidth(2);out.setframerate(rate);out.writeframes(b"\0\0"*2205)
