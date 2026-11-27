import { useEffect, useId, useState } from "react";
import type { GameComponentProps, StoryProfile } from "../../shared/types";
import { storyCue } from "../../shared/story";
import {
  roleDetails,
  stageTitles,
  viewDataSchema,
  type MafiaAction,
  type MafiaStage,
  type MafiaViewData,
} from "./model";
import "./mafia.css";
import StorySettingForm from "./StorySettingForm";

const actionCopy: Record<
  MafiaAction,
  { title: string; instruction: string; lock: string }
> = {
  attack: {
    title: "Choose tonight’s victim",
    instruction:
      "A strict majority of all living Mafia must choose the same guest. With two Mafia, you must both agree. A split or missing majority means no attack.",
    lock: "Lock my attack",
  },
  protect: {
    title: "Who will you protect?",
    instruction:
      "Choose one living guest, including yourself. Last night’s protected guest is unavailable. Protection stays secret, even after a save.",
    lock: "Lock my protection",
  },
  investigate: {
    title: "Follow your suspicion",
    instruction:
      "Choose one other living guest. Only you receive the Mafia / not Mafia result, saved in your private casebook.",
    lock: "Lock my investigation",
  },
  vote: {
    title: "Who do you suspect?",
    instruction:
      "Choose one other living guest. Your vote is final. Targets stay hidden until the ballot closes; elimination needs more than half of all living guests.",
    lock: "Lock my village vote",
  },
};

const advanceCopy: Record<MafiaStage, string> = {
  night_mafia: "Continue to the doctor",
  night_doctor: "Continue to the detective",
  night_detective: "Bring on the dawn",
  dawn: "Begin day discussion",
  discussion: "Open the village ballot",
  day_vote: "Reveal the village ballot",
  day_result: "Begin the next night",
  finished: "Show final results",
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase();
}

function Manor() {
  return (
    <div className="mafia-manor" aria-hidden="true">
      <div className="mafia-moon" />
      <div className="mafia-star mafia-star-one">✦</div>
      <div className="mafia-star mafia-star-two">✧</div>
      <svg className="mafia-manor-art" viewBox="0 0 640 360" fill="none">
        <path
          className="mafia-hill"
          d="M0 316Q145 277 286 310T640 300V360H0Z"
        />
        <path
          className="mafia-distant"
          d="m27 310 19-115 18 115m490-5 25-145 24 145M2 314l15-78 15 78m475-9 16-104 18 104"
        />
        <path
          className="mafia-building"
          d="M119 312V202l57-44 55 44v-49l90-80 90 80v49l54-44 57 44v110Z"
        />
        <path
          className="mafia-roof"
          d="m100 204 76-61 55 45m-26-33 116-103 117 103m-27 33 54-45 75 61"
        />
        <path
          className="mafia-building"
          d="M288 78V33l33-24 34 24v45m-97 27V64h18v25m92 0V64h18v41"
        />
        <path className="mafia-roof" d="m276 35 45-33 46 33" />
        <path
          className="mafia-trim"
          d="M119 252h403M231 181h180M231 312V153m180 159V153M279 312v-54a42 42 0 0 1 84 0v54"
        />
        <path className="mafia-door" d="M295 312v-51a26 26 0 0 1 52 0v51Z" />
        <g className="mafia-windows">
          <path d="M160 214h29v28h-29zm0 58h29v27h-29zm293-58h29v28h-29zm0 58h29v27h-29zM264 172h28v33h-28zm85 0h28v33h-28z" />
          <circle cx="321" cy="126" r="15" />
          <path d="M310 42h22v25h-22z" />
        </g>
        <path
          className="mafia-window-trim"
          d="M174 214v28m-14-14h29m278-14v28m-14-14h29m-204-56v33m85-33v33m-42-94v30m-15-15h30"
        />
        <path
          className="mafia-path"
          d="M297 312q-5 20-40 48h127q-35-28-38-48"
        />
        <path
          className="mafia-gate"
          d="M57 324h195m138 0h193M69 312v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m162-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27m19-27v27"
        />
      </svg>
      <span className="mafia-estate-label">THE MANOR · EST. 1926</span>
    </div>
  );
}

