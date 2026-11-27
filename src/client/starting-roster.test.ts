import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmedGuests,
  readStartingRoster,
  saveStartingRoster,
  startingRosterKey,
  validateRoster,
} from "./starting-roster";
afterEach(() => vi.unstubAllGlobals());
describe("saved starting roster", () => {
  it("adds Nick once to an existing saved copy of the original guest list", () => {
    const original = confirmedGuests.slice(0, -1).reverse();
    const values = new Map([[startingRosterKey, JSON.stringify(original)]]);
    const setItem = vi.fn((key: string, value: string) => {
      values.set(key, value);
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem,
    });
    expect(readStartingRoster()).toEqual({
      names: [...original, "Nick"],
      error: "",
    });
    expect(JSON.parse(values.get(startingRosterKey)!)).toEqual([
      ...original,
      "Nick",
    ]);
    expect(readStartingRoster().names).toEqual([...original, "Nick"]);
    expect(
      setItem.mock.calls.filter(([key]) => key === startingRosterKey),
    ).toHaveLength(1);
    saveStartingRoster(original);
    expect(readStartingRoster().names).toEqual(original);
  });
  it("preserves a separately customized starting roster", () => {
    const setItem = vi.fn();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) =>
        key === startingRosterKey ? JSON.stringify(["Sunny", "Amanda"]) : null,
      setItem,
    });
    expect(readStartingRoster()).toEqual({
      names: ["Sunny", "Amanda"],
      error: "",
    });
    expect(setItem).not.toHaveBeenCalled();
  });
  it("trims blank lines and keeps the selected order", () => {
    expect(validateRoster([" Alex ", "", "Sam"])).toEqual(["Alex", "Sam"]);
  });
  it("rejects duplicate or oversized rosters instead of silently dropping people", () => {
    expect(() => validateRoster(["Alex", "alex"])).toThrow("distinct");
    expect(() =>
      validateRoster(Array.from({ length: 13 }, (_, i) => `Player ${i}`)),
    ).toThrow("12");
    expect(() => validateRoster(["x".repeat(29)])).toThrow("28");
  });
});
