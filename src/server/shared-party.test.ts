import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { RoomEngine } from "./engine";
import { FileStore } from "./persistence";
import { games } from "./registry";
import { SHARED_PARTY_CODE } from "../shared/party";
import { defaultGuests } from "../shared/people";
import type { Data } from "../shared/types";

it("keeps one shared party, identities and standings across restarts without the 48-hour lifecycle", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gathering-shared-test-"));
  try {
    const store = new FileStore(directory),
      key = randomBytes(32).toString("base64url");
    const first = new RoomEngine(store, games);
    await first.init();
    await first.ensureSharedParty(defaultGuests, key);
    const actor = first.authorize(SHARED_PARTY_CODE, key, "host");
    async function command(type: string, data?: Data) {
      const game = first.get(SHARED_PARTY_CODE).game;
      await first.command(SHARED_PARTY_CODE, actor, {
        requestId: crypto.randomUUID(),
        type,
        data,
        gameId: game?.id,
        instanceId: game?.instanceId,
        round: game?.round,
      });
    }
    const joined = await first.join(SHARED_PARTY_CODE, "Remembered guest");
    await command("room.start", { gameId: "clues", rounds: 1 });
    await command("begin");
    await command("correct", {
      promptId: first.get(SHARED_PARTY_CODE).game!.data.promptId,
    });
    await command("reveal");
    await command("next");
    await command("room.leave");
    const saved = structuredClone(first.get(SHARED_PARTY_CODE));
    expect(saved.shared).toBe(true);
    expect(saved.expiresAt).toBe(Number.MAX_SAFE_INTEGER);
    expect(saved.wins["team:0"]).toBe(1);
    const expired = await first.create(["Old", "Party"]);
    await first.mutate(expired.code, (room) => {
      room.expiresAt = Date.now() - 1;
    });
    const restored = new RoomEngine(store, games);
    await restored.init();
    await restored.ensureSharedParty(["Do not replace saved people"], key);
    const party = restored.get(SHARED_PARTY_CODE);
    expect(party.players.map((p) => p.name)).toEqual([
      ...defaultGuests,
      "Remembered guest",
    ]);
    expect(party.wins).toEqual(saved.wins);
    expect(party.history).toEqual(saved.history);
    expect(
      restored.authorize(SHARED_PARTY_CODE, joined.token, "player").playerId,
    ).toBe(joined.playerId);
    expect(restored.authorize(SHARED_PARTY_CODE, key, "host").role).toBe(
      "host",
    );
    expect(await readdir(directory)).toEqual(["shared-party.json"]);
    expect(() => restored.get(expired.code)).toThrow(/not found|expired/i);
    await restored.tick();
    expect(restored.get(SHARED_PARTY_CODE).players).toHaveLength(9);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("rotates only host recovery when the management key changes and leaves the shared party intact", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gathering-owner-test-"));
  try {
    const engine = new RoomEngine(new FileStore(directory), games);
    await engine.init();
    const old = randomBytes(32).toString("base64url"),
      next = randomBytes(32).toString("base64url");
    await engine.ensureSharedParty(defaultGuests, old);
    const ids = engine.get(SHARED_PARTY_CODE).players.map((p) => p.id);
    await engine.ensureSharedParty(defaultGuests, next);
    expect(() => engine.authorize(SHARED_PARTY_CODE, old, "host")).toThrow(
      /invalid/,
    );
    expect(engine.authorize(SHARED_PARTY_CODE, next, "host").role).toBe("host");
    expect(engine.get(SHARED_PARTY_CODE).players.map((p) => p.id)).toEqual(ids);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
