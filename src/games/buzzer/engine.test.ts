import { describe, expect, it } from "vitest";
import { RoomEngine } from "../../server/engine";
import { games } from "../../server/registry";
import type { SnapshotStore } from "../../server/persistence";
import type { Data, GameState } from "../../shared/types";

class Store implements SnapshotStore {
  values = new Map<string, unknown>();
  async load() {
    return [...this.values.values()].map((v) => structuredClone(v));
  }
  async save(code: string, value: unknown) {
    this.values.set(code, structuredClone(value));
  }
  async remove(code: string) {
    this.values.delete(code);
  }
}
async function setup(rounds = 1) {
  const store = new Store(),
    engine = new RoomEngine(store, games);
  await engine.init();
  const created = await engine.create(
    Array.from({ length: 12 }, (_, i) => `Player ${i}`),
  );
  const host = engine.authorize(created.code, created.token, "host");
  const players = engine.get(created.code).players;
  for (const p of players) await engine.connection(created.code, p.id, true);
  function command(type: string, data?: Data) {
    const game = engine.get(created.code).game;
    return engine.command(created.code, host, {
      requestId: crypto.randomUUID(),
      type,
      data,
      gameId: game?.id,
      round: game?.round,
      instanceId: game?.instanceId,
      stage: typeof game?.data.stage === "number" ? game.data.stage : undefined,
    });
  }
  await command("room.start", { gameId: "buzzer", rounds });
  await command("begin");
  async function buzz(index: number) {
    const game = engine.get(created.code).game!;
    const request = {
      requestId: crypto.randomUUID(),
      type: "buzz",
      data: { questionId: game.data.questionId },
      gameId: game.id,
      instanceId: game.instanceId,
      round: game.round,
      stage: Number(game.data.stage),
    };
    await engine.command(
      created.code,
      { role: "player", playerId: players[index]!.id },
      request,
    );
    return request;
  }
  function judge(correct: boolean) {
    const data = engine.view(created.code, host).game!.data;
    return command("judge", {
      questionId: data.questionId,
      playerId: data.buzzPlayerId,
      correct,
    });
  }
  return {
    store,
    engine,
    code: created.code,
    host,
    players,
    command,
    buzz,
    judge,
  };
}
describe("durable buzzer races", () => {
  it("serializes twelve competing phone buzzes into one durable winner and safely acknowledges its retry", async () => {
    const f = await setup();
    const requests = await Promise.all(f.players.map((_, i) => f.buzz(i)));
    const game = f.engine.get(f.code).game!;
    expect(f.engine.view(f.code, f.host).game!.data.buzzPlayerId).toBe(
      f.players[0]!.id,
    );
    expect(game.phase).toBe("locked");
    expect(f.engine.get(f.code).deadline).toBeNull();
    await f.engine.command(
      f.code,
      { role: "player", playerId: f.players[0]!.id },
      requests[0]!,
    );
    await f.judge(true);
    expect(f.engine.get(f.code).game!.scores).toEqual({
      "team:0": 100,
      "team:1": 0,
    });
  });
  it("restores the same buzz lock, then keeps a negative penalty and blocks stale pre-rebound taps after restart", async () => {
    const f = await setup();
    const old = await f.buzz(0);
    const restored = new RoomEngine(f.store, games);
    await restored.init();
    expect(restored.view(f.code, f.host).game!.data.buzzPlayerId).toBe(
      f.players[0]!.id,
    );
    await f.judge(false);
    const before = structuredClone(f.engine.get(f.code).game);
    const rebound = new RoomEngine(f.store, games);
    await rebound.init();
    expect(rebound.get(f.code).game).toEqual(before);
    expect(rebound.get(f.code).paused).toBe(true);
    await expect(
      f.engine.command(
        f.code,
        { role: "player", playerId: f.players[1]!.id },
        { ...old, requestId: crypto.randomUUID() },
      ),
    ).rejects.toThrow(/earlier/);
  });
  it.each([false, true])(
    "awards the right evening winner even when the leading score is zero or negative (negative=%s)",
    async (negative) => {
      const f = await setup(negative ? 2 : 1);
      if (negative) {
        await f.buzz(0);
        await f.judge(false);
        await f.buzz(1);
        await f.judge(false);
        await f.command("next");
        await f.command("begin");
      }
      await f.buzz(0);
      await f.judge(false);
      await f.command("room.adjust", { key: "team:0", delta: -1 });
      expect(f.engine.get(f.code).game!.scores["team:0"]).toBe(
        negative ? -101 : -51,
      );
      await f.command("reveal");
      await f.command("next");
      const game = f.engine.get(f.code).game as GameState;
      expect(game.phase).toBe("results");
      expect(f.engine.get(f.code).wins).toEqual({ "team:1": 1 });
    },
  );
});
