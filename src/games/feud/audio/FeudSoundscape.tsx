import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Music2, Sparkles, Volume2, VolumeX } from "lucide-react";
import {
  AudioDirector,
  supportsLayeredAudio,
} from "../../../client/audio-director";
import type { Data, RoomView } from "../../../shared/types";
import { useAudioOwnership } from "../../../client/use-audio-ownership";
import {
  currentFeudNarration,
  getFeudAudioTransition,
  type FeudAudioSnapshot,
} from "./events";
import {
  getFeudNarration,
  getFeudPromptId,
  type FeudNarrationCue,
} from "./narration";
import "./FeudSoundscape.css";

const LIBRARY = {
  baseUrl: "/audio/feud",
  music: ["show"],
  effects: ["correct", "strike", "flip", "steal", "win"],
} as const;

export function FeudSoundscape({
  room,
  send,
}: {
  room: RoomView;
  send?: (type: string, data?: Data) => void;
}) {
  const eligible =
    room.game?.id === "feud" &&
    (room.role === "host" || room.role === "display");
  const ownership = useAudioOwnership(room, send),
    enabled = ownership.active;
  const layered = supportsLayeredAudio();
  const [volume, setVolume] = useState(0.4);
  const [effects, setEffects] = useState(true);
  const [status, setStatus] = useState(
    "Sound is off. Enable the Azure narrator on one screen.",
  );
  const [voiceError, setVoiceError] = useState("");
  const [soundError, setSoundError] = useState("");
  const director = useRef<AudioDirector | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);
  const activeVoice = useRef<HTMLAudioElement | null>(null);
  const snapshot = useRef<FeudAudioSnapshot | null>(null);
  const mounted = useRef(true);
  const voiceRequest = useRef(0);
  const fetchController = useRef<AbortController | null>(null);
  const needsNarration = useRef(true);
  const latest = useRef({ room, enabled, effects, eligible });
  useLayoutEffect(() => {
    latest.current = { room, enabled, effects, eligible };
  }, [room, enabled, effects, eligible]);

  function reportSound(message: string) {
    if (mounted.current) setSoundError(message);
  }
  function stopVoice() {
    voiceRequest.current++;
    fetchController.current?.abort();
    fetchController.current = null;
    const audio = voice.current ?? activeVoice.current;
    if (audio) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.removeAttribute("data-prompt-id");
      audio.load();
    }
    director.current?.setDucked(false);
  }
  async function narrate(cue: FeudNarrationCue) {
    const current = latest.current;
    if (
      !current.eligible ||
      !current.enabled ||
      current.room.paused ||
      !current.room.game ||
      !voice.current
    )
      return;
    stopVoice();
    const request = voiceRequest.current;
    const audio = voice.current;
    const game = current.room.game;
    const label = "Azure";
    let promptId = "";
    const controller = new AbortController();
    fetchController.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);
    function isCurrent() {
      const next = latest.current;
      try {
        const matches =
          mounted.current &&
          request === voiceRequest.current &&
          next.enabled &&
          next.eligible &&
          !next.room.paused &&
          next.room.game &&
          getFeudPromptId(next.room.game) === promptId;
        if (!matches || !next.room.game) return false;
        getFeudNarration(next.room.game, cue);
        return true;
      } catch {
        return false;
      }
    }
    function fail(message: string) {
      if (!isCurrent()) return;
      director.current?.setDucked(false);
      setVoiceError(message);
      setStatus(`${label} narration unavailable.`);
    }
    try {
      promptId = getFeudPromptId(game);
      getFeudNarration(game, cue);
      const url = `/api/rooms/${encodeURIComponent(current.room.code)}/speech?cue=${cue}&prompt=${encodeURIComponent(promptId)}`;
      setVoiceError("");
      setStatus(
        `Loading ${label} ${cue === "intro" ? "introduction" : cue} narration…`,
      );
      const response = await fetch(url, {
        method: "HEAD",
        signal: controller.signal,
      });
      if (!response.ok)
        throw new Error(
          `Azure speech returned ${response.status}. Retry narration when the service is available.`,
        );
      if (response.headers.get("x-provider")?.toLowerCase() !== "azure")
        throw new Error(
          "The server did not confirm Azure speech. Retry narration.",
        );
      if (!isCurrent()) return;
      audio.src = url;
      audio.dataset.promptId = promptId;
      audio.volume = 0.95;
      audio.onplaying = () => {
        if (!isCurrent()) return;
        director.current?.setDucked(true);
        setStatus(`${label} narrator playing.`);
      };
      audio.onended = () => {
        if (!isCurrent()) return;
        director.current?.setDucked(false);
        setStatus(`${label} narration ready. Replay whenever you like.`);
      };
      audio.onerror = () =>
        fail(`${label} narration could not be decoded. Tap Replay to retry.`);
      await audio.play();
    } catch (error) {
      fail(
        timedOut
          ? `${label} narration timed out. Tap Replay to retry.`
          : error instanceof Error
            ? error.message
            : `${label} narration could not start. Tap Replay to try again.`,
      );
    } finally {
      window.clearTimeout(timeout);
      if (fetchController.current === controller)
        fetchController.current = null;
    }
  }
  function enableSound() {
    if (!eligible || room.paused) return;
    setSoundError("");
    setVoiceError("");
    try {
      const sound = layered
        ? (director.current ?? new AudioDirector(LIBRARY))
        : null;
      director.current = sound;
      sound?.setVolume(volume);
      void sound
        ?.enable()
        .catch(() =>
          reportSound(
            "Audio could not start. Mute, then enable sound again on the TV.",
          ),
        );
      // Unlock this one HTMLAudio narrator during the explicit button gesture.
      const audio = voice.current;
      if (audio) {
        activeVoice.current = audio;
        audio.src = "/audio/silence.wav";
        audio.volume = 0;
        void audio.play().catch(() => {
          // Replacing the unlock clip intentionally aborts its pending play.
        });
      }
      latest.current.enabled = true;
      needsNarration.current = true;
      ownership.claim();
    } catch (error) {
      reportSound(
        error instanceof Error
          ? error.message
          : "The soundscape is unavailable.",
      );
    }
  }
  function muteSound() {
    latest.current.enabled = false;
    stopVoice();
    director.current?.stopEffects();
    void director.current
      ?.suspend()
      .catch(() =>
        reportSound(
          "The audio output could not be suspended. Check the TV volume.",
        ),
      );
    ownership.release();
    setStatus("Sound is muted.");
  }
  useEffect(() => {
    if (!enabled) {
      stopVoice();
      director.current?.stopEffects();
      void director.current
        ?.suspend()
        .catch(() => reportSound("Could not pause room audio."));
    }
  }, [enabled]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopVoice();
      activeVoice.current = null;
      const sound = director.current;
      director.current = null;
      void sound?.close().catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!eligible || !enabled) return;
    const sound = director.current;
    sound?.setVolume(volume);
    if (room.paused) {
      void sound
        ?.suspend()
        .catch(() => reportSound("Could not pause the music."));
      return;
    }
    let cancelled = false;
    void sound
      ?.enable()
      .then(() => {
        if (!cancelled && latest.current.enabled && !latest.current.room.paused)
          return sound.playMusic("show");
      })
      .catch(() =>
        reportSound(
          "Background music could not load. The game and narrator can continue.",
        ),
      );
    return () => {
      cancelled = true;
    };
  }, [enabled, eligible, room.paused, volume]);
  useEffect(() => {
    if (!eligible || !room.game) {
      snapshot.current = null;
      stopVoice();
      void director.current?.suspend().catch(() => {});
      return;
    }
    try {
      const transition = getFeudAudioTransition(snapshot.current, room.game);
      snapshot.current = transition.snapshot;
      if (transition.newBoard) {
        stopVoice();
        director.current?.stopEffects();
        needsNarration.current = true;
      }
      if (!enabled) return;
      if (room.paused) {
        stopVoice();
        director.current?.stopEffects();
        needsNarration.current = true;
        return;
      }
      if (effects && transition.cues.length)
        void director.current
          ?.playEffects(transition.cues)
          .catch(() =>
            reportSound(
              "A game-show effect could not play. The game can continue.",
            ),
          );
      if (transition.narration || needsNarration.current) {
        needsNarration.current = false;
        void narrate(transition.narration ?? currentFeudNarration(room.game));
      }
    } catch (error) {
      stopVoice();
      reportSound(
        error instanceof Error
          ? error.message
          : "The current audio scene is unavailable.",
      );
    }
  }, [room.game, room.paused, eligible, enabled, effects]);

  if (!eligible || !room.game) return null;
  const canReplayQuestion =
    room.game.phase === "playing" ||
    room.game.phase === "locked" ||
    room.game.phase === "reveal";
  return (
    <aside className="feud-soundscape" aria-label="Party Feud soundscape">
      <div className="feud-soundscape-heading">
        <Music2 size={22} aria-hidden="true" />
        <div>
          <strong>A little showtime, a lot of good cheer</strong>
          <small>
            Original music, board effects, and a friendly narrator. Enable on
            the TV only to avoid echoes.
          </small>
        </div>
      </div>
      <div className="feud-audio-controls">
        <button
          className="button"
          onClick={enabled ? muteSound : enableSound}
          disabled={!enabled && room.paused}
        >
          {enabled ? <VolumeX size={15} /> : <Volume2 size={15} />}
          {enabled ? "Mute sound" : "Enable sound"}
        </button>
        <span className="narrator-label">Andrew · expressive HD host</span>
        <label>
          Music volume
          <input
            aria-label="Party Feud music volume"
            disabled={!layered}
            type="range"
            min="0"
            max="0.8"
            step="0.02"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </label>
        <button
          className="button subtle"
          aria-pressed={effects}
          disabled={!layered}
          onClick={() => {
            if (effects) director.current?.stopEffects();
            setEffects(!effects);
          }}
        >
          <Sparkles size={14} aria-hidden="true" />
          {effects ? "Effects on" : "Effects off"}
        </button>
        {canReplayQuestion && (
          <button
            className="button subtle"
            disabled={!enabled || room.paused}
            onClick={() => void narrate("question")}
          >
            Replay question
          </button>
        )}
        {(!canReplayQuestion || room.game.phase === "reveal") && (
          <button
            className="button subtle"
            disabled={!enabled || room.paused}
            onClick={() => void narrate(currentFeudNarration(room.game!))}
          >
            Replay narration
          </button>
        )}
      </div>
      <p className="feud-audio-status" role="status" aria-live="polite">
        {enabled && room.paused
          ? "Game paused. Narration will restart with the current board on resume."
          : status}
      </p>
      {!layered && (
        <p className="feud-audio-note">
          Narration-only audio in this browser. Use Chrome or Edge on the TV for
          music and board effects.
        </p>
      )}
      {voiceError && (
        <p className="feud-audio-error" role="alert">
          {voiceError}
        </p>
      )}
      {soundError && (
        <p className="feud-audio-error" role="alert">
          {soundError}
        </p>
      )}
      <audio ref={voice} hidden preload="none" aria-hidden="true" />
    </aside>
  );
}

export default FeudSoundscape;
