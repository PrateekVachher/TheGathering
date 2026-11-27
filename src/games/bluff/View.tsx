import type { GameComponentProps, Data } from "../../shared/types";
import {
  AnswerForm,
  getArray,
  getString,
  HostBar,
  Panel,
  Waiting,
} from "../../client/game-ui";
export default function Bluff({ room, send }: GameComponentProps) {
  const g = room.game!,
    d = g.data,
    revealed = ["reveal", "results"].includes(g.phase),
    stage = getString(d, "stage");
  return (
    <Panel
      title={getString(d, "question")}
      subtitle={
        stage === "write"
          ? "Serve a convincing fake answer."
          : "One answer is true. The others are freshly made up."
      }
    >
      {revealed ? (
        <>
          <h3 className="answer-reveal">The truth: {getString(d, "answer")}</h3>
          <div className="bluff-options">
            {getArray(d, "options").map((v) => {
              const o = v as Data;
              return (
                <article
                  className={`bluff-option ${o.truth ? "truth" : ""}`}
                  key={String(o.id)}
                >
                  <h3>{String(o.answer)}</h3>
                  <p>
                    {o.truth
                      ? "The real answer"
                      : `Bluffed by ${(o.authors as string[]).join(" & ")}`}
                  </p>
                  <strong>{String(o.votes)} votes</strong>
                </article>
              );
            })}
          </div>
          <a href={getString(d, "source")} target="_blank" rel="noreferrer">
            Fact source
          </a>
        </>
      ) : g.phase === "playing" &&
        room.selfId &&
        !d.submitted &&
        !d.knewTruth ? (
        stage === "write" ? (
          <AnswerForm
            onSubmit={(answer) => send("submit", { answer })}
            label="Your most believable nonsense"
            button="Serve my bluff"
          />
        ) : (
          <div className="choices">
            {getArray(d, "options").map((v) => {
              const o = v as Data;
              return (
                <button
                  className="choice"
                  key={String(o.id)}
                  disabled={!!o.own}
                  onClick={() => send("vote", { option: String(o.id) })}
                >
                  {String(o.answer)}
                  {o.own && <small>Your bluff</small>}
                </button>
              );
            })}
          </div>
        )
      ) : (
        <Waiting>
          {d.knewTruth
            ? "You knew the truth! Two bonus points at the reveal."
            : `${String(d.count)} submissions are in.`}
        </Waiting>
      )}
      {room.role === "host" && stage === "write" && g.phase !== "briefing" && (
        <button className="button" onClick={() => send("lock")}>
          Close writing · open vote
        </button>
      )}
      <HostBar room={room} send={send} />
    </Panel>
  );
}
