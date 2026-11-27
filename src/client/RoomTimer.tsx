import { useEffect, useState } from "react";
import { Pause } from "lucide-react";
import type { RoomView } from "../shared/types";

type TimerProps = Pick<RoomView, "deadline" | "paused" | "remaining">;

export function RoomTimer(props: TimerProps) {
  // Reset the clock immediately when a round starts or resumes.
  return <Countdown key={props.deadline ?? "untimed"} {...props} />;
}

function Countdown({ deadline, paused, remaining }: TimerProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (paused || deadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline, paused]);
  const countdown = paused
    ? remaining === null
      ? null
      : Math.max(0, Math.ceil(remaining / 1000))
    : deadline === null
      ? null
      : Math.max(0, Math.ceil((deadline - now) / 1000));
  if (countdown === null) return null;
  return (
    <div
      className={`timer ${countdown <= 10 ? "urgent" : ""}`}
      aria-label={`${countdown} seconds left`}
    >
      {paused ? <Pause size={18} /> : <span className="timer-dot" />}
      {String(Math.floor(countdown / 60)).padStart(2, "0")}:
      {String(countdown % 60).padStart(2, "0")}
    </div>
  );
}
