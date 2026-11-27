import { readFileSync, readdirSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { FEUD_FIXED_NARRATION } from "./narration";
import { PACKAGED_FEUD_QUESTIONS } from "./packaged";

const root = resolve("public", "audio", "feud");
interface Asset {
  file: string;
  seconds: number;
  sampleRate: number;
  channels: number;
  bits: number;
}
const manifest = JSON.parse(
  readFileSync(join(root, "manifest.json"), "utf8"),
) as {
  original: boolean;
  questionCount: number;
  questionFingerprints: string[];
  files: Asset[];
};

function chunks(buffer: Buffer) {
  const result = new Map<string, Buffer>();
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const length = buffer.readUInt32LE(offset + 4);
    result.set(
      buffer.toString("ascii", offset, offset + 4),
      buffer.subarray(offset + 8, offset + 8 + length),
    );
    offset += 8 + length + (length % 2);
  }
  return result;
}

describe("bundled original Feud media", () => {
  it("ships every allowlisted score/effect and an opaque recording for all twelve questions", () => {
    const expected = [
      "show.wav",
      ...["correct", "strike", "flip", "steal", "win"].map(
        (name) => `effects/${name}.wav`,
      ),
      ...Object.keys(FEUD_FIXED_NARRATION).map((cue) => `narration/${cue}.wav`),
      ...PACKAGED_FEUD_QUESTIONS.map((id) => `narration/q-${id}.wav`),
    ];
    expect(manifest.original).toBe(true);
    expect(manifest.questionCount).toBe(12);
    expect(manifest.questionFingerprints).toEqual(PACKAGED_FEUD_QUESTIONS);
    expect(manifest.files.map((asset) => asset.file).sort()).toEqual(
      expected.sort(),
    );
    expect(
      readdirSync(join(root, "narration")).filter((file) =>
        file.startsWith("q-"),
      ),
    ).toHaveLength(12);
    for (const asset of manifest.files) {
      expect(asset.file).toMatch(
        /^(show|effects\/(correct|strike|flip|steal|win)|narration\/(intro|correct|strike|steal|reveal|results|q-[a-f0-9]{16}))\.wav$/,
      );
      expect(resolve(root, asset.file).startsWith(root + sep)).toBe(true);
    }
  });
  it("contains real non-silent, bounded 16-bit PCM, not empty or disguised files", () => {
    for (const asset of manifest.files) {
      const bytes = readFileSync(resolve(root, asset.file));
      expect(bytes.toString("ascii", 0, 4), asset.file).toBe("RIFF");
      expect(bytes.toString("ascii", 8, 12), asset.file).toBe("WAVE");
      const parts = chunks(bytes);
      const format = parts.get("fmt ")!;
      const data = parts.get("data")!;
      expect(format.readUInt16LE(0), asset.file).toBe(1);
      expect(format.readUInt16LE(2), asset.file).toBe(1);
      expect(format.readUInt32LE(4), asset.file).toBe(22050);
      expect(format.readUInt16LE(14), asset.file).toBe(16);
      expect(data.length, asset.file).toBeGreaterThan(1000);
      expect(data.length / 2 / asset.sampleRate, asset.file).toBeCloseTo(
        asset.seconds,
        3,
      );
      let peak = 0;
      for (let index = 0; index < data.length; index += 2)
        peak = Math.max(peak, Math.abs(data.readInt16LE(index)));
      expect(peak, asset.file).toBeGreaterThan(500);
      expect(peak, asset.file).toBeLessThan(32767);
    }
  });
});
