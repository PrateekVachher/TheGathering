import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Music2, Volume2, VolumeX, Sparkles } from "lucide-react";
import type { Data, RoomView } from "../shared/types";
import { getString } from "./game-data";
import { storyCue } from "../shared/story";
import { AudioDirector, supportsLayeredAudio } from "./audio-director";
import { NarrationPlayer } from "./narration-player";
import { useAudioOwnership } from "./use-audio-ownership";
export function MafiaSoundscape({
  room,
  send,
}: {
  room: RoomView;
  send?: (type: string, data?: Data) => void;
}) {
  const [volume, setVolume] = useState(0.4),
    [effects, setEffects] = useState(true),
    [error, setError] = useState(""),
    [status, setStatus] = useState("Sound is off.");
  const ownership = useAudioOwnership(room, send),
    director = useRef<AudioDirector | null>(null),
    narrator = useRef<NarrationPlayer | null>(null),
    audioElement = useRef<HTMLAudioElement | null>(null),
    mounted = useRef(true);
  const game = room.game!,
    key = getString(game.data, "narrationKey", "intro"),
    stage = getString(game.data, "stage"),
    layered = supportsLayeredAudio();
  const aiActive = !!room.story?.available && room.story.enabled,
    aiReady =
      aiActive &&
      room.story?.status === "ready" &&
      room.story.key === storyCue(game),
    waiting = aiActive && !aiReady;
  const plan = aiReady ? room.story?.orchestration : undefined,
    signature = `${storyCue(game)}:${aiActive ? (room.story?.revision ?? 0) : "standard"}`;
  const track =
    game.phase === "reveal" || game.phase === "results"
      ? "verdict"
      : (plan?.music ??
        (stage.includes("day") ||
        stage.includes("discussion") ||
        stage.includes("vote")
          ? "day"
          : "night"));
  const url = `/api/rooms/${room.code}/speech?cue=${encodeURIComponent(key)}${aiReady ? `&revision=${room.story!.revision}` : ""}`;
  const current = useRef({
    active: ownership.active,
    signature,
    effects,
    plan,
    paused: room.paused,
    waiting,
  });
  useLayoutEffect(() => {
    current.current = {
      active: ownership.active,
      signature,
      effects,
      plan,
      paused: room.paused,
      waiting,
    };
  }, [ownership.active, signature, effects, plan, room.paused, waiting]);
  const report = useCallback((message: string) => {
    if (mounted.current) {
      setError(message);
      setStatus("Narration unavailable.");
      director.current?.setDucked(false);
    }
  }, []);
  const speak = useCallback(
    (force = false) => {
      if (
        !current.current.active ||
        current.current.paused ||
        current.current.waiting
      )
        return;
      const identity = current.current.signature;
      setError("");
      setStatus("Preparing Azure narration…");
      void narrator.current?.play(url, {
        identity,
        force,
        onPlaying: () => {
          if (!current.current.active || identity !== current.current.signature)
            return;
          director.current?.setDucked(true);
          setStatus("Azure narrator speaking.");
          if (current.current.effects && current.current.plan)
            void director.current
              ?.playEffects(current.current.plan.cues)
              .catch(() => report("A sound effect could not play."));
        },
        onEnded: () => {
          director.current?.setDucked(false);
          setStatus("Narration finished. Replay is available.");
        },
        onError: report,
      });
    },
    [url, report],
  );
  function start() {
    setError("");
    try {
      if (layered && !director.current) director.current = new AudioDirector();
      director.current?.setVolume(volume);
      void director.current
        ?.enable()
        .catch(() => report("Sound could not start. Tap Enable sound again."));
      if (!narrator.current) {
        if (!audioElement.current)
          throw new Error("The audio output is not ready. Retry Enable sound.");
        narrator.current = new NarrationPlayer(audioElement.current);
      }
      narrator.current.unlock();
      ownership.claim();
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "Audio is unavailable.");
    }
  }
  function stop() {
    ownership.release();
    narrator.current?.reset();
    void director.current
      ?.suspend()
      .catch(() => report("Could not pause the soundtrack."));
    setStatus("Sound is off.");
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      narrator.current?.reset();
      const sound = director.current;
      director.current = null;
      void sound
        ?.close()
        .catch(() => console.warn("Could not close the soundtrack."));
    };
  }, []);
  useEffect(() => {
    if (!ownership.active) {
      narrator.current?.reset();
      void director.current
        ?.suspend()
        .catch(() => report("Could not pause the soundtrack."));
      return;
    }
    if (room.paused) {
      narrator.current?.pause();
      void director.current
        ?.suspend()
        .catch(() => report("Could not pause the soundtrack."));
      return;
    }
    if (waiting) {
      narrator.current?.cancel();
      director.current?.stopEffects();
      director.current?.setDucked(false);
      return;
    }
    speak();
  }, [ownership.active, room.paused, waiting, signature, speak, report]);
  useEffect(() => {
    if (!ownership.active || room.paused) return;
    director.current?.setVolume(volume);
    void director.current
      ?.enable()
      .then(() => director.current?.playMusic(track))
      .catch(() => report("Background music could not play."));
  }, [track, volume, ownership.active, room.paused, report]);
  useEffect(() => {
    if (!effects) director.current?.stopEffects();
  }, [effects]);
  return (
    <aside className="mafia-soundscape" aria-label="Mafia audio">
      <div>
        <Music2 size={20} />
        <span>
          <strong>
            {aiReady ? "An AI-conducted soundscape" : "The manor’s soundscape"}
          </strong>
          <small>
            One Azure narrator. Music and effects only in the background. Audio
            plays on one screen per room.
          </small>
        </span>
      </div>
      <div className="soundscape-controls">
        <button className="button" onClick={ownership.active ? stop : start}>
          {ownership.active ? <VolumeX size={15} /> : <Volume2 size={15} />}{" "}
          {ownership.active
            ? "Mute sound"
            : ownership.pending
              ? "Connecting audio…"
              : "Enable sound"}
        </button>
        <span className="narrator-label">Ava · expressive HD storyteller</span>
        <label>
          Music
          <input
            aria-label="Background music volume"
            type="range"
            min="0"
            max=".8"
            step=".02"
            value={volume}
            disabled={!layered}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </label>
        <button
          className="button subtle"
          disabled={!layered}
          aria-pressed={effects}
          onClick={() => setEffects(!effects)}
        >
          <Sparkles size={14} />
          {!layered
            ? "Effects unavailable"
            : effects
              ? "Effects on"
              : "Effects off"}
        </button>
        {ownership.active && (
          <button
            className="button subtle"
            disabled={waiting || room.paused}
            onClick={() => speak(true)}
          >
            Replay narration
          </button>
        )}
      </div>
      <p className="soundscape-note" role="status">
        {ownership.elsewhere
          ? "Audio is playing on another screen. Enable here to move it to this screen."
          : waiting && ownership.active
            ? "Waiting for this scene’s story."
            : status}
      </p>
      {!layered && (
        <p className="soundscape-note">
          Narration-only audio in this browser. Use Chrome or Edge for layered
          music and sound effects.
        </p>
      )}
      {error && (
        <p className="soundscape-error" role="alert">
          {error}
        </p>
      )}
      <audio ref={audioElement} hidden preload="none" aria-hidden="true" />
    </aside>
  );
}
