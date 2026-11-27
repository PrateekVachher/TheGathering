import { useState } from "react";
import type { Data, GameComponentProps, Json } from "../../shared/types";
import {
  getArray,
  getNumber,
  getObject,
  getString,
  Panel,
  Waiting,
} from "../../client/game-ui";
import Canvas from "../drawing/Canvas";
import { MAX_STROKES, readStrokes } from "../drawing/ink";
import type { Stroke } from "../drawing/ink";

function object(value: Json | undefined): Data {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}
function Previous({ step }: { step: Data }) {
  return (
    <div className="telephone-previous">
      {step.skipped === true && (
        <p role="status">
          The host supplied a blank for an absent player. Invent a friendly
          continuation; there is no wrong answer.
        </p>
      )}
      {step.kind === "drawing" ? (
        <Canvas
          strokes={readStrokes(step.strokes)}
          readOnly
          label="The previous player’s drawing"
        />
      ) : (
        <blockquote
          style={{
            fontSize: "clamp(1.3rem, 3vw, 2.2rem)",
            padding: 20,
            margin: 0,
            overflowWrap: "anywhere",
          }}
        >
          {getString(step, "text")}
        </blockquote>
      )}
    </div>
  );
}

function Submission({
  assignment,
  stage,
  disabled,
  send,
}: {
  assignment: Data;
  stage: number;
  disabled: boolean;
  send: GameComponentProps["send"];
}) {
  const [text, setText] = useState("");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const drawing = assignment.kind === "drawing";
  return (
    <div className="telephone-submission">
      {stage > 0 && (
        <Panel title="Only the last step">
          <Previous step={getObject(assignment, "previous")} />
        </Panel>
      )}
      <Panel
        title={
          drawing
            ? "Draw what you read"
            : stage === 0
              ? "Start your story"
              : "Describe what you see"
        }
        subtitle={
          drawing
            ? "No letters or numbers. The next person receives only your drawing."
            : "The next person receives only your words. Keep it clean and imaginative."
        }
      >
        {drawing ? (
          <>
            <Canvas
              strokes={strokes}
              readOnly={disabled}
              onStroke={(stroke) =>
                setStrokes((current) =>
                  current.length < MAX_STROKES ? [...current, stroke] : current,
                )
              }
              onUndo={() => setStrokes((current) => current.slice(0, -1))}
              onClear={() => setStrokes([])}
            />
            <button
              className="button primary"
              disabled={disabled || !strokes.length}
              onClick={() =>
                send("submit", { stage, kind: "drawing", strokes })
              }
            >
              Seal my drawing
            </button>
          </>
        ) : (
          <form
            className="answer-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (text.trim())
                send("submit", {
                  stage,
                  kind: stage === 0 ? "phrase" : "description",
                  text: text.trim(),
                });
            }}
          >
            {stage === 0 && (
              <>
                <p className="muted">
                  Need a starting spark? {getString(assignment, "suggestion")}
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={disabled}
                  onClick={() => setText(getString(assignment, "suggestion"))}
                >
                  Use this starter
                </button>
              </>
            )}
            <label>
              {stage === 0 ? "An original starter phrase" : "Your description"}
              <textarea
                maxLength={200}
                value={text}
                disabled={disabled}
                onChange={(event) => setText(event.target.value)}
                rows={3}
              />
            </label>
            <small>{text.length}/200 characters</small>
            <button
              className="button primary"
              disabled={disabled || !text.trim()}
            >
              Seal my words
            </button>
          </form>
        )}
      </Panel>
    </div>
  );
}

