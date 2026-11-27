import { describe, expect, it } from "vitest";
import { normalize } from "../shared/types";
import { module as trivia } from "./trivia/server";
import { questions } from "./trivia/content";
import { module as emoji } from "./emoji/server";
import { clues } from "./emoji/content";
import { module as categories } from "./categories/server";
import { rounds } from "./categories/content";
import { module as feud } from "./feud/server";
import { boards } from "./feud/content";
import { module as predict } from "./predict/server";
import { module as bluff } from "./bluff/server";
import { facts } from "./bluff/content";
import { act, display, host, player } from "./trivia/test-kit";

describe("authored bank round trips", () => {
  for (const [module, items] of [
    [trivia, questions],
    [emoji, clues],
  ] as const) {
    it(`${module.id}: every answer and alias survives private selection and scores in a real round`, () => {
      for (const item of items) {
        const others = items
          .filter((other) => other.id !== item.id)
          .map((other) => `${module.id}:${other.id}`);
        for (const answer of new Set([item.answer, ...item.aliases])) {
          const state = module.create(host, others);
          state.rounds = 1;
          expect(state.data.itemId).toBe(item.id);
          expect(module.project(state, display).data.answer).toBeUndefined();
          expect(module.project(state, host).data.aliases).toBeUndefined();
          expect(module.project(state, host).data.source).toBeUndefined();
          act(module, state, "begin");
          act(module, state, "submit", { answer, team: 0 }, player(0));
          act(module, state, "timeout");
          act(module, state, "reveal");
          expect(state.scores["team:0"], `${item.id}: ${answer}`).toBe(1);
          act(module, state, "next");
          expect(state.phase).toBe("results");
        }
      }
    });
  }

  it("each category sheet's private feasibility examples can actually earn full points", () => {
    for (const sheet of rounds) {
      const state = categories.create(
        host,
        rounds
          .filter((other) => other.id !== sheet.id)
          .map((other) => `categories:${other.id}`),
      );
      expect(state.data.itemId).toBe(sheet.id);
      expect(categories.project(state, host).data.examples).toBeUndefined();
      act(categories, state, "begin");
      act(categories, state, "submit", { team: 0, answers: sheet.examples });
      act(categories, state, "timeout");
      act(categories, state, "reveal");
      expect(state.scores["team:0"], sheet.id).toBe(sheet.categories.length);
    }
  });

  it("new Feud boards have six distinct answer owners and every alias resolves to its intended slot", () => {
    for (const board of boards.slice(30)) {
      expect(board.answers).toHaveLength(6);
      expect(
        board.answers.reduce((sum, answer) => sum + answer.points, 0),
      ).toBe(100);
      const owners = new Map<string, number>();
      for (const [index, answer] of board.answers.entries()) {
        for (const alias of [answer.label, ...answer.aliases]) {
          const key = normalize(alias);
          expect(key).not.toBe("");
          expect(owners.get(key) ?? index).toBe(index);
          owners.set(key, index);
          const state = feud.create(
            host,
            boards
              .filter((other) => other.id !== board.id)
              .map((other) => `feud:${other.id}`),
          );
          act(feud, state, "set-mode", { mode: "player" });
          act(feud, state, "begin");
          expect(feud.project(state, host).data.gmBoard).toBeUndefined();
          act(feud, state, "guess", { team: 0, answer: alias });
          expect(state.data.revealed, `${board.id}: ${alias}`).toEqual([index]);
          expect(state.data.bank).toBe(answer.points);
        }
      }
    }
  });

  it("all prediction pairs are distinct playable choices and keep individual votes private", () => {
    const seen = new Set<string>();
    let used: string[] = [];
    for (;;) {
      let state;
      try {
        state = predict.create(host, used);
      } catch (error) {
        expect(String(error)).toMatch(/every room prediction/i);
        break;
      }
      used = [...used, ...state.used];
      const choices = predict.project(state, display).data.choices as string[];
      expect(choices).toHaveLength(2);
      expect(normalize(choices[0]!)).not.toBe(normalize(choices[1]!));
      const key = [...choices].map(normalize).sort().join("|");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      act(predict, state, "begin");
      act(predict, state, "submit", { choice: 0, prediction: 0 }, player(0));
      expect(predict.project(state, display).data.tally).toBeUndefined();
      act(predict, state, "timeout");
      act(predict, state, "reveal");
      expect(state.scores[host.actor!.id]).toBe(1);
    }
  });

  it("new sourced Bluff facts keep the truth marker private and score a complete write/vote round", () => {
    const seen = new Set<string>();
    for (let index = 30; index < facts.length; index++) {
      const fact = facts[index]!;
      expect(seen.has(normalize(fact.q))).toBe(false);
      seen.add(normalize(fact.q));
      expect(fact.source).toMatch(/^https:\/\//);
      const state = bluff.create(
        host,
        facts.flatMap((_, other) =>
          other === index ? [] : [`bluff:${other}`],
        ),
      );
      state.rounds = 1;
      expect(bluff.project(state, display).data.answer).toBeUndefined();
      act(bluff, state, "begin");
      for (const person of host.players)
        act(
          bluff,
          state,
          "submit",
          { answer: `A plausible fake from ${person.name}` },
          { ...host, role: "player", actor: person },
        );
      const truth = (
        state.data.options as { id: string; truth: boolean }[]
      ).find((option) => option.truth)!;
      expect(bluff.project(state, display).data.options).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ truth: true })]),
      );
      for (const person of host.players)
        act(
          bluff,
          state,
          "vote",
          { option: truth.id },
          { ...host, role: "player", actor: person },
        );
      act(bluff, state, "reveal");
      expect(bluff.project(state, display).data.answer).toBe(fact.a);
      expect(Object.values(state.scores)).toEqual([2, 2, 2, 2]);
      act(bluff, state, "next");
      expect(state.phase).toBe("results");
    }
  });
});
