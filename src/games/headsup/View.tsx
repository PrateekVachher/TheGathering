import type { GameComponentProps } from "../../shared/types";
import {
  getArray,
  getNumber,
  getObject,
  getString,
  HostBar,
  Panel,
  ScoreList,
} from "../../client/game-ui";
import "./headsup.css";

function photoUrl(code: string, id: string) {
  return `/api/rooms/${encodeURIComponent(code)}/celebrity-photo?prompt=${encodeURIComponent(id)}`;
}

export default function HeadsUpView({ room, send }: GameComponentProps) {
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const briefing = game.phase === "briefing";
  const revealed = game.phase === "reveal" || game.phase === "results";
  const team = getNumber(data, "team");
  const category = getString(data, "categoryName");
  const photoId = getString(data, "photoId");
  const name = getString(data, "name");
  const blind = data.isGuesser === true && !revealed;
  const canStart = !briefing || data.exhausted !== true;

  return (
    <div className="headsup-game">
      <Panel
        title={
          game.phase === "results" ? "A room full of star power" : "Heads Up!"
        }
        subtitle={`Round ${game.round} of ${game.rounds} · ${room.teams[team]}`}
      >
        <div className="headsup-turn">
          <div>
            <p className="eyebrow">In the guessing seat</p>
            <h3>{getString(data, "guesserName")}</h3>
          </div>
          <span className="headsup-category">{category}</span>
        </div>

        {briefing && (
          <>
            <p className="headsup-intro">
              Famous faces. Familiar stories. How many can your team get in{" "}
              {room.seconds} seconds? Choose a specialty, or mix movies, music,
              sports, TV and public figures in General.
            </p>
            <fieldset className="headsup-picker">
              <legend>
                {room.role === "host"
                  ? "Choose your category"
                  : "This turn’s category"}
              </legend>
              <div className="headsup-categories">
                {getArray(data, "categories").map((entry) => {
                  const item = getObject({ item: entry }, "item");
                  const id = getString(item, "id");
                  const left = getNumber(item, "remaining");
                  return (
                    <button
                      type="button"
                      key={id}
                      className="headsup-category-button"
                      aria-pressed={getString(data, "categoryId") === id}
                      disabled={room.role !== "host" || left === 0}
                      onClick={() => send("category", { categoryId: id })}
                    >
                      <strong>{getString(item, "name")}</strong>
                      <span>{getString(item, "description")}</span>
                      <small>
                        {left ? `${left} unseen faces` : "All faces played"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <ol className="headsup-rules">
              <li>
                Guesser: sit facing your friends, with your back to the TV.
              </li>
              <li>
                Teammates: describe the person without their name or initials.
              </li>
              <li>
                Host: mark Correct for +1, or Pass for no penalty. A new face
                appears.
              </li>
            </ol>
            <p className="headsup-note">
              Teams alternate and guessers rotate each turn. The TV deliberately
              shows the answer: keep it behind the guesser, avoid mirrors and
              reflections, and don’t project a guessing host’s private screen.
            </p>
            <p className="headsup-note">
              Keep clues factual and friendly: shows, roles and achievements,
              not political opinions or gossip.
            </p>
            {data.exhausted === true && (
              <p className="headsup-status" role="status">
                {data.bankExhausted === true
                  ? "Every face in this bank has been played. Start a fresh session to refill it."
                  : "This category is all played out. Choose another category to begin."}
              </p>
            )}
          </>
        )}

        {blind && (
          <div className="headsup-blind" role="status">
            <span aria-hidden="true">✦</span>
            <h3>Look at your friends</h3>
            <p>
              Your team can see the face behind you. You only need their clues.
            </p>
            <small>
              No face, name or photo credit appears on your private screen.
            </small>
          </div>
        )}

        {!blind && photoId && name && (
          <figure className="headsup-card">
            <div className="headsup-photo">
              <img
                src={photoUrl(room.code, photoId)}
                alt={`Portrait of ${name}`}
              />
            </div>
            <figcaption>
              <p className="eyebrow">{category} · teammates give the clues</p>
              <strong className="headsup-name">{name}</strong>
              <p className="headsup-note">
                Guesser faces away · no names, initials or spelling clues
              </p>
              <details className="headsup-credit">
                <summary>Photo credit</summary>
                <p>{getString(data, "credit")}</p>
                <a
                  href={getString(data, "source")}
                  target="_blank"
                  rel="noreferrer"
                >
                  Wikimedia Commons source &amp; license
                </a>
              </details>
            </figcaption>
          </figure>
        )}

        {!briefing && data.retiredPrompt === true && (
          <p className="headsup-status" role="status">
            This saved face was retired in the category refresh. Pass to draw
            an unseen face, or reveal to finish this turn.
          </p>
        )}

        {!briefing && !blind && !photoId && !revealed && !data.retiredPrompt && (
          <div className="headsup-blind">
            <h3>Watch the TV behind the guesser</h3>
            <p>The team gives spoken clues. No typing or phones needed.</p>
          </div>
        )}

        <div className="headsup-stats" aria-label="This turn">
          <span>
            <strong>{getNumber(data, "correct")}</strong> correct · +1 each
          </span>
          <span>
            <strong>{getNumber(data, "passed")}</strong> passed · no penalty
          </span>
          <span>{room.teams[team]}’s turn</span>
        </div>

        {room.role === "host" && game.phase === "playing" && (
          <div className="host-bar headsup-actions">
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
              Pass · next face
            </button>
          </div>
        )}

        {game.phase === "locked" && (
          <p className="headsup-status" role="status">
            {data.exhausted === true
              ? "Every face in this category has been played. Reveal this turn, then choose a fresh category."
              : "Time’s up! No more scoring. Reveal to see this turn’s faces."}
          </p>
        )}

        {revealed && (
          <section className="headsup-recap" aria-label="Turn recap">
            <h3>This turn’s star line-up</h3>
            {getArray(data, "history").length === 0 && (
              <p>
                No cards marked this turn. Ready for the next guessing seat?
              </p>
            )}
            <div className="headsup-history">
              {getArray(data, "history").map((entry) => {
                const item = getObject({ item: entry }, "item");
                const id = getString(item, "id");
                return (
                  <figure key={id}>
                    <img
                      src={photoUrl(room.code, id)}
                      alt={`Portrait of ${getString(item, "name")}`}
                      loading="lazy"
                    />
                    <figcaption>
                      <strong>{getString(item, "name")}</strong>
                      <span>
                        {item.outcome === "correct"
                          ? "✓ Correct · +1"
                          : "↷ Passed"}
                      </span>
                      <details className="headsup-credit">
                        <summary>Photo credit</summary>
                        <p>{getString(item, "credit")}</p>
                        <a
                          href={getString(item, "source")}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Source &amp; license
                        </a>
                      </details>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        )}

        <ScoreList room={room} />
        {canStart && <HostBar room={room} send={send} />}
      </Panel>
    </div>
  );
}
