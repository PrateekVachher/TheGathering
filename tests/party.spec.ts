import { test, expect, type BrowserContext } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { Data, RoomView } from "../src/shared/types";
import { viewDataSchema } from "../src/games/mafia/model";
import { getFeudPromptId } from "../src/games/feud/audio/narration";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
const socketStates = new WeakMap<Socket, RoomView>();
async function post(path: string, body: unknown) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(response.ok, await response.clone().text()).toBe(true);
  return (await response.json()) as {
    code: string;
    token: string;
    playerId: string;
  };
}
async function connect(code: string, token: string, role = "host") {
  const socket = io(base, {
    auth: { code, token, role },
    transports: ["websocket"],
    reconnection: false,
    autoConnect: false,
  });
  socket.on("state", (room: RoomView) => socketStates.set(socket, room));
  const ready = new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  socket.connect();
  await ready;
  return socket;
}
async function command(socket: Socket, type: string, data?: Data) {
  const game = socketStates.get(socket)?.game;
  const result: unknown = await socket.timeout(15000).emitWithAck("command", {
    requestId: crypto.randomUUID(),
    type,
    data,
    gameId: game?.id,
    round: game?.round,
    instanceId: game?.instanceId,
    ...(typeof game?.data.stage === "string" ||
    typeof game?.data.stage === "number"
      ? { stage: game.data.stage }
      : {}),
  });
  expect(result).toMatchObject({ ok: true });
}
async function state(code: string) {
  return (await (await fetch(`${base}/api/rooms/${code}`)).json()) as RoomView;
}
async function credentials(
  context: BrowserContext,
  code: string,
  token: string,
  role = "host",
) {
  await context.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: `playroom:${role}:${code}`, value: token },
  );
}
async function mafiaRoom() {
  const room = await post("/api/rooms", {}),
    host = await connect(room.code, room.token),
    phones: Socket[] = [];
  try {
    for (let i = 0; i < 6; i++) {
      const join = await post(`/api/rooms/${room.code}/join`, {
        name: `MafiaGuest${i + 1}`,
      });
      await command(host, "room.approve", { playerId: join.playerId });
      phones.push(await connect(room.code, join.token, "player"));
    }
    await command(host, "room.settings", { seconds: 0 });
    return {
      room,
      host,
      phones,
      close: () => {
        host.disconnect();
        phones.forEach((phone) => phone.disconnect());
      },
    };
  } catch (error) {
    host.disconnect();
    phones.forEach((phone) => phone.disconnect());
    throw error;
  }
}

