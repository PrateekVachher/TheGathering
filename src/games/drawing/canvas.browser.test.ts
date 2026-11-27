import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import type { BrowserContext } from "@playwright/test";
import { expect, it } from "vitest";
import type { Stroke } from "./ink";

interface BrowserCommand {
  type: string;
  stroke?: Stroke;
}
declare global {
  interface Window {
    canvasCommands: BrowserCommand[];
  }
}
const executable = [
  process.env.BROWSER_EXECUTABLE,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  chromium.executablePath(),
].find(
  (candidate): candidate is string => !!candidate && existsSync(candidate),
);

it.skipIf(!executable)(
  "paints real mouse/touch strokes, sends once per stroke, undoes, clears, and locks",
  async () => {
    const profile = resolve(
      "src",
      "games",
      "drawing",
      `.browser-${randomUUID()}`,
    );
    const bundle = await build({
      stdin: {
        contents: `
        import { useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import Canvas from './src/games/drawing/Canvas';
        window.canvasCommands = [];
        function App() {
          const [strokes, setStrokes] = useState([]);
          const [frozen, setFrozen] = useState(false);
          return <main style={{width:380}}><Canvas strokes={strokes} readOnly={frozen}
            onStroke={stroke=>{window.canvasCommands.push({type:'stroke',stroke});setStrokes(current=>[...current,stroke])}}
            onUndo={()=>{window.canvasCommands.push({type:'undo'});setStrokes(current=>current.slice(0,-1))}}
            onClear={()=>{window.canvasCommands.push({type:'clear'});setStrokes([])}}/>
            <button onClick={()=>setFrozen(true)}>Freeze</button>
          </main>
        }
        createRoot(document.getElementById('root')).render(<App/>);
      `,
        sourcefile: "canvas-test.tsx",
        loader: "tsx",
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"test"' },
    });
    const server = createServer((request, response) => {
      response.setHeader(
        "content-type",
        request.url === "/app.js" ? "application/javascript" : "text/html",
      );
      response.end(
        request.url === "/app.js"
          ? bundle.outputFiles[0]!.text
          : '<!doctype html><html><body><div id="root"></div><script src="app.js"></script></body></html>',
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    let browser: BrowserContext | undefined;
    try {
      browser = await chromium.launchPersistentContext(profile, {
        executablePath: executable,
        headless: true,
        viewport: { width: 430, height: 900 },
        hasTouch: true,
        acceptDownloads: false,
        args: ["--no-first-run"],
      });
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("The local canvas test server did not start.");
      await page.goto(`http://127.0.0.1:${address.port}`);
      await page.locator("canvas").waitFor({ timeout: 10000 });
      const bounds = await page.locator("canvas").boundingBox();
      if (!bounds)
        throw new Error(`The canvas did not render: ${errors.join("; ")}`);
      await page.mouse.move(bounds.x + 30, bounds.y + 30);
      await page.mouse.down();
      for (let index = 0; index < 130; index++)
        await page.mouse.move(bounds.x + 30 + index * 2, bounds.y + 30 + index);
      await page.mouse.up();
      await page.waitForFunction(() => window.canvasCommands.length === 1);
      let commands = await page.evaluate(() => window.canvasCommands);
      expect(commands[0]?.stroke?.points.length).toBeLessThanOrEqual(100);
      expect(
        commands[0]?.stroke?.points.every(
          (point) =>
            point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1,
        ),
      ).toBe(true);
      await page.waitForFunction(() => {
        const canvas = document.querySelector("canvas");
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return false;
        const pixels = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        ).data;
        return pixels.some(
          (channel, index) => index % 4 === 0 && channel < 180,
        );
      });
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      const touch = await browser.newCDPSession(page);
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: bounds.x + 50, y: bounds.y + 50, id: 1 }],
      });
      for (let index = 0; index < 5; index++) {
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            {
              x: bounds.x + 60 + index * 20,
              y: bounds.y + 60 + index * 15,
              id: 1,
            },
          ],
        });
      }
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForFunction(
        () =>
          window.canvasCommands.filter((command) => command.type === "stroke")
            .length === 2,
      );
      await page.locator("main").evaluate((node) => {
        node.style.width = "280px";
      });
      await page.waitForFunction(() => {
        const canvas = document.querySelector("canvas");
        return (
          !!canvas &&
          canvas.width ===
            Math.round(
              canvas.getBoundingClientRect().width * window.devicePixelRatio,
            ) &&
          canvas.getBoundingClientRect().width < 300
        );
      });
      await page.getByRole("button", { name: "Clear", exact: true }).click();
      await page.getByRole("button", { name: "Freeze", exact: true }).click();
      await page.mouse.move(bounds.x + 70, bounds.y + 70);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 150, bounds.y + 120);
      await page.mouse.up();
      commands = await page.evaluate(() => window.canvasCommands);
      expect(commands.map((command) => command.type)).toEqual([
        "stroke",
        "undo",
        "stroke",
        "clear",
      ]);
      expect(errors).toEqual([]);
    } finally {
      await browser?.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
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
