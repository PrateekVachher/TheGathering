import { z } from "zod";
import { facts } from "./content";
import {
  addScore,
  normalize,
  requireHost,
  requirePlayer,
  shuffle,
  text,
  type GameModule,
  type GameState,
} from "../../shared/types";
const schema = z.object({
  index: z.number(),
  stage: z.enum(["write", "vote"]),
  bluffs: z.record(z.string(), z.string()),
  votes: z.record(z.string(), z.string()),
  options: z.array(
    z.object({
      id: z.string(),
      answer: z.string(),
      owners: z.array(z.string()),
      truth: z.boolean(),
    }),
  ),
  knowers: z.array(z.string()),
});
function fresh(index: number) {
  return {
    index,
    stage: "write",
    bluffs: {},
    votes: {},
    options: [],
    knowers: [],
  };
}
function openVote(state: GameState, random: () => number) {
  const d = schema.parse(state.data),
    truth = facts[d.index]!.a;
  const options = [
    { id: "truth", answer: truth, owners: [] as string[], truth: true },
  ];
  for (const [id, answer] of Object.entries(d.bluffs)) {
    if (
      normalize(answer).replace(/^the /, "") ===
      normalize(truth).replace(/^the /, "")
    ) {
      d.knowers.push(id);
      continue;
    }
    const existing = options.find(
      (o) => normalize(o.answer) === normalize(answer),
    );
    if (existing) existing.owners.push(id);
    else
      options.push({
        id: `bluff-${options.length}`,
        answer,
        owners: [id],
        truth: false,
      });
  }
  d.options = shuffle(options, random).map((o, i) => ({
    ...o,
    id: `option-${i}`,
  }));
  d.stage = "vote";
  state.data = d;
  state.phase = "playing";
}
export const module: GameModule = {
  id: "bluff",
  create: (ctx, used) => {
    const available = facts
      .map((_, i) => i)
      .filter((i) => !used.includes(`bluff:${i}`));
    if (!available.length)
      throw new Error("The bluff question bank has been played in this room.");
    const index = available[Math.floor(ctx.random() * available.length)]!;
    return {
      id: "bluff",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: fresh(index),
      scores: {},
      used: [`bluff:${index}`],
    };
  },
  command: (state, command, ctx) => {
    const d = schema.parse(state.data);
    switch (command.type) {
      case "begin":
        requireHost(ctx);
        if (state.phase !== "briefing")
          throw new Error("This question already started.");
        state.phase = "playing";
        break;
      case "submit": {
        if (state.phase !== "playing" || d.stage !== "write")
          throw new Error("Bluff writing is closed.");
        const p = requirePlayer(ctx);
        if (d.bluffs[p.id]) throw new Error("Your bluff is already locked.");
        d.bluffs[p.id] = text(command.data, "answer", 160);
        state.data = d;
        if (Object.keys(d.bluffs).length === ctx.players.length)
          openVote(state, ctx.random);
        return state;
      }
      case "vote": {
        if (state.phase !== "playing" || d.stage !== "vote")
          throw new Error("Voting is not open.");
        const p = requirePlayer(ctx);
        if (d.knowers.includes(p.id))
          throw new Error(
            "You already knew the truth and earned the truth-match bonus.",
          );
        if (d.votes[p.id]) throw new Error("Your vote is locked.");
        const option = d.options.find((o) => o.id === command.data?.option);
        if (!option) throw new Error("Select one of the displayed answers.");
        if (option.owners.includes(p.id))
          throw new Error("You cannot vote for your own bluff.");
        d.votes[p.id] = option.id;
        if (
          Object.keys(d.votes).length >=
          ctx.players.length - d.knowers.length
        )
          state.phase = "locked";
        break;
      }
      case "lock":
        requireHost(ctx);
        if (d.stage !== "write" || !["playing", "locked"].includes(state.phase))
          throw new Error("Only lock the writing phase.");
        state.data = d;
        openVote(state, ctx.random);
        return state;
      case "timeout":
        requireHost(ctx);
        state.phase = "locked";
        break;
      case "reveal": {
        requireHost(ctx);
        if (!["playing", "locked"].includes(state.phase))
          throw new Error("Start the question first.");
        if (d.stage === "write") {
          state.data = d;
          openVote(state, ctx.random);
          return state;
        }
        for (const id of d.knowers) addScore(state, id, 2);
        for (const [id, optionId] of Object.entries(d.votes)) {
          const option = d.options.find((o) => o.id === optionId)!;
          if (option.truth) addScore(state, id, 2);
          else for (const owner of option.owners) addScore(state, owner);
        }
        state.phase = "reveal";
        break;
      }
      case "next": {
        requireHost(ctx);
        if (state.phase !== "reveal")
          throw new Error("Reveal the truth first.");
        if (state.round >= state.rounds) {
          state.phase = "results";
          break;
        }
        const available = facts
          .map((_, i) => i)
          .filter((i) => !state.used.includes(`bluff:${i}`));
        if (!available.length) throw new Error("No unused facts remain.");
        const index = available[Math.floor(ctx.random() * available.length)]!;
        state.round++;
        state.used.push(`bluff:${index}`);
        state.data = fresh(index);
        state.phase = "briefing";
        return state;
      }
      default:
        throw new Error("Unknown bluff action.");
    }
    state.data = d;
    return state;
  },
  project: (state, ctx) => {
    const d = schema.parse(state.data),
      revealed = ["reveal", "results"].includes(state.phase),
      self = ctx.actor?.id;
    return {
      ...state,
      data: {
        question: facts[d.index]!.q,
        stage: d.stage,
        submitted: !!(
          self && (d.stage === "write" ? d.bluffs[self] : d.votes[self])
        ),
        count: Object.keys(d.stage === "write" ? d.bluffs : d.votes).length,
        knewTruth: !!self && d.knowers.includes(self),
        options: d.options.map((o) => ({
          id: o.id,
          answer: o.answer,
          own: !!self && o.owners.includes(self),
          ...(revealed
            ? {
                truth: o.truth,
                authors: o.owners.map(
                  (id) =>
                    ctx.players.find((p) => p.id === id)?.name ??
                    "Departed player",
                ),
                votes: Object.values(d.votes).filter((v) => v === o.id).length,
              }
            : {}),
        })),
        ...(revealed
          ? { answer: facts[d.index]!.a, source: facts[d.index]!.source }
          : {}),
      },
    };
  },
};
