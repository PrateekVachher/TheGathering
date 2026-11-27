import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium, type BrowserContext } from "@playwright/test";
import { build } from "esbuild";
import { expect, it } from "vitest";
import type { Data } from "../../shared/types";

declare global {
  interface Window {
    mafiaUiCommands: { type: string; data?: Data }[];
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
  "plays real private-phone controls, conceals on blur/seat changes, and fits a narrow phone and TV",
  async () => {
    const profile = resolve(
      "src",
      "games",
      "mafia",
      `.browser-${randomUUID()}`,
    );
    const bundle = await build({
      stdin: {
        contents: `
          import { useState } from 'react';
          import { createRoot } from 'react-dom/client';
          import Mafia from './src/games/mafia/View';
          import { module as rules } from './src/games/mafia/server';
          import { storyCue } from './src/shared/story';
          const players = Array.from({length:8},(_,i)=>({
            id:'p'+i, name:'Guest '+(i+1), team:i%2,
            approved:true, pending:false, connected:true
          }));
          const host = {players,actor:players[0],role:'host',now:0,random:()=>0.999999};
          window.mafiaUiCommands = [];
          function App() {
            const [state,setState] = useState(()=>rules.create(host,[]));
            const [seat,setSeat] = useState('host');
            const [profiles,setProfiles] = useState({});
            const [story,setStory] = useState({
              available:true,enabled:true,status:'idle',key:'',
              title:'OLD_SCENE_TITLE',text:'OLD_SCENE_TEXT',error:null,
              model:'gpt-5.6-luna',revision:0,
              orchestration:{music:'night',voice:'hushed',cues:[]}
            });
            const indices = {host:0,mafia:1,detective:2,doctor:3,villager:4,display:0};
            const context = {...host,actor:players[indices[seat]],role:seat==='host'?'host':seat==='display'?'display':'player'};
            const room = {
              code:'MANOR1',role:context.role,selfId:context.actor.id,players,
              game:rules.project(state,context),teams:['A','B'],wins:{},
              selfProfile:profiles[context.actor.id],story,
              seconds:60,deadline:null,paused:false,remaining:null,version:1,
              expiresAt:999999,error:null,recovery:null
            };
            const send = (type,data) => {
              window.mafiaUiCommands.push({type,data});
              if(type==='room.profile'){
                setProfiles(current=>({...current,[context.actor.id]:data.consent?data:{consent:false,nickname:'',snack:'',quirk:''}}));
                return;
              }
              if(type==='room.storyToggle'){
                setStory(current=>({...current,enabled:data.enabled}));
                return;
              }
              if(type==='room.storySetting'){
                setStory(current=>({...current,setting:data,status:'idle',revision:current.revision+1}));
                return;
              }
              if(type==='room.storyGenerate'){
                setStory(current=>({...current,status:'ready',key:storyCue(rules.project(state,context)),
                  title:'The velvet invitation',text:'A lamp glows above an untouched plate of biscuits.',
                  error:null,revision:current.revision+1}));
                return;
              }
              setState(current=>rules.command(structuredClone(current),{type,data},context));
            };
            return <>
              <nav aria-label="Test seats">{Object.keys(indices).map(key=>
                <button key={key} data-testid={'seat-'+key} onClick={()=>setSeat(key)}>{key}</button>
              )}<button data-testid="story-error" onClick={()=>setStory(current=>({...current,
                status:'error',key:storyCue(rules.project(state,context)),error:'PRIVATE_SERVICE_FAILURE'}))}>Error scene</button></nav>
              <Mafia room={room} send={send}/>
            </>;
          }
          createRoot(document.getElementById('root')).render(<App/>);
        `,
        loader: "tsx",
        sourcefile: "mafia-browser-check.tsx",
        resolveDir: process.cwd(),
      },
      outfile: resolve("src", "games", "mafia", "browser-check.js"),
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"test"' },
    });
    const js = bundle.outputFiles.find((file) =>
      file.path.endsWith(".js"),
    )!.text;
    const css = bundle.outputFiles.find((file) =>
      file.path.endsWith(".css"),
    )!.text;
    const server = createServer((request, response) => {
      if (request.url === "/app.js") {
        response.setHeader("content-type", "application/javascript");
        response.end(js);
      } else if (request.url === "/app.css") {
        response.setHeader("content-type", "text/css");
        response.end(css);
      } else {
        response.setHeader("content-type", "text/html");
        response.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>
          body{margin:0;background:#080e18;color:#eee;font-family:Arial,sans-serif}
          #root{max-width:1280px;margin:auto;padding:12px}nav{display:flex;flex-wrap:wrap;gap:4px;padding-bottom:10px}
        </style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
      }
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    let browser: BrowserContext | undefined;
    try {
      browser = await chromium.launchPersistentContext(profile, {
        executablePath: executable,
        headless: true,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        acceptDownloads: false,
        args: ["--no-first-run"],
      });
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("The Mafia UI check server did not start.");
      const response = await page.goto(`http://127.0.0.1:${address.port}`);
      expect(response?.ok()).toBe(true);
      const profileForm = page.getByRole("form", {
        name: "Your optional story card",
      });
      await profileForm.waitFor();
      expect(await page.evaluate(() => window.mafiaUiCommands)).toEqual([]);
      const worldForm = page.getByRole("form", {
        name: "Story theme and location",
      });
      await worldForm
        .getByLabel("Story theme", { exact: true })
        .fill("Space-station whodunit");
      await worldForm
        .getByLabel("Story location", { exact: true })
        .fill("Europa orbital station");
      await worldForm
        .getByLabel("Extra story details (optional)", { exact: true })
        .fill("A missing disco ball.");
      await worldForm.getByRole("button", { name: "Build our story" }).click();
      expect(
        (await page.evaluate(() => window.mafiaUiCommands)).at(-1),
      ).toEqual({
        type: "room.storySetting",
        data: {
          theme: "Space-station whodunit",
          location: "Europa orbital station",
          details: "A missing disco ball.",
        },
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      const worldBounds = await worldForm.boundingBox();
      const themeBounds = await worldForm
        .getByLabel("Story theme", { exact: true })
        .boundingBox();
      expect(themeBounds!.width).toBeGreaterThan(worldBounds!.width * 0.45);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(
        await profileForm.getByLabel("Name in tonight’s story").inputValue(),
      ).toBe("Guest 1");
      await profileForm
        .getByLabel("Name in tonight’s story")
        .fill("Baron Biscuit");
      await profileForm.getByLabel("Favorite snack").fill("Cinnamon popcorn");
      await profileForm
        .getByLabel("A fun or fictional quirk", { exact: false })
        .fill("Carries a theatrical umbrella");
      expect(
        await profileForm
          .getByRole("button", { name: "Save story card" })
          .isDisabled(),
      ).toBe(true);
      expect(await page.evaluate(() => window.mafiaUiCommands.length)).toBe(1);
      await profileForm
        .getByRole("button", { name: "Skip · keep my details private" })
        .click();
      expect(
        (await page.evaluate(() => window.mafiaUiCommands)).at(-1),
      ).toEqual({
        type: "room.profile",
        data: { consent: false, nickname: "", snack: "", quirk: "" },
      });
      expect(await profileForm.getByLabel("Favorite snack").inputValue()).toBe(
        "Cinnamon popcorn",
      );
      await profileForm
        .getByLabel("Use these details in tonight’s AI story and narration")
        .check();
      await profileForm
        .getByRole("button", { name: "Save story card" })
        .click();
      expect(
        (await page.evaluate(() => window.mafiaUiCommands)).at(-1),
      ).toEqual({
        type: "room.profile",
        data: {
          consent: true,
          nickname: "Baron Biscuit",
          snack: "Cinnamon popcorn",
          quirk: "Carries a theatrical umbrella",
        },
      });
      await profileForm
        .getByLabel("Use these details in tonight’s AI story and narration")
        .uncheck();
      expect(
        await profileForm
          .getByRole("button", { name: "Save story card" })
          .isDisabled(),
      ).toBe(true);
      await profileForm
        .getByRole("button", { name: "Remove my shared details" })
        .click();
      expect(
        (await page.evaluate(() => window.mafiaUiCommands)).at(-1),
      ).toEqual({
        type: "room.profile",
        data: { consent: false, nickname: "", snack: "", quirk: "" },
      });
      await profileForm
        .getByLabel("Use these details in tonight’s AI story and narration")
        .check();
      await profileForm
        .getByRole("button", { name: "Save story card" })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);
      await page.getByTestId("seat-mafia").click();
      expect(
        await page
          .getByRole("form", { name: "Story theme and location" })
          .count(),
      ).toBe(0);
      expect(
        await page
          .getByRole("complementary", { name: "Story setting" })
          .textContent(),
      ).toContain("Europa orbital station");
      expect(
        await profileForm.getByLabel("Name in tonight’s story").inputValue(),
      ).toBe("Guest 2");
      expect(await profileForm.getByLabel("Favorite snack").inputValue()).toBe(
        "",
      );
      await page.getByTestId("seat-host").click();
      expect(
        await profileForm.getByLabel("Name in tonight’s story").inputValue(),
      ).toBe("Baron Biscuit");

      await page.getByRole("button", { name: "Write our opening" }).click();
      await page.getByText("The velvet invitation", { exact: true }).waitFor();
      await page
        .getByText("AI conducting the atmosphere", { exact: false })
        .waitFor();
      await page.getByTestId("story-error").click();
      await page
        .getByRole("button", { name: "Retry scene", exact: true })
        .click();
      await page.getByText("The velvet invitation", { exact: true }).waitFor();
      await page.getByTestId("story-error").click();
      await page
        .getByRole("button", { name: "Use standard instructions", exact: true })
        .click();
      expect(await page.locator(".mafia-story-scene").count()).toBe(0);
      await page.getByRole("switch", { name: /AI storyteller/ }).click();
      await page.getByRole("button", { name: "Write our opening" }).click();
      await page
        .getByRole("button", { name: "Begin · open private role cards" })
        .click();
      await page
        .getByText("The storyteller is setting the scene…", { exact: true })
        .waitFor();
      expect(
        await page.getByText("The velvet invitation", { exact: true }).count(),
      ).toBe(0);
      expect(
        await page.locator(".mafia-profile-card").getAttribute("open"),
      ).toBeNull();
      await page.locator(".mafia-profile-card > summary").click();
      expect(await profileForm.getByLabel("Favorite snack").inputValue()).toBe(
        "Cinnamon popcorn",
      );
      await page.locator(".mafia-profile-card > summary").click();
      await page.getByRole("button", { name: "Show role & controls" }).click();
      const privateCard = page.locator(".mafia-private-card");
      expect(await privateCard.locator(".mafia-story-director").count()).toBe(
        0,
      );
      expect(await privateCard.locator(".mafia-profile-card").count()).toBe(0);
      expect(await privateCard.locator(".mafia-target").count()).toBe(6);
      await privateCard.getByRole("button", { name: /Guest 5/ }).click();
      await privateCard.getByRole("button", { name: "Lock my attack" }).click();
      await page
        .getByText("Your decision is locked.", { exact: true })
        .waitFor();

      await page.getByTestId("seat-mafia").click();
      expect(await page.locator(".mafia-private-card").count()).toBe(0);
      await page.getByRole("button", { name: "Show role & controls" }).click();
      await privateCard.getByRole("button", { name: /Guest 5/ }).click();
      await privateCard.getByRole("button", { name: "Lock my attack" }).click();
      await page
        .getByRole("button", { name: "Show role & controls" })
        .waitFor();

      await page.getByTestId("seat-host").click();
      await page
        .getByRole("button", { name: "Continue to the doctor" })
        .click();
      await page.getByTestId("seat-doctor").click();
      await page.getByRole("button", { name: "Show role & controls" }).click();
      await privateCard.getByRole("button", { name: /Guest 5/ }).click();
      await privateCard
        .getByRole("button", { name: "Lock my protection" })
        .click();

      await page.getByTestId("seat-host").click();
      await page
        .getByRole("button", { name: "Continue to the detective" })
        .click();
      await page.getByTestId("seat-detective").click();
      await page.getByRole("button", { name: "Show role & controls" }).click();
      await privateCard.getByRole("button", { name: /Guest 1/ }).click();
      await privateCard
        .getByRole("button", { name: "Lock my investigation" })
        .click();
      await page.getByRole("button", { name: "Show role & controls" }).click();
      await page.locator(".mafia-casebook .mafia-verdict-danger").waitFor();
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await page
        .getByRole("button", { name: "Show role & controls" })
        .waitFor();
      expect(await page.locator(".mafia-casebook").count()).toBe(0);

      await page.getByTestId("seat-host").click();
      await page.getByRole("button", { name: "Bring on the dawn" }).click();
      await page
        .getByText(/The doctor prevented an attack/)
        .first()
        .waitFor();
      await page.getByRole("button", { name: "Begin day discussion" }).click();
      await page
        .getByRole("button", { name: "End discussion", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Open the village ballot" })
        .click();
      await page.getByRole("button", { name: "Show role & controls" }).click();
      expect(await privateCard.locator(".mafia-target").count()).toBe(7);
      await privateCard.getByRole("button", { name: /Guest 2/ }).click();
      await privateCard
        .getByRole("button", { name: "Lock my village vote" })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);

      await page
        .getByRole("button", { name: "Rewrite scene", exact: true })
        .click();
      await page.getByTestId("seat-display").click();
      expect(await page.locator(".mafia-private-panel").count()).toBe(0);
      expect(await page.locator(".mafia-host-controls").count()).toBe(0);
      expect(await page.locator(".mafia-profile-card").count()).toBe(0);
      expect(await page.locator(".mafia-story-director").count()).toBe(0);
      expect(await page.content()).not.toContain("Cinnamon popcorn");
      expect(await page.content()).not.toContain("Baron Biscuit");
      expect(await page.content()).not.toContain("PRIVATE_SERVICE_FAILURE");
      await page
        .getByText("AI conducting the atmosphere", { exact: false })
        .waitFor();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page
        .getByText("1 of 8 decisions locked", { exact: true })
        .waitFor();
      expect(await page.locator(".mafia-game").getAttribute("class")).toContain(
        "mafia-display",
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);
      const commands = await page.evaluate(() => window.mafiaUiCommands);
      expect(
        commands
          .filter((command) => command.type === "attack")
          .map((command) => command.data),
      ).toEqual([
        { day: 1, targetId: "p4" },
        { day: 1, targetId: "p4" },
      ]);
      expect(commands.find((command) => command.type === "vote")?.data).toEqual(
        { day: 1, targetId: "p1" },
      );
      expect(
        commands
          .filter((command) => command.type === "room.storyGenerate")
          .every((command) => JSON.stringify(command.data) === "{}"),
      ).toBe(true);
      expect(
        commands
          .filter((command) => command.type === "room.storyToggle")
          .map((command) => command.data),
      ).toEqual([{ enabled: false }, { enabled: true }]);
      expect(errors).toEqual([]);
    } finally {
      await browser?.close();
      await new Promise<void>((done, reject) =>
        server.close((error) => (error ? reject(error) : done())),
      );
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    }
  },
  30000,
);
