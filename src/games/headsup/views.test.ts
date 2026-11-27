import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GameContext, GameState, RoomView } from "../../shared/types";
import { celebrities } from "./content";
import { module } from "./server";
import HeadsUpView from "./View";

const player = {
  id: "p0",
  name: "Alex",
  team: 0,
  connected: false,
  approved: true,
  pending: false,
};
const host: GameContext = {
  players: [player, { ...player, id: "p1", name: "Bo", team: 1 }],
  actor: null,
  role: "host",
  now: 1000,
  random: () => 0,
};
function render(state: GameState, ctx = host) {
  const room: RoomView = {
    code: "ABCDE",
    role: ctx.role,
    selfId: ctx.actor?.id ?? null,
    players: ctx.players,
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
  return renderToStaticMarkup(
    createElement(HeadsUpView, { room, send: () => {} }),
  );
}

describe("Heads Up face-card view", () => {
  it("renders a real category picker during briefing, with no celebrity photos or answers", () => {
    const markup = render(module.create(host, []));
    for (const label of [
      "Hollywood icons",
      "Music superstars",
      "Sports legends",
      "General · pop culture &amp; public figures",
    ])
      expect(markup).toContain(label);
    expect(markup).toContain("Choose your category");
    expect(markup).toContain("60 seconds");
    expect(markup).toContain("mirrors and");
    expect(markup).toContain("not political opinions or gossip");
    expect(markup).not.toContain("Bollywood");
    expect(markup).toContain("Let’s play");
    expect(markup).not.toContain("<img");
    for (const person of celebrities) expect(markup).not.toContain(person.name);
  });

  it("renders General selected with the entire mixed bank, rather than only general-exclusive faces", () => {
    const state = module.command(
      module.create(host, []),
      { type: "category", data: { categoryId: "general" } },
      host,
    );
    const markup = render(state);
    expect(markup).toMatch(
      /aria-pressed="true"[^>]*><strong>General · pop culture &amp; public figures/,
    );
    expect(markup).toContain(`${celebrities.length} unseen faces`);
    expect(markup).not.toContain("<img");
  });

  it("explains how to continue an old saved turn whose portrait has been retired", () => {
    const state = module.command(module.create(host, []), { type: "begin" }, host);
    state.data.categoryId = "global";
    state.data.promptId = "0000000000000000";
    const markup = render(state);
    expect(markup).toContain("This saved face was retired in the category refresh");
    expect(markup).toContain("Pass · next face");
    expect(markup).not.toContain("<img");
    expect(markup).not.toContain("Watch the TV behind the guesser");
  });

  it("shows a contain portrait and full answer on TV but no image, credit, history or answer to a guessing host", () => {
    let state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    const first = celebrities.find(
      (person) => person.id === state.data.promptId,
    )!;
    state = module.command(
      state,
      { type: "correct", data: { promptId: first.id } },
      host,
    );
    const current = celebrities.find(
      (person) => person.id === state.data.promptId,
    )!;
    const tv = render(state, { ...host, role: "display" });
    expect(tv).toContain(current.name);
    expect(tv).toContain(
      `/api/rooms/ABCDE/celebrity-photo?prompt=${current.id}`,
    );
    expect(tv).toContain(`alt="Portrait of ${current.name}"`);
    expect(tv).not.toContain("Correct · +1</button>");
    expect(tv).not.toContain(first.name);
    for (const role of ["host", "player"] as const) {
      const privateScreen = render(state, { ...host, actor: player, role });
      expect(privateScreen).toContain("Look at your friends");
      expect(privateScreen).not.toContain("<img");
      expect(privateScreen).not.toContain(current.name);
      expect(privateScreen).not.toContain(
        current.source.replaceAll("&", "&amp;"),
      );
      expect(privateScreen).not.toContain(first.name);
    }
    expect(render(state, { ...host, actor: player })).toContain(
      "Pass · next face",
    );
    state = module.command(state, { type: "timeout" }, host);
    expect(render(state, { ...host, actor: player })).not.toContain(
      "Pass · next face",
    );
    state = module.command(state, { type: "reveal" }, host);
    const revealed = render(state, { ...host, actor: player });
    expect(revealed).toContain(first.name);
    expect(revealed).toContain(current.name);
    expect(revealed).toContain("This turn’s star line-up");
    expect(revealed).toContain(
      `/api/rooms/ABCDE/celebrity-photo?prompt=${first.id}`,
    );
  });
});
