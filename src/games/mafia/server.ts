import { z } from "zod";
import {
  requireHost,
  requirePlayer,
  shuffle,
  type GameContext,
  type GameModule,
  type GameState,
} from "../../shared/types";
import {
  factionSchema,
  roleDetails,
  roleSchema,
  stageSchema,
  type MafiaAction,
  type MafiaStage,
  type MafiaViewData,
} from "./model";

const participantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: roleSchema,
  alive: z.boolean(),
});
const choicesSchema = z.record(z.string(), z.string().nullable());
export const mafiaStateSchema = z.object({
  version: z.literal(1),
  started: z.boolean(),
  stage: stageSchema,
  participants: z.array(participantSchema).min(6).max(12),
  mafiaVotes: choicesSchema,
  doctorSubmitted: z.boolean(),
  doctorTarget: z.string().nullable(),
  detectiveSubmitted: z.boolean(),
  detectiveTarget: z.string().nullable(),
  dayVotes: choicesSchema,
  lastProtectedId: z.string().nullable(),
  investigations: z.array(
    z.object({
      detectiveId: z.string(),
      day: z.number().int().positive(),
      targetId: z.string(),
      isMafia: z.boolean(),
    }),
  ),
  announcement: z.string(),
  stageNote: z.string(),
  factionWinner: factionSchema.nullable(),
  awarded: z.boolean(),
  chronicle: z.array(z.object({ day: z.number(), text: z.string() })),
  ballot: z
    .object({
      day: z.number(),
      eligible: z.number(),
      submitted: z.number(),
      abstentions: z.number(),
      needed: z.number(),
      tally: z.array(z.object({ targetId: z.string(), votes: z.number() })),
    })
    .nullable(),
});
type MafiaData = z.infer<typeof mafiaStateSchema>;
type Participant = z.infer<typeof participantSchema>;

const emptyData = z.object({}).strict().optional();
const targetData = z
  .object({
    day: z.number().int().positive(),
    targetId: z.string().min(1).max(128),
  })
  .strict();
const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("begin"), data: emptyData }).strict(),
  ...(["advance", "close-stage", "timeout", "reveal", "next"] as const).map(
    (type) => z.object({ type: z.literal(type), data: emptyData }).strict(),
  ),
  ...(["attack", "protect", "investigate", "vote"] as const).map((type) =>
    z.object({ type: z.literal(type), data: targetData }).strict(),
  ),
  z
    .object({
      type: z.literal("abstain"),
      data: z
        .object({
          day: z.number().int().positive(),
          stage: stageSchema,
        })
        .strict(),
    })
    .strict(),
]);

function actionFor(stage: MafiaStage): MafiaAction | null {
  switch (stage) {
    case "night_mafia":
      return "attack";
    case "night_doctor":
      return "protect";
    case "night_detective":
      return "investigate";
    case "day_vote":
      return "vote";
    default:
      return null;
  }
}

function eligible(d: MafiaData): Participant[] {
  return d.participants.filter((person) => {
    if (!person.alive) return false;
    switch (d.stage) {
      case "night_mafia":
        return person.role === "mafia";
      case "night_doctor":
        return person.role === "doctor";
      case "night_detective":
        return person.role === "detective";
      case "day_vote":
        return true;
      default:
        return false;
    }
  });
}

function submitted(d: MafiaData, id: string): boolean {
  switch (d.stage) {
    case "night_mafia":
      return Object.hasOwn(d.mafiaVotes, id);
    case "night_doctor":
      return d.doctorSubmitted;
    case "night_detective":
      return d.detectiveSubmitted;
    case "day_vote":
      return Object.hasOwn(d.dayVotes, id);
    default:
      return false;
  }
}

function selection(d: MafiaData, id: string): string | null {
  switch (d.stage) {
    case "night_mafia":
      return d.mafiaVotes[id] ?? null;
    case "night_doctor":
      return d.doctorTarget;
    case "night_detective":
      return d.detectiveTarget;
    case "day_vote":
      return d.dayVotes[id] ?? null;
    default:
      return null;
  }
}

