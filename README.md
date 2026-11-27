# The Gathering

One permanent shared party with seventeen TV-and-phone games, a full-resolution shared camera, a MusicQuizly launcher, private controllers, and optional Azure neural speech.

Live app: https://gathering-obrvwrogpvyda.azurewebsites.net

## Play

1. Open the app. Everyone sees the same saved gathering; there is no party to create or code to remember. Watch immediately, or choose **Join in** and pick your name for private phone controls.
2. The owner opens the private host link from `.deploy\camera-management.json`, or chooses **Host controls** and enters a saved recovery key. That browser remembers host access. Choose your name under **I'm playing as** if you want to participate.
3. Use **Randomize teams** for balanced teams. Open **TV** (`/tv`) in a separate window; extend the laptop display instead of mirroring private host controls. The invitation QR takes guests directly to name selection.
4. Choose a game, timer, and round count. Host controls stay private. Guests join without approval but cannot take over an already claimed phone identity.

**Draw Together** shows both canvases live, side by side on the TV. Only one drawing device is needed per team; other teammates can guess aloud without phones. Drawers are chosen from connected devices, and any teammate can select **Use this device to draw** to take over their team's existing canvas. Only the active drawer can edit; current and former drawers cannot submit phone guesses for that round. The secret prompt stays off the TV until reveal.

The gathering, roster, standings and saved player/host credentials survive refresh and restart. The shared party does not expire. Old isolated records remain internal compatibility/testing data and keep their old expiry. Host-led games do not require phones; drawing and telephone also provide paper modes.

### Shared disposable camera

Use **Camera** from the app header, or open `/camera`. It opens separately so the party stays open. Anyone who opens the app can view, take, upload and download photos; no game, name or account is required. Photos appear immediately in one global album and stay until the owner deletes them.

**Take a photo** uses the phone's native camera; **Add photos** accepts original library files. The app preserves every uploaded original byte, resolution, format and embedded metadata. Only browsing previews are resized and cleaned. JPG, PNG, WebP, HEIC and AVIF files up to 100 MB each are accepted; a format without a usable preview still has its original download. Keep the camera tab open until saving finishes. Retry uses the same upload ID and cannot duplicate or overwrite a committed original.

Download individual originals or the **whole-album ZIP**, including photos beyond the currently loaded gallery page. Both downloads stream without buffering the entire album in server memory. `X-Original-SHA256` on individual downloads identifies the original's checksum. Images are never sent to the story/AI service.

Only the separate private management key can delete originals. `.deploy\camera-management.json` contains private host and photo-management links; keep it private and out of Git. The photo-management URL unlocks owner controls, individual deletion, unfinished-save/deletion cleanup and **Clear shared album**. A game-host recovery key alone does not grant photo deletion. The deployment script preserves existing ownership instead of generating a new key on every release.

Photos use the existing storage account's private `camera-photos` container; the app exposes the public album, not anonymous Blob URLs. This is separate from old 48-hour game records. Original-file storage and transfers consume the existing account's storage/bandwidth; there is no new database or App Service.

### Spelling Showdown

The speller faces away from the TV. The TV and host display the word; the host selects the speller's team and taps **Correct spelling (+1)** or **Wrong spelling (0)**. Each decision scores once and reveals immediately. The next word waits in briefing so the next speller can get ready. Guest phones do not show the word before judging and cannot submit typed spellings. Pronunciation, definition and example-sentence controls remain available.

**MusicQuizly** appears on the home and lounge game menus. It opens https://www.musicquizly.com/ in a separate tab for its song-guessing game. Create a room there, choose a playlist, and share its own join code. Its players, playback, settings, and scoring are managed by MusicQuizly, not synchronized with The Gathering. No song recordings are copied or rehosted here.

The shared party starts with eight guests, including Nick. Host roster edits are saved for everyone. Individual games support up to twelve named players; spectators and camera visitors do not need a player slot. The old browser starting-roster preferences remain available only in the isolated development interface.

### Buzz Battle

Every teammate can use a phone buzzer within the existing 12-person room limit. Connect at least one phone on each team, pick **Surprise me** or a category, and start. The first buzz **received by the server** locks the floor for that team and stops the question timer; phone/network delays can affect the race. Answer aloud and let the host mark **Correct (+100)** or **Wrong (-50)**. A miss locks out that whole team for this question and reopens only the opposition's buzzers. Both teams missing, the timer expiring, or the host skipping reveals the answer. Negative scores are allowed.

