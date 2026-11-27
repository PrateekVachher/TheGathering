import { z } from "zod";

export const roleSchema = z.enum(["mafia", "detective", "doctor", "villager"]);
export type MafiaRole = z.infer<typeof roleSchema>;
export const stageSchema = z.enum([
  "night_mafia",
  "night_doctor",
  "night_detective",
  "dawn",
  "discussion",
  "day_vote",
  "day_result",
  "finished",
]);
export type MafiaStage = z.infer<typeof stageSchema>;
export const actionSchema = z.enum([
  "attack",
  "protect",
  "investigate",
  "vote",
]);
export type MafiaAction = z.infer<typeof actionSchema>;
export const factionSchema = z.enum(["village", "mafia"]);
export const narrationSchema = z.enum([
  "intro",
  "night",
  "mafia",
  "detective",
  "doctor",
  "dawn",
  "discussion",
  "vote",
  "day-result",
  "village-win",
  "mafia-win",
  "tie",
]);

const targetSchema = z.object({ id: z.string(), name: z.string() });
export const viewDataSchema = z.object({
  stage: stageSchema,
  narrationKey: narrationSchema,
  day: z.number(),
  announcement: z.string(),
  stageNote: z.string(),
  roster: z.array(
    targetSchema.extend({
      alive: z.boolean(),
      connected: z.boolean(),
      role: roleSchema.optional(),
    }),
  ),
  startingMafia: z.number(),
  submittedCount: z.number(),
  expectedCount: z.number(),
  missingCount: z.number(),
  canAdvance: z.boolean(),
  canClose: z.boolean(),
  factionWinner: factionSchema.nullable(),
  chronicle: z.array(z.object({ day: z.number(), text: z.string() })),
  ballot: z
    .object({
      day: z.number(),
      eligible: z.number(),
      submitted: z.number(),
      abstentions: z.number(),
      needed: z.number(),
      tally: z.array(z.object({ targetId: z.string(), votes: z.number() })),
    })
    .nullable(),
  own: z
    .object({
      id: z.string(),
      role: roleSchema,
      alive: z.boolean(),
      partners: z.array(targetSchema),
      action: actionSchema.nullable(),
      canAct: z.boolean(),
      submitted: z.boolean(),
      selection: z.string().nullable(),
      targets: z.array(targetSchema),
      lastProtectedId: z.string().nullable(),
      investigations: z.array(
        z.object({
          day: z.number(),
          targetId: z.string(),
          targetName: z.string(),
          isMafia: z.boolean(),
        }),
      ),
    })
    .optional(),
});
export type MafiaViewData = z.infer<typeof viewDataSchema>;

export const roleDetails: Record<
  MafiaRole,
  { name: string; symbol: string; description: string; objective: string }
> = {
  mafia: {
    name: "Mafia",
    symbol: "♠",
    description:
      "A familiar face. A secret allegiance. Blend into the village by day and choose a victim with your partners at night.",
    objective: "Win when living Mafia equal or outnumber everyone else.",
  },
  detective: {
    name: "Detective",
    symbol: "✦",
    description:
      "Look beyond appearances. Each night, investigate one other living guest to learn whether they belong to the Mafia.",
    objective: "Help the village eliminate every member of the Mafia.",
  },
  doctor: {
    name: "Doctor",
    symbol: "✚",
    description:
      "Be someone’s second chance. Protect one living guest each night, including yourself, but never the same guest on consecutive nights.",
    objective: "Help the village eliminate every member of the Mafia.",
  },
  villager: {
    name: "Villager",
    symbol: "◇",
    description:
      "Your instincts are your greatest weapon. Listen carefully, question the stories, and make your village vote count.",
    objective: "Help the village eliminate every member of the Mafia.",
  },
};

export const stageTitles: Record<MafiaStage, string> = {
  night_mafia: "The manor keeps its secrets.",
  night_doctor: "A light in the darkness.",
  night_detective: "Look a little closer.",
  dawn: "What did the night leave behind?",
  discussion: "Everyone has a story.",
  day_vote: "Trust is a choice.",
  day_result: "The village has spoken.",
  finished: "Every secret comes to light.",
};
