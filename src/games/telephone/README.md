# Doodle Telephone

`server.ts` exports `module: GameModule`; `View.tsx` exports the default React view. Includes 80 original starter suggestions, from cozy absurdity to office and internet chaos. The first 48 IDs are unchanged. Cooperative: no scores.

The approved roster is frozen on create. Digital play needs 3–12 participants, each with a private device; the host laptop may be one device. Each person starts a chain with a typed phrase. For stage `s`, participant index `i` receives chain `(i - s + count) % count`. There are exactly `count` contributions per chain: phrase, drawing, description, drawing, and so on. Every participant contributes once to every chain; even rosters finish with a drawing, odd rosters with a description.

Host commands:

| Command            | Data / behavior                                            |
| ------------------ | ---------------------------------------------------------- |
| `mode`             | `{mode: 'digital' \| 'paper'}` in briefing                 |
| `begin`            | Begin simultaneous work                                    |
| `timeout`          | Lock without revealing or supplying missing entries        |
| `resume`           | Reopen an incomplete locked pass                           |
| `skip`             | `{playerId}` explicitly supplies one marked blank          |
| `skip-missing`     | Explicitly supplies marked blanks for every missing entry  |
| `advance`          | Pass after all entries are submitted or explicitly skipped |
| `reveal`           | Open gallery only after every pass completes               |
| `gallery-next`     | Next chain; on the last chain, finish the gallery          |
| `gallery-previous` | Revisit the previous chain                                 |
| `next`             | After the complete gallery, fresh round or final results   |
| `paper-pass`       | Confirm a physical clockwise sheet pass                    |
| `paper-complete`   | Confirm the final physical contribution                    |

Participant command: `submit {stage, kind: 'phrase' | 'description', text}` (1–200 characters), or `submit {stage, kind: 'drawing', strokes}` using the bounded ink format from drawing. Each participant submits once per stage; retries cannot replace accepted work. No one, including a non-playing host, receives chain history before reveal. A participant sees only their immediately previous step and a private initial starter suggestion.

Disconnects never silently remove participants or supply answers. The host can wait, resume, or explicitly skip; blanks are visible to the receiving player and marked in the gallery.

Paper mode supports 2–12 people and gives complete folding/passing rules. It does not collect pretend digital drawings: the final gallery prompts the room to unfold the actual sheets.

`begin` requires briefing; `submit` accepts playing (or harmless retries while locked); `timeout`, `skip`, `skip-missing` accept playing/locked; `resume` and `advance` require locked; `reveal` requires a complete chain; gallery commands and `next` require reveal. `paper-pass` requires playing; `paper-complete` accepts playing/locked only on the last contribution. Every new round returns to briefing.

## App integration and CSS hooks

The outer app must render this View during **briefing**: the digital/paper selector and full paper rules are here. The View supplies its own Begin button.

The room engine must allow opening telephone briefing with offline entries (or two paper players), rather than rejecting phone-free play before mode selection. The module enforces the digital participant minimum. Offline frozen participants remain visible; wait for them or explicitly supply blanks instead of silently removing them.

Owned CSS hooks: `.telephone-game`, `.telephone-submission`, `.telephone-previous`, `.telephone-paper-rules`, `.telephone-gallery`, `.telephone-story-strip`, `.telephone-story-card`. Shared hooks: `.game-panel`, `.choices`, `.eyebrow`, `.muted`, `.score-list`, `.answer-form`, `.host-bar`, `.button`, `.primary`, `.waiting`. Reused canvas hooks: `.ink-board`, `.ink-tools`. The gallery has local responsive grid/card styling; no global CSS is changed.
