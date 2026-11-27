import { useState } from "react";
import type { GameComponentProps } from "../shared/types";
export function Panel({
  title,
  subtitle,
  children,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="game-panel">
      {title && <h2>{title}</h2>}
      {subtitle && <p className="muted">{subtitle}</p>}
      {children}
    </section>
  );
}
export function AnswerForm({
  onSubmit,
  label = "Your answer",
  button = "Lock answer",
  disabled = false,
  multiline = false,
}: {
  onSubmit: (answer: string) => void;
  label?: string;
  button?: string;
  disabled?: boolean;
  multiline?: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="answer-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) {
          onSubmit(value.trim());
          setValue("");
        }
      }}
    >
      <label>
        {label}
        {multiline ? (
          <textarea
            maxLength={500}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={disabled}
          />
        ) : (
          <input
            maxLength={160}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={disabled}
            autoComplete="off"
          />
        )}
      </label>
      <button className="button primary" disabled={disabled || !value.trim()}>
        {button}
      </button>
    </form>
  );
}
export function HostBar({ room, send }: GameComponentProps) {
  if (room.role !== "host" || !room.game) return null;
  const phase = room.game.phase;
  return (
    <div className="host-bar">
      {phase === "briefing" && (
        <button className="button primary" onClick={() => send("begin")}>
          Let’s play
        </button>
      )}
      {(phase === "playing" || phase === "judging" || phase === "locked") && (
        <button className="button" onClick={() => send("reveal")}>
          Reveal round
        </button>
      )}
      {phase === "reveal" && (
        <button className="button primary" onClick={() => send("next")}>
          {room.game.round >= room.game.rounds ? "Finish game" : "Next round"}
        </button>
      )}
    </div>
  );
}
export function Waiting({
  children = "Your answer is in. Settle in and watch the TV.",
}: {
  children?: React.ReactNode;
}) {
  return (
    <div className="waiting">
      <span className="waiting-orbit" />
      <h3>Over to the room.</h3>
      <p>{children}</p>
    </div>
  );
}
export function Choices({
  items,
  onChoose,
  disabled = false,
}: {
  items: { id: string; label: string }[];
  onChoose: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="choices">
      {items.map((item, i) => (
        <button
          className="choice"
          key={item.id}
          disabled={disabled}
          onClick={() => onChoose(item.id)}
        >
          <span className="choice-number">{String.fromCharCode(65 + i)}</span>
          {item.label}
        </button>
      ))}
    </div>
  );
}
export function ScoreList({ room }: Pick<GameComponentProps, "room">) {
  return (
    <div className="score-list">
      {Object.entries(room.game?.scores ?? {}).map(([id, score]) => (
        <div key={id}>
          <span>
            {id === "team:0"
              ? room.teams[0]
              : id === "team:1"
                ? room.teams[1]
                : (room.players.find((p) => p.id === id)?.name ?? id)}
          </span>
          <strong>{score}</strong>
        </div>
      ))}
    </div>
  );
}
