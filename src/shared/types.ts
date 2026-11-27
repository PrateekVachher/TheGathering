export type GameId =
  | "buzzer"
  | "headsup"
  | "feud"
  | "trivia"
  | "categories"
  | "drawing"
  | "clues"
  | "spelling"
  | "connections"
  | "emoji"
  | "picture"
  | "telephone"
  | "puzzle"
  | "charades"
  | "gratitude"
  | "bluff"
  | "predict"
  | "mafia";
export type Phase =
  "briefing" | "playing" | "locked" | "judging" | "reveal" | "results";
export type Json =
  string | number | boolean | null | Json[] | { [key: string]: Json };
export type Data = { [key: string]: Json };
export type Role = "host" | "player" | "display";
export interface Player {
  id: string;
  name: string;
  team: number;
  connected: boolean;
  approved: boolean;
  pending: boolean;
  profile?: StoryProfile;
  bot?: boolean;
}
export interface StoryProfile {
  consent: boolean;
  nickname: string;
  snack: string;
  quirk: string;
}
export interface StorySetting {
  theme: string;
  location: string;
  details: string;
}
export type SoundEffect =
  "door" | "thunder" | "clock" | "footsteps" | "wind" | "sting" | "celebration";
export interface StoryOrchestration {
  music: "night" | "day" | "verdict";
  voice: "hushed" | "measured" | "bright";
  cues: { effect: SoundEffect; delaySeconds: number; volume: number }[];
}
export interface RoomStory {
  setting?: StorySetting;
  available: boolean;
  enabled: boolean;
  status: "idle" | "generating" | "ready" | "error";
  key: string;
  title: string;
  text: string;
  error: string | null;
  model: string;
  revision: number;
  orchestration: StoryOrchestration;
}
export interface GameMeta {
  id: GameId;
  name: string;
  tagline: string;
  description: string;
  kind: "team" | "individual" | "cooperative";
  devices: string;
  accent: string;
  icon: string;
  rules: string[];
}
export interface GameState {
  instanceId?: string;
  id: GameId;
  phase: Phase;
  round: number;
  rounds: number;
  data: Data;
  scores: Record<string, number>;
  used: string[];
}
export interface GameView {
  instanceId?: string;
  id: GameId;
  phase: Phase;
  round: number;
  rounds: number;
  data: Data;
  scores: Record<string, number>;
}
export interface RoomView {
  connectionId?: string;
  audioOwnerId?: string | null;
  code: string;
  role: Role;
  selfId: string | null;
  players: Player[];
  teams: [string, string];
  game: GameView | null;
  wins: Record<string, number>;
  seconds: number;
  deadline: number | null;
  paused: boolean;
  remaining: number | null;
  version: number;
  expiresAt: number;
  error: string | null;
  recovery: string | null;
  pendingClaims?: string[];
  selfProfile?: StoryProfile;
  story?: RoomStory;
  demo?: boolean;
  history?: {
    name: string;
    teams: [string, string];
    scores: Record<string, number>;
    players: { id: string; name: string }[];
  }[];
}
export interface GameCommand {
  type: string;
  data?: Data;
}
export interface GameContext {
  players: Player[];
  actor: Player | null;
  role: Role;
  now: number;
  random: () => number;
}
export interface GameModule {
  id: GameId;
  create: (ctx: GameContext, previousUsed: string[]) => GameState;
  command: (
    state: GameState,
    command: GameCommand,
    ctx: GameContext,
  ) => GameState;
  project: (state: GameState, ctx: GameContext) => GameView;
}
export interface GameComponentProps {
  room: RoomView;
  send: (type: string, data?: Data) => void;
}
export interface CommandResult {
  ok: boolean;
  error?: string;
  room?: RoomView;
  token?: string;
  playerId?: string;
}
export interface WireCommand {
  requestId: string;
  type: string;
  data?: Data;
  gameId?: GameId;
  round?: number;
  stage?: string | number;
  instanceId?: string;
}
export const isHost = (ctx: GameContext) => ctx.role === "host";
export function requireHost(ctx: GameContext) {
  if (!isHost(ctx)) throw new Error("Only the host can do that.");
}
export function requirePlayer(ctx: GameContext): Player {
  if (!ctx.actor || !ctx.actor.approved || ctx.actor.pending)
    throw new Error("Join the active roster before playing.");
  return ctx.actor;
}
export function text(data: Data | undefined, key: string, max = 160): string {
  const value = data?.[key];
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Error(`Enter a valid ${key}.`);
  return value.trim();
}
export function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function addScore(state: GameState, key: string, points = 1) {
  state.scores[key] = (state.scores[key] ?? 0) + points;
}
export function shuffle<T>(
  values: T[],
  random: () => number = Math.random,
): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
