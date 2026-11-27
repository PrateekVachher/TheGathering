import { useState } from "react";
import type { GameComponentProps } from "../../shared/types";
import {
  getArray,
  getNumber,
  Panel,
  HostBar,
  Waiting,
} from "../../client/game-ui";
export default function Predict({ room, send }: GameComponentProps) {
  const [choice, setChoice] = useState<number | null>(null),
    [prediction, setPrediction] = useState<number | null>(null);
  const game = room.game!;
  const data = game.data,
    choices = getArray(data, "choices").map(String),
    revealed = ["reveal", "results"].includes(game.phase);
  return (
    <Panel
      title="A room divided. A prediction made."
      subtitle="Choose your favorite. Then predict everyone else."
    >
      {revealed ? (
        <div className="poll-results">
          {choices.map((label, i) => (
            <div className="poll-row" key={label}>
              <span>{label}</span>
              <div className="poll-track">
                <div
                  style={{
                    width: `${(Number(getArray(data, "tally")[i]) / (getArray(data, "tally").reduce<number>((a, v) => a + Number(v), 0) || 1)) * 100}%`,
                  }}
                />
              </div>
              <strong>{String(getArray(data, "tally")[i] ?? 0)}</strong>
            </div>
          ))}
          <p>
            {data.majority === null
              ? "A perfect split. No points this round."
              : `${choices[getNumber(data, "majority")]} wins the room.`}
          </p>
        </div>
      ) : game.phase === "playing" && room.selfId && !data.submitted ? (
        <div className="prediction-form">
          <h3>Your choice</h3>
          <div className="choices">
            {choices.map((v, i) => (
              <button
                className={`choice ${choice === i ? "selected" : ""}`}
                key={v}
                onClick={() => setChoice(i)}
              >
                {v}
              </button>
            ))}
          </div>
          <h3>The room’s majority will choose…</h3>
          <div className="choices">
            {choices.map((v, i) => (
              <button
                className={`choice ${prediction === i ? "selected" : ""}`}
                key={v}
                onClick={() => setPrediction(i)}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            className="button primary"
            disabled={choice === null || prediction === null}
            onClick={() => {
              send("submit", { choice, prediction });
              setChoice(null);
              setPrediction(null);
            }}
          >
            Lock my prediction
          </button>
        </div>
      ) : (
        <Waiting>
          {String(data.count ?? 0)} votes locked. Everyone makes their choice
          privately.
        </Waiting>
      )}
      <HostBar room={room} send={send} />
    </Panel>
  );
}
