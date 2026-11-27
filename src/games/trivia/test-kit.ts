import { describe, expect, it } from "vitest";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Player,
} from "../../shared/types";

export const roster: Player[] = [
  {
    id: "a",
    name: "Amber",
    team: 0,
    connected: true,
    approved: true,
    pending: false,
  },
  {
    id: "b",
    name: "Basil",
    team: 1,
    connected: true,
    approved: true,
    pending: false,
  },
  {
    id: "c",
    name: "Cedar",
    team: 0,
    connected: true,
    approved: true,
    pending: false,
  },
  {
    id: "d",
    name: "Dove",
    team: 1,
    connected: true,
    approved: true,
    pending: false,
  },
];
export const host: GameContext = {
  role: "host",
  actor: roster[0]!,
  players: roster,
  random: () => 0,
  now: 1,
};
export const display: GameContext = { ...host, role: "display", actor: null };
export const player = (team: number): GameContext => ({
  ...host,
  role: "player",
  actor: roster.find((person) => person.team === team)!,
});
export const act = (
  module: GameModule,
  state: GameState,
  type: string,
  data?: Data,
  ctx = host,
) => module.command(state, { type, ...(data ? { data } : {}) }, ctx);

export function quizContract(module: GameModule) {
  describe(`${module.id} private-answer contract`, () => {
    it("plays two full rounds, accepts alternatives, scores once, and finishes", () => {
      const state = module.create(host, []);
      state.rounds = 2;
      expect(state.phase).toBe("briefing");
      expect(state.round).toBe(1);
      expect(() => act(module, state, "submit", { answer: "early" })).toThrow(
        /briefing/,
      );
      act(module, state, "begin");
      act(
        module,
        state,
        "submit",
        { answer: String(state.data.answer), team: 0 },
        player(0),
      );
      expect(module.project(state, player(1)).data.ownAnswer).toBe("");
      expect(module.project(state, display).data.submissions).toEqual({});
      act(
        module,
        state,
        "submit",
        { answer: "a definitely different answer", team: 1 },
        player(1),
      );
      expect(state.phase).toBe("locked");
      expect(state.scores).toEqual({ "team:0": 0, "team:1": 0 });
      expect(module.project(state, host).data.answer).toBeUndefined();
      act(module, state, "accept", { team: 1, correct: true });
      act(module, state, "reveal");
      expect(state.scores).toEqual({ "team:0": 1, "team:1": 1 });
      act(module, state, "reveal");
      act(module, state, "accept", { team: 1, correct: true });
      expect(state.scores["team:1"]).toBe(1);
      act(module, state, "accept", { team: 1, correct: false });
      expect(state.scores["team:1"]).toBe(0);
      const first = state.data.itemId;
      act(module, state, "next");
      expect(state.round).toBe(2);
      expect(state.data.itemId).not.toBe(first);
      act(module, state, "timeout");
      expect(state.phase).toBe("locked");
      expect(module.project(state, host).data.answer).toBeUndefined();
      expect(() =>
        act(module, state, "submit", { answer: "late", team: 1 }),
      ).toThrow(/locked/);
      act(module, state, "reveal");
      expect(state.scores["team:0"]).toBe(1);
      act(module, state, "next");
      expect(state.phase).toBe("results");
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    });
    it("hides the key from the playing host and display and enforces teams/host authority", () => {
      const state = module.create(host, []);
      state.data.answer = "UNREVEALED_PRIVATE_KEY_8421";
      state.data.aliases = ["UNREVEALED_ALIAS_3927"];
      for (const ctx of [host, display, player(0), player(1)]) {
        expect(JSON.stringify(module.project(state, ctx))).not.toContain(
          "UNREVEALED_",
        );
        expect(module.project(state, ctx).data.source).toBeUndefined();
      }
      expect(() => act(module, state, "begin", {}, player(0))).toThrow(/host/);
      act(module, state, "begin");
      expect(() =>
        act(module, state, "submit", { answer: "x", team: 1 }, player(0)),
      ).toThrow(/own team/);
      expect(() =>
        act(module, state, "submit", { answer: "x", team: 2 }),
      ).toThrow(/team/);
      expect(() =>
        act(module, state, "submit", { answer: "x" }, display),
      ).toThrow();
      act(module, state, "submit", { answer: "private team one", team: 0 });
      const otherView = module.project(state, player(1));
      expect(JSON.stringify(otherView)).not.toContain("private team one");
      expect(() =>
        act(module, state, "submit", { answer: "again", team: 0 }),
      ).toThrow(/already/);
      expect(() => act(module, state, "timeout", {}, player(0))).toThrow(
        /host/,
      );
      expect(() => act(module, state, "reveal", {}, player(0))).toThrow(/host/);
    });
  });
}
