import { useEffect, useRef, useState } from "react";
import { Users, X, RotateCcw } from "lucide-react";
import {
  confirmedGuests,
  validateRoster,
  saveStartingRoster,
} from "./starting-roster";
export function PeopleSettings({
  names,
  onSave,
  onClose,
}: {
  names: string[];
  onSave: (names: string[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(names.join("\n")),
    [error, setError] = useState("");
  const dialog = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector<HTMLElement>("textarea")?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = Array.from(
          dialog.current?.querySelectorAll<HTMLElement>("button,textarea") ??
            [],
        ),
        first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="people-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="people-title"
        ref={dialog}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="modal-close icon-button"
          aria-label="Close people settings"
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <span className="people-mark">
          <Users size={27} />
        </span>
        <p className="eyebrow">YOUR USUAL GOOD COMPANY</p>
        <h2 id="people-title">A seat saved for everyone.</h2>
        <p>
          Remember these names on this browser for every new gathering. Existing
          rooms keep their current players.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            try {
              onSave(saveStartingRoster(validateRoster(draft.split("\n"))));
              onClose();
            } catch (cause) {
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Could not save this roster.",
              );
            }
          }}
        >
          <label htmlFor="starting-people">
            Starting roster · one name per line
            <textarea
              id="starting-people"
              value={draft}
              maxLength={400}
              rows={8}
              onChange={(event) => {
                setDraft(event.target.value);
                setError("");
              }}
            />
          </label>
          {error && (
            <p className="people-error" role="alert">
              {error}
            </p>
          )}
          <div className="people-actions">
            <button
              type="button"
              className="text-link"
              onClick={() => setDraft(confirmedGuests.join("\n"))}
            >
              <RotateCcw size={14} /> Starting guest list
            </button>
            <button className="button primary">Save my people</button>
          </div>
        </form>
      </section>
    </div>
  );
}
