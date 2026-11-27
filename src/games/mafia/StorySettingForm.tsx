import { useId, useState } from "react";
import type { GameComponentProps, StorySetting } from "../../shared/types";
import { defaultStorySetting } from "../../shared/story";
export default function StorySettingForm({ room, send }: GameComponentProps) {
  const saved = room.story?.setting ?? defaultStorySetting;
  const [draft, setDraft] = useState<StorySetting>(() => ({ ...saved })),
    id = useId();
  if (!room.story?.available) return null;
  if (room.role !== "host")
    return (
      <aside className="mafia-world-summary" aria-label="Story setting">
        <span className="mafia-eyebrow">Tonight’s world</span>
        <strong>{saved.theme}</strong>
        <span>{saved.location}</span>
        {saved.details && <p>{saved.details}</p>}
      </aside>
    );
  function change(field: keyof StorySetting, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }
  return (
    <details
      className="mafia-world-editor"
      open={room.game?.phase === "briefing"}
    >
      <summary>
        <span>
          <span className="mafia-eyebrow">Make this story yours</span>
          <strong>Choose tonight’s theme &amp; location</strong>
        </span>
        <span>
          {saved.theme} · {saved.location}
        </span>
      </summary>
      <p>
        The AI will carry this world through the story and narration. Shared
        with the room; secret roles and game rules stay unchanged.
      </p>
      <form
        className="mafia-world-form"
        aria-label="Story theme and location"
        onSubmit={(event) => {
          event.preventDefault();
          send("room.storySetting", {
            theme: draft.theme.trim(),
            location: draft.location.trim(),
            details: draft.details.trim(),
          });
        }}
      >
        <label className="mafia-profile-field" htmlFor={`${id}-theme`}>
          Story theme
          <input
            id={`${id}-theme`}
            required
            maxLength={80}
            value={draft.theme}
            placeholder="Space-station mystery, masquerade heist…"
            onChange={(event) => change("theme", event.target.value)}
          />
        </label>
        <label className="mafia-profile-field" htmlFor={`${id}-location`}>
          Story location
          <input
            id={`${id}-location`}
            required
            maxLength={100}
            value={draft.location}
            placeholder="Tokyo rooftop, alpine lodge, Europa station…"
            onChange={(event) => change("location", event.target.value)}
          />
        </label>
        <label
          className="mafia-profile-field mafia-world-details"
          htmlFor={`${id}-details`}
        >
          Extra story details (optional)
          <textarea
            id={`${id}-details`}
            maxLength={300}
            rows={2}
            value={draft.details}
            placeholder="Era, mood, occasion, an unexpected twist, or a favorite genre…"
            onChange={(event) => change("details", event.target.value)}
          />
        </label>
        <div className="mafia-world-actions">
          <span>
            {room.story.status === "generating"
              ? "The storyteller is writing. A new setting replaces the previous request."
              : "Build the opening here, or reshape the setting between scenes."}
          </span>
          <button
            type="submit"
            className="mafia-button mafia-button-primary"
            disabled={
              room.paused || !draft.theme.trim() || !draft.location.trim()
            }
          >
            Build our story
          </button>
        </div>
      </form>
    </details>
  );
}
