import { useEffect, useRef, useState } from "react";
import type { GameComponentProps } from "../../shared/types";
import { getString } from "../../client/game-ui";
import TeamQuizView from "../trivia/TeamQuizView";

export default function View(props: GameComponentProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const [voice, setVoice] = useState<"packaged" | "azure">("packaged");
  const [failedUrl, setFailedUrl] = useState("");
  const data = props.room.game?.data ?? {};
  const packagedUrl = getString(data, "audioUrl");
  const azureUrl = `/api/rooms/${encodeURIComponent(props.room.code)}/speech?prompt=${encodeURIComponent(getString(data, "itemId"))}&round=${props.room.game?.round ?? 1}`;
  const url = voice === "azure" ? azureUrl : packagedUrl;
  const failed = failedUrl === url;
  const briefing = props.room.game?.phase === "briefing";
  const changeVoice = (next: "packaged" | "azure") => {
    audio.current?.pause();
    setFailedUrl("");
    setVoice(next);
  };
  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, [url, briefing]);
  const play = async () => {
    const element = audio.current;
    if (!element) return;
    try {
      element.currentTime = 0;
      await element.play();
      if (audio.current === element) setFailedUrl("");
    } catch {
      if (audio.current === element) setFailedUrl(url);
    }
  };
  return (
    <TeamQuizView
      {...props}
      title="Spelling Showdown"
      answerLabel="Spell the word"
      spoken
    >
      <div className="spelling-stage">
        <p className="eyebrow">{getString(data, "difficulty")}</p>
        <label>
          Pronunciation voice
          <select
            value={voice}
            onChange={(event) =>
              changeVoice(event.target.value === "azure" ? "azure" : "packaged")
            }
          >
            <option value="packaged">Packaged voice</option>
            <option value="azure">Azure voice</option>
          </select>
        </label>
        <audio
          key={url}
          ref={audio}
          src={url}
          preload="none"
          onError={() => setFailedUrl(url)}
        />
        <button
          className="button primary audio-play"
          onClick={() => void play()}
        >
          ▶ Play / repeat word
        </button>
        <p className="muted">
          Tap to play. No autoplay, no eliminations. American and listed British
          spellings are accepted. Azure voice requires the room’s online speech
          service; voices never switch automatically.
        </p>
        {failed && (
          <div role="alert">
            <p>
              {voice === "azure"
                ? "Azure voice could not load or play. Pause the timer. Try again, or explicitly switch to Packaged voice."
                : "Packaged voice could not load or play. Pause the timer and try again."}{" "}
              You can also ask a non-playing moderator to read the word from a separately
              prepared word list. The answer will not be exposed as an audio
              fallback. If no moderator is available, reveal and score neither
              team.
            </p>
            {voice === "azure" && (
              <button
                className="button"
                onClick={() => changeVoice("packaged")}
              >
                Switch to Packaged voice
              </button>
            )}
          </div>
        )}
        <h3>Definition</h3>
        <p>{getString(data, "definition")}</p>
        <details>
          <summary>See an example sentence</summary>
          <p>{getString(data, "example")}</p>
          <small>The blank is the spoken word.</small>
        </details>
      </div>
    </TeamQuizView>
  );
}
