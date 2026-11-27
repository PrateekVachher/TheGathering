import { resolve } from "node:path";
import { z } from "zod";
import { addScore, requireHost } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Phase,
} from "../../shared/types";
import {
  categories,
  categoryIdSchema,
  celebrities,
  celebrityById,
  celebrityDirectory,
  celebritiesInCategory,
} from "./content";

export { celebrityCredits } from "./content";

// Old saved rooms and stale controllers called the fourth category "global".
const compatibleCategoryIdSchema = z
  .union([categoryIdSchema, z.literal("global")])
  .transform((id) => (id === "global" ? "general" : id));

const dataSchema = z.object({
  categoryId: compatibleCategoryIdSchema,
  promptId: z.string(),
  team: z.union([z.literal(0), z.literal(1)]),
  guesserId: z.string(),
  guesserName: z.string(),
  correct: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  exhausted: z.boolean(),
  history: z
    .array(z.object({ id: z.string(), outcome: z.enum(["correct", "pass"]) }))
    .max(celebrities.length),
});
type HeadsUpData = z.infer<typeof dataSchema>;

function inPhase(state: GameState, ...phases: Phase[]) {
  if (!phases.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}

function remaining(categoryId: HeadsUpData["categoryId"], used: string[]) {
  return celebritiesInCategory(categoryId).filter(
    (person) => !used.includes(person.id),
  );
}

function turn(ctx: GameContext, round: number) {
  const team = ((round - 1) % 2) as 0 | 1;
  const players = ctx.players.filter(
    (player) => player.approved && !player.pending && player.team === team,
  );
  const guesser = players[Math.floor((round - 1) / 2) % players.length];
  return {
    team,
    guesserId: guesser?.id ?? "",
    guesserName: guesser?.name ?? "Add a player to this team",
  };
}

function fresh(
  ctx: GameContext,
  state: GameState,
  preferred: HeadsUpData["categoryId"] = "hollywood",
): HeadsUpData {
  const categoryId = remaining(preferred, state.used).length
    ? preferred
    : (categories.find((category) => remaining(category.id, state.used).length)
        ?.id ?? preferred);
  return {
    categoryId,
    promptId: "",
    ...turn(ctx, state.round),
    correct: 0,
    passed: 0,
    exhausted: !remaining(categoryId, state.used).length,
    history: [],
  };
}

function deal(data: HeadsUpData, state: GameState, ctx: GameContext) {
  const available = remaining(data.categoryId, state.used);
  const person = available[Math.floor(ctx.random() * available.length)];
  if (!person) {
    data.exhausted = true;
    state.phase = "locked";
    return;
  }
  data.promptId = person.id;
  state.used.push(person.id);
}

/**
 * The room endpoint must check room access and match its opaque `prompt` query.
 * The optional ID permits revealed history photos, never undealt bank browsing.
 * TV faces are intentionally public to the room, not security-secret content.
 */
export function getCelebrityPhoto(
  state: GameState,
  promptId?: string,
): { id: string; file: string } | null {
  if (state.id !== "headsup" || state.phase === "briefing") return null;
  const parsed = dataSchema.safeParse(state.data);
  if (!parsed.success) return null;
  const data = parsed.data;
  const id = promptId ?? data.promptId;
  const revealed = state.phase === "reveal" || state.phase === "results";
  if (
    id !== data.promptId &&
    !(revealed && data.history.some((entry) => entry.id === id))
  )
    return null;
  const person = celebrityById(id);
  return person
    ? { id: person.id, file: resolve(celebrityDirectory, person.file) }
    : null;
}

export const module: GameModule = {
  id: "headsup",
  create(ctx, previousUsed) {
    const state: GameState = {
      id: "headsup",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: {},
      scores: { "team:0": 0, "team:1": 0 },
      used: [...new Set(previousUsed.filter((id) => !!celebrityById(id)))],
    };
    state.data = fresh(ctx, state);
    return state;
  },
  command(state, command, ctx) {
    requireHost(ctx);
    const data = dataSchema.parse(state.data);
    switch (command.type) {
      case "category": {
        inPhase(state, "briefing");
        const request = z
          .object({ categoryId: compatibleCategoryIdSchema })
          .strict()
          .parse(command.data);
        data.categoryId = request.categoryId;
        data.exhausted = !remaining(data.categoryId, state.used).length;
        break;
      }
      case "begin":
        inPhase(state, "briefing");
        Object.assign(data, turn(ctx, state.round));
        if (!data.guesserId)
          throw new Error("Add an approved player to the active team first.");
        if (!remaining(data.categoryId, state.used).length)
          throw new Error(
            "All faces in this category were played. Choose another category.",
          );
        data.exhausted = false;
        state.phase = "playing";
        deal(data, state, ctx);
        break;
      case "correct":
      case "pass": {
        inPhase(state, "playing");
        const { promptId } = z
          .object({ promptId: z.string().regex(/^[a-f0-9]{16}$/) })
          .strict()
          .parse(command.data);
        if (promptId !== data.promptId) {
          if (state.used.includes(promptId)) return state;
          throw new Error("That face is not the current card.");
        }
        data.history.push({ id: promptId, outcome: command.type });
        if (command.type === "correct") {
          data.correct++;
          addScore(state, `team:${data.team}`);
        } else data.passed++;
        deal(data, state, ctx);
        break;
      }
      case "timeout":
        inPhase(state, "playing", "locked");
        state.phase = "locked";
        break;
      case "reveal":
        inPhase(state, "playing", "locked", "reveal");
        state.phase = "reveal";
        break;
      case "next":
        inPhase(state, "reveal");
        if (
          state.round >= state.rounds ||
          celebrities.every((person) => state.used.includes(person.id))
        )
          state.phase = "results";
        else {
          state.round++;
          state.data = fresh(ctx, state, data.categoryId);
          state.phase = "briefing";
          return state;
        }
        break;
      default:
        throw new Error("Unknown Heads Up command.");
    }
    state.data = data;
    return state;
  },
  project(state, ctx) {
    const data = dataSchema.parse(state.data);
    const revealed = state.phase === "reveal" || state.phase === "results";
    const isGuesser =
      ctx.role !== "display" && ctx.actor?.id === data.guesserId;
    const approved = !!ctx.actor?.approved && !ctx.actor.pending;
    const mayRead =
      ctx.role === "display" ||
      (!isGuesser && (ctx.role === "host" || approved));
    const output: Data = {
      categoryId: data.categoryId,
      categoryName:
        categories.find((category) => category.id === data.categoryId)?.name ??
        "",
      categories: categories.map((category) => ({
        ...category,
        total: celebritiesInCategory(category.id).length,
        remaining: remaining(category.id, state.used).length,
      })),
      promptId: data.promptId,
      team: data.team,
      guesserId: data.guesserId,
      guesserName: data.guesserName,
      correct: data.correct,
      passed: data.passed,
      exhausted: data.exhausted,
      retiredPrompt: !!data.promptId && !celebrityById(data.promptId),
      bankExhausted: celebrities.every((person) =>
        state.used.includes(person.id),
      ),
      isGuesser,
    };
    if (revealed || (state.phase !== "briefing" && mayRead)) {
      const person = celebrityById(data.promptId);
      if (person) {
        output.photoId = person.id;
        output.name = person.name;
        output.credit = person.credit;
        output.source = person.source;
      }
    }
    if (revealed)
      output.history = data.history.flatMap((entry) => {
        const person = celebrityById(entry.id);
        return person
          ? [
              {
                id: person.id,
                name: person.name,
                outcome: entry.outcome,
                credit: person.credit,
                source: person.source,
              },
            ]
          : [];
      });
    return {
      id: state.id,
      phase: state.phase,
      round: state.round,
      rounds: state.rounds,
      data: output,
      scores: { ...state.scores },
    };
  },
};
