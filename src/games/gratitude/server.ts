import { requireHost, type GameModule } from "../../shared/types";
const prompts = [
  "A small thing that made your week better.",
  "Something delicious you discovered this year.",
  "A place you are glad you visited.",
  "A kind gesture you still remember.",
  "Something you learned the hard way, and now appreciate.",
  "A song that always lifts your mood.",
  "Someone who made an ordinary day special.",
  "A tradition you would like to keep.",
  "A tiny luxury you never take for granted.",
  "Something that made you laugh recently.",
  "A skill you are grateful someone taught you.",
  "A moment outdoors that stayed with you.",
  "An unexpected good thing this year.",
  "A book, film, or show you are glad you found.",
  "Something about this gathering you appreciate.",
  "A favorite memory involving food.",
  "A place that feels like home.",
  "One thing your past self would be happy about.",
  "A little everyday convenience you love.",
  "A friend’s quality you admire.",
  "Something you are looking forward to.",
  "A familiar smell that brings back a good memory.",
  "Something you are proud you tried.",
  "A thank-you you would like to send into the world.",
];
export const module: GameModule = {
  id: "gratitude",
  create: (ctx, used) => {
    const choices = prompts
      .map((_, i) => i)
      .filter((i) => !used.includes(`gratitude:${i}`));
    if (!choices.length)
      throw new Error("All gratitude prompts have been shared in this room.");
    const index = choices[Math.floor(ctx.random() * choices.length)]!;
    return {
      id: "gratitude",
      phase: "briefing",
      round: 1,
      rounds: 1,
      data: { index, turn: 0, passes: [] },
      scores: {},
      used: [`gratitude:${index}`],
    };
  },
  command: (state, command, ctx) => {
    requireHost(ctx);
    if (command.type === "begin") {
      if (state.phase !== "briefing") throw new Error("Already sharing.");
      state.phase = "playing";
    } else if (command.type === "share" || command.type === "pass") {
      if (state.phase !== "playing") throw new Error("Start sharing first.");
      state.data.turn = Number(state.data.turn) + 1;
      if (Number(state.data.turn) >= ctx.players.length) state.phase = "reveal";
    } else if (command.type === "reveal" || command.type === "timeout") {
      if (state.phase === "reveal" || state.phase === "results")
        throw new Error("This reflection has finished.");
      state.phase = "reveal";
    } else if (command.type === "next") {
      if (state.phase !== "reveal")
        throw new Error("Finish this reflection first.");
      if (state.round >= state.rounds) state.phase = "results";
      else {
        const index = prompts.findIndex(
          (_, i) => !state.used.includes(`gratitude:${i}`),
        );
        if (index < 0) throw new Error("No unused prompts remain.");
        state.round++;
        state.used.push(`gratitude:${index}`);
        state.data = { index, turn: 0, passes: [] };
        state.phase = "briefing";
      }
    } else throw new Error("Unknown gratitude action.");
    return state;
  },
  project: (state, ctx) => ({
    ...state,
    data: {
      prompt: prompts[Number(state.data.index)]!,
      speaker: ctx.players[Number(state.data.turn)]?.name ?? "Everyone",
      turn: state.data.turn!,
      total: ctx.players.length,
    },
  }),
};
