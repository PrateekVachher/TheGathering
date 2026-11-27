import type { GameId, GameModule } from "../shared/types";
import { module as feud } from "../games/feud/server";
import { module as trivia } from "../games/trivia/server";
import { module as categories } from "../games/categories/server";
import { module as drawing } from "../games/drawing/server";
import { module as clues } from "../games/clues/server";
import { module as spelling } from "../games/spelling/server";
import { module as connections } from "../games/connections/server";
import { module as emoji } from "../games/emoji/server";
import { module as picture } from "../games/picture/server";
import { module as telephone } from "../games/telephone/server";
import { module as puzzle } from "../games/puzzle/server";
import { module as charades } from "../games/charades/server";
import { module as gratitude } from "../games/gratitude/server";
import { module as bluff } from "../games/bluff/server";
import { module as predict } from "../games/predict/server";
import { module as mafia } from "../games/mafia/server";
import { module as headsup } from "../games/headsup/server";
import { module as buzzer } from "../games/buzzer/server";
export const games: Record<GameId, GameModule> = {
  buzzer,
  feud,
  trivia,
  categories,
  drawing,
  clues,
  spelling,
  connections,
  emoji,
  picture,
  telephone,
  puzzle,
  charades,
  gratitude,
  bluff,
  predict,
  mafia,
  headsup,
};
