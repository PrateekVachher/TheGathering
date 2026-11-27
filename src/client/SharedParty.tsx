import { useEffect, useState, type ReactNode } from "react";
import type { Role } from "../shared/types";
import { SHARED_PARTY_CODE, type PartyBootstrap } from "../shared/party";
import { api, credentialKey } from "./use-room";

interface Props {
  brand: ReactNode;
  room: (role: Role, token: string) => ReactNode;
  join: () => ReactNode;
  mode?: string;
}
function initialAccess() {
  const params = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  const imported = fragment.get("manage") ?? fragment.get("host") ?? "";
  try {
    return {
      host:
        localStorage.getItem(credentialKey("host", SHARED_PARTY_CODE)) ?? "",
      player:
        localStorage.getItem(credentialKey("player", SHARED_PARTY_CODE)) ?? "",
      mode: params.get("as") ?? "",
      imported,
      error: "",
    };
  } catch {
    return {
      host: "",
      player: "",
      mode: params.get("as") ?? "",
      imported,
      error:
        "This browser cannot remember device access. Keep your private recovery key if you unlock host controls.",
    };
  }
}
async function recoverHost(key: string) {
  const response = await fetch("/api/party/host", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20000),
  });
  const value = (await response.json()) as {
    code?: string;
    token?: string;
    error?: string;
  };
  if (!response.ok || !value.token)
    throw new Error(
      value.error ??
        "Host access could not be recovered. Retry your private key.",
    );
  return value.token;
}
export default function SharedParty({ brand, room, join, mode }: Props) {
  const [access] = useState(initialAccess);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [hostToken, setHostToken] = useState(access.host);
  const [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const [warning, setWarning] = useState(access.error);
  useEffect(() => {
    let active = true;
    void api<PartyBootstrap>("/api/party")
      .then(async () => {
        if (access.imported) {
          const token = await recoverHost(access.imported);
          if (!active) return;
          try {
            localStorage.setItem(
              credentialKey("host", SHARED_PARTY_CODE),
              token,
            );
          } catch {
            setWarning(
              "Host controls are unlocked for this visit, but this browser cannot save them. Keep your recovery link.",
            );
          }
          setHostToken(token);
        }
        if (active) {
          setReady(true);
          setError("");
        }
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "The shared gathering could not connect.",
          );
      });
    if (access.imported) history.replaceState(null, "", "/?as=host");
    return () => {
      active = false;
    };
  }, [access, attempt]);
  async function unlock() {
    setBusy(true);
    setError("");
    try {
      const token = await recoverHost(draft.trim());
      try {
        localStorage.setItem(credentialKey("host", SHARED_PARTY_CODE), token);
      } catch {
        setWarning(
          "Host controls are unlocked for this visit, but this browser cannot save them. Keep your recovery key.",
        );
      }
      setHostToken(token);
      setReady(true);
      history.replaceState(null, "", "/");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Host controls could not unlock.",
      );
    } finally {
      setBusy(false);
    }
  }
  const activeMode = mode || access.mode;
  const hostMode = activeMode === "host" || !!access.imported;
  if (!ready && !error)
    return (
      <div className="loading-page">
        {brand}
        <div className="loading-ring" />
        <h2>Opening the gathering...</h2>
        <p>One shared party. Right where you left it.</p>
      </div>
    );
  if (error && !ready && !hostMode)
    return (
      <div className="loading-page">
        {brand}
        <h2>The gathering could not connect.</h2>
        <p role="alert">{error}</p>
        <button
          className="button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Retry connection
        </button>
      </div>
    );
  if ((hostMode && !hostToken) || (error && !ready))
    return (
      <div className="join-page">
        {brand}
        <div className="join-card">
          <p className="eyebrow">THE GATHERING · HOST ACCESS</p>
          <h1>{hostMode ? "Welcome back, host." : "Let's reconnect."}</h1>
          <p>
            Everyone shares the same permanent party. Host controls stay
            private. Use your saved host recovery key or the private app
            management key.
          </p>
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void unlock();
            }}
          >
            <label>
              Private host recovery key
              <input
                type="password"
                autoComplete="off"
                maxLength={200}
                required
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </label>
            <button
              className="button primary large"
              disabled={busy || !draft.trim()}
            >
              {busy ? "Unlocking..." : "Unlock host controls"}
            </button>
          </form>
          {!hostMode && (
            <button
              className="button"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Retry connection
            </button>
          )}
          <a className="text-link" href="/">
            Watch the shared party
          </a>
        </div>
      </div>
    );
  const tv = activeMode === "watch";
  const content = tv
    ? room("display", "")
    : activeMode === "join"
      ? access.player
        ? room("player", access.player)
        : join()
      : hostToken
        ? room("host", hostToken)
        : access.player
          ? room("player", access.player)
          : room("display", "");
  return (
    <>
      {warning && (
        <div className="notice" role="status">
          {warning}
        </div>
      )}
      {content}
    </>
  );
}
export function DevelopmentOnly({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void api<PartyBootstrap>("/api/party")
      .then((value) => {
        if (active) setAllowed(value.development);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error ? failure.message : "Could not connect.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  if (error)
    return (
      <div className="error-box" role="alert">
        {error}
        <a href="/">Open the shared party</a>
      </div>
    );
  if (allowed === null)
    return <div className="loading-page">Opening the gathering...</div>;
  return allowed ? children : fallback;
}
