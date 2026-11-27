import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  GameContext,
  GameView,
  Player,
  RoomStory,
  RoomView,
} from "../../shared/types";
import { storyCue } from "../../shared/story";
import { viewDataSchema } from "./model";
import { module } from "./server";
import Mafia, { PrivateCard } from "./View";

const players: Player[] = Array.from({ length: 8 }, (_, index) => ({
  id: `p${index}`,
  name: `Guest ${index + 1}`,
  team: index % 2,
  approved: true,
  pending: false,
  connected: true,
}));
function ctx(index: number | null, role: GameContext["role"]): GameContext {
  return {
    players,
    actor: index === null ? null : players[index]!,
    role,
    now: 0,
    random: () => 0.999999,
  };
}
function room(
  context: GameContext,
  game: RoomView["game"],
  overrides: Partial<RoomView> = {},
): RoomView {
  return {
    code: "MANOR1",
    role: context.role,
    selfId: context.actor?.id ?? null,
    players,
    game,
    teams: ["One", "Two"],
    wins: {},
    seconds: 60,
    deadline: null,
    paused: false,
    remaining: null,
    version: 1,
    expiresAt: 999999,
    error: null,
    recovery: null,
    ...overrides,
  };
}

function story(game: GameView, overrides: Partial<RoomStory> = {}): RoomStory {
  return {
    available: true,
    enabled: true,
    status: "ready",
    key: storyCue(game),
    title: "An invitation in midnight blue",
    text: "A lantern flickers. Somewhere in the manor, a biscuit goes missing.",
    error: null,
    model: "gpt-5.6-luna",
    revision: 1,
    orchestration: {
      music: "night",
      voice: "hushed",
      cues: [{ effect: "door", delaySeconds: 1, volume: 0.3 }],
    },
    ...overrides,
  };
}
function render(view: RoomView) {
  return renderToStaticMarkup(
    createElement(Mafia, { room: view, send: () => {} }),
  );
}

