import { z } from "zod";
import { addScore, normalize, requireHost } from "../../shared/types";
import type { Data, GameModule, GameState } from "../../shared/types";
import {
  base,
  lifecycle,
  phase,
  pick,
  teamFor,
  view,
} from "../trivia/server-core";
import { rounds } from "./content";

const schema = z.object({
  itemId: z.string(),
  letter: z.string(),
  categories: z.array(z.string()),
  sheets: z.record(z.string(), z.array(z.string())),
  validity: z.record(z.string(), z.record(z.string(), z.boolean())),
  semanticDuplicates: z.record(z.string(), z.boolean()),
  awarded: z.record(z.string(), z.number()),
  scored: z.boolean(),
});
type SheetData = z.infer<typeof schema>;

export function evaluate(data: SheetData): Record<string, number[]> {
  const result: Record<string, number[]> = {};
  for (const team of ["0", "1"]) {
    const sheet = data.sheets[team] ?? data.categories.map(() => "");
    const normalized = sheet.map(normalize);
    const other = (data.sheets[team === "0" ? "1" : "0"] ?? []).map(normalize);
    result[team] = sheet.map((answer, index) => {
      const value = normalized[index] ?? "";
      const valid =
        value.startsWith(normalize(data.letter)) &&
        (data.validity[team]?.[String(index)] ?? true);
      const repeated = Boolean(
        value &&
        (value === other[index] ||
          normalized.filter((item) => item === value).length > 1),
      );
      return answer.trim() &&
        valid &&
        !repeated &&
        !data.semanticDuplicates[String(index)]
        ? 1
        : 0;
    });
  }
  return result;
}

function score(state: GameState) {
  const data = schema.parse(state.data);
  const points = evaluate(data);
  for (const team of ["0", "1"]) {
    const total = (points[team] ?? []).reduce((sum, value) => sum + value, 0);
    addScore(state, `team:${team}`, total - (data.awarded[team] ?? 0));
    data.awarded[team] = total;
  }
  state.data.awarded = data.awarded;
  state.data.points = points;
  state.data.scored = true;
}

export const module: GameModule = {
  id: "categories",
  create(ctx, used) {
    const selected = pick("categories", rounds, used, ctx);
    return base(
      "categories",
      {
        itemId: selected.item.id,
        letter: selected.item.letter,
        categories: selected.item.categories,
        sheets: {},
        validity: {},
        semanticDuplicates: {},
        awarded: {},
        points: {},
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
    if (command.type === "submit") {
      phase(state, ["playing"]);
      const team = String(teamFor(ctx, command.data));
      if (data.sheets[team])
        throw new Error("Your team’s sheet is already locked.");
      const answers = z
        .array(z.string().max(80))
        .length(data.categories.length)
        .safeParse(command.data?.answers);
      if (!answers.success)
        throw new Error(
          `Send ${data.categories.length} answers, each at most 80 characters. Blanks are allowed.`,
        );
      data.sheets[team] = answers.data.map((answer) => answer.trim());
      state.data.sheets = data.sheets;
      if (data.sheets["0"] && data.sheets["1"]) state.phase = "locked";
      return state;
    }
    if (command.type === "judge" || command.type === "duplicate") {
      requireHost(ctx);
      phase(state, ["locked", "reveal"]);
      const index = command.data?.index;
      if (
        typeof index !== "number" ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= data.categories.length
      )
        throw new Error("Choose a category on this sheet.");
      if (command.type === "judge") {
        const team = String(teamFor(ctx, command.data));
        if (!data.sheets[team])
          throw new Error("That team has no sheet to judge.");
        if (typeof command.data?.valid !== "boolean")
          throw new Error("Choose valid or invalid.");
        data.validity[team] = {
          ...data.validity[team],
          [String(index)]: command.data.valid,
        };
        state.data.validity = data.validity;
      } else {
        if (typeof command.data?.duplicate !== "boolean")
          throw new Error("Choose whether these answers mean the same thing.");
        if (
          command.data.duplicate &&
          (!data.sheets["0"]?.[index]?.trim() ||
            !data.sheets["1"]?.[index]?.trim())
        )
          throw new Error(
            "Both teams need an answer in that category to mark a semantic duplicate.",
          );
        data.semanticDuplicates[String(index)] = command.data.duplicate;
        state.data.semanticDuplicates = data.semanticDuplicates;
      }
      if (state.phase === "reveal") score(state);
      return state;
    }
    throw new Error("Unknown game action.");
  },
  project(state, ctx) {
    const data = schema.parse(state.data);
    const visible: Data = {
      itemId: data.itemId,
      letter: data.letter,
      categories: data.categories,
      submitted: [Boolean(data.sheets["0"]), Boolean(data.sheets["1"])],
      ownSheet: [],
      sheets: {},
      validity: {},
      semanticDuplicates: {},
      points: {},
      exhausted: state.data.exhausted ?? false,
    };
    if (ctx.role !== "display" && ctx.actor?.approved && !ctx.actor.pending)
      visible.ownSheet = data.sheets[String(ctx.actor.team)] ?? [];
    if (
      (ctx.role === "host" && state.phase === "locked") ||
      state.phase === "reveal" ||
      state.phase === "results"
    ) {
      visible.sheets = data.sheets;
      visible.validity = data.validity;
      visible.semanticDuplicates = data.semanticDuplicates;
    }
    if (state.phase === "reveal" || state.phase === "results")
      visible.points = state.data.points ?? {};
    return view(state, visible);
  },
};
