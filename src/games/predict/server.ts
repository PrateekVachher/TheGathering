import { z } from "zod";
import {
  addScore,
  requireHost,
  requirePlayer,
  text,
  type GameModule,
} from "../../shared/types";
const prompts = [
  ["Sweet breakfast", "Savory breakfast"],
  ["Window seat", "Aisle seat"],
  ["Beach escape", "Mountain cabin"],
  ["Coffee", "Tea"],
  ["Early bird", "Night owl"],
  ["Books", "Movies"],
  ["Plan every detail", "See where it goes"],
  ["Crunchy cookies", "Soft cookies"],
  ["Big city weekend", "Quiet countryside"],
  ["Board games", "Video games"],
  ["Movie theater", "Streaming at home"],
  ["Cook dinner", "Do the dishes"],
  ["Road trip", "Train journey"],
  ["Dogs", "Cats"],
  ["Stay in", "Go out"],
  ["Sunrise", "Sunset"],
  ["Hot chocolate", "Apple cider"],
  ["Museums", "Markets"],
  ["Pizza crust", "Pizza center"],
  ["Comedy", "Mystery"],
  ["Rainy day reading", "Sunny day walking"],
  ["Surprise gift", "Wish-list gift"],
  ["Leftovers sandwich", "Leftovers bowl"],
  ["Learn a language", "Learn an instrument"],
  ["Big party", "Small gathering"],
  ["Camping", "Hotel"],
  ["Pancakes", "Waffles"],
  ["Podcasts", "Music"],
  ["Teleport", "Fly"],
  ["Dessert first", "Save the best for last"],
  ["Voice note", "Long text"],
  ["Leave the party early", "Be the last one there"],
  ["Rewatch a favorite show", "Try something new"],
  ["Fancy coffee", "Fancy dessert"],
  ["Shared trip spreadsheet", "No itinerary at all"],
  ["All notifications off", "Never miss a message"],
  ["Karaoke superstar", "Dance-floor legend"],
  ["Unlimited phone battery", "Perfect Wi-Fi everywhere"],
  ["Houseplants everywhere", "Zero plant responsibilities"],
  ["Brunch reservation", "Spontaneous food truck"],
  ["Always find parking", "Never wait in a queue"],
  ["Physical book", "Audiobook"],
  ["Window open at night", "Extra blanket at night"],
  ["Pack three days early", "Pack an hour before leaving"],
  ["Matching pajamas", "Matching team jerseys"],
  ["Cozy farming game", "Competitive racing game"],
  ["Cook with a recipe", "Cook by instinct"],
  ["Surprise party", "Absolutely no surprises"],
  ["Walk with a podcast", "Walk with no headphones"],
  ["Take the photo", "Be in the photo"],
  ["A perfect picnic", "A perfect restaurant meal"],
  ["Collect fridge magnets", "Collect concert tickets"],
  ["Be excellent at trivia", "Be excellent at charades"],
  ["An extra weekend day", "A shorter workday"],
  ["Snack during the movie", "Save snacks for afterward"],
  ["Buy one perfect item", "Find five good bargains"],
  ["Group costume", "Solo costume"],
  ["Read the instructions", "Learn by trying"],
  ["Stay near the stage", "Stay near the snacks"],
  ["A silent group chat", "A very active group chat"],
];
const schema = z.object({
  index: z.number(),
  votes: z.record(
    z.string(),
    z.object({
      choice: z.number().int().min(0).max(1),
      prediction: z.number().int().min(0).max(1),
    }),
  ),
  tally: z.array(z.number()),
  majority: z.number().nullable(),
});
function data(index: number) {
  return { index, votes: {}, tally: [0, 0], majority: null };
}
export const module: GameModule = {
  id: "predict",
  create: (ctx, used) => {
    const eligible = prompts
      .map((_, i) => i)
      .filter((i) => !used.includes(`predict:${i}`));
    if (!eligible.length)
      throw new Error(
        "You have played every room prediction. Create a fresh room for a new set.",
      );
    const index = eligible[Math.floor(ctx.random() * eligible.length)]!;
    return {
      id: "predict",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: data(index),
      scores: {},
      used: [`predict:${index}`],
    };
  },
  command: (state, command, ctx) => {
    const d = schema.parse(state.data);
    switch (command.type) {
      case "begin":
        requireHost(ctx);
        if (state.phase !== "briefing")
          throw new Error("This round has already started.");
        state.phase = "playing";
        break;
      case "submit": {
        if (state.phase !== "playing") throw new Error("Voting is closed.");
        const player = requirePlayer(ctx);
        if (d.votes[player.id]) throw new Error("Your vote is already locked.");
        d.votes[player.id] = z
          .object({
            choice: z.number().int().min(0).max(1),
            prediction: z.number().int().min(0).max(1),
          })
          .parse(command.data);
        if (Object.keys(d.votes).length === ctx.players.length)
          state.phase = "locked";
        break;
      }
      case "timeout":
        requireHost(ctx);
        state.phase = "locked";
        break;
      case "reveal": {
        requireHost(ctx);
        if (!["playing", "locked"].includes(state.phase))
          throw new Error("Start the vote before revealing.");
        d.tally = [0, 0];
        for (const vote of Object.values(d.votes)) d.tally[vote.choice]!++;
        d.majority =
          d.tally[0] === d.tally[1] ? null : d.tally[0]! > d.tally[1]! ? 0 : 1;
        for (const [id, vote] of Object.entries(d.votes))
          if (d.majority !== null && vote.prediction === d.majority)
            addScore(state, id);
        state.phase = "reveal";
        break;
      }
      case "next": {
        requireHost(ctx);
        if (state.phase !== "reveal") throw new Error("Reveal the vote first.");
        if (state.round >= state.rounds) {
          state.phase = "results";
          break;
        }
        const eligible = prompts
          .map((_, i) => i)
          .filter((i) => !state.used.includes(`predict:${i}`));
        if (!eligible.length)
          throw new Error("Prediction deck is exhausted. Finish this game.");
        const index = eligible[Math.floor(ctx.random() * eligible.length)]!;
        state.round++;
        state.used.push(`predict:${index}`);
        state.data = data(index);
        state.phase = "briefing";
        return state;
      }
      default:
        throw new Error(
          `Unknown prediction action: ${text({ action: command.type }, "action")}`,
        );
    }
    state.data = d;
    return state;
  },
  project: (state, ctx) => {
    const d = schema.parse(state.data);
    const reveal = ["reveal", "results"].includes(state.phase);
    return {
      ...state,
      data: {
        choices: prompts[d.index]!,
        submitted: !!(ctx.actor && d.votes[ctx.actor.id]),
        count: Object.keys(d.votes).length,
        ...(reveal ? { tally: d.tally, majority: d.majority } : {}),
      },
    };
  },
};
