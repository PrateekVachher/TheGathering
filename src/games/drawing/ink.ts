import { z } from "zod";

export const MAX_STROKES = 80;
export const MAX_POINTS = 100;
export const colors = [
  "#35243d",
  "#cc594d",
  "#357b78",
  "#7255a3",
  "#b88018",
] as const;
const coordinate = z
  .number()
  .min(0)
  .max(1)
  .transform((value) => Math.round(value * 1000) / 1000);
export const strokeSchema = z
  .object({
    id: z.string().min(1).max(64),
    color: z.enum(colors),
    width: z.number().int().min(1).max(12),
    points: z
      .array(z.object({ x: coordinate, y: coordinate }).strict())
      .min(1)
      .max(MAX_POINTS),
  })
  .strict();
export const strokesSchema = z.array(strokeSchema).max(MAX_STROKES);
export type Stroke = z.infer<typeof strokeSchema>;
export function readStrokes(value: unknown): Stroke[] {
  const parsed = strokesSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}
