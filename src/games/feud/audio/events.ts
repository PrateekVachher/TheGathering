import type { AudioCue } from "../../../client/audio-director";
import type { GameView, Phase } from "../../../shared/types";
import { getFeudPromptId, type FeudNarrationCue } from "./narration";

export interface FeudAudioSnapshot {
  promptId: string;
  phase: Phase;
  visible: number[];
  matched: number[];
  strikes: number;
  steal: boolean;
  extras: number;
  celebrated: boolean;
}
export interface FeudAudioTransition {
  snapshot: FeudAudioSnapshot;
  newBoard: boolean;
  cues: AudioCue[];
  narration: FeudNarrationCue | null;
}

export function currentFeudNarration(view: GameView): FeudNarrationCue {
  if (view.phase === "briefing") return "intro";
  if (view.phase === "results") return "results";
  if (view.phase === "reveal") return "reveal";
  if (view.phase === "playing" && view.data.steal === true) return "steal";
  return "question";
}

export function getFeudAudioTransition(
  previous: FeudAudioSnapshot | null,
  view: GameView,
): FeudAudioTransition {
  const visible: number[] = [];
  const matched: number[] = [];
  if (Array.isArray(view.data.board)) {
    for (const [position, value] of view.data.board.entries()) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const index =
        typeof value.index === "number" && Number.isInteger(value.index)
          ? value.index
          : position;
      if (typeof value.answer === "string" && value.answer.trim())
        visible.push(index);
      if (value.matched === true) matched.push(index);
    }
  }
  const snapshot: FeudAudioSnapshot = {
    promptId: getFeudPromptId(view),
    phase: view.phase,
    visible,
    matched,
    strikes:
      typeof view.data.strikes === "number"
        ? Math.max(0, Math.min(3, view.data.strikes))
        : 0,
    steal: view.data.steal === true,
    extras: Array.isArray(view.data.extras) ? view.data.extras.length : 0,
    celebrated: view.phase === "reveal" || view.phase === "results",
  };
  const newBoard = Boolean(previous && previous.promptId !== snapshot.promptId);
  const result: FeudAudioTransition = {
    snapshot,
    newBoard,
    cues: [],
    narration: null,
  };
  // Taking a baseline on mount/reconnect avoids replaying the board's history.
  if (!previous) return result;
  if (newBoard) {
    result.narration = currentFeudNarration(view);
    if (view.phase === "playing")
      result.cues.push({ effect: "flip", delaySeconds: 0, volume: 0.3 });
    return result;
  }
  snapshot.celebrated ||= previous.celebrated;
  const fullReveal = view.phase === "reveal" || view.phase === "results";
  if (view.phase === "results" && previous.phase !== "results") {
    result.narration = "results";
    if (!previous.celebrated)
      result.cues.push({ effect: "win", delaySeconds: 0, volume: 0.45 });
    return result;
  }
  if (view.phase === "reveal" && previous.phase !== "reveal") {
    result.narration = "reveal";
    const newSlots = visible.filter(
      (index) => !previous.visible.includes(index),
    );
    for (let index = 0; index < Math.min(newSlots.length, 6); index++)
      result.cues.push({
        effect: "flip",
        delaySeconds: index * 0.1,
        volume: 0.25,
      });
    if (!previous.celebrated)
      result.cues.push({
        effect: "win",
        delaySeconds: newSlots.length ? Math.min(newSlots.length, 6) * 0.1 : 0,
        volume: 0.45,
      });
    return result;
  }
  if (fullReveal) return result;
  if (previous.phase === "briefing" && view.phase === "playing") {
    result.narration = "question";
    result.cues.push({ effect: "flip", delaySeconds: 0, volume: 0.3 });
    return result;
  }
  const newMatches = matched.filter(
    (index) => !previous.matched.includes(index),
  );
  if (newMatches.length || snapshot.extras > previous.extras) {
    for (let index = 0; index < Math.min(newMatches.length, 6); index++)
      result.cues.push({
        effect: "flip",
        delaySeconds: index * 0.09,
        volume: 0.3,
      });
    result.cues.push({
      effect: "correct",
      delaySeconds: newMatches.length ? 0.12 : 0,
      volume: 0.45,
    });
  }
  const strike = snapshot.strikes > previous.strikes;
  if (strike)
    result.cues.push({ effect: "strike", delaySeconds: 0, volume: 0.35 });
  if (snapshot.steal && !previous.steal && view.phase === "playing") {
    result.cues.push({
      effect: "steal",
      delaySeconds: strike ? 0.4 : 0,
      volume: 0.4,
    });
    result.narration = "steal";
  }
  return result;
}
