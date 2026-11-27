import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  Data,
  GameComponentProps,
  GameModule,
  RoomView,
} from "../shared/types";
import { words } from "./clues/content";
import { prompts } from "./charades/content";
import { module as clues } from "./clues/server";
import { module as charades } from "./charades/server";
import CluesView from "./clues/View";
import CharadesView from "./charades/View";
import { categoryOptions as clueOptions } from "./clues/options";
import { categoryOptions as actingOptions } from "./charades/options";
import { act, display, host, player } from "./trivia/test-kit";

const cases: {
  module: GameModule;
  bank: { id: string; text: string; deck: string }[];
  options: readonly { id: string; label: string }[];
  View: ComponentType<GameComponentProps>;
  picker: string;
}[] = [
  {
    module: clues,
    bank: words,
    options: clueOptions,
    View: CluesView,
    picker: "Clue categories",
  },
  {
    module: charades,
    bank: prompts,
    options: actingOptions,
    View: CharadesView,
    picker: "Acting categories",
  },
];

for (const { module, bank, options, View, picker } of cases) {
  describe(`${module.id} category selection`, () => {
    it("deals each offered category to exhaustion, scores its last card, and never repeats", () => {
      for (const option of options) {
        let state = module.create(host, []);
        act(module, state, "category", { category: option.id });
        const expected = bank.filter(
          (entry) => option.id === "mixed" || entry.deck === option.id,
        );
        const dealt = new Set<string>();
        state = act(module, state, "begin");
        while (state.phase === "playing") {
          const entry = bank.find((item) => item.id === state.data.promptId)!;
          expect(entry, option.id).toBeDefined();
          expect(expected).toContain(entry);
          expect(dealt.has(entry.id)).toBe(false);
          dealt.add(entry.id);
          state = act(module, state, "correct", { promptId: entry.id });
        }
        expect(dealt).toEqual(new Set(expected.map((entry) => entry.id)));
        expect(state.phase).toBe("locked");
        expect(state.data.exhausted).toBe(true);
        expect(state.scores["team:0"]).toBe(dealt.size);
        state = act(module, act(module, state, "reveal"), "next");
        expect(state.phase).toBe("results");
      }
    });

    it("keeps seen cards used across category changes, but does not burn unseen briefing cards", () => {
      const state = module.create(host, []);
      const original = state.data.promptId;
      act(module, state, "category", { category: "movies" });
      expect(state.used).not.toContain(original);
      act(module, state, "category", { category: "classic" });
      expect(state.data.promptId).toBe(original);
      act(module, state, "category", { category: "movies" });
      act(module, state, "begin");
      const played = state.data.promptId;
      act(module, state, "correct", { promptId: played });
      const final = state.data.promptId;
      act(module, state, "reveal");
      act(module, state, "next");
      expect(state.data.selectedCategory).toBe("movies");
      expect([played, final]).not.toContain(state.data.promptId);
      act(module, state, "category", { category: "mixed" });
      expect(state.used).toEqual(expect.arrayContaining([played, final]));
      act(module, state, "category", { category: "movies" });
      expect([played, final]).not.toContain(state.data.promptId);
      expect(new Set(state.used).size).toBe(state.used.length);
    });

    it("rejects exhausted categories atomically, retaining useful quick-start alternatives", () => {
      const used = bank
        .filter((entry) => entry.deck === "movies")
        .map((entry) => entry.id);
      const state = module.create(host, used);
      const before = structuredClone(state);
      expect(() =>
        act(module, state, "category", { category: "movies" }),
      ).toThrow(/out of unused.*choose another category/i);
      expect(state).toEqual(before);
      act(module, state, "category", { category: "chaos" });
      expect(bank.find((entry) => entry.id === state.data.promptId)?.deck).toBe(
        "chaos",
      );
      expect(state.used).toEqual(expect.arrayContaining(used));
    });

    it("validates category, phase, and host authority with human-readable errors", () => {
      const state = module.create(host, []);
      const invalid: Data[] = [
        { category: "not-a-deck" },
        { category: 3 },
        { category: "movies", extra: true },
        {},
      ];
      for (const data of invalid)
        expect(() => act(module, state, "category", data)).toThrow(
          /choose one.*categor/i,
        );
      for (const ctx of [player(0), display])
        expect(() =>
          act(module, state, "category", { category: "movies" }, ctx),
        ).toThrow(/host/i);
      act(module, state, "begin");
      expect(() =>
        act(module, state, "category", { category: "movies" }),
      ).toThrow(/playing/i);
      act(module, state, "timeout");
      expect(() =>
        act(module, state, "category", { category: "movies" }),
      ).toThrow(/locked/i);
    });

    it("finishes cleanly when the last unused category card times out rather than being marked correct", () => {
      const movieCards = bank.filter((entry) => entry.deck === "movies");
      const state = module.create(
        host,
        movieCards.slice(0, -1).map((entry) => entry.id),
      );
      act(module, state, "category", { category: "movies" });
      expect(state.data.promptId).toBe(movieCards.at(-1)!.id);
      act(module, state, "begin");
      act(module, state, "timeout");
      act(module, state, "reveal");
      act(module, state, "next");
      expect(state.phase).toBe("results");
      expect(state.scores).toEqual({ "team:0": 0, "team:1": 0 });
    });

    it("migrates saved mixed states explicitly and keeps briefing prompts private", () => {
      const state = module.create(host, []);
      delete state.data.selectedCategory;
      expect(module.project(state, host).data.selectedCategory).toBe("mixed");
      for (const ctx of [host, display, player(0)]) {
        const data = module.project(state, ctx).data;
        expect(data.word).toBeUndefined();
        expect(data.prompt).toBeUndefined();
        expect(data.categoryOptions).toEqual(options);
      }
      act(module, state, "begin");
      expect(state.data.selectedCategory).toBe("mixed");
    });

    it("renders real briefing choices without shipping the deck, and disables guest controls", () => {
      const state = module.create(host, []);
      act(module, state, "category", { category: "chaos" });
      for (const ctx of [host, display, player(0)]) {
        const room: RoomView = {
          code: "WORDS",
          role: ctx.role,
          selfId: ctx.actor?.id ?? null,
          players: ctx.players,
          teams: ["Team A", "Team B"],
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
        const html = renderToStaticMarkup(
          createElement(View, { room, send: () => {} }),
        );
        expect(html).toContain(`aria-label="${picker}"`);
        expect(html).toMatch(
          /aria-pressed="true"[^>]*>Internet &amp; everyday chaos/,
        );
        for (const option of options)
          expect(html).toContain(option.label.replaceAll("&", "&amp;"));
        expect(html).not.toContain(
          String(state.data.word ?? state.data.prompt),
        );
        if (ctx.role !== "host")
          expect(html).toMatch(/disabled=""[^>]*aria-pressed/);
      }
    });
  });
}
