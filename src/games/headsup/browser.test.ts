import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { z } from "zod";
import type { GameContext, RoomView } from "../../shared/types";
import { celebrities } from "./content";
import { getCelebrityPhoto, module } from "./server";

const executable = [
  process.env.BROWSER_EXECUTABLE,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  chromium.executablePath(),
].find(
  (candidate): candidate is string => !!candidate && existsSync(candidate),
);

it.skipIf(!executable)(
  "plays real photo cards, sends category/correct/pass controls and keeps a guessing host blind",
  async () => {
    const profile = resolve(
      "src",
      "games",
      "headsup",
      `.browser-${randomUUID()}`,
    );
    const actor = {
      id: "p0",
      name: "Alex",
      team: 0,
      approved: true,
      pending: false,
      connected: false,
    };
    const host: GameContext = {
      players: [actor, { ...actor, id: "p1", name: "Bo", team: 1 }],
      actor: null,
      role: "host",
      now: 1000,
      random: () => 0.99,
    };
    let state = module.create(host, []);
    const commands: string[] = [];
    const bundle = await build({
      stdin: {
        contents: `
          import { useEffect, useState } from 'react';
          import { createRoot } from 'react-dom/client';
          import HeadsUpView from './src/games/headsup/View';
          function App() {
            const [room, setRoom] = useState(null);
            const query = location.search;
            useEffect(() => { fetch('/room' + query).then(r => r.json()).then(setRoom) }, []);
            const send = (type, data) => fetch('/command' + query, {
              method:'POST', headers:{'content-type':'application/json'},
              body:JSON.stringify({type,data})
            }).then(r => r.json()).then(setRoom);
            return room ? <HeadsUpView room={room} send={send}/> : <p>Loading</p>;
          }
          createRoot(document.getElementById('root')).render(<App/>);
        `,
        loader: "tsx",
        sourcefile: "headsup-browser.tsx",
        resolveDir: process.cwd(),
      },
      outfile: "headsup-browser.js",
      bundle: true,
      write: false,
      platform: "browser",
      format: "iife",
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"test"' },
    });
    const js = bundle.outputFiles.find((file) =>
      file.path.endsWith(".js"),
    )!.text;
    const css = bundle.outputFiles.find((file) =>
      file.path.endsWith(".css"),
    )!.text;
    expect(js).not.toContain("Taylor Swift");
    expect(js).not.toContain("Tom Cruise");
    expect(js).not.toContain("Barack Obama");

    function room(url: URL): RoomView {
      const mode = url.searchParams.get("viewer");
      const ctx: GameContext =
        mode === "display"
          ? { ...host, role: "display" }
          : mode === "guesser"
            ? { ...host, actor }
            : host;
      return {
        code: "ABCDE",
        role: ctx.role,
        selfId: ctx.actor?.id ?? null,
        players: host.players,
        teams: ["Cranberry", "Gravy"],
        game: module.project(state, ctx),
        wins: {},
        seconds: 60,
        deadline: null,
        paused: false,
        remaining: null,
        version: 1,
        expiresAt: 999999,
        error: null,
        recovery: null,
      };
    }

    const commandSchema = z.object({
      type: z.string(),
      data: z
        .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
        .optional(),
    });
    const server = createServer(async (request, response) => {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      try {
        if (url.pathname === "/app.js") {
          response.setHeader("content-type", "application/javascript");
          response.end(js);
        } else if (url.pathname === "/app.css") {
          response.setHeader("content-type", "text/css");
          response.end(css);
        } else if (url.pathname === "/room" || url.pathname === "/command") {
          if (url.pathname === "/command") {
            let body = "";
            for await (const chunk of request) body += String(chunk);
            const command = commandSchema.parse(JSON.parse(body) as unknown);
            commands.push(command.type);
            state = module.command(state, command, host);
          }
          response.setHeader("content-type", "application/json");
          response.end(JSON.stringify(room(url)));
        } else if (url.pathname.endsWith("/celebrity-photo")) {
          const photo = getCelebrityPhoto(
            state,
            url.searchParams.get("prompt") ?? "",
          );
          response.statusCode = photo ? 200 : 404;
          response.setHeader("content-type", "image/jpeg");
          response.end(photo ? readFileSync(photo.file) : "");
        } else {
          response.setHeader("content-type", "text/html");
          response.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <link rel="stylesheet" href="/app.css"><style>
            *{box-sizing:border-box}body{margin:0;padding:24px;background:#f5f5ee;font:17px system-ui}
            #root{max-width:1280px;margin:auto}.game-panel{padding:24px;border-radius:24px}
            .host-bar,.score-list{display:flex;gap:12px;margin:20px 0}.button{padding:14px 24px;border-radius:12px;font:inherit;cursor:pointer}
            .score-list>div{flex:1;padding:16px;border-radius:12px;display:flex;justify-content:space-between}
            </style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
        }
      } catch (error) {
        response.statusCode = 400;
        response.end(
          error instanceof Error ? error.message : "Invalid command",
        );
      }
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    let browser: BrowserContext | undefined;
    try {
      browser = await chromium.launchPersistentContext(profile, {
        executablePath: executable,
        headless: true,
        viewport: { width: 1440, height: 1100 },
        acceptDownloads: false,
        args: ["--no-first-run"],
      });
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("Browser server did not start.");
      const base = `http://127.0.0.1:${address.port}`;
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(base);
      expect(await page.getByRole("button", { name: /Bollywood/i }).count()).toBe(
        0,
      );
      const general = page.getByRole("button", {
        name: /General · pop culture & public figures/,
      });
      expect(await general.innerText()).toContain(
        `${celebrities.length} unseen faces`,
      );
      await general.click();
      await expect.poll(() => state.data.categoryId).toBe("general");
      await page.getByRole("button", { name: "Let’s play" }).click();
      await page.locator(".headsup-card img").waitFor();
      await page.waitForFunction(() => {
        const image =
          document.querySelector<HTMLImageElement>(".headsup-card img");
        return !!image?.complete && image.naturalWidth > 300;
      });
      expect(
        await page
          .locator(".headsup-card img")
          .evaluate((image) => getComputedStyle(image).objectFit),
      ).toBe("contain");
      expect(
        await page
          .locator(".headsup-game")
          .evaluate((node) => getComputedStyle(node).colorScheme),
      ).toBe("light");
      await page
        .getByRole("button", { name: "Correct · +1", exact: true })
        .click();
      await expect.poll(() => state.scores["team:0"]).toBe(1);
      await page
        .getByRole("button", { name: "Pass · next face", exact: true })
        .click();
      await expect.poll(() => state.data.passed).toBe(1);
      const currentName = String(
        module.project(state, { ...host, role: "display" }).data.name,
      );

      await page.goto(`${base}?viewer=display`);
      await page.locator(".headsup-card img").waitFor();
      expect(
        await page
          .getByRole("button", { name: "Correct · +1", exact: true })
          .count(),
      ).toBe(0);
      if (process.env.HEADSUP_CAPTURE === "1")
        await page.screenshot({
          path: resolve("src", "games", "headsup", ".browser-tv.png"),
          fullPage: true,
        });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${base}?viewer=guesser`);
      await page
        .getByRole("heading", { name: "Look at your friends" })
        .waitFor();
      expect(await page.locator("img").count()).toBe(0);
      expect(await page.locator("body").innerText()).not.toContain(currentName);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      if (process.env.HEADSUP_CAPTURE === "1")
        await page.screenshot({
          path: resolve("src", "games", "headsup", ".browser-private.png"),
          fullPage: true,
        });
      await page.getByRole("button", { name: "Reveal round" }).click();
      await page
        .getByRole("heading", { name: "This turn’s star line-up" })
        .waitFor();
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll<HTMLImageElement>(
            ".headsup-history img",
          ),
        ].every((image) => image.complete && image.naturalWidth > 0),
      );
      expect(await page.locator(".headsup-history img").count()).toBe(2);
      expect(commands).toEqual([
        "category",
        "begin",
        "correct",
        "pass",
        "reveal",
      ]);
      expect(errors).toEqual([]);
    } finally {
      await browser?.close();
      await new Promise<void>((done) => server.close(() => done()));
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      });
    }
  },
  45000,
);
