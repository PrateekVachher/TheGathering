import { words } from "./content";
import { quizModule } from "../trivia/server-core";
import type { GameModule } from "../../shared/types";

const quiz = quizModule("spelling", words, { spoken: true });
export const module: GameModule = {
  ...quiz,
  command(state, command, ctx) {
    if (command.type === "submit")
      throw new Error(
        "Spell aloud while facing away from the TV. The host marks the answer.",
      );
    const result = quiz.command(state, command, ctx);
    if (command.type === "spoken")
      return quiz.command(result, { type: "reveal" }, ctx);
    if (command.type === "next" && result.phase === "playing")
      result.phase = "briefing";
    return result;
  },
  project(state, ctx) {
    const result = quiz.project(state, ctx);
    if (
      state.phase !== "briefing" &&
      (ctx.role === "host" || ctx.role === "display")
    )
      result.data.spellingWord = state.data.answer;
    return result;
  },
};
