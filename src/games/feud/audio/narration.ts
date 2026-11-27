import type { GameView, Json } from "../../../shared/types";

export const FEUD_NARRATION_CUES = [
  "intro",
  "question",
  "correct",
  "strike",
  "steal",
  "reveal",
  "results",
] as const;
export type FeudNarrationCue = (typeof FEUD_NARRATION_CUES)[number];

export const FEUD_FIXED_NARRATION = {
  intro:
    "Welcome to Party Feud! Two teams, one lively board. Match the house answers, build the bank, and keep each other cheering. Three strikes opens one chance to steal. Let's make it a great game.",
  correct: "That's a point-scoring idea. Keep the good guesses coming!",
  strike:
    "Not on this house board. Keep going; the next idea could be the one.",
  steal:
    "A chance to turn the round around. The other team has one guess to take the bank.",
  reveal:
    "Time to open the full board. These are our original house answers, with house points.",
  results:
    "What a terrific game. Take a bow, both teams, and celebrate the ideas you shared.",
} as const;

export function parseFeudNarrationCue(value: string): FeudNarrationCue {
  if (!FEUD_NARRATION_CUES.includes(value as FeudNarrationCue))
    throw new Error("Unsupported Party Feud narration cue.");
  return value as FeudNarrationCue;
}

export function feudTextId(value: string): string {
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(value))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  return hash.toString(16).padStart(16, "0");
}

function publicPrompt(view: GameView): string {
  const prompt = view.data.prompt;
  if (
    view.id !== "feud" ||
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 500 ||
    typeof view.data.itemId !== "string" ||
    !view.data.itemId ||
    !Number.isInteger(view.round) ||
    view.round < 1
  )
    throw new Error("The current public Party Feud question is unavailable.");
  return prompt;
}

/** A public freshness token, not a credential or an answer-key identifier. */
export function getFeudPromptId(view: GameView): string {
  const prompt = publicPrompt(view);
  return `p-${feudTextId(
    [view.instanceId ?? "", view.round, view.data.itemId, prompt].join(
      "\u001f",
    ),
  )}`;
}

function isMatched(value: Json): boolean {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    value.matched === true,
  );
}

/** Reads only the projected question and public progress; never imports a board. */
export function getFeudNarration(view: GameView, value: string): string {
  const prompt = publicPrompt(view);
  const cue = parseFeudNarrationCue(value);
  const phase = view.phase;
  const inRound = phase === "playing" || phase === "locked";
  const allowed =
    (cue === "intro" && phase === "briefing") ||
    (cue === "question" && (inRound || phase === "reveal")) ||
    (cue === "correct" &&
      inRound &&
      ((Array.isArray(view.data.board) && view.data.board.some(isMatched)) ||
        (Array.isArray(view.data.extras) && view.data.extras.length > 0))) ||
    (cue === "strike" &&
      inRound &&
      typeof view.data.strikes === "number" &&
      view.data.strikes > 0) ||
    (cue === "steal" && phase === "playing" && view.data.steal === true) ||
    (cue === "reveal" && phase === "reveal") ||
    (cue === "results" && phase === "results");
  if (!allowed)
    throw new Error(
      "That narration cue does not match the current Party Feud phase.",
    );
  return cue === "question"
    ? `Here is your question. ${prompt}`
    : FEUD_FIXED_NARRATION[cue];
}
