import { z } from "zod";
import {
  addScore,
  normalize,
  requireHost,
  requirePlayer,
  text,
} from "../../shared/types";
import type { Data, GameModule, GameState } from "../../shared/types";
import {
  base,
  lifecycle,
  phase,
  pick,
  scribes,
  teamFor,
  view,
} from "../trivia/server-core";
import { boards } from "./content";

const lastSchema = z.object({
  answer: z.string(),
  team: z.number(),
  matched: z.boolean(),
  accepted: z.boolean(),
  wasSteal: z.boolean(),
  strike: z.boolean(),
});
const schema = z.object({
  // Snapshots from before game-master mode must keep the playing host's key hidden.
  mode: z.enum(["master", "player"]).default("player"),
  itemId: z.string(),
  control: z.number().int().min(0).max(1),
  active: z.number().int().min(0).max(1),
  strikes: z.number().int().min(0).max(3),
  steal: z.boolean(),
  bank: z.number(),
  roundBanks: z
    .tuple([z.number().nonnegative(), z.number().nonnegative()])
    .default([0, 0]),
  revealed: z.array(z.number().int()),
  guesses: z.array(z.string()),
  extras: z.array(z.string()),
  last: lastSchema.nullable(),
  winner: z.number().int().min(-1).max(1),
  scored: z.boolean(),
  timedOut: z.boolean(),
});
const modeSchema = z.object({ mode: z.enum(["master", "player"]) });
const teamSchema = z.object({ team: z.union([z.literal(0), z.literal(1)]) });
const promptSchema = z.object({ promptId: z.string().min(1) });
const revealAnswerSchema = promptSchema.extend({
  index: z.number().int().nonnegative(),
});
function boardFor(id: string) {
  const result = boards.find((board) => board.id === id);
  if (!result) throw new Error("That house board is unavailable.");
  return result;
}
function score(state: GameState) {
  const data = schema.parse(state.data);
  if (data.scored) return;
  if (data.mode === "master") {
    // An unfinished steal is a failed steal; otherwise each team keeps its bank.
    const winner = data.winner < 0 && data.steal ? data.control : data.winner;
    if (winner >= 0) addScore(state, `team:${winner}`, data.bank);
    else
      data.roundBanks.forEach((points, team) =>
        addScore(state, `team:${team}`, points),
      );
    state.data.winner = winner;
    state.data.scored = true;
    return;
  }
  const winner = data.winner < 0 ? data.control : data.winner;
  addScore(state, `team:${winner}`, data.bank);
  state.data.winner = winner;
  state.data.scored = true;
}

