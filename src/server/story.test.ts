import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { RoomEngine } from "./engine";
import { games } from "./registry";
import type { SnapshotStore } from "./persistence";
import {
  buildStoryInput,
  StoryDirector,
  storyOutputSchema,
  type StoryGenerator,
  type StoryInput,
} from "./story";
import { defaultStorySetting, storyCue } from "../shared/story";
class MemoryStore implements SnapshotStore {
  private values = new Map<string, unknown>();
  async load() {
    return [...this.values.values()];
  }
  async save(code: string, value: unknown) {
    this.values.set(code, structuredClone(value));
  }
  async remove(code: string) {
    this.values.delete(code);
  }
}
async function setup() {
  const store = new MemoryStore();
  const engine = new RoomEngine(store, games, {
    storyAvailable: true,
    storyModel: "gpt-5.6-luna",
  });
  await engine.init();
  const room = await engine.create(),
    host = engine.authorize(room.code, room.token, "host");
  const command = (
    type: string,
    data?: Parameters<typeof engine.command>[2]["data"],
  ) => {
    const game = engine.get(room.code).game;
    return engine.command(room.code, host, {
      requestId: crypto.randomUUID(),
      type,
      data,
      gameId: game?.id,
      round: game?.round,
      instanceId: game?.instanceId,
      ...(typeof game?.data.stage === "string" ||
      typeof game?.data.stage === "number"
        ? { stage: game.data.stage }
        : {}),
    });
  };
  for (let i = 0; i < 6; i++) {
    await command("room.add", { name: `Person${i}` });
    await engine.connection(
      room.code,
      engine.get(room.code).players[i]!.id,
      true,
    );
  }
  const players = engine.get(room.code).players;
  await engine.command(
    room.code,
    { role: "player", playerId: players[0]!.id },
    {
      requestId: crypto.randomUUID(),
      type: "room.profile",
      data: {
        consent: true,
        nickname: "Biscuit",
        snack: "pretzels",
        quirk: "wears a fictional detective hat",
      },
    },
  );
  await command("room.start", { gameId: "mafia", rounds: 1 });
  return {
    store,
    engine,
    code: room.code,
    host,
    command,
    players: engine.get(room.code).players,
  };
}
const output = (input: StoryInput) =>
  storyOutputSchema.parse({
    title: `Scene ${input.stage}`,
    narration: `${input.setting.location} waits quietly for ${input.characters.map((c) => c.nickname).join(" and ") || "the anonymous guests"}. Every candle has a story.`,
    orchestration: {
      music: "night",
      voice: "measured",
      cues: [{ effect: "clock", delaySeconds: 1, volume: 0.15 }],
    },
  });
