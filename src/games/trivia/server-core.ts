import { z } from "zod";
import {
  addScore,
  normalize,
  requireHost,
  requirePlayer,
  text,
} from "../../shared/types";
import type {
  Data,
  GameCommand,
  GameContext,
  GameId,
  GameModule,
  GameState,
  GameView,
  Json,
} from "../../shared/types";

export interface QuizItem {
  id: string;
  prompt: string;
  answer: string;
  aliases: string[];
  publicData?: Data;
  revealData?: Data;
}

const submissionSchema = z.object({ answer: z.string(), spoken: z.boolean() });
const quizSchema = z.object({
  itemId: z.string(),
  prompt: z.string(),
  answer: z.string(),
  aliases: z.array(z.string()),
  submissions: z.record(z.string(), submissionSchema),
  accepted: z.record(z.string(), z.boolean()),
  awarded: z.record(z.string(), z.number()),
  scored: z.boolean(),
});
export type QuizData = z.infer<typeof quizSchema>;

export function teamFor(ctx: GameContext, data?: Data): 0 | 1 {
  const requested = data?.team;
  if (requested !== undefined && requested !== 0 && requested !== 1)
    throw new Error("Choose team 1 or team 2.");
  if (ctx.role === "host") {
    if (requested === 0 || requested === 1) return requested;
    if (ctx.actor?.team === 0 || ctx.actor?.team === 1) return ctx.actor.team;
    return 0;
  }
  const player = requirePlayer(ctx);
  if (ctx.role !== "player" || (player.team !== 0 && player.team !== 1))
    throw new Error("Only an active team player can submit.");
  if (requested !== undefined && requested !== player.team)
    throw new Error("You can only submit for your own team.");
  return player.team;
}

