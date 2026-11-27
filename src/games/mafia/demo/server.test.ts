import { describe, expect, it, vi } from "vitest";
import type {
  GameCommand,
  GameContext,
  GameModule,
  GameState,
  Player,
} from "../../../shared/types";
import { viewDataSchema, type MafiaRole } from "../model";
import { mafiaStateSchema, module as mafia } from "../server";
import { demoCharacters, stepDemoGame } from "./server";

function setup(count = 7, random = () => 0.999999) {
  const players: Player[] = Array.from({ length: count }, (_, index) => {
    const character = demoCharacters[index % demoCharacters.length]!;
    return {
      id: `fictional-${index}`,
      name: character.name,
      profile: structuredClone(character.profile),
      bot: true,
      approved: true,
      pending: false,
      connected: true,
      team: index % 2,
    };
  });
  const ctx: GameContext = {
    players,
    actor: null,
    role: "host",
    now: 1000,
    random,
  };
  return { ctx, state: mafia.create(ctx, []) };
}
function data(state: GameState) {
  return mafiaStateSchema.parse(state.data);
}
function person(state: GameState, role: MafiaRole, index = 0) {
  return data(state).participants.filter((entry) => entry.role === role)[
    index
  ]!;
}
function privateView(state: GameState, ctx: GameContext, id: string) {
  return viewDataSchema.parse(
    mafia.project(state, {
      ...ctx,
      actor: ctx.players.find((actor) => actor.id === id)!,
      role: "player",
    }).data,
  );
}
function manual(
  state: GameState,
  ctx: GameContext,
  actorId: string,
  type: string,
  targetId?: string,
) {
  return mafia.command(
    structuredClone(state),
    {
      type,
      data: targetId
        ? { day: state.round, targetId }
        : { day: state.round, stage: String(state.data.stage) },
    },
    {
      ...ctx,
      actor: ctx.players.find((actor) => actor.id === actorId)!,
      role: "player",
    },
  );
}

