import { z } from "zod";
import { api } from "./use-room";
const pendingKey = "gathering:pending-room";
const schema = z.object({
  hostToken: z.string().min(32),
  names: z.array(z.string()),
  demo: z.boolean(),
  started: z.number(),
});
export async function createRoom(names: string[], demo = false) {
  let pending: z.infer<typeof schema> | undefined;
  const saved = sessionStorage.getItem(pendingKey);
  if (saved) {
    let value: unknown;
    try {
      value = JSON.parse(saved) as unknown;
    } catch {
      sessionStorage.removeItem(pendingKey);
      throw new Error(
        "The saved room request was unreadable and has been cleared. Please retry.",
      );
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      sessionStorage.removeItem(pendingKey);
      throw new Error(
        "The saved room request was invalid and has been cleared. Please retry.",
      );
    }
    if (
      parsed.data.demo === demo &&
      Date.now() - parsed.data.started < 48 * 3600000
    )
      pending = parsed.data;
  }
  if (!pending) {
    pending = {
      hostToken: Array.from(
        crypto.getRandomValues(new Uint8Array(32)),
        (value) => value.toString(16).padStart(2, "0"),
      ).join(""),
      names,
      demo,
      started: Date.now(),
    };
    sessionStorage.setItem(pendingKey, JSON.stringify(pending));
  }
  const result = await api<{ code: string; token: string }>(
    "/api/rooms",
    pending,
  );
  return result;
}
export function completeRoomCreation() {
  sessionStorage.removeItem(pendingKey);
}
