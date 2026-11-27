# Midnight at the Manor — Classic Mafia

Self-contained game 16. `server.ts` exports `module: GameModule`; `View.tsx`
exports the default `GameComponentProps` view and imports `mafia.css`. No shared
files, catalog entries, infrastructure, audio playback, or dependencies are owned
by this module.

## Rules and moderation

- **6–12 approved, non-pending participants**, frozen at creation, including the
  host's playing entry if present in `ctx.players`. IDs, names, and secret roles
  never change mid-game. Late arrivals watch. Disconnections do not remove seats.
- **6–10 players: two Mafia. 11–12: three Mafia.** Exactly one detective, one
  doctor; the remaining guests are villagers. Roles use the shared Fisher–Yates
  `shuffle` with `ctx.random`, only at creation. Roles remain sealed until Begin.
- Everyone uses a private device. The host may use a private laptop and plays
  through the same actor-authorized actions as a phone player. Use the separate
  `display` connection on the TV; **never mirror a private host/player screen**.
- Every night: Mafia vote, doctor protects, detective investigates, then dawn.
  Attack requires a strict majority of **all living Mafia** (both must agree
  when two remain). Disagreement, a tie, or insufficient votes means no attack.
  Mafia cannot target themselves or their partners.
- Doctor may protect any living guest, including themselves, but cannot repeat
  the preceding night's protected target. An abstention/missed night clears the
  preceding target. A successful save identifies neither doctor nor protected
  guest publicly. The detective checks one other living guest and receives a
  private Mafia/not-Mafia finding immediately; its casebook survives death/rejoin.
- Day discussion is followed by a simultaneous, irrevocable village ballot.
  No self-votes. Targets remain private until the host resolves the closed
  ballot; only aggregate target totals are published, not individual ballots.
  Elimination requires **more than half of all living participants**, including
  absent/abstaining seats in the denominator. Ties/pluralities mean no elimination.
- Every elimination reveals the eliminated role. Dead guests keep their own
  private card/casebook and public chronicle, but cannot act or vote and should
  remain silent.
- The village wins when no Mafia live. Mafia win immediately at parity or
  majority, checked after dawn and the day result. All members of the winning
  faction earn one point, including eliminated members. Awarding is persisted
  and idempotent. A new game starts with empty scores, not the previous game's.
- A missing/disconnected participant **never receives an invented decision**.
  The host explicitly closes an incomplete window; missing decisions count as
  abstentions. All roles may also explicitly abstain.

Complete player instructions are rendered during briefing, including on TV.

## Commands

Call the existing `send(type, data)` / `GameModule.command` contract. Commands
and their payloads are strictly Zod-parsed; unknown fields/actions are rejected.

| Command       | Payload             | Authority / effect                                                                                                                           |
| ------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `begin`       | none                | Host, briefing only. Opens night 1 and privately releases role cards. Never redeals.                                                         |
| `attack`      | `{ day, targetId }` | Living Mafia during `night_mafia`; living non-Mafia target.                                                                                  |
| `protect`     | `{ day, targetId }` | Living doctor during `night_doctor`; allowed living target.                                                                                  |
| `investigate` | `{ day, targetId }` | Living detective during `night_detective`; another living target.                                                                            |
| `vote`        | `{ day, targetId }` | Any living participant during `day_vote`; another living target.                                                                             |
| `abstain`     | `{ day, stage }`    | An eligible living actor during their current open action window.                                                                            |
| `close-stage` | none                | Host. Locks an open action window; announces how many missing decisions abstain. In discussion, explicitly ends discussion.                  |
| `advance`     | none                | Host. Moves only a locked/completed/explicitly closed stage. Never reveals a private choice.                                                 |
| `timeout`     | none                | Host/server host context. An open window locks, treating missing inputs as abstentions; an already locked window advances exactly one stage. |
| `reveal`      | none                | Host. **Refuses before victory**, including in a locked night or ballot. Idempotent after victory.                                           |
| `next`        | none                | Host, victory `reveal` only. Moves to `results`; no further score award.                                                                     |

