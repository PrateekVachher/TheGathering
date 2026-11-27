import { describe, expect, it } from "vitest";
import type { Data, GameContext, GameState, Player } from "../../shared/types";
import { prompts } from "./content";
import { MAX_POINTS, MAX_STROKES, strokeSchema } from "./ink";
import { module } from "./server";

const players: Player[] = ["Alex", "Blair", "Casey", "Dev"].map(
  (name, index) => ({
    id: `p${index}`,
    name,
    team: index % 2,
    connected: true,
    approved: true,
    pending: false,
  }),
);
const host = (actor: Player | null = null, now = 1000): GameContext => ({
  players,
  actor,
  role: "host",
  now,
  random: () => 0,
});
const player = (index: number): GameContext => ({
  ...host(players[index]!),
  role: "player",
});
const display = (): GameContext => ({ ...host(), role: "display" });
function act(state: GameState, type: string, data?: Data, ctx = host()) {
  return module.command(structuredClone(state), { type, data }, ctx);
}
const stroke = (id = "s1") => ({
  id,
  color: "#35243d",
  width: 4,
  points: [
    { x: 0.1, y: 0.2 },
    { x: 0.8, y: 0.7 },
  ],
});

describe("Draw Together", () => {
  it("ships an original, nonempty prompt deck above the minimum", () => {
    expect(prompts.length).toBeGreaterThanOrEqual(80);
    expect(new Set(prompts.map((prompt) => prompt.text)).size).toBe(
      prompts.length,
    );
    expect(new Set(prompts.map((prompt) => prompt.id)).size).toBe(
      prompts.length,
    );
  });

  it("has a complete host-only lifecycle, fresh rounds, deterministic rotation, and results", () => {
    let state = module.create(host(), []);
    expect([state.phase, state.round, state.rounds]).toEqual([
      "briefing",
      1,
      3,
    ]);
    for (const type of ["begin", "reveal", "next", "timeout"]) {
      expect(() => act(state, type, undefined, player(0))).toThrow(/host/i);
    }
    expect(() => act(state, "next")).toThrow(/briefing/i);
    state = act(state, "begin");
    const first = state.data.prompt;
    state = act(state, "correct", { team: 0, promptId: state.data.promptId! });
    state = act(state, "timeout");
    expect(state.phase).toBe("locked");
    expect(module.project(state, display()).data.prompt).toBeUndefined();
    state = act(state, "reveal");
    state = act(state, "next");
    expect([state.phase, state.round]).toEqual(["briefing", 2]);
    expect(state.data.prompt).not.toBe(first);
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.drawers).toMatchObject([{ id: "p2" }, { id: "p3" }]);
    state.rounds = 2;
    state = act(act(act(state, "begin"), "reveal"), "next");
    expect(state.phase).toBe("results");
    expect(() => act(state, "invented")).toThrow(/unknown/i);
  });

  it("keeps prompts private while sending both live canvases to the TV and only team ink to phones", () => {
    let state = act(module.create(host(), []), "begin");
    state = act(state, "stroke", { stroke: stroke() }, player(0));
    expect(module.project(state, player(0)).data.prompt).toBe(
      state.data.prompt,
    );
    expect(module.project(state, player(1)).data.prompt).toBe(
      state.data.prompt,
    );
    expect(module.project(state, host(players[0])).data.prompt).toBe(
      state.data.prompt,
    );
    expect(module.project(state, player(2)).data.strokes).toHaveLength(1);
    for (const ctx of [
      player(2),
      player(3),
      host(),
      display(),
      { ...display(), actor: players[0]! },
    ]) {
      expect(module.project(state, ctx).data.prompt).toBeUndefined();
    }
    expect(module.project(state, player(1)).data.strokes).toEqual([]);
    expect(module.project(state, player(2)).data.canvases).toBeUndefined();
    expect(module.project(state, display()).data.strokes).toBeUndefined();
    expect(module.project(state, display()).data.canvases).toMatchObject([
      { strokes: [stroke()] },
      { strokes: [] },
    ]);
    state = act(state, "reveal");
    expect(module.project(state, display()).data.canvases).toMatchObject([
      { strokes: [stroke()] },
      { strokes: [] },
    ]);
  });

  it("needs only one connected device per team and skips offline names when selecting drawers", () => {
    const shared = {
      ...host(),
      players: players.map((p, i) => ({ ...p, connected: i >= 2 })),
    };
    const state = act(module.create(shared, []), "begin", undefined, shared);
    expect(state.data.drawers).toMatchObject([{ id: "p2" }, { id: "p3" }]);
    expect(module.project(state, player(2)).data.isDrawer).toBe(true);
    expect(module.project(state, player(0)).data.prompt).toBeUndefined();
  });

  it("switches one team device without losing ink, revokes old editing, and prevents former drawers guessing", () => {
    let state = act(module.create(host(), []), "begin");
    state = act(state, "stroke", { stroke: stroke() }, player(0));
    state = act(
      state,
      "take-drawing",
      { promptId: state.data.promptId, drawerId: "p0" },
      player(2),
    );
    expect(module.project(state, player(2)).data.isDrawer).toBe(true);
    expect(module.project(state, player(2)).data.strokes).toEqual([stroke()]);
    expect(module.project(state, player(2)).data.prompt).toBe(
      state.data.prompt,
    );
    const former = module.project(state, player(0)).data;
    expect(former.isDrawer).toBe(false);
    expect(former.prompt).toBeUndefined();
    expect(former.hasSeenPrompt).toBe(true);
    for (const type of ["stroke", "undo", "clear"])
      expect(() =>
        act(
          state,
          type,
          type === "stroke" ? { stroke: stroke("late") } : undefined,
          player(0),
        ),
      ).toThrow(/drawer/i);
    expect(() =>
      act(state, "guess", { answer: state.data.prompt }, player(0)),
    ).toThrow(/seen/i);
    state = act(state, "stroke", { stroke: stroke("new-device") }, player(2));
    expect(module.project(state, player(2)).data.strokes).toHaveLength(2);
    expect(module.project(state, player(1)).data.strokes).toEqual([]);
    expect(module.project(state, display()).data.prompt).toBeUndefined();
  });

  it("preserves a briefing device choice, rejects stale or unauthorized takeovers, and resets prompt knowledge each round", () => {
    let state = module.create(host(), []);
    const request = { promptId: state.data.promptId, drawerId: "p0" };
    expect(() =>
      act(state, "take-drawing", request, { ...display(), actor: players[2]! }),
    ).toThrow(/controller/i);
    expect(() =>
      act(state, "take-drawing", { ...request, team: 1 }, player(2)),
    ).toThrow();
    expect(() =>
      act(state, "take-drawing", { ...request, promptId: "stale" }, player(2)),
    ).toThrow(/earlier/i);
    state = act(state, "take-drawing", request, player(2));
    expect(() => act(state, "take-drawing", request, player(0))).toThrow(
      /already taken/i,
    );
    state = act(state, "begin");
    expect(module.project(state, player(2)).data.isDrawer).toBe(true);
    state = act(state, "reveal");
    expect(() =>
      act(
        state,
        "take-drawing",
        { promptId: state.data.promptId, drawerId: "p2" },
        player(0),
      ),
    ).toThrow(/reveal/i);
    state = act(act(state, "next"), "begin");
    expect(module.project(state, player(0)).data.hasSeenPrompt).toBe(false);
  });

  it("tracks the former drawer when taking over a legacy saved round", () => {
    let state = act(module.create(host(), []), "begin");
    delete state.data.seenPromptBy;
    state = act(
      state,
      "take-drawing",
      { promptId: state.data.promptId, drawerId: "p0" },
      player(2),
    );
    expect(() =>
      act(state, "guess", { answer: state.data.prompt }, player(0)),
    ).toThrow(/seen/i);
  });

  it("bounds drawing payloads, accepts stroke retries once, and supports undo/clear", () => {
    let state = act(module.create(host(), []), "begin");
    expect(() => act(state, "stroke", { stroke: stroke() }, player(2))).toThrow(
      /drawer/i,
    );
    expect(() =>
      act(
        state,
        "stroke",
        {
          stroke: {
            ...stroke(),
            points: Array.from({ length: MAX_POINTS + 1 }, () => ({
              x: 0,
              y: 0,
            })),
          },
        },
        player(0),
      ),
    ).toThrow();
    expect(() =>
      act(
        state,
        "stroke",
        { stroke: { ...stroke(), points: [{ x: 2, y: -1 }] } },
        player(0),
      ),
    ).toThrow();
    state = act(state, "stroke", { stroke: stroke() }, player(0));
    state = act(state, "stroke", { stroke: stroke() }, player(0));
    expect(module.project(state, player(0)).data.strokes).toHaveLength(1);
    state = act(state, "undo", undefined, player(0));
    expect(module.project(state, player(0)).data.strokes).toEqual([]);
    for (let index = 0; index < MAX_STROKES; index++)
      state = act(state, "stroke", { stroke: stroke(`s${index}`) }, player(0));
    expect(() =>
      act(state, "stroke", { stroke: stroke("overflow") }, player(0)),
    ).toThrow(/full/i);
    state = act(state, "clear", undefined, player(0));
    expect(module.project(state, player(0)).data.strokes).toEqual([]);
    const pending = { ...player(0), actor: { ...players[0]!, pending: true } };
    expect(() => act(state, "stroke", { stroke: stroke() }, pending)).toThrow(
      /roster/i,
    );
  });

  it("lets the host use the laptop as an active drawer without requiring a second host phone", () => {
    const ctx = {
      ...host(players[0]),
      players: players.map((entry, index) => ({
        ...entry,
        connected: index !== 0,
      })),
    };
    let state = act(module.create(ctx, []), "begin", undefined, ctx);
    state = act(state, "stroke", { stroke: stroke() }, ctx);
    expect(module.project(state, ctx).data.strokes).toHaveLength(1);
  });

  it("quantizes coordinates so a full phone drawing stays below the existing 256 KB transport limit", () => {
    const bounded = strokeSchema.parse({
      ...stroke(),
      points: Array.from({ length: MAX_POINTS }, () => ({
        x: 0.123456789012345,
        y: 0.987654321098765,
      })),
    });
    expect(bounded.points[0]).toEqual({ x: 0.123, y: 0.988 });
    const drawing = Array.from({ length: MAX_STROKES }, (_, index) => ({
      ...bounded,
      id: `stroke-${index}`.padEnd(64, "x"),
    }));
    expect(
      Buffer.byteLength(
        JSON.stringify({
          type: "submit",
          data: { kind: "drawing", stage: 1, strokes: drawing },
        }),
      ),
    ).toBeLessThan(200_000);
  });

  it("scores correct phone guesses once and permits a bounded host-adjudicated tie", () => {
    let state = act(module.create(host(), []), "begin");
    expect(() =>
      act(state, "guess", { answer: state.data.prompt! }, player(0)),
    ).toThrow(/drawers/i);
    state = act(state, "guess", { answer: state.data.prompt! }, player(2));
    expect(state.phase).toBe("locked");
    expect(state.scores).toEqual({ "team:0": 1, "team:1": 0 });
    state = act(
      state,
      "correct",
      { team: 0, promptId: state.data.promptId! },
      host(null, 1100),
    );
    state = act(
      state,
      "correct",
      { team: 1, promptId: state.data.promptId! },
      host(null, 2400),
    );
    expect(state.scores).toEqual({ "team:0": 1, "team:1": 1 });
    let other = act(module.create(host(), []), "begin");
    other = act(other, "correct", { team: 0, promptId: other.data.promptId! });
    expect(() =>
      act(
        other,
        "correct",
        { team: 1, promptId: other.data.promptId! },
        host(null, 2600),
      ),
    ).toThrow(/closed/i);
    const locked = act(act(module.create(host(), []), "begin"), "timeout");
    expect(() =>
      act(locked, "guess", { answer: locked.data.prompt! }, player(2)),
    ).toThrow(/closed/i);
    expect(() =>
      act(locked, "correct", { team: 0, promptId: locked.data.promptId! }),
    ).toThrow(/closed/i);
  });

  it("offers a deliberate private paper handoff without giving the host the prompt by default", () => {
    const offline = {
      ...host(),
      players: players.map((entry) => ({ ...entry, connected: false })),
    };
    let state = module.create(offline, []);
    expect(() => act(state, "begin", undefined, offline)).toThrow(
      /devices|device/i,
    );
    state = act(state, "mode", { mode: "paper" }, offline);
    state = act(state, "begin", undefined, offline);
    expect(module.project(state, offline).data.prompt).toBeUndefined();
    state = act(state, "paper-peek", { team: 0, visible: true }, offline);
    expect(module.project(state, offline).data.prompt).toBe(state.data.prompt);
    expect(module.project(state, display()).data.prompt).toBeUndefined();
    state = act(state, "paper-peek", { team: 0, visible: false }, offline);
    expect(module.project(state, offline).data.prompt).toBeUndefined();
    state = act(state, "facilitator", { enabled: true }, offline);
    expect(module.project(state, offline).data.prompt).toBe(state.data.prompt);
    expect(module.project(state, player(2)).data.prompt).toBeUndefined();
  });
});
