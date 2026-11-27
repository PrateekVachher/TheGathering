# Party Feud hosting modes

New games default to `master`. Saved games missing `mode` are read as `player`
so a playing host never unexpectedly receives the answer key. The selected mode
persists across rounds.

Parent engine integration: interrupted-round recovery calls `module.create`
to replace the saved round. After creating that fresh state, preserve Feud's
saved mode with `old.data.mode === "master" ? "master" : "player"`. Otherwise
restarting an interrupted player-mode/legacy game would change it to master.
This recovery path is outside the Feud module's owned files.

The briefing View owns the mode chooser and the HostBar **Let’s play** button.
Mount it during briefing as well as gameplay. Chooser labels:

- **Game master (private answer key)**
- **Host plays too (answers hidden)**

## Host commands

- `set-mode { mode: "master" | "player" }`: host, briefing only.
- `select-team { team: 0 | 1 }`: host, playing master mode, no pending steal.
- `reveal-answer { index, promptId }`: host, playing master mode.
- `strike { promptId }`: host, playing master mode.

`promptId` must match projected `data.itemId`. Indexes are zero-based. Repeating
a revealed slot during play does nothing; no points can be added twice.
Commands after the board locks return a human-readable phase error.

The private host panel is **Private game-master board — host only**. Team
buttons sit under **Active team**. Answer buttons show each answer, its points,
and **Tap to reveal & bank**; used buttons become disabled with **Revealed**.
The wrong-answer button is **Strike**, or **Strike — steal failed** during a steal.
No typed guesses or guest phones are required in master mode.

## Projection and audio

`data.mode` is public. In master mode `data.roundBanks` is a public two-number
array, and `data.bank` is their combined total.

Only the master host receives `data.gmBoard`, an array of
`{ index, answer, points, revealed }`. It never contains aliases. Display and
player projections, and every player-mode projection including the host,
omit that key entirely. Briefing shows no answer labels even for the master.

`data.board` retains its existing public `{ index, answer, points, matched }`
shape. Unrevealed labels stay empty until their individual tap or Reveal round.
Audio/TTS must continue to consume the display projection/public board, not
the host's private `gmBoard`.

## Master-mode scoring

Each answer tap immediately reveals that TV slot and adds its printed points
only to the currently selected team's round bank. Changing teams moves no
points and does not reset the round's shared strike count.

Without a steal, **Reveal round** commits each team's own bank to its score;
`winner` remains `-1` because there is no single round winner.

The third strike makes the team just at the board the defender and opens one
attempt for the opposing team. Team switching is disabled during that attempt:

- A new correct answer adds its points to the stealing team's bank and wins
  the combined bank for that team.
- Strike loses the attempt and returns the combined bank to the defender.
- Ending/revealing a pending steal without an attempt also awards the combined
  bank to the defender.

Round-bank displays retain the earned breakdown after a steal; the winner text
reports who receives the combined total. No scores are committed until
**Reveal round**. Revealing hidden remaining answers at round-end adds no points.
Repeated round reveals do not reapply scoring. **Next round** preserves scores
and mode while resetting both banks, revealed slots, strikes and steal state.

Use the existing engine `room.adjust { key: "team:0" | "team:1", delta }`
for explicit score corrections; Feud never re-scores over those adjustments.
Player mode retains the original captain/typed-guess, shared-bank,
three-strike/steal and +5 accepted-alternative rules.

## Checks

```powershell
npm test -- src\games\feud\server.test.ts
npm run typecheck
npm run lint -- src\games\feud\server.ts src\games\feud\View.tsx src\games\feud\server.test.ts
```
