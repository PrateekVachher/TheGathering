import { describe, expect, it } from "vitest";
import { SpeechService, escapeSsml, narration, speechMarkup } from "./speech";
describe("Azure narration", () => {
  it("uses expressive HD storytellers without unsupported pitch manipulation", () => {
    const measured = speechMarkup("A warm welcome.", "narration", "measured");
    expect(measured).toContain("ava:DragonHDOmniLatestNeural");
    expect(measured).toContain('mstts:express-as style="curious"');
    expect(speechMarkup("Keep it secret.", "narration", "hushed")).toContain(
      'style="secretive"',
    );
    expect(speechMarkup("Well played!", "narration", "bright")).toContain(
      'style="happy"',
    );
    const host = speechMarkup("Here is your question!", "feud", "bright");
    expect(host).toContain("Andrew:DragonHDOmniLatestNeural");
    expect(host).toContain('style="excited"');
    expect(measured + host).not.toContain("<prosody");
    const word = speechMarkup("rhythm", "word", "measured");
    expect(word).toContain("en-US-JennyNeural");
    expect(word).toContain('rate="0.85"');
  });
  it("escapes SSML and uses Entra credentials server-side with cached synthesis", async () => {
    let requests = 0;
    const fetcher: typeof fetch = async (input, init) => {
      requests++;
      expect(String(input)).toBe(
        "https://example.cognitiveservices.azure.com/tts/cognitiveservices/v1",
      );
      const headers = new Headers(init?.headers);
      expect(headers.get("X-Microsoft-OutputFormat")).toBe(
        "riff-24khz-16bit-mono-pcm",
      );
      expect(headers.get("Authorization")).toBe("Bearer aad#/resource#token");
      expect(String(init?.body)).toContain("A &amp; B &lt; C");
      return new Response(new Uint8Array(1000), { status: 200 });
    };
    const service = new SpeechService({
      endpoint: "https://example.cognitiveservices.azure.com/",
      resourceId: "/resource",
      token: async () => "token",
      fetcher,
    });
    await Promise.all([
      service.synthesize("A & B < C"),
      service.synthesize("A & B < C"),
    ]);
    expect(requests).toBe(1);
    expect(escapeSsml('"<&')).toBe("&quot;&lt;&amp;");
  });
  it("surfaces service errors instead of claiming silent success and allows retry", async () => {
    let attempts = 0;
    const service = new SpeechService({
      endpoint: "https://example.cognitiveservices.azure.com",
      resourceId: "/resource",
      token: async () => "token",
      fetcher: async () => {
        attempts++;
        return new Response(null, { status: 403 });
      },
    });
    await expect(service.synthesize("Night falls.")).rejects.toThrow("403");
    await expect(service.synthesize("Night falls.")).rejects.toThrow("403");
    expect(attempts).toBe(2);
  });
  it("has a bounded public script with no guest placeholders", () => {
    expect(Object.keys(narration)).toHaveLength(12);
    expect(JSON.stringify(narration)).not.toMatch(/\{player|\{name|\{role/i);
  });
});
