import { useState } from "react";
import type { GameComponentProps, Json } from "../../shared/types";
import {
  getArray,
  getObject,
  getString,
  HostBar,
  Panel,
  ScoreList,
  Waiting,
} from "../../client/game-ui";
import { TeamSelector } from "../trivia/TeamQuizView";
import { useTeam } from "../trivia/useTeam";

function Sheet({
  categories,
  letter,
  send,
}: {
  categories: Json[];
  letter: string;
  send: (answers: string[]) => void;
}) {
  const [answers, setAnswers] = useState<string[]>(categories.map(() => ""));
  return (
    <form
      className="category-sheet answer-form"
      onSubmit={(event) => {
        event.preventDefault();
        send(answers);
      }}
    >
      {categories.map((category, index) => (
        <label key={index}>
          {String(category)}
          <input
            maxLength={80}
            value={answers[index] ?? ""}
            placeholder={`Starts with ${letter}`}
            onChange={(event) =>
              setAnswers((current) =>
                current.map((value, i) =>
                  i === index ? event.target.value : value,
                ),
              )
            }
          />
        </label>
      ))}
      <p className="muted">
        Blanks are allowed. Do not reuse an answer; do not add an article just
        to change its first letter.
      </p>
      <button className="button primary">Lock team sheet</button>
    </form>
  );
}

export default function View({ room, send }: GameComponentProps) {
  const [team, setTeam] = useTeam(room);
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const categories = getArray(data, "categories");
  const sheets = getObject(data, "sheets");
  const points = getObject(data, "points");
  const validity = getObject(data, "validity");
  const semantic = getObject(data, "semanticDuplicates");
  const selected =
    room.role === "host"
      ? team
      : (room.players.find((player) => player.id === room.selfId)?.team ?? 0);
  const submitted = getArray(data, "submitted");
  const reveal = game.phase === "reveal" || game.phase === "results";
  const judging = (room.role === "host" && game.phase === "locked") || reveal;
  return (
    <Panel
      title="Category Clash"
      subtitle={`Round ${game.round} of ${game.rounds}`}
    >
      {game.phase === "briefing" ? (
        <Waiting>
          Find one answer per category beginning with the shared letter. Use
          paper or a team scribe. Unique valid answers earn one point.
        </Waiting>
      ) : (
        <>
          <div
            className="category-letter"
            aria-label={`This round’s letter is ${getString(data, "letter")}`}
          >
            {getString(data, "letter")}
          </div>
          <p className="muted">
            Same answer as the other team in a category? Zero for both. Repeated
            answers within your sheet also score zero. Host checks validity
            after lock.
          </p>
          <div className="team-progress">
            {room.teams.map((name, index) => (
              <p key={name}>
                {name}: {submitted[index] ? "Sheet locked" : "Writing"}
              </p>
            ))}
          </div>
          {game.phase === "playing" && room.role !== "display" && (
            <>
              <TeamSelector room={room} value={team} onChange={setTeam} />
              {submitted[selected] ? (
                <Waiting>Your sheet is locked and private.</Waiting>
              ) : (
                <Sheet
                  key={`${game.round}:${selected}`}
                  categories={categories}
                  letter={getString(data, "letter")}
                  send={(answers) =>
                    send("submit", { team: selected, answers })
                  }
                />
              )}
            </>
          )}
          {!judging && room.role === "display" && (
            <ol className="category-list">
              {categories.map((category, index) => (
                <li key={index}>{String(category)}</li>
              ))}
            </ol>
          )}
          {game.phase === "locked" && !judging && (
            <Waiting>
              The host is reviewing the locked sheets. Answers appear together
              at reveal.
            </Waiting>
          )}
          {judging && (
            <div className="category-comparison">
              {categories.map((category, index) => (
                <section key={index}>
                  <h3>{String(category)}</h3>
                  {room.teams.map((name, value) => {
                    const sheet = getArray(sheets, String(value));
                    const teamPoints = getArray(points, String(value));
                    const valid = getObject(validity, String(value))[
                      String(index)
                    ];
                    return (
                      <div key={name}>
                        <p>
                          <strong>{name}</strong>: {String(sheet[index] || "—")}
                          {reveal
                            ? ` · ${String(teamPoints[index] ?? 0)} point`
                            : ""}
                          {typeof valid === "boolean"
                            ? ` · ${valid ? "valid" : "invalid"}`
                            : ""}
                        </p>
                        {room.role === "host" && (
                          <>
                            <button
                              className="button"
                              disabled={!sheets[String(value)]}
                              onClick={() =>
                                send("judge", {
                                  team: value,
                                  index,
                                  valid: true,
                                })
                              }
                            >
                              Valid
                            </button>
                            <button
                              className="button"
                              disabled={!sheets[String(value)]}
                              onClick={() =>
                                send("judge", {
                                  team: value,
                                  index,
                                  valid: false,
                                })
                              }
                            >
                              Invalid
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                  {room.role === "host" && (
                    <button
                      className="button"
                      aria-pressed={Boolean(semantic[String(index)])}
                      onClick={() =>
                        send("duplicate", {
                          index,
                          duplicate: !semantic[String(index)],
                        })
                      }
                    >
                      {semantic[String(index)]
                        ? "Undo semantic duplicate"
                        : "Mark equivalent / semantic duplicate"}
                    </button>
                  )}
                </section>
              ))}
            </div>
          )}
          {Boolean(data.exhausted) && (
            <p>All prepared letters have been used; a new shuffle has begun.</p>
          )}
        </>
      )}
      <ScoreList room={room} />
      <HostBar room={room} send={send} />
    </Panel>
  );
}