describe("Isolated guided Mafia demo", () => {
  it("provides seven distinct, original fictional profiles without fixing room player IDs", () => {
    expect(demoCharacters).toHaveLength(7);
    expect(
      new Set(demoCharacters.map((character) => character.name)).size,
    ).toBe(7);
    for (const { profile } of demoCharacters) {
      expect(profile.consent).toBe(true);
      expect(profile.nickname.length).toBeGreaterThan(0);
      expect(profile.nickname.length).toBeLessThanOrEqual(28);
      expect(profile.snack.length).toBeLessThanOrEqual(40);
      expect(profile.quirk.length).toBeLessThanOrEqual(120);
    }
    expect(JSON.parse(JSON.stringify(demoCharacters))).toEqual(demoCharacters);
    expect(demoCharacters.every((character) => !("id" in character))).toBe(
      true,
    );
  });

  it.each([6, 7, 8])(
    "takes one scene per click through two nights and village victory with %i fictional seats",
    (count) => {
      const { ctx, state: initial } = setup(count);
      let state = initial;
      state.instanceId = "isolated-demo-instance";
      const commands: {
        type: string;
        round: number;
        stage: string;
        actorId: string | null;
        targetId: string | null;
      }[] = [];
      const checked: GameModule = {
        ...mafia,
        command: (current, command, actorContext) => {
          if (
            ["attack", "protect", "investigate", "vote", "abstain"].includes(
              command.type,
            )
          ) {
            expect(actorContext.role).toBe("player");
            expect(actorContext.actor?.bot).toBe(true);
            const own = viewDataSchema.parse(
              mafia.project(current, actorContext).data,
            ).own!;
            expect(own.canAct).toBe(true);
            expect(own.submitted).toBe(false);
            if (command.type !== "abstain")
              expect(
                own.targets.some(
                  (target) => target.id === command.data?.targetId,
                ),
              ).toBe(true);
          } else expect(actorContext.role).toBe("host");
          commands.push({
            type: command.type,
            round: current.round,
            stage: String(current.data.stage),
            actorId: actorContext.actor?.id ?? null,
            targetId:
              typeof command.data?.targetId === "string"
                ? command.data.targetId
                : null,
          });
          return mafia.command(current, command, actorContext);
        },
      };
      const scenes: string[] = [];
      const safeCtx = {
        ...ctx,
        random: () => {
          throw new Error("No randomness after the deal.");
        },
      };
      for (let click = 0; click < 20 && state.phase !== "results"; click++) {
        const previous = state;
        const before = structuredClone(state);
        state = stepDemoGame(checked, state, safeCtx);
        expect(previous).toEqual(before);
        expect(before).toEqual(JSON.parse(JSON.stringify(before)));
        expect(state).toEqual(JSON.parse(JSON.stringify(state)));
        expect(state.instanceId).toBe("isolated-demo-instance");
        scenes.push(
          `${state.round}:${String(state.data.stage)}:${state.phase}`,
        );
        const publicView = mafia.project(state, {
          ...ctx,
          actor: null,
          role: "display",
        });
        expect(publicView.data.own).toBeUndefined();
        expect(publicView.data.participants).toBeUndefined();
        expect(publicView.data.mafiaVotes).toBeUndefined();
        if (state.round === 1 && state.data.stage === "dawn") {
          expect(data(state).participants.every((entry) => entry.alive)).toBe(
            true,
          );
          expect(String(publicView.data.announcement)).toContain(
            "doctor prevented an attack",
          );
          const detective = person(state, "detective");
          expect(
            privateView(state, ctx, detective.id).own?.investigations[0]
              ?.isMafia,
          ).toBe(true);
        }
        if (state.round === 2 && state.data.stage === "dawn") {
          expect(
            data(state).participants.filter((entry) => entry.alive),
          ).toHaveLength(count - 2);
          expect(String(publicView.data.announcement)).toContain(
            "was eliminated in the night",
          );
        }
      }
      expect(scenes).toEqual([
        "1:night_mafia:playing",
        "1:night_doctor:playing",
        "1:night_detective:playing",
        "1:dawn:locked",
        "1:discussion:playing",
        "1:day_vote:playing",
        "1:day_result:locked",
        "2:night_mafia:playing",
        "2:night_doctor:playing",
        "2:night_detective:playing",
        "2:dawn:locked",
        "2:discussion:playing",
        "2:day_vote:playing",
        "2:finished:reveal",
        "2:finished:results",
      ]);
      expect(data(state).factionWinner).toBe("village");
      const attacks = commands.filter((command) => command.type === "attack");
      const protections = commands.filter(
        (command) => command.type === "protect",
      );
      expect(
        attacks
          .filter((command) => command.round === 1)
          .map((command) => command.targetId),
      ).toEqual([protections[0]!.targetId, protections[0]!.targetId]);
      expect(protections[1]!.targetId).not.toBe(protections[0]!.targetId);
      expect(protections[1]!.targetId).not.toBe(
        attacks.find((command) => command.round === 2)!.targetId,
      );
      for (const command of commands.filter((entry) => entry.type === "vote")) {
        const voter = data(state).participants.find(
          (entry) => entry.id === command.actorId,
        )!;
        const target = data(state).participants.find(
          (entry) => entry.id === command.targetId,
        )!;
        expect(voter.role === "mafia").not.toBe(target.role === "mafia");
      }
      expect(
        Object.values(state.scores).reduce((sum, score) => sum + score, 0),
      ).toBe(count - 2);
      expect(() => stepDemoGame(mafia, state, ctx)).toThrow(/complete.*Reset/i);
    },
  );

  it.each([0, 0.19, 0.48, 0.75])(
    "uses private role projections, not a hard-coded cast-to-role mapping (shuffle %f)",
    (random) => {
      const { ctx } = setup(7, () => random);
      let state = mafia.create(ctx, []);
      for (let click = 0; click < 20 && state.phase !== "results"; click++)
        state = stepDemoGame(mafia, state, ctx);
      expect(state.phase).toBe("results");
      expect(data(state).factionWinner).toBe("village");
      expect(state.round).toBe(2);
    },
  );

  it("honors a manually locked Mafia target and saves that actual victim after a JSON restart", () => {
    const { ctx, state: initial } = setup();
    let state = stepDemoGame(mafia, initial, ctx);
    const first = person(state, "mafia", 0);
    const second = person(state, "mafia", 1);
    const target = person(state, "villager", 2);
    state = manual(state, ctx, first.id, "attack", target.id);
    const commands: GameCommand[] = [];
    const tracked: GameModule = {
      ...mafia,
      command: (current, command, actorCtx) => {
        if (command.type === "attack")
          expect(actorCtx.actor?.id).toBe(second.id);
        commands.push(command);
        return mafia.command(current, command, actorCtx);
      },
    };
    const original = JSON.stringify(state);
    state = stepDemoGame(tracked, state, ctx);
    expect(data(state).mafiaVotes).toEqual({
      [first.id]: target.id,
      [second.id]: target.id,
    });
    expect(
      commands.filter((command) => command.type === "attack"),
    ).toHaveLength(1);
    expect(JSON.parse(original).data.mafiaVotes).toEqual({
      [first.id]: target.id,
    });
    state = JSON.parse(JSON.stringify(state)) as GameState;
    state = stepDemoGame(mafia, state, ctx);
    expect(data(state).doctorTarget).toBe(target.id);
    state = stepDemoGame(mafia, state, ctx);
    expect(state.data.stage).toBe("dawn");
    expect(data(state).participants.every((entry) => entry.alive)).toBe(true);
  });

  it("keeps conflicting or abstaining previewed decisions instead of silently rewriting them", () => {
    const { ctx, state: initial } = setup();
    let state = stepDemoGame(mafia, initial, ctx);
    const first = person(state, "mafia", 0);
    state = manual(state, ctx, first.id, "abstain");
    state = stepDemoGame(mafia, state, ctx);
    expect(data(state).mafiaVotes[first.id]).toBeNull();
    const doctor = person(state, "doctor");
    state = manual(state, ctx, doctor.id, "protect", doctor.id);
    const before = structuredClone(state);
    state = stepDemoGame(mafia, state, ctx);
    expect(data(state).doctorTarget).toBe(doctor.id);
    expect(before.data.stage).toBe("night_doctor");
    expect(state.data.stage).toBe("night_detective");
    state = stepDemoGame(mafia, state, ctx);
    expect(data(state).announcement).toContain("no agreed Mafia attack");
    expect(data(state).participants.every((entry) => entry.alive)).toBe(true);
  });

  it("advances already locked scenes without submitting or advancing an extra stage", () => {
    const { ctx, state: initial } = setup();
    let state = stepDemoGame(mafia, initial, ctx);
    const target = person(state, "villager");
    for (const actor of data(state).participants.filter(
      (entry) => entry.role === "mafia",
    ))
      state = manual(state, ctx, actor.id, "attack", target.id);
    const command = vi.fn(mafia.command);
    state = stepDemoGame({ ...mafia, command }, state, ctx);
    expect(command).toHaveBeenCalledTimes(1);
    expect(command.mock.calls[0]![1].type).toBe("advance");
    expect(state.data.stage).toBe("night_doctor");
  });

  it.each(["player", "display"] as const)(
    "rejects a %s caller before projecting or commanding",
    (role) => {
      const { ctx, state } = setup();
      const project = vi.fn(mafia.project),
        command = vi.fn(mafia.command);
      expect(() =>
        stepDemoGame({ ...mafia, project, command }, state, { ...ctx, role }),
      ).toThrow(/host/);
      expect(project).not.toHaveBeenCalled();
      expect(command).not.toHaveBeenCalled();
    },
  );

  it("never simulates a real, missing, pending, or unapproved frozen seat", () => {
    for (const change of [
      "human",
      "missing",
      "pending",
      "unapproved",
      "duplicate",
    ]) {
      const { ctx, state } = setup();
      const original = JSON.stringify(state);
      const players = ctx.players.map((actor) => ({ ...actor }));
      if (change === "human") players[0]!.bot = false;
      if (change === "missing") players.pop();
      if (change === "pending") players[0]!.pending = true;
      if (change === "unapproved") players[0]!.approved = false;
      if (change === "duplicate") players.push({ ...players[0]! });
      const command = vi.fn(mafia.command);
      expect(() =>
        stepDemoGame({ ...mafia, command }, state, { ...ctx, players }),
      ).toThrow(/fictional|unique/);
      expect(command).not.toHaveBeenCalled();
      expect(JSON.stringify(state)).toBe(original);
    }
  });

  it("does not mutate the caller’s state or use a late spectator as a simulated actor", () => {
    const { ctx, state } = setup();
    const original = structuredClone(state);
    const spectator = {
      ...ctx.players[0]!,
      id: "real-spectator",
      name: "Observer",
      bot: false,
    };
    const command = vi.fn(mafia.command);
    const next = stepDemoGame({ ...mafia, command }, state, {
      ...ctx,
      players: [...ctx.players, spectator],
      actor: spectator,
    });
    expect(state).toEqual(original);
    expect(next.phase).toBe("playing");
    expect(
      data(next).participants.some((entry) => entry.id === spectator.id),
    ).toBe(false);
  });

  it("rejects other game modules/states without inventing a transition", () => {
    const { ctx, state } = setup();
    expect(() => stepDemoGame({ ...mafia, id: "predict" }, state, ctx)).toThrow(
      /only/,
    );
    expect(() => stepDemoGame(mafia, { ...state, id: "predict" }, ctx)).toThrow(
      /only/,
    );
  });
});