function Briefing({ startingMafia }: { startingMafia: number }) {
  return (
    <section className="mafia-briefing" aria-labelledby="mafia-rules-title">
      <div className="mafia-section-heading">
        <div>
          <span className="mafia-eyebrow">
            A little etiquette. A lot of suspicion.
          </span>
          <h3 id="mafia-rules-title">Before the doors close</h3>
        </div>
        <span className="mafia-badge">6–12 private seats</span>
      </div>
      <div className="mafia-rule-grid">
        <article className="mafia-rule">
          <span className="mafia-rule-number">01</span>
          <h4>A secret for every guest</h4>
          <p>
            Every player needs a private phone; the host can use a private
            laptop. Put the separate shared display on the TV. After Begin, tap
            to uncover your own role, then hide it again. The app moderates, so
            the host plays too.
          </p>
          <p>
            This table has {startingMafia} Mafia, one detective, one doctor, and
            villagers. There are two Mafia for 6–10 guests, three for 11–12.
          </p>
        </article>
        <article className="mafia-rule">
          <span className="mafia-rule-number">02</span>
          <h4>Keep the night quiet</h4>
          <p>
            Mafia see their living partners and privately choose a non-Mafia
            victim. More than half of the living Mafia must agree; otherwise, no
            attack. The doctor protects any living guest, including themselves,
            but never the same guest on consecutive nights.
          </p>
          <p>
            The detective checks one other living guest and privately learns
            Mafia or not Mafia. At dawn, a save is announced without identifying
            the doctor or protected guest.
          </p>
        </article>
        <article className="mafia-rule">
          <span className="mafia-rule-number">03</span>
          <h4>Let the village speak</h4>
          <p>
            Discuss suspicions, then vote privately and simultaneously. You
            cannot vote for yourself or change a locked vote. Results are public
            only when voting closes. Elimination needs a strict majority of all
            living guests; a tie or no majority means nobody leaves.
          </p>
        </article>
        <article className="mafia-rule">
          <span className="mafia-rule-number">04</span>
          <h4>No one is the moderator</h4>
          <p>
            The host uses the separate stage controls, never an answer key. A
            guest may abstain. If someone disconnects or does not respond, the
            host can explicitly close the stage; missing decisions become
            abstentions, never random choices. Rejoin with the same device to
            keep your seat and role. New guests watch until the next game.
          </p>
        </article>
        <article className="mafia-rule mafia-rule-wide">
          <span className="mafia-rule-number">05</span>
          <h4>Your allegiance lasts until the end</h4>
          <p>
            Every elimination publicly reveals that guest’s role. Eliminated
            guests keep their private role and casebook, but stay silent and
            cannot act or vote. The village wins when no Mafia remain. Mafia win
            as soon as they equal or outnumber the other living guests. Every
            member of the winning faction earns one point, even if eliminated.
          </p>
        </article>
      </div>
    </section>
  );
}

function StoryScene({ room, send }: GameComponentProps) {
  const story = room.story;
  if (!story?.available || !story.enabled)
    return (
      <aside
        className="mafia-built-in-story"
        aria-label="Built-in storytelling"
      >
        <span aria-hidden="true">◇</span>
        <p>
          Clear role-by-role instructions are guiding this game.{" "}
          {story?.available
            ? "The host can enable the optional AI storyteller."
            : "AI storytelling is not available in this room."}
        </p>
      </aside>
    );

  const current = !!room.game && story.key === storyCue(room.game);
  const ready = current && story.status === "ready" && !!story.text.trim();
  const failed = current && story.status === "error";
  return (
    <section
      className={`mafia-story-scene ${ready ? "mafia-story-ready" : "mafia-story-waiting"}`}
      aria-label="The manor’s storyteller"
      aria-busy={!ready && !failed}
      data-story-state={ready ? "ready" : failed ? "error" : "pending"}
    >
      <div className="mafia-story-heading">
        <span className="mafia-eyebrow">From the manor’s storyteller</span>
        {ready && (
          <span className="mafia-badge mafia-atmosphere-badge">
            <span aria-hidden="true">✦</span> AI conducting the atmosphere
          </span>
        )}
      </div>
      <div
        className="mafia-story-content"
        aria-live="polite"
        aria-atomic="true"
      >
        {ready ? (
          <>
            <h3>{story.title || "Tonight at the manor"}</h3>
            <p className="mafia-story-prose">{story.text}</p>
          </>
        ) : failed ? (
          <>
            <h3>The storyteller needs a moment.</h3>
            <p className="mafia-story-status">
              This scene couldn’t be written. The standard instructions are
              ready, and the game can continue. The host can retry or use the
              standard story.
            </p>
          </>
        ) : (
          <>
            <h3>The storyteller is setting the scene…</h3>
            <p className="mafia-story-status">
              A fresh page, a little intrigue. You can keep playing while the
              storyteller catches up.
            </p>
          </>
        )}
      </div>
      {failed && room.role === "host" && (
        <div className="mafia-story-recovery">
          <button
            type="button"
            className="mafia-button mafia-button-primary"
            disabled={room.paused}
            onClick={() => send("room.storyGenerate", {})}
          >
            Retry scene
          </button>
          <button
            type="button"
            className="mafia-button mafia-button-quiet"
            disabled={room.paused}
            onClick={() => send("room.storyToggle", { enabled: false })}
          >
            Use standard instructions
          </button>
        </div>
      )}
      <footer className="mafia-story-credit">
        {ready && (
          <span>
            {story.model.trim() || "Model not reported"} · Copilot SDK · Foundry
          </span>
        )}
        <span>Fictional atmosphere only. The app—not AI—runs the rules.</span>
      </footer>
    </section>
  );
}