describe("Mafia cinematic private-phone / public-TV view", () => {
  it("lets only the host edit the world and shows the chosen setting publicly", () => {
    const host = ctx(0, "host");
    const state = module.create(host, []);
    const setting = {
      theme: "Space mystery",
      location: "Europa orbital station",
      details: "A missing disco ball.",
    };
    for (const context of [host, ctx(1, "player"), ctx(null, "display")]) {
      const game = module.project(state, context);
      const html = render(
        room(context, game, { story: story(game, { setting }) }),
      );
      expect(html).toContain(setting.theme);
      expect(html).toContain(setting.location);
      expect(html).toContain(setting.details);
      if (context.role === "host") {
        expect(html).toContain('aria-label="Story theme and location"');
        expect(html).toContain("Build our story");
      } else {
        expect(html).not.toContain("Build our story");
        expect(html).not.toContain('name="Story theme"');
        expect(html).toContain('aria-label="Story setting"');
      }
    }
  });
  it("includes the complete briefing and a host Begin, with no sealed role in the markup", () => {
    const host = ctx(0, "host");
    const state = module.create(host, []);
    const html = renderToStaticMarkup(
      createElement(Mafia, {
        room: room(host, module.project(state, host)),
        send: () => {},
      }),
    );
    expect(html).toContain("mafia-manor");
    expect(html).toContain("Before the doors close");
    expect(html).toContain("Keep the night quiet");
    expect(html).toContain("strict majority");
    expect(html).toContain("Eliminated");
    expect(html).toContain("Begin · open private role cards");
    expect(html).not.toContain("Your secret allegiance");
    expect(html).not.toContain("Your living Mafia partners");
    expect(html).not.toContain("Reveal round");
  });

  it("keeps phone/host role controls sealed locally and puts host moderation outside the private card", () => {
    const host = ctx(0, "host");
    const state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    for (const context of [host, ctx(1, "player"), ctx(2, "player")]) {
      const html = renderToStaticMarkup(
        createElement(Mafia, {
          room: room(context, module.project(state, context)),
          send: () => {},
        }),
      );
      expect(html).toContain("Show role &amp; controls");
      expect(html).toContain("A secret, sealed.");
      expect(html).not.toContain("Your secret allegiance");
      expect(html).not.toContain("Lock my attack");
      expect(html).not.toContain("Your private casebook");
      if (context.role === "host") {
        expect(html).toContain('aria-label="Host stage controls"');
        expect(html).toContain("Close stage · 2 missing decisions abstain");
      } else expect(html).not.toContain('aria-label="Host stage controls"');
    }
  });

  it("renders a readable TV manor and progress without private roles or target actions, even with an actor", () => {
    const host = ctx(0, "host");
    const state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    const display = ctx(0, "display");
    const html = renderToStaticMarkup(
      createElement(Mafia, {
        room: room(display, module.project(state, display)),
        send: () => {},
      }),
    );
    expect(html).toContain("mafia-display");
    expect(html).toContain("0 of 2 decisions locked");
    expect(html).toContain("Guests of the manor");
    expect(html).not.toContain("Your private seat");
    expect(html).not.toContain("Show role");
    expect(html).not.toContain("Host stage controls");
    expect(html).not.toContain("mafia-target");
  });

  it("renders actual target cards and lock/abstain controls only from the authorized private DTO", () => {
    const host = ctx(0, "host");
    const state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    const data = viewDataSchema.parse(module.project(state, host).data);
    const html = renderToStaticMarkup(
      createElement(PrivateCard, {
        data,
        own: data.own!,
        paused: false,
        send: () => {},
      }),
    );
    expect(html).toContain("Your living Mafia partners");
    expect(html).toContain("Guest 2");
    expect(html).toContain("Lock my attack");
    expect(html).toContain("Abstain this stage");
    expect(html).toContain('aria-pressed="false"');
    expect(data.own!.targets.map((person) => person.id)).not.toContain("p0");
    expect(data.own!.targets.map((person) => person.id)).not.toContain("p1");
    expect(html).toContain("Guest 3");
    expect(html).toContain("Guest 8");
  });

  it("shows a private detective casebook, and never its result on the display", () => {
    const host = ctx(0, "host");
    let state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    state = module.command(state, { type: "close-stage" }, host);
    state = module.command(state, { type: "advance" }, host);
    state = module.command(state, { type: "close-stage" }, host);
    state = module.command(state, { type: "advance" }, host);
    const detective = ctx(2, "player");
    state = module.command(
      state,
      { type: "investigate", data: { day: 1, targetId: "p0" } },
      detective,
    );
    const data = viewDataSchema.parse(module.project(state, detective).data);
    const html = renderToStaticMarkup(
      createElement(PrivateCard, {
        data,
        own: data.own!,
        paused: false,
        send: () => {},
      }),
    );
    expect(html).toContain("Your private casebook");
    expect(html).toContain("Night 1");
    expect(html).toContain("mafia-verdict-danger");
    const display = ctx(null, "display");
    const publicHtml = renderToStaticMarkup(
      createElement(Mafia, {
        room: room(display, module.project(state, display)),
        send: () => {},
      }),
    );
    expect(publicHtml).not.toContain("casebook");
    expect(publicHtml).not.toContain("mafia-verdict");
  });
});

