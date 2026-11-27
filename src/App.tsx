import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Copy,
  ExternalLink,
  Heart,
  Monitor,
  Pause,
  Play,
  Plus,
  Shuffle,
  Smartphone,
  Sparkles,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { catalog, meta } from "./shared/catalog";
import type { Data, GameId, Role, RoomView } from "./shared/types";
import { GameArt } from "./client/GameArt";
import { gameViews } from "./client/game-views";
import { api, credentialKey, useRoom } from "./client/use-room";
import { ScoreList } from "./client/game-ui";
import { MafiaSoundscape } from "./client/MafiaSoundscape";
import { RoomTimer } from "./client/RoomTimer";
import FeudSoundscape from "./games/feud/audio/FeudSoundscape";
import DemoControls from "./games/mafia/demo/DemoControls";
import { PeopleSettings } from "./client/PeopleSettings";
import { MusicQuizlyCard } from "./client/MusicQuizlyCard";
import BuzzerSound from "./games/buzzer/Sound";
import CameraPage, { CameraLink } from "./client/Camera";
import SharedParty, { DevelopmentOnly } from "./client/SharedParty";
import { SHARED_PARTY_CODE } from "./shared/party";
import {
  readStartingRoster,
  saveStartingRoster,
  startingRosterKey,
} from "./client/starting-roster";
import { createRoom, completeRoomCreation } from "./client/create-room";
import { mafiaInstruction } from "./shared/mafia-instructions";
import "./App.css";

