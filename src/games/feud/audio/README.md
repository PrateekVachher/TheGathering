# Party Feud audio

`FeudSoundscape` mounts beside the game for host/display roles. Pass the current
`room` and `send` callback. Its Azure narrator, original music, and board effects
start only after a gesture. Room-level audio ownership ensures only one screen
plays the soundscape at a time. Player phones cannot claim room audio.

The built-in narrator choice has been removed. Stored WAV narration is retained
only as existing media test fixtures; production narration always requests the
current public question from Azure. Speech failures are visible and replay is
explicit. No television recordings, music, or real-host imitation are used.

## Speech endpoint

`getFeudNarration(view, cue)` accepts only a filtered public `GameView`.
`getFeudPromptId(view)` binds the instance, round, item ID, and public prompt.
The endpoint validates that token before narrating:

```text
GET /api/rooms/{code}/speech?cue={cue}&prompt={token}
```

Allowed cues: intro, question, correct, strike, steal, reveal, results.
`parseFeudNarrationCue` and `getFeudNarration` enforce the cue/phase relationship.
No private key, guesses, or guest names are included. Azure responses identify
their provider through `x-provider: Azure`.

The `events.ts` transition helper deduplicates ordinary state updates, while
mute, pause, board changes, role changes, and unmount cancel obsolete playback.
Music uses the shared `AudioDirector` with `show.wav` and the allowlisted
correct/strike/flip/steal/win effects.

Run the focused suite with:

```powershell
npm test -- src\games\feud\audio
```
