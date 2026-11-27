import { describe, expect, it } from "vitest";
import { module } from "./server";
import { grids } from "./content";
import { act, display, host, player } from "../trivia/test-kit";

describe("word harvest", () => {
  it("plays a private full partition, awards one per correct group, and preserves scores through results", () => {
    const state = module.create(host, []);
    state.rounds = 2;
    const solution = grids[0]!.groups.map((group) => group.words);
    const wrong = [0, 1, 2, 3].map((index) =>
      solution.map((group) => group[index]!),
    );
    act(module, state, "begin");
    act(module, state, "submit", { team: 0, groups: solution }, player(0));
    expect(module.project(state, player(1)).data.submissions).toEqual({});
    expect(module.project(state, player(1)).data.ownGroups).toEqual([]);
    act(module, state, "submit", { team: 1, groups: wrong }, player(1));
    expect(state.phase).toBe("locked");
    expect(module.project(state, host).data.groups).toBeUndefined();
    act(module, state, "reveal");
    expect(state.scores).toEqual({ "team:0": 4, "team:1": 0 });
    expect(module.project(state, display).data.groups).toHaveLength(4);
    act(module, state, "reveal");
    expect(state.scores["team:0"]).toBe(4);
    const first = state.data.itemId;
    act(module, state, "next");
    expect(state.round).toBe(2);
    expect(state.data.itemId).not.toBe(first);
    act(module, state, "timeout");
    expect(state.phase).toBe("locked");
    expect(module.project(state, display).data.groups).toBeUndefined();
    act(module, state, "reveal");
    act(module, state, "next");
    expect(state.phase).toBe("results");
    expect(state.scores["team:0"]).toBe(4);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
  it("offers private friendly retries and public hints without exposing answer groups", () => {
    const state = module.create(host, []);
    act(module, state, "begin");
    act(
      module,
      state,
      "check",
      { team: 0, words: grids[0]!.groups[0]!.words },
      player(0),
    );
    expect(module.project(state, player(0)).data.feedback).toMatch(/fit/);
    expect(module.project(state, player(1)).data.feedback).toBe("");
    expect(state.phase).toBe("playing");
    act(module, state, "hint");
    expect(module.project(state, display).data.hints).toHaveLength(1);
    for (const ctx of [host, display, player(0)])
      expect(module.project(state, ctx).data.groups).toBeUndefined();
    expect(() => act(module, state, "hint", {}, player(0))).toThrow(/host/);
  });
  it("rejects foreign, repeated, incomplete and opposing-team partitions", () => {
    const state = module.create(host, []);
    const groups = grids[0]!.groups.map((group) => group.words);
    expect(() => act(module, state, "begin", {}, player(0))).toThrow(/host/);
    act(module, state, "begin");
    expect(() =>
      act(module, state, "submit", { team: 1, groups }, player(0)),
    ).toThrow(/own team/);
    expect(() =>
      act(module, state, "submit", {
        team: 0,
        groups: [groups[0]!, groups[0]!, groups[2]!, groups[3]!],
      }),
    ).toThrow(/exactly once/);
    expect(() =>
      act(module, state, "check", {
        team: 0,
        words: ["NO", "SUCH", "WORD", "HERE"],
      }),
    ).toThrow(/grid/);
    expect(() =>
      act(module, state, "submit", { team: 0, groups: groups.slice(0, 3) }),
    ).toThrow(/sixteen/);
    expect(() => act(module, state, "reveal", {}, player(0))).toThrow(/host/);
    act(module, state, "timeout");
    expect(() => act(module, state, "submit", { team: 0, groups })).toThrow(
      /locked/,
    );
  });
  it("ships twelve disjoint original grids of sixteen unique words", () => {
    expect(grids).toHaveLength(12);
    expect(new Set(grids.map((grid) => grid.id)).size).toBe(12);
    for (const grid of grids) {
      expect(grid.groups).toHaveLength(4);
      expect(new Set(grid.groups.flatMap((group) => group.words)).size).toBe(
        16,
      );
      expect(new Set(grid.groups.map((group) => group.label)).size).toBe(4);
      for (const group of grid.groups) {
        expect(group.words).toHaveLength(4);
        expect(group.hint.length).toBeGreaterThan(10);
      }
    }
  });
});
