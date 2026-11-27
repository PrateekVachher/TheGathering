import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  GameContext,
  Player,
  RoomStory,
  RoomView,
} from "../../../shared/types";
import { storyCue } from "../../../shared/story";
import { module as mafia } from "../server";
import DemoControls from "./DemoControls";
import { demoCharacters } from "./server";

const players: Player[] = demoCharacters.map((character, index) => ({
  id: `demo-seat-${index}`,
  name: character.name,
  profile: character.profile,
  team: index % 2,
  bot: true,
  connected: true,
  approved: true,
  pending: false,
}));
const ctx: GameContext = {
  players,
  actor: null,
  role: "host",
  now: 0,
  random: () => 0.999999,
};
function room(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: "DEMO01",
    role: "host",
    selfId: null,
    players,
    game: mafia.project(mafia.create(ctx, []), ctx),
    teams: ["Village", "Manor"],
    wins: {},
    seconds: 60,
    deadline: null,
    paused: false,
    remaining: null,
    version: 1,
    expiresAt: 999999,
    error: null,
    recovery: null,
    demo: true,
    ...overrides,
  };
}
function story(view: RoomView, overrides: Partial<RoomStory> = {}): RoomStory {
  return {
    available: true,
    enabled: true,
    status: "ready",
    key: storyCue(view.game!),
    title: "SCENE_TITLE",
    text: "PUBLIC_SCENE_TEXT",
    error: null,
    model: "gpt-5.6-luna",
    revision: 1,
    orchestration: { music: "night", voice: "hushed", cues: [] },
    ...overrides,
  };
}
function render(view: RoomView) {
  return renderToStaticMarkup(
    createElement(DemoControls, { room: view, send: () => {} }),
  );
}
function nextTag(html: string) {
  return html.match(/<button[^>]*>Next demo scene/)?.[0] ?? "";
}

describe("Guided demo controls", () => {
  it("does not appear in real rooms or other games", () => {
    expect(render(room({ demo: false }))).toBe("");
    expect(render(room({ demo: undefined }))).toBe("");
    expect(render(room({ game: null }))).toBe("");
    const view = room();
    expect(render({ ...view, game: { ...view.game!, id: "predict" } })).toBe(
      "",
    );
  });

  it("labels the fictional isolated experience and gives host-only navigation/preview", () => {
    const html = render(room());
    expect(html).toContain("Guided demo");
    expect(html).toContain("simulated fictional characters");
    expect(html).toContain("isolated from real rooms and scores");
    expect(html).toContain("Enable sound");
    expect(html).toContain("there is no autoplay");
    expect(html).toContain("Next demo scene");
    expect(html).toContain("Reset demo");
    expect(html).toContain("Preview a role");
    expect(html).toContain("Watch only · no private seat");
    expect(html).toContain(demoCharacters[0]!.name);
    expect(html).not.toContain(demoCharacters[0]!.profile.quirk);
    expect(html).not.toContain(demoCharacters[0]!.profile.snack);
    expect(nextTag(html)).not.toContain("disabled");
  });

  it.each(["display", "player"] as const)(
    "shows demo status to %s without actor controls or private information",
    (role) => {
      const view = room({ role, selfId: players[0]!.id });
      view.game!.data.own = {
        role: "PRIVATE_ROLE_SENTINEL",
        selection: "PRIVATE_TARGET_SENTINEL",
        investigations: ["PRIVATE_CASEBOOK_SENTINEL"],
      };
      const html = render(view);
      expect(html).toContain("Guided demo");
      expect(html).toContain('role="status"');
      expect(html).not.toContain("<button");
      expect(html).not.toContain("<select");
      expect(html).not.toContain("PRIVATE_");
      expect(html).not.toContain(demoCharacters[0]!.name);
    },
  );

  it("offers only frozen, approved bot IDs, never role labels, humans, or late bots", () => {
    const view = room({ selfId: players[2]!.id });
    view.players = [
      ...players.map((actor, index) =>
        index === 1 ? { ...actor, bot: false } : actor,
      ),
      { ...players[0]!, id: "late-bot", name: "LATE_BOT" },
      { ...players[0]!, id: "late-human", name: "REAL_PERSON", bot: false },
    ];
    const html = render(view);
    expect(html).toContain(`<option value="${players[2]!.id}" selected="">`);
    expect(html).not.toContain(`value="${players[1]!.id}"`);
    expect(html).not.toContain("LATE_BOT");
    expect(html).not.toContain("REAL_PERSON");
    expect(html).not.toContain("Your secret allegiance");
  });

  it("waits for the auto-generated briefing opening as well as an in-progress scene", () => {
    const view = room();
    for (const status of ["idle", "generating", "ready"] as const) {
      view.story = story(view, { status, key: "previous-scene" });
      const html = render(view);
      expect(nextTag(html)).toContain("disabled");
      expect(html).toContain("preparing the current scene");
      expect(html).not.toContain("SCENE_TITLE");
      expect(html).not.toContain("PUBLIC_SCENE_TEXT");
      expect(html.match(/<button[^>]*>Reset demo/)?.[0]).not.toContain(
        "disabled",
      );
    }
    view.story = story(view, { status: "generating" });
    expect(nextTag(render(view))).toContain("disabled");
    view.story = story(view);
    expect(nextTag(render(view))).not.toContain("disabled");
  });

  it("uses the exact instance-aware storyCue and permits built-in/offline narration", () => {
    const view = room();
    view.game!.instanceId = "new-demo-instance";
    view.story = story(view);
    expect(nextTag(render(view))).not.toContain("disabled");
    view.story.key = storyCue({
      ...view.game!,
      instanceId: "old-demo-instance",
    });
    expect(nextTag(render(view))).toContain("disabled");
    view.story.enabled = false;
    expect(nextTag(render(view))).not.toContain("disabled");
    view.story.enabled = true;
    view.story.available = false;
    expect(nextTag(render(view))).not.toContain("disabled");
  });

  it("gives a safe retry/off instruction on AI errors and always leaves Reset available", () => {
    const view = room();
    view.story = story(view, {
      status: "error",
      key: "unfinished-scene",
      error: "PRIVATE_SDK_STACK",
    });
    const html = render(view);
    expect(html).toContain("retry or switch off AI using the story controls");
    expect(html).not.toContain("PRIVATE_SDK_STACK");
    expect(nextTag(html)).toContain("disabled");
    expect(html.match(/<button[^>]*>Reset demo/)?.[0]).not.toContain(
      "disabled",
    );
  });

  it("stops Next at results or pause without disabling Reset", () => {
    const view = room({ paused: true });
    expect(nextTag(render(view))).toContain("disabled");
    expect(render(view).match(/<button[^>]*>Reset demo/)?.[0]).not.toContain(
      "disabled",
    );
    view.paused = false;
    view.game!.phase = "results";
    const html = render(view);
    expect(nextTag(html)).toContain("disabled");
    expect(html).toContain("fictional story is complete");
    expect(html.match(/<button[^>]*>Reset demo/)?.[0]).not.toContain(
      "disabled",
    );
  });
});
