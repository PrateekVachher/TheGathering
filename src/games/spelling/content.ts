import { createHash } from "node:crypto";
import type { QuizItem } from "../trivia/server-core";

// Examples intentionally use a blank so that a requested example does not give away the spelling.
const rows = [
  "harvest|Friendly|The gathering of ripe crops.|The farmers celebrated a generous ___.",
  "blanket|Friendly|A warm covering used on a bed or couch.|She pulled a soft ___ over her knees.",
  "pumpkin|Friendly|A large round orange squash.|We placed a bright ___ by the door.",
  "candle|Friendly|A stick of wax with a wick that gives light.|One ___ glowed on the table.",
  "cinnamon|Cozy challenge|An aromatic spice made from tree bark.|A little ___ made the apples smell wonderful.",
  "neighbor|Cozy challenge|Someone who lives near another person.|Our ___ brought over a pie.",
  "journey|Friendly|An act of traveling from one place to another.|The train ___ took three hours.",
  "biscuit|Cozy challenge|A small baked bread, often tender and flaky.|I spread jam on a warm ___.",
  "grateful|Friendly|Feeling thankful for something.|We felt ___ for the help.",
  "autumn|Cozy challenge|The season between summer and winter.|The leaves turn golden in ___.",
  "whisper|Friendly|To speak very softly.|Please ___ while the baby sleeps.",
  "meadow|Friendly|A field of grass and wild plants.|Butterflies drifted above the ___.",
  "squirrel|Cozy challenge|A small bushy-tailed rodent.|A ___ carried an acorn up the tree.",
  "delicious|Cozy challenge|Very pleasant to taste.|The warm soup was ___.",
  "generous|Cozy challenge|Ready to give or share more than expected.|That was a ___ slice of cake.",
  "curiosity|Stretch|A desire to learn or know more.|Her ___ led her to open the old map.",
  "celebrate|Friendly|To mark a happy occasion with an enjoyable activity.|We will ___ with music and food.",
  "treasure|Cozy challenge|Something greatly valued.|The old photo was a family ___.",
  "apricot|Cozy challenge|A small soft orange fruit with a stone inside.|She sliced an ___ for the fruit bowl.",
  "casserole|Stretch|A dish of food baked slowly in a deep container.|The vegetable ___ was still bubbling.",
  "broccoli|Cozy challenge|A green vegetable with branching flower heads.|We steamed the ___ for dinner.",
  "cranberry|Cozy challenge|A small tart red berry.|The sauce had a bright ___ flavor.",
  "rhythm|Stretch|A repeated pattern of beats or movement.|Everyone clapped along to the ___.",
  "receipt|Stretch|A written record showing that payment was made.|Keep the ___ in case you return the gift.",
  "separate|Stretch|To keep or move things apart.|Please ___ the clean towels from the wet ones.",
  "occasion|Stretch|A particular event or special time.|We saved the good plates for the ___.",
  "necessary|Stretch|Needed or required.|A coat was ___ in the cold wind.",
  "embarrass|Stretch|To cause someone to feel awkward or self-conscious.|I did not mean to ___ my friend.",
  "accommodate|Stretch|To provide enough room or meet a need.|The long table can ___ twelve guests.",
  "recommend|Stretch|To suggest something as a good choice.|Can you ___ a book for the journey?",
  "mischievous|Stretch|Enjoying playful troublemaking.|The ___ puppy ran off with a sock.",
  "beautiful|Cozy challenge|Very pleasing to see, hear, or experience.|What a ___ sunset.",
  "calendar|Cozy challenge|A chart that shows days, weeks, and months.|We marked the reunion on the ___.",
  "chocolate|Cozy challenge|A sweet food made from roasted cacao seeds.|She broke off a square of ___.",
  "courage|Cozy challenge|The ability to face something frightening.|It took ___ to try the high diving board.",
  "dessert|Cozy challenge|A sweet course served after a meal.|We had baked pears for ___.",
  "familiar|Cozy challenge|Well known from having been seen or experienced before.|A ___ tune played on the radio.",
  "February|Stretch|The second month of the year.|Her birthday is in ___.",
  "ginger|Friendly|A spicy aromatic root-like underground stem used in cooking.|Fresh ___ gave the soup a little heat.",
  "hospitality|Stretch|Friendly and generous treatment of guests.|Thank you for your warm ___.",
  "imagine|Friendly|To form a picture or idea in your mind.|Try to ___ a house among the clouds.",
  "jewelry|Cozy challenge|Decorative personal ornaments such as rings and necklaces.|She keeps her ___ in a small box.",
  "leisure|Stretch|Time free from work or other duties.|Reading is his favorite ___ activity.",
  "marshmallow|Cozy challenge|A soft, spongy sweet often toasted over a fire.|The ___ turned golden above the coals.",
  "nourish|Cozy challenge|To provide what is needed to grow or stay healthy.|Good food helps ___ the body.",
  "peculiar|Cozy challenge|Strange or unusual.|A ___ squeak came from the cupboard.",
  "recipe|Cozy challenge|Instructions for preparing a dish.|The ___ called for three apples.",
  "souvenir|Stretch|Something kept as a reminder of a place or event.|I brought home a small ___ from the trip.",
  "together|Friendly|With or near one another.|We carried the table ___.",
  "umbrella|Friendly|A folding cover used to keep rain off a person.|Take an ___ in case it rains.",
  "vegetable|Cozy challenge|An edible plant or plant part served in a savory dish.|Choose one green ___ for the meal.",
  "wonderful|Friendly|Extremely pleasing or enjoyable.|We had a ___ evening with friends.",
];

export const words: QuizItem[] = rows.map((row) => {
  const [answer = "", difficulty = "", definition = "", example = ""] =
    row.split("|");
  const id = createHash("sha256")
    .update(`thanksgiving-spelling-v1:${answer}`)
    .digest("hex")
    .slice(0, 20);
  const aliases =
    answer === "neighbor"
      ? ["neighbour"]
      : answer === "jewelry"
        ? ["jewellery"]
        : [];
  return {
    id,
    prompt: "Listen carefully, then lock your team’s spelling.",
    answer,
    aliases,
    publicData: {
      difficulty,
      definition,
      example,
      audioUrl: `/audio/spelling/${id}.wav`,
    },
  };
});
