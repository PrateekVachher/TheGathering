import type { Data, GameComponentProps } from "../../shared/types";
import {
  AnswerForm,
  getArray,
  getNumber,
  getString,
  HostBar,
  Panel,
  ScoreList,
} from "../../client/game-ui";
import Canvas from "./Canvas";
import { readStrokes } from "./ink";
import "./drawing.css";

function object(value: unknown): Data {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Data)
    : {};
}

export default function DrawingView({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const host = room.role === "host";
  const paper = data.mode === "paper";
  const active = game.phase === "playing";
  const revealed = game.phase === "reveal" || game.phase === "results";
  const prompt = getString(data, "prompt");
  const isDrawer = data.isDrawer === true;
  const team = getNumber(data, "team", -1);
  const drawers = getArray(data, "drawers").map(object);
  const tv = room.role === "display";
  const showCanvases = revealed || (tv && !paper && game.phase !== "briefing");

  return (
    <div className="drawing-game">
      <Panel
        title={
          game.phase === "results" ? "A gallery worth keeping" : "Draw Together"
        }
        subtitle={`Round ${game.round} of ${game.rounds} · ${paper ? "Paper studio" : "Live team studios"}`}
      >
        {game.phase === "briefing" && (
          <>
            <p>
              Both drawers receive the same secret prompt. Draw without letters,
              numbers, or talking. The first correct team earns a point; calls
              within 1.5 seconds may tie.
            </p>
            <p>
              {paper
                ? "Give each drawer paper and a pen. Pass the laptop privately to each drawer, or use their phones. Keep drawings hidden from opponents. Teams guess aloud; the host marks Correct."
                : "One drawing device per team is enough. Both canvases appear live, side by side on the TV. Everyone else can guess aloud; no phone needed. Any teammate can take over drawing from their own connected device."}
            </p>
            {host && (
              <div className="choices">
                <button
                  className="button"
                  aria-pressed={!paper}
                  onClick={() => send("mode", { mode: "digital" })}
                >
                  Phone canvases
                </button>
                <button
                  className="button"
                  aria-pressed={paper}
                  onClick={() => send("mode", { mode: "paper" })}
                >
                  Paper & spoken guesses
                </button>
              </div>
            )}
          </>
        )}
        {!showCanvases && (
          <div className="drawing-progress choices">
            {drawers.map((drawer, index) => {
              const progress = object(getArray(data, "progress")[index]);
              return (
                <article className="drawing-seat" key={index}>
                  <p className="eyebrow">{room.teams[index]}</p>
                  <h3>{getString(drawer, "name")}</h3>
                  <p>Drawing this round</p>
                  <strong>
                    {progress.correct
                      ? "✓ Correct call!"
                      : `${getNumber(progress, "strokes")} strokes · thinking caps on`}
                  </strong>
                </article>
              );
            })}
          </div>
        )}
        {!paper &&
          data.canTakeDrawing === true &&
          !room.paused &&
          (game.phase === "briefing" || active) && (
            <div className="drawing-device-switch">
              <p>
                {team >= 0
                  ? `${room.teams[team]}: use this phone or laptop as your team's drawing device. The existing drawing stays.`
                  : ""}
              </p>
              <button
                className="button"
                onClick={() =>
                  send("take-drawing", {
                    promptId: getString(data, "promptId"),
                    drawerId: getString(drawers[team] ?? {}, "id"),
                  })
                }
              >
                Use this device to draw
              </button>
              <small>
                Only the active device can edit. Taking over reveals the secret
                prompt, so you cannot submit guesses this round.
              </small>
            </div>
          )}
        {prompt && !revealed && (
          <div className="private-prompt" role="status">
            <p className="eyebrow">Private · for the drawer’s eyes only</p>
            <h2>{prompt}</h2>
            <p>Keep this device away from guessers and the TV.</p>
          </div>
        )}
        {host && paper && !revealed && (
          <div className="paper-controls">
            <p>
              Actor-only laptop handoff: turn the laptop away, pass it to the
              drawer, then reveal. Never mirror this screen to the TV.
            </p>
            {drawers.map((drawer, index) => (
              <button
                className="button"
                key={index}
                onClick={() =>
                  send("paper-peek", {
                    team: index,
                    visible: data.peekTeam !== index,
                  })
                }
              >
                {data.peekTeam === index
                  ? "Hide private prompt"
                  : `Privately show ${getString(drawer, "name")}`}
              </button>
            ))}
            <button
              className="button"
              aria-pressed={data.facilitator === true}
              onClick={() =>
                send("facilitator", { enabled: data.facilitator !== true })
              }
            >
              {data.facilitator
                ? "Leave facilitator mode"
                : "Opt in as non-guessing facilitator (see prompt)"}
            </button>
          </div>
        )}
        {!paper && !revealed && team >= 0 && (
          <Panel
            title={
              isDrawer
                ? "Your drawing desk"
                : `${room.teams[team]} · live canvas`
            }
          >
            <Canvas
              strokes={readStrokes(data.strokes)}
              readOnly={!isDrawer || !active || room.paused}
              onStroke={(stroke) => send("stroke", { stroke })}
              onClear={() => send("clear")}
              onUndo={() => send("undo")}
            />
            {!isDrawer && data.hasSeenPrompt !== true && (
              <AnswerForm
                onSubmit={(answer) => send("guess", { answer })}
                label="Guess your team’s drawing"
                button="Send guess"
                disabled={!active || room.paused}
              />
            )}
            {!isDrawer && data.hasSeenPrompt === true && (
              <p className="muted">
                You have seen this round's prompt. Please leave guessing to your
                teammates.
              </p>
            )}
            {!isDrawer && getString(data, "guess") && (
              <p>Your team’s latest guess: {getString(data, "guess")}</p>
            )}
          </Panel>
        )}
        {game.phase === "locked" && (
          <p role="status">
            Pencils down. The host can allow a near-simultaneous tie, then
            reveal both masterpieces.
          </p>
        )}
        {host && (active || game.phase === "locked") && (
          <div className="host-bar">
            {room.teams.map((name, index) => (
              <button
                key={name}
                className="button primary"
                onClick={() =>
                  send("correct", {
                    team: index,
                    promptId: getString(data, "promptId"),
                  })
                }
              >
                Correct · {name}
              </button>
            ))}
          </div>
        )}
        {showCanvases && (
          <>
            {revealed && (
              <>
                <p className="eyebrow">The secret prompt</p>
                <h2>{prompt}</h2>
              </>
            )}
            <div
              className="drawing-tv-canvases"
              aria-label="Team drawing canvases"
            >
              {getArray(data, "canvases").map((value, index) => {
                const drawing = object(value);
                return (
                  <article className="drawing-team-canvas" key={index}>
                    <header>
                      <div>
                        <h3>{room.teams[index]}</h3>
                        <span>{getString(drawers[index] ?? {}, "name")}</span>
                      </div>
                      <strong>
                        {object(getArray(data, "progress")[index]).correct
                          ? "Correct!"
                          : revealed
                            ? "Masterpiece revealed"
                            : active
                              ? "Drawing live"
                              : "Pencils down"}
                      </strong>
                    </header>
                    {paper ? (
                      <p>Hold up your paper masterpiece!</p>
                    ) : (
                      <Canvas
                        strokes={readStrokes(drawing.strokes)}
                        readOnly
                        label={`${room.teams[index]} ${revealed ? "revealed" : "live"} drawing`}
                      />
                    )}
                  </article>
                );
              })}
            </div>
            {revealed && <ScoreList room={room} />}
          </>
        )}
        <HostBar room={room} send={send} />
      </Panel>
    </div>
  );
}
