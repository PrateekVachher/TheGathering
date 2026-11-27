# Draw Together

`server.ts` exports `module: GameModule`; `View.tsx` exports the default React view. The 160 original prompts stay server-side. The first 96 IDs are unchanged; additions mix everyday chaos, food, fantasy, and easy-to-draw visual jokes.

Common host lifecycle: `begin`, `timeout`, `reveal`, `next`. Each new round returns to briefing. Timeout closes guesses without revealing the prompt. Correct calls earn one point, once per team; calls within 1.5 seconds of the first accepted call may tie.

Commands:

| Command         | Data                                            | Permission                                                                        |
| --------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| `mode`          | `{mode: 'digital' \| 'paper'}`                  | Host, briefing                                                                    |
| `take-drawing`  | `{promptId: string, drawerId: string}`          | Approved team controller, briefing/playing, digital; takes over only its own team |
| `stroke`        | `{stroke: {id, color, width, points: [{x,y}]}}` | Active drawer, playing, digital                                                   |
| `undo`, `clear` | None                                            | Active drawer, playing, digital                                                   |
| `guess`         | `{answer: string}`                              | Approved team guesser, not drawer                                                 |
| `correct`       | `{team: 0 \| 1, promptId: string}`              | Host; use current projected opaque ID                                             |
| `paper-peek`    | `{team: 0 \| 1, visible: boolean}`              | Host, explicit private laptop handoff, paper                                      |
| `facilitator`   | `{enabled: boolean}`                            | Host, explicit non-guessing facilitator, paper                                    |

Digital play needs only one connected drawing device per team. An active host laptop counts as its player's device; teammates without phones guess aloud and the host marks Correct. Auto-selection rotates among connected teammates, not offline roster entries. A teammate can choose **Use this device to draw** to take over their own team's existing canvas. Only the current drawer can edit; former drawers cannot submit phone guesses for the same prompt. Takeovers include the current drawer ID and prompt ID so a stale request cannot replace a newer device choice.

The TV receives both live canvases and displays them side by side, including before reveal. The secret prompt stays drawer-only; phones still receive just their team's ink. Revealing shows the prompt and the final two-canvas gallery. Legacy rounds without the prompt-viewer list remain readable, and a takeover records the previous drawer before granting new access.

The outer app must render this View during **briefing**, not replace it with a generic Begin screen. That is where the host selects paper mode and can hand off the private laptop prompt. The View already supplies its own Begin button.

Ink is limited to 80 strokes of 100 normalized points, three-decimal coordinates in `[0,1]`, colors `#35243d`, `#cc594d`, `#357b78`, `#7255a3`, `#b88018`, and integer widths 1–12. Stroke IDs are 1–64 characters. `Canvas.tsx` sends completed pointer/touch strokes, not movement events. Telephone reuses this canvas and validated ink format. A full normal phone drawing fits below the existing 256 KB transport limit. Guesses contain 1–160 trimmed characters.

## CSS hooks

Owned: `.drawing-game`, `.drawing-progress`, `.private-prompt`, `.paper-controls`, `.ink-board`, `.ink-tools`.

Shared UI hooks used: `.game-panel`, `.choices`, `.eyebrow`, `.muted`, `.answer-form`, `.host-bar`, `.button`, `.primary`, `.waiting`, `.score-list`. The real canvas and toolbar have local sizing/touch styles; no global styles are edited.

Run all four game suites:

```powershell
npm test -- src\games\drawing src\games\clues src\games\telephone src\games\charades
```

The browser test uses installed Edge or Playwright Chromium, or `BROWSER_EXECUTABLE`. It skips when no browser exists and removes its isolated project-local profile afterward.
