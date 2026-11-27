import type { QuizItem } from "./server-core";

const sources = {
  spices: [
    "Royal Botanic Gardens, Kew",
    "https://www.kew.org/read-and-watch/christmas-spices",
  ],
  vanilla: ["Royal Botanic Gardens, Kew", "https://www.kew.org/plants/vanilla"],
  cinnamon: [
    "Royal Botanic Gardens, Kew",
    "https://www.kew.org/plants/cinnamon",
  ],
  maple: [
    "USDA Forest Service",
    "https://research.fs.usda.gov/silvics/sugar-maple",
  ],
  fungi: [
    "University of Florida IFAS",
    "https://gardeningsolutions.ifas.ufl.edu/care/weeds-and-invasive-plants/mushrooms-and-other-fungi/",
  ],
  grains: [
    "US Dietary Guidelines Advisory Committee",
    "https://www.dietaryguidelines.gov/sites/default/files/2024-10/2025_DGAC_FPM_Q2_Protocol_Grains-StapleCarbohydrateFoods_v4_508c.pdf",
  ],
  tower: [
    "Société d’Exploitation de la Tour Eiffel",
    "https://www.toureiffel.paris/en/news/history-and-culture/15-essential-things-know-about-eiffel-tower",
  ],
  yellowstone: [
    "National Park Service",
    "https://www.nps.gov/yell/planyourvisit/parkfacts.htm",
  ],
  canyon: [
    "National Park Service",
    "https://www.nps.gov/grca/learn/nature/geologicformations.htm",
  ],
  arches: [
    "National Park Service",
    "https://www.nps.gov/arch/learn/nature/geologicformations.htm",
  ],
  nasa: ["NASA", "https://science.nasa.gov/solar-system/solar-system-facts/"],
  planets: ["NASA", "https://science.nasa.gov/resource/solar-system-sizes/"],
  nist: [
    "National Institute of Standards and Technology",
    "https://www.nist.gov/pml/owm/metric-si-prefixes",
  ],
  chess: ["FIDE", "https://handbook.fide.com/chapter/E012023"],
  music: [
    "Philharmonia Orchestra",
    "https://philharmonia.co.uk/resources/instruments/",
  ],
  disney: ["Disney", "https://www.disney.com/"],
  pixar: ["Pixar", "https://www.pixar.com/feature-films"],
  nintendo: ["Nintendo", "https://www.nintendo.com/us/"],
  pokemon: ["The Pokemon Company", "https://www.pokemon.com/us/pokedex"],
  marvel: ["Marvel", "https://www.marvel.com/characters"],
  starwars: ["Star Wars", "https://www.starwars.com/databank"],
  potter: ["Harry Potter", "https://www.harrypotter.com/"],
  rings: [
    "The Tolkien Estate",
    "https://www.tolkienestate.com/writing/the-lord-of-the-rings/",
  ],
  beatles: ["The Beatles", "https://www.thebeatles.com/"],
  olympics: ["Olympics", "https://olympics.com/en/"],
  remy: ["Pixar", "https://www.pixar.com/ratatouille"],
  monsters: ["Pixar", "https://www.pixar.com/monsters-inc"],
  coco: ["Pixar", "https://www.pixar.com/coco"],
  office: [
    "Encyclopaedia Britannica",
    "https://www.britannica.com/topic/The-Office-American-television-program",
  ],
  stranger: [
    "Netflix Tudum",
    "https://www.netflix.com/tudum/articles/stranger-things-season-1-recap",
  ],
  abbey: ["The Beatles", "https://www.thebeatles.com/abbey-road"],
  submarine: ["The Beatles", "https://www.thebeatles.com/yellow-submarine"],
  queen: ["Queen", "https://www.queenonline.com/music"],
  adele: ["Recording Academy", "https://www.grammy.com/artists/adele/528"],
  bruno: [
    "Recording Academy",
    "https://www.grammy.com/artists/bruno-mars/5082",
  ],
  swift: [
    "Recording Academy",
    "https://www.grammy.com/artists/taylor-swift/15450",
  ],
  crossing: [
    "Nintendo",
    "https://www.nintendo.com/us/store/products/animal-crossing-new-horizons-switch/",
  ],
  minecraftMusic: [
    "Mojang",
    "https://www.minecraft.net/en-us/article/taking-inventory--music-disc",
  ],
  tetris: ["The Tetris Company", "https://tetris.com/about"],
  html: [
    "MDN Web Docs",
    "https://developer.mozilla.org/en-US/docs/Glossary/HTML",
  ],
  css: [
    "MDN Web Docs",
    "https://developer.mozilla.org/en-US/docs/Glossary/CSS",
  ],
  url: [
    "MDN Web Docs",
    "https://developer.mozilla.org/en-US/docs/Glossary/URL",
  ],
  http: [
    "MDN Web Docs",
    "https://developer.mozilla.org/en-US/docs/Glossary/HTTP",
  ],
  python: [
    "Python Software Foundation",
    "https://www.python.org/doc/essays/foreword/",
  ],
  football: [
    "NFL Football Operations",
    "https://operations.nfl.com/rules-officiating/2026-nfl-rulebook",
  ],
  basketball: [
    "Olympics",
    "https://www.olympics.com/en/news/what-how-basketball-rules-scoring-techniques-olympics-players-positions",
  ],
  grass: [
    "The Championships, Wimbledon",
    "https://www.wimbledon.com/en_GB/about/grass_courts",
  ],
  tennisClothes: [
    "The Championships, Wimbledon",
    "https://www.wimbledon.com/en_GB/the_championships/clothing_and_equipment",
  ],
} as const;

