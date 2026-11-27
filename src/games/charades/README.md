# Spotlight Charades

`server.ts` exports `module: GameModule`; `View.tsx` exports the default React view. Includes 160 original, clean, performable prompts. The original 96 retain their IDs.

Host lifecycle: `begin`, `timeout`, `reveal`, `next`.

- `correct {promptId}`: score one for the active team and deal an unused prompt.
- `pass {promptId}`: deal an unused prompt without a penalty.
- `laptop-reveal {visible: boolean}`: explicitly show/hide the private laptop prompt for the actor. Never changes the TV payload.

Use the projected opaque `promptId`; retries for already used prompts do not score again. Actor-only laptop access resets after every correct/pass and on timeout. After Begin, an approved active actor, including a playing host, receives their own prompt privately without opting in as facilitator. Briefing prompts remain hidden from everyone while categories can still change. Other players and the TV receive no acting prompt until reveal. Teams alternate each round; actors rotate in each team's roster order. No guest phones are required.

`begin` requires briefing; `correct`/`pass` require playing; `laptop-reveal` and `timeout` accept playing/locked; `reveal` accepts playing/locked/reveal; `next` requires reveal. Every new round returns to briefing. There are no mandatory briefing setup controls; the explicit laptop reveal is available after Begin.

Optional host-only briefing command: `category {category}` with `mixed` (Everything shuffle, default), `classic` (Classic easy mix), `movies` (Movie night), `chaos` (Internet & everyday chaos), or `actions` (Actions & awkward moments). The selected server deck persists between rounds. Previously seen IDs never repeat across categories; an unseen briefing card is released when switching. Exhausted categories are rejected without changing state; playing or timing out the last available card ends cleanly after reveal.

The projection adds `selectedCategory` and public `categoryOptions: {id,label}[]`. Saved states missing the field explicitly migrate to `mixed`. Render this View during briefing for the `Acting categories` choices and its own Begin control. Guests see disabled choices; server validation independently rejects unauthorized, invalid, and out-of-phase commands.

CSS hooks: `.charades-game`, `.actor-laptop-controls`, `.charades-history`, `.private-prompt`, plus shared `.game-panel`, `.eyebrow`, `.score-list`, `.host-bar`, `.button`, `.primary`, `.waiting`.
