import { describe, expect, it } from "vitest";
import { module as bluff } from "./bluff/server";
import { module as predict } from "./predict/server";
import { module as puzzle } from "./puzzle/server";
import { module as gratitude } from "./gratitude/server";
import type { GameContext, Player } from "../shared/types";
const players: Player[] = Array.from({ length: 3 }, (_, i) => ({
  id: `p${i}`,
  name: `Player ${i}`,
  team: i % 2,
  connected: true,
  approved: true,
  pending: false,
}));
const host: GameContext = {
  players,
  actor: players[0]!,
  role: "host",
  now: Date.now(),
  random: () => 0,
};
const actor = (i: number): GameContext => ({
  ...host,
  actor: players[i]!,
  role: "player",
});
describe("phone-first games", () => {
  it("keeps votes private and scores the majority without rewarding a tie", () => {
    let state = predict.create(host, []);
    state.rounds = 1;
    state = predict.command(state, { type: "begin" }, host);
    for (let i = 0; i < 3; i++)
      state = predict.command(
        state,
        {
          type: "submit",
          data: { choice: i === 2 ? 1 : 0, prediction: i === 2 ? 1 : 0 },
        },
        actor(i),
      );
    const view = predict.project(state, actor(1));
    expect(view.data).not.toHaveProperty("votes");
    expect(view.data).not.toHaveProperty("tally");
    state = predict.command(state, { type: "reveal" }, host);
    expect(state.scores).toEqual({ p0: 1, p1: 1 });
    expect(() => predict.command(state, { type: "reveal" }, host)).toThrow();
    state = predict.command(state, { type: "next" }, host);
    expect(state.phase).toBe("results");
  });
  it("hides the true answer, blocks self votes, combines duplicate bluffs, and scores once", () => {
    let state = bluff.create(host, []);
    state.rounds = 1;
    state = bluff.command(state, { type: "begin" }, host);
    state = bluff.command(
      state,
      { type: "submit", data: { answer: "Potato" } },
      actor(0),
    );
    state = bluff.command(
      state,
      { type: "submit", data: { answer: "Potato" } },
      actor(1),
    );
    state = bluff.command(
      state,
      { type: "submit", data: { answer: "Carrot" } },
      actor(2),
    );
    const view = bluff.project(state, actor(0)),
      serialized = JSON.stringify(view);
    expect(serialized).not.toContain('"truth"');
    expect(view.data).not.toHaveProperty("answer");
    const options = state.data.options as {
      id: string;
      answer: string;
      owners: string[];
      truth: boolean;
    }[];
    expect(options.filter((o) => o.answer === "Potato")).toHaveLength(1);
    const own = options.find((o) => o.answer === "Potato")!,
      truth = options.find((o) => o.truth)!;
    expect(() =>
      bluff.command(
        state,
        { type: "vote", data: { option: own.id } },
        actor(0),
      ),
    ).toThrow("own bluff");
    for (let i = 0; i < 3; i++)
      state = bluff.command(
        state,
        { type: "vote", data: { option: truth.id } },
        actor(i),
      );
    state = bluff.command(state, { type: "reveal" }, host);
    expect(state.scores).toEqual({ p0: 2, p1: 2, p2: 2 });
    expect(() => bluff.command(state, { type: "reveal" }, host)).toThrow();
  });
});
describe("low-pressure games", () => {
  it("solves a cooperative puzzle and gives useful feedback for a wrong answer", () => {
    let state = puzzle.create(host, []);
    state = puzzle.command(state, { type: "begin" }, host);
    state = puzzle.command(
      state,
      { type: "submit", data: { answer: "wrong" } },
      host,
    );
    expect(state.data.step).toBe(0);
    for (const answer of ["sunflower", "apple", "lemon", "thyme", "salt"])
      state = puzzle.command(state, { type: "submit", data: { answer } }, host);
    expect(state.phase).toBe("reveal");
    expect(puzzle.project(state, host).data.answer).toBe("salt");
    state = puzzle.command(state, { type: "next" }, host);
    expect(state.phase).toBe("results");
  });
  it("lets every person pass without scoring or elimination", () => {
    let state = gratitude.create(host, []);
    state.rounds = 1;
    state = gratitude.command(state, { type: "begin" }, host);
    for (let i = 0; i < 3; i++)
      state = gratitude.command(state, { type: "pass" }, host);
    expect(state.phase).toBe("reveal");
    expect(state.scores).toEqual({});
    expect(gratitude.command(state, { type: "next" }, host).phase).toBe(
      "results",
    );
  });
});
