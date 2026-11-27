import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { Data, Role, RoomView } from "../shared/types";
export const credentialKey = (role: Role, code: string) =>
  `playroom:${role}:${code}`;
function requestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(
      url,
      body === undefined
        ? { signal: controller.signal }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: controller.signal,
          },
    );
    const raw = await response.text();
    let value: unknown;
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      throw new Error(
        `The server returned an unexpected response (${response.status}). Please retry.`,
      );
    }
    if (!response.ok)
      throw new Error(
        value && typeof value === "object" && "error" in value
          ? String(value.error)
          : `Request failed (${response.status}).`,
      );
    return value as T;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error(
        "The server took too long to respond. Please retry; your room request is saved.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
export function useRoom(code: string, role: Role, token: string) {
  const [room, setRoom] = useState<RoomView | null>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState("");
  const socket = useRef<Socket | null>(null);
  const currentRoom = useRef<RoomView | null>(null);
  useEffect(() => {
    const connection = io({ auth: { code, role, token }, reconnection: true });
    socket.current = connection;
    connection.on("connect", () => {
      setConnected(true);
      setError("");
    });
    connection.on("disconnect", () => setConnected(false));
    connection.on("connect_error", (e: Error) => {
      setConnected(false);
      setError(e.message);
    });
    connection.on("room-error", (message: string) => setError(message));
    connection.on("state", (value: RoomView) => {
      currentRoom.current = value;
      setRoom(value);
    });
    return () => {
      connection.disconnect();
      socket.current = null;
    };
  }, [code, role, token]);
  const send = useCallback((type: string, data?: Data) => {
    if (!socket.current?.connected) {
      setError(
        "You are disconnected. Your roster entry is safe; wait for reconnection.",
      );
      return;
    }
    setError("");
    void socket.current
      .timeout(20000)
      .emitWithAck("command", {
        requestId: requestId(),
        type,
        data,
        gameId: currentRoom.current?.game?.id,
        instanceId: currentRoom.current?.game?.instanceId,
        round: currentRoom.current?.game?.round,
        ...(typeof currentRoom.current?.game?.data.stage === "string" ||
        typeof currentRoom.current?.game?.data.stage === "number"
          ? { stage: currentRoom.current.game.data.stage }
          : {}),
      })
      .then((result: unknown) => {
        if (
          !result ||
          typeof result !== "object" ||
          !("ok" in result) ||
          !result.ok
        )
          setError(
            result && typeof result === "object" && "error" in result
              ? String(result.error)
              : "The action could not be completed.",
          );
      })
      .catch((e: unknown) => {
        setError(
          e instanceof Error
            ? `No acknowledgement: ${e.message}. Reconnecting will restore the committed state.`
            : "No acknowledgement received.",
        );
      });
  }, []);
  const clearError = useCallback(() => setError(""), []);
  return { room, connected, error, send, clearError };
}