function targets(d: MafiaData, person: Participant): Participant[] {
  return d.participants.filter((target) => {
    if (!target.alive) return false;
    switch (d.stage) {
      case "night_mafia":
        return target.role !== "mafia";
      case "night_doctor":
        return target.id !== d.lastProtectedId;
      case "night_detective":
      case "day_vote":
        return target.id !== person.id;
      default:
        return false;
    }
  });
}

function submittedCount(d: MafiaData): number {
  return eligible(d).filter((person) => submitted(d, person.id)).length;
}

function openStage(state: GameState, d: MafiaData, stage: MafiaStage) {
  d.stage = stage;
  d.stageNote = "";
  const night = state.round;
  switch (stage) {
    case "night_mafia":
      d.mafiaVotes = {};
      d.doctorSubmitted = false;
      d.doctorTarget = null;
      d.detectiveSubmitted = false;
      d.detectiveTarget = null;
      d.dayVotes = {};
      d.announcement = `Night ${night} falls. Keep your role and your decisions private. The Mafia choose a victim.`;
      break;
    case "night_doctor":
      d.announcement =
        "The manor is still. The doctor may protect one living guest.";
      break;
    case "night_detective":
      d.announcement =
        "In the quiet, the detective may investigate one other living guest.";
      break;
    case "discussion":
      d.announcement = `Day ${night}. Share your suspicions. Listen to every living guest before the village votes.`;
      break;
    case "day_vote":
      d.dayVotes = {};
      d.announcement =
        "Every living guest may lock one vote for someone else. A strict majority of all living guests is needed to eliminate.";
      break;
    default:
      break;
  }
  const action = actionFor(stage);
  state.phase = action || stage === "discussion" ? "playing" : "locked";
  if (action && eligible(d).length === 0) {
    state.phase = "locked";
    d.stageNote =
      "No living participant has an action in this window. Continue.";
  }
}

function finishIfWon(state: GameState, d: MafiaData): boolean {
  const living = d.participants.filter((person) => person.alive);
  const mafia = living.filter((person) => person.role === "mafia").length;
  const village = living.length - mafia;
  const winner = mafia === 0 ? "village" : mafia >= village ? "mafia" : null;
  if (!winner) return false;
  d.factionWinner = winner;
  d.stage = "finished";
  state.phase = "reveal";
  const result =
    winner === "village"
      ? "The village wins. No Mafia remain in the manor."
      : "The Mafia win. They now equal or outnumber the village.";
  d.announcement = `${d.announcement} ${result}`;
  d.chronicle.push({ day: state.round, text: result });
  d.stageNote =
    "All roles are now public. Every winning faction member earns one point, including eliminated guests.";
  if (!d.awarded) {
    for (const person of d.participants) {
      if ((person.role === "mafia") === (winner === "mafia"))
        state.scores[person.id] = (state.scores[person.id] ?? 0) + 1;
    }
    d.awarded = true;
  }
  return true;
}

