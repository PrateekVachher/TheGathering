import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { ComponentType } from "react";
import { describe, expect, it } from "vitest";
import type {
  GameComponentProps,
  GameContext,
  GameModule,
  RoomView,
} from "../../shared/types";
import { module as feud } from "../feud/server";
import FeudView from "../feud/View";
import { module as trivia } from "./server";
import TriviaView from "./View";
import { module as categories } from "../categories/server";
import CategoriesView from "../categories/View";
import { module as spelling } from "../spelling/server";
import SpellingView from "../spelling/View";
import { module as connections } from "../connections/server";
import ConnectionsView from "../connections/View";
import { module as emoji } from "../emoji/server";
import EmojiView from "../emoji/View";
import { module as picture } from "../picture/server";
import PictureView from "../picture/View";
import { act, display, host, player, roster } from "./test-kit";

const entries: [GameModule, ComponentType<GameComponentProps>, string][] = [
  [feud, FeudView, "feud-board"],
  [trivia, TriviaView, "quiz-prompt"],
  [categories, CategoriesView, "category-letter"],
  [spelling, SpellingView, "spelling-stage"],
  [connections, ConnectionsView, "word-grid"],
  [emoji, EmojiView, "emoji-clue"],
  [picture, PictureView, "picture-mystery"],
];

function roomFor(ctx: GameContext, game: RoomView["game"]): RoomView {
  return {
    code: "TABLE1",
    role: ctx.role,
    selfId: ctx.actor?.id ?? null,
    players: roster,
    teams: ["Pumpkin", "Cranberry"],
    game,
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

describe.each(entries)("$0.id React view", (module, View, stageClass) => {
  it("renders ready/play/reveal for host, both teams, and display without accidental state leakage", () => {
    const state = module.create(host, []);
    state.data.privateSentinel = "PRIVATE_NOT_FOR_CLIENT_8239";
    for (const phase of ["briefing", "playing", "reveal"]) {
      if (phase === "playing") act(module, state, "begin");
      if (phase === "reveal") act(module, state, "reveal");
      for (const ctx of [host, display, player(0), player(1)]) {
        const projected = module.project(state, ctx);
        const html = renderToStaticMarkup(
          createElement(View, {
            room: roomFor(ctx, projected),
            send: () => {},
          }),
        );
        expect(html).toContain("game-panel");
        expect(JSON.stringify(projected)).not.toContain(
          "PRIVATE_NOT_FOR_CLIENT",
        );
        expect(html).not.toContain("PRIVATE_NOT_FOR_CLIENT");
        if (phase === "playing" && ctx.role === "display")
          expect(html).toContain(stageClass);
        if (module.id === "picture" && phase === "playing") {
          expect(html).toContain("/api/rooms/TABLE1/image?full=0");
          expect(html).not.toContain("full=1");
        }
        if (module.id === "spelling" && phase === "playing") {
          expect(html).toContain("Play / repeat word");
          expect(html).toContain("/audio/spelling/");
          expect(html).toContain('<option value="packaged" selected="">Packaged voice</option>');
          expect(html).toContain('<option value="azure">Azure voice</option>');
          expect(html).not.toContain("/speech?");
          expect(html).toContain("voices never switch automatically");
        }
      }
    }
  });
});
