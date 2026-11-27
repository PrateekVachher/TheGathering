import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  GameComponentProps,
  GameContext,
  GameModule,
  GameState,
  Player,
  RoomView,
} from "../../shared/types";
import { module as drawing } from "./server";
import DrawingView from "./View";
import { module as clues } from "../clues/server";
import CluesView from "../clues/View";
import { module as charades } from "../charades/server";
import CharadesView from "../charades/View";
import { module as telephone } from "../telephone/server";
import TelephoneView from "../telephone/View";

const players: Player[] = ["Alex", "Bo", "Casey", "Dee"].map((name, index) => ({
  id: `p${index}`,
  name,
  team: index % 2,
  connected: true,
  approved: true,
  pending: false,
}));
const host: GameContext = {
  players,
  role: "host",
  actor: null,
  now: 1000,
  random: () => 0,
};
function room(game: GameModule, state: GameState, ctx: GameContext): RoomView {
  return {
    code: "ABCDE",
    role: ctx.role,
    selfId: ctx.actor?.id ?? null,
    players,
    teams: ["Cranberry", "Gravy"],
    game: game.project(state, ctx),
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
const send: GameComponentProps["send"] = () => {};

describe("owned game views", () => {
  it("exposes drawing and telephone paper selectors in the module briefing Views", () => {
    let drawingState = drawing.create(host, []);
    const drawingBriefing = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, drawingState, host),
        send,
      }),
    );
    expect(drawingBriefing).toContain("Paper &amp; spoken guesses");
    drawingState = drawing.command(
      drawingState,
      { type: "mode", data: { mode: "paper" } },
      host,
    );
    const paperDrawing = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, drawingState, host),
        send,
      }),
    );
    expect(paperDrawing).toContain("Actor-only laptop handoff");
    expect(paperDrawing).not.toContain("A squirrel carrying an umbrella");
    let telephoneState = telephone.create(host, []);
    const telephoneBriefing = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, telephoneState, host),
        send,
      }),
    );
    expect(telephoneBriefing).toContain("Paper &amp; pens");
    telephoneState = telephone.command(
      telephoneState,
      { type: "mode", data: { mode: "paper" } },
      host,
    );
    const paperTelephone = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, telephoneState, host),
        send,
      }),
    );
    expect(paperTelephone).toContain("Fold the phrase out of sight");
    expect(paperTelephone).toContain("No digital drawings are collected");
  });

  it("renders two live TV canvases without revealing the prompt and keeps editing controls on the active phone", () => {
    let state = drawing.command(
      drawing.create(host, []),
      { type: "begin" },
      host,
    );
    const phone = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, state, {
          ...host,
          role: "player",
          actor: players[0]!,
        }),
        send,
      }),
    );
    expect(phone).toContain("<canvas");
    expect(phone).toContain("Undo");
    expect(phone).toContain("A squirrel carrying an umbrella");
    const tv = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(tv.match(/<canvas/g)).toHaveLength(2);
    expect(tv).toContain('aria-label="Team drawing canvases"');
    expect(tv).not.toContain("Undo");
    expect(tv).not.toContain("A squirrel carrying an umbrella");
    state = drawing.command(state, { type: "reveal" }, host);
    const gallery = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(gallery.match(/<canvas/g)).toHaveLength(2);
    expect(gallery).toContain("A squirrel carrying an umbrella");
  });

  it("offers a team-device takeover and removes editing and guessing from a former drawer", () => {
    let state = drawing.command(
      drawing.create(host, []),
      { type: "begin" },
      host,
    );
    const next = { ...host, role: "player" as const, actor: players[2]! };
    const before = renderToStaticMarkup(
      createElement(DrawingView, { room: room(drawing, state, next), send }),
    );
    expect(before).toContain("Use this device to draw");
    state = drawing.command(
      state,
      {
        type: "take-drawing",
        data: { promptId: state.data.promptId, drawerId: "p0" },
      },
      next,
    );
    const former = renderToStaticMarkup(
      createElement(DrawingView, {
        room: room(drawing, state, {
          ...host,
          role: "player",
          actor: players[0]!,
        }),
        send,
      }),
    );
    expect(former).toContain("seen this round");
    expect(former).not.toContain("Send guess");
    expect(former).not.toContain("Undo");
    expect(former).not.toContain("A squirrel carrying an umbrella");
  });

  it("keeps the clue word out of a guessing host’s rendered controls but puts it on the TV", () => {
    const state = clues.command(
      clues.create(host, []),
      { type: "begin" },
      host,
    );
    const privateScreen = renderToStaticMarkup(
      createElement(CluesView, {
        room: room(clues, state, { ...host, actor: players[0]! }),
        send,
      }),
    );
    expect(privateScreen).not.toContain("Avocado");
    const tv = renderToStaticMarkup(
      createElement(CluesView, {
        room: room(clues, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(tv).toContain("Avocado");
  });

  it("renders actor-only laptop controls separately from the public charades screen", () => {
    let state = charades.command(
      charades.create(host, []),
      { type: "begin" },
      host,
    );
    state = charades.command(
      state,
      { type: "laptop-reveal", data: { visible: true } },
      host,
    );
    const privateScreen = renderToStaticMarkup(
      createElement(CharadesView, { room: room(charades, state, host), send }),
    );
    expect(privateScreen).toContain("Trying to fold a fitted sheet");
    const tv = renderToStaticMarkup(
      createElement(CharadesView, {
        room: room(charades, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(tv).not.toContain("Trying to fold a fitted sheet");
    expect(tv).not.toContain("Reveal on laptop");
  });

  it("renders private telephone phrase entry and real drawing controls without leaking to the TV", () => {
    let state = telephone.command(
      telephone.create(host, []),
      { type: "begin" },
      host,
    );
    const phoneContext: GameContext = {
      ...host,
      role: "player",
      actor: players[0]!,
    };
    const phrasePhone = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, state, phoneContext),
        send,
      }),
    );
    expect(phrasePhone).toContain("<textarea");
    expect(phrasePhone).toContain("A sleepy dragon orders breakfast");
    const phraseTv = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(phraseTv).not.toContain("A sleepy dragon orders breakfast");
    state = telephone.command(state, { type: "skip-missing" }, host);
    state = telephone.command(state, { type: "advance" }, host);
    const drawingPhone = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, state, phoneContext),
        send,
      }),
    );
    expect(drawingPhone).toContain("<canvas");
    expect(drawingPhone).toContain("Seal my drawing");
    const drawingTv = renderToStaticMarkup(
      createElement(TelephoneView, {
        room: room(telephone, state, { ...host, role: "display" }),
        send,
      }),
    );
    expect(drawingTv).not.toContain("<canvas");
    expect(drawingTv).not.toContain("Seal my drawing");
  });
});
