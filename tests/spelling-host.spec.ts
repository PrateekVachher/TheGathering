import { test, expect } from "@playwright/test";
import { io } from "socket.io-client";
import type { Data, RoomView } from "../src/shared/types";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
test("Spelling Showdown shows the TV word and lets the host judge correct or wrong without phones", async ({
  page,
  context,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Speller one", "Speller two"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await context.addInitScript(
    ({ code, token, origin }) => {
      if (location.origin === origin)
        localStorage.setItem(`playroom:host:${code}`, token);
    },
    { ...created, origin: new URL(base).origin },
  );
  let room: RoomView | undefined;
  const socket = io(base, {
    auth: { code: created.code, token: created.token, role: "host" },
    transports: ["websocket"],
  });
  socket.on("state", (state: RoomView) => {
    room = state;
  });
  async function command(type: string, data?: Data) {
    const game = room?.game;
    expect(
      await socket.timeout(15000).emitWithAck("command", {
        requestId: crypto.randomUUID(),
        type,
        data,
        gameId: game?.id,
        round: game?.round,
        instanceId: game?.instanceId,
      }),
    ).toMatchObject({ ok: true });
  }
  try {
    await expect.poll(() => !!room).toBe(true);
    await command("room.settings", { seconds: 0 });
    await command("room.start", { gameId: "spelling", rounds: 2 });
    await page.goto(`/dev/host/${created.code}`);
    const tv = await context.newPage();
    await tv.setViewportSize({ width: 1920, height: 1080 });
    await tv.goto(`/dev/display/${created.code}`);
    await expect(tv.locator(".spelling-visible-word")).toHaveCount(0);
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect(page.locator(".spelling-visible-word")).not.toBeEmpty();
    const word = await page.locator(".spelling-visible-word").innerText();
    await expect(tv.locator(".spelling-visible-word")).toHaveText(word);
    await expect(
      page.getByRole("textbox", { name: "Spell the word", exact: true }),
    ).toHaveCount(0);
    await expect(
      tv.getByRole("button", { name: "Correct spelling (+1)", exact: true }),
    ).toHaveCount(0);
    await tv.screenshot({
      path: `test-results/spelling-tv-${info.project.name}.png`,
    });
    await page
      .getByRole("combobox", { name: "Spelling team", exact: true })
      .selectOption("0");
    await page
      .getByRole("button", { name: "Correct spelling (+1)", exact: true })
      .click();
    await expect.poll(() => room?.game?.phase).toBe("reveal");
    expect(room!.game!.scores).toEqual({ "team:0": 1, "team:1": 0 });
    await page.getByRole("button", { name: "Next round", exact: true }).click();
    await expect.poll(() => room?.game?.phase).toBe("briefing");
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect(tv.locator(".spelling-visible-word")).not.toHaveText(word);
    await page
      .getByRole("combobox", { name: "Spelling team", exact: true })
      .selectOption("1");
    await page
      .getByRole("button", { name: "Wrong spelling (0)", exact: true })
      .click();
    await expect.poll(() => room?.game?.phase).toBe("reveal");
    expect(room!.game!.scores).toEqual({ "team:0": 1, "team:1": 0 });
    await expect(page.locator(".spelling-outcome")).toContainText("No points");
    await page
      .getByRole("button", { name: "Finish game", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "A little well-earned glory." }),
    ).toBeVisible();
    await expect(page.locator(".error-box")).toHaveCount(0);
  } finally {
    socket.disconnect();
  }
});