describe("Mafia optional story cards", () => {
  it.each(["host", "player"] as const)(
    "offers only the approved %s's own optional card, with bounded fields and consent off",
    (role) => {
      const context = ctx(1, role);
      const state = module.create(ctx(0, "host"), []);
      const game = module.project(state, context);
      const html = render(
        room(context, game, {
          story: story(game),
          players: players.map((person, index) => ({
            ...person,
            profile: {
              consent: false,
              nickname: `PRIVATE_OTHER_NICK_${index}`,
              snack: `PRIVATE_OTHER_SNACK_${index}`,
              quirk: `PRIVATE_OTHER_QUIRK_${index}`,
            },
          })),
        }),
      );
      expect(html).toContain("Your optional story card");
      expect(html).toContain("Name in tonight’s story");
      expect(html).toContain('name="nickname"');
      expect(html).toContain('value="Guest 2"');
      expect(html).toContain('maxLength="28"');
      expect(html).toContain('maxLength="40"');
      expect(html).toContain('maxLength="120"');
      expect(html).toContain(
        "Use these details in tonight’s AI story and narration",
      );
      expect(html).toContain("Entirely voluntary");
      expect(html).toContain("Nothing you type is sent");
      expect(html).not.toContain("PRIVATE_OTHER");
      expect(html).not.toContain('name="consent" checked');
      expect(html).toMatch(/disabled="">Save story card/);
      expect(html).toContain("Skip · keep my details private");
      expect(html).not.toContain("Your secret allegiance");
    },
  );

  it("uses only the selfProfile for edits and leaves unconsented server fields undisplayed", () => {
    const host = ctx(0, "host");
    const game = module.project(module.create(host, []), host);
    const profile = {
      consent: true,
      nickname: "Count Cocoa Lantern",
      snack: "Imaginary popcorn",
      quirk: "Always carries a fictional umbrella",
    };
    const optedIn = render(
      room(host, game, { story: story(game), selfProfile: profile }),
    );
    expect(optedIn).toContain('value="Count Cocoa Lantern"');
    expect(optedIn).toContain('value="Imaginary popcorn"');
    expect(optedIn).toContain("Always carries a fictional umbrella");
    expect(optedIn).toContain('name="consent" checked=""');
    expect(optedIn).toContain("Remove my shared details");
    const optedOut = render(
      room(host, game, {
        story: story(game),
        selfProfile: { ...profile, consent: false },
      }),
    );
    expect(optedOut).toContain('value="Guest 1"');
    expect(optedOut).not.toContain(profile.nickname);
    expect(optedOut).not.toContain(profile.snack);
    expect(optedOut).not.toContain(profile.quirk);
  });

  it("never renders a profile on a display, even if an actor and selfProfile are supplied", () => {
    const display = ctx(0, "display");
    const game = module.project(module.create(ctx(0, "host"), []), display);
    const html = render(
      room(display, game, {
        story: story(game),
        selfProfile: {
          consent: false,
          nickname: "PRIVATE_NICK",
          snack: "PRIVATE_SNACK",
          quirk: "PRIVATE_QUIRK",
        },
      }),
    );
    expect(html).not.toContain("Your optional story card");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("PRIVATE_");
    expect(html).not.toContain("Host storyteller controls");
  });

  it("hides collection when AI is unavailable or the self seat is missing, unapproved, or pending", () => {
    const host = ctx(0, "host");
    const game = module.project(module.create(host, []), host);
    for (const overrides of [
      { story: story(game, { available: false }) },
      { selfId: null },
      { selfId: "not-an-approved-seat" },
      {
        players: players.map((person, index) =>
          index === 0 ? { ...person, approved: false } : person,
        ),
      },
      {
        players: players.map((person, index) =>
          index === 0 ? { ...person, pending: true } : person,
        ),
      },
    ] satisfies Partial<RoomView>[]) {
      const html = render(
        room(host, game, { story: story(game), ...overrides }),
      );
      expect(html).not.toContain("Your optional story card");
      expect(html).not.toContain('name="snack"');
    }
    const unavailable = render(
      room(host, game, {
        story: story(game, { available: false }),
        selfProfile: {
          consent: true,
          nickname: "PRIVATE_NICK",
          snack: "PRIVATE_SNACK",
          quirk: "PRIVATE_QUIRK",
        },
      }),
    );
    expect(unavailable).toContain(
      "role-by-role instructions are guiding this game",
    );
    expect(unavailable).toContain("AI storytelling is not available");
    expect(unavailable).not.toContain("PRIVATE_");
    expect(unavailable).not.toContain("Copilot SDK");
    expect(render(room(host, game))).not.toContain("Your optional story card");
  });

  it("keeps the card available as a closed edit drawer after briefing, separately from the hidden role", () => {
    const host = ctx(0, "host");
    const state = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    const game = module.project(state, host);
    const html = render(room(host, game, { story: story(game) }));
    expect(html).toContain('<details class="mafia-profile-card">');
    expect(html).toContain("Edit your story details");
    expect(html).toContain("Show role &amp; controls");
    expect(html).not.toContain("Your secret allegiance");
  });
});

