import { useEffect, useRef, useState } from "react";
import type { GameComponentProps } from "../../shared/types";
import {
  getObject,
  getString,
  HostBar,
  Panel,
  ScoreList,
} from "../../client/game-ui";
import { TeamSelector } from "../trivia/TeamQuizView";
import "./spelling.css";

export default function View(props: GameComponentProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const [voice, setVoice] = useState<"packaged" | "azure">("packaged");
  const [failedUrl, setFailedUrl] = useState("");
  const [team, setTeam] = useState(((props.room.game?.round ?? 1) - 1) % 2);
  const data = props.room.game?.data ?? {};
  const packagedUrl = getString(data, "audioUrl");
  const azureUrl = `/api/rooms/${encodeURIComponent(props.room.code)}/speech?prompt=${encodeURIComponent(getString(data, "itemId"))}&round=${props.room.game?.round ?? 1}`;
  const url = voice === "azure" ? azureUrl : packagedUrl;
  const failed = failedUrl === url;
  const briefing = props.room.game?.phase === "briefing";
  const revealed =
    props.room.game?.phase === "reveal" || props.room.game?.phase === "results";
  const word =
    getString(data, "spellingWord") ||
    (revealed ? getString(data, "answer") : "");
  const awarded = getObject(data, "awarded"),
    submissions = getObject(data, "submissions");
  const judgedTeam = Object.keys(submissions)[0];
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
    <Panel
      title="Spelling Showdown"
      subtitle={`Round ${props.room.game?.round ?? 1} of ${props.room.game?.rounds ?? 1}`}
    >
      {word ? (
        <div className="spelling-word-board">
          <p className="eyebrow">
            {revealed ? "THE WORD" : "SPELLER: FACE AWAY FROM THE TV"}
          </p>
          <h3 className="spelling-visible-word">{word}</h3>
          <p>
            The room can see the word. The speller listens and spells it aloud;
            the host judges the letters.
          </p>
        </div>
      ) : (
        <p className="muted">
          {briefing
            ? "Choose a speller and have them face away from the TV before starting."
            : "Keep your eyes off the TV. Listen to the word and spell it aloud; no phone answer is needed."}
        </p>
      )}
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
              The host can read the word shown on the TV or host screen. Keep
              the speller facing away. Audio failure never earns a point.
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
      {props.room.role === "host" && props.room.game?.phase === "playing" && (
        <section
          className="spelling-host-controls"
          aria-label="Spelling host judging"
        >
          <TeamSelector
            room={props.room}
            value={team}
            onChange={setTeam}
            label="Spelling team"
            hint="Choose the speller's team before marking their spoken spelling."
          />
          <p>
            Recording for <strong>{props.room.teams[team]}</strong>. Correct
            earns one point; wrong earns no points. No eliminations.
          </p>
          <div className="host-bar">
            <button
              className="button primary"
              disabled={props.room.paused}
              onClick={() => props.send("spoken", { team, correct: true })}
            >
              Correct spelling (+1)
            </button>
            <button
              className="button"
              disabled={props.room.paused}
              onClick={() => props.send("spoken", { team, correct: false })}
            >
              Wrong spelling (0)
            </button>
          </div>
        </section>
      )}
      {revealed && (
        <p className="spelling-outcome" role="status">
          {judgedTeam !== undefined
            ? `${props.room.teams[Number(judgedTeam)]}: ${awarded[judgedTeam] === 1 ? "correct spelling! +1 point." : "not correct. No points."}`
            : "No spelling was judged. No points awarded."}
        </p>
      )}
      <ScoreList room={props.room} />
      <HostBar {...props} />
    </Panel>
  );
}
