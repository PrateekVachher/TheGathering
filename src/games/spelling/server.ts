import { words } from "./content";
import { quizModule } from "../trivia/server-core";

export const module = quizModule("spelling", words, { spoken: true });