The prepared bank has 224 questions: 24 mental-maths questions, 16 riddles, all 34 licensed famous faces, and the 150-question trivia bank. The mixed deck chooses question kinds evenly instead of letting the larger trivia bank dominate. The host can change categories between questions. Unseen questions are preferred; exhaustion is announced before reshuffling.

Keep the host console private: it has an optional spoiler answer key for judging spoken variants. Phones and TV receive no answer or identifying photo credit until reveal. Enable original buzzer/answer effects on either the TV or host, not both. The accepted buzz, penalties and scores survive restart; open buzzers resume paused for the host to continue.

### Guided Mafia demo

Choose **Try a private Mafia practice demo** in the shared lounge. It opens a separate, clearly labeled sandbox with seven fictional simulated players, not the shared guest list. Enable sound, listen to the opening, then use **Next demo scene** to see real night actions, a save, investigation, discussion, votes, and a faction victory. **Preview a role** shows a selected simulated player's normal private view; **Reset demo** starts over. Live AI narration/effects use the same production pipeline. The demo never changes a real room or the browser's saved people.

Use Chrome or Edge for the TV's full layered soundscape. Phone controllers also support Safari. Browsers without Web Audio explicitly use narration-only audio rather than blocking gameplay or silently pretending to play effects.

**Midnight at the Manor** is classic Mafia for 6-12 players in the app's light theme. Everyone uses a private controller; the host console can be the host player's device. Roles stay randomly assigned and secret. The narrator explicitly calls “Mafia, look at your screen,” then doctor and detective, with the same instructions on screen. Eliminated players spectate.

Players can optionally contribute a story nickname, favourite snack, and harmless/fictitious quirk. Explicitly consent to having these details used in the story and narration; leaving the card blank does not stop anyone playing. Only opted-in cards and public events go to the story writer, never living secret roles or private actions.

The host can choose **Story theme**, **Story location**, and optional world details, then **Build our story**. The AI grounds the opening and subsequent narration in that world, rather than always using a literal manor. These public settings survive story toggles, new Mafia games, demo resets, and restart recovery. Changing the setting replaces old story history and invalidates in-flight paragraphs without changing roles, actions, or rules.

GitHub Copilot SDK routes directly to the configured Foundry `gpt-5.6-luna` deployment through Azure identity, with all tools disabled. At public scene changes it writes the ongoing story and chooses bounded music, voice-delivery, and timed effect presets. Game rules, votes, role assignments, and outcomes remain deterministic. This reacts to game events, not microphone monitoring. Late AI replies cannot overwrite a newer scene.

Music crossfades, narration ducking, mute/replay, and effects controls are included. Mafia and Party Feud use only Azure narration; the built-in narrator choices are removed. A room has one audio-owning screen, so enabling audio on the TV stops it on the host screen or another display. Scene narration plays once, ignores ordinary state updates, and cancels obsolete requests. Failures are visible; use Replay or the on-screen instructions.

Mafia uses Ava HD Omni with curious, secretive, or happy delivery; Party Feud uses an excited Andrew HD Omni host. HD expression tags control delivery without artificial pitch shifts. Music starts at 40%, effects are boosted, and music still ducks during speech. Spelling keeps its deliberately clear pronunciation voice.

Instrumental Mafia loops live only in `public\audio\mafia\music`; spoken scene files and their obsolete generator have been removed. This prevents a narration file named `night.wav` from overwriting the looping night score.

Other games: Celebrity Heads Up, Party Feud, Pop Quiz, Category Clash, Draw Together, Couch Clues, Spelling Showdown, Word Connections, Emoji Decoder, What Is That?, Doodle Telephone, The Missing Ingredient, Spotlight Charades, Bluff Club, and Predict the Room. Pass the Thanks has been removed. The collection covers movies, music, gaming, sports, travel, and everyday knowledge rather than requiring a Thanksgiving theme.

