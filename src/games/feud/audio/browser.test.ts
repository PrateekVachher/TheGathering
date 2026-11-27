import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import {
  chromium,
  expect as browserExpect,
  type Browser,
} from "@playwright/test";
import { build } from "esbuild";
import { expect, it } from "vitest";
import type { RoomView } from "../../../shared/types";
import { getFeudPromptId } from "./narration";
import { PACKAGED_FEUD_QUESTIONS } from "./packaged";

const publicRoot = resolve("public");
function room(round = 1): RoomView {
  return {
    code: "AUDIO",
    role: "display",
    selfId: null,
    players: [],
    teams: ["Gold", "Teal"],
    game: {
      id: "feud",
      instanceId: "browser-show",
      round,
      rounds: 2,
      phase: "playing",
      scores: {},
      data: {
        itemId: `f${round}`,
        prompt:
          round === 1
            ? "Name something a guest might help with after a big dinner."
            : "Name something you hope is still warm when dinner starts.",
        board: Array.from({ length: 6 }, (_, index) => ({
          index,
          answer: "",
          matched: false,
          points: 10,
        })),
        strikes: 0,
        steal: false,
        extras: [],
        bank: 0,
      },
    },
    wins: {},
    seconds: 60,
    deadline: null,
    paused: false,
    remaining: null,
    version: round,
    expiresAt: 9999999999999,
    error: null,
    recovery: null,
  };
}