function Logo() {
  return (
    <a
      className="brand"
      href={location.pathname.startsWith("/dev") ? "/dev" : "/"}
    >
      <svg
        className="brand-emblem"
        width="36"
        height="36"
        viewBox="0 0 42 42"
        aria-hidden="true"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M21 2v38M2 21h38M7.5 7.5l27 27M7.5 34.5l27-27" />
        </g>
      </svg>
      <span>
        the gathering
        <span className="brand-sub">A LITTLE FRIENDLY COMPETITION</span>
      </span>
    </a>
  );
}
function Footer() {
  return (
    <footer>
      <span>Made for good company.</span>
      <span>{catalog.length} house games + MusicQuizly</span>
      <a href="/credits">Image credits</a>
    </footer>
  );
}
function QR({ url, size = 180 }: { url: string; size?: number }) {
  const [image, setImage] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 2,
      color: { dark: "#332238", light: "#fff8eb" },
    })
      .then(setImage)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "QR code unavailable"),
      );
  }, [url, size]);
  return image ? (
    <img
      className="qr"
      src={image}
      alt="Scan to join the room"
      width={size}
      height={size}
    />
  ) : (
    <p>{error || "Preparing join code…"}</p>
  );
}
function ErrorBox({
  message,
  onClose,
}: {
  message: string;
  onClose?: () => void;
}) {
  return (
    <div className="error-box" role="alert">
      <span>{message}</span>
      {onClose && (
        <button aria-label="Dismiss error" onClick={onClose}>
          <X size={18} />
        </button>
      )}
    </div>
  );
}
function Landing() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [code, setCode] = useState(""),
    [filter, setFilter] = useState("all"),
    [people, setPeople] = useState(readStartingRoster),
    [peopleOpen, setPeopleOpen] = useState(false);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === startingRosterKey) setPeople(readStartingRoster());
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  async function create(demo = false) {
    if (people.error && !demo) {
      setError("Open People to repair or reset the saved starting roster.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createRoom(people.names, demo);
      localStorage.setItem(credentialKey("host", result.code), result.token);
      completeRoomCreation();
      location.assign(`/dev/host/${result.code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create room.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="site-shell">
      <header className="masthead">
        <Logo />
        <nav className="landing-nav">
          <CameraLink />
          <button
            className="nav-join"
            aria-label="Manage starting roster"
            onClick={() => setPeopleOpen(true)}
          >
            <Users size={16} />
            <span className="people-nav-label">
              People · {people.names.length}
            </span>
          </button>
          <a className="nav-join" href="#join">
            <Smartphone size={16} /> Join a room <ArrowRight size={15} />
          </a>
        </nav>
      </header>
      {people.error && <ErrorBox message={people.error} />}
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="tiny-star">✦</span> GOOD PEOPLE. BIG LAUGHS.
              GREAT GAMES.
            </div>
            <h1>
              Bring your people.
              <br />
              Stay for <em>one more.</em>
            </h1>
            <p>
              A living room full of your favorite people.
              <br className="desktop-break" /> Pop culture, quick thinking, and
              a little friendly competition.
            </p>
            <div className="hero-actions">
              <button
                className="button primary large"
                onClick={() => void create()}
                disabled={busy}
              >
                {busy ? "Opening your room…" : "Start a gathering"}
                <ArrowRight size={18} />
              </button>
              <a className="text-link" href="#games">
                Explore the games <ArrowDown size={16} />
              </a>
            </div>
            <div className="hero-proof">
              <span>
                <Users size={15} /> 2–12 good people
              </span>
              <span>
                <Monitor size={15} /> One big screen
              </span>
              <span>
                <Smartphone size={15} /> Phones when you need them
              </span>
            </div>
            <button
              className="text-link demo-quick-link"
              disabled={busy}
              onClick={() => void create(true)}
            >
              <Sparkles size={15} /> Try a guided Mafia demo{" "}
              <ArrowRight size={14} />
            </button>
          </div>
          <div className="hero-collage" aria-hidden="true">
            <div className="collage-orbit" />
            <span className="collage-word">
              make a little
              <br />
              <em>room for fun.</em>
            </span>
            <div className="floating-art art-one">
              <GameArt id="feud" accent="#dba85d" />
            </div>
            <div className="floating-art art-two">
              <GameArt id="drawing" accent="#d4b0ba" />
            </div>
            <div className="floating-art art-three">
              <GameArt id="connections" accent="#9bb5a0" />
            </div>
            <span className="collage-spark spark-one">✦</span>
            <span className="collage-spark spark-two">✧</span>
            <span className="collage-note">
              NO TALENT REQUIRED. JUST FRIENDS.
            </span>
          </div>
        </section>
        {error && <ErrorBox message={error} />}
        <section className="join-strip" id="join">
          <div>
            <span className="eyebrow">ALREADY A PARTY SOMEWHERE?</span>
            <h2>There’s a seat for you.</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === 5) location.assign(`/dev/join/${code}`);
            }}
          >
            <label className="sr-only" htmlFor="room-code">
              Room code
            </label>
            <input
              id="room-code"
              className="code-input"
              placeholder="ROOM CODE"
              value={code}
              minLength={5}
              maxLength={5}
              required
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ""))
              }
            />
            <button className="button">
              Join room <ChevronRight size={17} />
            </button>
          </form>
        </section>
        <section id="games" className="games-section">
          <div className="section-title">
            <div>
              <p className="eyebrow">THE EVENING’S MENU</p>
              <h2>
                A little something <em>for everyone.</em>
              </h2>
            </div>
            <span className="count-pill">
              {catalog.length} house games + MusicQuizly
            </span>
          </div>
          <div className="filter-row">
            {[
              ["all", "All games"],
              ["team", "Team spirit"],
              ["individual", "Phone favorites"],
              ["cooperative", "Better together"],
            ].map(([id, label]) => (
              <button
                className={filter === id ? "active" : ""}
                key={id}
                onClick={() => setFilter(id!)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="game-grid">
            {(filter === "all" || filter === "individual") && (
              <MusicQuizlyCard />
            )}
            {catalog
              .filter((g) => filter === "all" || g.kind === filter)
              .map((g, index) => (
                <article className="game-card" key={g.id}>
                  <div className="cover-wrap">
                    <GameArt id={g.id} accent={g.accent} />
                    <span className="cover-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="game-card-copy">
                    <div className="game-kind">
                      {g.kind === "team"
                        ? "A LITTLE TEAM SPIRIT"
                        : g.kind === "individual"
                          ? "EVERYONE’S IN"
                          : "BETTER TOGETHER"}
                    </div>
                    <h3>{g.name}</h3>
                    <p>{g.description}</p>
                    <div className="card-bottom">
                      <span>
                        {g.devices.includes("No phones") ? (
                          <Users size={13} />
                        ) : (
                          <Smartphone size={13} />
                        )}{" "}
                        {g.devices}
                      </span>
                      <button
                        aria-label={`Start a room to play ${g.name}`}
                        className="round-arrow"
                        disabled={busy}
                        onClick={() => void create()}
                      >
                        <ArrowRight size={18} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
          </div>
        </section>
        <section className="how-it-works">
          <p className="eyebrow">LESS SETUP. MORE PLAYING.</p>
          <h2>From couch to competition.</h2>
          <div>
            {[
              [
                <Monitor key="screen" size={28} />,
                "Make it a big-screen thing.",
                "Open the display on your TV. Keep the host controls on your laptop.",
              ],
              [
                <Users key="people" size={28} />,
                "Gather your people.",
                "Add names, shuffle into teams, or let friends scan in on their phones.",
              ],
              [
                <Heart key="heart" size={28} />,
                "Let the evening happen.",
                "Pick a game. Skip a round. Stay for another. There’s no wrong way to gather.",
              ],
            ].map(([icon, title, description], i) => (
              <article key={i}>
                <span className="how-icon">{icon}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      {peopleOpen && (
        <PeopleSettings
          names={people.names}
          onSave={(names) => setPeople({ names, error: "" })}
          onClose={() => setPeopleOpen(false)}
        />
      )}
      <Footer />
    </div>
  );
}
function Join({ code, role }: { code: string; role: Role }) {
  const [token, setToken] = useState(
    () => localStorage.getItem(credentialKey(role, code)) ?? "",
  );
  const [room, setRoom] = useState<RoomView | null>(null),
    [name, setName] = useState(""),
    [claim, setClaim] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token && role === "player")
      void api<RoomView>(`/api/rooms/${code}`)
        .then(setRoom)
        .catch((e: unknown) =>
          setError(e instanceof Error ? e.message : "Room unavailable."),
        );
  }, [code, role, token]);
  if (token || role === "display")
    return <RoomPage code={code} role={role} token={token} />;
  async function join() {
    setBusy(true);
    setError("");
    try {
      if (role === "host") {
        if (name.length < 20) throw new Error("Paste your host recovery key.");
        localStorage.setItem(credentialKey(role, code), name);
        setToken(name);
      } else {
        const result = await api<{ token: string; playerId: string }>(
          `/api/rooms/${code}/join`,
          {
            name: claim
              ? room?.players.find((p) => p.id === claim)?.name
              : name,
            playerId: claim || undefined,
          },
        );
        localStorage.setItem(credentialKey(role, code), result.token);
        setToken(result.token);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="join-page">
      <Logo />
      <div className="join-card">
        <div className="join-art">
          <GameArt id="gratitude" accent="#d9b1a0" />
        </div>
        <p className="eyebrow">
          {code === SHARED_PARTY_CODE ? "THE SHARED GATHERING" : `ROOM ${code}`}
        </p>
        <h1>
          {role === "host" ? "Welcome back, host." : "Your people are here."}
        </h1>
        <p>
          {role === "host"
            ? "Use your saved private host recovery key."
            : "Grab a seat. Pick your name or introduce yourself."}
        </p>
        {error && <ErrorBox message={error} />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          {role === "player" && !!room?.players.length && (
            <label>
              Already on the list?
              <select value={claim} onChange={(e) => setClaim(e.target.value)}>
                <option value="">I’m joining as someone new</option>
                {room.players
                  .filter((p) => !p.connected)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {!claim && (
            <label>
              {role === "host"
                ? "Host recovery key"
                : "What should we call you?"}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={role === "host" ? 100 : 28}
                placeholder={
                  role === "host"
                    ? "Your private recovery key"
                    : "Your first name"
                }
              />
            </label>
          )}
          <button
            className="button primary large"
            disabled={busy || (!claim && !name.trim())}
          >
            {busy
              ? "Finding your seat…"
              : role === "host"
                ? "Recover host session"
                : "I’m in"}
            <ArrowRight size={18} />
          </button>
        </form>
        <a className="text-link" href="/">
          Back to the lounge
        </a>
      </div>
    </div>
  );
}
function Roster({
  room,
  send,
}: {
  room: RoomView;
  send: (type: string, data?: Data) => void;
}) {
  const [name, setName] = useState(""),
    [showKey, setShowKey] = useState(false),
    [savedRoster, setSavedRoster] = useState(""),
    [saveRosterError, setSaveRosterError] = useState("");
  const host = room.role === "host",
    locked = room.game && room.game.phase !== "results";
  return (
    <section className="roster-section">
      <div className="section-title compact">
        <div>
          <p className="eyebrow">THE BEST INGREDIENT</p>
          <h2>
            Your people <small>{room.players.length}/12</small>
          </h2>
        </div>
        {host && (
          <button
            className="button"
            disabled={!!locked || room.players.length < 2}
            onClick={() => {
              if (
                !Object.keys(room.wins).some((id) => id.startsWith("team:")) ||
                confirm(
                  "Reshuffle teams? Current team-win standings restart; previous game results stay in history.",
                )
              )
                send("room.shuffle");
            }}
          >
            <Shuffle size={16} /> Randomize teams
          </button>
        )}
      </div>
      {!room.players.length ? (
        <div className="roster-empty">
          <Users size={28} />
          <h3>A good evening starts with good people.</h3>
          <p>Add names below. No phone needed for host-led games.</p>
        </div>
      ) : (
        <div className="team-columns">
          {room.teams.map((team, index) => (
            <div className={`team-column team-${index}`} key={team}>
              <div className="team-title">
                <span className="team-dot" />
                <h3>{team}</h3>
                <span>
                  {room.players.filter((p) => p.team === index).length}
                </span>
              </div>
              {room.players
                .filter((p) => p.team === index)
                .map((p) => (
                  <div className="player-row" key={p.id}>
                    <span className="avatar">{p.name[0]?.toUpperCase()}</span>
                    <div className="player-name">
                      <strong>
                        {p.name}
                        {room.selfId === p.id && <small> you</small>}
                      </strong>
                      <span>
                        {p.pending
                          ? "Joining next safe round"
                          : p.bot
                            ? "Simulated demo player"
                            : p.connected
                              ? "Phone connected"
                              : "Host-led · no phone"}
                      </span>
                    </div>
                    {p.connected ? (
                      <span className="connection-dot" />
                    ) : (
                      <span className="offline-dot" />
                    )}
                    {host && (
                      <div className="player-actions">
                        {!locked && (
                          <>
                            <button
                              title="Switch team"
                              aria-label={`Switch ${p.name} team`}
                              onClick={() =>
                                send("room.team", {
                                  playerId: p.id,
                                  team: index === 0 ? 1 : 0,
                                })
                              }
                            >
                              <Shuffle size={14} />
                            </button>
                            <button
                              title="Remove player"
                              aria-label={`Remove ${p.name}`}
                              onClick={() => {
                                if (
                                  confirm(
                                    `Remove ${p.name}? Team evening standings will reset.`,
                                  )
                                )
                                  send("room.remove", { playerId: p.id });
                              }}
                            >
                              <X size={15} />
                            </button>
                          </>
                        )}
                        {p.connected && (
                          <button
                            title="Release phone connection"
                            aria-label={`Release ${p.name} phone`}
                            onClick={() => {
                              if (
                                confirm(
                                  `Disconnect ${p.name}’s phone credential so they can reconnect with a new one?`,
                                )
                              )
                                send("room.release", { playerId: p.id });
                            }}
                          >
                            <Smartphone size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}
      {host && (
        <>
          <form
            className="add-player"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) {
                send("room.add", { name: name.trim() });
                setName("");
              }
            }}
          >
            <label className="sr-only" htmlFor="player-name">
              Player name
            </label>
            <input
              id="player-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={28}
              placeholder="Add a player’s name…"
            />
            <button
              className="button"
              disabled={!name.trim() || room.players.length >= 12}
            >
              <Plus size={16} /> Add player
            </button>
          </form>
          <div className="host-playing">
            <label>
              I’m playing as
              <select
                value={room.selfId ?? ""}
                disabled={!!locked}
                onChange={(e) =>
                  send("room.hostPlayer", { playerId: e.target.value || null })
                }
              >
                <option value="">Facilitator only</option>
                {room.players
                  .filter((p) => p.approved)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <button className="text-link" onClick={() => setShowKey(!showKey)}>
              {showKey ? "Hide recovery key" : "Save host recovery key"}
            </button>
            {!room.demo && room.code !== SHARED_PARTY_CODE && (
              <button
                className="text-link"
                onClick={() => {
                  try {
                    saveStartingRoster(
                      room.players
                        .filter((p) => p.approved && !p.bot)
                        .map((p) => p.name),
                    );
                    setSavedRoster("Saved on this browser for new gatherings.");
                    setSaveRosterError("");
                  } catch (cause) {
                    setSaveRosterError(
                      cause instanceof Error
                        ? cause.message
                        : "Could not save this roster.",
                    );
                  }
                }}
              >
                Save as starting roster
              </button>
            )}
          </div>
          {savedRoster && (
            <p className="roster-saved" role="status">
              {savedRoster}
            </p>
          )}
          {saveRosterError && <ErrorBox message={saveRosterError} />}
          {showKey && (
            <div className="recovery-key">
              <p>
                This private key restores your host access. Do not share it with
                players.
              </p>
              <code>
                {localStorage.getItem(credentialKey("host", room.code))}
              </code>
              <button
                className="button subtle"
                onClick={() =>
                  void navigator.clipboard.writeText(
                    localStorage.getItem(credentialKey("host", room.code)) ??
                      "",
                  )
                }
              >
                <Copy size={14} /> Copy key
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
function RoomPage({
  code,
  role,
  token,
}: {
  code: string;
  role: Role;
  token: string;
}) {
  const { room, connected, error, send, clearError } = useRoom(
    code,
    role,
    token,
  );
  const [chosen, setChosen] = useState<GameId | null>(null),
    [rounds, setRounds] = useState(3),
    [seconds, setSeconds] = useState(60),
    [filter, setFilter] = useState("all"),
    [sound, setSound] = useState(false),
    [audioError, setAudioError] = useState("");
  const game = room?.game;
  useEffect(() => {
    if (sound && game?.phase === "reveal") {
      const audio = new Audio("/audio/chime.wav");
      void audio
        .play()
        .catch((e: unknown) =>
          setAudioError(
            e instanceof Error
              ? `Sound could not play: ${e.message}`
              : "Sound could not play.",
          ),
        );
    }
  }, [game?.phase, sound]);
  useEffect(() => {
    if (!chosen) return;
    const previous = document.activeElement;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), select, a[href], input",
        ) ?? [],
      );
    focusable()[0]?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setChosen(null);
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusable(),
        first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [chosen]);
  if (!room)
    return (
      <div className="loading-page">
        <Logo />
        <div className="loading-ring" />
        <h2>
          {error ? "Couldn’t open the gathering." : "Opening the gathering..."}
        </h2>
        {error && (
          <>
            <ErrorBox message={error} />
            <button
              className="button"
              onClick={() => {
                localStorage.removeItem(credentialKey(role, code));
                location.reload();
              }}
            >
              Rejoin / recover access
            </button>
          </>
        )}
        <a href="/">Back to the lounge</a>
      </div>
    );
  const host = role === "host",
    shared = code === SHARED_PARTY_CODE,
    dev = location.pathname.startsWith("/dev"),
    joinUrl = shared
      ? `${location.origin}/?as=join`
      : `${location.origin}/dev/join/${code}`,
    selected = chosen ? meta(chosen) : null,
    Self = room.players.find((p) => p.id === room.selfId),
    Game = game ? gameViews[game.id] : null;
  return (
    <div
      className={`site-shell room-shell role-${role} ${shared ? "shared-party" : ""} ${game?.id === "mafia" ? "is-mafia" : ""}`}
    >
      <header className="masthead">
        <Logo />
        <div className="room-header-actions">
          <CameraLink />
          <span
            className={`connection-status ${connected ? "" : "disconnected"}`}
          >
            {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>{connected ? "All together" : "Reconnecting"}</span>
          </span>
          <span className="room-code-small">
            {shared ? (
              "OUR SHARED PARTY"
            ) : room.demo ? (
              "GUIDED DEMO"
            ) : (
              <>
                ROOM <strong>{code}</strong>
              </>
            )}
          </span>
          {shared && !host && (
            <>
              {role === "display" && (
                <a className="button subtle" href="/?as=join">
                  Join in
                </a>
              )}
              <a className="text-link" href="/?as=host">
                Host controls
              </a>
            </>
          )}
          {host && (
            <a
              className="button subtle"
              href={
                dev
                  ? `/dev/display/${code}`
                  : shared
                    ? "/tv"
                    : `/demo-display/${code}`
              }
              target="_blank"
              rel="noreferrer"
            >
              <Monitor size={15} /> Open TV <ExternalLink size={13} />
            </a>
          )}
        </div>
      </header>
      {(!connected || error || room.error) && (
        <ErrorBox
          message={
            error ||
            room.error ||
            "Connection lost. Your place is safe; reconnecting…"
          }
          onClose={error ? clearError : undefined}
        />
      )}
      {audioError && (
        <ErrorBox message={audioError} onClose={() => setAudioError("")} />
      )}
      {room.recovery && (
        <div className="notice">
          {room.recovery}
          {host && (
            <button
              className="button subtle"
              onClick={() => send("room.dismissRecovery")}
            >
              Got it
            </button>
          )}
        </div>
      )}
      {!game ? (
        <main className="lounge-main">
          <section className="room-welcome">
            <div>
              <p className="eyebrow">
                {role === "player"
                  ? `WELCOME TO THE ROOM${Self ? `, ${Self.name.toUpperCase()}` : ""}`
                  : shared
                    ? "THE GATHERING · ONE PARTY, ALL OF US"
                    : "THE GATHERING · YOUR PRIVATE LOUNGE"}
              </p>
              <h1>
                Good company.
                <br />
                <em>Great evening.</em>
              </h1>
              <p>
                {host
                  ? "Gather your people, mix up the teams, and pick your first game."
                  : "You’re in—no approval needed. The host will choose the next game."}
              </p>
              <div className="lounge-pills">
                <span>
                  <Users size={15} />
                  {room.players.length} people
                </span>
                <span>{catalog.length} house games + MusicQuizly</span>
                <span>No rush. No pressure.</span>
              </div>
            </div>
            <div className="room-join-card">
              <div>
                <p className="eyebrow">PULL UP A PHONE</p>
                <h3>Scan. Join. Play.</h3>
                <span className="big-room-code">
                  {shared ? "Everyone's invited." : code}
                </span>
                <p>
                  {location.host}
                  {shared ? "/?as=join" : "/dev/join"}
                </p>
                <button
                  className="text-link"
                  onClick={() => void navigator.clipboard.writeText(joinUrl)}
                >
                  <Copy size={13} /> Copy invite
                </button>
              </div>
              <QR url={joinUrl} size={160} />
            </div>
          </section>
          <Roster room={room} send={send} />
          {shared && (
            <p className="shared-party-note">
              This gathering is saved for everyone. Return to this app anytime;
              there is no room to create or code to remember.{" "}
              <a href="/demo" target="_blank" rel="noopener noreferrer">
                Try a private Mafia practice demo
              </a>
              .
            </p>
          )}
          <section className="games-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">WHAT ARE WE IN THE MOOD FOR?</p>
                <h2>
                  Pick your next <em>good time.</em>
                </h2>
              </div>
              <span className="count-pill">
                {host ? "HOST’S CHOICE" : "THE GAME MENU"}
              </span>
            </div>
            <div className="filter-row">
              {[
                ["all", "All games"],
                ["team", "Team spirit"],
                ["individual", "Phone favorites"],
                ["cooperative", "Better together"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  className={filter === id ? "active" : ""}
                  onClick={() => setFilter(id!)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="game-grid">
              {(filter === "all" || filter === "individual") && (
                <MusicQuizlyCard />
              )}
              {catalog
                .filter((g) => filter === "all" || g.kind === filter)
                .map((g) => (
                  <button
                    className="game-card playable"
                    key={g.id}
                    onClick={() => setChosen(g.id)}
                  >
                    <div className="cover-wrap">
                      <GameArt id={g.id} accent={g.accent} />
                    </div>
                    <div className="game-card-copy">
                      <div className="game-kind">{g.kind.toUpperCase()}</div>
                      <h3>{g.name}</h3>
                      <p>{g.tagline}</p>
                      <div className="card-bottom">
                        <span>
                          <Smartphone size={13} />
                          {g.devices}
                        </span>
                        <span className="round-arrow">
                          <ArrowRight size={18} />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </section>
          {Object.keys(room.wins).length > 0 && <Evening room={room} />}
          {!!room.history?.length && (
            <details className="game-history">
              <summary>
                Previous games · {room.history.length} shared memories
              </summary>
              {room.history.map((entry, index) => (
                <article key={index}>
                  <h3>{entry.name}</h3>
                  <p>
                    {Object.entries(entry.scores)
                      .map(
                        ([id, score]) =>
                          `${id === "team:0" ? entry.teams[0] : id === "team:1" ? entry.teams[1] : (entry.players.find((p) => p.id === id)?.name ?? id)}: ${score}`,
                      )
                      .join(" · ") || "A win for everyone."}
                  </p>
                </article>
              ))}
            </details>
          )}
        </main>
      ) : (
        <main className="active-game">
          <div className="game-topbar">
            <div>
              <p className="eyebrow">
                {game.id === "mafia"
                  ? `THE MANOR · DAY ${game.round}`
                  : `${meta(game.id).kind.toUpperCase()} · ROUND ${game.round} OF ${game.rounds}`}
              </p>
              <h1>{meta(game.id).name}</h1>
            </div>
            <div className="game-top-actions">
              <RoomTimer
                deadline={room.deadline}
                paused={room.paused}
                remaining={room.remaining}
              />
              {host && (
                <>
                  <button
                    className="icon-button"
                    disabled={game.phase !== "playing"}
                    title={room.paused ? "Resume round" : "Pause round"}
                    aria-label={room.paused ? "Resume round" : "Pause round"}
                    onClick={() => send("room.pause")}
                  >
                    {room.paused ? <Play size={18} /> : <Pause size={18} />}
                  </button>
                  <button
                    className={`icon-button ${sound ? "on" : ""}`}
                    aria-label="Toggle reveal sound"
                    onClick={() => setSound(!sound)}
                  >
                    <Volume2 size={18} />
                  </button>
                  <button
                    className="button subtle"
                    onClick={() => {
                      if (room.demo) {
                        location.assign("/");
                        return;
                      }
                      if (
                        game.phase === "results" ||
                        confirm(
                          "Leave this game? Completed game wins stay; unfinished game scores are not added to evening wins.",
                        )
                      )
                        send("room.leave");
                    }}
                  >
                    <ArrowLeft size={15} /> {room.demo ? "Exit demo" : "Lounge"}
                  </button>
                </>
              )}
            </div>
          </div>
          {room.demo && <DemoControls room={room} send={send} />}
          {game.id === "buzzer" && role !== "player" && (
            <BuzzerSound room={room} send={send} />
          )}
          {game.id === "feud" && role !== "player" && (
            <FeudSoundscape room={room} send={send} />
          )}
          {game.id === "mafia" && role !== "player" && (
            <MafiaSoundscape room={room} send={send} />
          )}
          {game.id === "mafia" && (
            <div className="mafia-role-call" role="status">
              {mafiaInstruction(
                typeof game.data.narrationKey === "string"
                  ? game.data.narrationKey
                  : "intro",
              )}
            </div>
          )}
          {game.phase === "briefing" && game.id === "mafia" && Game ? (
            <div className="briefing mafia-briefing">
              <Game room={room} send={send} />
            </div>
          ) : game.phase === "briefing" &&
            [
              "buzzer",
              "drawing",
              "telephone",
              "headsup",
              "feud",
              "clues",
              "charades",
            ].includes(game.id) &&
            Game ? (
            <div className="briefing game-specific-briefing">
              <div className="briefing-art">
                <GameArt id={game.id} accent={meta(game.id).accent} />
              </div>
              <Game room={room} send={send} />
            </div>
          ) : game.phase === "briefing" ? (
            <section className="briefing">
              <div className="briefing-art">
                <GameArt id={game.id} accent={meta(game.id).accent} />
              </div>
              <div>
                <p className="eyebrow">HERE’S THE IDEA</p>
                <h2>{meta(game.id).tagline}</h2>
                <ol className="rule-list">
                  {meta(game.id).rules.map((r, i) => (
                    <li key={r}>
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      {r}
                    </li>
                  ))}
                </ol>
                <p className="device-note">
                  <Smartphone size={16} />
                  {meta(game.id).devices}
                </p>
                {host ? (
                  <button
                    className="button primary large"
                    onClick={() => send("begin")}
                  >
                    Let’s play <Play size={16} />
                  </button>
                ) : (
                  <p className="muted">
                    The host will start when everyone is ready.
                  </p>
                )}
              </div>
            </section>
          ) : game.phase === "results" ? (
            <section className="results-scene">
              <span className="results-star">✦</span>
              <p className="eyebrow">A FINE ROUND OF FRIENDLY COMPETITION</p>
              <h2>
                {meta(game.id).kind === "cooperative"
                  ? "Better, together."
                  : "A little well-earned glory."}
              </h2>
              <ScoreList room={room} />
              <p>
                {meta(game.id).kind === "cooperative"
                  ? "Thanks for making room for each other."
                  : "Game wins have been added to the evening standings."}
              </p>
              {host && (
                <button
                  className="button primary large"
                  onClick={() => send("room.leave")}
                >
                  Back for another? <ArrowRight size={18} />
                </button>
              )}
            </section>
          ) : (
            Game && (
              <div
                className={`game-surface game-${game.id}`}
                key={`${game.id}-${game.round}`}
              >
                <Game room={room} send={send} />
              </div>
            )
          )}
          {room.paused && (
            <div className="pause-banner">
              <Pause size={18} />
              <strong>A little breather.</strong> The host will resume the
              round.
            </div>
          )}
          {host && !room.demo && (
            <details className="active-roster">
              <summary>Players &amp; phone connections</summary>
              <Roster room={room} send={send} />
            </details>
          )}
          <div className="game-bottom-bar">
            <span>
              {Self
                ? `${Self.name} · ${game.id === "mafia" ? "PRIVATE SCREEN" : room.teams[Self.team]}`
                : host
                  ? "Facilitator controls"
                  : "Shared room display"}
            </span>
            <span>
              {game.phase === "briefing"
                ? "GETTING READY"
                : game.phase === "playing"
                  ? "IN PLAY"
                  : game.phase.toUpperCase()}
            </span>
            <span>
              {room.demo
                ? `${room.players.filter((p) => p.bot).length} simulated players`
                : `${room.players.filter((p) => p.connected).length} phones connected`}
            </span>
          </div>
          {host &&
            game.phase !== "briefing" &&
            game.phase !== "results" &&
            Object.keys(game.scores).length > 0 && (
              <details className="score-corrections">
                <summary>Host score corrections</summary>
                {Object.entries(game.scores).map(([id, score]) => (
                  <div key={id}>
                    <span>
                      {id === "team:0"
                        ? room.teams[0]
                        : id === "team:1"
                          ? room.teams[1]
                          : (room.players.find((p) => p.id === id)?.name ?? id)}
                      : {score}
                    </span>
                    <button
                      className="button subtle"
                      onClick={() =>
                        send("room.adjust", { key: id, delta: -1 })
                      }
                    >
                      −1
                    </button>
                    <button
                      className="button subtle"
                      onClick={() => send("room.adjust", { key: id, delta: 1 })}
                    >
                      +1
                    </button>
                  </div>
                ))}
              </details>
            )}
        </main>
      )}
      {selected && (
        <div className="modal-backdrop" onClick={() => setChosen(null)}>
          <section
            className="game-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close game details"
              onClick={() => setChosen(null)}
            >
              <X />
            </button>
            <GameArt id={selected.id} accent={selected.accent} />
            <div className="modal-copy">
              <p className="eyebrow">
                {selected.kind.toUpperCase()} · {selected.devices}
              </p>
              <h2 id="modal-title">{selected.name}</h2>
              <p>{selected.description}</p>
              <ol className="rule-list">
                {selected.rules.map((r, i) => (
                  <li key={r}>
                    <span>{i + 1}</span>
                    {r}
                  </li>
                ))}
              </ol>
              {host ? (
                <>
                  <div className="settings-row">
                    {selected.id !== "mafia" && (
                      <label>
                        Rounds
                        <select
                          value={rounds}
                          onChange={(e) => setRounds(Number(e.target.value))}
                        >
                          {[1, 3, 5, 7, 10].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label>
                      Round timer
                      <select
                        value={seconds}
                        onChange={(e) => setSeconds(Number(e.target.value))}
                      >
                        <option value={0}>No timer</option>
                        {[30, 60, 90, 120, 180].map((n) => (
                          <option key={n} value={n}>
                            {n} seconds
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {selected.id === "mafia" && (
                    <p className="muted">
                      One complete Mafia game, until a faction wins. The app
                      moderates every night and day.
                    </p>
                  )}
                  <button
                    className="button primary large"
                    onClick={() => {
                      send("room.settings", {
                        seconds: ["gratitude", "puzzle", "telephone"].includes(
                          selected.id,
                        )
                          ? 0
                          : seconds,
                      });
                      send("room.start", {
                        gameId: selected.id,
                        rounds: [
                          "gratitude",
                          "puzzle",
                          "telephone",
                          "mafia",
                        ].includes(selected.id)
                          ? 1
                          : rounds,
                      });
                      setChosen(null);
                    }}
                  >
                    Gather round <ArrowRight size={18} />
                  </button>
                </>
              ) : (
                <p className="muted">Your host chooses the next game.</p>
              )}
            </div>
          </section>
        </div>
      )}
      <Footer />
    </div>
  );
}
function Evening({ room }: { room: RoomView }) {
  return (
    <section className="evening">
      <Sparkles size={26} />
      <div>
        <p className="eyebrow">THE EVENING SO FAR</p>
        <h2>A little friendly glory.</h2>
      </div>
      <div className="evening-scores">
        {Object.entries(room.wins).map(([id, score]) => (
          <span key={id}>
            <strong>{score}</strong>
            {id === "team:0"
              ? room.teams[0]
              : id === "team:1"
                ? room.teams[1]
                : (room.players.find((p) => p.id === id)?.name ?? id)}
            <small>game {score === 1 ? "win" : "wins"}</small>
          </span>
        ))}
      </div>
    </section>
  );
}
function Credits() {
  const [credits, setCredits] = useState<
      { id: string; credit: string; source: string }[]
    >([]),
    [error, setError] = useState("");
  useEffect(() => {
    void api<typeof credits>("/api/credits")
      .then(setCredits)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Credits unavailable"),
      );
  }, []);
  return (
    <div className="site-shell">
      <header className="masthead">
        <Logo />
      </header>
      <main className="credits">
        <p className="eyebrow">WITH THANKS</p>
        <h1>
          A little credit
          <br />
          <em>where it’s due.</em>
        </h1>
        <p>
          Our game illustrations and prompts are original. Object photos are
          adapted from these generous creators; originals are resized and
          cropped.
        </p>
        {error && <ErrorBox message={error} />}
        <div className="credits-list">
          {credits.map((c) => (
            <article key={c.id}>
              <p>{c.credit}</p>
              <a href={c.source} target="_blank" rel="noreferrer">
                Original photo &amp; license <ExternalLink size={13} />
              </a>
            </article>
          ))}
        </div>
        <a href="/" className="button">
          <ArrowLeft size={16} /> Back to the lounge
        </a>
      </main>
      <Footer />
    </div>
  );
}
function DevelopmentApp() {
  const parts = location.pathname.split("/").filter(Boolean).slice(1),
    role = parts[0],
    code = parts[1]?.toUpperCase();
  if (role === "credits") return <Credits />;
  if (role === "camera") return <CameraPage brand={<Logo />} />;
  if (
    code &&
    /^[A-Z2-9]{5}$/.test(code) &&
    ["host", "join", "display"].includes(role ?? "")
  )
    return (
      <Join
        code={code}
        role={role === "join" ? "player" : role === "host" ? "host" : "display"}
      />
    );
  return <Landing />;
}
function SharedRoot({ mode }: { mode?: string }) {
  return (
    <SharedParty
      brand={<Logo />}
      mode={mode}
      room={(role, token) => (
        <RoomPage code={SHARED_PARTY_CODE} role={role} token={token} />
      )}
      join={() => <Join code={SHARED_PARTY_CODE} role="player" />}
    />
  );
}
function PracticeDemo({
  code,
  display = false,
}: {
  code?: string;
  display?: boolean;
}) {
  const [valid, setValid] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!code) {
      void createRoom([], true)
        .then((result) => {
          if (!active) return;
          localStorage.setItem(
            credentialKey("host", result.code),
            result.token,
          );
          completeRoomCreation();
          location.replace(`/demo/${result.code}`);
        })
        .catch((failure: unknown) => {
          if (active)
            setError(
              failure instanceof Error
                ? failure.message
                : "The practice demo could not open.",
            );
        });
    } else {
      void api<RoomView>(`/api/rooms/${encodeURIComponent(code)}`)
        .then((value) => {
          if (!value.demo)
            throw new Error(
              "This is not a practice demo. Open the shared gathering instead.",
            );
          if (active) setValid(true);
        })
        .catch((failure: unknown) => {
          if (active)
            setError(
              failure instanceof Error
                ? failure.message
                : "The practice demo could not open.",
            );
        });
    }
    return () => {
      active = false;
    };
  }, [code]);
  if (error)
    return (
      <div className="loading-page">
        <Logo />
        <p role="alert">{error}</p>
        <a href="/">Back to the shared party</a>
      </div>
    );
  if (!valid || !code)
    return (
      <div className="loading-page">
        <Logo />
        <h2>Opening your private practice demo...</h2>
        <p>The real shared party stays unchanged.</p>
      </div>
    );
  return <Join code={code} role={display ? "display" : "host"} />;
}
export default function App() {
  const [section, code] = location.pathname.split("/").filter(Boolean);
  if (section === "camera") return <CameraPage brand={<Logo />} />;
  if (section === "credits") return <Credits />;
  if (section === "dev")
    return (
      <DevelopmentOnly fallback={<SharedRoot />}>
        <DevelopmentApp />
      </DevelopmentOnly>
    );
  if (section === "demo") return <PracticeDemo code={code?.toUpperCase()} />;
  if (section === "demo-display" && code)
    return <PracticeDemo code={code.toUpperCase()} display />;
  return (
    <SharedRoot
      mode={
        section === "tv" || section === "display"
          ? "watch"
          : section === "join"
            ? "join"
            : section === "host"
              ? "host"
              : undefined
      }
    />
  );
}