**Party Feud** defaults to **Game master (private answer key)**. The host sees every prepared answer; the TV and phones see only revealed slots. Choose the active team, then tap an answer to reveal it and add its house points to that team's round bank. Mark strikes; a successful steal takes the combined banks. Reveal round commits points once. Choose **Host plays too (answers hidden)** before starting if you want to guess as well.

The 50 original boards use funny, relatable prompts about group chats, video calls, brunch, streaming, nights out, and being “basically thirty.” The original 68-second lounge-funk score has electric keys, syncopated bass, brass hooks, and varied drum fills rather than a short repetitive loop. Correct/strike/steal/reveal effects and Andrew HD narration finish the game-show feel. No television theme, recordings, or real-host imitation are used.

The expanded collection also includes 150 trivia questions, 260 Couch Clues words, 160 charades prompts, 160 drawing prompts, 90 emoji clues, 35 category sheets, 80 telephone starters, 60 prediction pairs, and 50 bluff questions. Couch Clues and Charades have real briefing category filters: classic mixes, movie/TV rounds, Internet/everyday chaos, plus pop-culture icons or awkward actions. Selection filters the server deck, persists across rounds, and avoids previously used items across categories.

**Celebrity Heads Up** has 34 licensed portraits. Hollywood, music, and sports have eight each; **General · pop culture & public figures** mixes all 34, including recognizable politics and TV personalities. The Bollywood-only category is removed. The TV displays the person behind the guesser; teammates give clues without the name or initials. The guesser's private screen does not show the face/name. Mark Correct or Pass, rotate guessers, and alternate teams.

Per-game points stay separate from the evening game-wins leaderboard. Reshuffling restarts the current team-win segment, while previous results remain in history.

## Run locally

Use Node 24 LTS (the Azure runtime), or compatible Node 26, and npm. No global installation or system-wide Node switch is required.

```powershell
npm ci
npm run dev
```

Open the printed Vite URL. For a production build, run `npm run build`, then `npm start` and open `http://localhost:3001`. Physical phones need a reachable address for the same app; do not send another device a localhost QR link. Hosted HTTPS avoids local-network setup.

Local snapshots use ignored `.data` files; Azure uses private Blob storage. Interrupted normal rounds restart from their completed-score baseline. Mafia restores its original roles and committed actions.

The permanent snapshot is stored at `app/shared-party.json` in the private room container, outside the old lifecycle policy's `rooms/` prefix. Host recovery is derived from the app management setting and never included in public bootstrap data. Local development generates a private `.data\camera-management.json` recovery file.

Countdown updates are isolated from the game view, avoiding whole-game redraws on timer ticks. Duplicate commands and unchanged connection updates no longer cause redundant snapshot writes. A retry of an already committed action can be acknowledged during a later storage outage; genuinely failed game mutations still reject explicitly.

