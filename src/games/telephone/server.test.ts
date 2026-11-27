import { describe, expect, it } from "vitest";
import type { Data, GameContext, GameState, Player } from "../../shared/types";
import { MAX_POINTS, MAX_STROKES } from "../drawing/ink";
import { starters } from "./content";
import { module, routeChain, stageKind } from "./server";

const roster = (count: number): Player[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `p${index}`,
    name: `Player ${index + 1}`,
    team: index % 2,
    connected: true,
    approved: true,
    pending: false,
  }));
const context = (
  players = roster(3),
  actor: Player | null = null,
  role: GameContext["role"] = "host",
): GameContext => ({ players, actor, role, now: 1000, random: () => 0 });
function act(state: GameState, type: string, data?: Data, ctx = context()) {
  return module.command(structuredClone(state), { type, data }, ctx);
}
const stroke = {
  id: "ink-1",
  color: "#35243d",
  width: 4,
  points: [
    { x: 0.2, y: 0.1 },
    { x: 0.8, y: 0.7 },
  ],
};
const submission = (stage: number, index: number): Data =>
  stage % 2 === 1
    ? {
        stage,
        kind: "drawing",
        strokes: [{ ...stroke, id: `stage-${stage}-player-${index}` }],
      }
    : {
        stage,
        kind: stage === 0 ? "phrase" : "description",
        text: `Private contribution ${stage} by ${index}`,
      };
function complete(players: Player[]): GameState {
  const ctx = context(players);
  let state = act(module.create(ctx, []), "begin", undefined, ctx);
  for (let stage = 0; stage < players.length; stage++) {
    for (let index = 0; index < players.length; index++) {
      state = act(
        state,
        "submit",
        submission(stage, index),
        context(players, players[index]!, index === 0 ? "host" : "player"),
      );
    }
    if (stage < players.length - 1)
      state = act(state, "advance", undefined, ctx);
  }
  return state;
}

