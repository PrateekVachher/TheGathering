import { z } from "zod";
import {
  requireHost,
  type GameCommand,
  type GameContext,
  type GameModule,
  type GameState,
  type Player,
  type StoryProfile,
} from "../../../shared/types";
import { viewDataSchema, type MafiaViewData } from "../model";

export interface DemoCharacter {
  name: string;
  profile: StoryProfile;
}

export const demoCharacters: DemoCharacter[] = [
  {
    name: "Aster Clockwell",
    profile: {
      consent: true,
      nickname: "Captain Clockwork",
      snack: "Cinnamon cloud biscuits",
      quirk: "Politely interviews every grandfather clock.",
    },
  },
  {
    name: "Brindle Moonwhistle",
    profile: {
      consent: true,
      nickname: "The Velvet Biscuit",
      snack: "Midnight marmalade toast",
      quirk: "Carries an umbrella exclusively for indoor fog.",
    },
  },
  {
    name: "Clover Quillwick",
    profile: {
      consent: true,
      nickname: "Professor Plot Twist",
      snack: "Rosemary star crackers",
      quirk: "Writes dramatic footnotes on imaginary napkins.",
    },
  },
  {
    name: "Dorian Teacup",
    profile: {
      consent: true,
      nickname: "Duke of Teaspoons",
      snack: "Pocket-sized lemon tarts",
      quirk: "Insists the silver spoons have excellent alibis.",
    },
  },
  {
    name: "Esme Velvetfern",
    profile: {
      consent: true,
      nickname: "Lady Lantern",
      snack: "Caramel constellation popcorn",
      quirk: "Names every flickering candle after a fictional duke.",
    },
  },
  {
    name: "Finch Candlewick",
    profile: {
      consent: true,
      nickname: "Baron Breadcrumb",
      snack: "Smoked paprika pretzels",
      quirk: "Collects imaginary keys to doors that do not exist.",
    },
  },
  {
    name: "Gilda Starspoon",
    profile: {
      consent: true,
      nickname: "Madam Moonbeam",
      snack: "Chocolate-dipped pear moons",
      quirk: "Applauds whenever a suspicious floorboard creaks.",
    },
  },
];

type BotSeat = {
  actor: Player;
  own: NonNullable<MafiaViewData["own"]>;
};

const nightChoicesSchema = z.object({
  mafiaVotes: z.record(z.string(), z.string().nullable()),
});

function publicView(
  module: GameModule,
  state: GameState,
  ctx: GameContext,
): MafiaViewData {
  return viewDataSchema.parse(
    module.project(state, { ...ctx, actor: null, role: "display" }).data,
  );
}

function privateSeat(
  module: GameModule,
  state: GameState,
  ctx: GameContext,
  actor: Player,
): BotSeat {
  const view = viewDataSchema.parse(
    module.project(state, { ...ctx, actor, role: "player" }).data,
  );
  if (!view.own || view.own.id !== actor.id)
    throw new Error(
      "A fictional guest’s private seat is unavailable. Reset the demo.",
    );
  return { actor, own: view.own };
}

