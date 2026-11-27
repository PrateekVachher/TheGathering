import { test, expect, type BrowserContext } from "@playwright/test";
import { io } from "socket.io-client";
import type { Data, RoomView } from "../src/shared/types";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
test("multiple phone buzzers race, lock a team, rebound after -50 and score +100", async ({
  page,
  context,
  browser,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Avery", "Blair", "Casey"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await context.addInitScript(
    ({ code, token }) => localStorage.setItem(`playroom:host:${code}`, token),
    created,
  );
  const socket = io(base, {
    auth: { code: created.code, token: created.token, role: "host" },
    transports: ["websocket"],
  });
  let room: RoomView | undefined;
  socket.on("state", (value: RoomView) => {
    room = value;
  });
  const contexts: BrowserContext[] = [];
  async function command(type: string, data?: Data) {
    const game = room?.game;
    const result = await socket.timeout(15000).emitWithAck("command", {
      requestId: crypto.randomUUID(),
      type,
      data,
      gameId: game?.id,
      instanceId: game?.instanceId,
      round: game?.round,
      stage: typeof game?.data.stage === "number" ? game.data.stage : undefined,
    });
    expect(result).toMatchObject({ ok: true });
  }
  try {
    await expect.poll(() => room?.players.length).toBe(3);
    const players = room!.players;
    const phones = [];
    for (const player of players) {
      const joined = await page.request.post(
        `/api/rooms/${created.code}/join`,
        { data: { name: player.name, playerId: player.id } },
      );
      expect(joined.status()).toBe(200);
      const identity = (await joined.json()) as { token: string };
      const phoneContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
      });
      contexts.push(phoneContext);
      await phoneContext.addInitScript(
        ({ code, token }) =>
          localStorage.setItem(`playroom:player:${code}`, token),
        { code: created.code, token: identity.token },
      );
      const phone = await phoneContext.newPage();
      await phone.goto(`${base}/dev/join/${created.code}`);
      phones.push({ page: phone, player });
    }
    await expect
      .poll(() => room?.players.filter((p) => p.connected).length)
      .toBe(3);
    await command("room.settings", { seconds: 0 });
    await command("room.start", { gameId: "buzzer", rounds: 2 });
    await page.goto(`/dev/host/${created.code}`);
    await page.getByRole("button", { name: /Famous faces/ }).click();
    await expect.poll(() => room?.game?.data.selectedCategory).toBe("faces");
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect(page.locator(".buzz-question img")).toBeVisible();
    const questionId = String(room!.game!.data.questionId);
    const photoUrl = `${base}/api/rooms/${created.code}/buzzer-photo?question=${questionId}`;
    expect((await page.request.get(photoUrl)).status()).toBe(200);
    expect((await page.request.get(`${photoUrl}-undealt`)).status()).toBe(404);
    const tv = await context.newPage();
    await tv.setViewportSize({ width: 1920, height: 1080 });
    await tv.goto(`/dev/display/${created.code}`);
    await expect(tv.locator(".buzz-question img")).toBeVisible();
    await expect(tv.locator(".buzz-answer-key")).toHaveCount(0);
    const publicRoom = (await (
      await page.request.get(`/api/rooms/${created.code}`)
    ).json()) as RoomView;
    expect(publicRoom.game!.data).not.toHaveProperty("answer");
    const layered = await page.evaluate(
      () =>
        typeof window.AudioContext === "function" ||
        ("webkitAudioContext" in window &&
          typeof window.webkitAudioContext === "function"),
    );
    if (layered) {
      await page
        .getByRole("button", { name: "Enable buzzer sounds", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Mute buzzer sounds", exact: true }),
      ).toBeVisible();
    }
    for (const phone of phones)
      await expect(phone.page.locator(".buzz-button")).toBeEnabled();
    for (const phone of phones) {
      const bounds = await phone.page.locator(".buzz-button").boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThan(844);
    }
    await phones[0]!.page.screenshot({
      path: `test-results/buzzer-controller-${info.project.name}.png`,
    });
    await phones[0]!.page.locator(".buzz-phone").screenshot({
      path: `test-results/buzzer-phone-${info.project.name}.png`,
    });
    const lockSound = layered
      ? page.waitForResponse(
          (r) =>
            r.url().includes("/audio/feud/effects/steal.wav") &&
            r.status() === 200,
        )
      : null;
    await Promise.all(
      phones.map((phone) =>
        phone.page
          .locator(".buzz-button")
          .evaluate((button: HTMLButtonElement) => button.click()),
      ),
    );
    await expect.poll(() => room?.game?.phase).toBe("locked");
    if (lockSound) await lockSound;
    const winner = Number(room!.game!.data.buzzTeam);
    expect([0, 1]).toContain(winner);
    for (const phone of phones)
      await expect(phone.page.locator(".buzz-button")).toBeDisabled();
    await tv
      .locator(".buzz-game")
      .screenshot({ path: `test-results/buzzer-tv-${info.project.name}.png` });
    const statusBounds = await tv.locator(".buzz-status").boundingBox();
    expect(statusBounds!.y + statusBounds!.height).toBeLessThan(1080);
    await page
      .getByRole("button", { name: "Wrong answer (-50)", exact: true })
      .click();
    await expect.poll(() => room?.game?.scores[`team:${winner}`]).toBe(-50);
    await expect.poll(() => room?.game?.phase).toBe("playing");
    for (const phone of phones.filter((p) => p.player.team === winner))
      await expect(phone.page.locator(".buzz-button")).toBeDisabled();
    const opponent = phones.find((p) => p.player.team !== winner)!;
    await expect(opponent.page.locator(".buzz-button")).toBeEnabled();
    await opponent.page.locator(".buzz-button").click();
    await expect.poll(() => room?.game?.phase).toBe("locked");
    await page
      .getByRole("button", { name: "Correct answer (+100)", exact: true })
      .click();
    await expect.poll(() => room?.game?.phase).toBe("reveal");
    expect(room!.game!.scores).toEqual({
      [`team:${winner}`]: -50,
      [`team:${1 - winner}`]: 100,
    });
    await expect(tv.locator(".buzz-status > strong")).not.toBeEmpty();
    await page.getByRole("button", { name: "Next round", exact: true }).click();
    await expect.poll(() => room?.game?.phase).toBe("briefing");
    await page.getByRole("button", { name: /Quick maths/ }).click();
    await expect.poll(() => room?.game?.data.selectedCategory).toBe("math");
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect(page.locator(".buzz-question")).toBeVisible();
    await expect(page.locator(".buzz-question img")).toHaveCount(0);
    expect((await page.request.get(photoUrl)).status()).toBe(404);
    for (const phone of phones)
      expect(
        await phone.page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    await page
      .getByRole("button", { name: "Skip / reveal answer", exact: true })
      .click();
    await expect.poll(() => room?.game?.phase).toBe("reveal");
    await page
      .getByRole("button", { name: "Finish game", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "A little well-earned glory." }),
    ).toBeVisible();
    await expect(page.locator(".error-box")).toHaveCount(0);
  } finally {
    socket.disconnect();
    await Promise.all(contexts.map((c) => c.close()));
  }
});