function majority(
  choices: Record<string, string | null>,
  voters: Participant[],
): string | null {
  const tally = new Map<string, number>();
  for (const voter of voters) {
    const target = choices[voter.id];
    if (typeof target === "string")
      tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  return (
    [...tally.entries()].find(([, count]) => count > voters.length / 2)?.[0] ??
    null
  );
}

function resolveNight(state: GameState, d: MafiaData) {
  const mafia = d.participants.filter(
    (person) => person.alive && person.role === "mafia",
  );
  const victimId = majority(d.mafiaVotes, mafia);
  const victim = d.participants.find((person) => person.id === victimId);
  const protectedId = d.doctorSubmitted ? d.doctorTarget : null;
  d.lastProtectedId = protectedId;
  if (victim && victim.id !== protectedId) {
    victim.alive = false;
    d.announcement = `Dawn breaks. ${victim.name} was eliminated in the night. Their role was ${roleDetails[victim.role].name}.`;
  } else if (victim) {
    d.announcement =
      "Dawn breaks. The doctor prevented an attack. Everyone survived; the protected guest remains secret.";
  } else {
    d.announcement =
      "Dawn breaks. There was no agreed Mafia attack. Everyone survived the night.";
  }
  d.chronicle.push({ day: state.round, text: d.announcement });
  openStage(state, d, "dawn");
  finishIfWon(state, d);
}

function resolveDay(state: GameState, d: MafiaData) {
  const voters = d.participants.filter((person) => person.alive);
  const targetId = majority(d.dayVotes, voters);
  const target = d.participants.find((person) => person.id === targetId);
  const tally = new Map<string, number>();
  let cast = 0;
  for (const person of voters) {
    const vote = d.dayVotes[person.id];
    if (typeof vote === "string") {
      cast++;
      tally.set(vote, (tally.get(vote) ?? 0) + 1);
    }
  }
  d.ballot = {
    day: state.round,
    eligible: voters.length,
    submitted: submittedCount(d),
    abstentions: voters.length - cast,
    needed: Math.floor(voters.length / 2) + 1,
    tally: [...tally.entries()].map(([id, votes]) => ({ targetId: id, votes })),
  };
  if (target) {
    target.alive = false;
    d.announcement = `The village eliminated ${target.name}. Their role was ${roleDetails[target.role].name}.`;
  } else {
    const highest = Math.max(0, ...tally.values());
    const tied =
      highest > 0 &&
      [...tally.values()].filter((count) => count === highest).length > 1;
    d.announcement = tied
      ? "The village vote is tied. Nobody is eliminated."
      : "No guest received a strict majority of all living votes. Nobody is eliminated.";
  }
  d.chronicle.push({ day: state.round, text: d.announcement });
  openStage(state, d, "day_result");
  finishIfWon(state, d);
}

function advance(state: GameState, d: MafiaData) {
  if (!d.started || state.phase !== "locked" || d.factionWinner)
    throw new Error(
      "Complete this stage, or explicitly close it, before advancing.",
    );
  switch (d.stage) {
    case "night_mafia":
      openStage(state, d, "night_doctor");
      break;
    case "night_doctor":
      openStage(state, d, "night_detective");
      break;
    case "night_detective":
      resolveNight(state, d);
      break;
    case "dawn":
      openStage(state, d, "discussion");
      break;
    case "discussion":
      openStage(state, d, "day_vote");
      break;
    case "day_vote":
      resolveDay(state, d);
      break;
    case "day_result":
      state.round++;
      openStage(state, d, "night_mafia");
      break;
    default:
      throw new Error("This game has already finished.");
  }
}

function closeStage(state: GameState, d: MafiaData, timedOut: boolean) {
  if (
    !d.started ||
    state.phase !== "playing" ||
    (!actionFor(d.stage) && d.stage !== "discussion")
  )
    throw new Error("There is no open action window to close.");
  state.phase = "locked";
  const missing = eligible(d).length - submittedCount(d);
  d.stageNote =
    d.stage === "discussion"
      ? `${timedOut ? "Time is up" : "The host ended discussion"}. The village ballot is next.`
      : `${timedOut ? "Time is up" : "The host closed this stage"}. ${missing} missing decision${missing === 1 ? "" : "s"} count as abstentions. No choices are made automatically.`;
}

function activeParticipant(d: MafiaData, ctx: GameContext): Participant {
  if (ctx.role === "display") throw new Error("The shared display cannot act.");
  const actor = requirePlayer(ctx);
  const person = d.participants.find((entry) => entry.id === actor.id);
  if (!person) throw new Error("Only the frozen starting roster can play.");
  if (!person.alive) throw new Error("Eliminated guests cannot vote or act.");
  return person;
}

function lockDecision(
  state: GameState,
  d: MafiaData,
  person: Participant,
  targetId: string | null,
) {
  switch (d.stage) {
    case "night_mafia":
      d.mafiaVotes[person.id] = targetId;
      break;
    case "night_doctor":
      d.doctorSubmitted = true;
      d.doctorTarget = targetId;
      break;
    case "night_detective": {
      d.detectiveSubmitted = true;
      d.detectiveTarget = targetId;
      const target = d.participants.find((entry) => entry.id === targetId);
      if (target)
        d.investigations.push({
          detectiveId: person.id,
          day: state.round,
          targetId: target.id,
          isMafia: target.role === "mafia",
        });
      break;
    }
    case "day_vote":
      d.dayVotes[person.id] = targetId;
      break;
    default:
      throw new Error("There is no decision to make in this stage.");
  }
  if (submittedCount(d) === eligible(d).length) {
    state.phase = "locked";
    d.stageNote = "All required decisions are locked. The host may continue.";
  }
}

function narrationKey(
  state: GameState,
  d: MafiaData,
): MafiaViewData["narrationKey"] {
  if (!d.started) return "intro";
  if (d.factionWinner)
    return d.factionWinner === "mafia" ? "mafia-win" : "village-win";
  switch (d.stage) {
    case "night_mafia":
      return "mafia";
    case "night_doctor":
      return "doctor";
    case "night_detective":
      return "detective";
    case "dawn":
      return "dawn";
    case "discussion":
      return "discussion";
    case "day_vote":
      return "vote";
    case "day_result": {
      const ballot = d.ballot;
      return ballot?.tally.some((entry) => entry.votes >= ballot.needed)
        ? "day-result"
        : "tie";
    }
    default:
      return state.phase === "briefing" ? "intro" : "night";
  }
}

export const module: GameModule = {
  id: "mafia",
  create: (ctx, previousUsed) => {
    requireHost(ctx);
    const players = ctx.players.filter(
      (person) => person.approved && !person.pending,
    );
    if (players.length < 6 || players.length > 12)
      throw new Error(
        "Classic Mafia needs 6–12 approved players, each with a private device.",
      );
    if (new Set(players.map((person) => person.id)).size !== players.length)
      throw new Error("Every Mafia participant needs a unique player ID.");
    const mafiaCount = players.length >= 11 ? 3 : 2;
    const roles = shuffle(
      [
        ...Array.from({ length: mafiaCount }, () => "mafia" as const),
        "detective" as const,
        "doctor" as const,
        ...Array.from(
          { length: players.length - mafiaCount - 2 },
          () => "villager" as const,
        ),
      ],
      ctx.random,
    );
    const data: MafiaData = {
      version: 1,
      started: false,
      stage: "night_mafia",
      participants: players.map((person, index) => ({
        id: person.id,
        name: person.name,
        role: roles[index]!,
        alive: true,
      })),
      mafiaVotes: {},
      doctorSubmitted: false,
      doctorTarget: null,
      detectiveSubmitted: false,
      detectiveTarget: null,
      dayVotes: {},
      lastProtectedId: null,
      investigations: [],
      announcement:
        "Welcome to Midnight at the Manor. Every guest needs a private screen. The app keeps the secrets, so your host can play too.",
      stageNote: "Roles stay sealed until the host begins.",
      factionWinner: null,
      awarded: false,
      chronicle: [],
      ballot: null,
    };
    return {
      id: "mafia",
      phase: "briefing",
      round: 1,
      rounds: 1,
      scores: {},
      used: [...previousUsed],
      data: mafiaStateSchema.parse(data),
    };
  },
  command: (state, rawCommand, ctx) => {
    const command = commandSchema.parse(rawCommand);
    const d = mafiaStateSchema.parse(state.data);
    switch (command.type) {
      case "begin":
        requireHost(ctx);
        if (state.phase !== "briefing" || d.started)
          throw new Error(
            "This Mafia game has already begun. Resume its saved stage instead.",
          );
        d.started = true;
        openStage(state, d, "night_mafia");
        break;
      case "advance":
        requireHost(ctx);
        advance(state, d);
        break;
      case "close-stage":
        requireHost(ctx);
        closeStage(state, d, false);
        break;
      case "timeout":
        requireHost(ctx);
        if (state.phase === "locked") advance(state, d);
        else closeStage(state, d, true);
        break;
      case "reveal":
        requireHost(ctx);
        if (!d.factionWinner || !["reveal", "results"].includes(state.phase))
          throw new Error(
            "Secret roles can only be revealed after a faction has won.",
          );
        break;
      case "next":
        requireHost(ctx);
        if (state.phase !== "reveal" || !d.factionWinner)
          throw new Error(
            "Finish the Mafia game before showing final results.",
          );
        state.phase = "results";
        break;
      case "attack":
      case "protect":
      case "investigate":
      case "vote":
      case "abstain": {
        const person = activeParticipant(d, ctx);
        if (!d.started || state.phase !== "playing")
          throw new Error("This action window is not open.");
        if (command.data.day !== state.round)
          throw new Error(
            "That decision belongs to an earlier day. Refresh your private screen.",
          );
        if (
          !eligible(d).some((entry) => entry.id === person.id) ||
          (command.type === "abstain"
            ? command.data.stage !== d.stage
            : actionFor(d.stage) !== command.type)
        )
          throw new Error("Your role cannot act during this stage.");
        if (submitted(d, person.id))
          throw new Error("Your decision is already locked.");
        const targetId =
          command.type === "abstain" ? null : command.data.targetId;
        if (
          targetId !== null &&
          !targets(d, person).some((entry) => entry.id === targetId)
        )
          throw new Error(
            "Choose a living eligible guest. Self-votes, Mafia teammates, and consecutive doctor targets are not allowed.",
          );
        lockDecision(state, d, person, targetId);
        break;
      }
    }
    state.data = d;
    return state;
  },
  project: (state, ctx) => {
    const d = mafiaStateSchema.parse(state.data);
    const reveal =
      !!d.factionWinner && ["reveal", "results"].includes(state.phase);
    const actor =
      d.started &&
      ctx.role !== "display" &&
      ctx.actor?.approved &&
      !ctx.actor.pending
        ? d.participants.find((person) => person.id === ctx.actor?.id)
        : undefined;
    const required = eligible(d);
    const count = submittedCount(d);
    const hasAction =
      !!actor &&
      actor.alive &&
      required.some((person) => person.id === actor.id);
    const canSubmit = hasAction && state.phase === "playing";
    const data = {
      stage: d.stage,
      narrationKey: narrationKey(state, d),
      day: state.round,
      announcement: d.announcement,
      stageNote: d.stageNote,
      roster: d.participants.map((person) => ({
        id: person.id,
        name: person.name,
        alive: person.alive,
        connected:
          ctx.players.find((entry) => entry.id === person.id)?.connected ??
          false,
        ...(!person.alive || reveal ? { role: person.role } : {}),
      })),
      startingMafia: d.participants.filter((person) => person.role === "mafia")
        .length,
      submittedCount: count,
      expectedCount: required.length,
      missingCount: required.length - count,
      canAdvance: d.started && state.phase === "locked" && !d.factionWinner,
      canClose: d.started && state.phase === "playing" && !d.factionWinner,
      factionWinner: reveal ? d.factionWinner : null,
      chronicle: d.chronicle.map((entry) => ({ ...entry })),
      ballot: d.stage === "day_result" || reveal ? d.ballot : null,
      ...(actor
        ? {
            own: {
              id: actor.id,
              role: actor.role,
              alive: actor.alive,
              partners:
                actor.role === "mafia"
                  ? d.participants
                      .filter(
                        (person) =>
                          person.alive &&
                          person.role === "mafia" &&
                          person.id !== actor.id,
                      )
                      .map((person) => ({ id: person.id, name: person.name }))
                  : [],
              action: hasAction ? actionFor(d.stage) : null,
              canAct: canSubmit && !submitted(d, actor.id),
              submitted: hasAction && submitted(d, actor.id),
              selection: hasAction ? selection(d, actor.id) : null,
              targets:
                canSubmit && !submitted(d, actor.id)
                  ? targets(d, actor).map((person) => ({
                      id: person.id,
                      name: person.name,
                    }))
                  : [],
              lastProtectedId:
                actor.role === "doctor" ? d.lastProtectedId : null,
              investigations:
                actor.role === "detective"
                  ? d.investigations
                      .filter((entry) => entry.detectiveId === actor.id)
                      .map((entry) => ({
                        day: entry.day,
                        targetId: entry.targetId,
                        targetName: d.participants.find(
                          (person) => person.id === entry.targetId,
                        )!.name,
                        isMafia: entry.isMafia,
                      }))
                  : [],
            },
          }
        : {}),
    };
    return {
      id: "mafia",
      phase: state.phase,
      round: state.round,
      rounds: state.rounds,
      scores: { ...state.scores },
      data,
    };
  },
};
