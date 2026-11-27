export const buzzerCategories = [
  {
    id: "mixed",
    label: "Surprise me",
    description: "A balanced mix of everything",
  },
  {
    id: "math",
    label: "Quick maths",
    description: "Mental maths, not a calculator exam",
  },
  {
    id: "faces",
    label: "Famous faces",
    description: "Big names from screens, stages and sport",
  },
  {
    id: "riddles",
    label: "Riddle me this",
    description: "Think sideways before you slap",
  },
  {
    id: "trivia",
    label: "Pop & clever",
    description: "Culture, curious facts and everyday knowledge",
  },
] as const;
export type BuzzerCategory = (typeof buzzerCategories)[number]["id"];
