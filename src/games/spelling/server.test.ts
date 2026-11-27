import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { module } from "./server";
import { words } from "./content";
import { act, host, player, quizContract } from "../trivia/test-kit";

quizContract(module);
it("packages opaque, nonempty WAV pronunciations and keeps answer text out of audio filenames and examples", () => {
  expect(words.length).toBeGreaterThanOrEqual(48);
  expect(new Set(words.map((word) => word.id)).size).toBe(words.length);
  for (const word of words) {
    expect(word.id).toMatch(/^[a-f0-9]{20}$/);
    const file = resolve("assets", "spelling", `${word.id}.wav`);
    expect(statSync(file).size).toBeGreaterThan(2048);
    const bytes = readFileSync(file);
    expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
    expect(bytes.toString("ascii", 8, 12)).toBe("WAVE");
    let pcm: Buffer | null = null;
    let byteRate = 0;
    let bits = 0;
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const length = bytes.readUInt32LE(offset + 4);
      const start = offset + 8;
      expect(start + length).toBeLessThanOrEqual(bytes.length);
      if (bytes.toString("ascii", offset, offset + 4) === "fmt ") {
        expect(bytes.readUInt16LE(start)).toBe(1);
        byteRate = bytes.readUInt32LE(start + 8);
        bits = bytes.readUInt16LE(start + 14);
      }
      if (bytes.toString("ascii", offset, offset + 4) === "data")
        pcm = bytes.subarray(start, start + length);
      offset = start + length + (length % 2);
    }
    if (!pcm) throw new Error(`Missing pronunciation samples for ${word.id}`);
    expect(bits).toBe(16);
    expect(pcm.length / byteRate).toBeGreaterThan(0.2);
    expect(pcm.length / byteRate).toBeLessThan(5);
    let peak = 0;
    for (let offset = 0; offset + 2 <= pcm.length; offset += 2)
      peak = Math.max(peak, Math.abs(pcm.readInt16LE(offset)));
    expect(peak).toBeGreaterThan(100);
    expect(word.publicData?.audioUrl).toBe(`/audio/spelling/${word.id}.wav`);
    expect(String(word.publicData?.example).toLowerCase()).not.toContain(
      word.answer.toLowerCase(),
    );
  }
});
it("allows host-only spoken judging without ever sending the spelling as fallback", () => {
  const state = module.create(host, []);
  act(module, state, "begin");
  expect(() =>
    act(module, state, "spoken", { team: 0, correct: true }, player(0)),
  ).toThrow(/host/);
  act(module, state, "spoken", { team: 0, correct: true });
  expect(module.project(state, host).data.answer).toBeUndefined();
  expect(module.project(state, host).data.audioUrl).toMatch(
    /^\/audio\/spelling\/[a-f0-9]+\.wav$/,
  );
  act(module, state, "timeout");
  act(module, state, "reveal");
  expect(state.scores["team:0"]).toBe(1);
  act(module, state, "reveal");
  expect(state.scores["team:0"]).toBe(1);
});
