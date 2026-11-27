import { describe, expect, it } from "vitest";
import type {
  Data,
  GameCommand,
  GameContext,
  GameState,
  Player,
} from "../../shared/types";
import { viewDataSchema, type MafiaRole } from "./model";
import { mafiaStateSchema, module } from "./server";

const names = [
  "Amber",
  "Basil",
  "Cedar",
  "Dove",
  "Ember",
  "Flint",
  "Grace",
  "Hazel",
  "Iris",
  "Jules",
  "Kit",
  "Linden",
];
function roster(count = 8): Player[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `guest-${index}`,
    name: names[index] ?? `Guest ${index}`,
    team: index % 2,
    approved: true,
    pending: false,
    connected: true,
  }));
}
function context(
  players: Player[],
  actor: Player | null = players[0] ?? null,
  role: GameContext["role"] = "host",
  random = () => 0.999999,
): GameContext {
  return { players, actor, role, random, now: 1000 };
}
function createTable(count = 8, random = () => 0.999999) {
  const players = roster(count);
  const table = {
    players,
    state: module.create(context(players, players[0], "host", random), []),
    get data() {
      return mafiaStateSchema.parse(table.state.data);
    },
    people(role: MafiaRole) {
      return table.data.participants.filter((person) => person.role === role);
    },
    act(
      type: string,
      data?: Data,
      id = players[0]!.id,
      role: GameContext["role"] = "host",
    ) {
      const ctx = context(
        players,
        players.find((person) => person.id === id) ?? null,
        role,
      );
      table.state = module.command(
        structuredClone(table.state),
        { type, ...(data ? { data } : {}) },
        ctx,
      );
      return table.state;
    },
    view(id?: string, role: GameContext["role"] = "display") {
      return viewDataSchema.parse(
        module.project(
          table.state,
          context(
            players,
            players.find((person) => person.id === id) ?? null,
            role,
          ),
        ).data,
      );
    },
  };
  return table;
}
type Table = ReturnType<typeof createTable>;
type Person = Table["data"]["participants"][number];
function choose(table: Table, person: Person, type: string, targetId: string) {
  table.act(type, { day: table.state.round, targetId }, person.id, "player");
}
function abstain(table: Table, person: Person) {
  table.act(
    "abstain",
    { day: table.state.round, stage: table.data.stage },
    person.id,
    "player",
  );
}
function playNight(
  table: Table,
  attack: string | null = null,
  protection: string | null = null,
  investigation: string | null = null,
) {
  expect(table.data.stage).toBe("night_mafia");
  for (const person of table.people("mafia").filter((entry) => entry.alive))
    if (attack) choose(table, person, "attack", attack);
    else abstain(table, person);
  table.act("advance");
  const doctor = table.people("doctor").find((person) => person.alive);
  if (doctor) {
    if (protection) choose(table, doctor, "protect", protection);
    else abstain(table, doctor);
  }
  table.act("advance");
  const detective = table.people("detective").find((person) => person.alive);
  if (detective) {
    if (investigation) choose(table, detective, "investigate", investigation);
    else abstain(table, detective);
  }
  table.act("advance");
}
function openBallot(table: Table) {
  expect(table.data.stage).toBe("dawn");
  table.act("advance");
  expect(table.data.stage).toBe("discussion");
  table.act("close-stage");
  table.act("advance");
  expect(table.data.stage).toBe("day_vote");
}
function playDay(table: Table, eliminateId: string | null = null) {
  openBallot(table);
  for (const person of table.data.participants.filter((entry) => entry.alive))
    if (eliminateId && person.id !== eliminateId)
      choose(table, person, "vote", eliminateId);
    else abstain(table, person);
  table.act("advance");
}

