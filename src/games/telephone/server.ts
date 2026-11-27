import { z } from "zod";
import { requireHost, requirePlayer } from "../../shared/types";
import type {
  Data,
  GameContext,
  GameModule,
  GameState,
  Phase,
} from "../../shared/types";
import { strokesSchema } from "../drawing/ink";
import { starters } from "./content";

const participantSchema = z.object({ id: z.string(), name: z.string() });
const attribution = {
  authorId: z.string(),
  authorName: z.string(),
  stage: z.number().int().min(0).max(11),
  skipped: z.boolean(),
};
const stepSchema = z.union([
  z.object({
    ...attribution,
    kind: z.enum(["phrase", "description"]),
    text: z.string().max(240),
  }),
  z.object({
    ...attribution,
    kind: z.literal("drawing"),
    strokes: strokesSchema,
  }),
]);
const dataSchema = z.object({
  mode: z.enum(["digital", "paper"]),
  participants: z.array(participantSchema).max(12),
  chains: z
    .array(
      z.object({
        id: z.string(),
        ownerId: z.string(),
        ownerName: z.string(),
        starter: z.string(),
        steps: z.array(stepSchema).max(12),
      }),
    )
    .max(12),
  stage: z.number().int().min(0).max(11),
  ready: z.boolean(),
  complete: z.boolean(),
  galleryIndex: z.number().int().min(0).max(11),
  galleryComplete: z.boolean(),
});
type TelephoneData = z.infer<typeof dataSchema>;
type Step = z.infer<typeof stepSchema>;
const textSubmission = z
  .object({
    stage: z.number().int().min(0).max(11),
    kind: z.enum(["phrase", "description"]),
    text: z.string().trim().min(1).max(200),
  })
  .strict();
const submissionSchema = z.union([
  textSubmission,
  z
    .object({
      stage: z.number().int().min(0).max(11),
      kind: z.literal("drawing"),
      strokes: strokesSchema.min(1),
    })
    .strict(),
]);

export function stageKind(stage: number): "phrase" | "drawing" | "description" {
  return stage === 0 ? "phrase" : stage % 2 === 1 ? "drawing" : "description";
}
export function routeChain(
  playerIndex: number,
  stage: number,
  count: number,
): number {
  return (playerIndex - stage + count) % count;
}
function fresh(
  ctx: GameContext,
  participants: TelephoneData["participants"],
  used: string[],
  mode: TelephoneData["mode"],
): TelephoneData {
  const available = starters.filter((starter) => !used.includes(starter.id));
  if (available.length < participants.length)
    throw new Error(
      "Not enough unused starter phrases remain. Start a new session to refill the deck.",
    );
  const chains = participants.map((participant, index) => {
    const [starter] = available.splice(
      Math.floor(ctx.random() * available.length),
      1,
    );
    if (!starter) throw new Error("The starter deck is empty.");
    used.push(starter.id);
    return {
      id: `chain-${index}`,
      ownerId: participant.id,
      ownerName: participant.name,
      starter: starter.text,
      steps: [],
    };
  });
  return {
    mode,
    participants,
    chains,
    stage: 0,
    ready: false,
    complete: false,
    galleryIndex: 0,
    galleryComplete: false,
  };
}
function inPhase(state: GameState, ...phases: Phase[]) {
  if (!phases.includes(state.phase))
    throw new Error(`That action is not available during ${state.phase}.`);
}
function finishStage(state: GameState, data: TelephoneData) {
  data.ready = data.chains.every((chain) => chain.steps.length > data.stage);
  data.complete = data.ready && data.stage === data.participants.length - 1;
  if (data.ready) state.phase = "locked";
}
function skipPlayer(data: TelephoneData, playerIndex: number) {
  const participant = data.participants[playerIndex]!;
  const chain =
    data.chains[routeChain(playerIndex, data.stage, data.participants.length)]!;
  if (chain.steps.length > data.stage) return;
  const base = {
    authorId: participant.id,
    authorName: participant.name,
    stage: data.stage,
    skipped: true,
  };
  const kind = stageKind(data.stage);
  const step: Step =
    kind === "drawing"
      ? { ...base, kind, strokes: [] }
      : {
          ...base,
          kind,
          text: "[Host supplied a blank: no submission received.]",
        };
  chain.steps.push(step);
}

