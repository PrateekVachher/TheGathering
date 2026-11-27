import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Data, GameContext, GameState, Player } from "../../shared/types";
import {
  categories,
  celebrities,
  celebrityDirectory,
  celebritiesInCategory,
} from "./content";
import { celebrityCredits, getCelebrityPhoto, module } from "./server";

const players: Player[] = [
  "Alex",
  "Bo",
  "Casey",
  "Dee",
  "Em",
  "Fran",
  "Gus",
  "Hana",
].map((name, index) => ({
  id: `p${index}`,
  name,
  team: index % 2,
  connected: false,
  approved: true,
  pending: false,
}));
const host = (actor: Player | null = null): GameContext => ({
  players,
  actor,
  role: "host",
  now: 1000,
  random: () => 0,
});
function act(state: GameState, type: string, data?: Data, ctx = host()) {
  return module.command(structuredClone(state), { type, data }, ctx);
}
function finish(state: GameState) {
  return act(act(state, "reveal"), "next");
}

describe("Heads Up portrait bank", () => {
  it("bundles licensed recognizable portraits with complete credits and decodable JPEGs", () => {
    expect(celebrities.length).toBeGreaterThanOrEqual(32);
    expect(new Set(celebrities.map((person) => person.id)).size).toBe(
      celebrities.length,
    );
    expect(new Set(celebrities.map((person) => person.name)).size).toBe(
      celebrities.length,
    );
    expect(
      new Set(
        readdirSync(celebrityDirectory).filter((file) =>
          /^[a-f0-9]{16}\.jpg$/.test(file),
        ),
      ),
    ).toEqual(new Set(celebrities.map((person) => person.file)));
    for (const person of celebrities) {
      expect(person.file).toBe(`${person.id}.jpg`);
      expect(person.credit).toContain(person.license);
      expect(person.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      if (person.license.startsWith("CC BY"))
        expect(person.licenseUrl).toContain("creativecommons.org");
      const file = resolve(celebrityDirectory, person.file);
      expect(existsSync(file)).toBe(true);
      expect(readFileSync(file).subarray(0, 3)).toEqual(
        Buffer.from([0xff, 0xd8, 0xff]),
      );
    }
    expect(celebrityCredits).toHaveLength(celebrities.length);
    const output = execFileSync(
      "python",
      [
        "-c",
        [
          "import json",
          "from pathlib import Path",
          "from PIL import Image",
          "p=Path('assets')/'celebrities'",
          "items=json.loads((p/'manifest.json').read_text(encoding='utf-8'))",
          "for i in items:",
          " im=Image.open(p/i['file']);im.load()",
          " assert im.format=='JPEG' and im.size==(i['width'],i['height'])",
          " assert min(im.size)>=300",
          "print(len(items))",
        ].join("\n"),
      ],
      { encoding: "utf8", cwd: process.cwd() },
    );
    expect(Number(output.trim())).toBe(celebrities.length);
  });

  it("mixes every specialty and new politics, TV and pop-culture face into General without duplicate IDs", () => {
    expect(categories.map((category) => category.id)).toEqual([
      "hollywood",
      "music",
      "sports",
      "general",
    ]);
    expect(categories.some((category) => /bollywood/i.test(category.name))).toBe(
      false,
    );
    const general = celebritiesInCategory("general");
    expect(general.map((person) => person.name)).toEqual(
      celebrities.map((person) => person.name),
    );
    expect(new Set(general.map((person) => person.id)).size).toBe(general.length);
    for (const id of ["hollywood", "music", "sports"] as const) {
      const specialty = celebritiesInCategory(id);
      expect(specialty).toHaveLength(8);
      for (const person of specialty) expect(general).toContain(person);
    }
    for (const name of [
      "Barack Obama",
      "Donald Trump",
      "Joe Biden",
      "Kamala Harris",
      "Elizabeth II",
      "Oprah Winfrey",
      "Gordon Ramsay",
      "David Attenborough",
      "Kim Kardashian",
      "MrBeast",
    ]) {
      expect(general.find((person) => person.name === name)?.categoryId).toBe(
        "general",
      );
    }
  });
});

describe("Heads Up lifecycle and scoring", () => {
  it("lets the host choose a category without consuming faces and completes all three rounds", () => {
    const previous = celebrities
      .filter((person) => person.categoryId === "hollywood")
      .slice(0, 2)
      .map((person) => person.id);
    let state = module.create(host(), [...previous, previous[0]!, "unknown"]);
    expect(state.phase).toBe("briefing");
    expect(state.rounds).toBe(3);
    expect(state.used).toEqual(previous);
    expect(state.data.promptId).toBe("");
    state = act(state, "category", { categoryId: "music" });
    expect(state.used).toEqual(previous);
    state = act(state, "begin");
    expect(state.data.team).toBe(0);
    expect(state.data.guesserId).toBe("p0");
    expect(
      celebrities.find((person) => person.id === state.data.promptId)
        ?.categoryId,
    ).toBe("music");
    state = act(state, "correct", { promptId: state.data.promptId! });
    state = act(state, "timeout");
    expect(state.phase).toBe("locked");
    expect(() =>
      act(state, "correct", { promptId: state.data.promptId! }),
    ).toThrow(/locked/i);
    const used = [...state.used];
    state = finish(state);
    expect(state.phase).toBe("briefing");
    expect(state.round).toBe(2);
    expect(state.data.guesserId).toBe("p1");
    expect(state.data.history).toEqual([]);
    expect(state.used).toEqual(used);
    expect(state.scores["team:0"]).toBe(1);
    state = act(state, "category", { categoryId: "sports" });
    state = act(state, "begin");
    state = act(state, "correct", { promptId: state.data.promptId! });
    state = finish(state);
    expect(state.data.guesserId).toBe("p2");
    expect(state.data.team).toBe(0);
    state = finish(act(state, "begin"));
    expect(state.phase).toBe("results");
    expect(state.scores).toEqual({ "team:0": 1, "team:1": 1 });
    expect(new Set(state.used).size).toBe(state.used.length);
  });

  it("scores only the active team, passes without penalty and ignores delayed duplicate cards", () => {
    let state = act(module.create(host(), []), "begin");
    const first = state.data.promptId!;
    state = act(state, "correct", { promptId: first });
    const second = state.data.promptId!;
    expect(second).not.toBe(first);
    state = act(state, "correct", { promptId: first });
    state = act(state, "pass", { promptId: first });
    expect(state.data.promptId).toBe(second);
    expect(state.scores).toEqual({ "team:0": 1, "team:1": 0 });
    expect(state.data.correct).toBe(1);
    state = act(state, "pass", { promptId: second });
    state = act(state, "pass", { promptId: second });
    expect(state.data.passed).toBe(1);
    expect(state.scores["team:0"]).toBe(1);
    expect(state.data.history).toHaveLength(2);
    expect(() =>
      act(state, "correct", { promptId: "0000000000000000" }),
    ).toThrow(/current card/i);
    expect(() =>
      act(state, "correct", { promptId: state.data.promptId!, team: 1 }),
    ).toThrow();
    expect(() => act(state, "pass", {})).toThrow();
  });

  it("locks a depleted category once, retains the final point, and offers another category next round", () => {
    let state = act(module.create(host(), []), "begin");
    const count = celebrities.filter(
      (person) => person.categoryId === "hollywood",
    ).length;
    for (let index = 0; index < count; index++)
      state = act(state, "correct", { promptId: state.data.promptId! });
    expect(state.phase).toBe("locked");
    expect(state.data.exhausted).toBe(true);
    expect(state.scores["team:0"]).toBe(count);
    expect(state.data.history).toHaveLength(count);
    expect(new Set(state.used).size).toBe(count);
    state = finish(state);
    expect(state.phase).toBe("briefing");
    expect(state.data.categoryId).not.toBe("hollywood");
    state = act(state, "category", { categoryId: "hollywood" });
    expect(() => act(state, "begin")).toThrow(/choose another/i);
    state = act(state, "category", { categoryId: "general" });
    expect(act(state, "begin").phase).toBe("playing");

    const allPlayed = module.create(
      host(),
      celebrities.map((person) => person.id),
    );
    expect(allPlayed.data.exhausted).toBe(true);
    expect(module.project(allPlayed, host()).data.bankExhausted).toBe(true);
    expect(() => act(allPlayed, "begin")).toThrow(/choose another/i);
  });

  it("shares unseen IDs between specialties and General through category changes and General exhaustion", () => {
    let state = act(module.create(host(), []), "begin");
    state = act(state, "correct", { promptId: state.data.promptId! });
    const specialtyUsed = [...state.used];
    state = finish(state);
    state = act(state, "category", { categoryId: "general" });
    const projected = module.project(state, host());
    const general = (projected.data.categories as Data[]).find(
      (category) => category.id === "general",
    );
    expect(general?.total).toBe(celebrities.length);
    expect(general?.remaining).toBe(celebrities.length - specialtyUsed.length);
    expect(JSON.parse(JSON.stringify(projected)) as unknown).toEqual(projected);
    state = act(state, "begin");
    expect(specialtyUsed).not.toContain(state.data.promptId);
    const mixedUsed = [...state.used];
    state = finish(state);
    state = act(state, "category", { categoryId: "hollywood" });
    state = act(state, "begin");
    expect(mixedUsed).not.toContain(state.data.promptId);

    let mixed = module.create(host(), specialtyUsed);
    mixed = act(mixed, "category", { categoryId: "general" });
    mixed = act(mixed, "begin");
    while (mixed.phase === "playing")
      mixed = act(mixed, "correct", { promptId: mixed.data.promptId! });
    expect(mixed.phase).toBe("locked");
    expect(mixed.data.exhausted).toBe(true);
    expect(mixed.data.correct).toBe(celebrities.length - specialtyUsed.length);
    expect(new Set(mixed.used).size).toBe(celebrities.length);
    expect(module.project(mixed, host()).data.bankExhausted).toBe(true);
    expect(finish(mixed).phase).toBe("results");
  });

  it("explicitly aliases legacy global saved categories and stale category commands to General", () => {
    const saved = module.create(host(), []);
    saved.data.categoryId = "global";
    const briefing = module.project(saved, host());
    expect(briefing.data.categoryId).toBe("general");
    expect(briefing.data.categoryName).toBe(
      "General · pop culture & public figures",
    );
    let state = act(saved, "begin");
    expect(state.data.categoryId).toBe("general");
    state.data.categoryId = "global";
    expect(getCelebrityPhoto(state)?.id).toBe(state.data.promptId);
    state = act(state, "pass", { promptId: state.data.promptId! });
    expect(state.data.categoryId).toBe("general");
    const stale = act(module.create(host(), []), "category", {
      categoryId: "global",
    });
    expect(stale.data.categoryId).toBe("general");

    state.data.categoryId = "global";
    state.data.promptId = "0000000000000000";
    expect(module.project(state, host()).data.retiredPrompt).toBe(true);
    expect(getCelebrityPhoto(state)).toBeNull();
    state = act(state, "pass", { promptId: state.data.promptId });
    expect(module.project(state, host()).data.retiredPrompt).toBe(false);
    expect(getCelebrityPhoto(state)).not.toBeNull();
  });

  it("rotates eligible guessers deterministically, including the host without needing phones", () => {
    const ctx = host(players[0]);
    ctx.players = [
      ...players,
      { ...players[0]!, id: "pending", pending: true },
    ];
    let state = module.create(ctx, []);
    state.rounds = 8;
    for (let round = 1; round <= 8; round++) {
      state = act(state, "begin", undefined, ctx);
      expect(state.data.guesserId).toBe(`p${round - 1}`);
      expect(state.data.team).toBe((round - 1) % 2);
      state = finish(state);
    }
    expect(state.phase).toBe("results");
    const empty = {
      ...host(),
      players: players.filter((player) => player.team === 1),
    };
    expect(() =>
      act(module.create(empty, []), "begin", undefined, empty),
    ).toThrow(/approved player/i);
  });

  it("validates phases, category payloads and host-only permissions", () => {
    const state = module.create(host(), []);
    for (const role of ["player", "display"] as const) {
      for (const type of [
        "category",
        "begin",
        "correct",
        "pass",
        "timeout",
        "reveal",
        "next",
      ])
        expect(() =>
          act(state, type, {}, { ...host(players[0]), role }),
        ).toThrow(/host/i);
    }
    expect(() => act(state, "category", { categoryId: "obscure" })).toThrow();
    expect(() =>
      act(state, "category", { categoryId: "music", extra: true }),
    ).toThrow();
    for (const type of ["correct", "pass", "timeout", "reveal", "next"])
      expect(() => act(state, type)).toThrow(/briefing/i);
    const playing = act(state, "begin");
    expect(() => act(playing, "category", { categoryId: "music" })).toThrow(
      /playing/i,
    );
    expect(() => act(playing, "next")).toThrow(/playing/i);
    expect(() => act(playing, "begin")).toThrow(/playing/i);
    expect(() => act(state, "unknown")).toThrow(/unknown/i);
  });
});

describe("Heads Up projection and media allowlists", () => {
  it("keeps all answers and credits off the current guesser’s phone or host screen until reveal", () => {
    let state = act(module.create(host(), []), "begin");
    const first = state.data.promptId!;
    state = act(state, "correct", { promptId: first });
    for (const phaseState of [state, act(state, "timeout")]) {
      for (const role of ["host", "player"] as const) {
        const view = module.project(phaseState, { ...host(players[0]), role });
        expect(view.data.isGuesser).toBe(true);
        for (const key of [
          "name",
          "photoId",
          "credit",
          "source",
          "history",
          "used",
        ])
          expect(view.data[key]).toBeUndefined();
        const serialized = JSON.stringify(view);
        for (const person of celebrities) {
          expect(serialized).not.toContain(person.name);
          expect(serialized).not.toContain(person.source);
        }
      }
    }
    const pending = { ...players[2]!, pending: true };
    expect(
      module.project(state, { ...host(pending), role: "player" }).data.name,
    ).toBeUndefined();
    expect(
      module.project(state, { ...host(), role: "player" }).data.name,
    ).toBeUndefined();
    const display = module.project(state, {
      ...host(players[0]),
      role: "display",
    });
    expect(display.data.photoId).toBe(state.data.promptId);
    expect(display.data.name).toBeTruthy();
    expect(display.data.history).toBeUndefined();
    expect(
      module.project(state, { ...host(players[2]), role: "player" }).data.name,
    ).toBe(display.data.name);
    const reveal = module.project(act(state, "reveal"), host(players[0]));
    expect(reveal.data.name).toBe(display.data.name);
    expect(reveal.data.history).toHaveLength(1);
    expect(reveal).not.toHaveProperty("used");
  });

  it("resolves only the dealt face, plus turn history after reveal, never arbitrary files", () => {
    const initial = module.create(host(), []);
    expect(getCelebrityPhoto(initial)).toBeNull();
    let state = act(initial, "begin");
    const first = String(state.data.promptId);
    const photo = getCelebrityPhoto(state);
    expect(photo?.id).toBe(first);
    expect(existsSync(photo!.file)).toBe(true);
    state = act(state, "pass", { promptId: first });
    expect(getCelebrityPhoto(state, first)).toBeNull();
    expect(getCelebrityPhoto(state, "../manifest.json")).toBeNull();
    expect(getCelebrityPhoto(act(state, "reveal"), first)?.id).toBe(first);
    const unused = celebrities.find(
      (person) => !state.used.includes(person.id),
    )!;
    expect(getCelebrityPhoto(act(state, "reveal"), unused.id)).toBeNull();
    expect(getCelebrityPhoto({ ...state, data: {} })).toBeNull();
    expect(getCelebrityPhoto({ ...state, id: "clues" })).toBeNull();
  });
});