describe("Classic Mafia creation and private projection", () => {
  it.each([6, 8, 9, 10, 11, 12])(
    "freezes balanced, secret roles for %i approved guests and waits for Begin",
    (count) => {
      let randomCalls = 0;
      const table = createTable(count, () => {
        randomCalls++;
        return 0.999999;
      });
      expect(randomCalls).toBe(count - 1);
      expect(table.people("mafia")).toHaveLength(count >= 11 ? 3 : 2);
      expect(table.people("doctor")).toHaveLength(1);
      expect(table.people("detective")).toHaveLength(1);
      expect(table.people("villager")).toHaveLength(
        count - (count >= 11 ? 5 : 4),
      );
      expect(table.state.scores).toEqual({});
      expect(table.state.phase).toBe("briefing");
      for (const role of ["host", "player", "display"] as const) {
        const view = table.view(table.players[0]!.id, role);
        expect(view.own).toBeUndefined();
        expect(view.roster.every((person) => person.role === undefined)).toBe(
          true,
        );
        expect(view.narrationKey).toBe("intro");
      }
      const assignments = table.data.participants;
      table.act("begin");
      expect(table.data.participants).toEqual(assignments);
      expect(table.view(table.players[0]!.id, "host").own?.role).toBe(
        assignments[0]!.role,
      );
    },
  );

  it("uses the supplied shuffle randomness rather than fixed role assignments", () => {
    const first = createTable(8);
    const second = createTable(8, () => 0);
    expect(first.data.participants).not.toEqual(second.data.participants);
    expect(second.people("mafia")).toHaveLength(2);
  });

  it.each([0, 5, 13])(
    "rejects a %i-person game instead of changing its rules",
    (count) => {
      expect(() => createTable(count)).toThrow(/6–12/);
    },
  );

  it("excludes unapproved/pending seats, rejects duplicate IDs, and requires a host", () => {
    const players = roster(8);
    players[0]!.approved = false;
    players[1]!.pending = true;
    const state = module.create(context(players), []);
    expect(mafiaStateSchema.parse(state.data).participants).toHaveLength(6);
    expect(() =>
      module.create(context(players, players[2], "player"), []),
    ).toThrow(/host/);
    players[3]!.id = players[2]!.id;
    expect(() => module.create(context(players), [])).toThrow(/unique/);
  });

  it("never sends a role map, vote targets, or hidden state to the host or TV", () => {
    const table = createTable();
    table.act("begin");
    const mafia = table.people("mafia");
    const villager = table.people("villager")[0]!;
    choose(table, mafia[0]!, "attack", villager.id);
    table.state.data.extraSecret = "DO_NOT_PROJECT_84291";
    for (const ctx of [
      context(table.players, null, "display"),
      context(table.players, table.players[0], "display"),
      context(table.players, table.players[4], "host"),
      context(table.players, table.players[5], "player"),
    ]) {
      const projected = module.project(table.state, ctx);
      expect(projected.data.participants).toBeUndefined();
      expect(projected.data.mafiaVotes).toBeUndefined();
      expect(projected.data.doctorTarget).toBeUndefined();
      expect(projected.data.investigations).toBeUndefined();
      expect(projected.data.used).toBeUndefined();
      expect(projected).not.toHaveProperty("used");
      expect(projected.data.ballot).toBeNull();
      expect(JSON.stringify(projected)).not.toContain("DO_NOT_PROJECT");
      const view = viewDataSchema.parse(projected.data);
      expect(view.roster.every((person) => person.role === undefined)).toBe(
        true,
      );
      if (ctx.role === "display") expect(view.own).toBeUndefined();
      else {
        expect(view.own?.role).toBe("villager");
        expect(view.own?.partners).toEqual([]);
        expect(view.own?.selection).toBeNull();
      }
    }
    const privateMafia = table.view(mafia[0]!.id, "host").own!;
    expect(privateMafia.partners.map((person) => person.id)).toEqual([
      mafia[1]!.id,
    ]);
    expect(privateMafia.selection).toBe(villager.id);
    expect(privateMafia.submitted).toBe(true);
    expect(table.view(mafia[1]!.id, "player").own?.selection).toBeNull();
    for (const action of ["reveal", "next"])
      expect(() => table.act(action)).toThrow(/won|finish/i);
  });

  it("keeps the original identities/roles when names, teams, connections or the roster change", () => {
    const table = createTable();
    table.act("begin");
    const original = table.data.participants;
    table.players[4]!.name = "A renamed seat";
    table.players[4]!.team = 99;
    table.players[4]!.connected = false;
    table.players.push({ ...roster(1)[0]!, id: "late", name: "Late guest" });
    expect(
      table.view().roster.find((person) => person.id === original[4]!.id),
    ).toMatchObject({
      name: original[4]!.name,
      connected: false,
    });
    expect(table.data.participants).toEqual(original);
    expect(table.view("late", "player").own).toBeUndefined();
    expect(
      table
        .view(table.people("mafia")[0]!.id, "player")
        .own?.targets.some((person) => person.id === "late"),
    ).toBe(false);
    expect(() =>
      table.act(
        "attack",
        { day: 1, targetId: original[4]!.id },
        "late",
        "player",
      ),
    ).toThrow(/frozen/);
  });
});