function StoryProfileCard({
  room,
  send,
  playerName,
}: GameComponentProps & { playerName: string }) {
  const ids = useId();
  const [draft, setDraft] = useState<StoryProfile>(() => ({
    consent: room.selfProfile?.consent ?? false,
    nickname: (room.selfProfile?.consent
      ? room.selfProfile.nickname
      : playerName
    ).slice(0, 28),
    snack: room.selfProfile?.consent ? room.selfProfile.snack.slice(0, 40) : "",
    quirk: room.selfProfile?.consent
      ? room.selfProfile.quirk.slice(0, 120)
      : "",
  }));
  const [sent, setSent] = useState<"saved" | "private" | null>(null);
  const briefing = room.game?.phase === "briefing";
  const shared = !!room.selfProfile?.consent;
  const change = <K extends keyof StoryProfile>(
    key: K,
    value: StoryProfile[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSent(null);
  };
  return (
    <details className="mafia-profile-card" open={briefing}>
      <summary>
        <span>
          <span className="mafia-eyebrow">
            A character, not a questionnaire
          </span>
          <span className="mafia-profile-title">Your optional story card</span>
          <span className="mafia-profile-summary">
            {briefing
              ? "Make an entrance—or stay mysterious."
              : "Edit your story details"}
          </span>
        </span>
        <span className="mafia-badge">
          {shared ? "Opted in" : "Optional · private device"}
        </span>
      </summary>
      <form
        className="mafia-profile-form"
        aria-label="Your optional story card"
        aria-describedby={`${ids}-privacy`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.consent || room.paused) return;
          send("room.profile", {
            consent: true,
            nickname: draft.nickname.trim(),
            snack: draft.snack.trim(),
            quirk: draft.quirk.trim(),
          });
          setSent("saved");
        }}
      >
        <p id={`${ids}-privacy`} className="mafia-profile-privacy">
          Entirely voluntary. Skip any field, invent a character, and keep it
          playful—not sensitive. Nothing you type is sent until you check the
          permission box and save. Opted-in details may appear on the shared
          screen and in tonight’s AI story and narration.
        </p>
        <label className="mafia-profile-field" htmlFor={`${ids}-nickname`}>
          Name in tonight’s story
          <input
            id={`${ids}-nickname`}
            name="nickname"
            type="text"
            autoComplete="off"
            maxLength={28}
            placeholder="Captain Biscuit, perhaps?"
            value={draft.nickname}
            onChange={(event) => change("nickname", event.target.value)}
          />
        </label>
        <label className="mafia-profile-field" htmlFor={`${ids}-snack`}>
          Favorite snack
          <input
            id={`${ids}-snack`}
            name="snack"
            type="text"
            autoComplete="off"
            maxLength={40}
            placeholder="Popcorn with a side of intrigue"
            value={draft.snack}
            onChange={(event) => change("snack", event.target.value)}
          />
        </label>
        <label
          className="mafia-profile-field mafia-profile-wide"
          htmlFor={`${ids}-quirk`}
        >
          <span id={`${ids}-quirk-label`}>A fun or fictional quirk</span>
          <textarea
            id={`${ids}-quirk`}
            aria-labelledby={`${ids}-quirk-label`}
            aria-describedby={`${ids}-quirk-help`}
            name="quirk"
            autoComplete="off"
            maxLength={120}
            rows={2}
            placeholder="Collects imaginary alibis. Distrusts garden gnomes."
            value={draft.quirk}
            onChange={(event) => change("quirk", event.target.value)}
          />
          <small id={`${ids}-quirk-help`}>
            Leave it blank if you like. Fictional details are welcome.
          </small>
        </label>
        <label className="mafia-profile-consent" htmlFor={`${ids}-consent`}>
          <input
            id={`${ids}-consent`}
            name="consent"
            type="checkbox"
            checked={draft.consent}
            onChange={(event) => change("consent", event.target.checked)}
          />
          <span>Use these details in tonight’s AI story and narration</span>
        </label>
        {shared && !draft.consent && (
          <p className="mafia-profile-notice">
            Your previously saved card is still opted in. Choose “Remove my
            shared details” to stop future use. Scenes already seen or heard
            cannot be taken back.
          </p>
        )}
        <div className="mafia-profile-actions">
          <button
            type="submit"
            className="mafia-button mafia-button-primary"
            disabled={!draft.consent || room.paused}
          >
            Save story card
          </button>
          <button
            type="button"
            className="mafia-button mafia-button-quiet"
            disabled={room.paused}
            onClick={() => {
              send("room.profile", {
                consent: false,
                nickname: "",
                snack: "",
                quirk: "",
              });
              setDraft((current) => ({ ...current, consent: false }));
              setSent("private");
            }}
          >
            {shared
              ? "Remove my shared details"
              : "Skip · keep my details private"}
          </button>
        </div>
        <p className="mafia-profile-feedback" role="status">
          {sent === "saved"
            ? "Story card sent. You can edit or remove your details at any time."
            : sent === "private"
              ? "Privacy choice sent. Your typed draft stays only on this device."
              : "Only your own card is editable here. Sharing is never required to play."}
        </p>
      </form>
    </details>
  );
}