## Validate

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium webkit
```

For local acceptance tests, start the built server with `$env:NODE_ENV='test'; npm start`, then run `npm run test:e2e`. The normal `/` route tests the real permanent party; isolated game fixtures use `/dev`, which is disabled in production. This avoids parallel game tests changing the actual shared party. The suite covers Chromium/mobile WebKit, all games, reconnects, camera byte/ZIP integrity and host-only spelling. Screenshots/traces go to ignored `test-results`.

Against a hosted app, use only `camera.spec.ts` and `shared-party.spec.ts`; do not run the isolated fixture suite against the real party. Set `PLAYROOM_CAMERA_MANAGEMENT_KEY` from the private management file to exercise owner controls and delete only the test's own photos/guest entry.

Set `PLAYROOM_LIVE_AI=1` to opt into real paid Foundry story/speech checks. Standard tests and the guided-demo logic can run without cloud inference.

## Azure speech

Only trusted game narration, an approved current AI story, or the active spelling word can be synthesized. Private roles and arbitrary caller-supplied speech text are not accepted. Personal details appear only through opted-in story cards. Clips are cached and concurrent requests deduplicated.

Azure narration uses PCM WAV and streams from a validated same-origin URL, avoiding MP3 codec and blob-playback differences between desktop and mobile browsers.

```powershell
$env:AZURE_SPEECH_ENDPOINT = 'https://YOUR-RESOURCE.cognitiveservices.azure.com/'
$env:AZURE_SPEECH_RESOURCE_ID = '/subscriptions/YOUR-SUBSCRIPTION/resourceGroups/YOUR-GROUP/providers/Microsoft.CognitiveServices/accounts/YOUR-RESOURCE'
$env:AZURE_STORY_ENDPOINT = 'https://YOUR-RESOURCE.openai.azure.com/openai/v1/'
$env:AZURE_STORY_MODEL = 'gpt-5.6-luna'
```

`DefaultAzureCredential` uses the authorized Azure CLI login locally and managed identity in Azure. The identity needs **Cognitive Services Speech User** and **Cognitive Services OpenAI User** on that resource for the respective features. No key/token reaches a browser. The SDK uses an isolated private data directory, no logged-in GitHub credentials, no tools, and deletes its completed one-shot sessions. Packaged spelling audio is the default.

## Deploy

`infra\main.bicep` creates only this app's dedicated Linux B1 plan, single-instance web app, private LRS Blob storage, room-expiry policy, and scoped Blob identity access. No NSGs, VNets, or existing plans/apps are changed. Story inference assumes the selected model deployment already exists; this installation added the explicitly requested `gpt-5.6-luna` Global Standard deployment without replacing the existing model.

After confirming current pricing, quota, and permissions:

```powershell
.\scripts\deploy.ps1 `
  -Subscription 'YOUR-SUBSCRIPTION' `
  -ResourceGroup 'rg-thanksgiving-playroom' `
  -AppName 'YOUR-APP-NAME' `
  -Location 'westus3' `
  -SpeechEndpoint $env:AZURE_SPEECH_ENDPOINT `
  -SpeechResourceId $env:AZURE_SPEECH_RESOURCE_ID `
  -StoryEndpoint $env:AZURE_STORY_ENDPOINT `
  -StoryModel $env:AZURE_STORY_MODEL
```

The script packages a production build, **Linux x64 SDK runtime and Sharp photo-preview runtime** (even when launched on Windows), provisions the dedicated app, grants only its identity the required scoped speech/inference roles, and deploys a versioned ZIP. The actual hostname and deployment metadata are recorded in ignored `.deploy\deployment.json`. West US and West US 2 were quota-blocked for this subscription; West US 3 passed preflight and was selected under the approved US fallback.

The script also provisions the private photo container and `CAMERA_MANAGEMENT_KEY_HASH`. On a new deployment it generates a private management file; on redeployment it reuses the saved key or existing hash. The file's `hostUrl` unlocks private host controls; `managementUrl` unlocks photo deletion. Raw keys are never placed in the template, public app, or deployment metadata.

Check `/health`, actual WebSocket transport, name joining, original/ZIP downloads, audio/images, and gameplay. Restart the app and confirm the same shared party and credentials restore. Keep the prior ZIP for rollback; this Basic deployment does not rely on deployment slots. Scaling beyond one server process needs a shared coordinator and is outside this app's scope.

### After the event

Hosting remains active until explicitly removed. Stopping only the web app does not remove its paid compute plan. To end hosting charges, inspect and delete **only the dedicated party-app resource group**. Keep the existing Foundry account/resource group; remove only this app identity's Speech User and OpenAI User assignments there if tearing down the app. No automatic teardown occurs.

## Content and assets

Prompts, puzzles, illustrations, and procedural music are original. Feud boards use labeled house points, not fictional survey statistics. Factual question sources remain server-side.

Twenty Commons object photos are bundled with author/source/license metadata in `assets\picture-manifest.json`; the app credits page links to each original. Photos are resized/cropped. Mystery rounds serve only cropped bitmaps before reveal, not a full photo hidden by CSS.

Celebrity portrait sources and individual public-domain/CC BY/CC BY-SA licenses are recorded in `assets\celebrities\manifest.json` and linked from the credits page. Photos are locally bundled, not hotlinked or AI-generated.

Maintainer asset preparation (already bundled; not required to play):

```powershell
python scripts\prepare-pictures.py
powershell.exe -NoProfile -File scripts\prepare-spelling.ps1
python scripts\prepare-chime.py
python scripts\prepare-mafia-music.py
python scripts\prepare-mafia-effects.py
python scripts\prepare-celebrities.py
```

Photo preparation needs Python/Pillow and internet, uses caching/retries, and requires visual crop review. Packaged voice generation uses an installed Windows SAPI voice without global changes.
