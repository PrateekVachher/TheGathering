import { describe, expect, it } from "vitest";
import type { Data, GameContext, GameState, Player } from "../../shared/types";
import { words } from "./content";
import { module } from "./server";

const players: Player[] = ["Ari", "Bo", "Cleo", "Drew"].map((name, index) => ({
  id: `p${index}`,
  name,
  team: index % 2,
  connected: false,
  approved: true,
  pending: false,
}));
const host = (actor: Player | null = null): GameContext => ({
  players,
  actor,
  role: "host",
  now: 1000,
  random: () => 0,
});
function act(state: GameState, type: string, data?: Data, ctx = host()) {
  return module.command(structuredClone(state), { type, data }, ctx);
}

describe("Couch Clues", () => {
  it("keeps unique playable words across classic and themed decks", () => {
    expect(new Set(words.map((word) => word.text)).size).toBe(words.length);
    expect(new Set(words.map((word) => word.category))).toEqual(
      new Set([
        "foods",
        "animals",
        "places",
        "everyday",
        "movies",
        "icons",
        "chaos",
      ]),
    );
  });

  it("scores and passes without repeating or double-scoring a delayed click", () => {
    let state = act(module.create(host(), []), "begin");
    const original = state.data.promptId!;
    state = act(state, "correct", { promptId: original });
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.promptId).not.toBe(original);
    state = act(state, "correct", { promptId: original });
    expect(state.scores["team:0"]).toBe(1);
    const second = state.data.promptId!;
    state = act(state, "pass", { promptId: second });
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.passed).toBe(1);
    expect(new Set(state.used).size).toBe(state.used.length);
    expect(module.project(state, host()).data.history).toBeUndefined();
  });

  it("intentionally shows the TV word while keeping the playing host guesser’s controls blind", () => {
    const state = act(module.create(host(), []), "begin");
    expect(
      module.project(state, { ...host(), role: "display" }).data.word,
    ).toBe(state.data.word);
    expect(module.project(state, host(players[0])).data.word).toBeUndefined();
    expect(
      module.project(state, { ...host(players[0]), role: "player" }).data.word,
    ).toBeUndefined();
    expect(
      module.project(state, { ...host(players[2]), role: "player" }).data.word,
    ).toBe(state.data.word);
    expect(
      module.project(state, {
        ...host({ ...players[2]!, pending: true }),
        role: "player",
      }).data.word,
    ).toBeUndefined();
    const locked = act(state, "timeout");
    expect(locked.phase).toBe("locked");
    expect(module.project(locked, host(players[0])).data.word).toBeUndefined();
    expect(() =>
      act(locked, "correct", { promptId: locked.data.promptId! }),
    ).toThrow(/locked/i);
    expect(
      module.project(act(locked, "reveal"), host(players[0])).data.word,
    ).toBe(state.data.word);
  });

  it("runs without phones, alternates teams, rotates guessers, and reaches results", () => {
    let state = module.create(
      host(),
      words.slice(0, 3).map((word) => word.id),
    );
    expect(state.used).toHaveLength(4);
    expect(state.phase).toBe("briefing");
    state = act(state, "begin");
    expect(state.data.guesserId).toBe("p0");
    state = act(act(state, "reveal"), "next");
    expect(state.data.guesserId).toBe("p1");
    state = act(act(act(state, "begin"), "reveal"), "next");
    expect(state.data.guesserId).toBe("p2");
    state = act(act(act(state, "begin"), "reveal"), "next");
    expect(state.phase).toBe("results");
  });

  it("restricts every control to the host and requires valid phases", () => {
    const state = module.create(host(), []);
    for (const type of [
      "begin",
      "timeout",
      "reveal",
      "next",
      "correct",
      "pass",
    ]) {
      expect(() =>
        act(state, type, undefined, { ...host(players[0]), role: "player" }),
      ).toThrow(/host/i);
    }
    expect(() => act(state, "next")).toThrow(/briefing/i);
    expect(() => act(state, "unknown")).toThrow(/unknown/i);
  });

  it("ends gracefully on deck exhaustion without repeating a word or losing the last point", () => {
    let state = act(module.create(host(), []), "begin");
    state.used = words.map((word) => word.id);
    state = act(state, "correct", { promptId: state.data.promptId! });
    expect(state.phase).toBe("locked");
    expect(state.data.exhausted).toBe(true);
    expect(state.scores["team:0"]).toBe(1);
    state = act(act(state, "reveal"), "next");
    expect(state.phase).toBe("results");
  });
});
