# Guided fictional Mafia demo

This directory is an **opt-in demonstration adapter**, not a new game mode for
real players. It does not modify Mafia's rules, normal views, shared types,
engine, API, audio, or SDK integration.

## Exports

- `server.ts`: `demoCharacters: DemoCharacter[]` with seven
  `{ name, profile: { consent, nickname, snack, quirk } }` entries.
  Every character and profile is original fiction; no real guest list is used.
  `profile.consent` is true **only because these are fictional demonstration
  characters**, not permission to opt a real person in.
- `server.ts`:
  `stepDemoGame(module: GameModule, state: GameState, ctx: GameContext): GameState`.
  This is server-only and synchronous. It requires host authority **before**
  projecting or commanding, clones its input, and returns a new JSON-serializable
  state. There is no process-local progress, timer, random selection, or media.
- `DemoControls.tsx`: default `DemoControls(GameComponentProps)`, importing
  `demo.css`. Returns null unless `room.demo` is true and the game is Mafia.

Do not import `server.ts` into the production client. The UI obtains the cast
from its public frozen roster and `room.players`; it never reads private roles.

## Parent integration and isolation requirements

The helper cannot verify a stored-room flag through `GameContext`, which has no
such field. **The parent must enforce `StoredRoom.demo === true` before calling
it. Never route a real room through this adapter.**

Create a separate demo room with seven approved, connected, non-pending bot seats.
Use **fresh actual room player IDs**, not array positions or character names as
identity. Copy each fictional profile; do not attach the actual signed-in host's
name or personal profile to the fictional cast.

```ts
const players = demoCharacters.map((character, index) => ({
  id: makePlayerId(),
  name: character.name,
  profile: structuredClone(character.profile),
  bot: true,
  connected: true,
  approved: true,
  pending: false,
  team: index % 2,
}));
// The parent supplies its existing normal GameContext and calls mafia.create.
// The host may initially watch: role: "host", actor: null.
```

Mafia's real `create` freezes the supplied IDs and randomly assigns roles.
The adapter never assumes a cast member's role or a fixed ID. The default cast
has seven seats; the helper also works with other all-bot rosters accepted by
Mafia. It rejects any frozen seat that is human, missing, pending, or unapproved,
as well as duplicate context IDs. A nonparticipant human observer is not
simulated. The parent keeps bots connected; there are no fabricated phone
connections in this module.

Use the **real secret saved `GameState`**, not a `GameView`, when stepping.
Persist the returned state in the isolated demo room, then project separately
for each connection through the normal real Mafia module. Do not broadcast the
saved state or give role assignments to the story writer.

The real game may award points in **the demo game's own `scores`** at its normal
victory boundary. **Do not add those points, results, history, or wins to any real
room, account, guest, or leaderboard.** Reset starts a fresh isolated game.

### Wire commands handled by the parent

| UI command       | Payload                        | Required parent behavior                                                                                                                                                                                                                           |
| ---------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `room.demoNext`  | none                           | Host + stored demo flag. Call `stepDemoGame(realMafiaModule, savedState, hostContext)`, persist once, and publish normal per-role projections.                                                                                                     |
| `room.demoReset` | none                           | Host + demo flag. Cancel obsolete generation/narration, reset the isolated game/cast state and preview actor, and assign a fresh game `instanceId`. Never reset a real room or real score.                                                         |
| `room.demoActor` | `{ playerId: string \| null }` | Host + demo flag. Null means watch only. Otherwise require an approved frozen demo bot ID; allow eliminated characters for their private gallery. Change only this host connection's preview actor, never the TV's role or anyone else's identity. |

Preserve host authentication/authorization separately from the preview actor.
For a selected fictional character, use that existing bot as `ctx.actor` for the
host's normal `module.project`. `room.selfId` reflects that selection. Watch
mode uses null. The host's existing Mafia view then supplies the actual sealed
role card, legal action buttons, and fictional optional story card. Display
connections always retain display authority and receive no private actor view.

Render `DemoControls` alongside the existing Mafia view/soundscape; no edits to
that view are required here. Ordinary manual actions made while previewing a bot
are respected: the adapter skips `own.submitted` and never overwrites a decision.

### One click, one transition

```text
briefing -> begin / night_mafia
night_mafia -> fill Mafia choices -> night_doctor
night_doctor -> fill protection -> night_detective
night_detective -> fill investigation -> dawn
dawn -> discussion
discussion -> close discussion + open day_vote
day_vote -> fill ballots + resolve -> day_result (or victory / reveal)
day_result -> next night
victory / reveal -> results
results -> friendly "Reset the demo" error; no implicit new game
```

Already locked scenes advance once without resubmitting. A dead optional role's
locked window also advances once. Every automatic actor action uses that bot's
**current private projection** for role, life status, eligibility, submitted
status, and valid targets, then calls the supplied module's real command.