export const module: GameModule = {
  id: "feud",
  create(ctx, used) {
    const selected = pick("feud", boards, used, ctx);
    return base(
      "feud",
      {
        mode: "master",
        itemId: selected.item.id,
        control: 0,
        active: 0,
        strikes: 0,
        steal: false,
        bank: 0,
        roundBanks: [0, 0],
        revealed: [],
        guesses: [],
        extras: [],
        last: null,
        winner: -1,
        scored: false,
        timedOut: false,
        exhausted: selected.exhausted,
      },
      selected.used,
    );
  },
  command(state, command, ctx) {
    const data = schema.parse(state.data);
    if (command.type === "set-mode") {
      requireHost(ctx);
      phase(state, ["briefing"]);
      const requested = modeSchema.safeParse(command.data);
      if (!requested.success)
        throw new Error("Choose Game master or Host plays too.");
      state.data.mode = requested.data.mode;
      return state;
    }
    if (
      lifecycle(
        state,
        command,
        ctx,
        () => {
          const next = module.create(ctx, state.used);
          next.data.mode = data.mode;
          next.data.control = (state.round - 1) % 2;
          next.data.active = next.data.control;
          state.data = next.data;
          state.used = next.used;
        },
        () => score(state),
      )
    ) {
      if (command.type === "timeout") state.data.timedOut = true;
      return state;
    }
    if (["reveal-answer", "select-team", "strike"].includes(command.type)) {
      requireHost(ctx);
      phase(state, ["playing"]);
      if (data.mode !== "master")
        throw new Error(
          "These controls are only available in Game master mode.",
        );
      if (command.type === "select-team") {
        const requested = teamSchema.safeParse(command.data);
        if (!requested.success) throw new Error("Choose team 1 or team 2.");
        if (data.steal)
          throw new Error(
            "Finish the opposing team's one steal attempt before switching teams.",
          );
        data.active = requested.data.team;
        data.control = requested.data.team;
      } else {
        const requested = promptSchema.safeParse(command.data);
        if (!requested.success || requested.data.promptId !== data.itemId)
          throw new Error(
            "That board is out of date. Use the current board's controls.",
          );
        if (command.type === "reveal-answer") {
          const selection = revealAnswerSchema.safeParse(command.data);
          const board = boardFor(data.itemId);
          if (
            !selection.success ||
            selection.data.index >= board.answers.length
          )
            throw new Error("Choose a valid answer slot on this board.");
          const index = selection.data.index;
          if (data.revealed.includes(index)) return state;
          data.revealed.push(index);
          const points = board.answers[index]!.points;
          data.roundBanks[data.active] += points;
          data.bank += points;
          if (data.steal) {
            data.winner = data.active;
            state.phase = "locked";
          } else if (data.revealed.length === board.answers.length) {
            state.phase = "locked";
          }
        } else if (data.steal) {
          data.winner = data.control;
          state.phase = "locked";
        } else {
          data.strikes++;
          if (data.strikes === 3) {
            data.steal = true;
            data.control = data.active;
            data.active = 1 - data.control;
          }
        }
      }
      Object.assign(state.data, data);
      return state;
    }
    if (command.type === "guess" || command.type === "submit") {
      phase(state, ["playing"]);
      if (data.mode !== "player")
        throw new Error(
          "In Game master mode, the host taps an answer or Strike. Typed guesses are available in Host plays too mode.",
        );
      const team = teamFor(ctx, command.data);
      if (team !== data.active) throw new Error("It is the other team’s turn.");
      if (ctx.role !== "host") {
        const actor = requirePlayer(ctx);
        const roster = ctx.players.filter(
          (player) =>
            player.approved && !player.pending && player.team === team,
        );
        const captain = roster[(state.round - 1) % Math.max(1, roster.length)];
        if (!captain || actor.id !== captain.id)
          throw new Error(
            "Let your rotating captain enter this team’s guess, or ask the host to record it.",
          );
      }
      const answer = text(command.data, "answer");
      const guess = normalize(answer);
      if (!guess) throw new Error("Say or enter a word, not just punctuation.");
      if (data.guesses.includes(guess))
        throw new Error(
          "That guess has already been tried. Choose another without taking a strike.",
        );
      const board = boardFor(data.itemId);
      const match = board.answers.findIndex((item) =>
        [item.label, ...item.aliases].some(
          (alias) => normalize(alias) === guess,
        ),
      );
      if (match >= 0 && data.revealed.includes(match))
        throw new Error("That house answer is already on the board.");
      data.guesses.push(guess);
      const correct = match >= 0;
      data.last = {
        answer,
        team,
        matched: correct,
        accepted: false,
        wasSteal: data.steal,
        strike: !correct && !data.steal,
      };
      if (correct) {
        data.revealed.push(match);
        data.bank += board.answers[match]!.points;
      }
      if (data.steal) {
        data.winner = correct ? team : data.control;
        state.phase = "locked";
      } else if (!correct) {
        data.strikes++;
        if (data.strikes >= 3) {
          data.steal = true;
          data.active = 1 - data.control;
        }
      } else if (data.revealed.length === board.answers.length) {
        data.winner = data.control;
        state.phase = "locked";
      }
      Object.assign(state.data, data);
      return state;
    }
    if (command.type === "accept") {
      requireHost(ctx);
      phase(state, ["playing", "locked"]);
      if (data.mode !== "player")
        throw new Error(
          "Accepting typed alternatives is only available in Host plays too mode. Use the room's score correction for a house ruling.",
        );
      if (!data.last || data.last.matched || data.last.accepted)
        throw new Error("There is no unmatched last guess to accept.");
      if (data.scored) throw new Error("The board has already been scored.");
      data.last.accepted = true;
      data.extras.push(data.last.answer);
      data.bank += 5;
      if (data.last.wasSteal) {
        data.winner = data.last.team;
        state.phase = "locked";
      } else if (data.last.strike) {
        data.strikes = Math.max(0, data.strikes - 1);
        data.steal = false;
        data.active = data.control;
        data.winner = -1;
        state.phase = data.timedOut ? "locked" : "playing";
      }
      Object.assign(state.data, data);
      return state;
    }
    throw new Error("Unknown game action.");
  },
  project(state, ctx) {
    const data = schema.parse(state.data);
    const board = boardFor(data.itemId);
    const revealed = state.phase === "reveal" || state.phase === "results";
    const visible: Data = {
      mode: data.mode,
      itemId: data.itemId,
      prompt: board.prompt,
      active: data.active,
      control: data.control,
      strikes: data.strikes,
      steal: data.steal,
      bank: data.bank,
      winner: revealed ? data.winner : -1,
      captains: scribes(ctx, state.round),
      board: board.answers.map((answer, index) => ({
        index,
        answer: revealed || data.revealed.includes(index) ? answer.label : "",
        points: answer.points,
        matched: data.revealed.includes(index),
      })),
      lastGuess: data.last?.answer ?? "",
      extras: data.extras,
      mayAccept: Boolean(
        ctx.role === "host" &&
        data.mode === "player" &&
        !data.scored &&
        data.last &&
        !data.last.matched &&
        !data.last.accepted,
      ),
      exhausted: state.data.exhausted ?? false,
    };
    if (data.mode === "master") {
      visible.roundBanks = data.roundBanks;
      if (ctx.role === "host")
        visible.gmBoard = board.answers.map((answer, index) => ({
          index,
          answer: answer.label,
          points: answer.points,
          revealed: revealed || data.revealed.includes(index),
        }));
    }
    return view(state, visible);
  },
};
