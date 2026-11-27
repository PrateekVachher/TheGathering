import type { GameComponentProps } from "../../shared/types";
import {
  AnswerForm,
  getArray,
  getObject,
  getString,
  HostBar,
  Panel,
  ScoreList,
  Waiting,
} from "../../client/game-ui";
import { useTeam } from "./useTeam";

export function TeamSelector({
  room,
  value,
  onChange,
  label = "Recording for team",
  hint = "Host-assisted entry is trust-based. Keep the other team's answer private.",
}: {
  room: GameComponentProps["room"];
  value: number;
  onChange: (team: number) => void;
  label?: string;
  hint?: string;
}) {
  if (room.role !== "host") return null;
  return (
    <label className="team-selector">
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {room.teams.map((name, team) => (
          <option value={team} key={team}>
            {name}
          </option>
        ))}
      </select>
      <small>{hint}</small>
    </label>
  );
}

export default function TeamQuizView({
  room,
  send,
  children,
  title,
  answerLabel = "Team answer",
  spoken = false,
}: GameComponentProps & {
  children?: React.ReactNode;
  title: string;
  answerLabel?: string;
  spoken?: boolean;
}) {
  const [team, setTeam] = useTeam(room);
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const finished = game.phase === "reveal" || game.phase === "results";
  const submitted = getArray(data, "submitted");
  const ownTeam =
    room.players.find((player) => player.id === room.selfId)?.team ?? 0;
  const selectedTeam = room.role === "host" ? team : ownTeam;
  const locked = Boolean(submitted[selectedTeam]);
  const submissions = getObject(data, "submissions");
  const awarded = getObject(data, "awarded");
  const accepted = getObject(data, "accepted");
  const scribes = getArray(data, "scribes");
  return (
    <Panel title={title} subtitle={`Round ${game.round} of ${game.rounds}`}>
      {game.phase === "briefing" ? (
        <Waiting>
          Huddle with your team. Rotate your scribe each round; the host can
          record paper or spoken answers without guest phones.
        </Waiting>
      ) : (
        <>
          {children}
          {getString(data, "prompt") && (
            <h3 className="quiz-prompt">{getString(data, "prompt")}</h3>
          )}
          {Boolean(data.exhausted) && (
            <p role="status">
              You’ve played every prepared prompt. A fresh shuffle has begun.
            </p>
          )}
          <div className="team-progress">
            {room.teams.map((name, index) => (
              <p key={name}>
                <strong>{name}</strong> ·{" "}
                {submitted[index] ? "Locked" : "Discussing"}
                <small>
                  {" "}
                  Scribe: {String(scribes[index] ?? "Rotate a teammate")}
                </small>
              </p>
            ))}
          </div>
          {game.phase === "playing" && room.role !== "display" && (
            <>
              <TeamSelector room={room} value={team} onChange={setTeam} />
              {locked ? (
                <Waiting>
                  Your team’s answer is locked. The other team’s answer stays
                  private.
                </Waiting>
              ) : (
                <>
                  <AnswerForm
                    key={`${game.round}:${selectedTeam}`}
                    label={answerLabel}
                    onSubmit={(answer) =>
                      send("submit", { answer, team: selectedTeam })
                    }
                  />
                  {spoken && room.role === "host" && (
                    <fieldset>
                      <legend>
                        Spoken spelling — moderator listens to letters
                      </legend>
                      <p>
                        A non-playing moderator may mark the spelling without
                        revealing the word. Do not mark an answer simply because
                        the audio failed.
                      </p>
                      <button
                        className="button"
                        onClick={() => send("spoken", { team, correct: true })}
                      >
                        Spoken: correct
                      </button>
                      <button
                        className="button"
                        onClick={() => send("spoken", { team, correct: false })}
                      >
                        Spoken: not correct
                      </button>
                    </fieldset>
                  )}
                </>
              )}
              {room.role !== "host" && getString(data, "ownAnswer") && (
                <p>Your team locked: {getString(data, "ownAnswer")}</p>
              )}
            </>
          )}
          {game.phase === "locked" && (
            <Waiting>
              All answers are locked. The host can review alternatives, then
              reveal together.
            </Waiting>
          )}
          {finished && (
            <div className="answer-reveal">
              <p>The answer</p>
              <h3>{getString(data, "answer")}</h3>
              {room.teams.map((name, index) => (
                <p key={name}>
                  <strong>{name}</strong>:{" "}
                  {getString(submissions, String(index), "No answer")} ·{" "}
                  {String(awarded[String(index)] ?? 0)} point
                </p>
              ))}
            </div>
          )}
          {room.role === "host" &&
            (game.phase === "locked" || game.phase === "reveal") && (
              <fieldset>
                <legend>Fair alternative review</legend>
                <p>
                  Accept equivalent wording, not a new guess. The key stays
                  hidden until reveal.
                </p>
                {room.teams.map((name, index) => (
                  <div key={name}>
                    <p>
                      {name}:{" "}
                      {getString(submissions, String(index), "No answer")}
                      {typeof accepted[String(index)] === "boolean"
                        ? ` · ${accepted[String(index)] ? "Accepted" : "Not accepted"}`
                        : ""}
                    </p>
                    <button
                      className="button"
                      disabled={!submissions[String(index)]}
                      onClick={() =>
                        send("accept", { team: index, correct: true })
                      }
                    >
                      Accept {name}
                    </button>
                    <button
                      className="button"
                      disabled={!submissions[String(index)]}
                      onClick={() =>
                        send("accept", { team: index, correct: false })
                      }
                    >
                      Do not accept
                    </button>
                  </div>
                ))}
              </fieldset>
            )}
        </>
      )}
      <ScoreList room={room} />
      <HostBar room={room} send={send} />
    </Panel>
  );
}
