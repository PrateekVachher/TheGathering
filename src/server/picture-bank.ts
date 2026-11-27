import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
const pictureSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{14}$/),
  answer: z.string(),
  aliases: z.array(z.string()),
  credit: z.string(),
  source: z.string().url(),
  license: z.string(),
  licenseUrl: z.string(),
  originalUrl: z.string(),
  title: z.string(),
  width: z.number(),
  height: z.number(),
  crop: z.array(z.number()),
});
export const pictures = z
  .array(pictureSchema)
  .min(20)
  .parse(
    JSON.parse(
      readFileSync(resolve("assets", "picture-manifest.json"), "utf8"),
    ) as unknown,
  );
