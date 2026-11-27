interface NarrationOptions {
  identity: string;
  force?: boolean;
  onPlaying?: () => void;
  onEnded?: () => void;
  onError: (message: string) => void;
}
type NarrationAudio = Pick<
  HTMLAudioElement,
  | "loop"
  | "preload"
  | "src"
  | "volume"
  | "currentTime"
  | "ended"
  | "onplaying"
  | "onended"
  | "onerror"
  | "play"
  | "pause"
  | "removeAttribute"
  | "load"
>;
export class NarrationPlayer {
  private request = 0;
  private controller: AbortController | null = null;
  private playbackUrl = "";
  private identity = "";
  private paused = false;
  constructor(
    private audio: NarrationAudio,
    private fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {
    audio.loop = false;
    audio.preload = "none";
  }
  unlock() {
    this.audio.src = "/audio/silence.wav";
    this.audio.volume = 0;
    void this.audio.play().catch((error) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.warn(
        "Audio gesture unlock failed; narration may require Replay.",
      );
    });
  }
  async play(url: string, options: NarrationOptions) {
    if (!options.force && this.identity === options.identity) {
      if (this.paused && this.playbackUrl) {
        this.resume(options.onError);
        return;
      }
      if (!this.paused) return;
    }
    this.cancel();
    this.identity = options.identity;
    this.paused = false;
    const request = this.request,
      controller = new AbortController();
    this.controller = controller;
    const timeout = setTimeout(
      () => controller.abort(new Error("Narration timed out.")),
      25000,
    );
    const current = () => request === this.request && !this.paused;
    try {
      const response = await this.fetcher(url, {
        method: "HEAD",
        signal: controller.signal,
      });
      if (!response.ok)
        throw new Error(
          `Azure narration returned ${response.status}. Retry narration when the service is available.`,
        );
      if (response.headers.get("x-speech-provider")?.toLowerCase() !== "azure")
        throw new Error("The server did not confirm Azure narration.");
      if (!current()) return;
      this.playbackUrl = url;
      this.audio.src = url;
      this.audio.volume = 0.95;
      this.audio.loop = false;
      this.audio.onplaying = () => {
        if (current()) options.onPlaying?.();
      };
      this.audio.onended = () => {
        if (current()) options.onEnded?.();
      };
      this.audio.onerror = () => {
        if (current())
          options.onError(
            "Azure narration could not be decoded. Tap Replay to try again.",
          );
      };
      await this.audio.play();
    } catch (error) {
      if (current())
        options.onError(
          controller.signal.aborted
            ? "Azure narration timed out. Tap Replay to retry."
            : error instanceof Error
              ? error.message
              : "Azure narration could not play.",
        );
    } finally {
      clearTimeout(timeout);
      if (this.controller === controller) this.controller = null;
    }
  }
  pause() {
    this.paused = true;
    this.controller?.abort();
    this.audio.pause();
  }
  resume(onError: (message: string) => void) {
    this.paused = false;
    if (this.playbackUrl && !this.audio.ended && this.audio.currentTime > 0)
      void this.audio
        .play()
        .catch(() => onError("Tap Replay narration to resume the voice."));
  }
  cancel() {
    this.request++;
    this.controller?.abort();
    this.controller = null;
    this.audio.onplaying = null;
    this.audio.onended = null;
    this.audio.onerror = null;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    this.playbackUrl = "";
  }
  reset() {
    this.cancel();
    this.identity = "";
    this.paused = false;
  }
}
