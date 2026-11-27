# Couch Clues

`server.ts` exports `module: GameModule`; `View.tsx` exports the default React view. Includes 260 recognizable words, titles, people, and phrases. The original 170 classic words retain their IDs; 90 themed cards extend the bank.

Host lifecycle: `begin`, `timeout`, `reveal`, `next`.

During play, the host sends `correct` or `pass` with `{promptId: string}`, using the current projected opaque ID. Correct adds one point to the active team; either action immediately deals an unused word. Delayed retries for already used IDs do not score again. Timeout locks; reveal displays the turn history; next alternates teams and rotates the next guesser on that team, preserving scores.

The TV intentionally displays the current word behind the guesser. A participating host who is the guesser does **not** receive it on private controls. No connected guest phones are required. The guesser must face away from the TV.

`begin` requires briefing; `correct`/`pass` require playing; `timeout` accepts playing/locked; `reveal` accepts playing/locked/reveal; `next` requires reveal. Every new round returns to briefing.

The host may send `category {category}` in briefing: `mixed` (Everything shuffle, default), `classic` (Classic easy mix), `movies` (Movies & TV), `icons` (Pop culture icons), or `chaos` (Internet & everyday chaos). This filters the real server deck and persists between rounds. Seen IDs stay used across category changes; switching does not burn an unseen briefing card. An exhausted category produces a human-readable error instead of silently refilling. Finishing the last card, including by timeout, ends the game after reveal.

The projection contains `selectedCategory` and `categoryOptions: {id,label}[]`, never the bank. Saved states without a selection explicitly migrate to `mixed`. Render this View during briefing so its `Clue categories` choices and existing Begin control are available. Non-host choices are disabled; the server also enforces host/phase/category validation.

CSS hooks: `.clues-game`, `.clue-word`, `.clue-history`, `.private-prompt`, plus shared `.game-panel`, `.eyebrow`, `.score-list`, `.host-bar`, `.button`, `.primary`.
