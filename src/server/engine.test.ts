import { describe, expect, it, vi } from "vitest";
import { balancedTeams, RoomEngine, type StoredRoom } from "./engine";
import type { SnapshotStore } from "./persistence";
import { module as mafiaModule } from "../games/mafia/server";
import { module as feudModule } from "../games/feud/server";
import { module as cluesModule } from "../games/clues/server";
import { module as charadesModule } from "../games/charades/server";
import {
  requireHost,
  type GameContext,
  type GameModule,
  type Player,
  type WireCommand,
} from "../shared/types";

class MemoryStore implements SnapshotStore {
  snapshots = new Map<string, unknown>();
  fail = false;
  async load() {
    return [...this.snapshots.values()].map((v) => structuredClone(v));
  }
  async save(code: string, value: unknown) {
    if (this.fail) throw new Error("test storage outage");
    this.snapshots.set(code, structuredClone(value));
  }
  async remove(code: string) {
    this.snapshots.delete(code);
  }
}
const fixture: GameModule = {
  id: "trivia",
  create: () => ({
    id: "trivia",
    phase: "briefing",
    round: 1,
    rounds: 1,
    data: { secret: "hidden answer" },
    scores: { "team:0": 0, "team:1": 0 },
    used: ["fixture"],
  }),
  command: (state, command, ctx) => {
    requireHost(ctx);
    if (command.type === "begin") state.phase = "playing";
    else if (command.type === "reveal") {
      if (state.phase === "reveal") throw new Error("Already revealed");
      state.scores["team:0"] = 1;
      state.phase = "reveal";
    } else if (command.type === "next") state.phase = "results";
    else if (command.type === "timeout") state.phase = "locked";
    return state;
  },
  project: (state) => ({ ...state, data: { public: "question" } }),
};
const games = {
  buzzer: fixture,
  headsup: fixture,
  feud: fixture,
  trivia: fixture,
  categories: fixture,
  drawing: fixture,
  clues: fixture,
  spelling: fixture,
  connections: fixture,
  emoji: fixture,
  picture: fixture,
  telephone: fixture,
  puzzle: fixture,
  charades: fixture,
  gratitude: fixture,
  bluff: fixture,
  predict: fixture,
  mafia: fixture,
};
const player = (i: number): Player => ({
  id: `p${i}`,
  name: `Player ${i}`,
  team: 0,
  connected: false,
  approved: true,
  pending: false,
});
async function setup() {
  const store = new MemoryStore(),
    engine = new RoomEngine(store, games);
  await engine.init();
  const created = await engine.create(),
    host = engine.authorize(created.code, created.token, "host");
  let count = 0;
  const command = (
    type: string,
    data?: Parameters<typeof engine.command>[2]["data"],
  ) =>
    engine.command(created.code, host, {
      requestId: `request-${++count}`,
      type,
      data,
      gameId: engine.get(created.code).game?.id,
      instanceId: engine.get(created.code).game?.instanceId,
      round: engine.get(created.code).game?.round,
    });
  return { store, engine, ...created, host, command };
}
describe("balanced teams", () => {
  for (const count of [2, 3, 7, 8, 9, 10, 11, 12])
    it(`keeps all ${count} players exactly once and balanced`, () => {
      const players = Array.from({ length: count }, (_, i) => player(i));
      balancedTeams(players, () => 0.42);
      expect(new Set(players.map((p) => p.id)).size).toBe(count);
      expect(
        Math.abs(
          players.filter((p) => p.team === 0).length -
            players.filter((p) => p.team === 1).length,
        ),
      ).toBeLessThanOrEqual(1);
    });
});
describe("authoritative rooms", () => {
  for (const mode of ["master", "player", "legacy"] as const)
    it(`preserves ${mode} Feud answer visibility after restart`, async () => {
      const store = new MemoryStore(),
        registry = { ...games, feud: feudModule },
        engine = new RoomEngine(store, registry);
      await engine.init();
      const created = await engine.create(["A", "B"]),
        host = engine.authorize(created.code, created.token, "host");
      const act = (
        type: string,
        data?: Parameters<typeof engine.command>[2]["data"],
      ) => {
        const game = engine.get(created.code).game;
        return engine.command(created.code, host, {
          requestId: crypto.randomUUID(),
          type,
          data,
          gameId: game?.id,
          round: game?.round,
          instanceId: game?.instanceId,
        });
      };
      await act("room.start", { gameId: "feud", rounds: 1 });
      if (mode !== "master") await act("set-mode", { mode: "player" });
      await act("begin");
      if (mode === "legacy") {
        const snapshot = engine.get(created.code);
        delete snapshot.game!.data.mode;
        await store.save(created.code, snapshot);
      }
      const restored = new RoomEngine(store, registry);
      await restored.init();
      const saved = restored.get(created.code).game!;
      expect(saved.data.mode).toBe(mode === "master" ? "master" : "player");
      await restored.command(
        created.code,
        restored.authorize(created.code, created.token, "host"),
        {
          requestId: crypto.randomUUID(),
          type: "begin",
          gameId: "feud",
          round: saved.round,
          instanceId: saved.instanceId,
        },
      );
      const projection = restored.view(
        created.code,
        restored.authorize(created.code, created.token, "host"),
      ).game!;
      if (mode === "master")
        expect(Array.isArray(projection.data.gmBoard)).toBe(true);
      else expect(projection.data).not.toHaveProperty("gmBoard");
    });
  for (const gameId of ["clues", "charades"] as const)
    for (const category of ["chaos", "legacy", "retired"] as const)
      it(`restores ${gameId} ${category} category without exposing its private prompt`, async () => {
        const store = new MemoryStore(),
          registry = { ...games, clues: cluesModule, charades: charadesModule },
          engine = new RoomEngine(store, registry);
        await engine.init();
        const created = await engine.create(["A", "B"]),
          host = engine.authorize(created.code, created.token, "host"),
          act = (
            type: string,
            data?: Parameters<typeof engine.command>[2]["data"],
          ) => {
            const game = engine.get(created.code).game;
            return engine.command(created.code, host, {
              requestId: crypto.randomUUID(),
              type,
              data,
              gameId: game?.id,
              round: game?.round,
              instanceId: game?.instanceId,
            });
          };
        await act("room.hostPlayer", {
          playerId: engine.get(created.code).players[0]!.id,
        });
        await act("room.start", { gameId, rounds: 1 });
        await act("category", { category: "chaos" });
        await act("begin");
        const snapshot = engine.get(created.code);
        if (category === "legacy") delete snapshot.game!.data.selectedCategory;
        if (category === "retired")
          snapshot.game!.data.selectedCategory = "retired-category";
        await store.save(created.code, snapshot);

        const restored = new RoomEngine(store, registry);
        await restored.init();
        const saved = restored.get(created.code).game!,
          expectedCategory = category === "chaos" ? "chaos" : "mixed",
          restoredHost = restored.authorize(
            created.code,
            created.token,
            "host",
          );
        expect(saved.phase).toBe("briefing");
        expect(saved.data.selectedCategory).toBe(expectedCategory);
        expect(
          (store.snapshots.get(created.code) as StoredRoom).game!.data
            .selectedCategory,
        ).toBe(expectedCategory);
        const identities = [
          restoredHost,
          { role: "display" as const, playerId: null },
          ...restored.get(created.code).players.map((p) => ({
            role: "player" as const,
            playerId: p.id,
          })),
        ];
        for (const identity of identities) {
          const briefing = restored.view(created.code, identity).game!;
          expect(briefing.data.selectedCategory).toBe(expectedCategory);
          expect(briefing.data).not.toHaveProperty(
            gameId === "clues" ? "word" : "prompt",
          );
          if (gameId === "clues")
            expect(briefing.data).not.toHaveProperty("category");
          expect(briefing.data).not.toHaveProperty("history");
        }
        await restored.command(created.code, restoredHost, {
          requestId: crypto.randomUUID(),
          type: "begin",
          gameId,
          round: saved.round,
          instanceId: saved.instanceId,
        });
        const active = restored.get(created.code).game!,
          promptKey = gameId === "clues" ? "word" : "prompt",
          designatedId =
            active.data[gameId === "clues" ? "guesserId" : "actorId"];
        expect(active.data.selectedCategory).toBe(expectedCategory);
        expect(designatedId).toBe(restoredHost.playerId);
        expect(active.data[promptKey]).toEqual(expect.any(String));
        expect(active.data[promptKey]).not.toBe("");
        for (const identity of identities) {
          const projection = restored.view(created.code, identity),
            designated =
              identity.role !== "display" && projection.selfId === designatedId,
            visible = gameId === "clues" ? !designated : designated;
          if (visible) {
            expect(projection.game!.data[promptKey]).toBe(
              active.data[promptKey],
            );
            if (gameId === "clues")
              expect(projection.game!.data.category).toBe(active.data.category);
          } else {
            expect(projection.game!.data).not.toHaveProperty(promptKey);
            if (gameId === "clues")
              expect(projection.game!.data).not.toHaveProperty("category");
          }
          expect(projection.game!.data).not.toHaveProperty("history");
        }
      });
  it("creates more than twenty rooms without an application-wide room cap", async () => {
    const f = await setup();
    for (let i = 0; i < 25; i++) await f.engine.create();
    expect(f.engine.rooms.size).toBe(26);
  });
  it("starts a new gathering with the supplied names without requiring phones", async () => {
    const f = await setup(),
      created = await f.engine.create(["Amanda", "Eddy", "Pranit"]);
    const room = f.engine.view(
      created.code,
      f.engine.authorize(created.code, created.token, "host"),
    );
    expect(room.players.map((p) => p.name)).toEqual([
      "Amanda",
      "Eddy",
      "Pranit",
    ]);
    expect(room.players.every((p) => p.approved && !p.connected)).toBe(true);
    await expect(f.engine.create(["Alex", "alex"])).rejects.toThrow("distinct");
  });
  it("keeps guided-demo controls isolated from real rooms and preserves simulated roles while stepping", async () => {
    const store = new MemoryStore(),
      engine = new RoomEngine(store, { ...games, mafia: mafiaModule });
    await engine.init();
    const demo = await engine.create([], true),
      host = engine.authorize(demo.code, demo.token, "host");
    const act = (
      type: string,
      data?: Parameters<typeof engine.command>[2]["data"],
    ) => {
      const game = engine.get(demo.code).game;
      return engine.command(demo.code, host, {
        requestId: crypto.randomUUID(),
        type,
        data,
        gameId: game?.id,
        round: game?.round,
        instanceId: game?.instanceId,
        ...(typeof game?.data.stage === "string"
          ? { stage: game.data.stage }
          : {}),
      });
    };
    expect(engine.get(demo.code).players).toHaveLength(7);
    expect(
      engine.get(demo.code).players.every((p) => p.bot && p.connected),
    ).toBe(true);
    expect(engine.get(demo.code).game?.id).toBe("mafia");
    const instance = engine.get(demo.code).game!.instanceId;
    await act("room.demoNext");
    await act("room.demoNext");
    expect(engine.get(demo.code).game!.data.stage).toBe("night_doctor");
    const restored = new RoomEngine(store, { ...games, mafia: mafiaModule });
    await restored.init();
    expect(restored.get(demo.code).demo).toBe(true);
    expect(
      restored.get(demo.code).players.every((p) => p.bot && p.connected),
    ).toBe(true);
    expect(restored.get(demo.code).game!.data).toEqual(
      engine.get(demo.code).game!.data,
    );
    await expect(engine.join(demo.code, "Human")).rejects.toThrow(
      "guided demo",
    );
    await act("room.demoReset");
    expect(engine.get(demo.code).game!.instanceId).not.toBe(instance);
    expect(engine.get(demo.code).game!.phase).toBe("briefing");
    const real = await engine.create(["Real A", "Real B"]),
      realHost = engine.authorize(real.code, real.token, "host");
    await expect(
      engine.command(real.code, realHost, {
        requestId: crypto.randomUUID(),
        type: "room.demoNext",
      }),
    ).rejects.toThrow("Mafia demo");
    expect(engine.get(real.code).game).toBeNull();
  });
  it("supports a host-only roster with no phones and blocks mid-game reshuffling", async () => {
    const f = await setup();
    await f.command("room.add", { name: "Alex" });
    await f.command("room.add", { name: "Sam" });
    await f.command("room.shuffle");
    expect(
      f.engine.view(f.code, f.host).players.every((p) => !p.connected),
    ).toBe(true);
    await f.command("room.start", { gameId: "trivia", rounds: 1 });
    await f.command("begin");
    await expect(f.command("room.shuffle")).rejects.toThrow("locked");
    expect(
      f.engine.view(f.code, { role: "display", playerId: null }).game?.data,
    ).not.toHaveProperty("secret");
  });
  it("joins phones immediately while preserving host-only authorization", async () => {
    const f = await setup(),
      join = await f.engine.join(f.code, "Guest"),
      identity = f.engine.authorize(f.code, join.token, "player");
    expect(f.engine.view(f.code, identity).players[0]?.approved).toBe(true);
    await expect(
      f.engine.command(f.code, identity, {
        requestId: "unauthorized",
        type: "room.shuffle",
      }),
    ).rejects.toThrow("host");
    expect(f.engine.view(f.code, identity).players[0]?.approved).toBe(true);
    expect(() => f.engine.authorize(f.code, "incorrect", "host")).toThrow(
      "invalid",
    );
  });
  it("claims a host-added name instead of duplicating it and rejects double claims", async () => {
    const f = await setup();
    await f.command("room.add", { name: "Riley" });
    const id = f.engine.get(f.code).players[0]!.id;
    await f.engine.join(f.code, "Riley", id);
    expect(f.engine.get(f.code).players).toHaveLength(1);
    await expect(f.engine.join(f.code, "Riley", id)).rejects.toThrow("already");
  });
  it("connects a claimed host-added name immediately without duplicating or changing its team", async () => {
    const f = await setup();
    await f.command("room.add", { name: "Riley" });
    await f.command("room.add", { name: "Sam" });
    await f.command("room.shuffle");
    const id = f.engine.get(f.code).players[0]!.id,
      join = await f.engine.join(f.code, "Riley", id),
      identity = f.engine.authorize(f.code, join.token, "player");
    expect(
      f.engine.context(f.engine.get(f.code), identity).players,
    ).toHaveLength(2);
    expect(f.engine.context(f.engine.get(f.code), identity).actor?.id).toBe(id);
    expect(
      f.engine.view(f.code, f.host).players.find((p) => p.id === id)?.approved,
    ).toBe(true);
    expect(f.engine.context(f.engine.get(f.code), identity).actor?.id).toBe(id);
  });
  it("retries a lost creation response with the same credential instead of making duplicate rooms", async () => {
    const f = await setup(),
      hostToken = "a".repeat(64);
    const [first, concurrent] = await Promise.all([
      f.engine.create(["A", "B"], false, hostToken),
      f.engine.create(["A", "B"], false, hostToken),
    ]);
    const again = await f.engine.create(["A", "B"], false, hostToken);
    expect(first).toEqual(concurrent);
    expect(again).toEqual(first);
    expect(f.engine.rooms.size).toBe(2);
    expect(f.engine.authorize(first.code, hostToken, "host").role).toBe("host");
    const restarted = new RoomEngine(f.store, games);
    await restarted.init();
    expect(await restarted.create(["A", "B"], false, hostToken)).toEqual(first);
  });
  it("deduplicates retries and awards a game win once", async () => {
    const f = await setup();
    await f.command("room.add", { name: "A" });
    await f.command("room.add", { name: "B" });
    await f.command("room.shuffle");
    await f.command("room.start", { gameId: "trivia", rounds: 1 });
    await f.command("begin");
    await f.command("reveal");
    const command: WireCommand = {
      requestId: "repeat-next",
      type: "next",
      gameId: "trivia",
      instanceId: f.engine.get(f.code).game?.instanceId,
      round: 1,
    };
    await f.engine.command(f.code, f.host, command);
    await f.engine.command(f.code, f.host, command);
    expect(f.engine.get(f.code).wins["team:0"]).toBe(1);
  });
  it("waits for the first durable commit before acknowledging concurrent retries without rewriting it", async () => {
    const f = await setup(),
      originalSave = f.store.save.bind(f.store),
      changed = vi.fn(),
      command: WireCommand = {
        requestId: "concurrent-add",
        type: "room.add",
        data: { name: "One guest" },
      };
    let release!: () => void;
    const saving = new Promise<void>((resolve) => {
        release = resolve;
      }),
      save = vi
        .spyOn(f.store, "save")
        .mockImplementation(async (code, room) => {
          await saving;
          await originalSave(code, room);
        });
    f.engine.onChange = changed;
    let acknowledgements = 0;
    const requests = [0, 1, 2].map(() =>
      f.engine.command(f.code, f.host, command).then(() => {
        acknowledgements++;
      }),
    );
    try {
      await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      expect(acknowledgements).toBe(0);
      expect(f.engine.get(f.code).players).toHaveLength(0);
    } finally {
      release();
    }
    await Promise.all(requests);
    expect(acknowledgements).toBe(3);
    expect(save).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(f.engine.get(f.code).version).toBe(2);
    expect(f.engine.get(f.code).players).toHaveLength(1);
  });
  it("acknowledges a previously committed retry after restart even if storage is now unavailable", async () => {
    const f = await setup(),
      command: WireCommand = {
        requestId: "restored-add",
        type: "room.add",
        data: { name: "Already saved" },
      };
    await f.engine.command(f.code, f.host, command);
    const restored = new RoomEngine(f.store, games);
    await restored.init();
    const version = restored.get(f.code).version,
      save = vi.spyOn(f.store, "save"),
      changed = vi.fn();
    restored.onChange = changed;
    f.store.fail = true;
    await expect(
      restored.command(f.code, f.host, command),
    ).resolves.toBeUndefined();
    expect(save).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    expect(restored.get(f.code).version).toBe(version);
    expect(restored.get(f.code).players).toHaveLength(1);
    expect(restored.get(f.code).error).toBeNull();
  });
  it("persists only actual connection changes and retries a failed disconnect", async () => {
    const f = await setup();
    await f.command("room.add", { name: "Connected guest" });
    const id = f.engine.get(f.code).players[0]!.id,
      save = vi.spyOn(f.store, "save"),
      changed = vi.fn(),
      version = f.engine.get(f.code).version;
    f.engine.onChange = changed;
    await Promise.all(
      Array.from({ length: 4 }, () => f.engine.connection(f.code, id, true)),
    );
    await f.engine.connection(f.code, "removed-player", false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(f.engine.get(f.code).version).toBe(version + 1);
    f.store.fail = true;
    await expect(
      f.engine.connection(f.code, id, true),
    ).resolves.toBeUndefined();
    await expect(f.engine.connection(f.code, id, false)).rejects.toThrow(
      "Nothing was committed",
    );
    expect(f.engine.get(f.code).players[0]!.connected).toBe(true);
    f.store.fail = false;
    await f.engine.connection(f.code, id, false);
    expect(f.engine.get(f.code).players[0]!.connected).toBe(false);
    expect(f.engine.get(f.code).error).toBeNull();
    expect(f.engine.get(f.code).version).toBe(version + 2);
    expect(
      (f.store.snapshots.get(f.code) as { players: Player[] }).players[0]!
        .connected,
    ).toBe(false);
  });
  it("rejects delayed input from an earlier round before it can affect the new round", async () => {
    const f = await setup();
    await f.command("room.add", { name: "A" });
    await f.command("room.add", { name: "B" });
    await f.command("room.shuffle");
    await f.command("room.start", { gameId: "trivia", rounds: 2 });
    await f.command("begin");
    await f.engine.mutate(f.code, (room) => {
      room.game!.round = 2;
    });
    await expect(
      f.engine.command(f.code, f.host, {
        requestId: "old-round",
        type: "reveal",
        gameId: "trivia",
        instanceId: f.engine.get(f.code).game?.instanceId,
        round: 1,
      }),
    ).rejects.toThrow("earlier");
    expect(f.engine.get(f.code).game?.phase).toBe("playing");
  });
  it("does not acknowledge or commit a change when durable saving fails", async () => {
    const f = await setup();
    f.store.fail = true;
    await expect(f.command("room.add", { name: "Not saved" })).rejects.toThrow(
      "Nothing was committed",
    );
    expect(f.engine.get(f.code).players).toHaveLength(0);
    f.store.fail = false;
    await f.command("room.add", { name: "Saved" });
    expect(f.engine.get(f.code).players).toHaveLength(1);
  });
  it("recovers roster and scores but restarts interrupted rounds", async () => {
    const f = await setup();
    await f.command("room.add", { name: "A" });
    await f.command("room.add", { name: "B" });
    await f.command("room.shuffle");
    await f.command("room.start", { gameId: "trivia", rounds: 3 });
    await f.command("begin");
    const old = f.engine.get(f.code);
    old.game!.scores["team:0"] = 7;
    old.roundBaseline = { "team:0": 7 };
    await f.store.save(f.code, old);
    const restored = new RoomEngine(f.store, games);
    await restored.init();
    expect(restored.authorize(f.code, f.token, "host").role).toBe("host");
    const room = restored.get(f.code);
    expect(room.players).toHaveLength(2);
    expect(room.game?.scores["team:0"]).toBe(7);
    expect(room.game?.phase).toBe("briefing");
    expect(room.recovery).toContain("restarted");
  });
  it("pauses the server deadline and excludes late round input", async () => {
    const f = await setup();
    await f.command("room.add", { name: "A" });
    await f.command("room.add", { name: "B" });
    await f.command("room.shuffle");
    await f.command("room.start", { gameId: "trivia", rounds: 1 });
    await f.command("begin");
    await f.command("room.pause");
    expect(f.engine.get(f.code).deadline).toBeNull();
    await expect(f.command("submit")).rejects.toThrow("paused");
    await f.command("room.pause");
    expect(f.engine.get(f.code).deadline).toBeGreaterThan(Date.now());
  });
  it("admits two late host-added players at a safe boundary without unbalancing teams", async () => {
    const f = await setup();
    await f.command("room.add", { name: "A" });
    await f.command("room.add", { name: "B" });
    await f.command("room.shuffle");
    await f.command("room.start", { gameId: "trivia", rounds: 2 });
    await f.command("begin");
    await f.command("room.add", { name: "C" });
    await f.command("room.add", { name: "D" });
    expect(f.engine.context(f.engine.get(f.code), f.host).players).toHaveLength(
      2,
    );
    await expect(
      f.command("room.hostPlayer", {
        playerId: f.engine.get(f.code).players[0]!.id,
      }),
    ).rejects.toThrow("lounge");
    await f.command("reveal");
    await f.command("next");
    const players = f.engine.get(f.code).players;
    expect(players.every((p) => !p.pending)).toBe(true);
    expect(players.filter((p) => p.team === 0)).toHaveLength(2);
    expect(players.filter((p) => p.team === 1)).toHaveLength(2);
  });
  it("restores a real Mafia night without reassigning private roles or losing committed actions", async () => {
    const store = new MemoryStore(),
      registry = { ...games, mafia: mafiaModule },
      engine = new RoomEngine(store, registry);
    await engine.init();
    const created = await engine.create(),
      host = engine.authorize(created.code, created.token, "host");
    let request = 0;
    const act = (
      type: string,
      data?: Parameters<typeof engine.command>[2]["data"],
    ) =>
      engine.command(created.code, host, {
        requestId: `mafia-recovery-${++request}`,
        type,
        data,
        gameId: engine.get(created.code).game?.id,
        instanceId: engine.get(created.code).game?.instanceId,
        round: engine.get(created.code).game?.round,
      });
    for (let i = 0; i < 6; i++) {
      await act("room.add", { name: `Member ${i}` });
      const p = engine.get(created.code).players[i]!;
      await engine.connection(created.code, p.id, true);
    }
    await act("room.start", { gameId: "mafia", rounds: 1 });
    await act("begin");
    const original = structuredClone(engine.get(created.code).game);
    const restored = new RoomEngine(store, registry);
    await restored.init();
    const room = restored.get(created.code);
    expect(room.game).toEqual(original);
    expect(room.paused).toBe(true);
    expect(restored.authorize(created.code, created.token, "host").role).toBe(
      "host",
    );
  });
});
export const testContext: GameContext = {
  players: [player(0), { ...player(1), team: 1 }],
  actor: player(0),
  role: "host",
  now: Date.now(),
  random: () => 0,
};
