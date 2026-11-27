import { pictures } from "../../server/picture-bank";
import { quizModule } from "../trivia/server-core";
import type { GameModule } from "../../shared/types";

const quiz = quizModule(
  "picture",
  pictures.map((picture) => ({
    id: picture.id,
    prompt: "What everyday object is hiding in this close-up?",
    answer: picture.answer,
    aliases: picture.aliases,
    publicData: { pictureId: picture.id, imageUrl: "/image?full=0" },
    revealData: {
      imageUrl: "/image?full=1",
      credit: picture.credit,
      source: picture.source,
    },
  })),
);

export const module: GameModule = {
  ...quiz,
  create(ctx, used) {
    const state = quiz.create(ctx, used);
    state.data.pictureId = state.data.itemId ?? "";
    return state;
  },
  command(state, command, ctx) {
    const result = quiz.command(state, command, ctx);
    result.data.pictureId = result.data.itemId ?? "";
    return result;
  },
};
