import { expect, it } from "vitest";
import { module } from "./server";
import { pictures } from "../../server/picture-bank";
import { act, display, host, quizContract } from "../trivia/test-kit";

quizContract(module);
it("uses the room-private image endpoint, retains pictureId for authorization, and reveals credits only afterward", () => {
  expect(pictures.length).toBeGreaterThanOrEqual(20);
  const state = module.create(host, []);
  expect(state.data.pictureId).toBe(state.data.itemId);
  const before = module.project(state, display);
  expect(before.data.imageUrl).toBe("/image?full=0");
  expect(before.data.pictureId).toBe(state.data.pictureId);
  expect(before.data.answer).toBeUndefined();
  expect(before.data.credit).toBeUndefined();
  expect(before.data.source).toBeUndefined();
  act(module, state, "begin");
  act(module, state, "reveal");
  const after = module.project(state, display);
  expect(after.data.imageUrl).toBe("/image?full=1");
  expect(after.data.credit).not.toBe("");
  expect(after.data.source).toMatch(/^https:/);
  act(module, state, "next");
  expect(state.data.pictureId).toBe(state.data.itemId);
});
