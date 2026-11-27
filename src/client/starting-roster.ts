const originalGuests = [
  "Amanda",
  "Eddy",
  "Pranit",
  "Winnie",
  "Alex",
  "Catherine",
  "Prateek",
];
export const confirmedGuests = [...originalGuests, "Nick"];
export const startingRosterKey = "gathering:starting-roster";
const nickMigrationKey = "gathering:starting-roster:nick-v1";
export function validateRoster(names: unknown): string[] {
  if (!Array.isArray(names) || names.some((name) => typeof name !== "string"))
    throw new Error("Enter one name per line.");
  const result: string[] = names
    .map((name) => String(name).trim())
    .filter(Boolean);
  if (result.length > 12)
    throw new Error(
      "A gathering supports up to 12 players. Keep the starting roster to 12 names.",
    );
  if (result.some((name) => name.length > 28))
    throw new Error("Keep each name to 28 characters or fewer.");
  if (
    new Set(result.map((name) => name.toLocaleLowerCase("en-US"))).size !==
    result.length
  )
    throw new Error("Use a distinct name for each person.");
  return result;
}
export function readStartingRoster(): { names: string[]; error: string } {
  try {
    const saved = localStorage.getItem(startingRosterKey);
    const names =
      saved === null
        ? [...confirmedGuests]
        : validateRoster(JSON.parse(saved) as unknown);
    if (
      saved !== null &&
      localStorage.getItem(nickMigrationKey) !== "1" &&
      names.length === originalGuests.length &&
      originalGuests.every((guest) =>
        names.some(
          (name) =>
            name.toLocaleLowerCase("en-US") ===
            guest.toLocaleLowerCase("en-US"),
        ),
      )
    ) {
      names.push("Nick");
      saveStartingRoster(names);
    }
    return {
      names,
      error: "",
    };
  } catch (error) {
    return {
      names: [],
      error:
        error instanceof Error
          ? `Could not read the saved roster: ${error.message}`
          : "Could not read the saved roster. Open People to reset it.",
    };
  }
}
export function saveStartingRoster(names: string[]) {
  const result = validateRoster(names);
  localStorage.setItem(startingRosterKey, JSON.stringify(result));
  localStorage.setItem(nickMigrationKey, "1");
  return result;
}
