import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { io } from "socket.io-client";
import type { Data, RoomView } from "../src/shared/types";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
test("one device per team draws to side-by-side TV canvases and a teammate can take over", async ({
  page,
  context,
  browser,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Avery", "Blair", "Casey", "Drew", "Elliot", "Finley"] },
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
    expect(
      await socket.timeout(15000).emitWithAck("command", {
        requestId: crypto.randomUUID(),
        type,
        data,
        gameId: game?.id,
        instanceId: game?.instanceId,
        round: game?.round,
      }),
    ).toMatchObject({ ok: true });
  }
  async function phone(index: number) {
    const player = room!.players[index]!;
    const joined = await page.request.post(`/api/rooms/${created.code}/join`, {
      data: { name: player.name, playerId: player.id },
    });
    expect(joined.status()).toBe(200);
    const identity = (await joined.json()) as { token: string };
    const phoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    contexts.push(phoneContext);
    await phoneContext.addInitScript(
      ({ code, token, origin }) => {
        if (location.origin === origin)
          localStorage.setItem(`playroom:player:${code}`, token);
      },
      {
        code: created.code,
        token: identity.token,
        origin: new URL(base).origin,
      },
    );
    const controller = await phoneContext.newPage();
    await controller.goto(`${base}/dev/join/${created.code}`);
    await expect(controller.locator(".room-shell")).toBeVisible({
      timeout: 30000,
    });
    await expect
      .poll(() => room?.players.find((p) => p.id === player.id)?.connected, {
        timeout: 30000,
      })
      .toBe(true);
    return controller;
  }
  async function draw(controller: Page, offset = 0) {
    const canvas = controller.locator(".ink-board canvas");
    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error("The team drawing canvas did not render.");
    await controller.mouse.move(
      bounds.x + bounds.width * 0.15,
      bounds.y + bounds.height * (0.2 + offset),
    );
    await controller.mouse.down();
    await controller.mouse.move(
      bounds.x + bounds.width * 0.75,
      bounds.y + bounds.height * (0.7 - offset),
      { steps: 8 },
    );
    await controller.mouse.up();
  }
  try {
    await expect.poll(() => room?.players.length).toBe(6);
    const first = await phone(2),
      second = await phone(5);
    await expect
      .poll(() => room?.players.filter((p) => p.connected).length)
      .toBe(2);
    await command("room.settings", { seconds: 0 });
    await command("room.start", { gameId: "drawing", rounds: 1 });
    await page.goto(`/dev/host/${created.code}`);
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect.poll(() => room?.game?.phase).toBe("playing");
    await expect(first.locator(".ink-tools")).toBeVisible();
    await expect(second.locator(".ink-tools")).toBeVisible();
    const secret = await first.locator(".private-prompt h2").innerText();
    await draw(first);
    await draw(second);
    await expect
      .poll(() => room?.game?.data.progress)
      .toMatchObject([{ strokes: 1 }, { strokes: 1 }]);
    const tv = await context.newPage();
    await tv.setViewportSize({ width: 1920, height: 1080 });
    await tv.goto(`/dev/display/${created.code}`);
    const canvases = tv.locator(".drawing-tv-canvases canvas");
    await expect(canvases).toHaveCount(2);
    await expect
      .poll(() =>
        canvases.evaluateAll((nodes) =>
          nodes.map((node) => {
            const canvas = node as HTMLCanvasElement;
            const pixels = canvas
              .getContext("2d")!
              .getImageData(0, 0, canvas.width, canvas.height).data;
            return pixels.some((channel, i) => i % 4 === 0 && channel < 180);
          }),
        ),
      )
      .toEqual([true, true]);
    const left = await canvases.nth(0).boundingBox(),
      right = await canvases.nth(1).boundingBox();
    expect(Math.abs(left!.y - right!.y)).toBeLessThan(2);
    expect(right!.x).toBeGreaterThan(left!.x + left!.width);
    expect(
      Math.max(left!.y + left!.height, right!.y + right!.height),
    ).toBeLessThan(1080);
    await expect(tv.locator(".drawing-game")).not.toContainText(secret);
    await tv.screenshot({
      path: `test-results/drawing-live-tv-${info.project.name}.png`,
    });
    const next = await phone(4);
    await expect(
      next.getByRole("button", {
        name: "Use this device to draw",
        exact: true,
      }),
    ).toBeVisible();
    await next
      .getByRole("button", { name: "Use this device to draw", exact: true })
      .click();
    await expect(next.locator(".private-prompt h2")).toHaveText(secret);
    await expect(next.locator(".ink-tools")).toBeVisible();
    await expect(first.locator(".ink-tools")).toHaveCount(0);
    await expect(
      first.getByRole("button", { name: "Send guess", exact: true }),
    ).toHaveCount(0);
    await expect(first.locator(".private-prompt")).toHaveCount(0);
    await expect(first.getByText(/seen this round/)).toBeVisible();
    await expect(second.locator(".ink-tools")).toBeVisible();
    await expect
      .poll(() => room?.game?.data.progress)
      .toMatchObject([{ strokes: 1 }, { strokes: 1 }]);
    await draw(next, 0.15);
    await expect
      .poll(() => room?.game?.data.progress)
      .toMatchObject([{ strokes: 2 }, { strokes: 1 }]);
    await command("room.pause");
    await expect(next.locator(".ink-tools")).toHaveCount(0);
    await command("room.pause");
    await expect(next.locator(".ink-tools")).toBeVisible();
    expect(
      await next.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await next.locator(".ink-board").screenshot({
      path: `test-results/drawing-team-device-${info.project.name}.png`,
    });
    await page
      .getByRole("button", { name: "Correct · Team Spotlight", exact: true })
      .click();
    await expect.poll(() => room?.game?.scores["team:0"]).toBe(1);
    await page
      .getByRole("button", { name: "Reveal round", exact: true })
      .click();
    await expect.poll(() => room?.game?.phase).toBe("reveal");
    await expect(tv.locator(".drawing-game")).toContainText(secret);
    await expect(canvases).toHaveCount(2);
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
