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

function Arrangement({
  words,
  send,
}: {
  words: string[];
  send: GameComponentProps["send"];
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [groups, setGroups] = useState<string[][]>([]);
  const assigned = new Set(groups.flat());
  return (
    <div className="connection-builder">
      <div className="word-grid">
        {words.map((word) => (
          <button
            key={word}
            className={`word-tile${selected.includes(word) ? " selected" : ""}`}
            aria-pressed={selected.includes(word)}
            disabled={assigned.has(word)}
            onClick={() =>
              setSelected((current) =>
                current.includes(word)
                  ? current.filter((item) => item !== word)
                  : current.length < 4
                    ? [...current, word]
                    : current,
              )
            }
          >
            {word}
          </button>
        ))}
      </div>
      <div className="button-row">
        <button
          className="button"
          disabled={selected.length !== 4}
          onClick={() => send("check", { words: selected })}
        >
          Check these four
        </button>
        <button
          className="button"
          disabled={selected.length !== 4}
          onClick={() => {
            setGroups((current) => [...current, selected]);
            setSelected([]);
          }}
        >
          Save group
        </button>
        <button
          className="button"
          disabled={!selected.length}
          onClick={() => setSelected([])}
        >
          Clear selection
        </button>
      </div>
      <ol>
        {groups.map((group, index) => (
          <li key={index}>
            {group.join(" · ")}{" "}
            <button
              className="button"
              onClick={() => {
                setGroups((current) => current.filter((_, i) => i !== index));
                setSelected([]);
              }}
            >
              Undo group {index + 1}
            </button>
          </li>
        ))}
      </ol>
      <button
        className="button primary"
        disabled={groups.length !== 4}
        onClick={() => send("submit", { groups })}
      >
        Lock all four groups
      </button>
      <p className="muted">
        Checking does not lock your answer. Save four groups, then lock the
        whole arrangement.
      </p>
    </div>
  );
}

export default function View({ room, send }: GameComponentProps) {
  const [team, setTeam] = useTeam(room);
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const words = getArray(data, "words").filter(
    (value): value is string => typeof value === "string",
  );
  const hints = getArray(data, "hints");
  const selectedTeam =
    room.role === "host"
      ? team
      : (room.players.find((player) => player.id === room.selfId)?.team ?? 0);
  const reveal = game.phase === "reveal" || game.phase === "results";
  const submitted = getArray(data, "submitted");
  const awarded = getObject(data, "awarded");
  const feedback =
    room.role === "host"
      ? getString(getObject(data, "feedbackByTeam"), String(selectedTeam))
      : getString(data, "feedback");
  return (
    <Panel
      title="Word Connections"
      subtitle={`Round ${game.round} of ${game.rounds}`}
    >
      {game.phase === "briefing" ? (
        <Waiting>
          Sixteen words, four connections. Arrange four groups of four. Friendly
          checks and shared hints are available; one point per correct locked
          group. Paper works too: the host enters each team’s arrangement.
        </Waiting>
      ) : (
        <>
          <p className="muted">
            Every word belongs to exactly one group. Look for a specific shared
            thread.
          </p>
          <div className="team-progress">
            {room.teams.map((name, index) => (
              <p key={name}>
                {name}: {submitted[index] ? "Arrangement locked" : "Sorting"}
              </p>
            ))}
          </div>
          {!reveal && (room.role === "display" || game.phase !== "playing") && (
            <div className="word-grid">
              {words.map((word) => (
                <div className="word-tile" key={word}>
                  {word}
                </div>
              ))}
            </div>
          )}
          {game.phase === "playing" && room.role !== "display" && (
            <>
              <TeamSelector room={room} value={team} onChange={setTeam} />
              {submitted[selectedTeam] ? (
                <Waiting>Your arrangement is private until reveal.</Waiting>
              ) : (
                <Arrangement
                  key={`${game.round}:${selectedTeam}`}
                  words={words}
                  send={(type, payload) =>
                    send(type, { ...payload, team: selectedTeam })
                  }
                />
              )}
              {feedback && <p role="status">{feedback}</p>}
            </>
          )}
          {hints.length > 0 && (
            <aside>
              <h3>Hints on the table</h3>
              <ol>
                {hints.map((hint, index) => (
                  <li key={index}>{String(hint)}</li>
                ))}
              </ol>
            </aside>
          )}
          {room.role === "host" && game.phase === "playing" && (
            <button
              className="button"
              disabled={hints.length >= 4}
              onClick={() => send("hint")}
            >
              Share a hint
            </button>
          )}
          {game.phase === "locked" && (
            <Waiting>
              Both arrangements are safely locked. Ready for the connections?
            </Waiting>
          )}
          {reveal && (
            <>
              <div className="connection-solutions">
                {getArray(data, "groups").map((value: Json, index) => {
                  const group =
                    value && typeof value === "object" && !Array.isArray(value)
                      ? value
                      : {};
                  return (
                    <section className="connection-group" key={index}>
                      <h3>{getString(group, "label")}</h3>
                      <p>{getArray(group, "words").join(" · ")}</p>
                    </section>
                  );
                })}
              </div>
              {room.teams.map((name, index) => (
                <p key={name}>
                  <strong>{name}</strong>: {String(awarded[String(index)] ?? 0)}{" "}
                  / 4 connections
                </p>
              ))}
              {Object.entries(getObject(data, "submissions")).map(
                ([teamId, groups]) => (
                  <details key={teamId}>
                    <summary>
                      {room.teams[Number(teamId)]}’s arrangement
                    </summary>
                    {Array.isArray(groups) &&
                      groups.map((group, index) => (
                        <p key={index}>
                          {Array.isArray(group) ? group.join(" · ") : ""}
                        </p>
                      ))}
                  </details>
                ),
              )}
            </>
          )}
        </>
      )}
      <ScoreList room={room} />
      <HostBar room={room} send={send} />
    </Panel>
  );
}
