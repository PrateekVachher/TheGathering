import { useEffect, useRef, useState } from "react";
import type { Data, RoomView } from "../shared/types";
export function useAudioOwnership(
  room: RoomView,
  send?: (type: string, data?: Data) => void,
) {
  const [armed, setArmed] = useState(false),
    previouslyOwned = useRef(false);
  const owns = !room.connectionId || room.audioOwnerId === room.connectionId;
  const active = armed && owns;
  useEffect(() => {
    if (active) previouslyOwned.current = true;
    else if (previouslyOwned.current) {
      previouslyOwned.current = false;
      setArmed(false);
    }
  }, [active]);
  function claim() {
    setArmed(true);
    send?.("room.audioClaim");
  }
  function release() {
    setArmed(false);
    previouslyOwned.current = false;
    send?.("room.audioRelease");
  }
  return {
    active,
    claim,
    release,
    pending: armed && !owns,
    elsewhere: !!room.audioOwnerId && !owns,
  };
}
