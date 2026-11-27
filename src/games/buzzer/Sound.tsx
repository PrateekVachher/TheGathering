import { useEffect, useRef, useState } from "react";
import type { GameComponentProps } from "../../shared/types";
import { AudioDirector } from "../../client/audio-director";
import { useAudioOwnership } from "../../client/use-audio-ownership";
import { getNumber, getString } from "../../client/game-ui";

export default function BuzzerSound({ room, send }: GameComponentProps) {
  const audio = useRef<AudioDirector | null>(null);
  const last = useRef("");
  const [error, setError] = useState("");
  const ownership = useAudioOwnership(room, send);
  const game = room.game;
  const d = game?.data ?? {};
  const effect =
    game?.phase === "locked"
      ? "steal"
      : getNumber(d, "lastTeam", -1) >= 0
        ? d.lastCorrect === true
          ? "correct"
          : "strike"
        : "";
  const beat = `${game?.instanceId}:${game?.round}:${getNumber(d, "stage")}:${effect}:${getString(d, "buzzPlayerId")}`;
  useEffect(() => {
    if (!ownership.active || room.paused || !effect || last.current === beat)
      return;
    last.current = beat;
    void audio.current
      ?.playEffects([{ effect, delaySeconds: 0, volume: 0.45 }])
      .catch((e: unknown) =>
        setError(
          e instanceof Error ? e.message : "The buzzer sound could not play.",
        ),
      );
    return () => audio.current?.stopEffects();
  }, [ownership.active, room.paused, effect, beat]);
  useEffect(
    () => () => {
      void audio.current
        ?.close()
        .catch((e: unknown) =>
          console.error("Could not close buzzer audio", e),
        );
    },
    [],
  );
  async function enable() {
    try {
      audio.current ??= new AudioDirector({
        baseUrl: "/audio/feud",
        music: [],
        effects: ["steal", "correct", "strike"],
      });
      await audio.current.enable();
      setError("");
      last.current = "";
      ownership.claim();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Buzzer sounds could not be enabled.",
      );
    }
  }
  return (
    <div className="buzz-sound-controls">
      <button
        className="button subtle"
        onClick={() => (ownership.active ? ownership.release() : void enable())}
      >
        {ownership.active
          ? "Mute buzzer sounds"
          : ownership.pending
            ? "Connecting buzzer sounds..."
            : "Enable buzzer sounds"}
      </button>
      <span className="muted">
        {ownership.elsewhere
          ? "Sound is playing on another screen."
          : "Original lock-in, correct and wrong-answer effects. One screen plays audio."}
      </span>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