interface Question extends QuizItem {
  source: { publisher: string; url: string; checked: string };
}
type Row = [
  question: string,
  answer: string,
  source: keyof typeof sources,
  aliases?: string[],
];
const food: Row[] = [
  [
    "Which flavoring comes from the cured pods of an orchid?",
    "Vanilla",
    "vanilla",
  ],
  [
    "What family of flowering plants produces natural vanilla: orchids, lilies, or roses?",
    "Orchids",
    "vanilla",
    ["orchid", "orchidaceae"],
  ],
  [
    "True cinnamon is harvested from which part of a tree?",
    "Inner bark",
    "cinnamon",
    ["bark", "the inner bark"],
  ],
  [
    "Ceylon cinnamon is named for the former name of which island country?",
    "Sri Lanka",
    "cinnamon",
  ],
  [
    "Despite its name, which spice is a single dried berry rather than a spice mixture?",
    "Allspice",
    "spices",
    ["all spice"],
  ],
  [
    "Nutmeg comes from a fruit’s pit. Name that spice’s Indonesian island group of origin.",
    "Maluku Islands",
    "spices",
    ["Maluku", "Moluccas", "Molucca Islands"],
  ],
  [
    "Nutmeg and allspice: which one is made from a berry?",
    "Allspice",
    "spices",
  ],
  [
    "Vanilla pods contain thousands of tiny seeds. What color are those seeds?",
    "Black",
    "vanilla",
  ],
  [
    "Which tree supplies the sap for traditional maple syrup?",
    "Maple",
    "maple",
    ["maple tree", "sugar maple"],
  ],
  [
    "Maple syrup starts as sap, not fruit juice. Is sap or bark collected to make it?",
    "Sap",
    "maple",
  ],
  [
    "Mushrooms belong to which kingdom, rather than the plant kingdom?",
    "Fungi",
    "fungi",
    ["fungus", "fungal kingdom"],
  ],
  ["What is the study of fungi called?", "Mycology", "fungi"],
  [
    "Mushrooms and bread yeast belong to the same kingdom. Name it.",
    "Fungi",
    "fungi",
    ["fungus"],
  ],
  [
    "Which is listed as a whole grain: brown rice or white rice?",
    "Brown rice",
    "grains",
  ],
  [
    "Which wheat product is cracked whole wheat: bulgur or refined semolina?",
    "Bulgur",
    "grains",
    ["bulgur wheat"],
  ],
  [
    "Which movie snack is classified as a whole grain when simply popped?",
    "Popcorn",
    "grains",
    ["pop corn"],
  ],
];
const travel: Row[] = [
  [
    "The Eiffel Tower’s main structure is made of which metal—not steel?",
    "Iron",
    "tower",
    ["puddled iron", "puddle iron", "wrought iron"],
  ],
  [
    "In what year was the Eiffel Tower built for the Paris World’s Fair?",
    "1889",
    "tower",
  ],
  [
    "Which engineer’s surname gave the Eiffel Tower its name?",
    "Eiffel",
    "tower",
    ["Gustave Eiffel"],
  ],
  [
    "Eiffel’s company built the internal framework of which New York harbor monument?",
    "Statue of Liberty",
    "tower",
    ["the statue of liberty", "liberty enlightening the world"],
  ],
  [
    "Which city hosted the World’s Fair for which the Eiffel Tower was built?",
    "Paris",
    "tower",
  ],
  [
    "Which US national park was established first, in 1872?",
    "Yellowstone",
    "yellowstone",
    ["Yellowstone National Park"],
  ],
  ["Most of Yellowstone is in which US state?", "Wyoming", "yellowstone"],
  [
    "Name either of the two states, besides Wyoming, containing part of Yellowstone.",
    "Montana",
    "yellowstone",
    ["Idaho"],
  ],
  [
    "Yellowstone sits above an active what: volcano, glacier, or coral reef?",
    "Volcano",
    "yellowstone",
    ["active volcano"],
  ],
  ["Which peak is Yellowstone’s highest point?", "Eagle Peak", "yellowstone"],
  [
    "Which river carved the Grand Canyon?",
    "Colorado River",
    "canyon",
    ["Colorado", "the Colorado River"],
  ],
  [
    "The Grand Canyon’s striking layered walls largely display which rock class: sedimentary or volcanic?",
    "Sedimentary",
    "canyon",
    ["sedimentary rock", "sedimentary rocks"],
  ],
  [
    "Grand Canyon rocks record roughly two billion years. Are they recording millions or billions of years?",
    "Billions",
    "canyon",
    ["billions of years", "billion"],
  ],
  [
    "Which national park contains the aptly named Delicate Arch?",
    "Arches",
    "arches",
    ["Arches National Park"],
  ],
  [
    "The arches in Arches National Park are primarily sculpted from which rock?",
    "Sandstone",
    "arches",
  ],
  [
    "At Arches, what liquid seeps into cracks and expands when it freezes, breaking rock?",
    "Water",
    "arches",
    ["rainwater", "snowmelt"],
  ],
];
const knowledge: Row[] = [
  [
    "Which two planets are classed as gas giants? Give either one.",
    "Jupiter",
    "nasa",
    ["Saturn"],
  ],
  ["Which planet is largest in our solar system?", "Jupiter", "planets"],
  [
    "Which planet comes immediately after Earth when moving outward from the Sun?",
    "Mars",
    "planets",
  ],
  ["Which planet is closest to the Sun?", "Mercury", "planets"],
  [
    "Which planet lies immediately between Saturn and Neptune?",
    "Uranus",
    "planets",
  ],
  [
    "Name the galaxy containing our solar system.",
    "Milky Way",
    "nasa",
    ["the Milky Way", "Milky Way galaxy"],
  ],
  [
    "What common name do we give our solar system’s one star?",
    "Sun",
    "nasa",
    ["the Sun", "Sol"],
  ],
  [
    "Which belt of icy objects lies beyond Neptune?",
    "Kuiper Belt",
    "nasa",
    ["Kuiper", "the Kuiper Belt"],
  ],
  [
    "In astronomy, one AU roughly measures the distance between Earth and what?",
    "Sun",
    "nasa",
    ["the Sun"],
  ],
  [
    "Mercury, Venus, Earth, and Mars are the four inner planets. Are their surfaces rocky or gaseous?",
    "Rocky",
    "nasa",
    ["rock", "solid", "solid rocky"],
  ],
  [
    "What is the name for the predicted distant spherical shell of icy objects around the solar system?",
    "Oort Cloud",
    "nasa",
    ["the Oort cloud", "Oort"],
  ],
  [
    "Which of Uranus and Jupiter is classified as an ice giant?",
    "Uranus",
    "nasa",
  ],
  [
    "In the metric system, kilo- means multiply by what number?",
    "1000",
    "nist",
    ["1,000", "one thousand", "thousand"],
  ],
  ["Which metric prefix means one thousandth?", "Milli", "nist", ["milli-"]],
  ["Which metric prefix means one million?", "Mega", "nist", ["mega-"]],
  [
    "A centimeter is what fraction of a meter? Answer as “one …”.",
    "One hundredth",
    "nist",
    ["1/100", "a hundredth", "hundredth", "0.01"],
  ],
];
const culture: Row[] = [
  [
    "In chess, which piece moves along diagonals but not straight files?",
    "Bishop",
    "chess",
    ["a bishop"],
  ],
  [
    "Which chess piece can jump over intervening pieces?",
    "Knight",
    "chess",
    ["the knight", "a knight"],
  ],
  [
    "Which chess move moves both a king and a rook?",
    "Castling",
    "chess",
    ["castle"],
  ],
  [
    "How many squares make up a standard chessboard?",
    "64",
    "chess",
    ["sixty four", "sixty-four"],
  ],
  [
    "How many pawns does each player start with in chess?",
    "8",
    "chess",
    ["eight"],
  ],
  [
    "Which chess piece combines the rook’s and bishop’s movement?",
    "Queen",
    "chess",
    ["the queen"],
  ],
  [
    "A pawn reaching the final rank may promote to a queen, rook, bishop, or which other piece?",
    "Knight",
    "chess",
  ],
  [
    "What chess term means a king is attacked and has no legal escape?",
    "Checkmate",
    "chess",
    ["check mate", "mate"],
  ],
  [
    "Which chess piece normally moves one square in any direction?",
    "King",
    "chess",
    ["the king"],
  ],
  [
    "Which chess piece moves along ranks and files, but not diagonals?",
    "Rook",
    "chess",
    ["castle", "the rook"],
  ],
  [
    "Violin, viola, cello, and double bass belong to which orchestral family?",
    "Strings",
    "music",
    ["string", "string family"],
  ],
  [
    "Flute, clarinet, oboe, and bassoon belong to which orchestral family?",
    "Woodwind",
    "music",
    ["woodwinds", "woodwind family"],
  ],
  [
    "Trumpet, horn, trombone, and tuba belong to which orchestral family?",
    "Brass",
    "music",
    ["brass family"],
  ],
  [
    "In the orchestra, timpani belong to which family?",
    "Percussion",
    "music",
    ["percussion family"],
  ],
  ["Which is a string instrument: viola, bassoon, or tuba?", "Viola", "music"],
  [
    "Which is a woodwind instrument: trombone, bassoon, or cello?",
    "Bassoon",
    "music",
  ],
];