Automatic Mafia use one agreed, legal non-Mafia target, preferring a villager to
keep the special-role demonstration alive. A previously locked target guides
remaining Mafia choices. Conflicting or abstaining manual votes are not rewritten.
The doctor protects the actual attack target on night 1 when possible, showing a
save. On later nights they choose a different legal target, avoiding the attack
victim where possible. The detective checks a living Mafia. Town voters choose
a Mafia; Mafia voters choose a town guest. Normal seven-bot play demonstrates a
saved first dawn, an elimination, a second night/dawn, then a village victory.
Manual choices may change that story; actual rules always take precedence.

For the first-night save the server-only adapter reads the saved `mafiaVotes`
record to determine the real majority target, including manual choices. It does
not persist a duplicate secret plan, invent a save, modify roles, read another
person's device, or expose those votes to the UI/AI. The real module still checks
every target and resolves all attacks, protections, investigations, and wins.

## Story / narration / atmosphere coordination

The parent owns all generation, narration, music, effects, and audio permission.
This module sends **no SDK/cloud request and plays no media**. Enable sound using
the existing soundscape's control. There is no autoplay or timed scene stepping.

After a committed public cue change, the parent can use its existing story/audio
pipeline. Pass the current instance-aware `storyCue(game)` key into `RoomStory`,
and preserve `game.instanceId` in the projected room view. Reset's new instance
must invalidate an old scene even when day/stage/narration strings are identical.
The writer receives only its existing public cue and consented fictional cast
profiles—never private projections, saved votes, or hidden role assignments.

When AI storytelling is available/enabled, Next waits while generation is running
or the story key differs from the exact current cue. This includes the briefing:
the parent auto-generates the opening when creating the demo. There is no bypass
that skips an in-flight opening. Switching AI off, or AI being unavailable, permits
the built-in experience. A safe AI error notice points the host to the existing
retry/off story controls; raw service errors are never shown. A matching-cue error
does not itself block manual progress, since built-in narration remains usable.

Next is disabled at results and while paused. **Reset is always enabled for the
host**, including generation, mismatches, errors, pause, and results. The parent
must allow this recovery command rather than apply a blanket paused-room block.
The UI does not claim playback has finished: the host listens, then chooses Next.

All roles see a clear fictional-demo notice/status. Only hosts see navigation and
the preview selector. Options are frozen approved bot names/IDs only, never role
labels. No control renders private role/target/casebook/profile data.

## Cast

- Aster Clockwell — Captain Clockwork; cinnamon cloud biscuits; interviews clocks.
- Brindle Moonwhistle — The Velvet Biscuit; midnight marmalade toast; indoor-fog umbrella.
- Clover Quillwick — Professor Plot Twist; rosemary star crackers; imaginary napkin footnotes.
- Dorian Teacup — Duke of Teaspoons; pocket lemon tarts; spoon alibis.
- Esme Velvetfern — Lady Lantern; caramel constellation popcorn; fictional-duke candle names.
- Finch Candlewick — Baron Breadcrumb; smoked paprika pretzels; imaginary door keys.
- Gilda Starspoon — Madam Moonbeam; chocolate pear moons; applauds creaking floorboards.

Full original profile wording is in `demoCharacters`.

## CSS / accessibility

All hooks begin `mafia-demo-`: root `.mafia-demo-controls`, modifiers
`.mafia-demo-host` / `.mafia-demo-spectator`, `.mafia-demo-status`,
`.mafia-demo-navigation`, `.mafia-demo-next`, `.mafia-demo-reset`,
`.mafia-demo-preview`. Gold controls and purple focus rings work independently
of the regular Mafia view's CSS. Layout stacks on phones, respects reduced motion,
labels the native selector, and links disabled-Next reasoning to the live status.

## Validation from `F:\game` (PowerShell)

```powershell
npx vitest run src\games\mafia\demo
npx tsc --ignoreConfig --noEmit --target es2023 --lib es2023,dom --module esnext --moduleResolution bundler --strict --skipLibCheck --jsx react-jsx --allowArbitraryExtensions --types vite/client,node --noUnusedLocals --noUnusedParameters src\games\mafia\demo\server.ts src\games\mafia\demo\DemoControls.tsx src\games\mafia\demo\server.test.ts src\games\mafia\demo\controls.test.ts
npx oxlint src\games\mafia\demo
# Existing, untouched real-game regression files:
npx vitest run src\games\mafia\server.test.ts src\games\mafia\views.test.ts src\games\mafia\view.browser.test.ts
```

Focused tests cover complete multi-day 6/7/8-bot games, randomized role placement,
legal private projections for every generated command, the saved first-night
victim after JSON restart, preservation of manual decisions, exactly-one-stage
advancement, host-only authority, human-seat rejection, input immutability,
score isolation boundaries, public/host controls, scene-key waits, AI recovery,
results/reset handling, and privacy.
