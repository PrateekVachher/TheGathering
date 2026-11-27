import type { GameMeta } from "./types";
export const catalog: GameMeta[] = [
  {
    id: "buzzer",
    name: "Buzz Battle",
    tagline: "Know it? Hit it. Own it.",
    description:
      "Maths, famous faces, riddles and pop trivia. Every phone is a buzzer; the fastest team gets the floor.",
    kind: "team",
    devices: "1 or more phone buzzers per team",
    accent: "#d9b8d7",
    icon: "buzzer",
    rules: [
      "Connect one or more teammates' phones on each team. The first buzz received by the server locks in that team.",
      "Give one spoken answer. The host awards +100 for correct, or deducts 50 for wrong. Negative scores are allowed.",
      "After a miss, only the other team can buzz again. Maths, faces, riddles and trivia stay fresh; the host can skip or reveal.",
    ],
  },
  {
    id: "headsup",
    name: "Celebrity Heads Up",
    tagline: "You know the face. Can they guess the name?",
    description:
      "Movie stars, music icons, sports legends, and a General mix of famous TV and public figures. Pick a category and give your best clues.",
    kind: "team",
    devices: "No phones needed · TV behind the guesser",
    accent: "#b1c9d6",
    icon: "portrait",
    rules: [
      "Pick a celebrity category. The guesser faces away from the TV; everyone else sees the face and name.",
      "Give clues without saying the name, initials, or spelling it out. Use roles, movies, songs, or famous achievements.",
      "The host marks Correct or Pass. Teams alternate and guessers rotate each round.",
    ],
  },
  {
    id: "mafia",
    name: "Midnight at the Manor",
    tagline: "By day, good company. By night, trust no one.",
    description:
      "A cinematic game of Mafia with secret roles, whispered suspicions, a dramatic narrator, and a village to save.",
    kind: "individual",
    devices: "A private phone for every player · 6–12",
    accent: "#9398b0",
    icon: "moon",
    rules: [
      "Everyone privately receives a role: Mafia, detective, doctor, or villager. The app moderates, so the host can play.",
      "At night, secret phone actions decide the village’s fate. By day, discuss your suspicions and vote.",
      "The village wins when no Mafia remain. The Mafia win when they equal or outnumber the village. Eliminated players watch without voting.",
    ],
  },
  {
    id: "feud",
    name: "Party Feud",
    tagline: "Great minds. Questionable guesses.",
    description:
      "Fifty original house boards about group chats, work life, weekend plans, and gloriously questionable guesses.",
    kind: "team",
    devices: "Host-controlled board · phones optional",
    accent: "#e5a84e",
    icon: "board",
    rules: [
      "The game master sees the private answer key. Teams give their funniest, best spoken guesses.",
      "Select a team and tap an answer to reveal it on the TV and add its house points to that team's round bank.",
      "Mark strikes and allow a steal after three misses. House points are not survey results. A separate Host plays too mode keeps answers hidden from the host.",
    ],
  },
  {
    id: "trivia",
    name: "Pop Quiz",
    tagline: "Bring your most useless knowledge.",
    description:
      "Movie nights, comfort TV, playlists, gaming, sports, and plenty of “I knew that!”",
    kind: "team",
    devices: "1 phone per team, or host-led",
    accent: "#9ca7dc",
    icon: "spark",
    rules: [
      "Discuss the shared question with your team.",
      "Lock one answer before the reveal. Rotate your scribe.",
      "Correct answers score a point. The host can resolve reasonable alternatives.",
    ],
  },
  {
    id: "categories",
    name: "Category Clash",
    tagline: "One letter. A whole lot of possibilities.",
    description:
      "Movie titles, group-chat chaos, weekend plans: fill the categories and dodge the duplicates.",
    kind: "team",
    devices: "Phones optional",
    accent: "#97b9a2",
    icon: "letters",
    rules: [
      "Find an answer for each category beginning with the shared letter.",
      "Lock both team sheets before comparing.",
      "A valid unique answer scores one; duplicates score zero. The host judges validity.",
    ],
  },
  {
    id: "drawing",
    name: "Draw Together",
    tagline: "Art skills absolutely not required.",
    description:
      "One secret prompt. Two terrible masterpieces. Everyday chaos meets wildly drawable daydreams.",
    kind: "team",
    devices: "1 drawing device per team · guess aloud",
    accent: "#eda58c",
    icon: "draw",
    rules: [
      "One drawer per team receives the same secret prompt.",
      "Both canvases appear live side by side on the TV. One phone or laptop per team is enough; teammates can guess aloud without phones.",
      "Any teammate can take over drawing from their own team device. First correct team wins; the host marks spoken guesses. Paper mode is available.",
    ],
  },
  {
    id: "clues",
    name: "Couch Clues",
    tagline: "It’s right behind you.",
    description:
      "Pick movies, pop culture icons, everyday chaos, or an easy classic mix. Your couch has the clues.",
    kind: "team",
    devices: "No phones needed",
    accent: "#aebd8a",
    icon: "chat",
    rules: [
      "The guesser faces away from the TV while their team gives clues.",
      "Do not say the word or parts of it.",
      "Host taps Correct or Pass. Alternate teams and rotate guessers.",
    ],
  },
  {
    id: "spelling",
    name: "Spelling Showdown",
    tagline: "Spell it like you mean it.",
    description:
      "Friendly words, tricky letters, and absolutely no eliminations.",
    kind: "team",
    devices: "No phones needed · host judges",
    accent: "#d4b8db",
    icon: "letters",
    rules: [
      "The speller faces away from the TV. Everyone else can see the word on the screen.",
      "Listen to the pronunciation, definition or example, then spell the word aloud.",
      "The host chooses the speller's team and taps Correct (+1) or Wrong (0). Rotate spellers; everyone stays in the game.",
    ],
  },
  {
    id: "connections",
    name: "Word Connections",
    tagline: "Find the thread between the words.",
    description: "Sixteen words. Four secret connections. One satisfying aha.",
    kind: "team",
    devices: "1 phone per team, or paper",
    accent: "#c9ae76",
    icon: "tiles",
    rules: [
      "Sort the sixteen words into four groups of four.",
      "Each group shares one specific connection.",
      "Lock your groups before the shared reveal. Hints are available.",
    ],
  },
  {
    id: "emoji",
    name: "Emoji Decoder",
    tagline: "Read between the tiny pictures.",
    description:
      "Movie nights, internet life, and familiar phrases, decoded one tiny picture at a time.",
    kind: "team",
    devices: "Phones optional",
    accent: "#e7ba77",
    icon: "emoji",
    rules: [
      "Decode the emoji clue together.",
      "Submit one team answer before the reveal.",
      "The host can accept equivalent wording.",
    ],
  },
  {
    id: "picture",
    name: "What Is That?",
    tagline: "A closer look changes everything.",
    description:
      "Everyday objects, unreasonably close. Guess before the big picture.",
    kind: "team",
    devices: "Phones optional",
    accent: "#91b4bc",
    icon: "photo",
    rules: [
      "Study the close-up on the TV. No full photo is sent before reveal.",
      "Teams lock one guess each.",
      "Reveal the full photo and award points for correct answers.",
    ],
  },
  {
    id: "telephone",
    name: "Doodle Telephone",
    tagline: "Lost in translation. Found in laughter.",
    description:
      "A phrase becomes a sketch becomes… well, something else entirely.",
    kind: "cooperative",
    devices: "A phone for every player",
    accent: "#d59cb9",
    icon: "draw",
    rules: [
      "Everyone starts a chain with a phrase.",
      "Alternate drawing and describing only what you receive.",
      "Pass until the chain is complete, then enjoy the gallery. No winner needed. Paper rules are included.",
    ],
  },
  {
    id: "puzzle",
    name: "The Missing Ingredient",
    tagline: "All of us against the mystery.",
    description: "Follow the clues together and uncover the final ingredient.",
    kind: "cooperative",
    devices: "No phones needed",
    accent: "#96b7a3",
    icon: "key",
    rules: [
      "Read the clue together and discuss.",
      "The host submits the group’s answer.",
      "Use hints whenever you like. Everyone wins together.",
    ],
  },
  {
    id: "charades",
    name: "Spotlight Charades",
    tagline: "Say everything. Without a word.",
    description:
      "Pick movie night, everyday chaos, awkward moments, or an easy mix. Bring your most dramatic gestures.",
    kind: "team",
    devices: "Phones optional",
    accent: "#dba778",
    icon: "star",
    rules: [
      "The actor privately views a prompt on their phone or the laptop.",
      "Act without speaking; teammates guess aloud.",
      "Host marks solved/pass. Rotate actors and alternate teams.",
    ],
  },
  {
    id: "bluff",
    name: "Bluff Club",
    tagline: "A generous serving of plausible nonsense.",
    description:
      "Write a believable fake. Find the truth. Try not to laugh too early.",
    kind: "individual",
    devices: "A phone for every player",
    accent: "#b5a0d4",
    icon: "mask",
    rules: [
      "Write a believable fake answer to the fact question.",
      "Vote anonymously for the real answer. You cannot vote for your own bluff.",
      "Earn two for finding the truth and one per vote your bluff attracts.",
    ],
  },
  {
    id: "predict",
    name: "Predict the Room",
    tagline: "How well do you know this couch?",
    description:
      "Pick a side, predict the majority, and discover your friends’ loyalties.",
    kind: "individual",
    devices: "A phone for every player",
    accent: "#dfab79",
    icon: "vote",
    rules: [
      "Choose between two lighthearted options privately.",
      "Predict which side the room will choose.",
      "Correct majority predictions score a point. A tie is a neutral round.",
    ],
  },
];
export function meta(id: string) {
  const result = catalog.find((g) => g.id === id);
  if (!result) throw new Error("Unknown game.");
  return result;
}