describe("personalised story privacy and authority", () => {
  const setting = {
    theme: "Space-station whodunit",
    location: "Europa orbital station",
    details: "A playful zero-gravity reunion with a missing disco ball.",
  };
  it("restores rooms saved before custom worlds existed with a usable default setting", async () => {
    const f = await setup();
    const saved = structuredClone(f.engine.get(f.code));
    await f.store.save(f.code, {
      ...saved,
      story: Object.fromEntries(
        Object.entries(saved.story).filter(([key]) => key !== "setting"),
      ),
    });
    const restored = new RoomEngine(f.store, games, { storyAvailable: true });
    await restored.init();
    const view = restored.view(f.code, { role: "display", playerId: null });
    expect(view.story?.setting).toEqual(defaultStorySetting);
    expect(buildStoryInput(restored.get(f.code), view).setting).toEqual(
      defaultStorySetting,
    );
    expect(restored.get(f.code).game).toEqual(saved.game);
  });
  it("accepts bounded host story settings without changing roles or exposing private state", async () => {
    const f = await setup();
    const original = structuredClone(f.engine.get(f.code).game);
    for (const role of ["display", "player"] as const) {
      await expect(
        f.engine.command(
          f.code,
          { role, playerId: f.players[0]!.id },
          {
            requestId: crypto.randomUUID(),
            type: "room.storySetting",
            data: setting,
          },
        ),
      ).rejects.toThrow(/host/i);
    }
    for (const invalid of [
      { ...setting, theme: " " },
      { ...setting, theme: "x".repeat(81) },
      { ...setting, location: "x".repeat(101) },
      { ...setting, details: "x".repeat(301) },
    ])
      await expect(f.command("room.storySetting", invalid)).rejects.toThrow();
    await f.command("room.storySetting", setting);
    const stored = f.engine.get(f.code);
    const display = f.engine.view(f.code, { role: "display", playerId: null });
    expect(display.story?.setting).toEqual(setting);
    const input = buildStoryInput(stored, display);
    expect(input.setting).toEqual(setting);
    expect(JSON.stringify(input)).not.toMatch(
      /Person[0-9]|playerId|roles|targets/,
    );
    expect(stored.game).toEqual(original);
    expect(stored.story).toMatchObject({
      requested: true,
      history: [],
      text: "",
      enabled: true,
    });
  });
  it("preserves the world through profile edits, story toggles, new games, demo reset and restart", async () => {
    const f = await setup();
    await f.command("room.storySetting", setting);
    await f.engine.command(
      f.code,
      { role: "player", playerId: f.players[0]!.id },
      {
        requestId: crypto.randomUUID(),
        type: "room.profile",
        data: { consent: false, nickname: "", snack: "", quirk: "" },
      },
    );
    await f.command("room.storyToggle", { enabled: false });
    await f.command("room.storyToggle", { enabled: true });
    expect(f.engine.get(f.code).story.setting).toEqual(setting);
    await f.command("room.leave");
    await f.command("room.start", { gameId: "mafia", rounds: 1 });
    await f.command("begin");
    const game = structuredClone(f.engine.get(f.code).game);
    const restored = new RoomEngine(f.store, games, { storyAvailable: true });
    await restored.init();
    expect(restored.get(f.code).story.setting).toEqual(setting);
    expect(restored.get(f.code).game).toEqual(game);
    const demo = await f.engine.create([], true);
    const host = f.engine.authorize(demo.code, demo.token, "host");
    for (const [type, data] of [
      ["room.storySetting", setting],
      ["room.demoReset", undefined],
    ] as const)
      await f.engine.command(demo.code, host, {
        requestId: crypto.randomUUID(),
        type,
        data,
      });
    expect(f.engine.get(demo.code).story.setting).toEqual(setting);
  });
  it("discards the previous world and its history when a setting changes during generation", async () => {
    const f = await setup();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const inputs: StoryInput[] = [];
    const director = new StoryDirector(f.engine, {
      generate: async (input) => {
        inputs.push(input);
        if (inputs.length === 1) await gate;
        return output(input);
      },
    });
    f.engine.onChange = (code) => director.schedule(code);
    try {
      await f.command("begin");
      await vi.waitFor(() => expect(inputs).toHaveLength(1));
      await f.command("room.storySetting", setting);
      release!();
      await vi.waitFor(() =>
        expect(f.engine.get(f.code).story.status).toBe("ready"),
      );
      expect(inputs).toHaveLength(2);
      expect(inputs[1]!.setting).toEqual(setting);
      expect(inputs[1]!.previousNarration).toEqual([]);
      const story = f.engine.get(f.code).story;
      expect(story.text).toContain(setting.location);
      expect(story.history).toEqual([story.text]);
      expect(story.text).not.toContain(defaultStorySetting.location);
    } finally {
      director.stop();
      release?.();
    }
  });
  it("keeps the looping soundtrack separate from retired spoken scene recordings", () => {
    expect(
      readdirSync(resolve("public", "audio", "mafia")).filter((file) =>
        file.endsWith(".wav"),
      ),
    ).toEqual([]);
    for (const track of ["night", "day", "verdict"]) {
      const wav = readFileSync(
        resolve("public", "audio", "mafia", "music", `${track}.wav`),
      );
      expect(wav.subarray(0, 4).toString()).toBe("RIFF");
      expect(wav.subarray(8, 12).toString()).toBe("WAVE");
      expect(wav.readUInt32LE(24)).toBe(22050);
      const payload = wav.subarray(44);
      expect(payload.length / 2 / 22050).toBe(40);
      expect(payload.some((value) => value !== 0)).toBe(true);
    }
  });
  it("projects story cards only to their owner and sends the model no living roles, identities, or unconsented details", async () => {
    const f = await setup(),
      room = f.engine.get(f.code);
    room.players[1]!.profile = {
      consent: false,
      nickname: "UNCONSENTED_NICKNAME",
      snack: "PRIVATE_SNACK",
      quirk: "PRIVATE_QUIRK",
    };
    const display = f.engine.view(f.code, {
      role: "display",
      playerId: f.players[0]!.id,
    });
    const projected = JSON.stringify(display);
    expect(display.selfProfile).toBeUndefined();
    expect(projected).not.toContain("PRIVATE_SNACK");
    expect(projected).not.toContain("fictional detective hat");
    const input = buildStoryInput(room, display),
      serialized = JSON.stringify(input);
    expect(input.stage).toBe("intro");
    expect(input.characters).toEqual([
      {
        nickname: "Biscuit",
        snack: "pretzels",
        quirk: "wears a fictional detective hat",
      },
    ]);
    expect(serialized).not.toMatch(/UNCONSENTED|PRIVATE_|Person[0-9]/);
    for (const p of room.players) expect(serialized).not.toContain(p.id);
    expect(input.publicDepartures).toEqual([]);
    expect(input.factionWinner).toBeNull();
  });
  it("keeps generated stories cosmetic and persists the current scene with bounded soundtrack cues", async () => {
    const f = await setup(),
      generate = vi.fn(async (input: StoryInput) => output(input)),
      director = new StoryDirector(f.engine, { generate });
    f.engine.onChange = (code) => director.schedule(code);
    try {
      await f.command("begin");
      const roles = structuredClone(f.engine.get(f.code).game!.data);
      await vi.waitFor(() =>
        expect(f.engine.get(f.code).story.status).toBe("ready"),
      );
      const view = f.engine.view(f.code, { role: "display", playerId: null });
      expect(view.story?.key).toBe(storyCue(view.game!));
      expect(view.story?.text).toContain("Biscuit");
      expect(f.engine.get(f.code).game!.data).toEqual(roles);
      expect(generate).toHaveBeenCalledTimes(1);
    } finally {
      director.stop();
    }
  });
  it("allows a joined player to edit only their own story card, without an approval step", async () => {
    const f = await setup(),
      player = f.players[0]!,
      join = await f.engine.join(f.code, player.name, player.id),
      identity = f.engine.authorize(f.code, join.token, "player");
    expect(f.engine.view(f.code, identity).selfProfile?.nickname).toBe(
      "Biscuit",
    );
    await f.engine.command(f.code, identity, {
      requestId: crypto.randomUUID(),
      type: "room.profile",
      data: {
        playerId: f.players[1]!.id,
        consent: true,
        nickname: "New nickname",
        snack: "",
        quirk: "",
      },
    });
    expect(f.engine.get(f.code).players[0]!.profile?.nickname).toBe(
      "New nickname",
    );
    expect(f.engine.get(f.code).players[1]!.profile).toBeUndefined();
  });
  it("discards a late paragraph when the public scene has advanced", async () => {
    const f = await setup();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolveGate) => {
        release = resolveGate;
      }),
      inputs: StoryInput[] = [];
    const generator: StoryGenerator = {
      generate: async (input) => {
        inputs.push(input);
        if (inputs.length === 1) await gate;
        return output(input);
      },
    };
    const director = new StoryDirector(f.engine, generator);
    f.engine.onChange = (code) => director.schedule(code);
    try {
      await f.command("begin");
      await vi.waitFor(() => expect(inputs).toHaveLength(1));
      await f.command("close-stage");
      await f.command("advance");
      if (!release) throw new Error("Deferred story was not started.");
      release();
      await vi.waitFor(() =>
        expect(f.engine.get(f.code).story.status).toBe("ready"),
      );
      const view = f.engine.view(f.code, { role: "display", playerId: null });
      expect(view.story?.key).toBe(storyCue(view.game!));
      expect(view.story?.title).toBe("Scene night_doctor");
      expect(inputs).toHaveLength(2);
    } finally {
      director.stop();
      release?.();
    }
  });
  it("invalidates an in-flight personalised scene when its player withdraws the story card", async () => {
    const f = await setup();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolveGate) => {
      release = resolveGate;
    });
    let requests = 0;
    const director = new StoryDirector(f.engine, {
      generate: async (input) => {
        requests++;
        if (requests === 1) await gate;
        return output(input);
      },
    });
    f.engine.onChange = (code) => director.schedule(code);
    try {
      await f.command("begin");
      await vi.waitFor(() => expect(requests).toBe(1));
      await f.engine.command(
        f.code,
        { role: "player", playerId: f.players[0]!.id },
        {
          requestId: crypto.randomUUID(),
          type: "room.profile",
          data: { consent: false, nickname: "", snack: "", quirk: "" },
        },
      );
      if (!release) throw new Error("Deferred story was not started.");
      release();
      await vi.waitFor(() =>
        expect(f.engine.get(f.code).story.status).toBe("ready"),
      );
      const story = f.engine.get(f.code).story;
      expect(story.text).not.toContain("Biscuit");
      expect(story.history.join(" ")).not.toContain("Biscuit");
      expect(requests).toBe(2);
    } finally {
      director.stop();
      release?.();
    }
  });
  it("shows model failure explicitly without changing the game rules or leaking upstream details", async () => {
    const f = await setup(),
      generate = vi.fn(async () => {
        throw new Error("PRIVATE_UPSTREAM_DETAILS");
      }),
      director = new StoryDirector(f.engine, { generate });
    f.engine.onChange = (code) => director.schedule(code);
    try {
      await f.command("begin");
      await vi.waitFor(() =>
        expect(f.engine.get(f.code).story.status).toBe("error"),
      );
      expect(f.engine.get(f.code).game?.phase).toBe("playing");
      expect(f.engine.get(f.code).story.error).toContain("host can retry");
      expect(
        JSON.stringify(
          f.engine.view(f.code, { role: "display", playerId: null }),
        ),
      ).not.toContain("PRIVATE_UPSTREAM_DETAILS");
      expect(generate).toHaveBeenCalledTimes(1);
    } finally {
      director.stop();
    }
  });
  it("rejects arbitrary effect URLs, unsafe volumes, and unbounded timings from AI output", () => {
    const valid = output({
      setting: defaultStorySetting,
      day: 1,
      stage: "intro",
      cue: "intro",
      alive: 6,
      factionWinner: null,
      characters: [],
      publicDepartures: [],
      previousNarration: [],
    });
    for (const invalid of [
      {
        effect: "https://untrusted.example/sound",
        delaySeconds: 0,
        volume: 0.2,
      },
      { effect: "clock", delaySeconds: -1, volume: 0.2 },
      { effect: "clock", delaySeconds: 21, volume: 0.2 },
      { effect: "clock", delaySeconds: 0, volume: 8 },
    ])
      expect(
        storyOutputSchema.safeParse({
          ...valid,
          orchestration: { ...valid.orchestration, cues: [invalid] },
        }).success,
      ).toBe(false);
  });
  it("bundles playable non-silent original WAVs for every allowed sound cue", () => {
    for (const effect of [
      "door",
      "thunder",
      "clock",
      "footsteps",
      "wind",
      "sting",
      "celebration",
    ]) {
      const wav = readFileSync(
        resolve("public", "audio", "mafia", "effects", `${effect}.wav`),
      );
      expect(wav.subarray(0, 4).toString()).toBe("RIFF");
      expect(wav.subarray(8, 12).toString()).toBe("WAVE");
      expect(wav.length).toBeGreaterThan(22050);
      expect(wav.subarray(44).some((value) => value !== 0)).toBe(true);
    }
  });
});
