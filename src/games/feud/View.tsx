import type { GameComponentProps } from "../../shared/types";
import {
  AnswerForm,
  getArray,
  getNumber,
  getString,
  HostBar,
  Panel,
  ScoreList,
  Waiting,
} from "../../client/game-ui";
import { TeamSelector } from "../trivia/TeamQuizView";
import { useTeam } from "../trivia/useTeam";
import "./gm.css";

export default function View({ room, send }: GameComponentProps) {
  const [team, setTeam] = useTeam(room);
  const game = room.game;
  if (!game) return null;
  const data = game.data;
  const master = getString(data, "mode", "player") === "master";
  const gameMaster = master && room.role === "host";
  const active = getNumber(data, "active");
  const roundBanks = getArray(data, "roundBanks");
  const selectedTeam =
    room.role === "host"
      ? team
      : (room.players.find((player) => player.id === room.selfId)?.team ?? 0);
  const roster = room.players.filter(
    (player) =>
      player.approved && !player.pending && player.team === selectedTeam,
  );
  const captain = roster[(game.round - 1) % Math.max(1, roster.length)];
  const canGuess = room.role === "host" || captain?.id === room.selfId;
  const revealed = game.phase === "reveal" || game.phase === "results";
  return (
    <Panel
      title="Party Feud"
      subtitle={`Round ${game.round} of ${game.rounds} · Original house answers, not survey results`}
    >
      {game.phase === "briefing" ? (
        <>
          {room.role === "host" && (
            <fieldset className="feud-gm-mode">
              <legend>Who is hosting Party Feud?</legend>
              <label>
                <input
                  type="radio"
                  name="feud-mode"
                  value="master"
                  checked={master}
                  onChange={() => send("set-mode", { mode: "master" })}
                />
                <span>
                  <strong>Game master (private answer key)</strong>
                  <small>
                    You run the room. Keep this screen private and tap answers
                    to reveal them on the TV. No guest phones needed.
                  </small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name="feud-mode"
                  value="player"
                  checked={!master}
                  onChange={() => send("set-mode", { mode: "player" })}
                />
                <span>
                  <strong>Host plays too (answers hidden)</strong>
                  <small>
                    The key stays hidden from you too. Enter spoken guesses or
                    let each team’s captain type.
                  </small>
                </span>
              </label>
            </fieldset>
          )}
          <Waiting>
            {master
              ? "Say your answers aloud. The game master selects a team, then taps a matching answer or Strike. Each team builds its own bank; three strikes open one opposing steal of both banks."
              : "The controlling team keeps guessing until three strikes. Then the other team gets one steal of the bank. Rotate captains each round; host-recorded spoken guesses work without phones."}
          </Waiting>
        </>
      ) : (
        <>
          <h3 className="feud-question">{getString(data, "prompt")}</h3>
          <div className="feud-status">
            <strong>
              {room.teams[active]} ·{" "}
              {data.steal ? "One steal attempt" : "At the board"}
            </strong>
            <span>
              {master ? "Combined round bank" : "House bank"}:{" "}
              {getNumber(data, "bank")}
            </span>
            <span
              className="feud-strikes"
              aria-label={`${getNumber(data, "strikes")} strikes`}
            >
              {"✕ ".repeat(getNumber(data, "strikes")) || "No strikes"}
            </span>
          </div>
          {master && (
            <div className="feud-gm-banks" aria-label="Team round banks">
              {room.teams.map((name, index) => (
                <p
                  key={index}
                  className={index === active ? "feud-gm-active" : ""}
                >
                  <span>{name} · Round bank</span>
                  <strong>{String(roundBanks[index] ?? 0)}</strong>
                </p>
              ))}
            </div>
          )}
          {gameMaster ? (
            <section
              className="feud-gm-private"
              aria-label="Private game-master board"
            >
              <h3>Private game-master board — host only</h3>
              <p className="feud-gm-banner">
                Answers below are private. Keep this screen off the TV. Tapping
                an answer reveals it on the TV and adds its points to{" "}
                <strong>{room.teams[active]}</strong>’s round bank.
              </p>
              <fieldset
                className="feud-gm-teams"
                disabled={game.phase !== "playing" || Boolean(data.steal)}
              >
                <legend>Active team</legend>
                {room.teams.map((name, index) => (
                  <button
                    type="button"
                    key={index}
                    className={`feud-gm-team${index === active ? " feud-gm-selected" : ""}`}
                    aria-pressed={index === active}
                    onClick={() => send("select-team", { team: index })}
                  >
                    {name}
                  </button>
                ))}
              </fieldset>
              {Boolean(data.steal) && game.phase === "playing" && (
                <p className="feud-gm-steal" role="status">
                  {room.teams[active]} has one steal attempt. Tap a remaining
                  answer for a successful steal, or Strike for a failed steal.
                  The winner takes both banks. Team switching is locked.
                </p>
              )}
              <ol className="feud-gm-answers">
                {getArray(data, "gmBoard").map((value, index) => {
                  const entry =
                    value && typeof value === "object" && !Array.isArray(value)
                      ? value
                      : {};
                  const shown = Boolean(entry.revealed);
                  return (
                    <li key={getNumber(entry, "index", index)}>
                      <button
                        type="button"
                        className={`feud-gm-answer${shown ? " feud-gm-revealed" : ""}`}
                        disabled={shown || game.phase !== "playing"}
                        onClick={() =>
                          send("reveal-answer", {
                            index: getNumber(entry, "index", index),
                            promptId: getString(data, "itemId"),
                          })
                        }
                      >
                        <span className="feud-gm-number">{index + 1}</span>
                        <span className="feud-gm-label">
                          <strong>{getString(entry, "answer")}</strong>
                          <small>
                            {shown ? "Revealed" : "Tap to reveal & bank"}
                          </small>
                        </span>
                        <strong className="feud-gm-points">
                          +{getNumber(entry, "points")}
                        </strong>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <button
                type="button"
                className="feud-gm-strike"
                disabled={game.phase !== "playing"}
                onClick={() =>
                  send("strike", { promptId: getString(data, "itemId") })
                }
              >
                {data.steal ? "Strike — steal failed" : "Strike"}
              </button>
              <p className="feud-gm-rules">
                Switching teams keeps each team’s earned points and the round’s
                strike count. At three strikes, the team just at the board
                defends the combined bank against one opposing steal. A correct
                steal adds that answer’s points and wins both banks; a failed or
                unfinished steal returns both banks to the defending team.
                Without a steal, Reveal round commits each team’s own bank.
              </p>
              <p className="feud-gm-rules">
                Need a house ruling? Use the room’s score correction controls;
                revealing this round again never reapplies its points.
              </p>
            </section>
          ) : (
            <ol className="feud-board">
              {getArray(data, "board").map((value, index) => {
                const entry =
                  value && typeof value === "object" && !Array.isArray(value)
                    ? value
                    : {};
                return (
                  <li
                    key={index}
                    className={`feud-slot${getString(entry, "answer") ? " revealed" : ""}`}
                  >
                    <span className="feud-number">{index + 1}</span>
                    <strong>
                      {getString(entry, "answer", "") || "••••••"}
                    </strong>
                    <span className="feud-points">
                      {getNumber(entry, "points")}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {getString(data, "lastGuess") && (
            <p role="status">
              Last guess: <strong>{getString(data, "lastGuess")}</strong>
            </p>
          )}
          {getArray(data, "extras").length > 0 && (
            <p>
              Accepted house alternatives (+5 each):{" "}
              {getArray(data, "extras").join(" · ")}
            </p>
          )}
          {game.phase === "playing" && !master && room.role !== "display" && (
            <>
              <TeamSelector room={room} value={team} onChange={setTeam} />
              {canGuess && selectedTeam === active ? (
                <AnswerForm
                  label={
                    room.role === "host"
                      ? `Spoken guess for ${room.teams[selectedTeam]}`
                      : "Captain’s team guess"
                  }
                  button={data.steal ? "Attempt the steal" : "Try the board"}
                  onSubmit={(answer) =>
                    send("guess", { answer, team: selectedTeam })
                  }
                />
              ) : (
                <Waiting>
                  {selectedTeam !== active
                    ? `${room.teams[active]} is guessing now.`
                    : `${captain?.name ?? "Your captain"} records the team’s guess.`}
                </Waiting>
              )}
            </>
          )}
          {game.phase === "playing" && master && room.role === "player" && (
            <p className="feud-gm-rules">
              Say your team’s answer aloud. The game master records answers and
              strikes; no typing or phone is needed.
            </p>
          )}
          {room.role === "host" &&
            Boolean(data.mayAccept) &&
            (game.phase === "playing" || game.phase === "locked") && (
              <aside>
                <p>
                  Fair answer outside the curated aliases? Accept the last guess
                  as a transparent +5 house alternative, removing its strike.
                  This does not expose any hidden answer.
                </p>
                <button className="button" onClick={() => send("accept")}>
                  Accept last alternative (+5 house points)
                </button>
              </aside>
            )}
          {game.phase === "locked" && (
            <Waiting>
              The board is locked. No further guesses until the host reveals.
            </Waiting>
          )}
          {revealed && getNumber(data, "winner", -1) >= 0 && (
            <h3>
              {room.teams[getNumber(data, "winner")]} takes{" "}
              {getNumber(data, "bank")} house points.
            </h3>
          )}
          {revealed && master && getNumber(data, "winner", -1) < 0 && (
            <h3>Round banks committed. Each team keeps its own points.</h3>
          )}
          {!master && (
            <p className="muted">
              Captains this round: {getArray(data, "captains").join(" / ")}.
              House alternatives are worth 5; a matched board slot scores its
              printed points.
            </p>
          )}
        </>
      )}
      <ScoreList room={room} />
      <HostBar room={room} send={send} />
    </Panel>
  );
}
