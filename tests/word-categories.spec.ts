import { test, expect } from "@playwright/test";
import { io } from "socket.io-client";
import type { RoomView, Data } from "../src/shared/types";
const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
for (const config of [
  {
    id: "clues",
    group: "Clue categories",
    label: "Movies & TV",
    category: "movies",
  },
  {
    id: "charades",
    group: "Acting categories",
    label: "Actions & awkward moments",
    category: "actions",
  },
]) {
  test(`${config.id} offers real category choices and keeps them across rounds`, async ({
    page,
    context,
  }) => {
    const response = await page.request.post("/api/rooms", {
      data: { names: ["First player", "Second player"] },
    });
    expect(response.status()).toBe(201);
    const created = (await response.json()) as { code: string; token: string };
    await context.addInitScript(
      ({ code, token }) => localStorage.setItem(`playroom:host:${code}`, token),
      created,
    );
    let room: RoomView | undefined;
    const socket = io(base, {
      auth: { code: created.code, token: created.token, role: "host" },
      transports: ["websocket"],
    });
    socket.on("state", (value: RoomView) => {
      room = value;
    });
    async function command(type: string, data?: Data) {
      const game = room?.game;
      return (await socket.timeout(15000).emitWithAck("command", {
        requestId: crypto.randomUUID(),
        type,
        data,
        gameId: game?.id,
        round: game?.round,
        instanceId: game?.instanceId,
        ...(typeof game?.data.stage === "string"
          ? { stage: game.data.stage }
          : {}),
      })) as { ok: boolean; error?: string };
    }
    try {
      await expect.poll(() => !!room).toBe(true);
      expect(await command("room.settings", { seconds: 0 })).toMatchObject({
        ok: true,
      });
      expect(
        await command("room.start", { gameId: config.id, rounds: 2 }),
      ).toMatchObject({ ok: true });
      await page.goto(`/dev/host/${created.code}`);
      const categories = page.locator(`[aria-label="${config.group}"]`);
      await expect(
        categories.getByRole("button", {
          name: "Everything shuffle",
          exact: true,
        }),
      ).toHaveAttribute("aria-pressed", "true");
      await categories
        .getByRole("button", { name: config.label, exact: true })
        .click();
      await expect(
        categories.getByRole("button", { name: config.label, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(() => room?.game?.data.selectedCategory)
        .toBe(config.category);
      await page
        .getByRole("button", { name: "Let’s play", exact: true })
        .click();
      await expect(page.locator(`.game-${config.id}`)).toBeVisible();
      expect(await command("category", { category: "mixed" })).toMatchObject({
        ok: false,
      });
      expect(room?.game?.data.selectedCategory).toBe(config.category);
      expect(await command("reveal")).toMatchObject({ ok: true });
      expect(await command("next")).toMatchObject({ ok: true });
      await expect(
        categories.getByRole("button", { name: config.label, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await page
        .getByRole("button", { name: "Let’s play", exact: true })
        .click();
      await expect.poll(() => room?.game?.phase).toBe("playing");
      expect(await command("reveal")).toMatchObject({ ok: true });
      expect(await command("next")).toMatchObject({ ok: true });
      await expect(
        page.getByRole("heading", { name: "A little well-earned glory." }),
      ).toBeVisible();
    } finally {
      socket.disconnect();
    }
  });
}
