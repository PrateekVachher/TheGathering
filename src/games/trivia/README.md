# Private-answer games integration

Every listed folder exports `module` from `server.ts` and a default `GameComponentProps` component from `View.tsx`. Never import a `server.ts`, `content.ts`, or `server-core.ts` into the browser entry graph. The reusable browser-only pieces live in `TeamQuizView.tsx` and `useTeam.ts`.

## Lifecycle and teams

All seven modules start in `briefing`, round 1, with three configurable rounds. The host can issue `begin`, `timeout`, `reveal`, and `next`. Timeout locks without exposing the key. Reveal scores once. Next starts a new, nonrepeated prompt, retaining scores, or enters `results` after the configured final round. Prompt exhaustion starts a clearly flagged fresh shuffle. Team score keys are `team:0` and `team:1`.

Team commands accept `team: 0 | 1`. An active player can only act for their own team. Host-assisted commands may select either team; the UI initially selects the host's roster team, otherwise team zero. Display clients cannot submit. Host-assisted spoken/paper entry is explicitly trust-based.

Private simultaneous submissions remain hidden from opponents and the playing host until lock. The playing host's own team answer may appear in its projection, never the opposing answer. At lock, the host receives the two submissions for adjudication, not the answer key. Shared display/players see all answers only at reveal.

## Additional commands

- **trivia / emoji / picture:** `submit {answer,team}`; host-only `accept {team,correct:boolean}` after lock or reveal. Post-reveal corrections apply score deltas, not duplicate awards.
- **spelling:** the same commands, plus host-only `spoken {team,correct:boolean}` during play to record moderator-judged spoken spelling. A submitted spelling cannot be replaced.
- **categories:** `submit {team,answers:string[]}` with one entry per category, including blanks. Host-only `judge {team,index,valid:boolean}` and `duplicate {index,duplicate:boolean}` after lock/reveal. Normalized cross-team duplicates in the same category, repeats within a sheet, blanks, and wrong initial letters never score. Semantic duplicates zero both entries.
- **connections:** `check {team,words:string[4]}` provides private retry feedback without locking. `submit {team,groups:string[4][4]}` locks a full partition using every word exactly once. Host-only `hint {}` shares the next of four graduated connection hints. One point per correct locked group.
- **feud:** `guess {team,answer}` (also accepts `submit`) from the controlling team's rotating captain or host. Three strikes trigger one opposing-team steal. Host-only `accept {}` accepts only the last unmatched guess as an explicit **five-point house alternative**, removes its strike, and never exposes other key entries. A successful steal takes the accumulated bank. Control alternates between rounds; printed house-board points total 100. These are not survey results.

## Asset handoff

- **Spelling:** 52 opaque-name WAV files are packaged in `assets\spelling`. Serve this directory's `*.wav` at `/audio/spelling/{id}.wav`. Do not expose spelling content as a public JSON word list. `review.json` contains voice/structural-review metadata only, no words. Regenerate on Windows with `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\prepare-spelling.ps1`. The script uses an existing US-English SAPI voice and makes no machine-wide changes. WAV headers, duration, and non-silent samples are tested; a human listening pass is still recommended before the event. Playback requires an explicit button gesture. Missing audio never exposes the answer: pause, retry, use a separately prepared non-playing moderator, or score neither team.
- **Picture:** imports only the primary-owned `src\server\picture-bank.ts` export `pictures`. The module retains `data.pictureId` and `data.answer` server-side. Its projection sends the opaque ID and `/image?full=0`; at reveal it sends `/image?full=1`, answer, credit, and source. The view prepends `/api/rooms/{room.code}`. The primary-owned endpoint must authorize phase and crop/full access.

## Content and validation

Supply: 50 original house boards, 150 sourced trivia questions, 35 feasible letter/category sheets, 52 spelling words, 12 disjoint 16-word grids, and 90 original emoji clues. New content is appended without renumbering existing IDs or changing classic answers. Picture supply comes from the primary-owned licensed bank. Trivia source metadata is server-only.

