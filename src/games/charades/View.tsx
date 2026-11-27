import type { Data, GameComponentProps } from "../../shared/types";
import {
  getArray,
  getNumber,
  getString,
  HostBar,
  Panel,
  ScoreList,
  Waiting,
} from "../../client/game-ui";

function object(value: unknown): Data {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Data)
    : {};
}

export default function CharadesView({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const host = room.role === "host";
  const active = game.phase === "playing";
  const revealed = game.phase === "reveal" || game.phase === "results";
  const prompt = getString(data, "prompt");
  const team = getNumber(data, "team");
  return (
    <div className="charades-game">
      <Panel
        title={
          game.phase === "results"
            ? "Take a well-earned bow"
            : "Spotlight Charades"
        }
        subtitle={`Round ${game.round} of ${game.rounds} · ${room.teams[team]}`}
      >
        <p className="eyebrow">Our leading performer</p>
        <h2>{getString(data, "actorName")}</h2>
        {game.phase === "briefing" && (
          <>
            <p>
              Act without speaking, mouthing words, or spelling letters in the
              air. Your team guesses aloud. Each correct prompt earns one point;
              passes have no penalty.
            </p>
            <p>
              Actor: use your phone, or privately borrow the host laptop. Keep
              the TV on its separate display; never mirror the host console.
              Teams and actors rotate between rounds.
            </p>
            <p className="eyebrow">
              Choose your kind of drama · mixed by default
            </p>
            <div className="choices" aria-label="Acting categories">
              {getArray(data, "categoryOptions").map((value) => {
                const option = object(value);
                const id = getString(option, "id");
                return (
                  <button
                    className="button"
                    key={id}
                    disabled={!host}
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
        {prompt && !revealed && (
          <div className="private-prompt">
            <p className="eyebrow">Actor only · keep this screen private</p>
            <h2>{prompt}</h2>
            <p>No words. All the drama.</p>
          </div>
        )}
        {!prompt && !revealed && game.phase !== "briefing" && (
          <Waiting>
            Watch {getString(data, "actorName")} and guess aloud. The acting
            prompt is private.
          </Waiting>
        )}
        {host && (active || game.phase === "locked") && (
          <div className="actor-laptop-controls">
            <p>
              Phone-free handoff: turn the laptop away from the room and give it
              to the actor before revealing. Hide it before returning the
              laptop.
            </p>
            <button
              className="button"
              aria-pressed={data.laptopVisible === true}
              onClick={() =>
                send("laptop-reveal", { visible: data.laptopVisible !== true })
              }
            >
              {data.laptopVisible
                ? "Hide actor-only laptop prompt"
                : "Reveal on laptop for actor only"}
            </button>
          </div>
        )}
        <div className="score-list">
          <div>
            <span>Solved this turn</span>
            <strong>{getNumber(data, "correct")}</strong>
          </div>
          <div>
            <span>Passed · no penalty</span>
            <strong>{getNumber(data, "passed")}</strong>
          </div>
        </div>
        {host && active && (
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
              Pass
            </button>
          </div>
        )}
        {game.phase === "locked" && (
          <p role="status">
            {data.exhausted
              ? "This deck is out of unused prompts. Reveal to finish."
              : "And… scene! The turn is locked."}
          </p>
        )}
        {revealed && (
          <>
            <p className="eyebrow">Final prompt</p>
            <h2>{prompt}</h2>
            <div className="charades-history">
              {getArray(data, "history").map((value, index) => {
                const item = object(value);
                return (
                  <p key={index}>
                    {item.outcome === "correct" ? "✓" : "↷"}{" "}
                    {getString(item, "prompt")}{" "}
                    <small>{getString(item, "outcome")}</small>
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
