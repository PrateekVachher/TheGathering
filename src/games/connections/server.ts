import { z } from "zod";
import { addScore, normalize, requireHost, shuffle } from "../../shared/types";
import type { Data, GameModule, GameState } from "../../shared/types";
import {
  base,
  lifecycle,
  phase,
  pick,
  teamFor,
  view,
} from "../trivia/server-core";
import { grids } from "./content";

const schema = z.object({
  itemId: z.string(),
  words: z.array(z.string()).length(16),
  submissions: z.record(z.string(), z.array(z.array(z.string()))),
  feedback: z.record(z.string(), z.string()),
  hints: z.number().int().min(0).max(4),
  awarded: z.record(z.string(), z.number()),
  scored: z.boolean(),
});
const same = (left: string[], right: string[]) =>
  left.length === right.length &&
  [...left].sort().join("\u0000") === [...right].sort().join("\u0000");
function gridFor(id: string) {
  const grid = grids.find((item) => item.id === id);
  if (!grid) throw new Error("This grid is unavailable.");
  return grid;
}

function score(state: GameState) {
  const data = schema.parse(state.data);
  const grid = gridFor(data.itemId);
  for (const team of ["0", "1"]) {
    const groups = data.submissions[team] ?? [];
    const points = grid.groups.filter((answer) =>
      groups.some((group) => same(group, answer.words)),
    ).length;
    addScore(state, `team:${team}`, points - (data.awarded[team] ?? 0));
    data.awarded[team] = points;
  }
  state.data.awarded = data.awarded;
  state.data.scored = true;
}

export const module: GameModule = {
  id: "connections",
  create(ctx, used) {
    const selected = pick("connections", grids, used, ctx);
    return base(
      "connections",
      {
        itemId: selected.item.id,
        words: shuffle(
          selected.item.groups.flatMap((group) => group.words),
          ctx.random,
        ),
        submissions: {},
        feedback: {},
        hints: 0,
        awarded: {},
        scored: false,
        exhausted: selected.exhausted,
      },
      selected.used,
    );
  },
  command(state, command, ctx) {
    const data = schema.parse(state.data);
    if (
      lifecycle(
        state,
        command,
        ctx,
        () => {
          const next = module.create(ctx, state.used);
          state.data = next.data;
          state.used = next.used;
        },
        () => {
          if (!data.scored) score(state);
        },
      )
    )
      return state;
    if (command.type === "hint") {
      requireHost(ctx);
      phase(state, ["playing"]);
      if (data.hints >= 4)
        throw new Error("All four hints are already on the table.");
      state.data.hints = data.hints + 1;
      return state;
    }
    if (command.type === "check" || command.type === "submit") {
      phase(state, ["playing"]);
      const team = String(teamFor(ctx, command.data));
      if (data.submissions[team])
        throw new Error("Your team already locked its groups.");
      const canonical = new Map(
        data.words.map((word) => [normalize(word), word]),
      );
      function parseGroup(value: unknown): string[] {
        const parsed = z.array(z.string().max(40)).length(4).safeParse(value);
        if (!parsed.success) throw new Error("Select exactly four words.");
        const words = parsed.data.map(
          (word) => canonical.get(normalize(word)) ?? "",
        );
        if (words.some((word) => !word) || new Set(words).size !== 4)
          throw new Error("Choose four different words from this grid.");
        return words;
      }
      if (command.type === "check") {
        const words = parseGroup(command.data?.words);
        const fits = gridFor(data.itemId).groups.some((group) =>
          same(group.words, words),
        );
        const oneAway = gridFor(data.itemId).groups.some(
          (group) =>
            words.filter((word) => group.words.includes(word)).length === 3,
        );
        data.feedback[team] = fits
          ? "Those four fit a connection. Add them to your arrangement."
          : oneAway
            ? "One away: three of those share a connection. Try another word."
            : "Not a full connection yet. You can try again.";
        state.data.feedback = data.feedback;
      } else {
        const groups = command.data?.groups;
        if (!Array.isArray(groups) || groups.length !== 4)
          throw new Error(
            "Arrange all sixteen words into four groups of four.",
          );
        const parsed = groups.map(parseGroup);
        if (new Set(parsed.flat()).size !== 16)
          throw new Error(
            "Use each word exactly once across your four groups.",
          );
        data.submissions[team] = parsed;
        state.data.submissions = data.submissions;
        if (data.submissions["0"] && data.submissions["1"])
          state.phase = "locked";
      }
      return state;
    }
    throw new Error("Unknown game action.");
  },
  project(state, ctx) {
    const data = schema.parse(state.data);
    const grid = gridFor(data.itemId);
    const visible: Data = {
      itemId: data.itemId,
      words: data.words,
      hints: grid.groups.slice(0, data.hints).map((group) => group.hint),
      submitted: [
        Boolean(data.submissions["0"]),
        Boolean(data.submissions["1"]),
      ],
      ownGroups: [],
      feedback: "",
      submissions: {},
      exhausted: state.data.exhausted ?? false,
    };
    if (ctx.role !== "display" && ctx.actor?.approved && !ctx.actor.pending) {
      visible.ownGroups = data.submissions[String(ctx.actor.team)] ?? [];
      visible.feedback = data.feedback[String(ctx.actor.team)] ?? "";
    }
    if (ctx.role === "host") visible.feedbackByTeam = data.feedback;
    if (
      (ctx.role === "host" && state.phase === "locked") ||
      state.phase === "reveal" ||
      state.phase === "results"
    )
      visible.submissions = data.submissions;
    if (state.phase === "reveal" || state.phase === "results") {
      visible.groups = grid.groups.map((group) => ({
        label: group.label,
        words: group.words,
      }));
      visible.awarded = data.awarded;
    }
    return view(state, visible);
  },
};
