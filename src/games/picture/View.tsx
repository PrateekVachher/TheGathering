import { useState } from "react";
import type { GameComponentProps } from "../../shared/types";
import { getString } from "../../client/game-ui";
import TeamQuizView from "../trivia/TeamQuizView";

export default function View(props: GameComponentProps) {
  const game = props.room.game;
  const [failedUrl, setFailedUrl] = useState("");
  const [retry, setRetry] = useState(0);
  const data = game?.data ?? {};
  const revealed = game?.phase === "reveal" || game?.phase === "results";
  const path = getString(data, "imageUrl", "/image?full=0");
  const url = `/api/rooms/${encodeURIComponent(props.room.code)}${path}&id=${encodeURIComponent(getString(data, "pictureId"))}&retry=${retry}`;
  return (
    <TeamQuizView {...props} title="What Is That?">
      <figure className={`picture-mystery${revealed ? " is-revealed" : ""}`}>
        {failedUrl !== url ? (
          <img
            key={url}
            src={url}
            alt={
              revealed
                ? getString(data, "answer", "Revealed everyday object")
                : "A cropped close-up of a mystery everyday object"
            }
            onError={() => setFailedUrl(url)}
          />
        ) : (
          <div role="alert">
            <p>
              The picture did not load. Pause this round and retry; do not guess
              from a missing picture.
            </p>
            <button
              className="button"
              onClick={() => setRetry((value) => value + 1)}
            >
              Retry picture
            </button>
          </div>
        )}
        <figcaption>
          {revealed
            ? getString(data, "credit")
            : "A different perspective on something familiar."}
        </figcaption>
      </figure>
      {revealed && getString(data, "source") && (
        <p className="muted">Photo source: {getString(data, "source")}</p>
      )}
    </TeamQuizView>
  );
}
