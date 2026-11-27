// Server-only: never import the portrait bank into a client module.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

export const categories = [
  {
    id: "hollywood",
    name: "Hollywood icons",
    description: "Blockbusters, red carpets, instantly familiar faces.",
  },
  {
    id: "music",
    name: "Music superstars",
    description: "The voices behind your whole-room singalongs.",
  },
  {
    id: "sports",
    name: "Sports legends",
    description: "Champions from the court, track, pitch and beyond.",
  },
  {
    id: "general",
    name: "General · pop culture & public figures",
    description: "Every category, plus TV personalities and public figures.",
  },
] as const;

export const categoryIdSchema = z.enum([
  "hollywood",
  "music",
  "sports",
  "general",
]);

const portraitSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{16}$/),
  name: z.string().min(1),
  categoryId: categoryIdSchema,
  file: z.string().regex(/^[a-f0-9]{16}\.jpg$/),
  credit: z.string().min(1),
  author: z.string().min(1),
  license: z
    .string()
    .regex(/^(Public domain|CC0.*|CC BY(?:-SA)? [1-4]\.0(?: [a-z]{2})?)$/),
  licenseUrl: z.string(),
  source: z.url(),
  originalUrl: z.url(),
  title: z.string().min(1),
  wikidata: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  changes: z.string().min(1),
});

export const celebrityDirectory = resolve("assets", "celebrities");
export const celebrities = z
  .array(portraitSchema)
  .min(32)
  .parse(
    JSON.parse(
      readFileSync(resolve(celebrityDirectory, "manifest.json"), "utf8"),
    ) as unknown,
  );

export const celebrityCredits: {
  id: string;
  credit: string;
  source: string;
}[] = celebrities.map(({ id, credit, source }) => ({ id, credit, source }));

export function celebrityById(id: string) {
  return celebrities.find((person) => person.id === id);
}

export function celebritiesInCategory(
  categoryId: z.infer<typeof categoryIdSchema>,
) {
  return categoryId === "general"
    ? celebrities
    : celebrities.filter((person) => person.categoryId === categoryId);
}
