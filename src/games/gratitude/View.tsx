import type { GameComponentProps } from "../../shared/types";
import { getString, HostBar } from "../../client/game-ui";
export default function Gratitude({ room, send }: GameComponentProps) {
  const game = room.game!;
  return (
    <section className="gratitude-scene">
      <span className="large-heart">♡</span>
      <p className="eyebrow">A little room for gratitude</p>
      <h2>{getString(game.data, "prompt")}</h2>
      <p>No perfect answers. No need to share. Just a moment together.</p>
      {game.phase === "playing" && (
        <div className="speaker-pill">
          {getString(game.data, "speaker")}’s turn, if they’d like.
        </div>
      )}
      {room.role === "host" && game.phase === "playing" && (
        <div className="button-row">
          <button className="button primary" onClick={() => send("share")}>
            Shared · next person
          </button>
          <button className="button" onClick={() => send("pass")}>
            Pass, warmly
          </button>
        </div>
      )}
      <HostBar room={room} send={send} />
    </section>
  );
}
