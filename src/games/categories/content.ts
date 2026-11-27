export interface CategoryRound {
  id: string;
  letter: string;
  categories: string[];
  examples: string[];
}
const rows: [letter: string, categories: string[], examples: string[]][] = [
  [
    "C",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "Hobby or pastime",
    ],
    ["Carrot", "Canada", "Cat", "Chair", "Cycling"],
  ],
  [
    "B",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something soft",
      "Hobby or pastime",
    ],
    ["Bread", "Brazil", "Bear", "Blanket", "Baking"],
  ],
  [
    "S",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "Outdoor activity",
    ],
    ["Soup", "Spain", "Seal", "Scarf", "Swimming"],
  ],
  [
    "M",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Musical instrument",
      "Something in a kitchen",
    ],
    ["Mango", "Mexico", "Moose", "Mandolin", "Mug"],
  ],
  [
    "P",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "Hobby or pastime",
    ],
    ["Potato", "Peru", "Panda", "Pajamas", "Painting"],
  ],
  [
    "T",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something in a kitchen",
      "A mode of transport",
    ],
    ["Tomato", "Thailand", "Tiger", "Teapot", "Train"],
  ],
  [
    "R",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "Outdoor activity",
    ],
    ["Rice", "Romania", "Rabbit", "Rug", "Running"],
  ],
  [
    "G",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Musical instrument",
      "Hobby or pastime",
    ],
    ["Garlic", "Greece", "Goat", "Guitar", "Gardening"],
  ],
  [
    "L",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "Something in nature",
    ],
    ["Lemon", "Laos", "Lion", "Lamp", "Lake"],
  ],
  [
    "A",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "Hobby or pastime",
    ],
    ["Apple", "Argentina", "Antelope", "Apron", "Archery"],
  ],
  [
    "D",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "Hobby or pastime",
    ],
    ["Date", "Denmark", "Dolphin", "Desk", "Dancing"],
  ],
  [
    "F",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "Outdoor activity",
    ],
    ["Fig", "France", "Fox", "Fedora", "Fishing"],
  ],
  [
    "H",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "Outdoor activity",
    ],
    ["Honey", "Honduras", "Horse", "Hat", "Hiking"],
  ],
  [
    "N",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "A job or profession",
    ],
    ["Noodles", "Norway", "Newt", "Napkin", "Nurse"],
  ],
  [
    "O",
    [
      "Food or ingredient",
      "Animal",
      "Something in nature",
      "Musical instrument",
      "Something in a kitchen",
    ],
    ["Oatmeal", "Otter", "Ocean", "Oboe", "Oven"],
  ],
  [
    "W",
    [
      "Food or ingredient",
      "Animal",
      "Something you wear",
      "A mode of transport",
      "Hobby or pastime",
    ],
    ["Walnut", "Wolf", "Watch", "Wagon", "Woodworking"],
  ],
  [
    "E",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Household object",
      "A job or profession",
    ],
    ["Eggplant", "Ecuador", "Elephant", "Envelope", "Electrician"],
  ],
  [
    "V",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Musical instrument",
      "Something you wear",
    ],
    ["Vanilla", "Vietnam", "Vulture", "Violin", "Vest"],
  ],
  [
    "K",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something in a kitchen",
      "Outdoor activity",
    ],
    ["Kiwi", "Kenya", "Koala", "Kettle", "Kayaking"],
  ],
  [
    "J",
    [
      "Food or ingredient",
      "Country",
      "Animal",
      "Something you wear",
      "A job or profession",
    ],
    ["Jam", "Japan", "Jaguar", "Jacket", "Journalist"],
  ],
  [
    "S",
    [
      "Movie or TV title",
      "Something on your phone",
      "A snack",
      "An excuse for being late",
      "Something at a party",
    ],
    ["Shrek", "Screenshot", "Salsa", "Slept in", "Speakers"],
  ],
  [
    "B",
    [
      "Fictional character",
      "Something on a desk",
      "A weekend activity",
      "A breakfast food",
      "Something you can book",
    ],
    ["Batman", "Binder", "Bowling", "Bagel", "Bus ticket"],
  ],
  [
    "C",
    [
      "Movie or TV title",
      "Something in a group chat",
      "A takeout food",
      "Something in an office",
      "A hobby",
    ],
    ["Cars", "Compliment", "Curry", "Copier", "Crochet"],
  ],
  [
    "M",
    [
      "Fictional character",
      "Something at a concert",
      "Something you forget",
      "A reason to celebrate",
      "Something in a bag",
    ],
    ["Mario", "Microphone", "Meeting", "Marriage", "Mascara"],
  ],
  [
    "P",
    [
      "Movie or TV title",
      "Something you can stream",
      "Something at a wedding",
      "An impulse purchase",
      "Something in a gym",
    ],
    ["Paddington", "Podcast", "Photographer", "Plant", "Punching bag"],
  ],
  [
    "T",
    [
      "Fictional character",
      "Something on your phone",
      "A vacation activity",
      "Something you wear",
      "Something at game night",
    ],
    ["Thor", "Timer", "Tour", "Trousers", "Tokens"],
  ],
  [
    "R",
    [
      "Movie or TV title",
      "Something in a kitchen",
      "Something that makes noise",
      "A weekend plan",
      "Something you can lose",
    ],
    ["Ratatouille", "Rolling pin", "Radio", "Road trip", "Receipt"],
  ],
  [
    "D",
    [
      "Fictional character",
      "Something at a party",
      "An app or website",
      "Something in an office",
      "A comfort food",
    ],
    ["Darth Vader", "Decorations", "Discord", "Desk", "Dumplings"],
  ],
  [
    "F",
    [
      "Movie or TV title",
      "Something that costs money",
      "Something in your pocket",
      "A weekend activity",
      "Something you can follow",
    ],
    ["Frozen", "Flight", "Folded receipt", "Fishing", "Footprints"],
  ],
  [
    "A",
    [
      "Fictional character",
      "Something on your phone",
      "Something at an airport",
      "A food or ingredient",
      "Something you can cancel",
    ],
    ["Ariel", "Alarm", "Arrivals board", "Avocado", "Appointment"],
  ],
  [
    "L",
    [
      "Movie or TV title",
      "Something in a kitchen",
      "Something in a video game",
      "An excuse for being late",
      "A small luxury",
    ],
    ["Legally Blonde", "Ladle", "Level", "Lost keys", "Latte"],
  ],
  [
    "G",
    [
      "Fictional character",
      "Something in a group chat",
      "Something in a supermarket",
      "Something you can play",
      "Something at a wedding",
    ],
    ["Groot", "GIF", "Grapes", "Guitar", "Garland"],
  ],
  [
    "H",
    [
      "Movie or TV title",
      "Something in a hotel",
      "An outdoor activity",
      "Something you wear",
      "Something on your phone",
    ],
    ["Home Alone", "Hairdryer", "Hiking", "Hoodie", "Home screen"],
  ],
  [
    "N",
    [
      "Fictional character",
      "Something at a party",
      "Something on your phone",
      "A food or ingredient",
      "Something in an office",
    ],
    ["Nemo", "Napkins", "Notifications", "Noodles", "Notebook"],
  ],
  [
    "W",
    [
      "Movie or TV title",
      "Something you can book",
      "Something on a desk",
      "A weekend activity",
      "Something you forget",
    ],
    ["WALL-E", "Walking tour", "Water bottle", "Weightlifting", "Wallet"],
  ],
];
export const rounds: CategoryRound[] = rows.map(
  ([letter, categories, examples], index) => ({
    id: `c${index + 1}`,
    letter,
    categories,
    examples,
  }),
);