test("the illustrated lounge is responsive with house games and MusicQuizly", async ({
  page,
}, info) => {
  await page.goto("/dev");
  await expect(
    page.getByRole("heading", { name: /Bring your people/ }),
  ).toBeVisible();
  await expect(page.locator(".game-card")).toHaveCount(18);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/landing-${info.project.name}.png`,
  });
  await page
    .getByRole("button", { name: "Better together", exact: true })
    .click();
  await expect(page.locator(".game-card")).toHaveCount(2);
});

test("host can add names, form balanced teams, and play a whole phone-free game", async ({
  page,
  context,
}, info) => {
  const room = await post("/api/rooms", {});
  await credentials(context, room.code, room.token);
  await page.goto(`/dev/host/${room.code}`);
  await expect(
    page.getByRole("heading", { name: /Good company/ }),
  ).toBeVisible();
  for (const name of [
    "Alex",
    "Sam",
    "Riley",
    "Taylor",
    "Jordan",
    "Morgan",
    "Casey",
    "Avery",
    "Quinn",
  ]) {
    await page.getByLabel("Player name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Add player", exact: true }).click();
  }
  await expect(page.locator(".player-row")).toHaveCount(9);
  await page.getByRole("button", { name: "Randomize teams" }).click();
  const counts = await page
    .locator(".team-column")
    .evaluateAll((cols) =>
      cols.map((c) => c.querySelectorAll(".player-row").length),
    );
  expect(Math.abs(counts[0]! - counts[1]!)).toBe(1);
  await page.screenshot({
    path: `test-results/host-lounge-${info.project.name}.png`,
  });
  await page.getByRole("button", { name: /Couch Clues/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Rounds", exact: true })
    .selectOption("1");
  await page.getByRole("button", { name: "Gather round" }).click();
  await page.getByRole("button", { name: "Let’s play", exact: true }).click();
  await expect(page.locator(".game-surface")).toBeVisible();
  await page.screenshot({
    path: `test-results/clues-${info.project.name}.png`,
  });
  await page.getByRole("button", { name: "Reveal round", exact: true }).click();
  await page.getByRole("button", { name: "Finish game", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A little well-earned glory." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back for another?" }).click();
  await expect(page.locator(".player-row")).toHaveCount(9);
});

test("QR phone join claims an existing player and restores that identity on refresh", async ({
  page,
  context,
}) => {
  const room = await post("/api/rooms", {}),
    host = await connect(room.code, room.token);
  try {
    await command(host, "room.add", { name: "Phone Guest" });
    await page.goto(`/dev/join/${room.code}`);
    await page
      .getByLabel("Already on the list?")
      .selectOption({ label: "Phone Guest" });
    await page.getByRole("button", { name: "I’m in" }).click();
    await expect(
      page.getByText(
        "You’re in—no approval needed. The host will choose the next game.",
      ),
    ).toBeVisible();
    const roster = await state(room.code);
    expect(roster.players).toHaveLength(1);
    expect(roster.players[0]!.approved).toBe(true);
    await expect(
      page.getByText(
        "The host will approve your phone connection in a moment.",
      ),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /Good company/ }),
    ).toBeVisible();
    expect((await state(room.code)).players).toHaveLength(1);
    expect(
      (await context.storageState()).origins[0]?.localStorage.some(
        (v) => v.name === `playroom:player:${room.code}`,
      ),
    ).toBe(true);
  } finally {
    host.disconnect();
  }
});

test("all seventeen game views run on the TV; picture full images stay locked until reveal", async ({
  page,
}, info) => {
  const room = await post("/api/rooms", {}),
    host = await connect(room.code, room.token),
    phones: Socket[] = [];
  try {
    for (let i = 0; i < 6; i++) {
      const join = await post(`/api/rooms/${room.code}/join`, {
        name: `Player ${i + 1}`,
      });
      await command(host, "room.approve", { playerId: join.playerId });
      phones.push(await connect(room.code, join.token, "player"));
    }
    await command(host, "room.shuffle");
    await command(host, "room.settings", { seconds: 0 });
    await page.goto(`/dev/display/${room.code}`);
    for (const gameId of [
      "feud",
      "trivia",
      "categories",
      "drawing",
      "clues",
      "spelling",
      "connections",
      "emoji",
      "picture",
      "telephone",
      "puzzle",
      "charades",
      "headsup",
      "buzzer",
      "bluff",
      "predict",
      "mafia",
    ]) {
      await command(host, "room.start", { gameId, rounds: 1 });
      if (gameId === "mafia")
        await command(host, "room.storyToggle", { enabled: false });
      await expect(page.locator(".briefing")).toBeVisible();
      await command(host, "begin");
      await expect(page.locator(`.game-${gameId}`)).toBeVisible();
      await expect(page.locator(".error-box")).toHaveCount(0);
      if (gameId === "picture") {
        expect(
          (await fetch(`${base}/api/rooms/${room.code}/image?full=1`)).status,
        ).toBe(403);
        await expect(page.locator(".picture-mystery img")).toBeVisible();
        await page.screenshot({
          path: `test-results/picture-${info.project.name}.png`,
        });
        await command(host, "reveal");
        expect(
          (await fetch(`${base}/api/rooms/${room.code}/image?full=1`)).ok,
        ).toBe(true);
      }
      await page.screenshot({
        path: `test-results/game-${gameId}-${info.project.name}.png`,
      });
      await command(host, "room.leave");
      await expect(page.locator(".lounge-main")).toBeVisible();
    }
  } finally {
    host.disconnect();
    phones.forEach((phone) => phone.disconnect());
  }
});

test("classic Mafia completes a private two-day game through the real room server", async ({
  page,
}) => {
  const f = await mafiaRoom();
  try {
    await command(f.host, "room.start", { gameId: "mafia", rounds: 1 });
    await command(f.host, "room.storyToggle", { enabled: false });
    await command(f.host, "begin");
    await expect
      .poll(
        () =>
          f.phones.filter(
            (phone) => socketStates.get(phone)?.game?.phase === "playing",
          ).length,
      )
      .toBe(6);
    const mafiaIds = f.phones.flatMap((phone) => {
      const own = viewDataSchema.parse(socketStates.get(phone)!.game!.data).own;
      return own?.role === "mafia" ? [own.id] : [];
    });
    expect(mafiaIds).toHaveLength(2);
    for (let step = 0; step < 40; step++) {
      const game = socketStates.get(f.host)!.game!,
        data = viewDataSchema.parse(game.data);
      if (game.phase === "reveal") break;
      if (game.phase === "locked") {
        await command(f.host, "advance");
        continue;
      }
      if (data.stage === "discussion") {
        await command(f.host, "close-stage");
        continue;
      }
      for (const phone of f.phones) {
        await expect
          .poll(() => socketStates.get(phone)?.game?.data.stage)
          .toBe(data.stage);
        const own = viewDataSchema.parse(
          socketStates.get(phone)!.game!.data,
        ).own;
        if (!own?.canAct || own.submitted) continue;
        if (data.stage === "day_vote") {
          const target = data.roster.find(
            (p) => p.alive && mafiaIds.includes(p.id),
          )!;
          const eligible =
            own.targets.find((p) => p.id === target.id) ?? own.targets[0]!;
          await command(phone, "vote", {
            day: game.round,
            targetId: eligible.id,
          });
        } else
          await command(phone, "abstain", {
            day: game.round,
            stage: data.stage,
          });
      }
      await expect
        .poll(() => socketStates.get(f.host)?.game?.phase)
        .toBe("locked");
    }
    const complete = socketStates.get(f.host)!.game!;
    expect(complete.phase).toBe("reveal");
    expect(viewDataSchema.parse(complete.data).factionWinner).toBe("village");
    expect(Object.keys(complete.scores)).toHaveLength(4);
    expect((await state(f.room.code)).game?.data).not.toHaveProperty("own");
    await command(f.host, "next");
    await page.goto(`/dev/display/${f.room.code}`);
    await expect(
      page.getByRole("heading", { name: "A little well-earned glory." }),
    ).toBeVisible();
  } finally {
    f.close();
  }
});

test("live AI story and Feud play real Azure narration with original sound cues", async ({
  page,
  context,
}, info) => {
  test.skip(
    process.env.PLAYROOM_LIVE_AI !== "1",
    "Opt into paid live Azure inference/speech checks with PLAYROOM_LIVE_AI=1.",
  );
  const f = await mafiaRoom();
  try {
    const first = (await state(f.room.code)).players[0]!;
    await command(f.host, "room.hostPlayer", { playerId: first.id });
    await command(f.host, "room.start", { gameId: "mafia", rounds: 1 });
    await credentials(context, f.room.code, f.room.token);
    await page.goto(`/dev/host/${f.room.code}`);
    await page
      .getByRole("textbox", { name: "Name in tonight’s story", exact: true })
      .fill("Captain Biscuit");
    await page
      .getByRole("textbox", { name: "Favorite snack", exact: true })
      .fill("cranberry cookies");
    await page
      .getByRole("textbox", { name: "A fun or fictional quirk", exact: true })
      .fill("collects imaginary detective badges");
    await page
      .getByRole("checkbox", {
        name: "Use these details in tonight’s AI story and narration",
        exact: true,
      })
      .check();
    await page
      .getByRole("button", { name: "Save story card", exact: true })
      .click();
    await expect
      .poll(() => socketStates.get(f.host)?.selfProfile?.nickname)
      .toBe("Captain Biscuit");
    await page
      .getByRole("textbox", { name: "Story theme", exact: true })
      .fill("Playful space-station whodunit");
    await page
      .getByRole("textbox", { name: "Story location", exact: true })
      .fill("Europa orbital station");
    await page
      .getByRole("textbox", {
        name: "Extra story details (optional)",
        exact: true,
      })
      .fill(
        "A glamorous zero-gravity reunion; a missing disco ball, not a literal manor.",
      );
    await page
      .getByRole("form", { name: "Story theme and location" })
      .screenshot({
        path: `test-results/mafia-world-${info.project.name}.png`,
      });
    await page
      .getByRole("button", { name: "Build our story", exact: true })
      .click();
    await expect
      .poll(() => socketStates.get(f.host)?.story?.status, {
        timeout: 75000,
        intervals: [500, 1000, 2000],
      })
      .toBe("ready");
    const ready = await state(f.room.code);
    expect(ready.story?.model).toBe("gpt-5.6-luna");
    expect(ready.story?.text.length).toBeGreaterThan(30);
    expect(ready.story?.setting?.location).toBe("Europa orbital station");
    expect(ready.story?.text).toMatch(/Europa/i);
    expect(ready.players.every((p) => !("profile" in p))).toBe(true);
    await page.goto(`/dev/display/${f.room.code}`);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(
      page.getByText(ready.story!.text, { exact: true }),
    ).toBeVisible();
    const layered = await page.evaluate(
      () =>
        typeof window.AudioContext === "function" ||
        ("webkitAudioContext" in window &&
          typeof window.webkitAudioContext === "function"),
    );
    const voice = layered
      ? page.waitForResponse(
          (response) =>
            response.url().includes(`/api/rooms/${f.room.code}/speech`) &&
            response.status() === 200,
        )
      : null;
    const effect =
      layered && ready.story!.orchestration.cues.length
        ? page.waitForResponse(
            (response) =>
              response.url().includes("/audio/mafia/effects/") &&
              response.status() === 200,
          )
        : null;
    await page
      .getByRole("button", { name: "Enable sound", exact: true })
      .click();
    if (voice)
      expect((await voice).headers()["x-speech-provider"]).toBe("Azure");
    else {
      const response = await page.request.get(
        `${base}/api/rooms/${f.room.code}/speech?cue=intro&revision=${ready.story!.revision}`,
      );
      expect(response.status()).toBe(200);
      expect(response.headers()["x-speech-provider"]).toBe("Azure");
      expect((await response.body()).length).toBeGreaterThan(100);
    }
    if (effect) await effect;
    await expect
      .poll(() =>
        page
          .locator(".mafia-soundscape audio")
          .evaluate(
            (audio: HTMLAudioElement) =>
              audio.readyState >= 2 && (!audio.paused || audio.ended),
          ),
      )
      .toBe(true);
    await expect(page.locator(".soundscape-error")).toHaveCount(0);
    if (!layered)
      await expect(
        page.locator(".soundscape-note").filter({ hasText: "Narration-only" }),
      ).toContainText("Narration-only");
    await page.screenshot({
      path: `test-results/mafia-ai-${info.project.name}.png`,
    });
    await page.getByRole("button", { name: "Mute sound", exact: true }).click();
    await command(f.host, "room.leave");
    await command(f.host, "room.start", { gameId: "feud", rounds: 1 });
    await command(f.host, "begin");
    await expect(page.locator(".game-feud")).toBeVisible();
    const feudVoice = layered
      ? page.waitForResponse(
          (response) =>
            response
              .url()
              .includes(`/api/rooms/${f.room.code}/speech?cue=question`) &&
            response.status() === 200,
        )
      : null;
    await page
      .getByRole("button", { name: "Enable sound", exact: true })
      .click();
    if (feudVoice)
      expect((await feudVoice).headers()["x-provider"]).toBe("Azure");
    else {
      const game = (await state(f.room.code)).game!;
      const response = await page.request.get(
        `${base}/api/rooms/${f.room.code}/speech?cue=question&prompt=${encodeURIComponent(getFeudPromptId(game))}`,
      );
      expect(response.status()).toBe(200);
      expect(response.headers()["x-provider"]).toBe("Azure");
    }
    await expect
      .poll(() =>
        page
          .locator(".feud-soundscape audio")
          .evaluate(
            (audio: HTMLAudioElement) =>
              audio.readyState >= 2 && (!audio.paused || audio.ended),
          ),
      )
      .toBe(true);
    await page.screenshot({
      path: `test-results/feud-audio-${info.project.name}.png`,
    });
    await page.getByRole("button", { name: "Mute sound", exact: true }).click();
  } finally {
    f.close();
  }
});

test("twelve independent phone clients receive private controllers and complete a prediction round", async ({
  browser,
  page,
}) => {
  const room = await post("/api/rooms", {}),
    host = await connect(room.code, room.token),
    contexts: BrowserContext[] = [],
    phoneSockets: Socket[] = [];
  try {
    const joins = [];
    for (let i = 0; i < 12; i++) {
      const join = await post(`/api/rooms/${room.code}/join`, {
        name: `Guest ${i + 1}`,
      });
      joins.push(join);
      await command(host, "room.approve", { playerId: join.playerId });
      phoneSockets.push(await connect(room.code, join.token, "player"));
    }
    await command(host, "room.shuffle");
    await command(host, "room.settings", { seconds: 0 });
    await command(host, "room.start", { gameId: "predict", rounds: 1 });
    await command(host, "begin");
    for (const join of joins) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 3,
      });
      contexts.push(ctx);
      await credentials(ctx, room.code, join.token, "player");
      const phone = await ctx.newPage();
      await phone.goto(`/dev/join/${room.code}`);
      await expect(
        phone.getByRole("heading", { name: "Your choice" }),
      ).toBeVisible();
      expect(
        await phone.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    for (let i = 0; i < 12; i++)
      await command(phoneSockets[i]!, "submit", {
        choice: i < 8 ? 0 : 1,
        prediction: 0,
      });
    expect((await state(room.code)).game?.phase).toBe("locked");
    await command(host, "reveal");
    await command(host, "next");
    expect(Object.keys((await state(room.code)).game!.scores)).toHaveLength(12);
    await page.goto(`/dev/display/${room.code}`);
    await expect(
      page.getByRole("heading", { name: "A little well-earned glory." }),
    ).toBeVisible();
  } finally {
    host.disconnect();
    phoneSockets.forEach((phone) => phone.disconnect());
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
});

test("a phone reconnects to its original player and resynchronizes an offline round reveal", async ({
  page,
  context,
}) => {
  const created = await post("/api/rooms", {
    names: ["Reconnect Guest", "Team mate"],
  });
  const host = await connect(created.code, created.token);
  try {
    const roster = await state(created.code),
      player = roster.players[0]!;
    const join = await post(`/api/rooms/${created.code}/join`, {
      name: player.name,
      playerId: player.id,
    });
    await credentials(context, created.code, join.token, "player");
    await page.addInitScript(() => {
      const scope = window as typeof window & { partySockets: WebSocket[] };
      scope.partySockets = [];
      const Original = window.WebSocket;
      window.WebSocket = class extends Original {
        constructor(...args: ConstructorParameters<typeof Original>) {
          super(...args);
          scope.partySockets.push(this);
        }
      };
    });
    await page.goto(`/dev/join/${created.code}`);
    await expect(
      page.getByRole("heading", { name: /Good company/ }),
    ).toBeVisible();
    await command(host, "room.settings", { seconds: 0 });
    await command(host, "room.start", { gameId: "trivia", rounds: 1 });
    await command(host, "begin");
    await expect(page.locator(".game-trivia")).toBeVisible();
    await page.waitForFunction(() => {
      const scope = window as typeof window & { partySockets: WebSocket[] };
      return scope.partySockets.some(
        (socket) => socket.readyState === WebSocket.OPEN,
      );
    });
    await context.setOffline(true);
    await page.evaluate(() => {
      const scope = window as typeof window & { partySockets: WebSocket[] };
      for (const socket of scope.partySockets) socket.close();
    });
    await expect(page.locator(".error-box")).toBeVisible();
    await command(host, "reveal");
    await context.setOffline(false);
    await expect(page.locator(".game-bottom-bar")).toContainText("REVEAL");
    await expect(page.locator(".error-box")).toHaveCount(0);
    const restored = await state(created.code);
    expect(restored.players).toHaveLength(2);
    expect(restored.players.find((p) => p.id === player.id)?.name).toBe(
      "Reconnect Guest",
    );
    await expect(page.locator(".game-bottom-bar")).toContainText(
      "Reconnect Guest",
    );
  } finally {
    await context.setOffline(false);
    host.disconnect();
  }
});