describe("Doodle Telephone", () => {
  it("ships at least 40 unique starter phrases", () => {
    expect(starters.length).toBeGreaterThanOrEqual(40);
    expect(new Set(starters.map((starter) => starter.text)).size).toBe(
      starters.length,
    );
  });

  it.each([3, 4, 5, 6, 12])(
    "routes a fixed %i-person chain through every participant exactly once with correct parity",
    (count) => {
      const players = roster(count);
      let state = complete(players);
      expect(state.phase).toBe("locked");
      expect(state.data.complete).toBe(true);
      expect(
        module.project(state, context(players)).data.gallery,
      ).toBeUndefined();
      state = act(state, "reveal", undefined, context(players));
      const gallery = module.project(state, context(players, null, "display"))
        .data.gallery;
      expect(gallery).toBeInstanceOf(Array);
      if (!Array.isArray(gallery)) throw new Error("Expected story gallery");
      expect(gallery).toHaveLength(count);
      for (let index = 0; index < count; index++) {
        expect(gallery[index]).toMatchObject({
          steps: Array.from({ length: count }, (_, stage) => ({
            authorId: players[(index + stage) % count]!.id,
            stage,
            kind: stageKind(stage),
          })),
        });
      }
      expect(state.scores).toEqual({});
    },
  );

  it("gives each person only the immediately previous contribution, never full chains or a host answer key", () => {
    const players = roster(3);
    const ctx = context(players);
    let state = act(module.create(ctx, []), "begin");
    const starterView = module.project(
      state,
      context(players, players[0]!, "player"),
    );
    expect(starterView.data.assignment).toMatchObject({
      kind: "phrase",
      suggestion: starters[0]!.text,
    });
    expect(starterView.data.chains).toBeUndefined();
    for (let index = 0; index < 3; index++)
      state = act(
        state,
        "submit",
        submission(0, index),
        context(players, players[index]!, "player"),
      );
    expect(
      module.project(state, context(players)).data.assignment,
    ).toBeUndefined();
    expect(
      module.project(state, context(players, players[0]!, "display")).data
        .assignment,
    ).toBeUndefined();
    state = act(state, "advance");
    const privateView = module.project(
      state,
      context(players, players[0]!, "player"),
    );
    expect(privateView.data.assignment).toMatchObject({
      previous: { text: "Private contribution 0 by 2" },
    });
    expect(JSON.stringify(privateView)).not.toContain(
      "Private contribution 0 by 1",
    );
    for (let index = 0; index < 3; index++)
      state = act(
        state,
        "submit",
        submission(1, index),
        context(players, players[index]!, "player"),
      );
    state = act(state, "advance");
    const finalAssignment = module.project(
      state,
      context(players, players[0]!, "player"),
    ).data.assignment;
    expect(finalAssignment).toMatchObject({ previous: { kind: "drawing" } });
    expect(JSON.stringify(finalAssignment)).not.toContain(
      "Private contribution 0",
    );
    const newcomer = { ...roster(1)[0]!, id: "late" };
    expect(
      module.project(state, context([...players, newcomer], newcomer, "player"))
        .data.assignment,
    ).toBeUndefined();
    expect(() =>
      act(
        state,
        "submit",
        submission(2, 0),
        context([...players, newcomer], newcomer, "player"),
      ),
    ).toThrow(/frozen/i);
  });

  it("accepts each stage submission exactly once, including a delayed retry after passing", () => {
    const players = roster(3);
    const ctx = context(players);
    let state = act(module.create(ctx, []), "begin");
    state = act(
      state,
      "submit",
      submission(0, 0),
      context(players, players[0]!, "host"),
    );
    const once = structuredClone(state);
    state = act(
      state,
      "submit",
      { ...submission(0, 0), text: "Attempt to replace the first submission" },
      context(players, players[0]!, "player"),
    );
    expect(state).toEqual(once);
    expect(() => act(state, "advance")).toThrow();
    for (const index of [1, 2])
      state = act(
        state,
        "submit",
        submission(0, index),
        context(players, players[index]!, "player"),
      );
    expect(state.phase).toBe("locked");
    state = act(state, "advance");
    const beforeRetry = structuredClone(state);
    state = act(
      state,
      "submit",
      submission(0, 0),
      context(players, players[0]!, "player"),
    );
    expect(state).toEqual(beforeRetry);
    expect(() =>
      act(
        state,
        "submit",
        submission(1, 0),
        context(players, { ...players[0]!, pending: true }, "player"),
      ),
    ).toThrow(/roster/i);
    expect(() => act(state, "reveal")).toThrow(/every pass/i);
  });

  it("locks safely on timeout and makes absent-player blanks an explicit host action", () => {
    const players = roster(3);
    let state = act(module.create(context(players), []), "begin");
    state = act(
      state,
      "submit",
      submission(0, 0),
      context(players, players[0]!, "player"),
    );
    const offline = players.map((player) => ({ ...player, connected: false }));
    state = act(state, "timeout", undefined, context(offline));
    expect(state.phase).toBe("locked");
    expect(state.data.ready).toBe(false);
    expect(module.project(state, context(offline)).data.skipped).toBe(0);
    expect(() =>
      act(
        state,
        "submit",
        submission(0, 1),
        context(players, players[1]!, "player"),
      ),
    ).toThrow(/locked/i);
    expect(() =>
      act(
        state,
        "skip",
        { playerId: "p1" },
        context(players, players[0]!, "player"),
      ),
    ).toThrow(/host/i);
    expect(() => act(state, "advance")).toThrow(/blanks/i);
    state = act(state, "resume");
    state = act(state, "skip", { playerId: "p1" });
    state = act(state, "skip", { playerId: "p1" });
    expect(module.project(state, context()).data.skipped).toBe(1);
    state = act(state, "skip-missing");
    expect(state.phase).toBe("locked");
    expect(state.data.ready).toBe(true);
    expect(module.project(state, context()).data.skipped).toBe(2);
    state = act(state, "advance");
    expect(
      module.project(state, context(players, players[2]!, "player")).data
        .assignment,
    ).toMatchObject({ previous: { skipped: true } });
  });

  it("rejects oversized or malformed drawings, empty drawings, and wrong stage kinds", () => {
    const players = roster(3);
    let state = act(module.create(context(players), []), "begin");
    expect(() =>
      act(
        state,
        "submit",
        { stage: 0, kind: "drawing", strokes: [stroke] },
        context(players, players[0]!, "player"),
      ),
    ).toThrow(/requested/i);
    state = act(state, "skip-missing");
    state = act(state, "advance");
    const ctx = context(players, players[0]!, "player");
    expect(() =>
      act(state, "submit", { stage: 1, kind: "drawing", strokes: [] }, ctx),
    ).toThrow();
    expect(() =>
      act(
        state,
        "submit",
        {
          stage: 1,
          kind: "drawing",
          strokes: Array.from({ length: MAX_STROKES + 1 }, () => stroke),
        },
        ctx,
      ),
    ).toThrow();
    expect(() =>
      act(
        state,
        "submit",
        {
          stage: 1,
          kind: "drawing",
          strokes: [
            {
              ...stroke,
              points: Array.from({ length: MAX_POINTS + 1 }, () => ({
                x: 0,
                y: 0,
              })),
            },
          ],
        },
        ctx,
      ),
    ).toThrow();
    expect(() =>
      act(
        state,
        "submit",
        {
          stage: 1,
          kind: "drawing",
          strokes: [{ ...stroke, color: "javascript:bad" }],
        },
        ctx,
      ),
    ).toThrow();
  });

  it("requires the complete gallery before next, keeps the frozen roster, preserves no scores, and finishes", () => {
    const players = roster(3);
    let state = complete(players);
    state = act(state, "reveal");
    expect(() => act(state, "next")).toThrow(/gallery/i);
    for (let index = 0; index < 3; index++) state = act(state, "gallery-next");
    const previousUsed = [...state.used];
    state = act(
      state,
      "next",
      undefined,
      context([...players, { ...players[0]!, id: "late" }]),
    );
    expect([state.phase, state.round, state.rounds]).toEqual([
      "briefing",
      2,
      3,
    ]);
    expect(module.project(state, context()).data.participants).toHaveLength(3);
    expect(state.used).toHaveLength(6);
    expect(state.used.slice(3).some((id) => previousUsed.includes(id))).toBe(
      false,
    );
    state.round = state.rounds;
    state = act(state, "begin");
    for (let stage = 0; stage < 3; stage++) {
      state = act(state, "skip-missing");
      if (stage < 2) state = act(state, "advance");
    }
    state = act(state, "reveal");
    for (let index = 0; index < 3; index++) state = act(state, "gallery-next");
    state = act(state, "next");
    expect(state.phase).toBe("results");
    expect(state.scores).toEqual({});
  });

  it("requires more than two players digitally and offers an honest paper-only lifecycle", () => {
    const players = roster(2);
    const ctx = context(players);
    let state = module.create(ctx, []);
    expect(() => act(state, "begin", undefined, ctx)).toThrow(
      /at least three/i,
    );
    state = act(state, "mode", { mode: "paper" }, ctx);
    state = act(state, "begin", undefined, ctx);
    expect(() => act(state, "paper-complete", undefined, ctx)).toThrow(
      /every paper pass/i,
    );
    expect(() =>
      act(
        state,
        "submit",
        submission(0, 0),
        context(players, players[0]!, "player"),
      ),
    ).toThrow(/physical sheets/i);
    state = act(state, "paper-pass", undefined, ctx);
    state = act(state, "paper-complete", undefined, ctx);
    state = act(state, "reveal", undefined, ctx);
    for (let index = 0; index < 2; index++)
      state = act(state, "gallery-next", undefined, ctx);
    state.rounds = 1;
    state = act(state, "next", undefined, ctx);
    expect(state.phase).toBe("results");
  });

  it("restricts all lifecycle and routing controls to the host", () => {
    const state = module.create(context(), []);
    for (const type of [
      "begin",
      "reveal",
      "next",
      "timeout",
      "advance",
      "skip-missing",
      "skip",
      "resume",
      "paper-pass",
      "paper-complete",
      "gallery-next",
      "mode",
    ]) {
      expect(() =>
        act(
          state,
          type,
          undefined,
          context(roster(3), roster(3)[0]!, "player"),
        ),
      ).toThrow(/host/i);
    }
    expect(() => act(state, "unknown")).toThrow(/unknown/i);
    expect(routeChain(0, 1, 3)).toBe(2);
  });
});
