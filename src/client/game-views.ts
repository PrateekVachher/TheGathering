import type { ComponentType } from "react";
import type { GameComponentProps, GameId } from "../shared/types";
import Feud from "../games/feud/View";
import Trivia from "../games/trivia/View";
import Categories from "../games/categories/View";
import Drawing from "../games/drawing/View";
import Clues from "../games/clues/View";
import Spelling from "../games/spelling/View";
import Connections from "../games/connections/View";
import Emoji from "../games/emoji/View";
import Picture from "../games/picture/View";
import Telephone from "../games/telephone/View";
import Puzzle from "../games/puzzle/View";
import Charades from "../games/charades/View";
import Gratitude from "../games/gratitude/View";
import Bluff from "../games/bluff/View";
import Predict from "../games/predict/View";
import Mafia from "../games/mafia/View";
import HeadsUp from "../games/headsup/View";
import Buzzer from "../games/buzzer/View";
export const gameViews: Record<GameId, ComponentType<GameComponentProps>> = {
  buzzer: Buzzer,
  feud: Feud,
  trivia: Trivia,
  categories: Categories,
  drawing: Drawing,
  clues: Clues,
  spelling: Spelling,
  connections: Connections,
  emoji: Emoji,
  picture: Picture,
  telephone: Telephone,
  puzzle: Puzzle,
  charades: Charades,
  gratitude: Gratitude,
  bluff: Bluff,
  predict: Predict,
  mafia: Mafia,
  headsup: HeadsUp,
};