function PaperRules({ stage, count }: { stage: number; count: number }) {
  return (
    <div className="telephone-paper-rules">
      <h3>Around the table, the old-fashioned way</h3>
      <ol>
        <li>
          Give every player a sheet with {count} numbered panels and a pen.
          Write your name on the back.
        </li>
        <li>
          Panel 1: everyone writes a short, clean phrase. Pass the sheet one
          seat clockwise.
        </li>
        <li>
          Panel 2: draw only the phrase you receive. Fold the phrase out of
          sight, leaving only your drawing visible.
        </li>
        <li>
          Alternate describing and drawing. Cover all earlier panels before
          passing clockwise. Never peek or explain.
        </li>
        <li>
          After {count} contributions, every player has added to every chain.
          Unfold one chain at a time for the story gallery.
        </li>
      </ol>
      <p>
        <strong>
          Current contribution: {stage + 1} of {count} ·{" "}
          {stage === 0
            ? "Write a phrase"
            : stage % 2 === 1
              ? "Draw the previous words"
              : "Describe the previous drawing"}
        </strong>
      </p>
      <p>
        No digital drawings are collected in paper mode. Keep your sheets for
        the physical reveal.
      </p>
    </div>
  );
}

export default function TelephoneView({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const host = room.role === "host";
  const paper = data.mode === "paper";
  const stage = getNumber(data, "stage");
  const count = getNumber(data, "stageCount");
  const assignment = getObject(data, "assignment");
  const participants = getArray(data, "participants").map(object);
  const gallery = getArray(data, "gallery").map(object);
  const index = getNumber(data, "galleryIndex");
  const chain = gallery[index];
  const revealed = game.phase === "reveal" || game.phase === "results";
  return (
    <div className="telephone-game">
      <Panel
        title={
          game.phase === "results"
            ? "Beautifully lost in translation"
            : "Doodle Telephone"
        }
        subtitle={`Round ${game.round} of ${game.rounds} · Cooperative · No points, just stories`}
      >
        {game.phase === "briefing" && (
          <>
            <p>
              Everyone starts a chain. All players work at once, then pass to a
              new person. You see only the immediately previous contribution:
              words become drawings, drawings become words.
            </p>
            <p>
              There are {count} frozen participants and {count} contributions
              per chain. An even-sized group ends on a drawing; an odd-sized
              group ends on a description. Late arrivals join the next game.
            </p>
            <p>
              Digital mode needs at least three players and a private phone for
              every participant. Missing devices? Choose the explicitly
              paper-only fallback below.
            </p>
            {host && (
              <div className="choices">
                <button
                  className="button"
                  aria-pressed={!paper}
                  onClick={() => send("mode", { mode: "digital" })}
                >
                  Individual phones
                </button>
                <button
                  className="button"
                  aria-pressed={paper}
                  onClick={() => send("mode", { mode: "paper" })}
                >
                  Paper & pens
                </button>
              </div>
            )}
          </>
        )}
        {!revealed && paper && <PaperRules stage={stage} count={count} />}
        {!revealed && !paper && (
          <>
            <p className="eyebrow">
              Contribution {stage + 1} of {count} · {getString(data, "kind")}
            </p>
            <div className="score-list" aria-live="polite">
              {participants.map((player) => (
                <div key={getString(player, "id")}>
                  <span>
                    {getString(player, "name")}
                    {player.connected === false ? " · device offline" : ""}
                  </span>
                  <strong>{player.submitted ? "✓ Sealed" : "Creating…"}</strong>
                </div>
              ))}
            </div>
            {getNumber(data, "skipped") > 0 && (
              <p role="status">
                {getNumber(data, "skipped")} blank contribution(s) explicitly
                supplied by the host. Missing entries are marked in the gallery.
              </p>
            )}
            {assignment.kind && !assignment.submitted ? (
              <Submission
                key={`${game.round}-${stage}`}
                assignment={assignment}
                stage={stage}
                disabled={game.phase !== "playing"}
                send={send}
              />
            ) : (
              game.phase !== "briefing" && (
                <Waiting>
                  {assignment.submitted
                    ? "Your contribution is sealed. No edits or extra submissions; let the surprise travel onward."
                    : "Watch the room’s progress here. Story contents stay private until the final gallery."}
                </Waiting>
              )
            )}
          </>
        )}
        {host && game.phase === "briefing" && (
          <button className="button primary" onClick={() => send("begin")}>
            Start every chain
          </button>
        )}
        {host &&
          !paper &&
          (game.phase === "playing" || game.phase === "locked") && (
            <>
              <p className="muted">
                A disconnection never submits or removes anyone. Wait for
                reconnection, or explicitly supply a marked blank for an absent
                player.
              </p>
              <div className="host-bar">
                {participants
                  .filter((player) => !player.submitted)
                  .map((player) => (
                    <button
                      className="button"
                      key={getString(player, "id")}
                      onClick={() =>
                        send("skip", { playerId: getString(player, "id") })
                      }
                    >
                      Supply blank for {getString(player, "name")}
                    </button>
                  ))}
              </div>
              {data.ready !== true && (
                <button className="button" onClick={() => send("skip-missing")}>
                  Explicitly supply blanks for all missing entries
                </button>
              )}
              {game.phase === "locked" && data.ready !== true && (
                <button
                  className="button primary"
                  onClick={() => send("resume")}
                >
                  Resume this pass
                </button>
              )}
              {game.phase === "locked" &&
                data.ready === true &&
                data.complete !== true && (
                  <button
                    className="button primary"
                    onClick={() => send("advance")}
                  >
                    Pass all chains onward
                  </button>
                )}
            </>
          )}
        {host &&
          paper &&
          (game.phase === "playing" || game.phase === "locked") && (
            <div className="host-bar">
              {game.phase === "locked" && !data.complete && (
                <button className="button" onClick={() => send("resume")}>
                  Resume paper pass
                </button>
              )}
              {game.phase === "playing" && stage < count - 1 && (
                <button
                  className="button primary"
                  onClick={() => send("paper-pass")}
                >
                  Everyone is ready · pass sheets clockwise
                </button>
              )}
              {stage === count - 1 && !data.complete && (
                <button
                  className="button primary"
                  onClick={() => send("paper-complete")}
                >
                  All paper chains are complete
                </button>
              )}
            </div>
          )}
        {host && data.complete === true && !revealed && (
          <button className="button primary" onClick={() => send("reveal")}>
            Open the story gallery
          </button>
        )}
        {revealed && chain && (
          <div className="telephone-gallery">
            <p className="eyebrow">
              The story gallery · {index + 1} / {gallery.length}
            </p>
            <h2>
              {getString(chain, "ownerName")}’s wonderfully wandering idea
            </h2>
            {paper ? (
              <p>
                Unfold this player’s physical sheet. Read each phrase and hold
                up every drawing in order, then admire where the idea traveled.
              </p>
            ) : (
              <div
                className="telephone-story-strip"
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
                  gap: 20,
                  alignItems: "start",
                }}
              >
                {getArray(chain, "steps").map((value, stepIndex) => {
                  const step = object(value);
                  return (
                    <article
                      className="game-panel telephone-story-card"
                      key={stepIndex}
                      style={{
                        background: "rgba(255,244,226,.07)",
                        border: "1px solid rgba(220,180,140,.35)",
                        borderRadius: 22,
                        padding: 20,
                        boxShadow: "0 12px 30px rgba(0,0,0,.1)",
                      }}
                    >
                      <p className="eyebrow">
                        {stepIndex + 1 < 10 ? "0" : ""}
                        {stepIndex + 1} · {getString(step, "kind")}
                      </p>
                      <h3>{getString(step, "authorName")}</h3>
                      <Previous step={step} />
                    </article>
                  );
                })}
              </div>
            )}
            <p className="muted">
              Every contribution matters. No scores, no judging, just a
              delightfully different ending.
            </p>
            {host && game.phase === "reveal" && (
              <div className="host-bar">
                <button
                  className="button"
                  disabled={index === 0}
                  onClick={() => send("gallery-previous")}
                >
                  Previous story
                </button>
                <button
                  className="button primary"
                  disabled={
                    data.galleryComplete === true &&
                    index === gallery.length - 1
                  }
                  onClick={() => send("gallery-next")}
                >
                  {index < gallery.length - 1
                    ? "Unfold the next story"
                    : data.galleryComplete === true
                      ? "Every story enjoyed"
                      : "Finish the gallery"}
                </button>
              </div>
            )}
          </div>
        )}
        {host && game.phase === "reveal" && data.galleryComplete === true && (
          <button className="button primary" onClick={() => send("next")}>
            {game.round >= game.rounds
              ? "Finish this collection"
              : "Start a fresh collection"}
          </button>
        )}
      </Panel>
    </div>
  );
}
