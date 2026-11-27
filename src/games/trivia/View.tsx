import type { GameComponentProps } from "../../shared/types";
import { getString } from "../../client/game-ui";
import TeamQuizView from "./TeamQuizView";

export default function View(props: GameComponentProps) {
  return (
    <TeamQuizView {...props} title="Pop Quiz">
      <p className="eyebrow">
        {getString(props.room.game?.data ?? {}, "category")}
      </p>
      <p className="muted">
        Discuss first. Rotate your scribe each round. Both answers stay private
        until locked.
      </p>
    </TeamQuizView>
  );
}
