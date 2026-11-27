import { useId } from "react";
import type { GameComponentProps } from "../../../shared/types";
import { storyCue } from "../../../shared/story";
import "./demo.css";

const scenes: Record<string, string> = {
  night_mafia: "The Mafia make their move",
  night_doctor: "The doctor’s secret protection",
  night_detective: "The detective follows a clue",
  dawn: "Dawn at the manor",
  discussion: "The village compares stories",
  day_vote: "The village casts its votes",
  day_result: "The village verdict",
  finished: "The final unmasking",
};

export default function DemoControls({ room, send }: GameComponentProps) {
  const statusId = useId();
  const previewId = useId();
  const game = room.game;
  if (!room.demo || game?.id !== "mafia") return null;

  const host = room.role === "host";
  const results = game.phase === "results";
  const story = room.story;
  const ai = !!story?.available && story.enabled;
  const waiting =
    ai && (story.status === "generating" || story.key !== storyCue(game));
  const failed = ai && story.status === "error";
  const stage = typeof game.data.stage === "string" ? game.data.stage : "";
  const roster = Array.isArray(game.data.roster) ? game.data.roster : [];
  const frozenIds = new Set(
    roster.flatMap((person) =>
      person !== null &&
      typeof person === "object" &&
      !Array.isArray(person) &&
      typeof person.id === "string"
        ? [person.id]
        : [],
    ),
  );
  const actors = room.players.filter(
    (player) =>
      player.bot &&
      player.approved &&
      !player.pending &&
      frozenIds.has(player.id),
  );
  const selected = actors.find((actor) => actor.id === room.selfId)?.id ?? "";
  const status = results
    ? "This fictional story is complete. Reset the demo for a fresh invitation."
    : room.paused
      ? "The demo is paused. Resume when you are ready; Reset is still available."
      : failed
        ? "The AI storyteller needs a moment. The host can retry or switch off AI using the story controls. Reset is always available."
        : waiting
          ? "The storyteller is preparing the current scene. Next unlocks when that scene is ready."
          : "Listen to the scene, then choose Next when you are ready. Nothing advances automatically.";

  return (
    <section
      className={`mafia-demo-controls ${host ? "mafia-demo-host" : "mafia-demo-spectator"}`}
      aria-label="Guided fictional demo"
    >
      <div className="mafia-demo-introduction">
        <div className="mafia-demo-topline">
          <span className="mafia-demo-badge">Guided demo</span>
          <span className="mafia-demo-scene">
            {results
              ? "Curtain call"
              : game.phase === "briefing"
                ? "The opening invitation"
                : `Day ${game.round} · ${scenes[stage] ?? "At the manor"}`}
          </span>
        </div>
        <h2>A fictional night. A real feel for the game.</h2>
        <p>
          All guests here are simulated fictional characters. This demonstration
          is isolated from real rooms and scores.
        </p>
        <p className="mafia-demo-sound-note">
          Enable sound in the atmosphere controls. Listen first, then move to
          the next scene—there is no autoplay.
        </p>
        <p id={statusId} className="mafia-demo-status" role="status">
          {status}
        </p>
      </div>
      {host && (
        <div className="mafia-demo-host-actions">
          <div className="mafia-demo-navigation">
            <button
              type="button"
              className="mafia-demo-button mafia-demo-next"
              disabled={results || waiting || room.paused}
              aria-describedby={statusId}
              onClick={() => send("room.demoNext")}
            >
              Next demo scene <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="mafia-demo-button mafia-demo-reset"
              onClick={() => send("room.demoReset")}
            >
              Reset demo
            </button>
          </div>
          <label className="mafia-demo-preview" htmlFor={previewId}>
            <span>
              Preview a role <small>Private host screen only</small>
            </span>
            <select
              id={previewId}
              value={selected}
              onChange={(event) =>
                send("room.demoActor", { playerId: event.target.value || null })
              }
            >
              <option value="">Watch only · no private seat</option>
              {actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </section>
  );
}
