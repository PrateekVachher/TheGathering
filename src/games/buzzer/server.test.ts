import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import type { GameContext, GameState, Player } from "../../shared/types";
import { buzzerQuestion, buzzerQuestions } from "./content";
import { getBuzzerPhoto, module } from "./server";

const players: Player[] = Array.from({ length: 12 }, (_, i) => ({
  id: `p${i}`,
  name: `Player ${i}`,
  team: i % 2,
  connected: true,
  approved: true,
  pending: false,
}));
function ctx(
  index: number | null = null,
  role: GameContext["role"] = "host",
): GameContext {
  return {
    players,
    actor: index === null ? null : players[index]!,
    role,
    now: 0,
    random: () => 0,
  };
}
function start(category = "math") {
  let state = module.create(ctx(), []);
  state = module.command(
    state,
    { type: "category", data: { category } },
    ctx(),
  );
  return module.command(state, { type: "begin" }, ctx());
}
function buzz(state: GameState, index: number) {
  return module.command(
    state,
    { type: "buzz", data: { questionId: state.data.questionId } },
    ctx(index, "player"),
  );
}
function judge(state: GameState, correct: boolean) {
  const data = module.project(state, ctx()).data;
  return module.command(
    state,
    {
      type: "judge",
      data: {
        questionId: data.questionId,
        playerId: data.buzzPlayerId,
        correct,
      },
    },
    ctx(),
  );
}
describe("Buzz Battle rules", () => {
  it("locks the first buzz from any teammate and acknowledges other taps without changing its owner", () => {
    const state = start();
    buzz(state, 10);
    for (const index of [0, 1, 2, 11]) buzz(state, index);
    const data = module.project(state, ctx()).data;
    expect(data.buzzPlayerId).toBe("p10");
    expect(data.buzzTeam).toBe(0);
    expect(state.phase).toBe("locked");
    expect(state.scores).toEqual({ "team:0": 0, "team:1": 0 });
    judge(state, true);
    expect(state.scores).toEqual({ "team:0": 100, "team:1": 0 });
    expect(() => judge(state, true)).toThrow();
    expect(state.scores["team:0"]).toBe(100);
  });
  it("deducts 50, blocks the entire wrong team, and allows one opposing rebound", () => {
    const state = start();
    buzz(state, 0);
    judge(state, false);
    expect(state.phase).toBe("playing");
    expect(state.scores["team:0"]).toBe(-50);
    expect(state.data.stage).toBe(1);
    expect(() => buzz(state, 2)).toThrow(/already answered/);
    buzz(state, 11);
    judge(state, true);
    expect(state.phase).toBe("reveal");
    expect(state.scores).toEqual({ "team:0": -50, "team:1": 100 });
  });
  it("reveals after both teams miss and never gives a timed-out or skipped question phantom points", () => {
    const state = start();
    buzz(state, 0);
    judge(state, false);
    buzz(state, 1);
    judge(state, false);
    expect(state.phase).toBe("reveal");
    expect(state.scores).toEqual({ "team:0": -50, "team:1": -50 });
    const old = state.data.questionId;
    module.command(state, { type: "next" }, ctx());
    expect(state.phase).toBe("briefing");
    module.command(state, { type: "begin" }, ctx());
    expect(state.data.questionId).not.toBe(old);
    module.command(state, { type: "timeout" }, ctx());
    expect(state.phase).toBe("reveal");
    expect(state.scores).toEqual({ "team:0": -50, "team:1": -50 });
  });
  it("rejects spectators, stale question taps, player judging and starts without a connected buzzer on both teams", () => {
    const state = start();
    expect(() =>
      module.command(
        state,
        { type: "buzz", data: { questionId: state.data.questionId } },
        ctx(0, "display"),
      ),
    ).toThrow(/Join a team/);
    expect(() =>
      module.command(
        state,
        { type: "buzz", data: { questionId: "old" } },
        ctx(0, "player"),
      ),
    ).toThrow(/different question/);
    buzz(state, 0);
    expect(() =>
      module.command(
        state,
        { type: "judge", data: { correct: true } },
        ctx(0, "player"),
      ),
    ).toThrow(/host/);
    const offline = {
      ...ctx(),
      players: players.map((p) => ({ ...p, connected: p.team === 0 })),
    };
    expect(() =>
      module.command(module.create(offline, []), { type: "begin" }, offline),
    ).toThrow(/each team/);
  });
  it("keeps answers and identifying photo credits off phones and TV until reveal", () => {
    const state = start("faces");
    const question = buzzerQuestion(String(state.data.questionId))!;
    const photo = getBuzzerPhoto(state, question.id);
    expect(photo && existsSync(photo)).toBe(true);
    expect(getBuzzerPhoto(state, "face-that-was-not-dealt")).toBeNull();
    for (const role of ["display", "player"] as const) {
      const view = module.project(state, ctx(0, role));
      expect(view.data).not.toHaveProperty("answer");
      expect(view.data).not.toHaveProperty("credit");
      expect(JSON.stringify(view)).not.toContain(question.answer);
    }
    expect(module.project(state, ctx()).data.answer).toBe(question.answer);
    module.command(state, { type: "reveal" }, ctx());
    const revealed = module.project(state, ctx(null, "display"));
    expect(revealed.data.answer).toBe(question.answer);
    expect(revealed.data.credit).toBeTruthy();
    module.command(state, { type: "next" }, ctx());
    expect(getBuzzerPhoto(state, question.id)).toBeNull();
  });
  it("balances the mixed deck across all four kinds without repeating questions", () => {
    let seed = 41;
    const context = {
      ...ctx(),
      random: () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 2 ** 32;
      },
    };
    const state = module.create(context, []);
    state.rounds = 12;
    const ids = new Set<string>(),
      categories = new Set<string>();
    for (let i = 0; i < 12; i++) {
      module.command(state, { type: "begin" }, context);
      const question = buzzerQuestion(String(state.data.questionId))!;
      ids.add(question.id);
      categories.add(question.category);
      module.command(state, { type: "reveal" }, context);
      module.command(state, { type: "next" }, context);
    }
    expect(ids.size).toBe(12);
    expect(categories).toEqual(new Set(["math", "faces", "riddles", "trivia"]));
    expect(new Set(buzzerQuestions.map((q) => q.id)).size).toBe(
      buzzerQuestions.length,
    );
  });
});
