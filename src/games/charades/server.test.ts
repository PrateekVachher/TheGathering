import { describe, expect, it } from "vitest";
import type { Data, GameContext, GameState, Player } from "../../shared/types";
import { prompts } from "./content";
import { module } from "./server";

const players: Player[] = ["Avery", "Bailey", "Cameron", "Dylan"].map(
  (name, index) => ({
    id: `p${index}`,
    name,
    team: index % 2,
    connected: false,
    approved: true,
    pending: false,
  }),
);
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

describe("Spotlight Charades", () => {
  it("ships at least 80 unique clean, original acting prompts", () => {
    expect(prompts.length).toBeGreaterThanOrEqual(80);
    expect(new Set(prompts.map((prompt) => prompt.text)).size).toBe(
      prompts.length,
    );
  });

  it("supports actor phones and a participating host without exposing the actor prompt to anyone else", () => {
    const state = act(module.create(host(), []), "begin");
    expect(module.project(state, host(players[0])).data.prompt).toBe(
      state.data.prompt,
    );
    expect(
      module.project(state, { ...host(players[0]), role: "player" }).data
        .prompt,
    ).toBe(state.data.prompt);
    for (const ctx of [
      host(),
      host(players[1]),
      { ...host(), role: "display" as const },
      { ...host(players[0]), role: "display" as const },
      { ...host({ ...players[0]!, approved: false }), role: "player" as const },
    ]) {
      expect(module.project(state, ctx).data.prompt).toBeUndefined();
      expect(module.project(state, ctx).data.history).toBeUndefined();
    }
  });

  it("has an explicit, reversible actor-only laptop reveal separate from the TV payload", () => {
    let state = act(module.create(host(), []), "begin");
    state = act(state, "laptop-reveal", { visible: true });
    expect(module.project(state, host()).data.prompt).toBe(state.data.prompt);
    expect(
      module.project(state, { ...host(), role: "display" }).data.prompt,
    ).toBeUndefined();
    state = act(state, "laptop-reveal", { visible: false });
    expect(module.project(state, host()).data.prompt).toBeUndefined();
    state = act(state, "laptop-reveal", { visible: true });
    state = act(state, "pass", { promptId: state.data.promptId! });
    expect(state.data.laptopVisible).toBe(false);
    expect(module.project(state, host()).data.prompt).toBeUndefined();
    state = act(state, "laptop-reveal", { visible: true });
    state = act(state, "timeout");
    expect(state.phase).toBe("locked");
    expect(module.project(state, host()).data.prompt).toBeUndefined();
  });

  it("scores idempotently, passes without penalty, rotates teams/actors, and preserves scores", () => {
    let state = module.create(host(), []);
    expect([state.phase, state.round, state.rounds]).toEqual([
      "briefing",
      1,
      3,
    ]);
    state = act(state, "begin");
    const first = state.data.promptId!;
    state = act(state, "correct", { promptId: first });
    state = act(state, "correct", { promptId: first });
    expect(state.scores).toEqual({ "team:0": 1, "team:1": 0 });
    const second = state.data.promptId!;
    state = act(state, "pass", { promptId: second });
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.promptId).not.toBe(second);
    state = act(act(state, "reveal"), "next");
    expect(state.data.actorId).toBe("p1");
    state = act(act(act(state, "begin"), "reveal"), "next");
    expect(state.data.actorId).toBe("p2");
    state = act(act(act(state, "begin"), "reveal"), "next");
    expect(state.phase).toBe("results");
    expect(state.scores["team:0"]).toBe(1);
  });

  it("enforces host commands, phase checks, and no-repeat selection", () => {
    const state = module.create(host(), [prompts[0]!.id]);
    expect(state.data.promptId).toBe(prompts[1]!.id);
    for (const type of [
      "begin",
      "timeout",
      "reveal",
      "next",
      "correct",
      "pass",
      "laptop-reveal",
    ]) {
      expect(() =>
        act(state, type, undefined, { ...host(players[0]), role: "player" }),
      ).toThrow(/host/i);
    }
    expect(() => act(state, "next")).toThrow(/briefing/i);
    expect(() => act(state, "unknown")).toThrow(/unknown/i);
    const locked = act(act(state, "begin"), "timeout");
    expect(() =>
      act(locked, "correct", { promptId: locked.data.promptId! }),
    ).toThrow(/locked/i);
  });
});
