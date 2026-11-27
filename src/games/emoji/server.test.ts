import { expect, it } from "vitest";
import { module } from "./server";
import { clues } from "./content";
import { act, host, quizContract } from "../trivia/test-kit";

quizContract(module);
it("ships thirty-six or more unique emoji clues and recognizes curated aliases", () => {
  expect(clues.length).toBeGreaterThanOrEqual(36);
  expect(new Set(clues.map((clue) => clue.id)).size).toBe(clues.length);
  const state = module.create(host, []);
  act(module, state, "begin");
  act(module, state, "submit", { answer: clues[0]!.aliases[0]!, team: 0 });
  act(module, state, "reveal");
  expect(state.scores["team:0"]).toBe(1);
});
