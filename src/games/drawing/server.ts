import { z } from "zod";
import {
  addScore,
  normalize,
  requireHost,
  requirePlayer,
} from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Phase,
} from "../../shared/types";
import { prompts } from "./content";
import { MAX_STROKES, strokeSchema, strokesSchema } from "./ink";

const teamSchema = z.union([z.literal(0), z.literal(1)]);
const dataSchema = z.object({
  promptId: z.string(),
  prompt: z.string(),
  mode: z.enum(["digital", "paper"]),
  facilitator: z.boolean(),
  peekTeam: teamSchema.nullable(),
  drawers: z
    .array(z.object({ id: z.string(), name: z.string(), team: teamSchema }))
    .length(2),
  seenPromptBy: z.array(z.string()).max(12).default([]),
  canvases: z.tuple([strokesSchema, strokesSchema]),
  guesses: z.tuple([z.string(), z.string()]),
  winners: z.array(teamSchema).max(2),
  wonAt: z.number().nullable(),
});
type DrawingData = z.infer<typeof dataSchema>;
const activePlayers = (ctx: GameContext) =>
  ctx.players.filter((player) => player.approved && !player.pending);
function connected(ctx: GameContext, id: string) {
  return (
    ctx.players.some((player) => player.id === id && player.connected) ||
    (ctx.role === "host" && ctx.actor?.id === id)
  );
}
function drawers(
  ctx: GameContext,
  round: number,
  mode: DrawingData["mode"],
): DrawingData["drawers"] {
  return ([0, 1] as const).map((team) => {
    const members = activePlayers(ctx).filter(
      (player) =>
        player.team === team && (mode === "paper" || connected(ctx, player.id)),
    );
    const player = members[(round - 1) % members.length];
    return {
      id: player?.id ?? "",
      name: player?.name ?? "Connect a drawing device",
      team,
    };
  });
}
function rememberDrawers(data: DrawingData) {
  data.seenPromptBy = [
    ...new Set([
      ...data.seenPromptBy,
      ...data.drawers.map((drawer) => drawer.id).filter(Boolean),
    ]),
  ];
}
function fresh(
  ctx: GameContext,
  round: number,
  used: string[],
  mode: DrawingData["mode"] = "digital",
  facilitator = false,
): DrawingData {
  const available = prompts.filter((prompt) => !used.includes(prompt.id));
  const prompt = available[Math.floor(ctx.random() * available.length)];
  if (!prompt)
    throw new Error(
      "All drawing prompts have been used. Start a new session for a fresh deck.",
    );
  used.push(prompt.id);
  const chosen = drawers(ctx, round, mode);
  return {
    promptId: prompt.id,
    prompt: prompt.text,
    mode,
    facilitator,
    peekTeam: null,
    drawers: chosen,
    seenPromptBy: chosen.map((drawer) => drawer.id).filter(Boolean),
    canvases: [[], []],
    guesses: ["", ""],
    winners: [],
    wonAt: null,
  };
}
function inPhase(state: GameState, ...phases: Phase[]) {
  if (!phases.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}
function award(
  state: GameState,
  data: DrawingData,
  team: 0 | 1,
  ctx: GameContext,
) {
  if (data.winners.includes(team)) return;
  if (
    state.phase !== "playing" &&
    !(
      state.phase === "locked" &&
      data.wonAt !== null &&
      ctx.now - data.wonAt <= 1500
    )
  ) {
    throw new Error("Guessing is closed. Reveal the round to continue.");
  }
  if (data.wonAt === null) data.wonAt = ctx.now;
  data.winners.push(team);
  addScore(state, `team:${team}`);
  state.phase = "locked";
}

export const module: GameModule = {
  id: "drawing",
  create(ctx, previousUsed) {
    const used = [
      ...new Set(
        previousUsed.filter((id) => prompts.some((prompt) => prompt.id === id)),
      ),
    ];
    return {
      id: "drawing",
      phase: "briefing",
      round: 1,
      rounds: 3,
      data: fresh(ctx, 1, used),
      scores: { "team:0": 0, "team:1": 0 },
      used,
    };
  },
  command(state, command, ctx) {
    const data = dataSchema.parse(state.data);
    switch (command.type) {
      case "mode": {
        requireHost(ctx);
        inPhase(state, "briefing");
        data.mode = z
          .object({ mode: z.enum(["digital", "paper"]) })
          .strict()
          .parse(command.data).mode;
        data.facilitator = false;
        data.peekTeam = null;
        rememberDrawers(data);
        data.drawers = drawers(ctx, state.round, data.mode);
        rememberDrawers(data);
        break;
      }
      case "take-drawing": {
        inPhase(state, "briefing", "playing");
        const actor = requirePlayer(ctx);
        if (ctx.role === "display" || data.mode !== "digital")
          throw new Error(
            "Switch drawing devices from a team controller in digital mode.",
          );
        if (actor.team !== 0 && actor.team !== 1)
          throw new Error("Join a team before taking its drawing device.");
        const request = z
          .object({ promptId: z.string(), drawerId: z.string() })
          .strict()
          .parse(command.data);
        if (request.promptId !== data.promptId)
          throw new Error("That drawing belongs to an earlier round.");
        if (request.drawerId !== data.drawers[actor.team]!.id)
          throw new Error(
            "Another device has already taken over. Use the current controls.",
          );
        rememberDrawers(data);
        data.drawers[actor.team] = {
          id: actor.id,
          name: actor.name,
          team: actor.team,
        };
        rememberDrawers(data);
        break;
      }
      case "facilitator": {
        requireHost(ctx);
        inPhase(state, "briefing", "playing", "locked");
        if (data.mode !== "paper")
          throw new Error(
            "Facilitator access is only available in paper mode.",
          );
        data.facilitator = z
          .object({ enabled: z.boolean() })
          .strict()
          .parse(command.data).enabled;
        break;
      }
      case "paper-peek": {
        requireHost(ctx);
        inPhase(state, "briefing", "playing", "locked");
        if (data.mode !== "paper")
          throw new Error("Use the drawer’s phone in digital mode.");
        const request = z
          .object({ team: teamSchema, visible: z.boolean() })
          .strict()
          .parse(command.data);
        data.peekTeam = request.visible ? request.team : null;
        break;
      }
      case "begin":
        requireHost(ctx);
        inPhase(state, "briefing");
        for (const team of [0, 1]) {
          const members = activePlayers(ctx).filter(
            (player) => player.team === team,
          );
          if (!members.length)
            throw new Error(
              "Add at least one player to each team before starting.",
            );
          if (
            data.mode === "digital" &&
            members.filter(
              (player) =>
                player.connected ||
                (ctx.role === "host" && ctx.actor?.id === player.id),
            ).length < 1
          ) {
            throw new Error(
              "Connect one drawing device on each team, or choose paper mode. Teammates can guess aloud without phones.",
            );
          }
        }
        {
          const available = drawers(ctx, state.round, data.mode);
          data.drawers = data.drawers.map((drawer, team) =>
            activePlayers(ctx).some(
              (player) =>
                player.id === drawer.id &&
                player.team === team &&
                (data.mode === "paper" || connected(ctx, player.id)),
            )
              ? drawer
              : available[team]!,
          );
          rememberDrawers(data);
        }
        data.peekTeam = null;
        state.phase = "playing";
        break;
      case "stroke": {
        inPhase(state, "playing");
        const actor = requirePlayer(ctx);
        if (ctx.role === "display" || data.mode !== "digital")
          throw new Error(
            "Drawing is only available on the drawer’s device in digital mode.",
          );
        const drawer = data.drawers.find((entry) => entry.id === actor.id);
        if (!drawer) throw new Error("Only this round’s drawer can draw.");
        const { stroke } = z
          .object({ stroke: strokeSchema })
          .strict()
          .parse(command.data);
        const strokes = data.canvases[drawer.team];
        if (strokes.some((existing) => existing.id === stroke.id)) break;
        if (strokes.length >= MAX_STROKES)
          throw new Error(
            "The canvas is full. Undo or clear a stroke before drawing more.",
          );
        strokes.push(stroke);
        break;
      }
      case "undo":
      case "clear": {
        inPhase(state, "playing");
        const actor = requirePlayer(ctx);
        const drawer = data.drawers.find((entry) => entry.id === actor.id);
        if (ctx.role === "display" || !drawer || data.mode !== "digital")
          throw new Error(
            "Only the active digital drawer can change this canvas.",
          );
        if (command.type === "clear") data.canvases[drawer.team] = [];
        else data.canvases[drawer.team].pop();
        break;
      }
      case "guess": {
        inPhase(state, "playing", "locked");
        const actor = requirePlayer(ctx);
        if (ctx.role === "display" || data.mode !== "digital")
          throw new Error("Use spoken guesses in paper mode.");
        if (actor.team !== 0 && actor.team !== 1)
          throw new Error("Join a team before guessing.");
        if (
          data.seenPromptBy.includes(actor.id) ||
          data.drawers.some((drawer) => drawer.id === actor.id)
        )
          throw new Error(
            "Drawers who have seen this prompt cannot submit guesses this round.",
          );
        if (
          state.phase === "locked" &&
          (data.wonAt === null || ctx.now - data.wonAt > 1500)
        )
          throw new Error("Guessing is closed.");
        const { answer } = z
          .object({ answer: z.string().trim().min(1).max(160) })
          .strict()
          .parse(command.data);
        data.guesses[actor.team] = answer;
        if (normalize(answer) === normalize(data.prompt))
          award(state, data, actor.team, ctx);
        break;
      }
      case "correct": {
        requireHost(ctx);
        inPhase(state, "playing", "locked");
        const request = z
          .object({ team: teamSchema, promptId: z.string() })
          .strict()
          .parse(command.data);
        if (request.promptId !== data.promptId)
          throw new Error("That call belongs to a previous round.");
        award(state, data, request.team, ctx);
        break;
      }
      case "timeout":
        requireHost(ctx);
        inPhase(state, "playing", "locked");
        state.phase = "locked";
        data.peekTeam = null;
        break;
      case "reveal":
        requireHost(ctx);
        inPhase(state, "playing", "locked", "reveal");
        state.phase = "reveal";
        break;
      case "next":
        requireHost(ctx);
        inPhase(state, "reveal");
        if (state.round >= state.rounds) state.phase = "results";
        else {
          state.round++;
          state.data = fresh(
            ctx,
            state.round,
            state.used,
            data.mode,
            data.facilitator,
          );
          state.phase = "briefing";
          return state;
        }
        break;
      default:
        throw new Error("Unknown drawing command.");
    }
    state.data = data;
    return state;
  },
  project(state, ctx) {
    const data = dataSchema.parse(state.data);
    const revealed = state.phase === "reveal" || state.phase === "results";
    const actor =
      ctx.role !== "display" && ctx.actor?.approved && !ctx.actor.pending
        ? ctx.actor
        : null;
    const drawer = data.drawers.find((entry) => entry.id === actor?.id);
    const output: Data = {
      mode: data.mode,
      promptId: data.promptId,
      drawers: data.drawers,
      progress: data.canvases.map((strokes, team) => ({
        team,
        strokes: strokes.length,
        correct: data.winners.includes(team as 0 | 1),
      })),
      winners: data.winners,
      isDrawer: !!drawer,
      hasSeenPrompt:
        !!actor && (data.seenPromptBy.includes(actor.id) || !!drawer),
      canTakeDrawing:
        !!actor &&
        !drawer &&
        data.mode === "digital" &&
        (actor.team === 0 || actor.team === 1) &&
        (state.phase === "briefing" || state.phase === "playing"),
    };
    if (actor && (actor.team === 0 || actor.team === 1)) {
      output.team = actor.team;
      if (data.mode === "digital") output.strokes = data.canvases[actor.team];
      output.guess = data.guesses[actor.team];
    }
    if (
      revealed ||
      drawer ||
      (ctx.role === "host" &&
        data.mode === "paper" &&
        (data.facilitator || data.peekTeam !== null))
    ) {
      output.prompt = data.prompt;
    }
    if (ctx.role === "host") {
      output.facilitator = data.facilitator;
      output.peekTeam = data.peekTeam;
    }
    if (
      revealed ||
      (ctx.role === "display" &&
        data.mode === "digital" &&
        state.phase !== "briefing")
    ) {
      output.canvases = data.canvases.map((strokes, team) => ({
        team,
        strokes,
      }));
    }
    if (revealed) output.guesses = data.guesses;
    return {
      id: state.id,
      phase: state.phase,
      round: state.round,
      rounds: state.rounds,
      data: output,
      scores: { ...state.scores },
    };
  },
};
