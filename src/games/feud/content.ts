export interface HouseAnswer {
  label: string;
  aliases: string[];
  points: number;
}
export interface Board {
  id: string;
  prompt: string;
  answers: HouseAnswer[];
}
const rows: [string, [string, string[]][]][] = [
  [
    "Name something a guest does at the end of a party to secure an invitation to the next one.",
    [
      [
        "Washing dishes",
        ["dishes", "wash dishes", "washing up", "dishwashing"],
      ],
      [
        "Clearing the table",
        ["clear table", "clearing plates", "clear plates", "table clearing"],
      ],
      [
        "Packing leftovers",
        ["leftovers", "pack leftovers", "putting food away", "food storage"],
      ],
      ["Drying dishes", ["dry dishes", "drying up", "towel drying"]],
      [
        "Taking out trash",
        ["trash", "garbage", "take out garbage", "taking out the garbage"],
      ],
      ["Making coffee", ["coffee", "brewing coffee", "make coffee", "tea"]],
    ],
  ],
  [
    "Name something a person says five seconds before making an unnecessary purchase.",
    [
      ["I deserve it", ["treat yourself", "treat myself", "i earned it"]],
      ["It is on sale", ["sale", "it's on sale", "discount"]],
      ["I will use it every day", ["i need it", "ill use it every day"]],
      ["Future me can deal with it", ["future me problem", "future me"]],
      ["Everyone has one", ["everyone else has one", "everyone is buying it"]],
      ["Free shipping", ["shipping is free", "to get free shipping"]],
    ],
  ],
  [
    "Name something that turns one quick drink into an entire night out.",
    [
      ["That one persuasive friend", ["a friend", "friends", "peer pressure"]],
      ["A favorite song", ["music", "favorite song", "good music"]],
      ["Someone's birthday", ["birthday", "a birthday"]],
      ["No work tomorrow", ["weekend", "day off"]],
      ["Karaoke", ["singing", "karaoke bar"]],
      ["Running into old friends", ["old friends", "bumping into friends"]],
    ],
  ],
  [
    "Name something you open your phone to do, then immediately forget.",
    [
      ["Reply to a message", ["text back", "reply", "send a text", "message"]],
      ["Check the time", ["time", "look at the time"]],
      ["Look up an address", ["address", "directions", "maps"]],
      ["Make a call", ["call", "phone call"]],
      ["Check the weather", ["weather", "forecast"]],
      ["Order food", ["food delivery", "takeout", "takeaway"]],
    ],
  ],
  [
    "Name a sign your friend has entered their basically-thirty era.",
    [
      ["An early bedtime", ["bedtime", "sleeping early", "early nights"]],
      ["Complaining about their back", ["back pain", "backache", "bad back"]],
      ["An air fryer obsession", ["air fryer", "airfryer"]],
      [
        "Excitement about staying in",
        ["staying home", "staying in", "homebody"],
      ],
      [
        "Talking about house prices",
        ["mortgage", "house prices", "buying a house"],
      ],
      [
        "Joy over a good grocery deal",
        ["groceries", "grocery shopping", "grocery deals"],
      ],
    ],
  ],
  [
    "Name an excuse someone gives when they are late to brunch.",
    [
      ["Traffic", ["bad traffic", "traffic jam"]],
      ["I overslept", ["overslept", "alarm", "slept in"]],
      ["No parking", ["parking", "finding parking"]],
      ["The train was delayed", ["train", "bus", "transit"]],
      ["I could not find my keys", ["keys", "lost keys"]],
      [
        "I was waiting for everyone else",
        ["waiting for others", "thought you were late"],
      ],
    ],
  ],
  [
    "Name something that wakes up a group chat that has been silent for weeks.",
    [
      ["Juicy gossip", ["gossip", "news", "drama"]],
      ["A ridiculous meme", ["meme", "memes", "funny video"]],
      ["A trip proposal", ["trip", "travel plans", "vacation plans"]],
      [
        "An engagement announcement",
        ["engagement", "wedding", "getting married"],
      ],
      [
        "An embarrassing old photo",
        ["old photo", "throwback", "embarrassing photo"],
      ],
      ["Free food", ["food", "free pizza", "free stuff"]],
    ],
  ],
  [
    "Name something people confidently pretend to understand at work.",
    [
      ["Company acronyms", ["acronyms", "abbreviations", "jargon"]],
      ["A complicated spreadsheet", ["spreadsheet", "excel", "formulas"]],
      ["The actual strategy", ["strategy", "vision", "the plan"]],
      ["AI buzzwords", ["ai", "artificial intelligence", "machine learning"]],
      ["Someone else's job title", ["job titles", "titles", "what people do"]],
      ["The project deadline", ["deadline", "timelines", "timeline"]],
    ],
  ],
  [
    "Name something you do when your camera accidentally turns on during a video call.",
    [
      ["Fix your hair", ["hair", "fix hair"]],
      ["Sit up straight", ["sit up", "posture"]],
      [
        "Turn it off immediately",
        ["turn camera off", "camera off", "switch it off"],
      ],
      ["Find a real shirt", ["shirt", "get dressed", "put on a shirt"]],
      [
        "Check the background",
        ["background", "hide the mess", "clean background"],
      ],
      ["Wave like this was intentional", ["wave", "smile", "act normal"]],
    ],
  ],
  [
    "Name something a friend says when they definitely want a bite of your food.",
    [
      ["That looks good", ["looks good", "that looks amazing"]],
      [
        "Are you finishing that",
        ["are you going to finish that", "you finishing that"],
      ],
      ["Just one bite", ["one bite", "can i try it", "let me try"]],
      [
        "I should have ordered that",
        ["i want what you ordered", "ordered the wrong thing"],
      ],
      ["Want to swap", ["trade", "swap", "try mine"]],
      [
        "I am only checking the seasoning",
        ["checking seasoning", "taste test", "quality control"],
      ],
    ],
  ],
  [
    "Name something you cannot find when you are already running late.",
    [
      ["Keys", ["car keys", "house keys"]],
      ["Phone", ["my phone", "cellphone"]],
      ["Wallet", ["purse", "cardholder"]],
      ["The other shoe", ["shoe", "shoes", "matching shoe"]],
      ["Earbuds", ["headphones", "airpods"]],
      ["Glasses", ["spectacles", "sunglasses"]],
    ],
  ],
  [
    "Name something that can start a wildly passionate debate at a party.",
    [
      ["Pineapple on pizza", ["pineapple", "pizza toppings"]],
      ["A TV finale", ["tv ending", "show ending", "series finale"]],
      ["The best movie", ["movies", "favorite movie", "best film"]],
      ["A sports rivalry", ["sports", "football", "soccer"]],
      [
        "The correct way to load a dishwasher",
        ["dishwasher", "loading the dishwasher"],
      ],
      ["Whose playlist is better", ["music taste", "playlists", "playlist"]],
    ],
  ],
  [
    "Name something people call a hobby but mostly just buy supplies for.",
    [
      ["Exercise", ["fitness", "working out", "gym", "running"]],
      ["Art", ["painting", "drawing", "crafts"]],
      ["Photography", ["cameras", "taking photos"]],
      ["Cooking", ["baking", "kitchen gadgets"]],
      ["Reading", ["books", "buying books"]],
      ["Gardening", ["plants", "houseplants", "plant collecting"]],
    ],
  ],
  [
    "Name something people do to look busy when their manager walks past.",
    [
      ["Type very quickly", ["typing", "type", "pretend to type"]],
      ["Open a spreadsheet", ["excel", "spreadsheets"]],
      [
        "Stare seriously at the screen",
        ["stare at screen", "look serious", "concentrate"],
      ],
      ["Put on headphones", ["headphones", "headset"]],
      [
        "Carry a notebook somewhere",
        ["notebook", "walk with papers", "carry papers"],
      ],
      [
        "Ask a suspiciously work-related question",
        ["ask a question", "talk about work", "work question"],
      ],
    ],
  ],
  [
    "Name something that makes a vacation photo look more glamorous than the actual vacation.",
    [
      ["A filter", ["filters", "editing", "photo editing"]],
      ["A perfect sunset", ["sunset", "golden hour"]],
      ["Cropping out the crowd", ["crop", "cropping", "no crowds"]],
      ["A dramatic pose", ["posing", "pose"]],
      ["Fancy sunglasses", ["sunglasses", "designer sunglasses"]],
      [
        "A hotel they are not staying in",
        ["fancy hotel", "hotel lobby", "borrowed location"],
      ],
    ],
  ],
  [
    "Name a reason someone pauses a movie every five minutes.",
    [
      ["Bathroom break", ["bathroom", "toilet", "restroom"]],
      ["Getting snacks", ["snacks", "food", "popcorn"]],
      ["Looking up an actor", ["actor", "imdb", "who is that actor"]],
      [
        "Asking what is happening",
        ["confused", "explain the plot", "plot questions"],
      ],
      ["Replying to a message", ["phone", "texting", "messages"]],
      [
        "Explaining a theory nobody asked for",
        ["theories", "theory", "explaining their theory"],
      ],
    ],
  ],
  [
    "Name something that vanishes forever after you put it somewhere safe.",
    [
      ["Passport", ["my passport", "passports"]],
      ["Spare keys", ["keys", "backup keys"]],
      ["Gift card", ["gift cards", "voucher"]],
      [
        "Important paperwork",
        ["documents", "paperwork", "warranty", "certificate"],
      ],
      ["Jewelry", ["jewellery", "ring", "earrings"]],
      ["A charging cable", ["charger", "cable", "charging cable"]],
    ],
  ],
  [
    "Name something that briefly makes an adult feel like they have their life together.",
    [
      ["Clean laundry", ["laundry", "folded laundry"]],
      ["Meal prep", ["meal prepping", "prepared meals"]],
      ["Paying a bill on time", ["paying bills", "bills", "paid rent"]],
      ["An empty sink", ["clean sink", "washed dishes"]],
      ["A booked dentist appointment", ["dentist", "appointments", "calendar"]],
      [
        "Matching food containers",
        ["matching containers", "tupperware", "organized containers"],
      ],
    ],
  ],
  [
    "Name something people promise they will stop doing, then do again that same night.",
    [
      ["Scrolling in bed", ["scrolling", "doomscrolling", "phone in bed"]],
      [
        "Watching one more episode",
        ["another episode", "binge watching", "watching tv"],
      ],
      ["Ordering takeout", ["takeout", "food delivery", "takeaway"]],
      ["Checking work email", ["email", "work emails"]],
      ["Online shopping", ["shopping", "buying things"]],
      [
        "Staying up too late",
        ["late bedtime", "staying up late", "not sleeping"],
      ],
    ],
  ],
  [
    "Name something people call self-care when they are avoiding a responsibility.",
    [
      ["Taking a nap", ["nap", "sleeping", "sleep"]],
      ["Watching a whole season", ["tv", "binge watching", "netflix"]],
      ["Ordering comfort food", ["takeout", "food delivery", "comfort food"]],
      ["Online shopping", ["shopping", "retail therapy"]],
      ["A very long bath", ["bath", "bubble bath"]],
      ["Canceling plans", ["cancelling plans", "staying home", "saying no"]],
    ],
  ],
  [
    "Name something secretly taking up most of your phone storage.",
    [
      ["Photos", ["pictures", "selfies", "camera roll"]],
      ["Videos", ["video clips", "concert videos"]],
      ["Screenshots you will never read", ["screenshots", "screen shots"]],
      ["Group-chat memes", ["memes", "chat photos", "whatsapp"]],
      ["Apps you forgot about", ["apps", "unused apps", "games"]],
      [
        "Offline downloads",
        ["downloads", "downloaded shows", "downloaded music"],
      ],
    ],
  ],
  [
    "Name something chaotic that a friend insists is actually a system.",
    [
      ["A pile of clothes", ["clothes", "laundry chair", "clothes chair"]],
      ["Forty open browser tabs", ["tabs", "browser tabs"]],
      ["Their email inbox", ["email", "inbox"]],
      ["A messy desk", ["desk", "workspace"]],
      ["Their suitcase", ["packing", "suitcase"]],
      [
        "A fridge full of mystery containers",
        ["fridge", "refrigerator", "food containers"],
      ],
    ],
  ],
  [
    "Name something that turns a casual board game into a major sporting event.",
    [
      [
        "An argument about the rules",
        ["rules", "rule argument", "house rules"],
      ],
      ["Loud trash talk", ["trash talk", "taunting"]],
      ["A homemade scoreboard", ["scoreboard", "keeping score"]],
      ["Secret alliances", ["alliances", "teaming up"]],
      ["A dramatic final round", ["final round", "tiebreak", "tie breaker"]],
      [
        "Someone announcing they never lose",
        ["competitive friend", "competitive person", "never lose"],
      ],
    ],
  ],
  [
    "Name something people do the instant their plane lands.",
    [
      ["Turn on their phone", ["phone", "airplane mode", "check messages"]],
      ["Unbuckle their seatbelt", ["seatbelt", "unbuckle"]],
      ["Stand up too early", ["stand up", "standing"]],
      [
        "Text that they have landed",
        ["text family", "text friends", "landed message"],
      ],
      [
        "Check the connection",
        ["connecting flight", "connection", "next gate"],
      ],
      ["Start looking for their bag", ["bag", "luggage", "overhead bin"]],
    ],
  ],
  [
    "Name something someone orders after saying they only want a light snack.",
    [
      ["Loaded nachos", ["nachos"]],
      ["A whole pizza", ["pizza"]],
      ["A burger", ["burger", "cheeseburger"]],
      ["A mountain of fries", ["fries", "french fries", "chips"]],
      ["A basket of wings", ["wings", "chicken wings"]],
      ["An entire plate of dumplings", ["dumplings", "gyoza", "momos"]],
    ],
  ],
  [
    "Name something your streaming service knows about you better than your friends do.",
    [
      ["Your comfort show", ["favorite show", "comfort series", "rewatching"]],
      ["Your bedtime", ["sleep schedule", "when you sleep"]],
      ["Your celebrity crush", ["crush", "favorite actor"]],
      [
        "How long you really watch",
        ["watch time", "binge habits", "screen time"],
      ],
      [
        "Your guilty-pleasure genre",
        ["genre", "guilty pleasure", "reality tv"],
      ],
      [
        "How often you abandon a show",
        ["unfinished shows", "giving up", "abandoned shows"],
      ],
    ],
  ],
  [
    "Name a piece of technology that needs an update at the worst possible moment.",
    [
      ["Laptop", ["computer", "pc", "windows"]],
      ["Phone", ["smartphone", "iphone", "android"]],
      ["Smart TV", ["tv", "television"]],
      ["Game console", ["console", "playstation", "xbox"]],
      ["A work app", ["app", "teams", "zoom", "software"]],
      ["Smartwatch", ["watch", "apple watch"]],
    ],
  ],
  [
    "Name something people will cross the city for but will not cross the room to get at home.",
    [
      ["Good coffee", ["coffee", "iced coffee"]],
      ["A favorite pizza", ["pizza", "favorite food"]],
      ["A concert", ["live music", "music", "show"]],
      [
        "A limited-edition dessert",
        ["dessert", "pastry", "donuts", "doughnuts"],
      ],
      ["A pop-up shop", ["pop up", "shopping", "limited drop"]],
      ["A friend's party", ["party", "friends", "seeing friends"]],
    ],
  ],
  [
    "Name a place you will hear we should totally do this more often.",
    [
      ["Brunch", ["breakfast", "brunch place"]],
      ["A reunion", ["reunion", "catch up"]],
      ["Game night", ["board game night", "games"]],
      ["A wedding", ["wedding reception"]],
      ["A night out", ["bar", "pub", "going out"]],
      ["A workout class", ["gym", "exercise class", "yoga"]],
    ],
  ],
  [
    "Name a subtle sign the host wants everyone to go home.",
    [
      ["Starting to clean up", ["cleaning", "tidying", "washing dishes"]],
      ["Turning on all the lights", ["lights", "lights on"]],
      ["An enormous yawn", ["yawning", "yawn"]],
      ["Turning off the music", ["music off", "stopping music"]],
      [
        "Handing out leftovers",
        ["leftovers", "food containers", "packing food"],
      ],
      [
        "Mentioning tomorrow's early start",
        ["early start", "work tomorrow", "checking the time"],
      ],
    ],
  ],
  [
    "Name something that makes a video call feel longer than it really is.",
    [
      [
        "Someone talking on mute",
        ["on mute", "muted microphone", "you are muted"],
      ],
      ["A frozen screen", ["screen freeze", "frozen video"]],
      ["An echo", ["echoing", "audio echo"]],
      ["Screen-sharing trouble", ["screen share", "sharing the wrong screen"]],
      ["A surprise presentation", ["presentation", "slide deck"]],
      ["Nobody saying goodbye first", ["awkward goodbye", "awkward ending"]],
    ],
  ],
  [
    "Name something a group trip needs before anyone has actually booked anything.",
    [
      ["A group chat", ["chat", "whatsapp group"]],
      ["A shared spreadsheet", ["spreadsheet", "google sheet"]],
      ["A wildly optimistic budget", ["budget", "cost estimate"]],
      ["A poll nobody answers", ["poll", "date poll"]],
      ["An unofficial organizer", ["organizer", "planner"]],
      ["A destination mood board", ["mood board", "pinterest board"]],
    ],
  ],
  [
    "Name something people do while pretending they are about to start cleaning.",
    [
      ["Choose the perfect playlist", ["playlist", "pick music"]],
      ["Make a coffee", ["coffee", "make tea"]],
      ["Scroll their phone", ["scroll", "social media"]],
      ["Buy more storage boxes", ["storage boxes", "organizers"]],
      ["Watch cleaning videos", ["cleaning videos", "cleaning tutorials"]],
      ["Take a before photo", ["before photo", "take pictures"]],
    ],
  ],
  [
    "Name something that becomes a personality trait after one good experience.",
    [
      ["Running a race", ["running", "marathon", "5k"]],
      ["Making sourdough", ["sourdough", "baking bread"]],
      ["Taking a cold plunge", ["cold plunge", "ice bath"]],
      ["Visiting Italy", ["italy", "italian vacation"]],
      ["Trying pickleball", ["pickleball"]],
      ["Buying an espresso machine", ["espresso", "making coffee"]],
    ],
  ],
  [
    "Name something people check repeatedly even though it has not changed.",
    [
      ["The fridge", ["refrigerator", "fridge contents"]],
      ["A delivery tracker", ["tracking", "parcel tracker"]],
      ["The weather forecast", ["weather", "forecast"]],
      ["Their bank balance", ["bank account", "balance"]],
      ["An unread message", ["message", "read receipt"]],
      ["The oven", ["oven window", "baking timer"]],
    ],
  ],
  [
    "Name something that starts an argument during a very friendly game night.",
    [
      ["Reading the rules", ["rules", "rule interpretation"]],
      ["Someone taking too long", ["slow turns", "taking forever"]],
      ["A disputed score", ["score", "scoring"]],
      ["An alleged cheater", ["cheating", "cheater"]],
      ["An alliance", ["teaming up", "alliances"]],
      ["Who goes first", ["first turn", "starting player"]],
    ],
  ],
  [
    "Name something people buy to become a new person on Monday.",
    [
      ["A gym membership", ["gym", "fitness membership"]],
      ["A fancy planner", ["planner", "journal"]],
      ["Meal-prep containers", ["meal prep", "food containers"]],
      ["Running shoes", ["trainers", "sneakers"]],
      ["A giant water bottle", ["water bottle", "hydration bottle"]],
      ["A language-learning subscription", ["language app", "language course"]],
    ],
  ],
  [
    "Name something that mysteriously disappears in a shared kitchen.",
    [
      ["Teaspoons", ["spoons", "small spoons"]],
      ["Container lids", ["lids", "tupperware lids"]],
      ["The good snacks", ["snacks", "biscuits"]],
      ["Clean mugs", ["mugs", "coffee cups"]],
      ["The dish sponge", ["sponge", "scrubber"]],
      ["The last splash of milk", ["milk", "coffee milk"]],
    ],
  ],
  [
    "Name something a person says while losing at a video game.",
    [
      ["It is lagging", ["lag", "bad internet"]],
      ["The controller is broken", ["controller", "broken controller"]],
      ["I am just warming up", ["warming up", "warmup"]],
      ["I pressed that button", ["pressed it", "button did not work"]],
      ["One more round", ["rematch", "play again"]],
      ["Let me change the settings", ["settings", "sensitivity"]],
    ],
  ],
  [
    "Name something you pack for a weekend away as if civilization will be unavailable.",
    [
      ["Far too many outfits", ["clothes", "extra outfits"]],
      ["Emergency snacks", ["snacks", "food"]],
      ["Every possible charger", ["chargers", "cables"]],
      ["A full skincare routine", ["skincare", "toiletries"]],
      ["Medicine for every scenario", ["medicine", "first aid kit"]],
      ["Three different pairs of shoes", ["shoes", "extra shoes"]],
    ],
  ],
  [
    "Name a tiny victory that deserves a celebration on a weekday.",
    [
      ["Catching the train", ["train", "catching the bus"]],
      ["A canceled meeting", ["meeting canceled", "no meeting"]],
      ["Finding a parking spot", ["parking", "parking space"]],
      ["Finishing the laundry", ["laundry", "empty hamper"]],
      ["Perfectly ripe avocado", ["ripe avocado", "avocado"]],
      ["Remembering a password", ["password", "logging in first try"]],
    ],
  ],
  [
    "Name something you do when a restaurant menu is only available by QR code.",
    [
      ["Look for phone signal", ["signal", "mobile data"]],
      ["Ask for Wi-Fi", ["wifi", "wifi password"]],
      ["Borrow someone else's phone", ["borrow phone", "use a friends phone"]],
      ["Ask for a paper menu", ["paper menu", "real menu"]],
      ["Zoom in repeatedly", ["zoom", "enlarge text"]],
      ["Order what your friend orders", ["same as them", "copy an order"]],
    ],
  ],
  [
    "Name something that makes an ordinary walk feel like a side quest.",
    [
      ["Meeting a friendly dog", ["dog", "petting a dog"]],
      ["Finding a new cafe", ["cafe", "coffee shop"]],
      ["Taking a wrong turn", ["getting lost", "wrong turn"]],
      ["Spotting a yard sale", ["yard sale", "garage sale"]],
      ["A sudden rainstorm", ["rain", "rainstorm"]],
      ["Finding money", ["money", "coin"]],
    ],
  ],
  [
    "Name something people say while trying to end a phone conversation.",
    [
      ["I will let you go", ["let you go", "let you get on"]],
      ["My battery is dying", ["low battery", "battery"]],
      ["Dinner is ready", ["food is ready", "dinner"]],
      ["I am about to lose signal", ["bad signal", "going through a tunnel"]],
      ["We should catch up soon", ["catch up soon", "talk soon"]],
      ["Someone is at the door", ["doorbell", "visitor"]],
    ],
  ],
  [
    "Name something that makes people suddenly interested in the office.",
    [
      ["Free lunch", ["lunch", "free pizza"]],
      ["A friendly office dog", ["dog", "office pet"]],
      ["A shorter commute", ["commute", "less traffic"]],
      ["A working air conditioner", ["air conditioning", "ac"]],
      ["Seeing their favorite coworker", ["coworker", "work friend"]],
      ["A very good coffee machine", ["coffee machine", "espresso machine"]],
    ],
  ],
  [
    "Name something a person does before taking a photo of their dinner.",
    [
      ["Move everyone's hands away", ["hands away", "stop people eating"]],
      ["Find better lighting", ["lighting", "turn on a light"]],
      ["Rearrange the cutlery", ["cutlery", "move utensils"]],
      ["Stand on tiptoes", ["tiptoes", "stand up"]],
      ["Wipe the phone lens", ["clean lens", "wipe lens"]],
      ["Choose a filter", ["filter", "camera filter"]],
    ],
  ],
  [
    "Name something that turns a quick supermarket trip into an expensive adventure.",
    [
      ["Shopping while hungry", ["hungry", "hunger"]],
      ["The middle aisle", ["special buys", "random bargains"]],
      ["A free sample", ["samples", "tasting stand"]],
      ["A buy-one-get-one offer", ["bogof", "two for one"]],
      ["Seasonal decorations", ["decorations", "holiday aisle"]],
      ["Forgetting the shopping list", ["no list", "forgot list"]],
    ],
  ],
  [
    "Name something people do when a favorite song comes on in public.",
    [
      ["Sing along", ["singing", "sing"]],
      ["Dance in place", ["dancing", "dance"]],
      ["Turn up the volume", ["volume", "turn it up"]],
      ["Tell everyone it is their song", ["my song", "this is my song"]],
      ["Film a short video", ["record video", "film"]],
      [
        "Look for a friend to share the moment",
        ["find a friend", "make eye contact"],
      ],
    ],
  ],
  [
    "Name something you find when finally cleaning out a bag you use every day.",
    [
      ["Old receipts", ["receipts", "receipt"]],
      ["A forgotten snack", ["snack", "granola bar"]],
      ["Loose coins", ["coins", "change"]],
      ["A mystery cable", ["cable", "charger cable"]],
      ["Too many pens", ["pens", "pen"]],
      ["A missing lip balm", ["lip balm", "chapstick"]],
    ],
  ],
  [
    "Name something that gets dramatically harder after you get comfortable on the couch.",
    [
      ["Getting a glass of water", ["water", "getting a drink"]],
      ["Finding the remote", ["remote", "tv remote"]],
      ["Answering the door", ["door", "doorbell"]],
      ["Charging your phone", ["charger", "plugging in phone"]],
      ["Turning off a light", ["light switch", "lights off"]],
      ["Going to bed", ["bedtime", "moving to bed"]],
    ],
  ],
];
const points = [30, 24, 18, 12, 10, 6];
export const boards: Board[] = rows.map(([prompt, answers], index) => ({
  id: `f${index + 1}`,
  prompt,
  answers: answers.map(([label, aliases], answer) => ({
    label,
    aliases,
    points: points[answer]!,
  })),
}));
