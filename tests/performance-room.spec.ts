import { test, expect } from "@playwright/test";
import { io } from "socket.io-client";
import type { RoomView } from "../src/shared/types";

test("countdown ticks do not rerender the game and still track pause/resume", async ({
  page,
  context,
  baseURL,
}) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Timer guest A", "Timer guest B"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await context.addInitScript(({ code, token }) => {
    localStorage.setItem(`playroom:host:${code}`, token);
    type Fiber = {
      child: Fiber | null;
      sibling: Fiber | null;
      return: Fiber | null;
      memoizedProps?: { className?: string; room?: RoomView };
    };
    const probe = { gameRenders: 0 };
    let previousProps: unknown;
    Object.assign(window, {
      roomRenderProbe: probe,
      __REACT_DEVTOOLS_GLOBAL_HOOK__: {
        supportsFiber: true,
        inject: () => 1,
        onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
          const visit = (fiber: Fiber | null) => {
            if (!fiber) return;
            // New game-element props identify parent-driven renders without app instrumentation.
            if (
              fiber.return?.memoizedProps?.className ===
                "game-surface game-trivia" &&
              fiber.memoizedProps?.room?.code === code
            ) {
              if (fiber.memoizedProps !== previousProps) {
                probe.gameRenders++;
                previousProps = fiber.memoizedProps;
              }
            }
            visit(fiber.child);
            visit(fiber.sibling);
          };
          visit(root.current);
        },
      },
    });
  }, created);
  const socket = io(baseURL!, {
    auth: { ...created, role: "host" },
    transports: ["websocket"],
  });
  let room: RoomView | undefined;
  socket.on("state", (state: RoomView) => {
    room = state;
  });
  const command = async (
    type: string,
    data?: Record<string, string | number>,
  ) => {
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
  };
  const renderCount = () =>
    page.evaluate(
      () =>
        (window as unknown as { roomRenderProbe: { gameRenders: number } })
          .roomRenderProbe.gameRenders,
    );
  try {
    await expect.poll(() => !!room).toBe(true);
    await command("room.settings", { seconds: 60 });
    await command("room.start", { gameId: "trivia", rounds: 1 });
    await command("begin");
    await page.clock.install();
    await page.goto(`/dev/host/${created.code}`);
    await expect(page.locator(".game-surface.game-trivia")).toBeVisible();
    const timer = page.locator(".timer"),
      firstText = await timer.innerText();
    const renders = await renderCount();
    expect(renders).toBeGreaterThan(0);
    await page.clock.runFor(2500);
    await expect(timer).not.toHaveText(firstText);
    expect(await renderCount()).toBe(renders);
    await page
      .getByRole("button", { name: "Pause round", exact: true })
      .click();
    await expect(page.locator(".pause-banner")).toBeVisible();
    const pausedText = await timer.innerText(),
      pausedRenders = await renderCount();
    await page.clock.runFor(2500);
    expect(await timer.innerText()).toBe(pausedText);
    expect(await renderCount()).toBe(pausedRenders);
    await page
      .getByRole("button", { name: "Resume round", exact: true })
      .click();
    await expect(page.locator(".pause-banner")).toHaveCount(0);
    const resumedText = await timer.innerText(),
      resumedRenders = await renderCount();
    await page.clock.runFor(2500);
    await expect(timer).not.toHaveText(resumedText);
    expect(await renderCount()).toBe(resumedRenders);
    await command("room.leave");
    await command("room.settings", { seconds: 0 });
    await command("room.start", { gameId: "trivia", rounds: 1 });
    await command("begin");
    await expect(page.locator(".game-surface.game-trivia")).toBeVisible();
    await expect(timer).toHaveCount(0);
    await page
      .getByRole("button", { name: "Pause round", exact: true })
      .click();
    await expect(page.locator(".pause-banner")).toBeVisible();
    await expect(timer).toHaveCount(0);
  } finally {
    socket.disconnect();
  }
});

test("Clues and Charades expose their host-only category controls before play", async ({
  page,
  context,
  baseURL,
}) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Category guest A", "Category guest B"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await context.addInitScript(
    ({ code, token }) => localStorage.setItem(`playroom:host:${code}`, token),
    created,
  );
  const socket = io(baseURL!, {
      auth: { ...created, role: "host" },
      transports: ["websocket"],
    }),
    display = await context.newPage();
  try {
    await expect.poll(() => socket.connected).toBe(true);
    await page.goto(`/dev/host/${created.code}`);
    await display.goto(`/dev/display/${created.code}`);
    for (const [gameId, label] of [
      ["clues", "Clue categories"],
      ["charades", "Acting categories"],
    ]) {
      expect(
        await socket.timeout(15000).emitWithAck("command", {
          requestId: crypto.randomUUID(),
          type: "room.start",
          data: { gameId, rounds: 1 },
        }),
      ).toMatchObject({ ok: true });
      const categories = page.getByLabel(label!),
        publicCategories = display.getByLabel(label!);
      await expect(categories).toBeVisible();
      await expect(
        categories.getByRole("button", {
          name: "Everything shuffle",
          exact: true,
        }),
      ).toHaveAttribute("aria-pressed", "true");
      const chaos = { name: "Internet & everyday chaos", exact: true };
      await expect(publicCategories.getByRole("button", chaos)).toBeDisabled();
      await categories.getByRole("button", chaos).click();
      await expect(categories.getByRole("button", chaos)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page.reload();
      await expect(categories.getByRole("button", chaos)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(
        await socket.timeout(15000).emitWithAck("command", {
          requestId: crypto.randomUUID(),
          type: "room.leave",
        }),
      ).toMatchObject({ ok: true });
    }
  } finally {
    socket.disconnect();
    await display.close();
  }
});
