import type { GameComponentProps } from "../../shared/types";
import { getString } from "../../client/game-ui";
import TeamQuizView from "../trivia/TeamQuizView";

export default function View(props: GameComponentProps) {
  return (
    <TeamQuizView {...props} title="Emoji Decoder">
      <div className="emoji-clue" role="img" aria-label="Emoji rebus clue">
        {getString(props.room.game?.data ?? {}, "emoji")}
      </div>
      <p className="muted">
        Say the pictures together. Equivalent wording is welcome; the host
        reviews after lock.
      </p>
    </TeamQuizView>
  );
}