describe("Mafia night decisions", () => {
  it("requires consensus with two Mafia and treats disagreement as no attack", () => {
    const table = createTable();
    table.act("begin");
    const [first, second] = table.people("mafia");
    const [victim, other] = table.people("villager");
    choose(table, first!, "attack", victim!.id);
    expect(table.state.phase).toBe("playing");
    expect(() => table.act("advance")).toThrow(/complete/i);
    choose(table, second!, "attack", other!.id);
    expect(table.state.phase).toBe("locked");
    expect(table.view(first!.id, "player").own).toMatchObject({
      submitted: true,
      selection: victim!.id,
      canAct: false,
    });
    table.act("advance");
    abstain(table, table.people("doctor")[0]!);
    table.act("advance");
    abstain(table, table.people("detective")[0]!);
    table.act("advance");
    expect(table.data.stage).toBe("dawn");
    expect(table.data.participants.every((person) => person.alive)).toBe(true);
    expect(table.view().announcement).toMatch(/no agreed Mafia attack/i);
  });

  it("uses a strict two-of-three Mafia majority, not unanimity or random tie-breaking", () => {
    const table = createTable(11);
    table.act("begin");
    const mafia = table.people("mafia");
    const [victim, other] = table.people("villager");
    choose(table, mafia[0]!, "attack", victim!.id);
    choose(table, mafia[1]!, "attack", victim!.id);
    choose(table, mafia[2]!, "attack", other!.id);
    table.act("advance");
    abstain(table, table.people("doctor")[0]!);
    table.act("advance");
    abstain(table, table.people("detective")[0]!);
    table.act("advance");
    expect(
      table.data.participants.find((person) => person.id === victim!.id)?.alive,
    ).toBe(false);
    expect(
      table.view().roster.find((person) => person.id === victim!.id)?.role,
    ).toBe("villager");
    expect(
      table.view().roster.find((person) => person.id === other!.id)?.role,
    ).toBeUndefined();
  });

  it("lets the doctor save a victim without disclosing either private identity", () => {
    const table = createTable();
    table.act("begin");
    const victim = table.people("villager")[0]!;
    const doctor = table.people("doctor")[0]!;
    playNight(table, victim.id, victim.id);
    const publicView = table.view();
    expect(table.data.participants.every((person) => person.alive)).toBe(true);
    expect(publicView.announcement).toMatch(/doctor prevented an attack/i);
    expect(publicView.announcement).not.toContain(victim.name);
    expect(publicView.announcement).not.toContain(doctor.name);
    expect(publicView.roster.every((person) => person.role === undefined)).toBe(
      true,
    );
    expect(
      module.project(table.state, context(table.players)).data.doctorTarget,
    ).toBeUndefined();
  });

  it("prevents consecutive doctor targets, permits self-protection, and resets after abstention", () => {
    const table = createTable();
    table.act("begin");
    const doctor = table.people("doctor")[0]!;
    const victim = table.people("villager")[0]!;
    playNight(table, victim.id, victim.id);
    playDay(table);
    table.act("advance");
    for (const person of table.people("mafia")) abstain(table, person);
    table.act("advance");
    expect(table.state.round).toBe(2);
    expect(
      table
        .view(doctor.id, "player")
        .own?.targets.some((person) => person.id === victim.id),
    ).toBe(false);
    expect(() => choose(table, doctor, "protect", victim.id)).toThrow(
      /consecutive/i,
    );
    choose(table, doctor, "protect", doctor.id);
    table.act("advance");
    abstain(table, table.people("detective")[0]!);
    table.act("advance");
    playDay(table);
    table.act("advance");
    playNight(table);
    expect(table.data.lastProtectedId).toBeNull();
    playDay(table);
    table.act("advance");
    for (const person of table.people("mafia")) abstain(table, person);
    table.act("advance");
    expect(
      table
        .view(doctor.id, "player")
        .own?.targets.some((person) => person.id === doctor.id),
    ).toBe(true);
    expect(() => choose(table, doctor, "protect", doctor.id)).not.toThrow();
    expect(table.state.round).toBe(4);
    expect(table.state.round).toBeGreaterThan(table.state.rounds);
  });

  it("keeps positive and negative detective findings private, persistent, and available after death", () => {
    const table = createTable();
    table.act("begin");
    const detective = table.people("detective")[0]!;
    const mafia = table.people("mafia")[0]!;
    const villager = table.people("villager")[0]!;
    playNight(table, null, null, mafia.id);
    expect(table.view(detective.id, "host").own?.investigations).toEqual([
      { day: 1, targetId: mafia.id, targetName: mafia.name, isMafia: true },
    ]);
    for (const person of table.data.participants.filter(
      (entry) => entry.id !== detective.id,
    ))
      expect(table.view(person.id, "player").own?.investigations).toEqual([]);
    expect(table.view().own).toBeUndefined();
    playDay(table);
    table.act("advance");
    playNight(table, detective.id, null, villager.id);
    expect(table.view(detective.id, "player").own).toMatchObject({
      role: "detective",
      alive: false,
      canAct: false,
      investigations: [
        { day: 1, targetId: mafia.id, isMafia: true },
        { day: 2, targetId: villager.id, isMafia: false },
      ],
    });
    expect(
      table.view().roster.find((person) => person.id === detective.id)?.role,
    ).toBe("detective");
  });

  it("locks disconnects/missing actions as abstentions without inventing attacks, saves or investigations", () => {
    const table = createTable();
    table.act("begin");
    const mafia = table.people("mafia");
    const victim = table.people("villager")[0]!;
    choose(table, mafia[0]!, "attack", victim.id);
    table.players.find((person) => person.id === mafia[1]!.id)!.connected =
      false;
    expect(table.view().expectedCount).toBe(2);
    table.act("timeout");
    expect(table.state.phase).toBe("locked");
    expect(table.view()).toMatchObject({ submittedCount: 1, missingCount: 1 });
    expect(table.view().stageNote).toMatch(/1 missing decision.*abstentions/);
    table.act("timeout");
    expect(table.data.stage).toBe("night_doctor");
    table.act("close-stage");
    table.act("advance");
    expect(table.data.stage).toBe("night_detective");
    table.act("timeout");
    table.act("advance");
    expect(table.data.stage).toBe("dawn");
    expect(table.data.participants.every((person) => person.alive)).toBe(true);
    expect(table.data.investigations).toEqual([]);
    expect(table.data.doctorTarget).toBeNull();
    expect(table.view().announcement).toMatch(/no agreed Mafia attack/i);
  });

  it("does not protect a victim when the living doctor misses their action", () => {
    const table = createTable();
    table.act("begin");
    const victim = table.people("villager")[0]!;
    for (const person of table.people("mafia"))
      choose(table, person, "attack", victim.id);
    table.act("advance");
    table.act("close-stage");
    table.act("advance");
    table.act("close-stage");
    table.act("advance");
    expect(
      table.data.participants.find((person) => person.id === victim.id)?.alive,
    ).toBe(false);
  });
});

