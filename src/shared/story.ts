import type { GameView, StoryOrchestration, StorySetting } from "./types";
export const defaultStorySetting: StorySetting = {
  theme: "Playful mystery",
  location: "A secluded manor",
  details: "",
};
export const defaultOrchestration: StoryOrchestration = {
  music: "night",
  voice: "measured",
  cues: [],
};
export function storyCue(game: GameView) {
  const stage =
    typeof game.data.stage === "string" ? game.data.stage : game.phase;
  const narration =
    typeof game.data.narrationKey === "string"
      ? game.data.narrationKey
      : "intro";
  return `${game.instanceId ?? game.id}:${game.round}:${stage}:${narration}`;
}
