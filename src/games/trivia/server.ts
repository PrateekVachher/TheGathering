import { questions } from "./content";
import { quizModule } from "./server-core";

export const module = quizModule("trivia", questions);