const popCulture: Row[] = [
  [
    "Which Nintendo hero wears a red cap with the letter M?",
    "Mario",
    "nintendo",
  ],
  ["What is the name of Mario's green-clad brother?", "Luigi", "nintendo"],
  [
    "Which princess rules the Mushroom Kingdom?",
    "Princess Peach",
    "nintendo",
    ["peach"],
  ],
  [
    "Which Nintendo series features the hero Link?",
    "The Legend of Zelda",
    "nintendo",
    ["legend of zelda", "zelda"],
  ],
  [
    "Which pink Nintendo character inhales enemies and copies abilities?",
    "Kirby",
    "nintendo",
  ],
  [
    "What is the name of Mario's green dinosaur companion?",
    "Yoshi",
    "nintendo",
  ],
  [
    "Which yellow Pokemon has red cheeks and an electric tail?",
    "Pikachu",
    "pokemon",
  ],
  ["Which Pokemon evolves into Charmeleon?", "Charmander", "pokemon"],
  [
    "Which Pokemon is known for sleeping in the way of travelers?",
    "Snorlax",
    "pokemon",
  ],
  [
    "Which Pokemon's name appears in the phrase 'I choose you' most famously alongside Ash?",
    "Pikachu",
    "pokemon",
  ],
  [
    "What is the name of the cowboy toy in Toy Story?",
    "Woody",
    "pixar",
    ["sheriff woody"],
  ],
  [
    "Which Toy Story character believes he is a space ranger?",
    "Buzz Lightyear",
    "pixar",
    ["buzz"],
  ],
  ["What kind of fish is Nemo?", "Clownfish", "pixar", ["clown fish"]],
  [
    "Which Pixar film follows the emotions Joy, Sadness, Anger, Fear, and Disgust?",
    "Inside Out",
    "pixar",
  ],
  ["Which Pixar film features Lightning McQueen?", "Cars", "pixar"],
  [
    "Which Pixar film centers on a family of superheroes named the Parrs?",
    "The Incredibles",
    "pixar",
    ["incredibles"],
  ],
  ["Which Disney film features the sisters Anna and Elsa?", "Frozen", "disney"],
  ["What type of animal is Simba?", "Lion", "disney", ["a lion"]],
  ["Which Disney character loses a glass slipper?", "Cinderella", "disney"],
  [
    "Which Disney heroine travels with a demigod named Maui?",
    "Moana",
    "disney",
  ],
  ["What is the name of the snowman in Frozen?", "Olaf", "disney"],
  ["Which Marvel hero carries a hammer named Mjolnir?", "Thor", "marvel"],
  [
    "What is the civilian name of Iron Man?",
    "Tony Stark",
    "marvel",
    ["anthony stark"],
  ],
  [
    "What is the name of Black Panther's fictional home country?",
    "Wakanda",
    "marvel",
  ],
  [
    "Which Marvel character says 'I am Groot' as his usual phrase?",
    "Groot",
    "marvel",
  ],
  [
    "Which Marvel hero is also known as Peter Parker?",
    "Spider-Man",
    "marvel",
    ["spider man", "spiderman"],
  ],
  [
    "What is the name of Han Solo's Wookiee co-pilot?",
    "Chewbacca",
    "starwars",
    ["chewie"],
  ],
  [
    "What is the name of the small green Jedi master who trained Luke?",
    "Yoda",
    "starwars",
  ],
  [
    "Which Star Wars droid is a golden protocol droid?",
    "C-3PO",
    "starwars",
    ["c3po", "c 3po"],
  ],
  [
    "What magical school does Harry Potter attend?",
    "Hogwarts",
    "potter",
    ["hogwarts school of witchcraft and wizardry"],
  ],
  ["Which Hogwarts house has a lion as its symbol?", "Gryffindor", "potter"],
  [
    "What sport do Harry Potter and his friends play on broomsticks?",
    "Quidditch",
    "potter",
  ],
  [
    "Who carries the One Ring toward Mordor with Sam?",
    "Frodo Baggins",
    "rings",
    ["frodo"],
  ],
  [
    "How many members were in the classic Beatles lineup?",
    "4",
    "beatles",
    ["four"],
  ],
  ["Which city is famously the Beatles' hometown?", "Liverpool", "beatles"],
  ["How many rings make up the Olympic symbol?", "5", "olympics", ["five"]],
];
const movieNight: Row[] = [
  [
    "What is the name of the rat who dreams of becoming a chef in Ratatouille?",
    "Remy",
    "remy",
    ["rémy"],
  ],
  [
    "Ratatouille's aspiring chef Remy cooks in which French city?",
    "Paris",
    "remy",
  ],
  [
    "Which fictional chef inspires Remy with the idea that anyone can cook?",
    "Auguste Gusteau",
    "remy",
    ["gusteau", "chef gusteau"],
  ],
  [
    "In Monsters, Inc., what nickname does James P. Sullivan go by?",
    "Sulley",
    "monsters",
    ["sully"],
  ],
  [
    "What is the surname of Sulley's best friend Mike in Monsters, Inc.?",
    "Wazowski",
    "monsters",
    ["mike wazowski"],
  ],
  [
    "What do Mike and Sulley call the little human girl in Monsters, Inc.?",
    "Boo",
    "monsters",
  ],
  [
    "What is the name of the young musician at the center of Pixar's Coco?",
    "Miguel",
    "coco",
  ],
  [
    "What stringed instrument does Miguel teach himself to play in Coco?",
    "Guitar",
    "coco",
    ["a guitar"],
  ],
  ["What is the name of Miguel's loyal dog in Coco?", "Dante", "coco"],
  [
    "Which Mexican holiday connects the living and their ancestors in Coco?",
    "Día de los Muertos",
    "coco",
    ["dia de los muertos", "day of the dead", "the day of the dead"],
  ],
];
const television: Row[] = [
  [
    "What is the name of the paper company in the US version of The Office?",
    "Dunder Mifflin",
    "office",
    ["dunder mifflin paper company"],
  ],
  [
    "The main branch in the US version of The Office is in which Pennsylvania city?",
    "Scranton",
    "office",
    ["scranton pennsylvania"],
  ],
  [
    "Which actor plays Michael Scott in the US version of The Office?",
    "Steve Carell",
    "office",
    ["carell"],
  ],
  [
    "Which vegetable does Dwight Schrute farm in The Office?",
    "Beets",
    "office",
    ["beet", "beetroot", "beetroots"],
  ],
  [
    "What is the name of the Indiana town at the center of Stranger Things?",
    "Hawkins",
    "stranger",
    ["hawkins indiana"],
  ],
  [
    "What do the children call the shadow dimension in Stranger Things?",
    "The Upside Down",
    "stranger",
    ["upside down"],
  ],
  [
    "Which numbered Stranger Things character is played by Millie Bobby Brown?",
    "Eleven",
    "stranger",
    ["11", "el"],
  ],
  [
    "In which decade does the first season of Stranger Things take place?",
    "1980s",
    "stranger",
    ["the 1980s", "eighties", "the eighties", "80s"],
  ],
];
const playlists: Row[] = [
  [
    "Which Beatles album has the famous pedestrian-crossing photograph on its cover?",
    "Abbey Road",
    "abbey",
  ],
  [
    "Which Beatles album was released in 1970, after Abbey Road, despite mostly being recorded earlier?",
    "Let It Be",
    "abbey",
  ],
  [
    "Which band made the music for the animated film Yellow Submarine?",
    "The Beatles",
    "submarine",
    ["beatles"],
  ],
  [
    "Which Queen singer designed the band's crest logo?",
    "Freddie Mercury",
    "queen",
    ["freddie", "mercury"],
  ],
  [
    "Which singer released the album 21, featuring Rolling in the Deep?",
    "Adele",
    "adele",
  ],
  [
    "Adele's album featuring Hello is named for which number?",
    "25",
    "adele",
    ["twenty five", "twenty-five"],
  ],
  [
    "Bruno Mars and Anderson .Paak formed which duo behind Leave the Door Open?",
    "Silk Sonic",
    "bruno",
  ],
  [
    "Which Taylor Swift album contains Shake It Off and Blank Space?",
    "1989",
    "swift",
    ["nineteen eighty nine", "nineteen eighty-nine"],
  ],
];
const controller: Row[] = [
  [
    "Who accepts fish, insects, and fossils for the museum in Animal Crossing: New Horizons?",
    "Blathers",
    "crossing",
  ],
  [
    "What is the name of the main shop run by Timmy and Tommy in Animal Crossing: New Horizons?",
    "Nook's Cranny",
    "crossing",
    ["nooks cranny", "nook cranny"],
  ],
  [
    "What is the main currency spent by residents in Animal Crossing?",
    "Bells",
    "crossing",
    ["bell"],
  ],
  [
    "What is the name of the museum coffee shop in Animal Crossing: New Horizons?",
    "The Roost",
    "crossing",
    ["roost"],
  ],
  [
    "Which block lets you play music discs in Minecraft?",
    "Jukebox",
    "minecraftMusic",
    ["a jukebox", "jukebox block", "juke box"],
  ],
  [
    "Which composer created Minecraft's Pigstep music disc?",
    "Lena Raine",
    "minecraftMusic",
    ["raine"],
  ],
  [
    "Which musician, known by a letter and three digits, composed much of Minecraft's original music?",
    "C418",
    "minecraftMusic",
    ["c 418", "daniel rosenfeld"],
  ],
  [
    "How many little squares make up each standard Tetris piece?",
    "4",
    "tetris",
    ["four"],
  ],
  [
    "How many distinct piece shapes are there in classic Tetris?",
    "7",
    "tetris",
    ["seven"],
  ],
  [
    "Which sport contributed the ending of the name Tetris?",
    "Tennis",
    "tetris",
  ],
];
const onlineLife: Row[] = [
  [
    "Which web language uses tags such as <p> and <h1> to structure a page?",
    "HTML",
    "html",
    ["hypertext markup language", "hyper text markup language"],
  ],
  [
    "What does CSS stand for when styling a website?",
    "Cascading Style Sheets",
    "css",
    ["cascading style sheet"],
  ],
  [
    "What three-letter term is the technical name for a web address?",
    "URL",
    "url",
    ["uniform resource locator"],
  ],
  [
    "In a web address, what does HTTP stand for?",
    "Hypertext Transfer Protocol",
    "http",
    ["hyper text transfer protocol"],
  ],
  [
    "The programming language Python is named after which British comedy group, rather than a snake?",
    "Monty Python",
    "python",
    ["monty python's flying circus", "monty pythons flying circus"],
  ],
  [
    "Which British computer scientist created the World Wide Web and defined HTML?",
    "Tim Berners-Lee",
    "html",
    ["tim berners lee", "berners lee", "sir tim berners lee"],
  ],
];
const sportsNight: Row[] = [
  [
    "Before any extra-point attempt, how many points is an NFL touchdown worth?",
    "6",
    "football",
    ["six"],
  ],
  [
    "How many points is a successful NFL field goal worth during regular play?",
    "3",
    "football",
    ["three"],
  ],
  [
    "In regular NFL play, how many points does the defense earn for a safety?",
    "2",
    "football",
    ["two"],
  ],
  [
    "In a full-strength standard basketball game, how many players from each team are on court at once?",
    "5",
    "basketball",
    ["five"],
  ],
  [
    "What basketball violation is called when a player runs with the ball without dribbling?",
    "Traveling",
    "basketball",
    ["travelling", "travel", "a travel"],
  ],
  [
    "How many points is a basketball basket worth when shot from beyond the outer scoring arc?",
    "3",
    "basketball",
    ["three"],
  ],
  [
    "Wimbledon's tennis courts use which playing surface?",
    "Grass",
    "grass",
    ["a grass court", "grass courts"],
  ],
  [
    "Wimbledon players' tennis clothing must be almost entirely which color?",
    "White",
    "tennisClothes",
  ],
];
export const questions: Question[] = [
  ...food.map((row) => ({ row, category: "Food & the pantry" })),
  ...travel.map((row) => ({ row, category: "Places & journeys" })),
  ...knowledge.map((row) => ({ row, category: "Curious knowledge" })),
  ...culture.map((row) => ({ row, category: "Games & culture" })),
  ...popCulture.map((row) => ({
    row,
    category: "Movies, music & pop culture",
  })),
  ...movieNight.map((row) => ({ row, category: "Movie night" })),
  ...television.map((row) => ({ row, category: "TV comfort zone" })),
  ...playlists.map((row) => ({ row, category: "Playlist favorites" })),
  ...controller.map((row) => ({ row, category: "Gaming & cozy worlds" })),
  ...onlineLife.map((row) => ({ row, category: "Internet & digital life" })),
  ...sportsNight.map((row) => ({ row, category: "Sports night" })),
].map(({ row: [prompt, answer, key, aliases = []], category }, index) => ({
  id: `t${String(index + 1).padStart(3, "0")}`,
  prompt,
  answer,
  aliases,
  source: {
    publisher: sources[key][0],
    url: sources[key][1],
    checked: "2026-11-26",
  },
  publicData: { category },
}));