describe("Mafia public AI scene", () => {
  it.each(["host", "player", "display"] as const)(
    "shows a current ready scene and actual deployment credit to %s without exposing role state",
    (role) => {
      const context = ctx(0, role);
      const state = module.command(
        module.create(ctx(0, "host"), []),
        { type: "begin" },
        ctx(0, "host"),
      );
      const game = module.project(state, context);
      const ready = story(game, { model: "actual-foundry-deployment" });
      const html = render(room(context, game, { story: ready }));
      expect(html).toContain(ready.title);
      expect(html).toContain(ready.text);
      expect(html).toContain(
        "actual-foundry-deployment · Copilot SDK · Foundry",
      );
      expect(html).toContain("AI conducting the atmosphere");
      expect(html).toContain('data-story-state="ready"');
      expect(html).not.toContain("Your secret allegiance");
      expect(html).not.toContain("Your living Mafia partners");
      expect(html).not.toContain("Your private casebook");
      expect(html).not.toContain("The storyteller is setting the scene");
    },
  );

  it.each(["idle", "generating"] as const)(
    "shows an authored placeholder, never cached scene text or credits, while %s",
    (status) => {
      const host = ctx(0, "host");
      const game = module.project(module.create(host, []), host);
      const old = story(game, { status });
      const html = render(room(host, game, { story: old }));
      expect(html).toContain("The storyteller is setting the scene…");
      expect(html).toContain('aria-busy="true"');
      expect(html).not.toContain(old.text);
      expect(html).not.toContain(old.title);
      expect(html).not.toContain("AI conducting the atmosphere");
      expect(html).not.toContain("Copilot SDK");
    },
  );

  it("requires the exact storyCue, hiding a previous scene on round, stage, or narration changes", () => {
    const host = ctx(0, "host");
    const game = module.project(module.create(host, []), host);
    const old = story(game);
    const mismatched: GameView[] = [
      { ...game, round: game.round + 1 },
      { ...game, data: { ...game.data, stage: "discussion" } },
      { ...game, data: { ...game.data, narrationKey: "mafia" } },
    ];
    for (const current of mismatched) {
      const html = render(room(host, current, { story: old }));
      expect(html).toContain("The storyteller is setting the scene…");
      expect(html).not.toContain(old.title);
      expect(html).not.toContain(old.text);
      expect(html).not.toContain("AI conducting the atmosphere");
    }
    const staleError = render(
      room(host, mismatched[0]!, {
        story: { ...old, status: "error", error: "PRIVATE_INTERNAL_ERROR" },
      }),
    );
    expect(staleError).toContain('data-story-state="pending"');
    expect(staleError).not.toContain("PRIVATE_INTERNAL_ERROR");
    expect(staleError).not.toContain("Retry scene");
  });

  it("gives a safe error message and host-only recovery without raw errors or stale scene text", () => {
    const host = ctx(0, "host");
    const game = module.project(module.create(host, []), host);
    const failed = story(game, {
      status: "error",
      error: "PRIVATE_SERVICE_STACK_AND_CREDENTIAL",
    });
    const html = render(room(host, game, { story: failed }));
    expect(html).toContain("This scene couldn’t be written");
    expect(html).toContain("Retry scene");
    expect(html).toContain("Use standard instructions");
    expect(html).not.toContain(failed.title);
    expect(html).not.toContain(failed.text);
    expect(html).not.toContain("PRIVATE_SERVICE");
    expect(html).not.toContain("AI conducting the atmosphere");
    const display = ctx(null, "display");
    const publicHtml = render(room(display, game, { story: failed }));
    expect(publicHtml).toContain("The host can retry");
    expect(publicHtml).not.toMatch(/<button[^>]*>Retry scene/);
    expect(publicHtml).not.toContain("Host storyteller controls");
  });

  it("keeps disabled storytelling honest and exposes only explicit host direction controls", () => {
    const host = ctx(0, "host");
    const game = module.project(module.create(host, []), host);
    const disabled = story(game, { enabled: false });
    const html = render(room(host, game, { story: disabled }));
    expect(html).toContain("role-by-role instructions are guiding this game");
    expect(html).not.toContain(disabled.text);
    expect(html).not.toContain("AI conducting the atmosphere");
    expect(html).toContain('role="switch" aria-checked="false"');
    expect(html).toContain("Write our opening");
    expect(html).toContain("Host storyteller controls");
    const begun = module.command(
      module.create(host, []),
      { type: "begin" },
      host,
    );
    const playing = module.project(begun, host);
    expect(render(room(host, playing, { story: story(playing) }))).toContain(
      "Rewrite scene",
    );
    expect(
      render(room(ctx(1, "player"), game, { story: story(game) })),
    ).not.toContain("Write our opening");
  });
});