describe("Village ballot and completed faction games", () => {
  it("keeps simultaneous targets secret, then publishes a tied ballot with no elimination", () => {
    const table = createTable();
    table.act("begin");
    playNight(table);
    openBallot(table);
    const people = table.data.participants;
    const votes = [1, 0, 0, 0, 1, 1, 0, 1];
    for (const [index, person] of people.entries()) {
      choose(table, person, "vote", people[votes[index]!]!.id);
      expect(table.view().ballot).toBeNull();
      expect(
        table.view().roster.every((entry) => entry.role === undefined),
      ).toBe(true);
    }
    expect(table.state.phase).toBe("locked");
    table.act("advance");
    expect(table.data.stage).toBe("day_result");
    expect(table.view().narrationKey).toBe("tie");
    expect(table.view().announcement).toMatch(/tied/);
    expect(table.view().ballot).toMatchObject({
      eligible: 8,
      needed: 5,
      abstentions: 0,
      tally: [
        { targetId: people[1]!.id, votes: 4 },
        { targetId: people[0]!.id, votes: 4 },
      ],
    });
    expect(table.data.participants.every((person) => person.alive)).toBe(true);
  });

  it("uses all living seats as the majority denominator, not only submitted votes", () => {
    const table = createTable();
    table.act("begin");
    playNight(table);
    openBallot(table);
    const people = table.data.participants;
    for (const person of people.slice(1, 4))
      choose(table, person, "vote", people[0]!.id);
    table.act("close-stage");
    expect(table.view().stageNote).toMatch(/5 missing decisions/);
    table.act("advance");
    expect(table.view().ballot).toMatchObject({
      eligible: 8,
      submitted: 3,
      abstentions: 5,
      needed: 5,
    });
    expect(table.view().announcement).toMatch(
      /No guest received a strict majority/,
    );
    expect(table.data.participants.every((person) => person.alive)).toBe(true);
  });

  it("plays to a village victory, includes eliminated winners, scores exactly once and then finishes", () => {
    const table = createTable();
    table.act("begin");
    const mafia = table.people("mafia");
    const villagers = table.people("villager");
    playNight(table, villagers[0]!.id);
    playDay(table, mafia[0]!.id);
    expect(table.view().narrationKey).toBe("day-result");
    expect(table.view().factionWinner).toBeNull();
    const deadMafia = table.view(mafia[0]!.id, "host").own!;
    expect(deadMafia).toMatchObject({
      role: "mafia",
      alive: false,
      canAct: false,
    });
    expect(deadMafia.partners.map((person) => person.id)).toEqual([
      mafia[1]!.id,
    ]);
    table.act("advance");
    playNight(table, villagers[1]!.id);
    playDay(table, mafia[1]!.id);
    expect(table.state.phase).toBe("reveal");
    expect(table.data.stage).toBe("finished");
    expect(table.view().factionWinner).toBe("village");
    expect(table.view().narrationKey).toBe("village-win");
    expect(
      table.view().roster.every((person) => person.role !== undefined),
    ).toBe(true);
    const winningIds = table.data.participants
      .filter((person) => person.role !== "mafia")
      .map((person) => person.id);
    expect(table.state.scores).toEqual(
      Object.fromEntries(winningIds.map((id) => [id, 1])),
    );
    table.act("reveal");
    table.act("reveal");
    expect(
      Object.values(table.state.scores).reduce((sum, score) => sum + score, 0),
    ).toBe(6);
    expect(() => table.act("advance")).toThrow();
    table.act("next");
    expect(table.state.phase).toBe("results");
    expect(table.view().factionWinner).toBe("village");
    expect(() => table.act("next")).toThrow();
    expect(table.state.scores[villagers[0]!.id]).toBe(1);
    expect(table.state.scores[villagers[1]!.id]).toBe(1);
  });

  it("ends immediately at Mafia parity at dawn, without opening another day or duplicating old scores", () => {
    const table = createTable(6);
    table.act("begin");
    const villagers = table.people("villager");
    playNight(table, villagers[0]!.id);
    playDay(table);
    table.act("advance");
    playNight(table, villagers[1]!.id);
    expect(
      table.data.participants.filter((person) => person.alive),
    ).toHaveLength(4);
    expect(table.state.phase).toBe("reveal");
    expect(table.view().factionWinner).toBe("mafia");
    expect(table.view().narrationKey).toBe("mafia-win");
    const mafia = table.people("mafia");
    expect(table.state.scores).toEqual(
      Object.fromEntries(mafia.map((person) => [person.id, 1])),
    );
    table.act("reveal");
    table.act("next");
    const next = module.create(context(table.players), table.state.used);
    expect(next.scores).toEqual({});
    expect(mafiaStateSchema.parse(next.data).awarded).toBe(false);
  });

  it("ends immediately when a day elimination creates parity and awards eliminated Mafia too", () => {
    const table = createTable();
    table.act("begin");
    const mafia = table.people("mafia");
    const villagers = table.people("villager");
    playNight(table, villagers[0]!.id);
    playDay(table, mafia[0]!.id);
    table.act("advance");
    playNight(table, villagers[1]!.id);
    playDay(table, villagers[2]!.id);
    table.act("advance");
    playNight(table, villagers[3]!.id);
    playDay(table, table.people("doctor")[0]!.id);
    expect(table.state.phase).toBe("reveal");
    expect(table.view().factionWinner).toBe("mafia");
    expect(
      table.data.participants.filter((person) => person.alive),
    ).toHaveLength(2);
    expect(table.state.scores).toEqual(
      Object.fromEntries(mafia.map((person) => [person.id, 1])),
    );
    expect(table.state.scores[mafia[0]!.id]).toBe(1);
  });
});

