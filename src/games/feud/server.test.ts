import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { normalize } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameState,
  RoomView,
} from "../../shared/types";
import { RoomEngine } from "../../server/engine";
import { games } from "../../server/registry";
import { module } from "./server";
import View from "./View";
import { boards } from "./content";
import { act, display, host, player, roster } from "../trivia/test-kit";

function playerGame() {
  const state = module.create(host, []);
  act(module, state, "set-mode", { mode: "player" });
  return state;
}

describe("house-answer feud", () => {
  it("runs the board, three-strike steal, repeat-safe scoring, next round and results", () => {
    const state = playerGame();
    state.rounds = 2;
    expect(state.phase).toBe("briefing");
    act(module, state, "begin");
    act(module, state, "guess", { answer: "wash dishes", team: 0 }, player(0));
    expect(state.data.bank).toBe(30);
    expect(state.data.revealed).toEqual([0]);
    for (const answer of ["spaceship", "submarine", "zeppelin"])
      act(module, state, "guess", { answer, team: 0 });
    expect(state.data.strikes).toBe(3);
    expect(state.data.steal).toBe(true);
    expect(state.data.active).toBe(1);
    act(
      module,
      state,
      "guess",
      { answer: "table clearing", team: 1 },
      player(1),
    );
    expect(state.phase).toBe("locked");
    expect(state.scores["team:1"]).toBe(0);
    act(module, state, "reveal");
    expect(state.scores["team:1"]).toBe(54);
    act(module, state, "reveal");
    expect(state.scores["team:1"]).toBe(54);
    const first = state.data.itemId;
    act(module, state, "next");
    expect(state.data.itemId).not.toBe(first);
    expect(state.data.control).toBe(1);
    expect(state.data.mode).toBe("player");
    expect(state.round).toBe(2);
    act(module, state, "timeout");
    expect(state.phase).toBe("locked");
    expect(module.project(state, display).data.board).toEqual(
      expect.arrayContaining([expect.objectContaining({ answer: "" })]),
    );
    expect(() =>
      act(module, state, "guess", { answer: "late", team: 1 }),
    ).toThrow(/locked/);
    act(module, state, "reveal");
    act(module, state, "next");
    expect(state.phase).toBe("results");
    expect(state.scores["team:1"]).toBe(54);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
  it("accepts a transparent house alternative once without exposing the rest of the board", () => {
    const state = playerGame();
    act(module, state, "begin");
    act(module, state, "guess", { answer: "Organize the recycling", team: 0 });
    expect(state.data.strikes).toBe(1);
    act(module, state, "accept");
    expect(state.data.strikes).toBe(0);
    expect(state.data.bank).toBe(5);
    expect(() => act(module, state, "accept")).toThrow(/no unmatched/);
    expect(() =>
      act(module, state, "guess", {
        answer: "organize the recycling!",
        team: 0,
      }),
    ).toThrow(/already/);
    expect(
      (module.project(state, host).data.board as { answer: string }[]).every(
        (slot) => slot.answer === "",
      ),
    ).toBe(true);
    act(module, state, "reveal");
    expect(state.scores["team:0"]).toBe(5);
  });
  it("keeps all unused key entries private, enforces rotating captain, and rejects unauthorized actors", () => {
    const state = playerGame();
    for (const ctx of [host, display, player(0), player(1)]) {
      const projection = JSON.stringify(module.project(state, ctx));
      for (const answer of boards[0]!.answers)
        expect(projection).not.toContain(answer.label);
      expect(projection).not.toContain('"aliases"');
      expect(module.project(state, ctx).data.gmBoard).toBeUndefined();
    }
    expect(() => act(module, state, "begin", {}, player(0))).toThrow(/host/);
    act(module, state, "begin");
    expect(() =>
      act(
        module,
        state,
        "guess",
        { answer: "dishes", team: 0 },
        { ...player(0), actor: roster[2]! },
      ),
    ).toThrow(/captain/);
    expect(() =>
      act(module, state, "guess", { answer: "dishes", team: 1 }, player(0)),
    ).toThrow(/own team/);
    expect(() =>
      act(module, state, "guess", { answer: "dishes", team: 1 }, player(1)),
    ).toThrow(/other team/);
    expect(() => act(module, state, "timeout", {}, player(0))).toThrow(/host/);
    expect(() => act(module, state, "reveal", {}, player(0))).toThrow(/host/);
  });
  it("does not reopen an expired round when the host accepts an alternative", () => {
    const state = playerGame();
    act(module, state, "begin");
    act(module, state, "guess", { team: 0, answer: "Refill the bird feeder" });
    act(module, state, "timeout");
    act(module, state, "accept");
    expect(state.phase).toBe("locked");
    act(module, state, "reveal");
    expect(state.scores["team:0"]).toBe(5);
  });
  it("ships house boards with unambiguous aliases and printed points totaling one hundred", () => {
    expect(boards.length).toBeGreaterThan(0);
    expect(new Set(boards.map((board) => board.id)).size).toBe(boards.length);
    for (const board of boards) {
      expect(
        board.answers.reduce((sum, answer) => sum + answer.points, 0),
      ).toBe(100);
      const owners = new Map<string, number>();
      board.answers.forEach((answer, index) => {
        for (const alias of [answer.label, ...answer.aliases]) {
          expect(owners.get(normalize(alias)) ?? index).toBe(index);
          owners.set(normalize(alias), index);
        }
      });
    }
  });
});

function tap(state: GameState, index: number, ctx = host) {
  return act(
    module,
    state,
    "reveal-answer",
    { index, promptId: state.data.itemId },
    ctx,
  );
}

function strike(state: GameState, ctx = host) {
  return act(module, state, "strike", { promptId: state.data.itemId }, ctx);
}

function masterGame(ctx = host) {
  const state = module.create(ctx, []);
  act(module, state, "begin", {}, ctx);
  return state;
}

function render(state: GameState, ctx = host) {
  const room: RoomView = {
    code: "FEUD1",
    role: ctx.role,
    selfId: ctx.actor?.id ?? null,
    players: ctx.players,
    teams: ["Pumpkin", "Cranberry"],
    game: module.project(state, ctx),
    wins: {},
    seconds: 0,
    deadline: null,
    paused: false,
    remaining: null,
    version: 1,
    expiresAt: 999999,
    error: null,
    recovery: null,
  };
  return renderToStaticMarkup(createElement(View, { room, send: () => {} }));
}

describe("Party Feud game master", () => {
  it("defaults to a separate private host key without changing the public board", () => {
    const state = module.create(host, []);
    expect(state.data.mode).toBe("master");
    for (const stage of ["briefing", "playing", "locked"] as const) {
      state.phase = stage;
      const privateView = module.project(state, host);
      expect(privateView.data.gmBoard).toEqual(
        boards[0]!.answers.map((answer, index) => ({
          index,
          answer: answer.label,
          points: answer.points,
          revealed: false,
        })),
      );
      for (const ctx of [display, player(0), player(1)]) {
        const projected = module.project(state, ctx);
        expect(projected.data.gmBoard).toBeUndefined();
        expect(projected.data.board).toEqual(privateView.data.board);
        for (const answer of boards[0]!.answers)
          expect(JSON.stringify(projected)).not.toContain(answer.label);
      }
      expect(JSON.stringify(privateView)).not.toContain('"aliases"');
    }
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it("safely treats saved states with no mode as player mode, including their next round", () => {
    const state = module.create(host, []);
    delete state.data.mode;
    delete state.data.roundBanks;
    expect(module.project(state, host).data.mode).toBe("player");
    expect(module.project(state, host).data.gmBoard).toBeUndefined();
    expect(JSON.stringify(module.project(state, host))).not.toContain(
      boards[0]!.answers[0]!.label,
    );
    act(module, state, "begin");
    act(module, state, "guess", {
      team: 0,
      answer: boards[0]!.answers[0]!.label,
    });
    expect(state.data.bank).toBe(30);
    act(module, state, "reveal");
    act(module, state, "next");
    expect(state.data.mode).toBe("player");
    expect(state.scores["team:0"]).toBe(30);
    expect(module.project(state, host).data.gmBoard).toBeUndefined();
  });

  it("lets only the host choose a valid mode, only in briefing", () => {
    const state = module.create(host, []);
    for (const ctx of [display, player(0), player(1)])
      expect(() =>
        act(module, state, "set-mode", { mode: "player" }, ctx),
      ).toThrow(/host/);
    for (const data of [{}, { mode: "spectator" }, { mode: true }] as Data[])
      expect(() => act(module, state, "set-mode", data)).toThrow(/Choose/);
    act(module, state, "set-mode", { mode: "player" });
    expect(module.project(state, host).data.gmBoard).toBeUndefined();
    act(module, state, "set-mode", { mode: "master" });
    expect(module.project(state, host).data.gmBoard).toBeDefined();
    act(module, state, "begin");
    expect(() => act(module, state, "set-mode", { mode: "player" })).toThrow(
      /playing/,
    );
    expect(state.data.mode).toBe("master");
  });

  it("banks each tap for the selected team, reveals the TV slot immediately, and ignores duplicate taps", () => {
    const offlineHost: GameContext = { ...host, actor: null, players: [] };
    const state = masterGame(offlineHost);
    tap(state, 0, offlineHost);
    expect(state.data.roundBanks).toEqual([30, 0]);
    expect(module.project(state, display).data.board).toEqual(
      expect.arrayContaining([
        {
          index: 0,
          answer: boards[0]!.answers[0]!.label,
          points: 30,
          matched: true,
        },
        { index: 1, answer: "", points: 24, matched: false },
      ]),
    );
    act(module, state, "select-team", { team: 1 }, offlineHost);
    tap(state, 1, offlineHost);
    tap(state, 0, offlineHost);
    tap(state, 1, offlineHost);
    expect(state.data.roundBanks).toEqual([30, 24]);
    expect(state.data.bank).toBe(54);
    expect(state.data.revealed).toEqual([0, 1]);
    act(module, state, "select-team", { team: 0 }, offlineHost);
    expect(state.data.roundBanks).toEqual([30, 24]);
    expect(state.scores).toEqual({ "team:0": 0, "team:1": 0 });
    act(module, state, "reveal", {}, offlineHost);
    expect(state.scores).toEqual({ "team:0": 30, "team:1": 24 });
    expect(state.data.winner).toBe(-1);
    act(module, state, "reveal", {}, offlineHost);
    expect(state.scores).toEqual({ "team:0": 30, "team:1": 24 });
  });

  it("validates authority, mode, phase, teams, board indexes and stale prompts without mutating state", () => {
    const state = module.create(host, []);
    expect(() => tap(state, 0)).toThrow(/briefing/);
    act(module, state, "begin");
    for (const ctx of [display, player(0), player(1)]) {
      expect(() => tap(state, 0, ctx)).toThrow(/host/);
      expect(() => strike(state, ctx)).toThrow(/host/);
      expect(() => act(module, state, "select-team", { team: 1 }, ctx)).toThrow(
        /host/,
      );
    }
    const before = structuredClone(state);
    for (const index of [-1, 0.5, boards[0]!.answers.length, "0", null])
      expect(() =>
        act(module, state, "reveal-answer", {
          index,
          promptId: state.data.itemId,
        }),
      ).toThrow(/valid answer slot/);
    for (const data of [{}, { team: 2 }, { team: "1" }] as Data[])
      expect(() => act(module, state, "select-team", data)).toThrow(
        /Choose team/,
      );
    for (const command of ["reveal-answer", "strike"])
      for (const promptId of ["previous-board", "", 1, null])
        expect(() =>
          act(module, state, command, { index: 0, promptId }),
        ).toThrow(/out of date/);
    expect(() => act(module, state, "reveal-answer", { index: 0 })).toThrow(
      /out of date/,
    );
    expect(() =>
      act(module, state, "guess", { answer: "dishes", team: 0 }),
    ).toThrow(/Game master/);
    expect(() => act(module, state, "accept")).toThrow(/Host plays too/);
    expect(state).toEqual(before);
    const playingHost = playerGame();
    act(module, playingHost, "begin");
    for (const command of ["reveal-answer", "strike", "select-team"])
      expect(() =>
        act(module, playingHost, command, {
          team: 0,
          index: 0,
          promptId: playingHost.data.itemId,
        }),
      ).toThrow(/Game master mode/);
    act(module, state, "timeout");
    expect(() => tap(state, 0)).toThrow(/locked/);
    expect(() => strike(state)).toThrow(/locked/);
    expect(() => act(module, state, "select-team", { team: 1 })).toThrow(
      /locked/,
    );
  });

  it("opens one opposing steal at three strikes and awards the combined bank for a successful steal", () => {
    const state = masterGame();
    tap(state, 0);
    strike(state);
    act(module, state, "select-team", { team: 1 });
    tap(state, 1);
    expect(state.data.strikes).toBe(1);
    strike(state);
    strike(state);
    expect(state.data).toMatchObject({
      roundBanks: [30, 24],
      bank: 54,
      control: 1,
      active: 0,
      strikes: 3,
      steal: true,
    });
    expect(state.phase).toBe("playing");
    expect(() => act(module, state, "select-team", { team: 1 })).toThrow(
      /steal attempt before switching/,
    );
    tap(state, 0);
    expect(state.phase).toBe("playing");
    expect(state.data.bank).toBe(54);
    tap(state, 2);
    expect(state.phase).toBe("locked");
    expect(state.data.roundBanks).toEqual([48, 24]);
    expect(state.data.winner).toBe(0);
    expect(state.scores).toEqual({ "team:0": 0, "team:1": 0 });
    expect(() => tap(state, 3)).toThrow(/locked/);
    act(module, state, "reveal");
    act(module, state, "reveal");
    expect(state.scores).toEqual({ "team:0": 72, "team:1": 0 });
  });

  it.each(["strike", "reveal", "timeout"] as const)(
    "returns both banks to the defending team on a failed or unfinished steal (%s)",
    (ending) => {
      const state = masterGame();
      tap(state, 0);
      act(module, state, "select-team", { team: 1 });
      tap(state, 1);
      strike(state);
      strike(state);
      strike(state);
      expect(state.data.active).toBe(0);
      if (ending === "strike") strike(state);
      else act(module, state, ending);
      if (ending !== "reveal") expect(state.phase).toBe("locked");
      expect(state.data.strikes).toBe(3);
      act(module, state, "reveal");
      act(module, state, "reveal");
      expect(state.scores).toEqual({ "team:0": 0, "team:1": 54 });
      expect(state.data.winner).toBe(1);
      expect(() => strike(state)).toThrow(/reveal/);
    },
  );

  it("locks a completed board, preserves separate banks and starts the next master round fresh", () => {
    const state = masterGame();
    state.rounds = 2;
    const first = state.data.itemId;
    boards[0]!.answers.forEach((_, index) => {
      act(module, state, "select-team", { team: index % 2 });
      tap(state, index);
    });
    expect(state.phase).toBe("locked");
    expect(state.data.bank).toBe(100);
    expect(state.data.roundBanks).toEqual([58, 42]);
    act(module, state, "reveal");
    expect(state.scores).toEqual({ "team:0": 58, "team:1": 42 });
    act(module, state, "next");
    expect(state.round).toBe(2);
    expect(state.phase).toBe("playing");
    expect(state.data.itemId).not.toBe(first);
    expect(state.data).toMatchObject({
      mode: "master",
      roundBanks: [0, 0],
      bank: 0,
      revealed: [],
      strikes: 0,
      steal: false,
      scored: false,
      active: 1,
      control: 1,
    });
    const freshRound = structuredClone(state);
    expect(() => act(module, state, "next")).toThrow(/playing/);
    expect(state).toEqual(freshRound);
    expect(() =>
      act(module, state, "reveal-answer", { index: 0, promptId: first }),
    ).toThrow(/out of date/);
    act(module, state, "reveal");
    act(module, state, "next");
    expect(state.phase).toBe("results");
    expect(state.scores).toEqual({ "team:0": 58, "team:1": 42 });
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it("does not bank untouched slots when Reveal round exposes all answers", () => {
    const state = masterGame();
    tap(state, 0);
    act(module, state, "reveal");
    expect(module.project(state, display).data.board).toEqual(
      boards[0]!.answers.map((answer, index) => ({
        index,
        answer: answer.label,
        points: answer.points,
        matched: index === 0,
      })),
    );
    expect(module.project(state, display).data.gmBoard).toBeUndefined();
    expect(state.scores).toEqual({ "team:0": 30, "team:1": 0 });
    expect(() => tap(state, 1)).toThrow(/reveal/);
  });

  it("persists engine score corrections across repeated reveals and the next round", async () => {
    const saved = new Map<string, unknown>();
    const engine = new RoomEngine(
      {
        load: async () => [],
        save: async (code, value) => {
          saved.set(code, structuredClone(value));
        },
        remove: async (code) => {
          saved.delete(code);
        },
      },
      games,
    );
    const created = await engine.create(["Host", "Friend"]);
    const identity = engine.authorize(created.code, created.token, "host");
    let request = 0;
    const send = async (type: string, data?: Data) => {
      const game = engine.get(created.code).game;
      await engine.command(created.code, identity, {
        requestId: `feud-gm-${++request}`,
        type,
        data,
        gameId: game?.id,
        round: game?.round,
        instanceId: game?.instanceId,
      });
    };
    await send("room.start", { gameId: "feud", rounds: 2 });
    await send("begin");
    const promptId = engine.get(created.code).game!.data.itemId;
    const earned = boards.find((board) => board.id === promptId)!.answers[0]!
      .points;
    const corrected = Math.max(0, earned - 3);
    await send("reveal-answer", { index: 0, promptId });
    await send("reveal");
    await send("room.adjust", { key: "team:0", delta: -3 });
    await send("reveal");
    expect(engine.get(created.code).game!.scores["team:0"]).toBe(corrected);
    await send("next");
    expect(engine.get(created.code).game!.scores["team:0"]).toBe(corrected);
    expect(saved.get(created.code)).toMatchObject({
      game: {
        scores: { "team:0": corrected },
        data: { mode: "master", roundBanks: [0, 0] },
      },
    });
  });

  it("renders a briefing mode chooser and one Begin control without showing any answer labels", () => {
    const state = module.create(host, []);
    const html = render(state);
    expect(html).toContain("Who is hosting Party Feud?");
    expect(html).toContain("Game master (private answer key)");
    expect(html).toContain("Host plays too (answers hidden)");
    expect(html.match(/Let’s play/g)).toHaveLength(1);
    for (const answer of boards[0]!.answers)
      expect(html).not.toContain(answer.label);
    expect(render(state, display)).not.toContain("feud-gm-mode");
  });

  it("renders tap-friendly private answers only for the master host and disables revealed slots", () => {
    const state = masterGame();
    tap(state, 0);
    const html = render(state);
    expect(html).toContain("Private game-master board — host only");
    expect(html).toContain("Active team");
    expect(html).toContain("Tap to reveal &amp; bank");
    expect(html).toMatch(/class="feud-gm-answer feud-gm-revealed" disabled=""/);
    expect(html).toContain(">Strike</button>");
    expect(html).not.toContain("<input");
    for (const answer of boards[0]!.answers)
      expect(html).toContain(answer.label);
    for (const ctx of [display, player(0), player(1)]) {
      const publicHtml = render(state, ctx);
      expect(publicHtml).toContain("feud-board");
      expect(publicHtml).not.toContain("feud-gm-private");
      expect(publicHtml).toContain(boards[0]!.answers[0]!.label);
      for (const answer of boards[0]!.answers.slice(1))
        expect(publicHtml).not.toContain(answer.label);
      expect(publicHtml).not.toContain("<input");
    }
    strike(state);
    strike(state);
    strike(state);
    const stealHtml = render(state);
    expect(stealHtml).toContain('class="feud-gm-teams" disabled=""');
    expect(stealHtml).toContain("Strike — steal failed");
  });

  it("keeps the original typed-guess host UI and hidden key in Host plays too mode", () => {
    const state = playerGame();
    act(module, state, "begin");
    const html = render(state);
    expect(html).toContain("Spoken guess for Pumpkin");
    expect(html).toContain("Try the board");
    expect(html).toContain("<input");
    expect(html).not.toContain("feud-gm-private");
    for (const answer of boards[0]!.answers)
      expect(html).not.toContain(answer.label);
  });
});
