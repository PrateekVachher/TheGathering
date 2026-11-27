// Public labels only. The actual word bank stays on the server.
export const categoryOptions = [
  { id: "mixed", label: "Everything shuffle" },
  { id: "classic", label: "Classic easy mix" },
  { id: "movies", label: "Movies & TV" },
  { id: "icons", label: "Pop culture icons" },
  { id: "chaos", label: "Internet & everyday chaos" },
] as const;
export type CluesCategory = (typeof categoryOptions)[number]["id"];
