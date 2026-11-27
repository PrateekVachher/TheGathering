import { describe, expect, it } from "vitest";
import type { GameView } from "../../../shared/types";
import { getFeudAudioTransition } from "./events";

function game(): GameView {
  return {
    id: "feud",
    instanceId: "one",
    phase: "playing",
    round: 1,
    rounds: 2,
    scores: { "team:0": 0, "team:1": 0 },
    data: {
      itemId: "f1",
      prompt: "A public question?",
      strikes: 0,
      steal: false,
      bank: 0,
      extras: [],
      board: Array.from({ length: 6 }, (_, index) => ({
        index,
        answer: "",
        points: 10,
        matched: false,
      })),
    },
  };
}
function effects(view: GameView, next: GameView) {
  const previous = getFeudAudioTransition(null, view).snapshot;
  return getFeudAudioTransition(previous, next);
}

describe("Feud public audio transitions", () => {
  it("takes a silent baseline and deduplicates reconnects, votes, and unchanged snapshots", () => {
    const view = game();
    view.data.strikes = 2;
    view.data.board = [{ index: 0, answer: "Already shown", matched: true }];
    expect(getFeudAudioTransition(null, view).cues).toEqual([]);
    const next = effects(view, {
      ...view,
      data: { ...view.data, lastGuess: "same" },
    });
    expect(next.cues).toEqual([]);
    expect(next.narration).toBeNull();
    expect(
      getFeudAudioTransition(null, { ...view, phase: "reveal" }).cues,
    ).toEqual([]);
  });
  it("plays flips and one positive chime only for new matches or accepted alternatives", () => {
    const view = game();
    const matched = {
      ...view,
      data: {
        ...view.data,
        board: [{ index: 0, answer: "Public match", matched: true }],
      },
    };
    expect(effects(view, matched).cues.map((cue) => cue.effect)).toEqual([
      "flip",
      "correct",
    ]);
    expect(effects(matched, matched).cues).toEqual([]);
    const alternative = {
      ...view,
      data: { ...view.data, extras: ["Public house alternative"], strikes: 0 },
    };
    expect(
      effects({ ...view, data: { ...view.data, strikes: 1 } }, alternative)
        .cues,
    ).toEqual([{ effect: "correct", delaySeconds: 0, volume: 0.45 }]);
  });
  it("pairs the third strike with one delayed steal swoosh, without replaying on vote updates", () => {
    const view = game();
    view.data.strikes = 2;
    const steal = {
      ...view,
      data: { ...view.data, strikes: 3, steal: true, active: 1 },
    };
    const transition = effects(view, steal);
    expect(transition.cues.map((cue) => cue.effect)).toEqual([
      "strike",
      "steal",
    ]);
    expect(transition.cues[1]!.delaySeconds).toBeGreaterThan(0);
    expect(transition.narration).toBe("steal");
    expect(effects(steal, { ...steal, scores: { "team:0": 50 } }).cues).toEqual(
      [],
    );
    expect(effects(steal, { ...steal, phase: "locked" }).cues).toEqual([]);
  });
  it("celebrates the public reveal once, not every newly exposed answer or results update", () => {
    const view = game();
    const reveal: GameView = {
      ...view,
      phase: "reveal",
      data: {
        ...view.data,
        board: Array.from({ length: 6 }, (_, index) => ({
          index,
          answer: `Visible ${index}`,
          matched: false,
        })),
      },
    };
    const transition = effects(view, reveal);
    expect(transition.cues.filter((cue) => cue.effect === "flip")).toHaveLength(
      6,
    );
    expect(transition.cues.filter((cue) => cue.effect === "win")).toHaveLength(
      1,
    );
    expect(transition.cues.some((cue) => cue.effect === "correct")).toBe(false);
    expect(transition.narration).toBe("reveal");
    const results = getFeudAudioTransition(transition.snapshot, {
      ...reveal,
      phase: "results",
    });
    expect(results.cues).toEqual([]);
    expect(results.narration).toBe("results");
    expect(
      getFeudAudioTransition(results.snapshot, { ...reveal, phase: "results" })
        .narration,
    ).toBeNull();
  });
  it("starts a fresh question after briefing or a board change without replaying old progress", () => {
    const view = game();
    expect(effects({ ...view, phase: "briefing" }, view).narration).toBe(
      "question",
    );
    const next: GameView = {
      ...view,
      round: 2,
      data: { ...view.data, itemId: "f2", prompt: "The next public question?" },
    };
    expect(effects(view, next)).toMatchObject({
      newBoard: true,
      narration: "question",
      cues: [{ effect: "flip", delaySeconds: 0, volume: 0.3 }],
    });
    expect(effects(view, { ...next, phase: "briefing" })).toMatchObject({
      newBoard: true,
      narration: "intro",
      cues: [],
    });
  });
});
