import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./use-room";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("bounded room requests", () => {
  it("times out a hung room request so the create button can recover", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url, options: RequestInit) =>
          new Promise((_resolve, reject) => {
            options.signal!.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
          }),
      ),
    );
    const request = api("/api/rooms", {}),
      rejected = expect(request).rejects.toThrow("room request is saved");
    await vi.advanceTimersByTimeAsync(20000);
    await rejected;
  });
  it("surfaces a non-JSON service response as a retryable error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>starting</html>", { status: 503 })),
    );
    await expect(api("/api/rooms", {})).rejects.toThrow(
      "unexpected response (503)",
    );
  });
});
