import { describe, expect, it, vi } from "vitest";
import { NarrationPlayer } from "./narration-player";
class AudioStub {
  loop = true;
  preload: HTMLMediaElement["preload"] = "auto";
  src = "";
  volume = 1;
  currentTime = 0;
  ended = false;
  onplaying: HTMLMediaElement["onplaying"] = null;
  onended: HTMLMediaElement["onended"] = null;
  onerror: HTMLMediaElement["onerror"] = null;
  play = vi.fn(async () => {});
  pause = vi.fn();
  load = vi.fn();
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
}
const clip = () =>
  new Response(new Uint8Array(1000), {
    headers: { "X-Speech-Provider": "Azure", "Content-Type": "audio/mpeg" },
  });
describe("one-shot scene narration", () => {
  it("never loops or restarts a completed scene on repeated state updates", async () => {
    const audio = new AudioStub(),
      fetcher = vi.fn(async () => clip()),
      player = new NarrationPlayer(audio, fetcher),
      onError = vi.fn();
    await player.play("/speech", { identity: "scene-1", onError });
    expect(fetcher).toHaveBeenLastCalledWith(
      "/speech",
      expect.objectContaining({ method: "HEAD" }),
    );
    expect(audio.src).toBe("/speech");
    audio.ended = true;
    for (let i = 0; i < 5; i++)
      await player.play("/speech", { identity: "scene-1", onError });
    expect(audio.loop).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledTimes(1);
    await player.play("/speech", { identity: "scene-1", force: true, onError });
    expect(fetcher).toHaveBeenCalledTimes(2);
    player.reset();
  });
  it("discards an old Azure response when another scene takes over or the sound is muted", async () => {
    let finish: ((response: Response) => void) | undefined;
    const first = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const audio = new AudioStub(),
      player = new NarrationPlayer(
        audio,
        vi.fn().mockReturnValueOnce(first).mockResolvedValue(clip()),
      ),
      onError = vi.fn();
    const pending = player.play("/old", { identity: "old", onError });
    await player.play("/new", { identity: "new", onError });
    const current = audio.src;
    if (!finish) throw new Error("Pending narration did not start.");
    finish(clip());
    await pending;
    expect(audio.src).toBe(current);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    player.reset();
    expect(audio.src).toBe("");
    expect(audio.onplaying).toBeNull();
  });
  it("reports speech failures once and waits for an explicit replay", async () => {
    const audio = new AudioStub(),
      fetcher = vi.fn(async () => new Response(null, { status: 503 })),
      player = new NarrationPlayer(audio, fetcher),
      onError = vi.fn();
    await player.play("/speech", { identity: "scene", onError });
    await player.play("/speech", { identity: "scene", onError });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(audio.play).not.toHaveBeenCalled();
    player.reset();
  });
});
