import type { Data, GameComponentProps } from "../../shared/types";
import {
  getArray,
  getNumber,
  getString,
  HostBar,
  Panel,
  ScoreList,
} from "../../client/game-ui";

function object(value: unknown): Data {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Data)
    : {};
}

export default function CluesView({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const team = getNumber(data, "team");
  const word = getString(data, "word");
  const revealed = game.phase === "reveal" || game.phase === "results";
  return (
    <div className="clues-game">
      <Panel
        title={game.phase === "results" ? "Clues well given" : "Couch Clues"}
        subtitle={`Round ${game.round} of ${game.rounds} · ${room.teams[team]}`}
      >
        <p className="eyebrow">In the guessing seat</p>
        <h2>{getString(data, "guesserName")}</h2>
        {game.phase === "briefing" && (
          <>
            <p>
              Sit with your back to the TV. Your team gives spoken clues without
              saying the word, any part of it, or a translation.
            </p>
            <p>
              No phones needed. Correct earns one point and deals a new word;
              Pass deals a new word without a penalty. Teams and guessers rotate
              each round.
            </p>
            <p className="eyebrow">
              Pick your team's comfort zone · mixed by default
            </p>
            <div className="choices" aria-label="Clue categories">
              {getArray(data, "categoryOptions").map((value) => {
                const option = object(value);
                const id = getString(option, "id");
                return (
                  <button
                    className="button"
                    key={id}
                    disabled={room.role !== "host"}
                    aria-pressed={
                      getString(data, "selectedCategory", "mixed") === id
                    }
                    onClick={() => send("category", { category: id })}
                  >
                    {getString(option, "label")}
                  </button>
                );
              })}
            </div>
          </>
        )}
        {data.isGuesser === true && !revealed && (
          <div className="private-prompt">
            <h3>Eyes on your team, not the TV.</h3>
            <p>
              Your private controls deliberately do not contain the word. The TV
              behind you does.
            </p>
          </div>
        )}
        {word && (
          <div
            className="clue-word"
            style={{
              textAlign: "center",
              padding: "clamp(24px, 6vw, 72px) 12px",
            }}
          >
            <p className="eyebrow">
              {getString(data, "category")} · give clues, not the answer
            </p>
            <strong
              style={{
                display: "block",
                fontSize: "clamp(2.5rem, 8vw, 7rem)",
                lineHeight: 1.15,
                overflowWrap: "anywhere",
              }}
            >
              {word}
            </strong>
          </div>
        )}
        <div className="score-list">
          <div>
            <span>Correct this turn</span>
            <strong>{getNumber(data, "correct")}</strong>
          </div>
          <div>
            <span>Passed · no penalty</span>
            <strong>{getNumber(data, "passed")}</strong>
          </div>
        </div>
        {room.role === "host" && game.phase === "playing" && (
          <div className="host-bar">
            <button
              className="button primary"
              onClick={() =>
                send("correct", { promptId: getString(data, "promptId") })
              }
            >
              Correct · +1
            </button>
            <button
              className="button"
              onClick={() =>
                send("pass", { promptId: getString(data, "promptId") })
              }
            >
              Pass · no penalty
            </button>
          </div>
        )}
        {game.phase === "locked" && (
          <p role="status">
            {data.exhausted
              ? "This deck is out of unused words! Reveal to finish."
              : "Time. Finish that thought, then reveal the turn."}
          </p>
        )}
        {revealed && (
          <>
            <div className="clue-history">
              {getArray(data, "history").map((entry, index) => {
                const item = object(entry);
                return (
                  <p key={index}>
                    <span aria-hidden="true">
                      {item.outcome === "correct" ? "✓" : "↷"}
                    </span>{" "}
                    {getString(item, "word")}{" "}
                    <small>
                      {item.outcome === "correct" ? "Correct" : "Passed"}
                    </small>
                  </p>
                );
              })}
            </div>
            <ScoreList room={room} />
          </>
        )}
        <HostBar room={room} send={send} />
      </Panel>
    </div>
  );
}
