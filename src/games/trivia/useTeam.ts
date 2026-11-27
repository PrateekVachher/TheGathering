import { useState } from "react";
import type { GameComponentProps } from "../../shared/types";

export function useTeam(room: GameComponentProps["room"]) {
  return useState(
    room.players.find((player) => player.id === room.selfId)?.team === 1
      ? 1
      : 0,
  );
}
