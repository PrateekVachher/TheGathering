# Heads Up! — celebrity faces

Light-only, clean pop-culture team game for a room of adults. Real licensed
photographs, not generated faces or word-only cards. Four named categories.
**Hollywood icons**, **Music superstars** and **Sports legends** each keep their
eight specialty faces. **General · pop culture & public figures** mixes every
specialty with ten additional recognizable politics, royalty, TV and online
personalities. A person has one opaque ID, even when available in both a
specialty and General.
The host picks a category in **the module's briefing View**, then starts a
60-second turn (engine owns the timer). Correct adds one point to the active
team and deals an unseen face; Pass deals an unseen face without a penalty.
The guesser faces their teammates with the TV behind them. No names, initials
or spelling clues. Teams alternate; the approved roster rotates guessers on
each team's successive turns. The host can be a guesser, including without a
connected phone.

## Integration contract

- Server: `src\games\headsup\server.ts` exports `module: GameModule`,
  `getCelebrityPhoto(state, promptId?)`, and `celebrityCredits`.
- Client: default export from `src\games\headsup\View.tsx`
  (`GameComponentProps`). Imports its own light-only `headsup.css`.
- Server-only content: `src\games\headsup\content.ts`. Never import it into a
  client entry. The View gets category labels/counts and allowlisted face data
  only from `module.project`.
- Bundled files: `assets\celebrities\manifest.json`, opaque `<16 hex>.jpg`
  filenames and `assets\celebrities\CREDITS.md`. Retain this directory in the
  deployment artifact. Paths resolve from the repository/deployment root,
  matching the existing picture-bank convention.
- Manifest fields: `id`, `name`, `categoryId`, `file`, `credit`, `author`,
  `license`, `licenseUrl`, `source`, `originalUrl`, `title`, `wikidata`,
  `width`, `height`, `changes`.
- `celebrityCredits` is `{ id, credit, source }[]` for the shared `/api/credits`.
- Endpoint: `/api/rooms/:code/celebrity-photo?prompt=<opaque ID>`.
  After the existing room-access check, pass the query ID to
  `getCelebrityPhoto(state, promptId)` and send its resolved `file` path;
  return 404 on `null`. With no second argument the helper returns only the
  current card. A provided ID may resolve a scored/passed card **only after
  reveal/results**, enabling recap thumbnails. Undealt cards, prior rounds,
  arbitrary paths, and all briefing photos are denied.
- These photos are deliberately visible to the room on the TV; this is not a
  security-secret image channel. Keep screens behind the guesser, avoid mirror
  reflections, and never mirror a guessing host's private screen as the TV.
  Their projected phone/host data contains no name, photo ID, credit, source
  or history before reveal. The score-control `promptId` is opaque.
- Parent integration owns the `headsup` GameId, server/client registration,
  game catalog, room route, credits aggregation, module-View briefing
  rendering, and engine default timer. No deployment configuration changes
  are included here.

## Commands and lifecycle

Every command is host-only. `category { categoryId }` is briefing-only and
accepts `hollywood`, `music`, `sports`, `general`. The former `global` ID is an
explicit compatibility alias to `general` when parsing saved state or a stale
controller command; it is never advertised as a category. If an interrupted
old turn refers to a now-retired portrait, the View explains that Pass draws a
fresh face, or Reveal finishes the turn. `begin` deals the first card.
`correct { promptId }` / `pass { promptId }` are playing-only. Repeated already
dealt IDs are ignored without scoring or dealing again; unknown IDs fail.
`timeout` locks, `reveal` reveals, `next` creates a fresh briefing or reaches
results after three rounds. The host may reveal early to finish a turn.
Scores and the session's used IDs survive category/round changes. Playing a
face in General also consumes it in its specialty, and vice versa.

A category is never recycled. Its last card's outcome is retained, scoring is
locked and exhaustion is explicit; next round selects a category with unseen
faces. The host can also choose any nonempty category. A fully played bank
finishes after reveal or reports clearly at creation; start a fresh session to
refill it. Pending/unapproved players cannot be guessers or read live cards.

## Assets and validation

The shipped bank has **34 unique portraits** (5.52 MiB total JPEG payload):
12 CC BY, 15 CC BY-SA and 7 public-domain images. General contains all 34;
the three specialty categories each contain eight. Its ten General-only
additions are Barack Obama, Donald Trump, Joe Biden, Kamala Harris, Elizabeth II,
Oprah Winfrey, Gordon Ramsay, David Attenborough, Kim Kardashian and MrBeast.
Clues remain factual and friendly, without political opinions or gossip.
The old dedicated Bollywood category and its eight assets have been removed.

The refreshed General-only contact sheet was visually inspected: each new
portrait has a large, recognizable face. The specialty sheets retain their
previously reviewed photographs. The General contact sheet covers only the
ten additions; its in-game pool also includes all three specialty sheets.
Elizabeth II and David Attenborough's default Wikidata photos were rejected
because their OGL license is outside this bank's allowlist, and Kim Kardashian's
default was replaced because it was undersized. The pinned replacements use
public-domain or CC BY-SA photographs.

Run `python scripts\prepare-celebrities.py` to reproduce/download portraits.
This is preparation only: gameplay makes no outside network requests.
The script uses Wikidata P18 and Commons image metadata, verifies an allowed
PD/CC0/CC BY/CC BY-SA license and attribution, caches responses under
`assets\celebrities\.cache`, paces requests and retries 429s. It converts and
resizes JPEGs (and records any explicit crops); source author, license links,
changes and source pages remain in the manifest and local credits.
Known source crop/edit credits and original-file references are preserved,
including the Commons permission ticket for the original MrBeast photo.
Share-alike image adaptations remain under the individual source license.
Published source filenames are pinned by the manifest on subsequent runs;
explicit overrides replace them. An interrupted preparation keeps the previous
manifest. Valid unchanged bundled portraits are reused without redownloading;
new and replacement images are checked against Commons metadata. Cached
downloads are preparation-only and need not ship.

Always visually inspect every `contact-sheet-*.jpg` after sourcing: one
recognizable, clear person per portrait. Replace unsuitable Commons files
with the script's `FILE_OVERRIDES`; never substitute initials or unlicensed
headshots. Contact sheets and metadata are not public static client files.

Focused checks:

```powershell
npx vitest run src\games\headsup
npx oxlint src\games\headsup
npx tsc --project src\games\headsup\tsconfig.json --noEmit
```

The asset test decodes every bundled JPEG using the existing Python/Pillow
installation. Tests cover category selection, complete lifecycle, team scoring,
idempotent cards, exhaustion, guesser rotation, permissions, stale commands,
projection secrecy, TV photos, private host rendering and media allowlists,
General aggregation and cross-category no-repeat behavior, and legacy category
aliases/retired cards.
The browser test uses the existing Edge/Chromium installation to click through
category selection, real portrait loading, correct/pass, private host and recap.