`day` is the current integer `game.round` / projected `data.day`. It rejects
delayed decisions from a preceding day; `abstain.stage` additionally identifies
the current window. An action locks once; it cannot be overwritten by another
target or abstention. The server validates actor identity, approval, frozen
membership, life status, role, phase, stage, target eligibility, and day.

The host buttons are **outside** the private card. The generic shared `HostBar`
is intentionally not used: its ordinary “Reveal round” button is inappropriate
for secret-role games.

## Lifecycle

```text
create -> briefing (roles stored, not projected)
begin -> night_mafia -> night_doctor -> night_detective -> dawn
      -> discussion -> day_vote -> day_result -> next night (day + 1)
                                     |
        victory after night/day resolution -> finished / reveal -> next -> results
```

Action windows and open discussion use `phase: playing`. All required decisions
automatically lock an action window. Dead doctor/detective windows have zero
required actions and start locked. Dawn/day-result and explicitly ended
discussion are locked. Host Advance is then available. No stage is automatically
skipped by a disconnected player. `game.round` is the day number; `rounds: 1` is
only a compatibility field and **must not cap the game or control victory**.

## Projection and integration hooks

`model.ts` defines the validated public DTO (`viewDataSchema`, `MafiaViewData`).
Projection is an explicit allowlist, never a spread of the saved state.

- Always public: `stage`, `narrationKey`, `day`, `announcement`, `stageNote`,
  `roster` (ID/name/alive/connected; role only after death or final victory),
  `startingMafia`, `submittedCount`, `expectedCount`, `missingCount`,
  `canAdvance`, `canClose`, `chronicle`, `factionWinner`, and `ballot`.
- `ballot` is null until a resolved day ballot or the final reveal. Published
  ballot: day, living electorate, submitted decisions, total abstentions,
  majority needed, and `{ targetId, votes }[]`. No voter-to-target map is sent.
- `own` exists only after Begin for the approved, non-pending, frozen actor
  attached to a `host` or `player` connection. It contains only that actor's role,
  life status, their living Mafia partners (if Mafia), current authorized action,
  eligible targets, their own locked choice, and their own detective casebook.
  Only the doctor receives their preceding protected ID. **Display connections
  never receive `own`, even if accidentally supplied an actor.**
- `factionWinner` is null until victory, then `"village"` or `"mafia"`. At victory
  every roster entry has its public role, and `game.scores` contains the faction's
  one-point awards. The roster plus `factionWinner` identifies every winner.
- A spectator host receives no private answer key. A playing Mafia host receives
  only the same partner information that any other Mafia participant receives.

Narration keys belong exclusively to:
`intro`, `night`, `mafia`, `detective`, `doctor`, `dawn`, `discussion`, `vote`,
`day-result`, `village-win`, `mafia-win`, `tie`.

Current mapping: briefing → `intro`; night Mafia → `mafia`; night doctor →
`doctor`; night detective → `detective`; dawn → `dawn`; discussion →
`discussion`; ballot → `vote`; resolved elimination → `day-result`; no day
elimination → `tie`; victory → `village-win`/`mafia-win`. `night` is reserved for
generic night narration. The beginning of `night_mafia` is the beginning of a
night. Parent narration/music should use **only public stage/key/day**, not
`own`, saved state, or guest names. In particular **do not send `announcement`
or the chronicle to TTS**: elimination announcements contain guest names.
Deduplicate narration by day + stage + narration key, rather than every vote
count update. Stage-note closure/abstention status is public live text.

The parent may mount its `MafiaSoundscape` alongside this view. This module has
no audio imports, playback, cloud calls, generated media, or autoplay behavior.

### Styling / privacy / accessibility

All custom classes begin **`mafia-`**. The root is `.mafia-game` with
`data-stage` and `data-phase`, and `.mafia-night`/`.mafia-day`,
`.mafia-display`, `.mafia-finished` modifiers.

