import { DefaultAzureCredential } from "@azure/identity";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

export const narration = z
  .record(z.string(), z.string().max(800))
  .parse(
    JSON.parse(
      readFileSync(resolve("assets", "narration-script.json"), "utf8"),
    ) as unknown,
  );
export function escapeSsml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  };
  return value.replace(/[&<>"']/g, (char) => entities[char]!);
}
interface SpeechOptions {
  endpoint: string;
  resourceId: string;
  token: () => Promise<string>;
  fetcher?: typeof fetch;
}
type SpeechKind = "narration" | "word" | "feud";
type SpeechDelivery = "hushed" | "measured" | "bright";
export function speechMarkup(
  phrase: string,
  kind: SpeechKind,
  delivery: SpeechDelivery,
) {
  const content = escapeSsml(phrase);
  if (kind === "word")
    return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="en-US-JennyNeural"><prosody rate="0.85">${content}</prosody></voice></speak>`;
  const voice =
    kind === "feud"
      ? "en-US-Andrew:DragonHDOmniLatestNeural"
      : "en-us-ava:DragonHDOmniLatestNeural";
  const expression =
    kind === "feud"
      ? "excited"
      : { hushed: "secretive", measured: "curious", bright: "happy" }[delivery];
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="http://www.w3.org/2001/mstts" xml:lang="en-US"><voice name="${voice}" parameters="temperature=0.75;top_p=0.75;cfg_scale=1.3"><mstts:express-as style="${expression}">${content}</mstts:express-as></voice></speak>`;
}
export class SpeechService {
  private cache = new Map<string, Promise<Buffer>>();
  private options: SpeechOptions;
  constructor(options: SpeechOptions) {
    this.options = options;
  }
  static fromEnvironment() {
    const endpoint = process.env.AZURE_SPEECH_ENDPOINT,
      resourceId = process.env.AZURE_SPEECH_RESOURCE_ID;
    if (!endpoint || !resourceId) return null;
    const credentials = new DefaultAzureCredential();
    return new SpeechService({
      endpoint,
      resourceId,
      token: async () => {
        const token = await credentials.getToken(
          "https://cognitiveservices.azure.com/.default",
        );
        if (!token)
          throw new Error("Azure speech did not return an identity token.");
        return token.token;
      },
    });
  }
  async synthesize(
    phrase: string,
    style: "narration" | "word" | "feud" = "narration",
    delivery: "hushed" | "measured" | "bright" = "measured",
  ) {
    if (!phrase.trim() || phrase.length > 1000)
      throw new Error("Speech text is outside the permitted length.");
    const cacheKey = `${style}:${delivery}:${phrase}`;
    const previous = this.cache.get(cacheKey);
    if (previous) return previous;
    if (this.cache.size >= 128)
      this.cache.delete(this.cache.keys().next().value!);
    const request = this.request(phrase, style, delivery);
    this.cache.set(cacheKey, request);
    try {
      return await request;
    } catch (error) {
      this.cache.delete(cacheKey);
      throw error;
    }
  }
  private async request(
    phrase: string,
    style: "narration" | "word" | "feud",
    delivery: "hushed" | "measured" | "bright",
  ) {
    const { endpoint, resourceId, token, fetcher = fetch } = this.options;
    const body = speechMarkup(phrase, style, delivery);
    const response = await fetcher(
      new URL(
        "tts/cognitiveservices/v1",
        endpoint.endsWith("/") ? endpoint : `${endpoint}/`,
      ),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer aad#${resourceId}#${await token()}`,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm",
          "User-Agent": "ThanksgivingPlayroom",
        },
        body,
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok)
      throw new Error(
        `Azure speech returned ${response.status}. Check speech access and retry narration, or continue with the on-screen instructions.`,
      );
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 100)
      throw new Error("Azure speech returned an empty audio clip.");
    return buffer;
  }
}
