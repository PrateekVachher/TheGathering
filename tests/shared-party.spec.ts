import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { io } from "socket.io-client";
import type { Data, RoomView } from "../src/shared/types";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
test("a private guided practice demo never replaces the real shared party", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".shared-party")).toBeVisible();
  const popup = page.waitForEvent("popup");
  await page
    .getByRole("link", {
      name: "Try a private Mafia practice demo",
      exact: true,
    })
    .click();
  const demo = await popup;
  await expect(
    demo.getByRole("button", { name: "Next demo scene", exact: true }),
  ).toBeVisible();
  const state = (await (
    await page.request.get("/api/rooms/PARTY")
  ).json()) as RoomView;
  expect(state.demo).toBe(false);
  await expect(demo.locator(".room-code-small")).toHaveText("GUIDED DEMO");
  await demo.close();
  await expect(page.locator(".shared-party")).toBeVisible();
});
test("app visitors share one party and remember player and private host access on reload", async ({
  page,
  browser,
}, info) => {
  const key =
    process.env.PLAYROOM_CAMERA_MANAGEMENT_KEY ??
    (["localhost", "127.0.0.1"].includes(new URL(base).hostname)
      ? (
          JSON.parse(
            await readFile(".data\\camera-management.json", "utf8"),
          ) as { key: string }
        ).key
      : "");
  test.skip(
    !key,
    "Use PLAYROOM_CAMERA_MANAGEMENT_KEY to verify private shared-party recovery.",
  );
  const name = `Shared check ${randomUUID().slice(0, 7)}`;
  const recovered = await page.request.post("/api/party/host", {
    headers: { Authorization: `Bearer ${key}` },
  });
  expect(recovered.status()).toBe(200);
  const owner = (await recovered.json()) as { code: string; token: string };
  const socket = io(base, {
    auth: { ...owner, role: "host" },
    transports: ["websocket"],
  });
  let state: RoomView | undefined, guestId: string | undefined;
  socket.on("state", (room: RoomView) => {
    state = room;
  });
  async function command(type: string, data?: Data) {
    const game = state?.game;
    expect(
      await socket.timeout(15000).emitWithAck("command", {
        requestId: randomUUID(),
        type,
        data,
        gameId: game?.id,
        round: game?.round,
        instanceId: game?.instanceId,
      }),
    ).toMatchObject({ ok: true });
  }
  const watcherContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const hostContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await expect.poll(() => !!state).toBe(true);
    await page.goto("/");
    await expect(page.locator(".shared-party")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Start a gathering", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Randomize teams", exact: true }),
    ).toHaveCount(0);
    expect(
      (
        await page.request.post("/api/party/host", {
          headers: { Authorization: "Bearer not-a-host" },
        })
      ).status(),
    ).toBe(403);
    await page.getByRole("link", { name: "Join in", exact: true }).click();
    await page
      .getByLabel("What should we call you?", { exact: true })
      .fill(name);
    const joined = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/rooms/${owner.code}/join`) &&
        response.request().method() === "POST" &&
        response.status() === 200,
    );
    await page.getByRole("button", { name: /I.m in/ }).click();
    guestId = ((await (await joined).json()) as { playerId: string }).playerId;
    await expect(page.locator(".role-player")).toBeVisible();
    await page.reload();
    await expect(page.locator(".role-player")).toBeVisible();
    await expect(
      page.locator(".player-row").filter({ hasText: name }),
    ).toBeVisible();
    const watcher = await watcherContext.newPage();
    await watcher.goto(`${base}/display/ABCDE`);
    await expect(watcher.locator(".shared-party")).toBeVisible();
    const bootstrap = (await (await page.request.get("/api/party")).json()) as {
      development: boolean;
    };
    if (!bootstrap.development) {
      expect(
        (await page.request.post("/api/rooms", { data: {} })).status(),
      ).toBe(409);
      await watcher.goto(`${base}/dev/host/ABCDE`);
      await expect(watcher.locator(".shared-party")).toBeVisible();
    }
    await expect(
      watcher.locator(".player-row").filter({ hasText: name }),
    ).toBeVisible();
    const host = await hostContext.newPage();
    await host.goto(`${base}/#manage=${encodeURIComponent(key)}`);
    await expect(host.locator(".role-host")).toBeVisible();
    await expect(
      host.getByRole("button", { name: "Randomize teams", exact: true }),
    ).toBeVisible();
    await expect(host).toHaveURL(`${base}/?as=host`);
    await host.reload();
    await expect(host.locator(".role-host")).toBeVisible();
    await expect(
      host.locator(".player-row").filter({ hasText: name }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await host.screenshot({
      path: `test-results/shared-party-host-${info.project.name}.png`,
    });
    await page.screenshot({
      path: `test-results/shared-party-phone-${info.project.name}.png`,
    });
  } finally {
    if (!guestId) guestId = state?.players.find((p) => p.name === name)?.id;
    if (guestId && !state?.game)
      await command("room.remove", { playerId: guestId });
    socket.disconnect();
    await watcherContext.close();
    await hostContext.close();
  }
});