Useful hooks: `.mafia-stage`, `.mafia-manor`, `.mafia-stage-copy`,
`.mafia-announcement`, `.mafia-progress-panel`, `.mafia-roster`,
`.mafia-guest-fallen`, `.mafia-guest-winner`, `.mafia-private-panel`,
`.mafia-sealed-card`, `.mafia-private-card`, `.mafia-role-{role}`,
`.mafia-target`, `.mafia-target-selected`, `.mafia-casebook`,
`.mafia-ballot`, `.mafia-host-controls`, `.mafia-chronicle`.
Theme variables: `--mafia-ink`, `--mafia-muted`, `--mafia-gold`,
`--mafia-line`, `--mafia-surface`, `--mafia-sky`.

Private role/actions are not rendered until explicitly uncovered locally.
They hide on stage/phase/day/actor/connection-role changes, window blur,
pagehide, or tab hiding. The gate is keyed to the current identity/stage to
avoid a one-frame reveal when props switch. This is a local privacy aid, **not
screen-share detection**; a browser cannot reliably detect external mirroring.
Use the separately projected display connection for every shared screen.
The view has native buttons, pressed/expanded states, progressbar semantics,
live public announcements, visible keyboard focus, readable narrow layouts,
and reduced-motion support. The manor is decorative inline SVG; no asset fetch.

## Required restart/recovery contract

**Persist and restore the complete server-side `GameState` verbatim**, including
`phase`, `round`, `scores`, and `data`. `mafiaStateSchema` is exported for validating
the saved `data` (schema version 1). Saved secret state is server-only; never
broadcast it or reconstruct it from a public projection.

Preserve participant IDs/reconnect credentials, roles, alive flags, locked
decisions, doctor history, detective casebook, winner, and `awarded`. On restart:

1. Restore the existing state; **do not call `create` or reshuffle**.
2. **Exempt Mafia from any generic recovery that resets phase to briefing or
   starts a new round.** Resume the saved phase/stage, optionally with the
   enclosing room paused and a public recovery notice.
3. Keep the saved locks. A second Begin is rejected by persisted `started`,
   even if an incorrect generic recovery has changed the phase to briefing.
   In that case the parent must restore the original phase, not invoke Begin.
4. Reconnect devices using their original actor IDs. A reconnect does not
   generate a new seat or substitute for a missing decision.
5. Timer ownership remains with the parent. If resuming an expired deadline,
   dispatch at most one intentional `timeout` in host context, or pause and let
   the host continue. Do not replay timer events across successive stages;
   never use generic `reveal` as timeout resolution.

The module contains no process-local game secrets, intervals, or random choices
after creation, so JSON round-trip/resume preserves an incomplete night exactly.

## Validation (from `F:\game`, PowerShell)

```powershell
npx vitest run src\games\mafia
npx tsc --ignoreConfig --noEmit --target es2023 --lib es2023,dom --module esnext --moduleResolution bundler --strict --skipLibCheck --jsx react-jsx --allowArbitraryExtensions --types vite/client,node --noUnusedLocals --noUnusedParameters src\games\mafia\server.ts src\games\mafia\model.ts src\games\mafia\View.tsx src\games\mafia\server.test.ts src\games\mafia\views.test.ts src\games\mafia\view.browser.test.ts
npx oxlint src\games\mafia
```

Tests cover roster sizes/balance, supplied randomness, sealed briefing,
host/display privacy, frozen/rejoining seats, two-Mafia consensus and three-Mafia
majority, doctor saves/self-protection/consecutive-target limits, private
positive/negative detective findings and dead casebooks, tied/insufficient day
ballots, missing/disconnected actions, eliminated actor rejection, malformed and
stale commands, both factions winning at dawn/day boundaries, eliminated winner
awards, idempotent scoring, complete multi-day loops, JSON restart/resume,
and the phone/host/TV views.

The browser test uses the existing Playwright/esbuild dependencies and a local
Edge/Chromium executable (or `BROWSER_EXECUTABLE`). It skips only when no browser
is available. Its local HTTP server and uniquely named profile under this module
are closed/removed in `finally`; no shared app server or cloud service is used.
