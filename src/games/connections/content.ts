export interface WordGroup {
  label: string;
  words: string[];
  hint: string;
}
export interface Grid {
  id: string;
  groups: WordGroup[];
}
const group = (label: string, words: string, hint: string): WordGroup => ({
  label,
  words: words.split("|"),
  hint,
});
export const grids: Grid[] = [
  {
    id: "w01",
    groups: [
      group(
        "Kitchen volume measures",
        "TEASPOON|TABLESPOON|CUP|PINT",
        "One connection measures how much fits in a kitchen container.",
      ),
      group(
        "Tree nuts",
        "ALMOND|PECAN|WALNUT|HAZELNUT",
        "One set could make a crunchy snack mix.",
      ),
      group(
        "Sewing supplies",
        "NEEDLE|THREAD|THIMBLE|BOBBIN",
        "One set helps repair a torn sleeve.",
      ),
      group(
        "Chess pieces other than king or queen",
        "ROOK|BISHOP|KNIGHT|PAWN",
        "One set moves across sixty-four squares.",
      ),
    ],
  },
  {
    id: "w02",
    groups: [
      group(
        "Parts of an airplane",
        "WING|RUDDER|FUSELAGE|COCKPIT",
        "One set belongs on something that flies.",
      ),
      group(
        "Flowers",
        "TULIP|DAISY|ORCHID|MARIGOLD",
        "One set belongs in a bouquet.",
      ),
      group(
        "Words beginning with a silent K",
        "KNEE|KNIT|KNOB|KNOCK",
        "Listen to the first sound, then look at the first letter.",
      ),
      group(
        "Months with thirty-one days",
        "MARCH|MAY|AUGUST|DECEMBER",
        "One set has the same number of calendar squares.",
      ),
    ],
  },
  {
    id: "w03",
    groups: [
      group(
        "Citrus fruits",
        "LEMON|LIME|ORANGE|GRAPEFRUIT",
        "One set might add a tangy squeeze.",
      ),
      group(
        "Punctuation marks",
        "COMMA|COLON|HYPHEN|APOSTROPHE",
        "One set helps a sentence make sense.",
      ),
      group(
        "Forms of precipitation",
        "HAIL|SLEET|SNOW|DRIZZLE",
        "One set comes down from clouds.",
      ),
      group(
        "Bowed orchestral string instruments",
        "VIOLIN|VIOLA|CELLO|DOUBLE BASS",
        "One set shares a section in an orchestra.",
      ),
    ],
  },
  {
    id: "w04",
    groups: [
      group(
        "Espresso-based drinks",
        "LATTE|CAPPUCCINO|AMERICANO|MACCHIATO",
        "One set starts with a concentrated coffee shot.",
      ),
      group(
        "Words with a silent first letter",
        "GNOME|WRIST|PSALM|KNOT",
        "One set begins with a letter you do not hear.",
      ),
      group(
        "Things on a bicycle",
        "PEDAL|SADDLE|HANDLEBAR|SPOKE",
        "One set travels on two wheels.",
      ),
      group(
        "Standard playing-card suits",
        "HEARTS|CLUBS|DIAMONDS|SPADES",
        "One set divides a standard deck.",
      ),
    ],
  },
  {
    id: "w05",
    groups: [
      group(
        "Pasta shapes",
        "PENNE|FUSILLI|FARFALLE|RIGATONI",
        "One set is ready for sauce.",
      ),
      group(
        "Cloud types",
        "CIRRUS|CUMULUS|STRATUS|NIMBUS",
        "One set asks you to look up at the sky.",
      ),
      group(
        "Words following “fire”",
        "PLACE|FLY|WORKS|WOOD",
        "One set can follow the same hot four-letter word.",
      ),
      group(
        "Garden hand tools",
        "TROWEL|HOE|RAKE|PRUNER",
        "One set works close to the soil.",
      ),
    ],
  },
  {
    id: "w06",
    groups: [
      group(
        "Musical tempo markings",
        "LARGO|ADAGIO|ANDANTE|ALLEGRO",
        "One set tells musicians how fast to go.",
      ),
      group(
        "Marsupials",
        "KANGAROO|KOALA|WOMBAT|OPOSSUM",
        "One set carries its young in a pouch.",
      ),
      group(
        "Units of computer data",
        "BIT|BYTE|KILOBYTE|MEGABYTE",
        "One set measures digital information.",
      ),
      group(
        "Things with keys",
        "PIANO|PADLOCK|TYPEWRITER|KEYBOARD",
        "One set uses keys, not all for opening doors.",
      ),
    ],
  },
  {
    id: "w07",
    groups: [
      group(
        "Things that can be folded",
        "NAPKIN|MAP|ORIGAMI|LAUNDRY",
        "One set can be made smaller along creases.",
      ),
      group(
        "Beehive vocabulary",
        "HONEY|QUEEN|DRONE|WAX",
        "One set has a buzzing workplace.",
      ),
      group(
        "Words following “snow”",
        "BALL|FLAKE|PLOW|SUIT",
        "One set follows a cold four-letter word.",
      ),
      group(
        "Planets with no solid surface",
        "JUPITER|SATURN|URANUS|NEPTUNE",
        "One set orbits farther from the Sun than Mars.",
      ),
    ],
  },
  {
    id: "w08",
    groups: [
      group(
        "Root vegetables",
        "CARROT|PARSNIP|TURNIP|RADISH",
        "One set grows its edible part below ground.",
      ),
      group(
        "Knots",
        "BOWLINE|REEF|CLOVE HITCH|SHEET BEND",
        "One set holds rope together.",
      ),
      group(
        "Ways to prepare eggs",
        "POACH|SCRAMBLE|FRY|BOIL",
        "One set starts with cracking a shell.",
      ),
      group(
        "Words following “book”",
        "CASE|MARK|WORM|SHELF",
        "One set follows something you can read.",
      ),
    ],
  },
  {
    id: "w09",
    groups: [
      group(
        "Traditional compass directions",
        "NORTH|EAST|SOUTH|WEST",
        "One set tells a navigator which way.",
      ),
      group(
        "Pottery vocabulary",
        "CLAY|KILN|GLAZE|WHEEL",
        "One set could turn mud into a mug.",
      ),
      group(
        "Types of bridge",
        "ARCH|BEAM|SUSPENSION|CANTILEVER",
        "One set helps people cross a gap.",
      ),
      group(
        "Words following “rain”",
        "BOW|COAT|DROP|FOREST",
        "One set follows wet weather.",
      ),
    ],
  },
  {
    id: "w10",
    groups: [
      group(
        "Cheeses",
        "CHEDDAR|GOUDA|BRIE|FETA",
        "One set belongs on a dairy board.",
      ),
      group(
        "Gymnastics apparatus",
        "VAULT|BALANCE BEAM|PARALLEL BARS|POMMEL HORSE",
        "One set is found in a gymnastics hall.",
      ),
      group(
        "Words that precede “light”",
        "SUN|MOON|CANDLE|FLASH",
        "One set can go before a bright five-letter word.",
      ),
      group(
        "Parts of a tree",
        "ROOT|TRUNK|BRANCH|LEAF",
        "One set belongs to a tall living plant.",
      ),
    ],
  },
  {
    id: "w11",
    groups: [
      group(
        "Common tea varieties",
        "OOLONG|GREEN|BLACK|WHITE",
        "One set can steep in a teapot.",
      ),
      group(
        "Words following “tooth”",
        "BRUSH|PASTE|PICK|ACHE",
        "One set follows something in your mouth.",
      ),
      group(
        "Geometric quadrilaterals",
        "SQUARE|RECTANGLE|RHOMBUS|TRAPEZOID",
        "One set always has four sides.",
      ),
      group(
        "Sailboat parts",
        "MAST|BOOM|KEEL|TILLER",
        "One set helps a small craft harness the wind.",
      ),
    ],
  },
  {
    id: "w12",
    groups: [
      group(
        "Culinary herbs",
        "BASIL|THYME|ROSEMARY|OREGANO",
        "One set might grow in a kitchen windowsill.",
      ),
      group(
        "Photography settings",
        "APERTURE|SHUTTER SPEED|ISO|WHITE BALANCE",
        "One set helps control a photograph.",
      ),
      group(
        "Words preceding “cake”",
        "PAN|CUP|CHEESE|SHORT",
        "One set goes before a sweet four-letter word.",
      ),
      group(
        "Common sewing stitches",
        "RUNNING|BACKSTITCH|CROSS|BLANKET",
        "One set can describe a stitch in fabric.",
      ),
    ],
  },
];
