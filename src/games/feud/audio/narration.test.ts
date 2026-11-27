import { describe, expect, it } from "vitest";
import type { GameView } from "../../../shared/types";
import { display, host, player } from "../../trivia/test-kit";
import { boards } from "../content";
import { module } from "../server";
import {
  FEUD_NARRATION_CUES,
  getFeudNarration,
  getFeudPromptId,
  parseFeudNarrationCue,
} from "./narration";

function publicGame(): GameView {
  const state = module.create(host, []);
  state.phase = "playing";
  return module.project(state, display);
}

describe("public Party Feud narration", () => {
  it("reads each actual projected question without importing any unrevealed answers", () => {
    for (const board of boards) {
      const state = module.create(host, []);
      state.data.itemId = board.id;
      state.phase = "playing";
      for (const context of [display, host, player(0)]) {
        const view = module.project(state, context);
        const narration = getFeudNarration(view, "question");
        expect(narration).toBe(`Here is your question. ${board.prompt}`);
        for (const answer of board.answers)
          expect(narration).not.toContain(answer.label);
      }
    }
  });
  it("ignores arbitrary answer keys, guesses, names, and hidden fields in the DTO", () => {
    const game = publicGame();
    game.data.secretAnswer = "DO_NOT_NARRATE_PRIVATE_KEY";
    game.data.lastGuess = "DO_NOT_NARRATE_GUESS";
    game.data.captains = ["DO_NOT_NARRATE_NAME"];
    game.data.board = [
      {
        index: 0,
        answer: "DO_NOT_NARRATE_BOARD_LABEL",
        aliases: ["DO_NOT_NARRATE_ALIAS"],
        matched: true,
      },
    ];
    for (const cue of ["question", "correct"]) {
      const narration = getFeudNarration(game, cue);
      expect(narration).not.toContain("DO_NOT_NARRATE");
      expect(narration).not.toMatch(/surveyed|hundred people|100 people/i);
    }
    game.data.board = [{ index: 0, answer: "", matched: false }];
    game.data.lastGuess = "A failed guess is not a correct answer";
    expect(() => getFeudNarration(game, "correct")).toThrow(/phase/);
    game.data.extras = ["DO_NOT_NARRATE_ACCEPTED_GUESS"];
    expect(getFeudNarration(game, "correct")).not.toContain("DO_NOT_NARRATE");
  });
  it("allowlists cues and rejects cues outside their real public phase", () => {
    const game = publicGame();
    for (const cue of FEUD_NARRATION_CUES)
      expect(parseFeudNarrationCue(cue)).toBe(cue);
    expect(() => parseFeudNarrationCue("arbitrary caller text")).toThrow(
      /Unsupported/,
    );
    expect(() => getFeudNarration(game, "intro")).toThrow(/phase/);
    expect(() => getFeudNarration(game, "strike")).toThrow(/phase/);
    expect(() => getFeudNarration(game, "steal")).toThrow(/phase/);
    expect(() => getFeudNarration(game, "reveal")).toThrow(/phase/);
    game.phase = "briefing";
    expect(getFeudNarration(game, "intro")).toContain("Party Feud");
    expect(() => getFeudNarration(game, "question")).toThrow(/phase/);
    game.phase = "playing";
    game.data.strikes = 3;
    game.data.steal = true;
    expect(getFeudNarration(game, "strike")).toContain("Keep going");
    expect(getFeudNarration(game, "steal")).toContain("one guess");
    game.phase = "locked";
    expect(getFeudNarration(game, "question")).toContain(
      String(game.data.prompt),
    );
    expect(() => getFeudNarration(game, "steal")).toThrow(/phase/);
    game.phase = "reveal";
    expect(getFeudNarration(game, "reveal")).toContain("house points");
    game.phase = "results";
    expect(getFeudNarration(game, "results")).toContain("both teams");
    expect(() => getFeudNarration(game, "question")).toThrow(/phase/);
    expect(() =>
      getFeudNarration({ ...game, id: "trivia" }, "results"),
    ).toThrow(/unavailable/);
  });
  it("binds the opaque prompt token to instance, round, item, and the actual public text", () => {
    const game = { ...publicGame(), instanceId: "instance-one" };
    const token = getFeudPromptId(game);
    expect(token).toMatch(/^p-[a-f0-9]{16}$/);
    expect(getFeudPromptId({ ...game, scores: { "team:0": 50 } })).toBe(token);
    expect(getFeudPromptId({ ...game, round: 2 })).not.toBe(token);
    expect(getFeudPromptId({ ...game, instanceId: "instance-two" })).not.toBe(
      token,
    );
    expect(
      getFeudPromptId({ ...game, data: { ...game.data, itemId: "f2" } }),
    ).not.toBe(token);
    expect(
      getFeudPromptId({
        ...game,
        data: { ...game.data, prompt: "A new question?" },
      }),
    ).not.toBe(token);
    expect(() => getFeudPromptId({ ...game, data: {} })).toThrow(/unavailable/);
  });
});