export function phase(state: GameState, allowed: string[]) {
  if (!allowed.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}

export function pick<T extends { id: string }>(
  id: GameId,
  items: readonly T[],
  used: string[],
  ctx: GameContext,
): { item: T; used: string[]; exhausted: boolean } {
  if (!items.length) throw new Error("This game has no prepared prompts yet.");
  let available = items.filter((item) => !used.includes(`${id}:${item.id}`));
  const exhausted = available.length === 0;
  const history = exhausted
    ? used.filter((key) => !key.startsWith(`${id}:`))
    : [...used];
  if (exhausted) available = [...items];
  const index = Math.min(
    available.length - 1,
    Math.max(0, Math.floor(ctx.random() * available.length)),
  );
  const item = available[index]!;
  return { item, used: [...history, `${id}:${item.id}`], exhausted };
}

export function base(id: GameId, data: Data, used: string[]): GameState {
  return {
    id,
    phase: "briefing",
    round: 1,
    rounds: 3,
    data,
    scores: { "team:0": 0, "team:1": 0 },
    used,
  };
}

export function view(state: GameState, data: Data): GameView {
  return {
    id: state.id,
    phase: state.phase,
    round: state.round,
    rounds: state.rounds,
    data,
    scores: { ...state.scores },
  };
}

export function lifecycle(
  state: GameState,
  command: GameCommand,
  ctx: GameContext,
  fresh: () => void,
  reveal: () => void,
): boolean {
  if (!["begin", "timeout", "reveal", "next"].includes(command.type))
    return false;
  requireHost(ctx);
  if (command.type === "begin") {
    phase(state, ["briefing"]);
    state.phase = "playing";
  }
  if (command.type === "timeout") {
    phase(state, ["playing", "locked"]);
    state.phase = "locked";
  }
  if (command.type === "reveal") {
    phase(state, ["playing", "locked", "judging", "reveal"]);
    reveal();
    state.phase = "reveal";
  }
  if (command.type === "next") {
    phase(state, ["reveal"]);
    if (state.round >= state.rounds) state.phase = "results";
    else {
      state.round++;
      fresh();
      state.phase = "playing";
    }
  }
  return true;
}

export function scribes(ctx: GameContext, round: number): Json[] {
  return [0, 1].map((team) => {
    const roster = ctx.players.filter(
      (player) => player.approved && !player.pending && player.team === team,
    );
    return roster.length
      ? roster[(round - 1) % roster.length]!.name
      : "Host records spoken answers";
  });
}

export function quizModule(
  id: GameId,
  items: readonly QuizItem[],
  options: { spoken?: boolean } = {},
): GameModule {
  function prepare(used: string[], ctx: GameContext) {
    const selected = pick(id, items, used, ctx);
    const item = selected.item;
    const data: Data = {
      itemId: item.id,
      prompt: item.prompt,
      answer: item.answer,
      aliases: item.aliases,
      publicData: item.publicData ?? {},
      revealData: item.revealData ?? {},
      submissions: {},
      accepted: {},
      awarded: {},
      scored: false,
      exhausted: selected.exhausted,
    };
    return { data, used: selected.used };
  }
  function score(state: GameState) {
    const data = quizSchema.parse(state.data);
    for (const team of ["0", "1"]) {
      const submission = data.submissions[team];
      const objective = Boolean(
        submission &&
        !submission.spoken &&
        [data.answer, ...data.aliases].some(
          (answer) => normalize(answer) === normalize(submission.answer),
        ),
      );
      const points = submission && (data.accepted[team] ?? objective) ? 1 : 0;
      addScore(state, `team:${team}`, points - (data.awarded[team] ?? 0));
      data.awarded[team] = points;
    }
    state.data.awarded = data.awarded;
    state.data.scored = true;
  }
  return {
    id,
    create(ctx, used) {
      const result = prepare(used, ctx);
      return base(id, result.data, result.used);
    },
    command(state, command, ctx) {
      const data = quizSchema.parse(state.data);
      if (
        lifecycle(
          state,
          command,
          ctx,
          () => {
            const fresh = prepare(state.used, ctx);
            state.data = fresh.data;
            state.used = fresh.used;
          },
          () => {
            if (!data.scored) score(state);
          },
        )
      )
        return state;
      if (command.type === "submit" || command.type === "spoken") {
        phase(state, ["playing"]);
        const team = String(teamFor(ctx, command.data));
        if (data.submissions[team])
          throw new Error("Your team already locked an answer.");
        if (command.type === "spoken") {
          requireHost(ctx);
          if (!options.spoken)
            throw new Error("Spoken judging is not enabled for this game.");
          if (typeof command.data?.correct !== "boolean")
            throw new Error("Mark the spoken spelling correct or incorrect.");
          data.submissions[team] = { answer: "Spoken spelling", spoken: true };
          data.accepted[team] = command.data.correct;
        } else
          data.submissions[team] = {
            answer: text(command.data, "answer"),
            spoken: false,
          };
        state.data.submissions = data.submissions;
        state.data.accepted = data.accepted;
        if (data.submissions["0"] && data.submissions["1"])
          state.phase = "locked";
        return state;
      }
      if (command.type === "accept") {
        requireHost(ctx);
        phase(state, ["locked", "reveal"]);
        const team = String(teamFor(ctx, command.data));
        if (!data.submissions[team])
          throw new Error("That team has no answer to judge.");
        if (typeof command.data?.correct !== "boolean")
          throw new Error("Choose accepted or not accepted.");
        data.accepted[team] = command.data.correct;
        state.data.accepted = data.accepted;
        if (state.phase === "reveal") score(state);
        return state;
      }
      throw new Error("Unknown game action.");
    },
    project(state, ctx) {
      const data = quizSchema.parse(state.data);
      const publicData = state.data.publicData;
      const visible: Data = {
        ...(publicData &&
        typeof publicData === "object" &&
        !Array.isArray(publicData)
          ? publicData
          : {}),
        itemId: data.itemId,
        prompt: data.prompt,
        submitted: [
          Boolean(data.submissions["0"]),
          Boolean(data.submissions["1"]),
        ],
        scribes: scribes(ctx, state.round),
        exhausted: state.data.exhausted ?? false,
        ownAnswer: "",
        accepted: {},
        submissions: {},
      };
      if (
        ctx.actor &&
        ctx.role !== "display" &&
        ctx.actor.approved &&
        !ctx.actor.pending
      )
        visible.ownAnswer =
          data.submissions[String(ctx.actor.team)]?.answer ?? "";
      if (
        (state.phase === "locked" && ctx.role === "host") ||
        state.phase === "reveal" ||
        state.phase === "results"
      ) {
        visible.submissions = Object.fromEntries(
          Object.entries(data.submissions).map(([team, value]) => [
            team,
            value.answer,
          ]),
        );
        visible.accepted = data.accepted;
      }
      if (state.phase === "reveal" || state.phase === "results") {
        const extra = state.data.revealData;
        if (extra && typeof extra === "object" && !Array.isArray(extra))
          Object.assign(visible, extra);
        visible.answer = data.answer;
        visible.awarded = data.awarded;
      }
      return view(state, visible);
    },
  };
}
