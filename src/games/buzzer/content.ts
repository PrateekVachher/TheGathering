import { celebrities } from "../headsup/content";
import { questions as trivia } from "../trivia/content";
import type { BuzzerCategory } from "./model";

export interface BuzzerQuestion {
  id: string;
  category: Exclude<BuzzerCategory, "mixed">;
  prompt: string;
  answer: string;
  aliases: string[];
  photoId?: string;
}

const maths: [string, string][] = [
  ["Quick: 17 x 6 = ?", "102"],
  ["What is 25% of 240?", "60"],
  ["A $60 dinner needs a 20% tip. How much is the tip?", "$12"],
  ["What is 144 divided by 12?", "12"],
  ["What is 19 + 27 + 14?", "60"],
  ["A $90 jacket is 30% off. What is the sale price before tax?", "$63"],
  ["What is 12 + (6 x 3)?", "30"],
  ["What is the square root of 169?", "13"],
  ["Four friends split a $156 bill equally. How much does each pay?", "$39"],
  ["What is 15% of 80?", "12"],
  ["What is 7 squared, minus 9?", "40"],
  [
    "A movie starts at 7:45 pm and lasts 95 minutes. When does it end?",
    "9:20 pm",
  ],
  ["What is 1,000 minus 375?", "625"],
  [
    "Three dozen cookies are shared equally among 9 people. How many each?",
    "4",
  ],
  ["What is 8 x 9, plus 8?", "80"],
  [
    "A playlist has 15 songs, each exactly 4 minutes long. How many hours is it?",
    "1 hour",
  ],
  ["What is half of three quarters? Answer as a fraction.", "3/8"],
  ["What is 2.5 x 12?", "30"],
  ["What number is 10% bigger than 70?", "77"],
  ["What is the perimeter of a square with 9 cm sides?", "36 cm"],
  ["A car travels 90 miles in 1.5 hours. What is its average speed?", "60 mph"],
  ["What is the next prime number after 11?", "13"],
  ["You have $50 and buy three $7 coffees. How much is left?", "$29"],
  ["What is (18 + 6) divided by 4?", "6"],
];
const riddles: [string, string, string[]?][] = [
  [
    "I offer space, return and escape, but I stay right on your desk. What am I?",
    "A keyboard",
    ["keyboard", "computer keyboard"],
  ],
  [
    "I show a face and hands all day, but I cannot wave or smile. What am I?",
    "A clock",
    ["clock", "watch"],
  ],
  [
    "After a shower, the more I help you dry, the wetter I become. What am I?",
    "A towel",
    ["towel"],
  ],
  [
    "My eye guides a thread, not my vision. What am I?",
    "A needle",
    ["needle", "sewing needle"],
  ],
  [
    "My cities have no residents and my roads have no traffic. What am I?",
    "A map",
    ["map"],
  ],
  [
    "Give me a flip: I have a head and a tail, but no animal in between. What am I?",
    "A coin",
    ["coin"],
  ],
  [
    "I am full of holes, yet I can carry water from the sink. What am I?",
    "A sponge",
    ["sponge"],
  ],
  [
    "Every step you take can leave another of me behind. What am I?",
    "A footprint",
    ["footprint", "footprints", "footsteps"],
  ],
  [
    "I can wear a cap and have a neck, but I have no head. What am I?",
    "A bottle",
    ["bottle"],
  ],
  [
    "Find the 'room' that grows in the woods instead of inside a house.",
    "A mushroom",
    ["mushroom"],
  ],
  [
    "I have banks but no cash, and a current but no plug. What am I?",
    "A river",
    ["river"],
  ],
  [
    "I increase on every birthday, even when you insist you are still 25. What am I?",
    "Your age",
    ["age"],
  ],
  [
    "You can break me just by not doing what you said you would. What am I?",
    "A promise",
    ["promise", "your word"],
  ],
  [
    "It belongs to you, but your friends say it much more often than you do. What is it?",
    "Your name",
    ["name", "my name"],
  ],
  [
    "I am always still to come; the moment I arrive, you call me the present. What am I?",
    "The future",
    ["future"],
  ],
  [
    "I repeat what you say without a mouth, a phone or a group chat. What am I?",
    "An echo",
    ["echo"],
  ],
];

export const buzzerQuestions: BuzzerQuestion[] = [
  ...maths.map(([prompt, answer], i) => ({
    id: `math-${i + 1}`,
    category: "math" as const,
    prompt,
    answer,
    aliases: [],
  })),
  ...riddles.map(([prompt, answer, aliases = []], i) => ({
    id: `riddle-${i + 1}`,
    category: "riddles" as const,
    prompt,
    answer,
    aliases,
  })),
  ...celebrities.map((person) => ({
    id: `face-${person.id}`,
    category: "faces" as const,
    prompt: "Name this famous face.",
    answer: person.name,
    aliases: [],
    photoId: person.id,
  })),
  ...trivia.map((question) => ({
    id: `quiz-${question.id}`,
    category: "trivia" as const,
    prompt: question.prompt,
    answer: question.answer,
    aliases: question.aliases,
  })),
];
export function buzzerQuestion(id: string) {
  return buzzerQuestions.find((question) => question.id === id);
}
