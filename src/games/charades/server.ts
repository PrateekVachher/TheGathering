import { z } from "zod";
import { addScore, requireHost } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Phase,
} from "../../shared/types";
import { prompts } from "./content";
import { categoryOptions, type CharadesCategory } from "./options";

const dataSchema = z.object({
  selectedCategory: z
    .enum(["mixed", "classic", "movies", "chaos", "actions"])
    .default("mixed"),
  promptId: z.string(),
  prompt: z.string(),
  team: z.union([z.literal(0), z.literal(1)]),
  actorId: z.string(),
  actorName: z.string(),
  laptopVisible: z.boolean(),
  exhausted: z.boolean(),
  correct: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  history: z
    .array(
      z.object({ prompt: z.string(), outcome: z.enum(["correct", "pass"]) }),
    )
    .max(prompts.length),
});
type CharadesData = z.infer<typeof dataSchema>;
function turn(
  ctx: GameContext,
  round: number,
): Pick<CharadesData, "team" | "actorId" | "actorName"> {
  const team = ((round - 1) % 2) as 0 | 1;
  const players = ctx.players.filter(
    (player) => player.approved && !player.pending && player.team === team,
  );
  const actor = players[Math.floor((round - 1) / 2) % players.length];
  return {
    team,
    actorId: actor?.id ?? "",
    actorName: actor?.name ?? "Add a player to this team",
  };
}
function selectPrompt(
  data: CharadesData,
  state: GameState,
  ctx: GameContext,
): boolean {
  const available = prompts.filter(
    (prompt) =>
      !state.used.includes(prompt.id) &&
      (data.selectedCategory === "mixed" ||
        prompt.deck === data.selectedCategory),
  );
  const prompt = available[Math.floor(ctx.random() * available.length)];
  data.laptopVisible = false;
  if (!prompt) {
    data.exhausted = true;
    state.phase = "locked";
    return false;
  }
  data.promptId = prompt.id;
  data.prompt = prompt.text;
  state.used.push(prompt.id);
  return true;
}
function fresh(
  ctx: GameContext,
  state: GameState,
  selectedCategory: CharadesCategory = "mixed",
): CharadesData {
  const data: CharadesData = {
    selectedCategory,
    promptId: "",
    prompt: "",
    ...turn(ctx, state.round),
    laptopVisible: false,
    exhausted: false,
    correct: 0,
    passed: 0,
    history: [],
  };
  if (!selectPrompt(data, state, ctx))
    throw new Error(
      "All acting prompts have been used. Start a new session to refill the deck.",
    );
  return data;
}
function inPhase(state: GameState, ...phases: Phase[]) {
  if (!phases.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}

export const module: GameModule = {
  id: "charades",
  create(ctx, previousUsed) {
    const state: GameState = {
      id: "charades",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: {},
      scores: { "team:0": 0, "team:1": 0 },
      used: [
        ...new Set(
          previousUsed.filter((id) =>
            prompts.some((prompt) => prompt.id === id),
          ),
        ),
      ],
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
          .object({
            category: dataSchema.shape.selectedCategory.removeDefault(),
          })
          .strict()
          .safeParse(command.data);
        if (!request.success)
          throw new Error("Choose one of the available acting categories.");
        if (request.data.category === data.selectedCategory) break;
        const candidate = {
          ...state,
          used: state.used.filter((id) => id !== data.promptId),
        };
        data.selectedCategory = request.data.category;
        if (!selectPrompt(data, candidate, ctx))
          throw new Error(
            "That category is out of unused prompts. Choose another category or start a fresh session.",
          );
        state.used = candidate.used;
        break;
      }
      case "begin":
        inPhase(state, "briefing");
        Object.assign(data, turn(ctx, state.round));
        if (!data.actorId)
          throw new Error("Add a player to the active team before starting.");
        data.laptopVisible = false;
        state.phase = "playing";
        break;
      case "laptop-reveal":
        inPhase(state, "playing", "locked");
        data.laptopVisible = z
          .object({ visible: z.boolean() })
          .strict()
          .parse(command.data).visible;
        break;
      case "correct":
      case "pass": {
        inPhase(state, "playing");
        const { promptId } = z
          .object({ promptId: z.string().min(1) })
          .strict()
          .parse(command.data);
        if (promptId !== data.promptId) {
          if (state.used.includes(promptId)) return state;
          throw new Error("That prompt is not the current acting prompt.");
        }
        data.history.push({ prompt: data.prompt, outcome: command.type });
        if (command.type === "correct") {
          data.correct++;
          addScore(state, `team:${data.team}`);
        } else data.passed++;
        selectPrompt(data, state, ctx);
        break;
      }
      case "timeout":
        inPhase(state, "playing", "locked");
        data.laptopVisible = false;
        state.phase = "locked";
        break;
      case "reveal":
        inPhase(state, "playing", "locked", "reveal");
        data.laptopVisible = false;
        state.phase = "reveal";
        break;
      case "next":
        inPhase(state, "reveal");
        if (
          state.round >= state.rounds ||
          data.exhausted ||
          !prompts.some(
            (prompt) =>
              !state.used.includes(prompt.id) &&
              (data.selectedCategory === "mixed" ||
                prompt.deck === data.selectedCategory),
          )
        )
          state.phase = "results";
        else {
          state.round++;
          state.data = fresh(ctx, state, data.selectedCategory);
          state.phase = "briefing";
          return state;
        }
        break;
      default:
        throw new Error("Unknown charades command.");
    }
    state.data = data;
    return state;
  },
  project(state, ctx) {
    const data = dataSchema.parse(state.data);
    const revealed = state.phase === "reveal" || state.phase === "results";
    const actor =
      ctx.role !== "display" &&
      !!ctx.actor?.approved &&
      !ctx.actor.pending &&
      ctx.actor.id === data.actorId;
    const output: Data = {
      selectedCategory: data.selectedCategory,
      categoryOptions: categoryOptions.map((option) => ({ ...option })),
      promptId: data.promptId,
      team: data.team,
      actorId: data.actorId,
      actorName: data.actorName,
      isActor: actor,
      correct: data.correct,
      passed: data.passed,
      exhausted: data.exhausted,
    };
    if (
      revealed ||
      (state.phase !== "briefing" &&
        (actor || (ctx.role === "host" && data.laptopVisible)))
    )
      output.prompt = data.prompt;
    if (ctx.role === "host") output.laptopVisible = data.laptopVisible;
    if (revealed) output.history = data.history;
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
