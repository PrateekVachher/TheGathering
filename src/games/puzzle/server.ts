import {
  normalize,
  requireHost,
  requirePlayer,
  text,
  type GameModule,
} from "../../shared/types";
const puzzles = [
  {
    answer: "salt",
    clues: [
      [
        "A tall garden flower that turns toward the light.",
        "sunflower",
        "Its seeds are a popular snack.",
      ],
      [
        "A crisp fruit associated with orchards.",
        "apple",
        "It can be green, red, or yellow.",
      ],
      [
        "A yellow citrus fruit that brings acidity to a dressing.",
        "lemon",
        "When life gives you these…",
      ],
      [
        "An aromatic herb whose name sounds like something a clock measures.",
        "thyme",
        "It rhymes with “rhyme.”",
      ],
    ],
  },
  {
    answer: "mint",
    clues: [
      [
        "A pasta tube that is famously paired with cheese.",
        "macaroni",
        "It starts with M.",
      ],
      ["Frozen water used to chill a drink.", "ice", "Three letters."],
      ["A hard-shelled snack such as an almond.", "nut", "Three letters."],
      [
        "A red garden fruit that stars in ketchup.",
        "tomato",
        "Often treated as a vegetable in cooking.",
      ],
    ],
  },
  {
    answer: "lime",
    clues: [
      [
        "A leafy green used in salads and wraps.",
        "lettuce",
        "Iceberg is one kind.",
      ],
      [
        "The missing word in the phrase “vanilla ___ cream.”",
        "ice",
        "Frozen water.",
      ],
      [
        "A fluffy marshmallow has this word before “mallow.”",
        "marsh",
        "A wetland.",
      ],
      ["A protein-rich oval laid by a hen.", "egg", "You can scramble it."],
    ],
  },
  {
    answer: "pear",
    clues: [
      [
        "A golden fruit with a spiky crown and tough patterned skin.",
        "pineapple",
        "A tropical fruit, not a kind of apple.",
      ],
      [
        "A purple vegetable also called aubergine.",
        "eggplant",
        "It often appears in parmigiana.",
      ],
      [
        "A green fruit mashed to make guacamole.",
        "avocado",
        "It has one large pit.",
      ],
      [
        "A white grain often served under a curry.",
        "rice",
        "Brown and jasmine are varieties.",
      ],
    ],
  },
  {
    answer: "oats",
    clues: [
      [
        "A layered bulb that often makes the cook cry.",
        "onion",
        "Red, white, and yellow varieties exist.",
      ],
      [
        "A pie fruit traditionally associated with an orchard.",
        "apple",
        "It starts with A.",
      ],
      [
        "A bird traditionally associated with this dinner.",
        "turkey",
        "Also a country name in English.",
      ],
      [
        "The berry that puts the red in a classic summer shortcake.",
        "strawberry",
        "Its seeds are visible on the outside.",
      ],
    ],
  },
  {
    answer: "rice",
    clues: [
      [
        "A sharp root vegetable that can be red and white.",
        "radish",
        "Crunchy in a salad.",
      ],
      ["Frozen water in a drink.", "ice", "Three letters."],
      [
        "A vegetable that grows in kernels on a cob.",
        "corn",
        "Also called maize.",
      ],
      [
        "A nut-free protein that can be poached in its shell.",
        "egg",
        "A hen lays it.",
      ],
    ],
  },
];
export const module: GameModule = {
  id: "puzzle",
  create: (ctx, used) => {
    const available = puzzles
      .map((_, i) => i)
      .filter((i) => !used.includes(`puzzle:${i}`));
    if (!available.length)
      throw new Error(
        "All six cooperative mysteries have been solved in this room.",
      );
    const index = available[Math.floor(ctx.random() * available.length)]!;
    return {
      id: "puzzle",
      phase: "briefing",
      round: 1,
      rounds: 1,
      data: { index, step: 0, hints: 0, solved: [], feedback: "" },
      scores: {},
      used: [`puzzle:${index}`],
    };
  },
  command: (state, command, ctx) => {
    const puzzle = puzzles[Number(state.data.index)]!,
      step = Number(state.data.step);
    switch (command.type) {
      case "begin":
        requireHost(ctx);
        if (state.phase !== "briefing")
          throw new Error("Puzzle already started.");
        state.phase = "playing";
        break;
      case "hint":
        if (ctx.role !== "host") requirePlayer(ctx);
        if (state.phase !== "playing")
          throw new Error("Hints are available during the puzzle.");
        state.data.hints = Number(state.data.hints) + 1;
        break;
      case "submit": {
        if (ctx.role !== "host") requirePlayer(ctx);
        if (state.phase !== "playing") throw new Error("This clue is locked.");
        const answer = text(command.data, "answer");
        const expected = step < 4 ? puzzle.clues[step]![1]! : puzzle.answer;
        if (normalize(answer) !== normalize(expected)) {
          state.data.feedback =
            "Not quite. Talk it through together, or try a hint.";
          break;
        }
        state.data.solved = [
          ...(Array.isArray(state.data.solved) ? state.data.solved : []),
          expected,
        ];
        state.data.step = step + 1;
        state.data.hints = 0;
        state.data.feedback = "A clue uncovered!";
        if (step === 4) state.phase = "reveal";
        break;
      }
      case "timeout":
        requireHost(ctx);
        state.phase = "locked";
        break;
      case "reveal":
        requireHost(ctx);
        if (state.phase === "reveal" || state.phase === "results")
          throw new Error("Already revealed.");
        state.phase = "reveal";
        break;
      case "next":
        requireHost(ctx);
        if (state.phase !== "reveal")
          throw new Error("Reveal the mystery first.");
        state.phase = "results";
        break;
      default:
        throw new Error("Unknown puzzle action.");
    }
    return state;
  },
  project: (state) => {
    const p = puzzles[Number(state.data.index)]!,
      step = Number(state.data.step),
      reveal = ["reveal", "results"].includes(state.phase);
    return {
      ...state,
      data: {
        step,
        clue:
          step < 4
            ? p.clues[step]![0]!
            : "Take the first letter of each solved clue. What ingredient do they spell?",
        hint:
          Number(state.data.hints) > 0
            ? step < 4
              ? p.clues[step]![2]!
              : "Read the initials in order."
            : "",
        solved: state.data.solved!,
        feedback: state.data.feedback!,
        ...(reveal
          ? { answer: p.answer, allAnswers: p.clues.map((c) => c[1]!) }
          : {}),
      },
    };
  },
};