New Pop Quiz rounds span Movie night, TV comfort zone, Playlist favorites, Gaming & cozy worlds, Internet & digital life, and Sports night. Their original questions use stable facts checked against Pixar, Netflix, Nintendo, Mojang, The Tetris Company, artist/publisher sites, the Recording Academy, MDN, the Python Software Foundation, the NFL, Olympics, Wimbledon, and Britannica. Each private question has its canonical answer, curated aliases, publisher, source URL, and checked date. No category picker is added to Pop Quiz.

Bluff Club now has 50 facts, including sourced pop culture, gaming, animal oddities, and digital history; Predict the Room has 60 distinct choices. Their existing zero-based IDs are unchanged. Source verification is author-time, not a network dependency during play.

Run the seven owned suites with:

```powershell
npm test -- src\games\feud src\games\trivia src\games\categories src\games\spelling src\games\connections src\games\emoji src\games\picture
npm run typecheck
```

## Premium styling hooks

Shared helpers already supply `game-panel`, `answer-form`, `host-bar`, `waiting`, `button`, `primary`, `score-list`, and `muted`. Game-specific hooks:

- Shared team quiz: `team-selector`, `quiz-prompt`, `team-progress`, `answer-reveal`, `eyebrow`.
- Feud: `feud-question`, `feud-status`, `feud-strikes`, `feud-board`, `feud-slot`, `revealed`, `feud-number`, `feud-points`.
- Categories: `category-letter`, `category-sheet`, `category-list`, `category-comparison`.
- Spelling: `spelling-stage`, `audio-play`.
- Connections: `connection-builder`, `word-grid`, `word-tile`, `selected`, `button-row`, `connection-solutions`, `connection-group`.
- Emoji: `emoji-clue`.
- Picture: `picture-mystery`, `is-revealed`.

Lists, fieldsets, legends, labels, summaries, figures, and status/alert regions remain semantic HTML; no per-game CSS overrides are required.

## Delivered file map

All paths below are relative to the project root:

```text
src\games\feud\content.ts
src\games\feud\server.ts
src\games\feud\View.tsx
src\games\feud\server.test.ts
src\games\trivia\content.ts
src\games\trivia\server.ts
src\games\trivia\server-core.ts
src\games\trivia\View.tsx
src\games\trivia\TeamQuizView.tsx
src\games\trivia\useTeam.ts
src\games\trivia\test-kit.ts
src\games\trivia\server.test.ts
src\games\trivia\views.test.ts
src\games\trivia\README.md
src\games\categories\content.ts
src\games\categories\server.ts
src\games\categories\View.tsx
src\games\categories\server.test.ts
src\games\spelling\content.ts
src\games\spelling\server.ts
src\games\spelling\View.tsx
src\games\spelling\server.test.ts
src\games\connections\content.ts
src\games\connections\server.ts
src\games\connections\View.tsx
src\games\connections\server.test.ts
src\games\emoji\content.ts
src\games\emoji\server.ts
src\games\emoji\View.tsx
src\games\emoji\server.test.ts
src\games\picture\server.ts
src\games\picture\View.tsx
src\games\picture\server.test.ts
scripts\prepare-spelling.ps1
assets\spelling\review.json
assets\spelling\{52 opaque ids listed in review.json}.wav
```

Content expansion validation: **11 test files / 87 tests passed** across the changed games, including real server rounds for every trivia/emoji answer and alias, every new Feud alias, all category-sheet examples, all prediction choices, all new Bluff facts, and every selectable clue/acting deck through exhaustion. Category tests cover permissions, phase errors, saved mixed-state migration, cross-category no-repeat behavior, last-card timeouts, disabled guest pickers, and briefing privacy. Strict TypeScript and scoped oxlint pass. Browser integration belongs to the outer app; no asset regeneration, new games, or infrastructure changes are needed.
