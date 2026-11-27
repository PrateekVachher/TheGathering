import { test, expect, type BrowserContext } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { io } from "socket.io-client";
import { z } from "zod";
import type { RoomView, Data } from "../src/shared/types";
const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
async function credentials(
  context: BrowserContext,
  code: string,
  token: string,
) {
  await context.addInitScript(
    ({ code, token }) => localStorage.setItem(`playroom:host:${code}`, token),
    { code, token },
  );
}
async function hostSocket(code: string, token: string) {
  let room: RoomView | undefined;
  const socket = io(base, {
    auth: { code, token, role: "host" },
    transports: ["websocket"],
  });
  socket.on("state", (value: RoomView) => {
    room = value;
  });
  await expect.poll(() => !!room).toBe(true);
  return {
    socket,
    view: () => room!,
    command: async (type: string, data?: Data) => {
      const game = room?.game;
      const result = await socket.timeout(15000).emitWithAck("command", {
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
      expect(result).toMatchObject({ ok: true });
    },
  };
}

test("Party Feud game master privately taps answers into the selected team banks", async ({
  page,
  context,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Team zero guest", "Team one guest"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await credentials(context, created.code, created.token);
  const host = await hostSocket(created.code, created.token),
    display = await context.newPage();
  try {
    await host.command("room.settings", { seconds: 0 });
    await host.command("room.start", { gameId: "feud", rounds: 1 });
    await page.goto(`/dev/host/${created.code}`);
    await display.goto(`/dev/display/${created.code}`);
    await expect(
      page.getByRole("radio", { name: /^Game master \(private answer key\)/ }),
    ).toBeChecked();
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    await expect
      .poll(() => Array.isArray(host.view().game?.data.gmBoard))
      .toBe(true);
    const board = z
      .array(
        z.object({
          index: z.number(),
          answer: z.string(),
          points: z.number(),
          revealed: z.boolean(),
        }),
      )
      .parse(host.view().game!.data.gmBoard);
    const sound = await display.evaluate(
      () => typeof AudioContext === "function",
    );
    if (sound) {
      const clip = await readFile("public\\audio\\chime.wav");
      await context.route("**/api/rooms/*/speech?**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "audio/wav",
          headers: { "X-Speech-Provider": "Azure", "X-Provider": "Azure" },
          body: route.request().method() === "HEAD" ? undefined : clip,
        }),
      );
      await display
        .getByRole("button", { name: "Enable sound", exact: true })
        .click();
      await expect(
        display.getByRole("button", { name: "Mute sound", exact: true }),
      ).toBeVisible();
    }
    const publicBefore = (await (
      await page.request.get(`/api/rooms/${created.code}`)
    ).json()) as RoomView;
    expect(publicBefore.game!.data).not.toHaveProperty("gmBoard");
    await expect(
      display.getByText(board[0]!.answer, { exact: true }),
    ).toHaveCount(0);
    const active = page.getByRole("group", {
      name: "Active team",
      exact: true,
    });
    await active
      .getByRole("button", { name: host.view().teams[0], exact: true })
      .click();
    const first = board[0]!,
      second = board[1]!;
    const correctSound = sound
      ? display.waitForResponse(
          (response) =>
            response.url().endsWith("/audio/feud/effects/correct.wav") &&
            response.status() === 200,
        )
      : null;
    await page
      .getByRole("button", {
        name: `${first.index + 1} ${first.answer} Tap to reveal & bank +${first.points}`,
        exact: true,
      })
      .click();
    if (correctSound) await correctSound;
    await expect(
      display.getByText(first.answer, { exact: true }),
    ).toBeVisible();
    await active
      .getByRole("button", { name: host.view().teams[1], exact: true })
      .click();
    await page
      .getByRole("button", {
        name: `${second.index + 1} ${second.answer} Tap to reveal & bank +${second.points}`,
        exact: true,
      })
      .click();
    await expect
      .poll(() => host.view().game?.data.roundBanks)
      .toEqual([first.points, second.points]);
    await expect(
      display.getByRole("button", { name: /Tap to reveal & bank/ }),
    ).toHaveCount(0);
    await page.screenshot({
      path: `test-results/feud-game-master-${info.project.name}.png`,
    });
    await display.screenshot({
      path: `test-results/feud-public-board-${info.project.name}.png`,
    });
    await page
      .getByRole("button", { name: "Reveal round", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Finish game", exact: true })
      .click();
    await expect
      .poll(() => host.view().game?.scores)
      .toEqual({ "team:0": first.points, "team:1": second.points });
  } finally {
    host.socket.disconnect();
    await display.close();
  }
});

test("a lost creation response unlocks the button and reopens the same room on retry", async ({
  page,
}) => {
  let firstCode = "",
    firstToken = "",
    attempts = 0;
  await page.route("**/api/rooms", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    attempts++;
    if (attempts === 1) {
      firstToken = String(route.request().postDataJSON().hostToken);
      const response = await route.fetch(),
        created = (await response.json()) as { code: string };
      firstCode = created.code;
      await route.abort("failed");
    } else {
      expect(route.request().postDataJSON().hostToken).toBe(firstToken);
      await route.continue();
    }
  });
  await page.goto("/dev");
  await page
    .getByRole("button", { name: "Start a gathering", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Start a gathering", exact: true }),
  ).toBeEnabled();
  await expect(page.locator(".error-box")).toBeVisible();
  await page
    .getByRole("button", { name: "Start a gathering", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/dev/host/${firstCode}$`));
  await expect(
    page.getByRole("heading", { name: /Good company/ }),
  ).toBeVisible();
});

test("Mafia stays light, uses one Azure voice, and moves audio ownership between screens", async ({
  page,
  context,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { demo: true, story: false },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await credentials(context, created.code, created.token);
  const host = await hostSocket(created.code, created.token),
    display = await context.newPage();
  let narrationRequests = 0;
  const musicRequests: string[] = [];
  context.on("request", (request) => {
    if (
      request.url().includes("/audio/mafia/") &&
      request.url().endsWith(".wav")
    )
      musicRequests.push(new URL(request.url()).pathname);
  });
  const wav = await readFile("public\\audio\\chime.wav");
  await context.route("**/api/rooms/*/speech?**", async (route) => {
    if (route.request().method() === "HEAD") narrationRequests++;
    await route.fulfill({
      status: 200,
      contentType: "audio/wav",
      headers: { "X-Speech-Provider": "Azure" },
      body: route.request().method() === "HEAD" ? undefined : wav,
    });
  });
  try {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`/dev/host/${created.code}`);
    await display.goto(`/dev/display/${created.code}`);
    await expect(page.locator(".mafia-role-call")).toContainText(
      "privately check",
    );
    await expect(
      page.getByRole("option", {
        name: "Built-in scene narrator",
        exact: true,
      }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe("rgb(248, 243, 233)");
    expect(
      await page
        .locator(".mafia-game")
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toMatch(/rgb\(2[345][0-9],/);
    await display
      .getByRole("button", { name: "Enable sound", exact: true })
      .click();
    await expect(
      display.getByRole("button", { name: "Mute sound", exact: true }),
    ).toBeVisible();
    await expect.poll(() => narrationRequests).toBe(1);
    if (await display.evaluate(() => typeof AudioContext === "function")) {
      await expect
        .poll(() =>
          display
            .locator(".mafia-soundscape audio")
            .evaluate(
              (audio: HTMLAudioElement) =>
                audio.readyState >= 2 && (!audio.paused || audio.ended),
            ),
        )
        .toBe(true);
    }
    if (await display.evaluate(() => typeof AudioContext === "function")) {
      await expect
        .poll(() => musicRequests.includes("/audio/mafia/music/night.wav"))
        .toBe(true);
      expect(musicRequests).not.toContain("/audio/mafia/night.wav");
    }
    await page
      .getByRole("button", { name: "Enable sound", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Mute sound", exact: true }),
    ).toBeVisible();
    await expect(
      display.getByRole("button", { name: "Enable sound", exact: true }),
    ).toBeVisible();
    await expect.poll(() => narrationRequests).toBe(2);
    for (let i = 0; i < 3; i++) await host.command("room.dismissRecovery");
    await page.waitForTimeout(600);
    expect(narrationRequests).toBe(2);
    await host.command("room.demoNext");
    await expect(page.locator(".mafia-role-call")).toContainText(
      "Mafia, look at your screen",
    );
    await expect.poll(() => narrationRequests).toBe(3);
    await page.screenshot({
      path: `test-results/light-mafia-${info.project.name}.png`,
    });
    await page.getByRole("button", { name: "Mute sound", exact: true }).click();
  } finally {
    host.socket.disconnect();
    await display.close();
  }
});

test("celebrity Heads Up changes categories, hides the face from the guesser, and scores the round", async ({
  page,
  context,
}, info) => {
  const response = await page.request.post("/api/rooms", {
    data: { names: ["Guesser", "Clue giver", "Other guesser", "Other clues"] },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await credentials(context, created.code, created.token);
  const host = await hostSocket(created.code, created.token),
    display = await context.newPage();
  const publicRoom = (await (
    await page.request.get(`/api/rooms/${created.code}`)
  ).json()) as RoomView;
  await host.command("room.hostPlayer", {
    playerId: publicRoom.players[0]!.id,
  });
  try {
    await host.command("room.settings", { seconds: 0 });
    await host.command("room.start", { gameId: "headsup", rounds: 1 });
    await page.goto(`/dev/host/${created.code}`);
    await display.goto(`/dev/display/${created.code}`);
    await page.getByRole("button", { name: /^General/ }).click();
    await expect(
      page.getByRole("button", { name: /^General/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^Bollywood/ })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "Let’s play", exact: true }).click();
    const photo = display.locator('img[src*="/celebrity-photo"]');
    await expect(photo).toBeVisible();
    await expect
      .poll(() =>
        photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(100);
    const round = (await (
        await page.request.get(`/api/rooms/${created.code}`)
      ).json()) as RoomView,
      celebrity = String(round.game!.data.name);
    expect(celebrity.length).toBeGreaterThan(3);
    await expect(page.locator('img[src*="/celebrity-photo"]')).toHaveCount(0);
    await expect(page.getByText(celebrity, { exact: true })).toHaveCount(0);
    await page
      .getByRole("button", { name: "Correct · +1", exact: true })
      .click();
    await expect
      .poll(async () => {
        const room = (await (
          await page.request.get(`/api/rooms/${created.code}`)
        ).json()) as RoomView;
        return room.game!.scores["team:0"];
      })
      .toBe(1);
    await page.screenshot({
      path: `test-results/headsup-guesser-${info.project.name}.png`,
    });
    await display.screenshot({
      path: `test-results/headsup-tv-${info.project.name}.png`,
    });
    await page
      .getByRole("button", { name: "Reveal round", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Finish game", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "A little well-earned glory." }),
    ).toBeVisible();
  } finally {
    host.socket.disconnect();
    await display.close();
  }
});
