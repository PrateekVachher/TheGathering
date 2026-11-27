import { resolve } from "node:path";
import { z } from "zod";
import { addScore, requireHost, requirePlayer } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
} from "../../shared/types";
import { celebrityById, celebrityDirectory } from "../headsup/content";
import { phase, view } from "../trivia/server-core";
import { buzzerQuestion, buzzerQuestions } from "./content";
import type { BuzzerCategory } from "./model";

const categorySchema = z.enum(["mixed", "math", "faces", "riddles", "trivia"]);
const teamSchema = z.union([z.literal(0), z.literal(1)]);
const dataSchema = z.object({
  selectedCategory: categorySchema,
  questionId: z.string(),
  stage: z.number().int().nonnegative(),
  blockedTeams: z.array(teamSchema).max(2),
  buzz: z
    .object({ team: teamSchema, playerId: z.string(), name: z.string() })
    .nullable(),
  lastResult: z.object({ team: teamSchema, correct: z.boolean() }).nullable(),
  exhausted: z.boolean(),
});
type BuzzerData = z.infer<typeof dataSchema>;
function fresh(selectedCategory: BuzzerCategory = "mixed"): BuzzerData {
  return {
    selectedCategory,
    questionId: "",
    stage: 0,
    blockedTeams: [],
    buzz: null,
    lastResult: null,
    exhausted: false,
  };
}
function pool(category: BuzzerCategory) {
  return buzzerQuestions.filter(
    (q) => category === "mixed" || q.category === category,
  );
}
function deal(state: GameState, data: BuzzerData, ctx: GameContext) {
  const all = pool(data.selectedCategory);
  let available = all.filter((q) => !state.used.includes(`buzzer:${q.id}`));
  if (!available.length) {
    const reset = new Set(all.map((q) => `buzzer:${q.id}`));
    state.used = state.used.filter((id) => !reset.has(id));
    available = all;
    data.exhausted = true;
  }
  const types = [...new Set(available.map((q) => q.category))];
  const type = types[Math.floor(ctx.random() * types.length)]!;
  const choices = available.filter((q) => q.category === type);
  const question = choices[Math.floor(ctx.random() * choices.length)]!;
  data.questionId = question.id;
  state.used.push(`buzzer:${question.id}`);
}
export function getBuzzerPhoto(state: GameState, questionId: string) {
  if (state.id !== "buzzer" || state.phase === "briefing") return null;
  const data = dataSchema.parse(state.data);
  if (questionId !== data.questionId) return null;
  const question = buzzerQuestion(questionId);
  const person = question?.photoId
    ? celebrityById(question.photoId)
    : undefined;
  return person ? resolve(celebrityDirectory, person.file) : null;
}

