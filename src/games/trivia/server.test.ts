import { describe, expect, it } from "vitest";
import { module } from "./server";
import { questions } from "./content";
import { act, host, quizContract } from "./test-kit";

quizContract(module);
describe("trivia content", () => {
  it("ships at least sixty original questions with private authoring sources and unique ids", () => {
    expect(questions.length).toBeGreaterThanOrEqual(60);
    expect(new Set(questions.map((question) => question.id)).size).toBe(
      questions.length,
    );
    for (const question of questions) {
      expect(question.prompt.length).toBeGreaterThan(15);
      expect(question.answer).not.toBe("");
      expect(question.source.url).toMatch(/^https:\/\//);
      expect(question.source.publisher).not.toBe("");
    }
  });
  it("does not repeat until exhausted, then clearly flags a new shuffle", () => {
    const state = module.create(
      host,
      questions.map((question) => `trivia:${question.id}`),
    );
    expect(state.data.exhausted).toBe(true);
    expect(state.used).toHaveLength(1);
    act(module, state, "begin");
    act(module, state, "reveal");
    expect(module.project(state, host).data.source).toBeUndefined();
  });
});
