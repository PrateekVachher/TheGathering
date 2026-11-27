// Public labels only. Acting prompts never ship with the category picker.
export const categoryOptions = [
  { id: "mixed", label: "Everything shuffle" },
  { id: "classic", label: "Classic easy mix" },
  { id: "movies", label: "Movie night" },
  { id: "chaos", label: "Internet & everyday chaos" },
  { id: "actions", label: "Actions & awkward moments" },
] as const;
export type CharadesCategory = (typeof categoryOptions)[number]["id"];