function StoryDirector({ room, send }: GameComponentProps) {
  const story = room.story;
  if (room.role !== "host" || !story?.available) return null;
  const briefing = room.game?.phase === "briefing";
  return (
    <section
      className="mafia-story-director"
      aria-label="Host storyteller controls"
    >
      <div>
        <span className="mafia-eyebrow">An optional touch of theatre</span>
        <h3>Direct the atmosphere, not the outcome.</h3>
        <p>
          {briefing
            ? "Give guests a moment to save their optional cards, then write your opening. The app still handles every secret role and rule."
            : "Fresh scenes follow the public game. Rewrite only when you want a new take; secret roles and decisions stay out of the story."}
        </p>
      </div>
      <div className="mafia-story-director-actions">
        <button
          type="button"
          className="mafia-story-switch"
          role="switch"
          aria-checked={story.enabled}
          disabled={room.paused}
          onClick={() => send("room.storyToggle", { enabled: !story.enabled })}
        >
          <span>AI storyteller</span>
          <span className="mafia-switch-track" aria-hidden="true">
            <span />
          </span>
          <span className="mafia-switch-state">
            {story.enabled ? "On" : "Off"}
          </span>
        </button>
        <button
          type="button"
          className="mafia-button mafia-button-outline"
          disabled={
            !story.enabled || story.status === "generating" || room.paused
          }
          onClick={() => send("room.storyGenerate", {})}
        >
          {briefing ? "Write our opening" : "Rewrite scene"}
        </button>
      </div>
    </section>
  );
}

type PrivateCardProps = {
  own: NonNullable<MafiaViewData["own"]>;
  data: MafiaViewData;
  paused: boolean;
  send: GameComponentProps["send"];
};

