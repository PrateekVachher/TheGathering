import type { SoundEffect } from "../shared/types";
export interface AudioCue {
  effect: string;
  delaySeconds: number;
  volume: number;
}
export interface AudioLibrary {
  baseUrl: string;
  musicBaseUrl?: string;
  music: readonly string[];
  effects: readonly string[];
}
function audioContextType() {
  const scope: {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  } = globalThis;
  return scope.AudioContext ?? scope.webkitAudioContext;
}
export function supportsLayeredAudio() {
  return !!audioContextType();
}
const allowedEffects: SoundEffect[] = [
  "door",
  "thunder",
  "clock",
  "footsteps",
  "wind",
  "sting",
  "celebration",
];
export class AudioDirector {
  private context: AudioContext;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private sources = new Set<AudioBufferSourceNode>();
  private music: {
    source: AudioBufferSourceNode;
    gain: GainNode;
    track: string;
  } | null = null;
  private musicRequest = 0;
  private effectsRequest = 0;
  private volume = 0.4;
  private ducked = false;
  constructor(
    private library: AudioLibrary = {
      baseUrl: "/audio/mafia",
      musicBaseUrl: "/audio/mafia/music",
      music: ["night", "day", "verdict"],
      effects: allowedEffects,
    },
  ) {
    const Context = audioContextType();
    if (!Context)
      throw new Error(
        "This browser does not support the interactive soundscape. The visual game still works.",
      );
    this.context = new Context();
  }
  async enable() {
    await this.context.resume();
  }
  private async load(key: string, url: string) {
    let buffer = this.buffers.get(key);
    if (!buffer) {
      buffer = (async () => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not load sound asset ${key}.`);
        return this.context.decodeAudioData(await response.arrayBuffer());
      })();
      this.buffers.set(key, buffer);
    }
    try {
      return await buffer;
    } catch (error) {
      this.buffers.delete(key);
      throw error;
    }
  }
  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(0.8, value));
    this.updateGain();
  }
  setDucked(value: boolean) {
    this.ducked = value;
    this.updateGain();
  }
  private updateGain() {
    if (this.music && this.context.state !== "closed")
      this.music.gain.gain.setTargetAtTime(
        this.volume * (this.ducked ? 0.35 : 1),
        this.context.currentTime,
        0.08,
      );
  }
  async playMusic(track: string) {
    if (!this.library.music.includes(track))
      throw new Error("Unsupported music track.");
    const request = ++this.musicRequest;
    if (this.music?.track === track) {
      this.updateGain();
      return;
    }
    const buffer = await this.load(
      `music-${track}`,
      `${this.library.musicBaseUrl ?? this.library.baseUrl}/${track}.wav`,
    );
    if (request !== this.musicRequest || this.context.state === "closed")
      return;
    const source = this.context.createBufferSource(),
      gain = this.context.createGain(),
      now = this.context.currentTime;
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(
      this.volume * (this.ducked ? 0.35 : 1),
      now + 0.8,
    );
    source.connect(gain);
    gain.connect(this.context.destination);
    source.start(now);
    const previous = this.music;
    this.music = { source, gain, track };
    if (previous) {
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setTargetAtTime(0, now, 0.15);
      previous.source.stop(now + 0.9);
      previous.source.onended = () => {
        previous.source.disconnect();
        previous.gain.disconnect();
      };
    }
  }
  async playEffects(cues: readonly AudioCue[], elapsed = 0) {
    this.stopEffects();
    const request = this.effectsRequest,
      started = this.context.currentTime;
    for (const cue of cues) {
      if (
        !this.library.effects.includes(cue.effect) ||
        cue.delaySeconds < 0 ||
        cue.delaySeconds > 20 ||
        cue.volume < 0.05 ||
        cue.volume > 0.6
      )
        throw new Error("The story requested an unsupported sound cue.");
      if (cue.delaySeconds < elapsed - 0.15) continue;
      const buffer = await this.load(
        `effect-${cue.effect}`,
        `${this.library.baseUrl}/effects/${cue.effect}.wav`,
      );
      if (request !== this.effectsRequest || this.context.state === "closed")
        return;
      const source = this.context.createBufferSource(),
        gain = this.context.createGain();
      source.buffer = buffer;
      gain.gain.value = cue.volume;
      source.connect(gain);
      gain.connect(this.context.destination);
      this.sources.add(source);
      source.onended = () => {
        this.sources.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(
        this.context.currentTime +
          Math.max(
            0,
            cue.delaySeconds - elapsed - (this.context.currentTime - started),
          ),
      );
    }
  }
  stopEffects() {
    this.effectsRequest++;
    for (const source of this.sources) source.stop();
    this.sources.clear();
  }
  async suspend() {
    this.stopEffects();
    if (this.context.state !== "closed") await this.context.suspend();
  }
  async close() {
    this.musicRequest++;
    this.stopEffects();
    this.music?.source.stop();
    if (this.context.state !== "closed") await this.context.close();
  }
}
