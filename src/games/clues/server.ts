import { z } from "zod";
import { addScore, requireHost } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Phase,
} from "../../shared/types";
import { words } from "./content";
import { categoryOptions, type CluesCategory } from "./options";

const dataSchema = z.object({
  selectedCategory: z
    .enum(["mixed", "classic", "movies", "icons", "chaos"])
    .default("mixed"),
  promptId: z.string(),
  word: z.string(),
  category: z.string(),
  team: z.union([z.literal(0), z.literal(1)]),
  guesserId: z.string(),
  guesserName: z.string(),
  correct: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  exhausted: z.boolean(),
  history: z
    .array(z.object({ word: z.string(), outcome: z.enum(["correct", "pass"]) }))
    .max(words.length),
});
type CluesData = z.infer<typeof dataSchema>;
function selectWord(
  data: CluesData,
  state: GameState,
  ctx: GameContext,
): boolean {
  const available = words.filter(
    (word) =>
      !state.used.includes(word.id) &&
      (data.selectedCategory === "mixed" ||
        word.deck === data.selectedCategory),
  );
  const word = available[Math.floor(ctx.random() * available.length)];
  if (!word) {
    data.exhausted = true;
    state.phase = "locked";
    return false;
  }
  data.promptId = word.id;
  data.word = word.text;
  data.category = word.category;
  state.used.push(word.id);
  return true;
}
function turn(
  ctx: GameContext,
  round: number,
): Pick<CluesData, "team" | "guesserId" | "guesserName"> {
  const team = ((round - 1) % 2) as 0 | 1;
  const members = ctx.players.filter(
    (player) => player.approved && !player.pending && player.team === team,
  );
  const guesser = members[Math.floor((round - 1) / 2) % members.length];
  return {
    team,
    guesserId: guesser?.id ?? "",
    guesserName: guesser?.name ?? "Add a player to this team",
  };
}
function fresh(
  ctx: GameContext,
  state: GameState,
  selectedCategory: CluesCategory = "mixed",
): CluesData {
  const data: CluesData = {
    selectedCategory,
    promptId: "",
    word: "",
    category: "",
    ...turn(ctx, state.round),
    correct: 0,
    passed: 0,
    exhausted: false,
    history: [],
  };
  if (!selectWord(data, state, ctx))
    throw new Error(
      "All clue words have been used. Start a fresh session to refill the deck.",
    );
  return data;
}
function inPhase(state: GameState, ...phases: Phase[]) {
  if (!phases.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}

export const module: GameModule = {
  id: "clues",
  create(ctx, previousUsed) {
    const state: GameState = {
      id: "clues",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: {},
      scores: { "team:0": 0, "team:1": 0 },
      used: [
        ...new Set(
          previousUsed.filter((id) => words.some((word) => word.id === id)),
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
          throw new Error("Choose one of the available clue categories.");
        if (request.data.category === data.selectedCategory) break;
        // The briefing card has never been shown, so switching does not burn it.
        const candidate = {
          ...state,
          used: state.used.filter((id) => id !== data.promptId),
        };
        data.selectedCategory = request.data.category;
        if (!selectWord(data, candidate, ctx))
          throw new Error(
            "That category is out of unused words. Choose another category or start a fresh session.",
          );
        state.used = candidate.used;
        break;
      }
      case "begin":
        inPhase(state, "briefing");
        Object.assign(data, turn(ctx, state.round));
        if (!data.guesserId)
          throw new Error("Add a player to the active team before starting.");
        state.phase = "playing";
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
          throw new Error("That word is not the current word.");
        }
        data.history.push({ word: data.word, outcome: command.type });
        if (command.type === "correct") {
          addScore(state, `team:${data.team}`);
          data.correct++;
        } else data.passed++;
        selectWord(data, state, ctx);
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
          data.exhausted ||
          !words.some(
            (word) =>
              !state.used.includes(word.id) &&
              (data.selectedCategory === "mixed" ||
                word.deck === data.selectedCategory),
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
        throw new Error("Unknown clue-relay command.");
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
    const output: Data = {
      selectedCategory: data.selectedCategory,
      categoryOptions: categoryOptions.map((option) => ({ ...option })),
      promptId: data.promptId,
      team: data.team,
      guesserId: data.guesserId,
      guesserName: data.guesserName,
      correct: data.correct,
      passed: data.passed,
      exhausted: data.exhausted,
      isGuesser,
    };
    const mayRead =
      ctx.role === "display" ||
      (!isGuesser && (ctx.role === "host" || approved));
    if (revealed || (state.phase !== "briefing" && mayRead)) {
      output.word = data.word;
      output.category = data.category;
    }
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
