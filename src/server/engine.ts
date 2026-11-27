import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { meta } from "../shared/catalog";
import { SHARED_PARTY_CODE } from "../shared/party";
import {
  shuffle,
  type GameContext,
  type GameId,
  type GameModule,
  type GameState,
  type Player,
  type Role,
  type RoomView,
  type WireCommand,
} from "../shared/types";
import type { SnapshotStore } from "./persistence";
import {
  freshStory,
  profileSchema,
  storySettingSchema,
  storedStorySchema,
  storyView,
  type StoredStory,
} from "./story";
import { demoCharacters, stepDemoGame } from "../games/mafia/demo/server";

export interface StoredRoom {
  shared?: boolean;
  code: string;
  hostHash: string;
  playerHashes: Record<string, string>;
  hostPlayerId: string | null;
  players: Player[];
  teams: [string, string];
  game: GameState | null;
  wins: Record<string, number>;
  seconds: number;
  deadline: number | null;
  paused: boolean;
  remaining: number | null;
  version: number;
  expiresAt: number;
  error: string | null;
  recovery: string | null;
  used: Record<string, string[]>;
  requests: string[];
  awarded: boolean;
  pendingClaims: string[];
  history: NonNullable<RoomView["history"]>;
  roundBaseline: Record<string, number>;
  story: StoredStory;
  demo: boolean;
}
export interface Identity {
  role: Role;
  playerId: string | null;
}
const gameIds = [
  "buzzer",
  "headsup",
  "feud",
  "trivia",
  "categories",
  "drawing",
  "clues",
  "spelling",
  "connections",
  "emoji",
  "picture",
  "telephone",
  "puzzle",
  "charades",
  "gratitude",
  "bluff",
  "predict",
  "mafia",
] as const;
const playerSchema = z.object({
  id: z.string(),
  name: z.string(),
  team: z.number().int().min(0).max(1),
  connected: z.boolean(),
  approved: z.boolean(),
  pending: z.boolean(),
  profile: profileSchema.optional(),
  bot: z.boolean().optional(),
});
const gameSchema = z.object({
  instanceId: z.string().optional(),
  id: z.enum(gameIds),
  phase: z.enum([
    "briefing",
    "playing",
    "locked",
    "judging",
    "reveal",
    "results",
  ]),
  round: z.number(),
  rounds: z.number(),
  data: z.record(z.string(), z.json()),
  scores: z.record(z.string(), z.number()),
  used: z.array(z.string()),
});
const storedSchema = z.object({
  shared: z.boolean().optional(),
  code: z.string().regex(/^[A-Z2-9]{5}$/),
  hostHash: z.string(),
  playerHashes: z.record(z.string(), z.string()),
  hostPlayerId: z.string().nullable(),
  players: z.array(playerSchema),
  teams: z.tuple([z.string(), z.string()]),
  game: gameSchema.nullable(),
  wins: z.record(z.string(), z.number()),
  seconds: z.number(),
  deadline: z.number().nullable(),
  paused: z.boolean(),
  remaining: z.number().nullable(),
  version: z.number(),
  expiresAt: z.number(),
  error: z.string().nullable(),
  recovery: z.string().nullable(),
  used: z.record(z.string(), z.array(z.string())),
  requests: z.array(z.string()),
  awarded: z.boolean(),
  pendingClaims: z.array(z.string()).default([]),
  history: z
    .array(
      z.object({
        name: z.string(),
        teams: z.tuple([z.string(), z.string()]),
        scores: z.record(z.string(), z.number()),
        players: z.array(z.object({ id: z.string(), name: z.string() })),
      }),
    )
    .default([]),
  roundBaseline: z.record(z.string(), z.number()).default({}),
  story: storedStorySchema.default(() => freshStory(false, "gpt-5.6-luna")),
  demo: z.boolean().default(false),
});
export const wireSchema = z.object({
  requestId: z.string().min(8).max(100),
  type: z.string().max(80),
  data: z.record(z.string(), z.json()).optional(),
  gameId: z.enum(gameIds).optional(),
  round: z.number().int().min(1).max(1000).optional(),
  stage: z.union([z.string().max(80), z.number().int()]).optional(),
  instanceId: z.string().min(8).max(80).optional(),
});
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const token = () => randomBytes(32).toString("base64url");
function equalHash(value: string, expected: string) {
  const candidate = hash(value);
  return (
    candidate.length === expected.length &&
    timingSafeEqual(Buffer.from(candidate), Buffer.from(expected))
  );
}
export function balancedTeams(
  players: Player[],
  random: () => number = Math.random,
) {
  const eligible = shuffle(
    players.filter((p) => p.approved && !p.pending),
    random,
  );
  eligible.forEach((player, index) => {
    player.team = index % 2;
  });
  return players;
}
export class RoomEngine {
  rooms = new Map<string, StoredRoom>();
  private creations = new Map<
    string,
    Promise<{ code: string; token: string }>
  >();
  private queues = new Map<string, Promise<void>>();
  onChange: (code: string) => void = () => {};
  async ensureSharedParty(names: string[], hostToken: string) {
    const current = this.rooms.get(SHARED_PARTY_CODE);
    if (current?.shared) {
      if (current.hostHash !== hash(hostToken))
        await this.mutate(SHARED_PARTY_CODE, (room) => {
          room.hostHash = hash(hostToken);
        });
      return;
    }
    await this.createOnce(names, false, hostToken, false, true);
  }
  constructor(
    private store: SnapshotStore,
    private games: Record<GameId, GameModule>,
    private options: { storyAvailable?: boolean; storyModel?: string } = {},
  ) {}
  async init() {
    for (const value of await this.store.load()) {
      const room = storedSchema.parse(value);
      if (room.expiresAt <= Date.now()) {
        await this.store.remove(room.code);
        continue;
      }
      room.players.forEach((p) => {
        p.connected = room.demo && p.bot === true;
        p.approved = true;
      });
      room.pendingClaims = [];
      if (room.teams[0] === "Team Cranberry" && room.teams[1] === "Team Gravy")
        room.teams = ["Team Spotlight", "Team Encore"];
      if (room.game?.id === "gratitude") {
        room.game = null;
        room.deadline = null;
        room.paused = false;
        room.recovery =
          "This activity has been removed. Choose a game from the lounge.";
      }
      room.deadline = null;
      if (
        room.game &&
        !["briefing", "reveal", "results"].includes(room.game.phase)
      ) {
        const old = room.game;
        if (old.id === "mafia" || old.id === "buzzer") {
          room.paused = old.phase === "playing";
          room.remaining = room.seconds ? room.seconds * 1000 : null;
          room.recovery =
            old.id === "buzzer"
              ? "Buzz Battle is restored. The buzz lock, penalties and scores are unchanged. The host can resume open buzzers."
              : "The manor is restored. Private roles and committed actions are unchanged. The host can resume this phase.";
          this.rooms.set(room.code, room);
          await this.store.save(room.code, room);
          continue;
        }
        let fresh = this.games[old.id].create(
          this.context(room, { role: "host", playerId: room.hostPlayerId }),
          [...(room.used[old.id] ?? []), ...old.used],
        );
        if (old.id === "feud") {
          fresh = this.games.feud.command(
            fresh,
            {
              type: "set-mode",
              data: { mode: old.data.mode === "master" ? "master" : "player" },
            },
            this.context(room, { role: "host", playerId: room.hostPlayerId }),
          );
        }
        if (
          (old.id === "clues" || old.id === "charades") &&
          typeof old.data.selectedCategory === "string"
        ) {
          const game = this.games[old.id],
            context = this.context(room, {
              role: "host",
              playerId: room.hostPlayerId,
            }),
            options = game.project(structuredClone(fresh), context).data
              .categoryOptions;
          if (
            Array.isArray(options) &&
            options.some(
              (option) =>
                option &&
                typeof option === "object" &&
                !Array.isArray(option) &&
                option.id === old.data.selectedCategory,
            )
          )
            fresh = game.command(
              fresh,
              {
                type: "category",
                data: { category: old.data.selectedCategory },
              },
              context,
            );
        }
        fresh.round = old.round;
        fresh.instanceId = randomBytes(12).toString("hex");
        fresh.rounds = old.rounds;
        fresh.scores = room.roundBaseline;
        room.game = fresh;
        room.paused = false;
        room.remaining = null;
        room.recovery =
          "The server restarted. Roster and scores are safe; this interrupted round restarts with a fresh prompt.";
      }
      this.rooms.set(room.code, room);
      await this.store.save(room.code, room);
    }
  }
  get(code: string) {
    const room = this.rooms.get(code);
    if (!room || room.expiresAt <= Date.now())
      throw new Error(
        "Room not found or expired. Ask the host for a new code.",
      );
    return room;
  }
  context(room: StoredRoom, identity: Identity): GameContext {
    return {
      players: room.players.filter((p) => p.approved && !p.pending),
      actor: room.pendingClaims.includes(identity.playerId ?? "")
        ? null
        : (room.players.find((p) => p.id === identity.playerId) ?? null),
      role: identity.role,
      now: Date.now(),
      random: () => randomInt(0, 0x1000000) / 0x1000000,
    };
  }
  authorize(
    code: string,
    credential: string | undefined,
    role: string,
  ): Identity {
    const room = this.get(code);
    if (role === "display") return { role: "display", playerId: null };
    if (!credential)
      throw new Error("Missing room credential. Rejoin using the room link.");
    if (role === "host" && equalHash(credential, room.hostHash))
      return { role: "host", playerId: room.hostPlayerId };
    const playerId = Object.keys(room.playerHashes).find((id) =>
      equalHash(credential, room.playerHashes[id]!),
    );
    if (role === "player" && playerId) return { role: "player", playerId };
    throw new Error(
      "This room credential is invalid. Rejoin or recover the host session.",
    );
  }
  view(code: string, identity: Identity): RoomView {
    const room = this.get(code);
    const current = {
      ...identity,
      playerId:
        identity.role === "display"
          ? null
          : identity.role === "host"
            ? room.hostPlayerId
            : identity.playerId,
    };
    return {
      code: room.code,
      role: identity.role,
      selfId: current.playerId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        connected: p.connected,
        pending: p.pending,
        bot: p.bot,
        approved:
          (identity.role === "host" ||
            (identity.role === "player" && p.id === identity.playerId)) &&
          room.pendingClaims.includes(p.id)
            ? false
            : p.approved,
      })),
      teams: room.teams,
      game: room.game
        ? {
            ...this.games[room.game.id].project(
              structuredClone(room.game),
              this.context(room, current),
            ),
            instanceId: room.game.instanceId,
          }
        : null,
      wins: room.wins,
      seconds: room.seconds,
      deadline: room.deadline,
      paused: room.paused,
      remaining: room.remaining,
      version: room.version,
      expiresAt: room.expiresAt,
      error: room.error,
      recovery: room.recovery,
      pendingClaims: room.pendingClaims,
      history: room.history,
      selfProfile:
        current.playerId &&
        !room.pendingClaims.includes(current.playerId) &&
        room.players.some((p) => p.id === current.playerId && p.approved)
          ? room.players.find((p) => p.id === current.playerId)?.profile
          : undefined,
      story: storyView(room.story, !!this.options.storyAvailable),
      demo: room.demo,
    };
  }
  async create(
    names: string[] = [],
    demo = false,
    hostToken?: string,
    story?: boolean,
  ): Promise<{ code: string; token: string }> {
    const secret =
        hostToken === undefined
          ? token()
          : z
              .string()
              .regex(/^[A-Za-z0-9_-]{32,100}$/)
              .parse(hostToken),
      key = hash(secret);
    const existing = [...this.rooms.values()].find(
      (room) => room.hostHash === key && room.expiresAt > Date.now(),
    );
    if (existing) {
      if (existing.demo !== demo)
        throw new Error(
          "This room request was already used for a different gathering.",
        );
      return { code: existing.code, token: secret };
    }
    const pending = this.creations.get(key);
    if (pending) return pending;
    const request = this.createOnce(names, demo, secret, story);
    this.creations.set(key, request);
    try {
      return await request;
    } finally {
      this.creations.delete(key);
    }
  }
  private async createOnce(
    names: string[],
    demo: boolean,
    secret: string,
    story?: boolean,
    shared = false,
  ) {
    const roster = z
      .array(z.string().trim().min(1).max(28))
      .max(12)
      .parse(names);
    if (
      new Set(roster.map((name) => name.toLowerCase())).size !== roster.length
    )
      throw new Error("Use distinct player names.");
    let code: string;
    do {
      code = shared
        ? SHARED_PARTY_CODE
        : Array.from(
            { length: 5 },
            () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(0, 32)],
          ).join("");
    } while (!shared && (code === SHARED_PARTY_CODE || this.rooms.has(code)));
    const room: StoredRoom = {
      ...(shared ? { shared: true } : {}),
      code,
      hostHash: hash(secret),
      playerHashes: {},
      hostPlayerId: null,
      players: (demo
        ? demoCharacters.map((person) => person.name)
        : roster
      ).map((name, index) => ({
        id: randomBytes(12).toString("hex"),
        name,
        team: index % 2,
        connected: demo,
        approved: true,
        pending: false,
        ...(demo
          ? {
              bot: true,
              profile: structuredClone(demoCharacters[index]!.profile),
            }
          : {}),
      })),
      teams: ["Team Spotlight", "Team Encore"],
      game: null,
      wins: {},
      seconds: demo ? 0 : 60,
      deadline: null,
      paused: false,
      remaining: null,
      version: 1,
      expiresAt: shared ? Number.MAX_SAFE_INTEGER : Date.now() + 48 * 3600000,
      error: null,
      recovery: null,
      used: {},
      requests: [],
      awarded: false,
      pendingClaims: [],
      history: [],
      roundBaseline: {},
      story: freshStory(
        !!this.options.storyAvailable,
        this.options.storyModel ?? "gpt-5.6-luna",
      ),
      demo,
    };
    if (demo) {
      room.game = this.games.mafia.create(
        this.context(room, { role: "host", playerId: null }),
        [],
      );
      room.game.instanceId = randomBytes(12).toString("hex");
      room.game.rounds = 1;
      room.story.enabled = !!this.options.storyAvailable && story !== false;
      room.story.requested = room.story.enabled;
    }
    await this.store.save(code, room);
    this.rooms.set(code, room);
    return { code, token: secret };
  }
  async mutate(
    code: string,
    action: (room: StoredRoom) => void | false,
  ): Promise<void> {
    const previous = this.queues.get(code) ?? Promise.resolve();
    const work = previous.then(async () => {
      const room = structuredClone(this.get(code));
      // No-ops still wait for earlier durable commits in this room's queue.
      if (action(room) === false) return;
      room.version++;
      room.error = null;
      try {
        await this.store.save(code, room);
      } catch (error) {
        console.error("Room snapshot save failed", code, error);
        this.get(code).error =
          "Saving is unavailable. Progress is paused; the host can retry when storage recovers.";
        this.onChange(code);
        throw new Error(
          "Could not save this action. Nothing was committed. Please retry.",
        );
      }
      this.rooms.set(code, room);
      this.onChange(code);
    });
    this.queues.set(
      code,
      work.catch(() => {}),
    );
    await work;
  }
  async join(code: string, name: string, existingId?: string) {
    const secret = token(),
      id = randomBytes(12).toString("hex");
    let actualId = id;
    await this.mutate(code, (room) => {
      if (room.demo)
        throw new Error(
          "This is a guided demo with fictional players. Start a gathering to join with phones.",
        );
      if (existingId) {
        const existing = room.players.find((p) => p.id === existingId);
        if (!existing || room.playerHashes[existingId])
          throw new Error(
            "That player already has a phone connection. Ask the host to release it first.",
          );
        actualId = existing.id;
      } else {
        if (room.players.length >= 12)
          throw new Error("This room supports up to 12 players.");
        if (
          room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())
        )
          throw new Error(
            "That name is already on the roster. Select it to connect your phone.",
          );
        room.players.push({
          id,
          name,
          team: this.smallerTeam(room),
          connected: false,
          approved: true,
          pending: !!room.game && room.game.phase !== "results",
        });
      }
      room.playerHashes[actualId] = hash(secret);
      room.pendingClaims = room.pendingClaims.filter((id) => id !== actualId);
    });
    return { token: secret, playerId: actualId };
  }
  smallerTeam(room: StoredRoom, exclude?: string) {
    return room.players.filter(
      (p) => p.approved && !p.pending && p.id !== exclude && p.team === 0,
    ).length <=
      room.players.filter(
        (p) => p.approved && !p.pending && p.id !== exclude && p.team === 1,
      ).length
      ? 0
      : 1;
  }
  async connection(code: string, id: string | null, connected: boolean) {
    if (!id) return;
    await this.mutate(code, (room) => {
      const player = room.players.find((p) => p.id === id);
      if (!player) return false;
      const next = room.demo && player.bot === true ? true : connected;
      if (player.connected === next) return false;
      player.connected = next;
    });
  }
  async command(code: string, identity: Identity, command: WireCommand) {
    await this.mutate(code, (room) => {
      if (room.requests.includes(command.requestId)) return false;
      const d = command.data ?? {};
      const host = () => {
        if (identity.role !== "host")
          throw new Error("Only the host can change room controls.");
      };
      const playerId = typeof d.playerId === "string" ? d.playerId : "";
      const player = () => {
        const p = room.players.find((p) => p.id === playerId);
        if (!p) throw new Error("Player not found.");
        return p;
      };
      const active = room.game && room.game.phase !== "results";
      switch (command.type) {
        case "room.add": {
          host();
          if (room.demo)
            throw new Error(
              "The guided demo uses its fictional cast. Start a gathering to add real players.",
            );
          if (room.players.length >= 12) throw new Error("Maximum 12 players.");
          const name = z.string().trim().min(1).max(28).parse(d.name);
          if (
            room.players.some(
              (p) => p.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw new Error(
              "Choose a different name; this player is already listed.",
            );
          room.players.push({
            id: randomBytes(12).toString("hex"),
            name,
            team: this.smallerTeam(room),
            connected: false,
            approved: true,
            pending: !!active,
          });
          break;
        }
        case "room.approve":
          host();
          player().approved = true;
          room.pendingClaims = room.pendingClaims.filter(
            (id) => id !== playerId,
          );
          break;
        case "room.rename":
          host();
          player().name = z.string().trim().min(1).max(28).parse(d.name);
          break;
        case "room.release":
          host();
          delete room.playerHashes[playerId];
          room.pendingClaims = room.pendingClaims.filter(
            (id) => id !== playerId,
          );
          player().connected = false;
          break;
        case "room.remove":
          host();
          if (room.demo)
            throw new Error("Reset the demo to restore its fictional cast.");
          if (active)
            throw new Error(
              "Remove players between games, not during an active game.",
            );
          player();
          room.players = room.players.filter((p) => p.id !== playerId);
          delete room.playerHashes[playerId];
          if (room.hostPlayerId === playerId) room.hostPlayerId = null;
          room.wins = {};
          break;
        case "room.hostPlayer":
          host();
          if (active)
            throw new Error(
              "Choose your playing identity in the lounge before starting a game.",
            );
          room.hostPlayerId = d.playerId === null ? null : player().id;
          if (room.hostPlayerId) player().connected = true;
          break;
        case "room.demoActor":
          host();
          if (!room.demo)
            throw new Error(
              "Role previews are available only in the guided demo.",
            );
          if (
            d.playerId !== null &&
            (!player().bot || !player().approved || player().pending)
          )
            throw new Error("Choose a fictional demo participant to preview.");
          room.hostPlayerId = d.playerId === null ? null : player().id;
          break;
        case "room.demoNext": {
          host();
          if (!room.demo || room.game?.id !== "mafia")
            throw new Error("This control belongs to the Mafia demo.");
          if (room.paused)
            throw new Error("Resume the demo before moving to the next scene.");
          if (room.story.enabled && room.story.status === "generating")
            throw new Error(
              "Let the storyteller finish this scene, or switch off the AI story.",
            );
          if (
            command.instanceId !== room.game.instanceId ||
            command.round !== room.game.round ||
            (command.stage !== undefined &&
              command.stage !== room.game.data.stage)
          )
            throw new Error("The demo has already moved to another scene.");
          const instance = room.game.instanceId;
          room.game = stepDemoGame(
            this.games.mafia,
            room.game,
            this.context(room, { role: "host", playerId: room.hostPlayerId }),
          );
          room.game.instanceId = instance;
          room.deadline = null;
          room.remaining = null;
          if (room.game.phase === "results") room.awarded = true;
          break;
        }
        case "room.demoReset": {
          host();
          if (!room.demo)
            throw new Error("Reset is available only in the demo.");
          room.hostPlayerId = null;
          room.playerHashes = {};
          room.pendingClaims = [];
          room.players = demoCharacters.map((person, index) => ({
            id: randomBytes(12).toString("hex"),
            name: person.name,
            team: index % 2,
            approved: true,
            pending: false,
            connected: true,
            bot: true,
            profile: structuredClone(person.profile),
          }));
          room.game = this.games.mafia.create(
            this.context(room, { role: "host", playerId: null }),
            [],
          );
          room.game.instanceId = randomBytes(12).toString("hex");
          room.game.rounds = 1;
          room.seconds = 0;
          room.deadline = null;
          room.remaining = null;
          room.paused = false;
          room.awarded = false;
          room.roundBaseline = {};
          room.wins = {};
          room.history = [];
          room.story = freshStory(
            room.story.enabled,
            this.options.storyModel ?? "gpt-5.6-luna",
            room.story.revision + 1,
            room.story.setting,
          );
          room.story.requested = room.story.enabled;
          break;
        }
        case "room.shuffle":
          host();
          if (active)
            throw new Error("Teams are locked until this game is finished.");
          balancedTeams(room.players);
          room.wins = Object.fromEntries(
            Object.entries(room.wins).filter(([id]) => !id.startsWith("team:")),
          );
          break;
        case "room.team":
          host();
          if (active)
            throw new Error("Teams are locked until this game is finished.");
          player().team = z.number().int().min(0).max(1).parse(d.team);
          room.wins = Object.fromEntries(
            Object.entries(room.wins).filter(([id]) => !id.startsWith("team:")),
          );
          break;
        case "room.settings":
          host();
          if (active) throw new Error("Change round settings between games.");
          room.seconds = z.number().int().min(0).max(600).parse(d.seconds);
          if (Array.isArray(d.teams) && d.teams.length === 2)
            room.teams = [
              z.string().trim().min(1).max(28).parse(d.teams[0]),
              z.string().trim().min(1).max(28).parse(d.teams[1]),
            ];
          break;
        case "room.profile": {
          const ownId =
            identity.role === "host" ? room.hostPlayerId : identity.playerId;
          const own = room.players.find(
            (p) =>
              p.id === ownId &&
              p.approved &&
              !room.pendingClaims.includes(p.id),
          );
          if (!own || identity.role === "display")
            throw new Error(
              "Only an approved player can edit their own story card.",
            );
          const profile = profileSchema.parse(d);
          own.profile = profile.consent
            ? profile
            : { consent: false, nickname: "", snack: "", quirk: "" };
          room.story = {
            ...freshStory(
              room.story.enabled,
              room.story.model,
              room.story.revision + 1,
              room.story.setting,
            ),
            history: [],
          };
          break;
        }
        case "room.storyToggle":
          host();
          if (!this.options.storyAvailable && d.enabled)
            throw new Error(
              "The AI story service is not configured. The on-screen instructions remain available.",
            );
          room.story = freshStory(
            z.boolean().parse(d.enabled),
            this.options.storyModel ?? "gpt-5.6-luna",
            room.story.revision + 1,
            room.story.setting,
          );
          break;
        case "room.storySetting":
          host();
          if (!this.options.storyAvailable)
            throw new Error("The AI storyteller is not configured.");
          if (room.game?.id !== "mafia")
            throw new Error(
              "Open a Mafia game before choosing its story setting.",
            );
          room.story = freshStory(
            true,
            this.options.storyModel ?? "gpt-5.6-luna",
            room.story.revision + 1,
            storySettingSchema.parse(d),
          );
          room.story.requested = true;
          break;
        case "room.storyGenerate":
          host();
          if (!this.options.storyAvailable)
            throw new Error("The AI storyteller is not configured.");
          if (room.game?.id !== "mafia")
            throw new Error("Start a Mafia game first.");
          room.story = {
            ...room.story,
            enabled: true,
            status: "idle",
            key: "",
            text: "",
            title: "",
            error: null,
            revision: room.story.revision + 1,
            requested: true,
          };
          break;
        case "room.start": {
          host();
          if (room.game && room.game.phase !== "results")
            throw new Error("Finish or leave the current game first.");
          const id = z.enum(gameIds).parse(d.gameId);
          if (room.demo && id !== "mafia")
            throw new Error(
              "The guided demo is for Mafia. Start a gathering for other games.",
            );
          room.players.forEach((p) => {
            p.pending = !p.approved;
          });
          const eligible = room.players.filter((p) => p.approved);
          if (eligible.length < 2)
            throw new Error("Add at least two players first.");
          if (
            meta(id).kind === "team" &&
            ![0, 1].every((team) => eligible.some((p) => p.team === team))
          )
            throw new Error("Randomize teams so both teams have players.");
          if (
            ["bluff", "predict", "mafia"].includes(id) &&
            eligible.some(
              (p) =>
                (!p.connected || room.pendingClaims.includes(p.id)) &&
                p.id !== room.hostPlayerId,
            )
          )
            throw new Error(
              "This game needs a connected phone for each player. Connect players or use a different game.",
            );
          room.game = this.games[id].create(
            this.context(room, { ...identity, playerId: room.hostPlayerId }),
            room.used[id] ?? [],
          );
          room.game.instanceId = randomBytes(12).toString("hex");
          if (id === "mafia")
            room.story = freshStory(
              !!this.options.storyAvailable && room.story.enabled,
              this.options.storyModel ?? "gpt-5.6-luna",
              room.story.revision + 1,
              room.story.setting,
            );
          room.roundBaseline = {};
          room.game.rounds = z
            .number()
            .int()
            .min(1)
            .max(10)
            .parse(d.rounds ?? 3);
          room.deadline = null;
          room.paused = false;
          room.remaining = null;
          room.awarded = false;
          room.recovery = null;
          break;
        }
        case "room.leave":
          host();
          if (room.game)
            room.used[room.game.id] = [
              ...(room.used[room.game.id] ?? []),
              ...room.game.used,
            ];
          room.game = null;
          room.deadline = null;
          room.paused = false;
          room.players.forEach((p) => {
            p.pending = false;
          });
          break;
        case "room.pause":
          host();
          if (!room.game || room.game.phase !== "playing")
            throw new Error("Pause an active round.");
          if (room.paused) {
            room.deadline =
              room.remaining === null ? null : Date.now() + room.remaining;
            room.remaining = null;
            room.paused = false;
          } else {
            room.remaining =
              room.deadline === null
                ? null
                : Math.max(0, room.deadline - Date.now());
            room.deadline = null;
            room.paused = true;
          }
          break;
        case "room.dismissRecovery":
          host();
          room.recovery = null;
          break;
        case "room.adjust":
          host();
          if (!room.game) throw new Error("No game to score.");
          if (room.game.phase === "results")
            throw new Error(
              "Correct scores before finishing the game so evening wins stay consistent.",
            );
          {
            const key = z.string().max(60).parse(d.key);
            const delta = z.number().int().min(-10).max(10).parse(d.delta);
            if (
              !["team:0", "team:1", ...room.players.map((p) => p.id)].includes(
                key,
              )
            )
              throw new Error("Unknown score.");
            const score = (room.game.scores[key] ?? 0) + delta;
            room.game.scores[key] =
              room.game.id === "buzzer" ? score : Math.max(0, score);
          }
          break;
        default: {
          if (!room.game) throw new Error("Choose a game first.");
          if (
            command.gameId !== room.game.id ||
            command.instanceId !== room.game.instanceId ||
            command.round !== room.game.round ||
            (command.stage !== undefined &&
              command.stage !== room.game.data.stage)
          )
            throw new Error(
              "That action belongs to an earlier game or round. Use the current controls.",
            );
          if (room.paused) throw new Error("The host has paused the round.");
          if (
            room.deadline !== null &&
            Date.now() > room.deadline &&
            !["reveal", "next", "timeout"].includes(command.type)
          )
            throw new Error("Time is up. Wait for the round to lock.");
          const before = room.game.phase,
            round = room.game.round,
            stage = room.game.data.stage,
            instanceId = room.game.instanceId;
          if (
            !["telephone", "mafia"].includes(room.game.id) &&
            ((command.type === "begin" && before === "briefing") ||
              (command.type === "next" && before === "reveal"))
          ) {
            for (const p of room.players)
              if (p.pending && p.approved) {
                p.team = this.smallerTeam(room, p.id);
                p.pending = false;
              }
          }
          if (command.type === "begin" && before === "briefing")
            room.roundBaseline = { ...room.game.scores };
          room.game = this.games[room.game.id].command(
            room.game,
            { type: command.type, data: d },
            this.context(room, {
              ...identity,
              playerId:
                identity.role === "host"
                  ? room.hostPlayerId
                  : identity.playerId,
            }),
          );
          room.game.instanceId = instanceId;
          if (
            room.game.phase === "playing" &&
            (before !== "playing" ||
              round !== room.game.round ||
              stage !== room.game.data.stage)
          ) {
            room.deadline = room.seconds
              ? Date.now() + room.seconds * 1000
              : null;
            room.recovery = null;
          } else if (room.game.phase !== "playing") room.deadline = null;
          if (room.game.phase === "results" && !room.awarded) {
            room.used[room.game.id] = [
              ...(room.used[room.game.id] ?? []),
              ...room.game.used,
            ];
            const entries = Object.entries(room.game.scores),
              best = Math.max(
                room.game.id === "buzzer" ? -Infinity : 0,
                ...entries.map(([, score]) => score),
              );
            const competitive =
              room.game.id === "buzzer"
                ? entries.some(([, score]) => score !== 0)
                : best > 0;
            if (competitive && meta(room.game.id).kind !== "cooperative")
              for (const [id, score] of entries)
                if (score === best) room.wins[id] = (room.wins[id] ?? 0) + 1;
            room.history.push({
              name: meta(room.game.id).name,
              teams: [...room.teams],
              scores: { ...room.game.scores },
              players: room.players.map(({ id, name }) => ({ id, name })),
            });
            room.awarded = true;
          }
        }
      }
      room.requests = [...room.requests.slice(-199), command.requestId];
    });
  }
  async tick() {
    for (const room of this.rooms.values()) {
      if (room.expiresAt <= Date.now()) {
        await this.store.remove(room.code);
        this.rooms.delete(room.code);
        continue;
      }
      if (
        room.deadline !== null &&
        room.deadline <= Date.now() &&
        !room.paused &&
        room.game?.phase === "playing"
      ) {
        await this.command(
          room.code,
          { role: "host", playerId: room.hostPlayerId },
          {
            requestId: `timeout-${room.game.id}-${room.game.round}-${room.deadline}`,
            type: "timeout",
            gameId: room.game.id,
            instanceId: room.game.instanceId,
            round: room.game.round,
            ...(typeof room.game.data.stage === "string" ||
            typeof room.game.data.stage === "number"
              ? { stage: room.game.data.stage }
              : {}),
          },
        );
      }
    }
  }
}
