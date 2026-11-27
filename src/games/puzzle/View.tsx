import type { GameComponentProps } from "../../shared/types";
import {
  AnswerForm,
  getArray,
  getNumber,
  getString,
  HostBar,
} from "../../client/game-ui";
export default function Puzzle({ room, send }: GameComponentProps) {
  const g = room.game!,
    d = g.data,
    reveal = ["reveal", "results"].includes(g.phase);
  return (
    <section className="puzzle-scene">
      <div className="puzzle-envelope">✧</div>
      <p className="eyebrow">
        The missing ingredient · clue {Math.min(5, getNumber(d, "step") + 1)} of
        5
      </p>
      <h2>
        {reveal
          ? `The ingredient was ${getString(d, "answer").toUpperCase()}.`
          : getString(d, "clue")}
      </h2>
      <div className="collected-clues">
        {getArray(d, "solved").map((v, i) => (
          <span key={i}>{String(v)}</span>
        ))}
      </div>
      {!reveal &&
        g.phase === "playing" &&
        (room.role === "host" || room.selfId) && (
          <AnswerForm
            onSubmit={(answer) => send("submit", { answer })}
            label="The room’s answer"
            button="Try the clue"
          />
        )}
      {getString(d, "feedback") && (
        <p role="status">{getString(d, "feedback")}</p>
      )}
      {getString(d, "hint") && (
        <aside className="hint">{getString(d, "hint")}</aside>
      )}
      {!reveal && g.phase === "playing" && room.role !== "display" && (
        <button className="button subtle" onClick={() => send("hint")}>
          A little nudge?
        </button>
      )}
      <HostBar room={room} send={send} />
    </section>
  );
}