export const module: GameModule = {
  id: "buzzer",
  create(_ctx, previousUsed) {
    return {
      id: "buzzer",
      phase: "briefing",
      round: 1,
      rounds: 5,
      data: fresh(),
      scores: { "team:0": 0, "team:1": 0 },
      used: [...new Set(previousUsed)],
    };
  },
  command(state, command, ctx) {
    const data = dataSchema.parse(state.data);
    if (command.type === "buzz") {
      if (ctx.role !== "host" && ctx.role !== "player")
        throw new Error("Join a team to use its buzzer.");
      const actor = requirePlayer(ctx);
      const team = actor.team;
      if (team !== 0 && team !== 1)
        throw new Error("Choose a team before buzzing.");
      if (command.data?.questionId !== data.questionId || !data.questionId)
        throw new Error("That buzzer belongs to a different question.");
      if (data.blockedTeams.includes(team))
        throw new Error("Your team already answered this question.");
      phase(state, ["playing", "locked"]);
      // Other valid taps in this race acknowledge the already-committed winner.
      if (data.buzz) return state;
      data.buzz = { team, playerId: actor.id, name: actor.name };
      state.phase = "locked";
    } else {
      requireHost(ctx);
      switch (command.type) {
        case "category":
          phase(state, ["briefing"]);
          data.selectedCategory = categorySchema.parse(command.data?.category);
          break;
        case "begin":
          phase(state, ["briefing"]);
          if (
            ![0, 1].every((team) =>
              ctx.players.some(
                (p) =>
                  p.team === team && p.approved && !p.pending && p.connected,
              ),
            )
          )
            throw new Error(
              "Connect at least one player's phone on each team before opening the buzzers.",
            );
          deal(state, data, ctx);
          state.phase = "playing";
          break;
        case "judge": {
          phase(state, ["locked"]);
          const request = z
            .object({
              questionId: z.string(),
              playerId: z.string(),
              correct: z.boolean(),
            })
            .strict()
            .parse(command.data);
          if (
            !data.buzz ||
            request.questionId !== data.questionId ||
            request.playerId !== data.buzz.playerId
          )
            throw new Error("That answer is no longer waiting for a decision.");
          const team = data.buzz.team;
          addScore(state, `team:${team}`, request.correct ? 100 : -50);
          data.lastResult = { team, correct: request.correct };
          if (request.correct) state.phase = "reveal";
          else {
            data.blockedTeams.push(team);
            data.buzz = null;
            data.stage++;
            state.phase = data.blockedTeams.length === 2 ? "reveal" : "playing";
          }
          break;
        }
        case "timeout":
          phase(state, ["playing"]);
          state.phase = "reveal";
          break;
        case "reveal":
          phase(state, ["playing", "locked", "reveal"]);
          state.phase = "reveal";
          break;
        case "next":
          phase(state, ["reveal"]);
          if (state.round >= state.rounds) state.phase = "results";
          else {
            state.round++;
            state.phase = "briefing";
            state.data = fresh(data.selectedCategory);
            return state;
          }
          break;
        default:
          throw new Error("Unknown Buzz Battle command.");
      }
    }
    state.data = data;
    return state;
  },
  project(state, ctx) {
    const data = dataSchema.parse(state.data);
    const question = buzzerQuestion(data.questionId);
    const revealed = state.phase === "reveal" || state.phase === "results";
    const team = ctx.actor?.team;
    const canBuzz =
      !data.buzz &&
      state.phase === "playing" &&
      (ctx.role === "player" || ctx.role === "host") &&
      !!ctx.actor?.approved &&
      !ctx.actor.pending &&
      (team === 0 || team === 1) &&
      !data.blockedTeams.includes(team);
    const output: Data = {
      selectedCategory: data.selectedCategory,
      stage: data.stage,
      questionId: question?.id ?? "",
      category: question?.category ?? "",
      prompt: state.phase === "briefing" ? "" : (question?.prompt ?? ""),
      hasPhoto: !!question?.photoId && state.phase !== "briefing",
      buzzTeam: data.buzz?.team ?? -1,
      buzzPlayerId: data.buzz?.playerId ?? "",
      buzzPlayerName: data.buzz?.name ?? "",
      blockedTeams: data.blockedTeams,
      canBuzz,
      exhausted: data.exhausted,
      lastTeam: data.lastResult?.team ?? -1,
      lastCorrect: data.lastResult?.correct ?? false,
      ready: [0, 1].map(
        (t) =>
          ctx.players.filter(
            (p) => p.team === t && p.connected && p.approved && !p.pending,
          ).length,
      ),
      remaining: pool(data.selectedCategory).filter(
        (q) => !state.used.includes(`buzzer:${q.id}`),
      ).length,
    };
    if ((ctx.role === "host" || revealed) && question) {
      output.answer = question.answer;
      output.aliases = question.aliases;
    }
    if (revealed && question?.photoId) {
      const person = celebrityById(question.photoId);
      if (person) {
        output.credit = person.credit;
        output.source = person.source;
      }
    }
    return view(state, output);
  },
};