export function PrivateCard({ own, data, paused, send }: PrivateCardProps) {
  const [selection, setSelection] = useState<{
    key: string;
    targetId: string;
  } | null>(null);
  const decisionKey = JSON.stringify([
    data.day,
    data.stage,
    own.id,
    own.submitted,
  ]);
  const selected = selection?.key === decisionKey ? selection.targetId : null;
  const role = roleDetails[own.role];
  const action = own.action ? actionCopy[own.action] : null;
  const previousProtection = data.roster.find(
    (person) => person.id === own.lastProtectedId,
  );
  const chosen = data.roster.find((person) => person.id === own.selection);
  return (
    <div className={`mafia-private-card mafia-role-${own.role}`}>
      <div className="mafia-role-heading">
        <span className="mafia-role-seal" aria-hidden="true">
          {role.symbol}
        </span>
        <div>
          <span className="mafia-eyebrow">Your secret allegiance</span>
          <h3>{role.name}</h3>
          <span
            className={`mafia-badge ${own.alive ? "" : "mafia-badge-fallen"}`}
          >
            {own.alive
              ? "Alive · still in the story"
              : "Eliminated · watching over the manor"}
          </span>
        </div>
      </div>
      <p className="mafia-role-description">{role.description}</p>
      <p className="mafia-objective">{role.objective}</p>
      {own.role === "mafia" && (
        <div className="mafia-confidants">
          <h4>Your living Mafia partners</h4>
          <p>
            {own.partners.length
              ? own.partners.map((person) => person.name).join(" · ")
              : "You have no living Mafia partners."}
          </p>
        </div>
      )}
      {!own.alive ? (
        <div className="mafia-private-wait">
          Your role stays with you. Please stay silent: no clues, votes, or
          night actions. Your faction can still earn you a point.
        </div>
      ) : own.submitted ? (
        <div className="mafia-locked-decision" role="status">
          <span aria-hidden="true">✓</span>
          <div>
            <strong>Your decision is locked.</strong>
            <p>
              {chosen ? `You chose ${chosen.name}.` : "You chose to abstain."}{" "}
              It cannot be changed.
            </p>
          </div>
        </div>
      ) : own.canAct && own.action && action ? (
        <section className="mafia-action" aria-label="Your private decision">
          <span className="mafia-eyebrow">Only your screen</span>
          <h4>{action.title}</h4>
          <p>{action.instruction}</p>
          {own.action === "protect" && previousProtection && (
            <p className="mafia-action-note">
              Protected last night: {previousProtection.name}. Choose someone
              else tonight.
            </p>
          )}
          <div className="mafia-targets" role="group" aria-label={action.title}>
            {own.targets.map((target) => (
              <button
                type="button"
                key={target.id}
                className={`mafia-target ${selected === target.id ? "mafia-target-selected" : ""}`}
                aria-pressed={selected === target.id}
                disabled={paused}
                onClick={() =>
                  setSelection({ key: decisionKey, targetId: target.id })
                }
              >
                <span className="mafia-avatar" aria-hidden="true">
                  {initials(target.name)}
                </span>
                <span>
                  {target.name}
                  {target.id === own.id && <small>That’s you</small>}
                </span>
                <span className="mafia-target-check" aria-hidden="true">
                  {selected === target.id ? "✓" : "+"}
                </span>
              </button>
            ))}
          </div>
          <div className="mafia-action-buttons">
            <button
              type="button"
              className="mafia-button mafia-button-primary"
              disabled={!selected || paused}
              onClick={() => {
                if (selected && own.action)
                  send(own.action, { day: data.day, targetId: selected });
              }}
            >
              {action.lock}
            </button>
            <button
              type="button"
              className="mafia-button mafia-button-quiet"
              disabled={paused}
              onClick={() =>
                send("abstain", { day: data.day, stage: data.stage })
              }
            >
              Abstain this stage
            </button>
          </div>
          <p className="mafia-fine-print">
            One final decision. Nothing is sent until you lock it.
          </p>
        </section>
      ) : (
        <div className="mafia-private-wait">
          {data.factionWinner
            ? "The story is complete. All allegiances are now public."
            : data.stage === "discussion"
              ? "Your voice matters now. Share your suspicions, but keep this screen private."
              : "No decision is needed from you right now. Follow the shared screen and wait for your next turn."}
        </div>
      )}
      {own.role === "detective" && (
        <section
          className="mafia-casebook"
          aria-label="Private detective casebook"
        >
          <h4>Your private casebook</h4>
          {own.investigations.length ? (
            <ul>
              {own.investigations.map((entry) => (
                <li key={`${entry.day}-${entry.targetId}`}>
                  <span className="mafia-case-day">Night {entry.day}</span>
                  <strong>{entry.targetName}</strong>
                  <span
                    className={`mafia-verdict ${entry.isMafia ? "mafia-verdict-danger" : ""}`}
                  >
                    {entry.isMafia ? "Mafia" : "Not Mafia"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No investigations yet. Your findings will be saved here.</p>
          )}
        </section>
      )}
    </div>
  );
}

function PrivateSeat({ own, data, paused, send }: PrivateCardProps) {
  const [privateOpen, setPrivateOpen] = useState(false);
  const privateId = useId();
  useEffect(() => {
    const conceal = () => setPrivateOpen(false);
    const onVisibility = () => {
      if (document.visibilityState !== "visible") conceal();
    };
    window.addEventListener("blur", conceal);
    window.addEventListener("pagehide", conceal);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", conceal);
      window.removeEventListener("pagehide", conceal);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return (
    <section
      className="mafia-private-panel"
      aria-label="Your private player seat"
    >
      <div className="mafia-private-topline">
        <div>
          <span className="mafia-eyebrow">For your eyes only</span>
          <h3>Your private seat</h3>
        </div>
        <button
          type="button"
          className={`mafia-button ${privateOpen ? "mafia-button-quiet" : "mafia-button-primary"}`}
          aria-expanded={privateOpen}
          aria-controls={privateId}
          onClick={() => setPrivateOpen((open) => !open)}
        >
          {privateOpen ? "Hide role & controls" : "Show role & controls"}
        </button>
      </div>
      <div id={privateId}>
        {privateOpen ? (
          <PrivateCard own={own} data={data} paused={paused} send={send} />
        ) : (
          <div className="mafia-sealed-card">
            <span className="mafia-wax-seal" aria-hidden="true">
              M
            </span>
            <h4>A secret, sealed.</h4>
            <p>
              Make sure only you can see this screen before uncovering your role
              and private controls.
            </p>
            <span className="mafia-fine-print">
              Automatically hides when you switch away or the stage changes. Use
              the separate display link for a shared TV—not this private screen.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

function Roster({ data }: { data: MafiaViewData }) {
  const living = data.roster.filter((person) => person.alive).length;
  return (
    <section
      className="mafia-roster-panel"
      aria-labelledby="mafia-guests-title"
    >
      <div className="mafia-section-heading">
        <div>
          <span className="mafia-eyebrow">
            Good company. Questionable alibis.
          </span>
          <h3 id="mafia-guests-title">
            {data.factionWinner ? "Behind every mask" : "Guests of the manor"}
          </h3>
        </div>
        <span className="mafia-badge">
          {living} / {data.roster.length} alive
        </span>
      </div>
      <ul className="mafia-roster">
        {data.roster.map((person) => {
          const winner =
            data.factionWinner &&
            person.role &&
            (person.role === "mafia") === (data.factionWinner === "mafia");
          return (
            <li
              key={person.id}
              className={`mafia-guest ${person.alive ? "" : "mafia-guest-fallen"} ${winner ? "mafia-guest-winner" : ""}`}
            >
              <span className="mafia-avatar" aria-hidden="true">
                {person.role
                  ? roleDetails[person.role].symbol
                  : initials(person.name)}
              </span>
              <span className="mafia-guest-name">
                <strong>{person.name}</strong>
                <small>
                  {person.role
                    ? roleDetails[person.role].name
                    : "Allegiance unknown"}
                  {!person.connected && person.alive && !data.factionWinner
                    ? " · disconnected"
                    : ""}
                </small>
              </span>
              <span
                className={`mafia-badge ${person.alive ? "" : "mafia-badge-fallen"}`}
              >
                {winner ? "Winner · +1" : person.alive ? "Alive" : "Eliminated"}
              </span>
            </li>
          );
        })}
      </ul>
      {!data.factionWinner && (
        <p className="mafia-fine-print">
          Roles are revealed only on elimination or when the game ends. A
          disconnected seat stays in the game; missing decisions count as
          abstentions only when the host closes the stage.
        </p>
      )}
    </section>
  );
}

export default function Mafia({ room, send }: GameComponentProps) {
  const game = room.game;
  const parsed = viewDataSchema.safeParse(game?.data);
  const data = parsed.success ? parsed.data : null;
  const privacyKey = JSON.stringify([
    room.code,
    room.role,
    room.selfId,
    game?.phase,
    game?.round,
    data?.stage,
  ]);

  if (!data || !game)
    return (
      <section className="mafia-game">
        <p>The manor is getting ready. Please wait.</p>
      </section>
    );

  const briefing = game.phase === "briefing";
  const finished = !!data.factionWinner;
  const isNight = data.stage.startsWith("night_");
  const isDisplay = room.role === "display";
  const privateSeat =
    !briefing && !isDisplay && room.selfId === data.own?.id
      ? data.own
      : undefined;
  const profilePlayer =
    room.story?.available && !isDisplay
      ? room.players.find(
          (player) =>
            player.id === room.selfId && player.approved && !player.pending,
        )
      : undefined;
  const activeRail = isNight
    ? 0
    : data.stage === "dawn"
      ? 1
      : data.stage === "discussion"
        ? 2
        : 3;
  const progress = data.expectedCount
    ? (data.submittedCount / data.expectedCount) * 100
    : 100;
  const heading = briefing
    ? "Come in. Keep your secrets."
    : finished
      ? data.factionWinner === "village"
        ? "The village sees the light."
        : "The night belongs to the Mafia."
      : stageTitles[data.stage];

  return (
    <section
      className={`mafia-game ${isNight || briefing ? "mafia-night" : "mafia-day"} ${isDisplay ? "mafia-display" : ""} ${finished ? "mafia-finished" : ""}`}
      data-stage={data.stage}
      data-phase={game.phase}
      aria-label="Midnight at the Manor"
    >
      <header className="mafia-masthead">
        <span className="mafia-masthead-rule" />
        <div>
          <span className="mafia-eyebrow">A game of trust &amp; treachery</span>
          <h2>
            Midnight <em>at the</em> Manor
          </h2>
        </div>
        <span className="mafia-masthead-rule" />
      </header>

      <StorySettingForm
        key={JSON.stringify([room.code, room.story?.setting])}
        room={room}
        send={send}
      />

      <div className="mafia-stage">
        <Manor />
        <div className="mafia-stage-copy">
          <div className="mafia-scene-meta">
            <span className="mafia-live-dot" />
            {briefing
              ? "The invitation"
              : finished
                ? "The unmasking"
                : `${isNight ? "Night" : "Day"} ${data.day}`}
            <span className="mafia-meta-divider">/</span>
            {briefing
              ? "Classic Mafia"
              : finished
                ? "All roles revealed"
                : isNight
                  ? "Private decisions"
                  : "The village gathers"}
          </div>
          <h3>{heading}</h3>
          <p
            className="mafia-announcement"
            aria-live="polite"
            aria-atomic="true"
          >
            {data.announcement}
          </p>
          {!briefing && !finished && (
            <ol className="mafia-stage-rail" aria-label="Day and night cycle">
              {["Night", "Dawn", "Discussion", "Village ballot"].map(
                (label, index) => (
                  <li
                    key={label}
                    className={index === activeRail ? "mafia-rail-active" : ""}
                    aria-current={index === activeRail ? "step" : undefined}
                  >
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    {label}
                  </li>
                ),
              )}
            </ol>
          )}
        </div>
      </div>

      <StoryScene room={room} send={send} />

      {profilePlayer && (
        <StoryProfileCard
          key={JSON.stringify([room.code, room.selfId])}
          room={room}
          send={send}
          playerName={profilePlayer.name}
        />
      )}

      {room.paused && (
        <p className="mafia-status-note" role="status">
          The manor is paused. Your locked decisions are safe.
        </p>
      )}

      {!briefing && !finished && (
        <section className="mafia-progress-panel" aria-label="Stage progress">
          <div className="mafia-progress-copy">
            <span className="mafia-eyebrow">
              {data.stage === "discussion"
                ? "The floor is yours"
                : game.phase === "locked"
                  ? "This window is closed"
                  : "Decisions stay private"}
            </span>
            <strong>
              {data.stage === "discussion"
                ? "Discuss together. The host opens the ballot when you are ready."
                : data.expectedCount
                  ? `${data.submittedCount} of ${data.expectedCount} decisions locked`
                  : data.stage === "dawn" || data.stage === "day_result"
                    ? "Take a moment. The host will continue the story."
                    : "No living guest needs to act in this window."}
            </strong>
            {data.stageNote && <p aria-live="polite">{data.stageNote}</p>}
          </div>
          {data.expectedCount > 0 && (
            <div
              className="mafia-progress-track"
              role="progressbar"
              aria-label="Locked decisions"
              aria-valuenow={data.submittedCount}
              aria-valuemin={0}
              aria-valuemax={data.expectedCount}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
          )}
        </section>
      )}

      {briefing && <Briefing startingMafia={data.startingMafia} />}

      <div
        className={`mafia-main ${privateSeat ? "mafia-main-with-private" : ""}`}
      >
        <Roster data={data} />
        {privateSeat && (
          <PrivateSeat
            key={privacyKey}
            own={privateSeat}
            data={data}
            paused={room.paused}
            send={send}
          />
        )}
      </div>

      {!briefing && !finished && !privateSeat && !isDisplay && (
        <p className="mafia-status-note">
          You are watching this story. Seats and secret roles were fixed when
          the game was created.
        </p>
      )}

      {data.ballot && (
        <section className="mafia-ballot" aria-labelledby="mafia-ballot-title">
          <div className="mafia-section-heading">
            <div>
              <span className="mafia-eyebrow">
                The public record · day {data.ballot.day}
              </span>
              <h3 id="mafia-ballot-title">The village ballot</h3>
            </div>
            <span className="mafia-badge">
              {data.ballot.needed} votes needed
            </span>
          </div>
          {data.ballot.tally.length ? (
            data.ballot.tally.map((entry) => (
              <div className="mafia-tally-row" key={entry.targetId}>
                <strong>
                  {
                    data.roster.find((person) => person.id === entry.targetId)
                      ?.name
                  }
                </strong>
                <div className="mafia-tally-track">
                  <span
                    style={{
                      width: `${(entry.votes / data.ballot!.eligible) * 100}%`,
                    }}
                  />
                </div>
                <span>{entry.votes}</span>
              </div>
            ))
          ) : (
            <p>No votes were cast.</p>
          )}
          <p className="mafia-fine-print">
            {data.ballot.abstentions} abstention
            {data.ballot.abstentions === 1 ? "" : "s"}, including missing votes.
            No random tie-breakers.
          </p>
        </section>
      )}

      {room.role === "host" && game.phase !== "results" && (
        <section
          className="mafia-host-controls"
          aria-label="Host stage controls"
        >
          <div>
            <span className="mafia-eyebrow">The app moderates. You play.</span>
            <h3>
              {briefing
                ? "Everyone has a private screen?"
                : finished
                  ? "A story worth telling."
                  : "Keep the story moving"}
            </h3>
            <p>
              {briefing
                ? "Begin to make each guest’s role privately available. No host answer key is ever shown."
                : finished
                  ? "Winning faction members have each earned one point."
                  : "These controls never expose private choices. Wait for decisions, or explicitly close a missing-action window."}
            </p>
          </div>
          <div className="mafia-host-buttons">
            {briefing ? (
              <button
                type="button"
                className="mafia-button mafia-button-primary"
                disabled={room.paused}
                onClick={() => send("begin")}
              >
                Begin · open private role cards
              </button>
            ) : finished ? (
              <button
                type="button"
                className="mafia-button mafia-button-primary"
                disabled={room.paused}
                onClick={() => send("next")}
              >
                Show final results
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="mafia-button mafia-button-primary"
                  disabled={!data.canAdvance || room.paused}
                  onClick={() => send("advance")}
                >
                  {data.canAdvance
                    ? advanceCopy[data.stage]
                    : "Waiting for this stage to close"}
                </button>
                {data.canClose && (
                  <button
                    type="button"
                    className="mafia-button mafia-button-outline"
                    disabled={room.paused}
                    onClick={() => send("close-stage")}
                  >
                    {data.stage === "discussion"
                      ? "End discussion"
                      : `Close stage · ${data.missingCount} missing decision${data.missingCount === 1 ? "" : "s"} abstain`}
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <StoryDirector room={room} send={send} />

      {data.chronicle.length > 0 && (
        <details className="mafia-chronicle" open={finished}>
          <summary>
            The manor’s chronicle <span>{data.chronicle.length} moments</span>
          </summary>
          <ol>
            {data.chronicle.map((entry, index) => (
              <li key={index}>
                <span>Day {entry.day}</span>
                <p>{entry.text}</p>
              </li>
            ))}
          </ol>
        </details>
      )}

      <footer className="mafia-footer">
        <span>Keep your friends close.</span>
        <span className="mafia-footer-diamond" aria-hidden="true">
          ◇
        </span>
        <span>Keep your role closer.</span>
      </footer>
    </section>
  );
}