describe("Mafia command boundaries and restart safety", () => {
  it("rejects self-votes, friendly-fire, wrong roles/stages and duplicate overwrites", () => {
    const table = createTable();
    table.act("begin");
    const [first, second] = table.people("mafia");
    const villager = table.people("villager")[0]!;
    const detective = table.people("detective")[0]!;
    expect(() => choose(table, first!, "attack", first!.id)).toThrow(
      /eligible/,
    );
    expect(() => choose(table, first!, "attack", second!.id)).toThrow(
      /eligible/,
    );
    expect(() => choose(table, villager, "attack", detective.id)).toThrow(
      /role/,
    );
    expect(() => choose(table, detective, "investigate", first!.id)).toThrow(
      /stage/,
    );
    choose(table, first!, "attack", villager.id);
    const original = structuredClone(table.state);
    expect(() => choose(table, first!, "attack", detective.id)).toThrow(
      /already locked/,
    );
    expect(table.state).toEqual(original);
    choose(table, second!, "attack", villager.id);
    expect(() => choose(table, second!, "attack", detective.id)).toThrow(
      /not open/,
    );
    table.act("advance");
    abstain(table, table.people("doctor")[0]!);
    table.act("advance");
    expect(() => choose(table, detective, "investigate", detective.id)).toThrow(
      /eligible/,
    );
    abstain(table, detective);
    table.act("advance");
    openBallot(table);
    expect(() => choose(table, first!, "vote", first!.id)).toThrow(/eligible/);
    choose(table, first!, "vote", second!.id);
    expect(() => abstain(table, first!)).toThrow(/already locked/);
    expect(() => choose(table, second!, "vote", villager.id)).toThrow(
      /eligible/,
    );
  });

  it("rejects dead actors, display actors, pending seats and all non-host moderation", () => {
    const table = createTable();
    const person = table.people("villager")[0]!;
    expect(() => table.act("begin", undefined, person.id, "player")).toThrow(
      /host/,
    );
    table.act("begin");
    const mafia = table.people("mafia")[0]!;
    expect(() =>
      table.act("attack", { day: 1, targetId: person.id }, mafia.id, "display"),
    ).toThrow(/display/);
    table.players.find((entry) => entry.id === mafia.id)!.pending = true;
    expect(() => choose(table, mafia, "attack", person.id)).toThrow(/roster/);
    expect(table.view(mafia.id, "player").own).toBeUndefined();
    table.players.find((entry) => entry.id === mafia.id)!.pending = false;
    for (const command of [
      "advance",
      "close-stage",
      "timeout",
      "reveal",
      "next",
    ])
      expect(() => table.act(command, undefined, person.id, "player")).toThrow(
        /host/,
      );
    playNight(table, person.id);
    openBallot(table);
    expect(() => choose(table, person, "vote", mafia.id)).toThrow(/Eliminated/);
    expect(table.view(person.id, "player").own).toMatchObject({
      alive: false,
      canAct: false,
    });
  });

  it("requires an explicit discussion close, handles empty night-role windows, and blocks early reveal", () => {
    const table = createTable();
    table.act("begin");
    const doctor = table.people("doctor")[0]!;
    playNight(table, doctor.id);
    table.act("advance");
    expect(() => table.act("advance")).toThrow(/complete/i);
    expect(() => table.act("reveal")).toThrow(/won/);
    table.act("timeout");
    expect(table.view().stageNote).toMatch(/Time is up/);
    table.act("advance");
    for (const person of table.data.participants.filter((entry) => entry.alive))
      abstain(table, person);
    table.act("advance");
    table.act("advance");
    for (const person of table.people("mafia")) abstain(table, person);
    table.act("advance");
    expect(table.data.stage).toBe("night_doctor");
    expect(table.state.phase).toBe("locked");
    expect(table.view().expectedCount).toBe(0);
    expect(table.view().stageNote).toMatch(/No living participant/);
    table.act("advance");
    expect(table.data.stage).toBe("night_detective");
  });

  it("parses malformed commands with Zod and never commits invalid state", () => {
    const table = createTable();
    table.act("begin");
    const before = structuredClone(table.state);
    const malformed: GameCommand[] = [
      { type: "attack", data: { targetId: "guest-4" } },
      { type: "attack", data: { day: 1, targetId: 7 } },
      { type: "attack", data: { day: 1, targetId: "" } },
      { type: "abstain", data: { day: 1 } },
      { type: "close-stage", data: { exposeRoles: true } },
      { type: "made-up-command" },
    ];
    for (const command of malformed) {
      expect(() =>
        module.command(table.state, command, context(table.players)),
      ).toThrow();
      expect(table.state).toEqual(before);
    }
    expect(() => table.act("attack", { day: 99, targetId: "guest-4" })).toThrow(
      /earlier day/,
    );
    expect(() => table.act("abstain", { day: 1, stage: "day_vote" })).toThrow(
      /stage/,
    );
    expect(table.state).toEqual(before);
  });

  it("round-trips a partial secret night through JSON and resumes without redealing or exposing keys", () => {
    const table = createTable();
    table.act("begin");
    const mafia = table.people("mafia");
    const victim = table.people("villager")[0]!;
    choose(table, mafia[0]!, "attack", victim.id);
    const assignments = table.data.participants;
    const saved = JSON.stringify(table.state);
    table.state = JSON.parse(saved) as GameState;
    expect(table.state).toEqual(JSON.parse(saved));
    expect(table.data.participants).toEqual(assignments);
    expect(table.view(mafia[0]!.id, "host").own?.submitted).toBe(true);
    expect(table.view(mafia[1]!.id, "player").own?.selection).toBeNull();
    expect(
      table.view().roster.every((person) => person.role === undefined),
    ).toBe(true);
    expect(() => table.act("begin")).toThrow(/already begun/);
    choose(table, mafia[1]!, "attack", victim.id);
    table.act("advance");
    abstain(table, table.people("doctor")[0]!);
    table.act("advance");
    choose(table, table.people("detective")[0]!, "investigate", mafia[0]!.id);
    table.state = JSON.parse(JSON.stringify(table.state)) as GameState;
    expect(table.state.phase).toBe("locked");
    expect(
      table.view(table.people("detective")[0]!.id, "player").own
        ?.investigations,
    ).toHaveLength(1);
    table.act("advance");
    expect(
      table.data.participants.find((person) => person.id === victim.id)?.alive,
    ).toBe(false);
    expect(table.data.participants.map((person) => person.role)).toEqual(
      assignments.map((person) => person.role),
    );
  });

  it("refuses a second Begin even if generic recovery mistakenly changes the phase to briefing", () => {
    const table = createTable();
    table.act("begin");
    table.state.phase = "briefing";
    const before = structuredClone(table.state);
    expect(() => table.act("begin")).toThrow(/Resume its saved stage/);
    expect(table.state).toEqual(before);
  });
});