it.skipIf(!existsSync(chromium.executablePath()))(
  "plays real local media only after a gesture, exposes failures, and cuts obsolete narration",
  async () => {
    const bundle = await build({
      absWorkingDir: process.cwd(),
      stdin: {
        contents: `
        import React from "react";
        import {createRoot} from "react-dom/client";
        import FeudSoundscape from "./src/games/feud/audio/FeudSoundscape";
        const root = createRoot(document.getElementById("root"));
        window.updateFeud = room => root.render(<FeudSoundscape room={room}/>);
        window.unmountFeud = () => root.unmount();
        window.updateFeud(${JSON.stringify(room())});
      `,
        resolveDir: process.cwd(),
        loader: "tsx",
      },
      bundle: true,
      write: false,
      format: "iife",
      jsx: "automatic",
      loader: { ".css": "empty" },
      define: { "process.env.NODE_ENV": '"production"' },
    });
    const requests: string[] = [];
    let cloudFails = false;
    let cloudDelay = 0;
    const server = createServer((request, response) => {
      void (async () => {
        const url = new URL(request.url!, "http://localhost");
        requests.push(url.pathname + url.search);
        if (url.pathname === "/") {
          response.setHeader("Content-Type", "text/html");
          response.end(
            '<!doctype html><html><body><div id="root"></div><script src="/app.js"></script></body></html>',
          );
        } else if (url.pathname === "/app.js") {
          response.setHeader("Content-Type", "text/javascript");
          response.end(bundle.outputFiles[0]!.contents);
        } else if (url.pathname.startsWith("/api/rooms/")) {
          const delay = cloudDelay;
          const failed = cloudFails;
          const prompt = url.searchParams.get("prompt");
          const cue = url.searchParams.get("cue");
          const question = prompt === getFeudPromptId(room(2).game!) ? 1 : 0;
          const file =
            cue === "question"
              ? `q-${PACKAGED_FEUD_QUESTIONS[question]}.wav`
              : `${cue}.wav`;
          const bytes = await readFile(
            resolve(publicRoot, "audio", "feud", "narration", file),
          );
          if (delay) await new Promise((done) => setTimeout(done, delay));
          response.statusCode = failed ? 503 : 200;
          response.setHeader("x-provider", "Azure");
          response.setHeader(
            "Content-Type",
            failed ? "application/json" : "audio/wav",
          );
          response.end(failed ? '{"error":"Speech unavailable"}' : bytes);
        } else {
          const file = resolve(
            publicRoot,
            "." + decodeURIComponent(url.pathname),
          );
          if (!file.startsWith(publicRoot + sep)) {
            response.writeHead(404).end();
            return;
          }
          response.setHeader(
            "Content-Type",
            file.endsWith(".json") ? "application/json" : "audio/wav",
          );
          response.end(await readFile(file));
        }
      })().catch(() => {
        if (!response.headersSent) response.statusCode = 404;
        response.end();
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Audio test server did not start.");
    let browser: Browser | undefined;
    try {
      browser = await chromium.launch({
        args: ["--autoplay-policy=user-gesture-required"],
      });
      const page = await browser.newPage();
      async function updateRoom(next: RoomView) {
        await page.evaluate((json) => {
          (
            window as unknown as { updateFeud: (value: RoomView) => void }
          ).updateFeud(JSON.parse(json) as RoomView);
        }, JSON.stringify(next));
      }
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(`http://127.0.0.1:${address.port}`);
      await browserExpect(
        page.getByRole("button", { name: "Enable sound" }),
      ).toBeVisible();
      expect(
        requests.some((url) => url.endsWith(".wav") || url.includes("/speech")),
      ).toBe(false);
      await page.getByRole("button", { name: "Enable sound" }).click();
      await browserExpect(page.getByRole("status")).toContainText(
        "Azure narrator playing",
      );
      await browserExpect(page.locator("audio")).toHaveAttribute(
        "data-prompt-id",
        getFeudPromptId(room().game!),
      );
      expect(
        await page
          .locator("audio")
          .evaluate(
            (audio: HTMLAudioElement) => !audio.paused && audio.readyState >= 2,
          ),
      ).toBe(true);
      expect(requests.some((url) => url === "/audio/feud/show.wav")).toBe(true);
      await page.getByRole("button", { name: "Effects on" }).click();
      await browserExpect(
        page.getByRole("button", { name: "Effects off" }),
      ).toHaveAttribute("aria-pressed", "false");
      await page.getByLabel("Party Feud music volume").press("Home");
      await browserExpect(
        page.getByLabel("Party Feud music volume"),
      ).toHaveValue("0");

      await updateRoom({ ...room(), paused: true });
      await browserExpect(page.getByRole("status")).toContainText(
        "Game paused",
      );
      expect(
        await page
          .locator("audio")
          .evaluate(
            (audio: HTMLAudioElement) =>
              audio.paused && !audio.hasAttribute("src"),
          ),
      ).toBe(true);
      await updateRoom(room(2));
      await browserExpect(page.locator("audio")).toHaveAttribute(
        "data-prompt-id",
        getFeudPromptId(room(2).game!),
      );
      await browserExpect(page.getByRole("status")).toContainText(
        "Azure narrator playing",
      );
      const questionsBefore = requests.filter((url) =>
        url.includes("/speech?cue=question"),
      ).length;
      await updateRoom({ ...room(2), version: 99 });
      await page.waitForTimeout(100);
      expect(
        requests.filter((url) => url.includes("/speech?cue=question")).length,
      ).toBe(questionsBefore);

      cloudFails = true;
      await page.getByRole("button", { name: "Replay question" }).click();
      await browserExpect(page.getByRole("alert")).toContainText(
        "Azure speech returned 503",
      );
      await browserExpect(
        page.getByRole("option", {
          name: "Built-in offline narrator",
          exact: true,
        }),
      ).toHaveCount(0);
      await browserExpect(page.getByRole("status")).toContainText(
        "Azure narration unavailable",
      );
      cloudFails = false;
      cloudDelay = 450;
      await page.getByRole("button", { name: "Replay question" }).click();
      await browserExpect(page.getByRole("status")).toContainText(
        "Loading Azure",
      );
      cloudDelay = 0;
      await updateRoom(room());
      await browserExpect(page.locator("audio")).toHaveAttribute(
        "data-prompt-id",
        getFeudPromptId(room().game!),
      );
      await browserExpect(page.getByRole("status")).toContainText(
        "Azure narrator playing",
      );
      await page.waitForTimeout(550);
      await browserExpect(page.locator("audio")).toHaveAttribute(
        "data-prompt-id",
        getFeudPromptId(room().game!),
      );
      await page.getByRole("button", { name: "Mute sound" }).click();
      expect(
        await page
          .locator("audio")
          .evaluate(
            (audio: HTMLAudioElement) =>
              audio.paused && !audio.hasAttribute("src"),
          ),
      ).toBe(true);

      const decoded = await page.evaluate(async () => {
        const context = new AudioContext();
        try {
          const manifest = (await (
            await fetch("/audio/feud/manifest.json")
          ).json()) as {
            files: { file: string }[];
          };
          const durations: number[] = [];
          for (const asset of manifest.files) {
            const bytes = await (
              await fetch(`/audio/feud/${asset.file}`)
            ).arrayBuffer();
            durations.push((await context.decodeAudioData(bytes)).duration);
          }
          return durations;
        } finally {
          await context.close();
        }
      });
      expect(decoded).toHaveLength(24);
      expect(decoded.every((duration) => duration > 0.1)).toBe(true);
      await page.getByRole("button", { name: "Enable sound" }).click();
      await browserExpect(page.getByRole("status")).toContainText(
        "Azure narrator playing",
      );
      await page.evaluate(() => {
        (
          window as unknown as { heldAudio: HTMLAudioElement | null }
        ).heldAudio = document.querySelector("audio");
      });
      await updateRoom({ ...room(), role: "player" });
      await browserExpect(page.getByLabel("Party Feud soundscape")).toHaveCount(
        0,
      );
      expect(
        await page.evaluate(() => {
          const audio = (window as unknown as { heldAudio: HTMLAudioElement })
            .heldAudio;
          return audio.paused && !audio.hasAttribute("src");
        }),
      ).toBe(true);
      await page.evaluate(() =>
        (window as unknown as { unmountFeud: () => void }).unmountFeud(),
      );
      expect(pageErrors).toEqual([]);
    } finally {
      await browser?.close();
      await new Promise<void>((done, reject) =>
        server.close((error) => (error ? reject(error) : done())),
      );
    }
  },
  60000,
);