function attackTarget(state: GameState, seats: BotSeat[]): string | null {
  const votes = nightChoicesSchema.parse(state.data).mafiaVotes;
  const mafia = seats.filter(
    (seat) => seat.own.alive && seat.own.role === "mafia",
  );
  const tally = new Map<string, number>();
  for (const seat of mafia) {
    const target = votes[seat.actor.id];
    if (typeof target === "string")
      tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  return [...tally].find(([, count]) => count > mafia.length / 2)?.[0] ?? null;
}

/**
 * Server-only: the caller must first verify StoredRoom.demo === true.
 * The supplied state is never mutated, and only frozen bot seats are simulated.
 */
export function stepDemoGame(
  module: GameModule,
  state: GameState,
  ctx: GameContext,
): GameState {
  requireHost(ctx);
  if (module.id !== "mafia" || state.id !== "mafia")
    throw new Error("This guided demo is only for Midnight at the Manor.");
  if (state.phase === "results")
    throw new Error(
      "This fictional story is complete. Reset the demo to play it again.",
    );

  const view = publicView(module, state, ctx);
  if (
    new Set(ctx.players.map((player) => player.id)).size !== ctx.players.length
  )
    throw new Error("Each fictional demo guest needs a unique player ID.");
  const bots = view.roster.map((person) => {
    const actor = ctx.players.find((player) => player.id === person.id);
    if (!actor?.bot || !actor.approved || actor.pending)
      throw new Error(
        "Guided demos require a frozen roster of approved fictional bots. Real-player decisions are never simulated.",
      );
    return actor;
  });
  let next = structuredClone(state);
  const hostCommand = (type: string) => {
    next = module.command(next, { type }, ctx);
  };
  if (next.phase === "briefing") {
    hostCommand("begin");
    return next;
  }
  if (next.phase === "reveal") {
    hostCommand("next");
    return next;
  }
  if (next.phase === "locked") {
    hostCommand("advance");
    return next;
  }
  if (next.phase !== "playing")
    throw new Error(
      "This demo scene cannot advance. Reset to start a new fictional story.",
    );
  if (view.stage === "discussion") {
    hostCommand("close-stage");
    hostCommand("advance");
    return next;
  }
  if (
    !["night_mafia", "night_doctor", "night_detective", "day_vote"].includes(
      view.stage,
    )
  )
    throw new Error("There is no actionable demo scene to complete.");

  const seats = bots.map((actor) => privateSeat(module, next, ctx, actor));
  const living = seats.filter((seat) => seat.own.alive);
  const mafia = living.filter((seat) => seat.own.role === "mafia");
  const town = living.filter((seat) => seat.own.role !== "mafia");
  const townTarget =
    town.find((seat) => seat.own.role === "villager")?.actor.id ??
    town[0]?.actor.id ??
    null;
  const lockedAttack = mafia.find(
    (seat) => seat.own.submitted && seat.own.selection !== null,
  )?.own.selection;
  const pendingMafia = mafia.filter(
    (seat) => seat.own.canAct && !seat.own.submitted,
  );
  const commonTargets =
    pendingMafia[0]?.own.targets.filter((target) =>
      pendingMafia.every((seat) =>
        seat.own.targets.some((entry) => entry.id === target.id),
      ),
    ) ?? [];
  const sharedAttack =
    commonTargets.find((target) => target.id === lockedAttack)?.id ??
    commonTargets.find((target) => target.id === townTarget)?.id ??
    commonTargets[0]?.id ??
    null;
  const victim =
    view.stage === "night_doctor" ? attackTarget(next, seats) : null;

  for (const actor of bots) {
    const { own } = privateSeat(module, next, ctx, actor);
    if (!own.alive || own.submitted || !own.canAct || !own.action) continue;
    let targetId: string | null = null;
    switch (own.action) {
      case "attack":
        targetId = sharedAttack;
        break;
      case "protect":
        targetId =
          (next.round === 1
            ? own.targets.find((target) => target.id === victim)
            : own.targets.find((target) => target.id !== victim)
          )?.id ??
          own.targets[0]?.id ??
          null;
        break;
      case "investigate":
        targetId =
          own.targets.find((target) =>
            mafia.some((seat) => seat.actor.id === target.id),
          )?.id ??
          own.targets[0]?.id ??
          null;
        break;
      case "vote": {
        const preferred =
          own.role === "mafia" ? townTarget : mafia[0]?.actor.id;
        targetId =
          own.targets.find((target) => target.id === preferred)?.id ??
          own.targets[0]?.id ??
          null;
        break;
      }
    }
    const target = own.targets.find((entry) => entry.id === targetId);
    const command: GameCommand = target
      ? { type: own.action, data: { day: next.round, targetId: target.id } }
      : { type: "abstain", data: { day: next.round, stage: view.stage } };
    next = module.command(next, command, { ...ctx, actor, role: "player" });
  }

  const completed = publicView(module, next, ctx);
  if (completed.submittedCount !== completed.expectedCount)
    throw new Error(
      "A fictional guest could not finish this scene. Reset the demo; no real decisions were filled in.",
    );
  if (next.phase === "playing") hostCommand("close-stage");
  hostCommand("advance");
  return next;
}