export const module: GameModule = {
  id: "telephone",
  create(ctx, previousUsed) {
    const participants = ctx.players
      .filter((player) => player.approved && !player.pending)
      .map((player) => ({ id: player.id, name: player.name }));
    if (participants.length > 12)
      throw new Error("Telephone supports up to 12 players per chain.");
    const used = [
      ...new Set(
        previousUsed.filter((id) =>
          starters.some((starter) => starter.id === id),
        ),
      ),
    ];
    return {
      id: "telephone",
      phase: "briefing",
      round: 1,
      rounds: 3,
      scores: {},
      used,
      data: fresh(ctx, participants, used, "digital"),
    };
  },
  command(state, command, ctx) {
    const data = dataSchema.parse(state.data);
    if (command.type === "submit") {
      inPhase(state, "playing", "locked");
      if (data.mode !== "digital")
        throw new Error("Write and draw on the physical sheets in paper mode.");
      const actor = requirePlayer(ctx);
      if (ctx.role === "display")
        throw new Error("Use your private controller to submit.");
      const playerIndex = data.participants.findIndex(
        (player) => player.id === actor.id,
      );
      if (playerIndex === -1)
        throw new Error("This chain’s roster is frozen. Join the next game.");
      const submission = submissionSchema.parse(command.data);
      if (submission.stage > data.stage)
        throw new Error("That pass has not started yet.");
      const chain =
        data.chains[
          routeChain(playerIndex, submission.stage, data.participants.length)
        ]!;
      if (chain.steps.length > submission.stage) return state;
      if (submission.stage !== data.stage)
        throw new Error("That pass has already ended.");
      if (state.phase !== "playing")
        throw new Error(
          "This pass is locked. Ask the host to resume or supply a blank.",
        );
      if (submission.kind !== stageKind(data.stage))
        throw new Error(
          "Submit the requested drawing or description for this pass.",
        );
      const base = {
        authorId: actor.id,
        authorName: data.participants[playerIndex]!.name,
        stage: data.stage,
        skipped: false,
      };
      const step: Step =
        submission.kind === "drawing"
          ? { ...base, kind: submission.kind, strokes: submission.strokes }
          : { ...base, kind: submission.kind, text: submission.text };
      chain.steps.push(step);
      finishStage(state, data);
      state.data = data;
      return state;
    }

    requireHost(ctx);
    switch (command.type) {
      case "mode":
        inPhase(state, "briefing");
        data.mode = z
          .object({ mode: z.enum(["digital", "paper"]) })
          .strict()
          .parse(command.data).mode;
        break;
      case "begin":
        inPhase(state, "briefing");
        if (data.participants.length < (data.mode === "digital" ? 3 : 2)) {
          throw new Error(
            data.mode === "digital"
              ? "Digital telephone needs at least three approved players with their own devices. Choose paper mode for two players."
              : "Paper telephone needs at least two players. Add the roster before starting a new game.",
          );
        }
        state.phase = "playing";
        break;
      case "timeout":
        inPhase(state, "playing", "locked");
        state.phase = "locked";
        break;
      case "resume":
        inPhase(state, "locked");
        if (data.ready || data.complete)
          throw new Error(
            "Everyone has finished this pass. Pass the chains onward or reveal the gallery.",
          );
        state.phase = "playing";
        break;
      case "skip": {
        inPhase(state, "playing", "locked");
        if (data.mode !== "digital")
          throw new Error("Paper chains are passed by hand.");
        const { playerId } = z
          .object({ playerId: z.string().min(1) })
          .strict()
          .parse(command.data);
        const index = data.participants.findIndex(
          (player) => player.id === playerId,
        );
        if (index < 0)
          throw new Error("That player is not in this chain’s frozen roster.");
        skipPlayer(data, index);
        finishStage(state, data);
        break;
      }
      case "skip-missing":
        inPhase(state, "playing", "locked");
        if (data.mode !== "digital")
          throw new Error("Paper chains are passed by hand.");
        data.participants.forEach((_, index) => skipPlayer(data, index));
        finishStage(state, data);
        break;
      case "advance":
        inPhase(state, "locked");
        if (data.mode !== "digital")
          throw new Error("Use the paper pass control in paper mode.");
        if (!data.ready)
          throw new Error(
            "Wait for everyone, resume the pass, or explicitly supply blanks for missing entries.",
          );
        if (data.complete)
          throw new Error("All passes are complete. Reveal the story gallery.");
        data.stage++;
        data.ready = false;
        state.phase = "playing";
        break;
      case "paper-pass":
        inPhase(state, "playing");
        if (data.mode !== "paper")
          throw new Error(
            "Digital chains pass only after everyone has submitted.",
          );
        if (data.stage >= data.participants.length - 1)
          throw new Error(
            "The last paper pass is complete. Finish the paper chain.",
          );
        data.stage++;
        break;
      case "paper-complete":
        inPhase(state, "playing", "locked");
        if (data.mode !== "paper")
          throw new Error(
            "Digital chains must finish every pass before reveal.",
          );
        if (data.stage !== data.participants.length - 1)
          throw new Error(
            "Complete every paper pass so each player contributes to each chain.",
          );
        data.ready = true;
        data.complete = true;
        state.phase = "locked";
        break;
      case "reveal":
        inPhase(state, "playing", "locked", "reveal");
        if (!data.complete)
          throw new Error(
            "Finish every pass before revealing. The host can explicitly supply missing blanks.",
          );
        if (state.phase !== "reveal") {
          data.galleryIndex = 0;
          data.galleryComplete = false;
        }
        state.phase = "reveal";
        break;
      case "gallery-next":
        inPhase(state, "reveal");
        if (data.galleryIndex < data.chains.length - 1) data.galleryIndex++;
        else data.galleryComplete = true;
        break;
      case "gallery-previous":
        inPhase(state, "reveal");
        data.galleryIndex = Math.max(0, data.galleryIndex - 1);
        break;
      case "next":
        inPhase(state, "reveal");
        if (!data.galleryComplete)
          throw new Error(
            "Enjoy every chain and finish the gallery before starting the next round.",
          );
        if (
          state.round >= state.rounds ||
          starters.filter((starter) => !state.used.includes(starter.id))
            .length < data.participants.length
        ) {
          state.phase = "results";
        } else {
          state.round++;
          state.data = fresh(ctx, data.participants, state.used, data.mode);
          state.phase = "briefing";
          return state;
        }
        break;
      default:
        throw new Error("Unknown telephone command.");
    }
    state.data = data;
    return state;
  },
  project(state, ctx) {
    const data = dataSchema.parse(state.data);
    const count = data.participants.length;
    const revealed = state.phase === "reveal" || state.phase === "results";
    const participants = data.participants.map((player, index) => {
      const chain = data.chains[routeChain(index, data.stage, count)]!;
      const present = ctx.players.find((entry) => entry.id === player.id);
      return {
        ...player,
        submitted: chain.steps.length > data.stage,
        connected:
          present?.connected === true ||
          (ctx.role === "host" && ctx.actor?.id === player.id),
      };
    });
    const skipped = data.chains
      .flatMap((chain) => chain.steps)
      .filter((step) => step.skipped).length;
    const output: Data = {
      mode: data.mode,
      participants,
      stage: data.stage,
      stageCount: count,
      kind: stageKind(data.stage),
      submittedCount: participants.filter((player) => player.submitted).length,
      ready: data.ready,
      complete: data.complete,
      galleryIndex: data.galleryIndex,
      galleryComplete: data.galleryComplete,
      skipped,
    };
    if (revealed) {
      output.gallery = data.chains.map((chain) => ({
        id: chain.id,
        ownerName: chain.ownerName,
        steps: chain.steps,
      }));
    } else if (
      data.mode === "digital" &&
      state.phase !== "briefing" &&
      ctx.role !== "display" &&
      ctx.actor?.approved &&
      !ctx.actor.pending
    ) {
      const index = data.participants.findIndex(
        (player) => player.id === ctx.actor?.id,
      );
      if (index >= 0) {
        const chain = data.chains[routeChain(index, data.stage, count)]!;
        const assignment: Data = {
          kind: stageKind(data.stage),
          submitted: chain.steps.length > data.stage,
        };
        if (data.stage === 0) assignment.suggestion = chain.starter;
        else assignment.previous = chain.steps[data.stage - 1]!;
        output.assignment = assignment;
      }
    }
    return {
      id: state.id,
      phase: state.phase,
      round: state.round,
      rounds: state.rounds,
      data: output,
      scores: {},
    };
  },
};
