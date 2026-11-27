import { describe, expect, it } from "vitest";
import { module } from "./server";
import { rounds } from "./content";
import { act, display, host, player } from "../trivia/test-kit";

describe("letter pantry", () => {
  it("locks private sheets, normalizes duplicates, adjudicates semantic duplicates, and scores only once", () => {
    const state = module.create(host, []);
    state.rounds = 2;
    expect(state.phase).toBe("briefing");
    act(module, state, "begin");
    act(
      module,
      state,
      "submit",
      { team: 0, answers: ["Carrot", "Canada", "Cat", "Chair", "Cycling"] },
      player(0),
    );
    expect(JSON.stringify(module.project(state, player(1)))).not.toContain(
      "Canada",
    );
    expect(JSON.stringify(module.project(state, display))).not.toContain(
      "Canada",
    );
    act(
      module,
      state,
      "submit",
      {
        team: 1,
        answers: ["carrot!", "Chile", "Cougar", "Candle", "Cycle riding"],
      },
      player(1),
    );
    expect(state.phase).toBe("locked");
    act(module, state, "judge", { team: 0, index: 2, valid: false });
    act(module, state, "duplicate", { index: 4, duplicate: true });
    expect(state.scores["team:0"]).toBe(0);
    act(module, state, "reveal");
    expect(state.scores).toEqual({ "team:0": 2, "team:1": 3 });
    act(module, state, "reveal");
    expect(state.scores["team:0"]).toBe(2);
    act(module, state, "judge", { team: 0, index: 2, valid: true });
    act(module, state, "judge", { team: 0, index: 2, valid: true });
    expect(state.scores["team:0"]).toBe(3);
    const first = state.data.itemId;
    act(module, state, "next");
    expect(state.data.itemId).not.toBe(first);
    expect(state.round).toBe(2);
    act(module, state, "timeout");
    expect(state.phase).toBe("locked");
    expect(module.project(state, display).data.sheets).toEqual({});
    act(module, state, "reveal");
    act(module, state, "next");
    expect(state.phase).toBe("results");
    expect(state.scores).toEqual({ "team:0": 3, "team:1": 3 });
  });
  it("rejects repeated answers within a sheet, blanks, and wrong letters even if marked valid", () => {
    const state = module.create(host, []);
    act(module, state, "begin");
    act(module, state, "submit", {
      team: 0,
      answers: ["Apple", "Canada", "Cat", "Cat", ""],
    });
    act(module, state, "timeout");
    act(module, state, "judge", { team: 0, index: 0, valid: true });
    act(module, state, "reveal");
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.points).toEqual({
      "0": [0, 1, 0, 0, 0],
      "1": [0, 0, 0, 0, 0],
    });
  });
  it("validates input sizes, team ownership, judging authority and lock state", () => {
    const state = module.create(host, []);
    expect(() => act(module, state, "begin", {}, player(0))).toThrow(/host/);
    act(module, state, "begin");
    expect(() =>
      act(
        module,
        state,
        "submit",
        { team: 1, answers: rounds[0]!.examples },
        player(0),
      ),
    ).toThrow(/own team/);
    expect(() =>
      act(module, state, "submit", { team: 0, answers: ["one"] }),
    ).toThrow(/5 answers/);
    expect(() =>
      act(module, state, "judge", { team: 0, index: 0, valid: true }),
    ).toThrow(/playing/);
    act(module, state, "timeout");
    expect(() =>
      act(module, state, "submit", { team: 0, answers: rounds[0]!.examples }),
    ).toThrow(/locked/);
    expect(() =>
      act(module, state, "duplicate", { index: 0, duplicate: true }, player(0)),
    ).toThrow(/host/);
    expect(() =>
      act(module, state, "duplicate", { index: 50, duplicate: true }),
    ).toThrow(/category/);
    expect(() => act(module, state, "reveal", {}, player(0))).toThrow(/host/);
  });
  it("ships at least eighteen feasible combinations with private reviewed examples", () => {
    expect(rounds.length).toBeGreaterThanOrEqual(18);
    expect(new Set(rounds.map((round) => round.id)).size).toBe(rounds.length);
    for (const round of rounds) {
      expect(round.examples).toHaveLength(round.categories.length);
      expect(new Set(round.examples).size).toBe(round.categories.length);
      expect(
        round.examples.every((answer) => answer.startsWith(round.letter)),
      ).toBe(true);
    }
    expect(
      module.project(module.create(host, []), host).data.examples,
    ).toBeUndefined();
  });
});
