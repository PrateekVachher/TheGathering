import type { GameComponentProps } from "../../shared/types";
import {
  getArray,
  getNumber,
  getString,
  HostBar,
  ScoreList,
} from "../../client/game-ui";
import { buzzerCategories } from "./model";
import "./buzzer.css";

export default function Buzzer({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const d = game.data;
  const host = room.role === "host";
  const briefing = game.phase === "briefing";
  const revealed = game.phase === "reveal" || game.phase === "results";
  const team = getNumber(d, "buzzTeam", -1);
  const own = room.players.find((p) => p.id === room.selfId);
  const blocked = own && getArray(d, "blockedTeams").includes(own.team);
  const answer = getString(d, "answer");
  const questionId = getString(d, "questionId");
  const category = buzzerCategories.find(
    (c) => c.id === getString(d, "category"),
  );
  const question = (
    <div
      className={`buzz-question ${d.hasPhoto === true ? "buzz-picture-question" : ""}`}
    >
      <div className="buzz-question-copy">
        <p className="eyebrow">
          QUESTION {game.round} / {game.rounds} &middot; {category?.label}
        </p>
        <h3>{getString(d, "prompt")}</h3>
        {d.exhausted === true && (
          <p className="muted">
            You have played this deck. Fresh shuffle, familiar questions.
          </p>
        )}
      </div>
      {d.hasPhoto === true && (
        <figure>
          <img
            src={`/api/rooms/${encodeURIComponent(room.code)}/buzzer-photo?question=${encodeURIComponent(questionId)}`}
            alt={revealed ? answer : "Mystery famous face"}
          />
          <figcaption>
            <a href="/credits" target="_blank" rel="noreferrer">
              Photo credits
            </a>
          </figcaption>
        </figure>
      )}
    </div>
  );
  function judge(correct: boolean) {
    send("judge", {
      questionId,
      playerId: getString(d, "buzzPlayerId"),
      correct,
    });
  }
  return (
    <section
      className="buzz-game"
      aria-label="Buzz Battle"
      data-phase={game.phase}
    >
      <header className="buzz-heading">
        <div>
          <p className="eyebrow">FAST HANDS. BIG CLAIMS.</p>
          <h2>
            Buzz <em>Battle</em>
          </h2>
        </div>
        <ScoreList room={room} />
        <div className="buzz-stakes">
          <strong>+100</strong> nail it <span>/</span> <strong>-50</strong> miss
          it
        </div>
      </header>
      {briefing ? (
        <div className="buzz-intro">
          <h3>One question. Every thumb for the team.</h3>
          <p>
            Every teammate can use a phone. The first buzz received by the
            server wins the floor for that team. Say your answer aloud; the host
            judges it.
          </p>
          <p>
            Correct: +100. Wrong: -50, and only the other team can buzz again.
            Scores can go below zero. Your question timer stops when someone
            buzzes.
          </p>
          <div className="buzz-categories" aria-label="Buzzer categories">
            {buzzerCategories.map((c) => (
              <button
                key={c.id}
                aria-pressed={getString(d, "selectedCategory") === c.id}
                disabled={!host}
                onClick={() => send("category", { category: c.id })}
              >
                <strong>{c.label}</strong>
                <span>{c.description}</span>
              </button>
            ))}
          </div>
          <div className="buzz-ready">
            {room.teams.map((name, i) => (
              <span key={i}>
                {name}:{" "}
                <strong>
                  {String(getArray(d, "ready")[i] ?? 0)} buzzers ready
                </strong>
              </span>
            ))}
          </div>
          <p className="muted">
            {getNumber(d, "remaining")} unseen questions in this mix.{" "}
            {getNumber(d, "remaining") === 0 &&
              "The deck will reshuffle when you start."}{" "}
            Connect at least one phone per team. Up to 12 people, with any
            number on each team's buzzers.
          </p>
          {host && (
            <p className="muted">
              You moderate. A private answer key is available after the question
              opens. Keep this screen separate from the TV.
            </p>
          )}
          <HostBar room={room} send={send} />
        </div>
      ) : (
        <>
          {room.role !== "player" && question}
          <div
            className={`buzz-status ${team >= 0 && !revealed ? "buzz-status-locked" : ""}`}
            role="status"
            aria-live="polite"
          >
            {revealed ? (
              <>
                <span className="eyebrow">THE ANSWER</span>
                <strong>{answer}</strong>
                <p>
                  {getNumber(d, "lastTeam", -1) >= 0
                    ? `${room.teams[getNumber(d, "lastTeam")]} ${d.lastCorrect === true ? "nailed it. +100!" : "missed. -50."}`
                    : "No points awarded."}
                </p>
                {getString(d, "credit") && (
                  <small>{getString(d, "credit")}</small>
                )}
              </>
            ) : team >= 0 ? (
              <>
                <span className="eyebrow">BUZZERS LOCKED</span>
                <strong>{room.teams[team]}, you're up!</strong>
                <p>
                  {getString(d, "buzzPlayerName")} got there first. Give one
                  spoken answer; the host will judge.
                </p>
              </>
            ) : (
              <>
                <span className="eyebrow">
                  {getArray(d, "blockedTeams").length
                    ? "THE REBOUND IS OPEN"
                    : "BUZZERS ARE LIVE"}
                </span>
                <strong>
                  {getArray(d, "blockedTeams").length
                    ? "New team. Fresh chance."
                    : "Know it? Hit it."}
                </strong>
                <p>
                  {getArray(d, "blockedTeams").length
                    ? `${room.teams[getNumber(d, "lastTeam")]} lost 50. Only the other team can buzz.`
                    : "First received buzz gets the floor. No shouting before your team locks in."}
                </p>
              </>
            )}
          </div>
          {!revealed &&
            room.role !== "display" &&
            (own ? (
              <div className="buzz-phone">
                <button
                  className="buzz-button"
                  aria-label={`Buzz for ${room.teams[own.team]}`}
                  disabled={d.canBuzz !== true || room.paused}
                  onClick={() => send("buzz", { questionId })}
                >
                  <span>
                    {room.paused
                      ? "PAUSED"
                      : blocked
                        ? "SIT TIGHT"
                        : team >= 0
                          ? "LOCKED"
                          : "BUZZ!"}
                  </span>
                  <small>{room.teams[own.team]}</small>
                </button>
                <p>
                  {blocked
                    ? "Your team has already had its chance. Cheer on the rebound."
                    : team >= 0
                      ? "Hands off. The answering team has the floor."
                      : "Any teammate can buzz. One answer for the whole team."}
                </p>
              </div>
            ) : (
              host && (
                <p className="muted">
                  Moderator view. Your players' phones have the buzzers.
                </p>
              )
            ))}
          {room.role === "player" && (
            <details className="buzz-controller-question">
              <summary>See the question on this phone</summary>
              {question}
            </details>
          )}
          {host && !revealed && (
            <div className="buzz-host" aria-label="Buzzer host controls">
              <details className="buzz-answer-key">
                <summary>Private host answer key (spoilers)</summary>
                <strong>{answer}</strong>
                {getArray(d, "aliases").length > 0 && (
                  <p>Also accept: {getArray(d, "aliases").join(", ")}</p>
                )}
                <p>
                  Use your judgment for equivalent wording and reasonable
                  variants.
                </p>
              </details>
              {team >= 0 && (
                <div className="buzz-judging">
                  <button
                    className="button primary"
                    onClick={() => judge(true)}
                  >
                    Correct answer (+100)
                  </button>
                  <button className="button" onClick={() => judge(false)}>
                    Wrong answer (-50)
                  </button>
                </div>
              )}
              <button className="text-link" onClick={() => send("reveal")}>
                Skip / reveal answer
              </button>
            </div>
          )}
          {revealed && <HostBar room={room} send={send} />}
        </>
      )}
    </section>
  );
}
