import test from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Foundation } from "../packages/core/foundation.ts";
import { openWorld } from "../packages/core/runtime.ts";
import { compile } from "../packages/core/nexus.ts";
const raw = (k) => readFileSync("games/anima/" + k + ".json", "utf8"),
  game = (k = "fantasy") => JSON.parse(raw(k));
const open = (g, answers, seed = 42) =>
  Foundation.open(JSON.stringify(g), seed, undefined, 512, undefined, answers);
const resume = (g, w) => openWorld(JSON.stringify(g), 123, w.save());
for (const [name, field] of [
  ["fantasy", "magic.mp"],
  ["modern", "modern.education"],
  ["horror", "psyche.sanity"],
  ["council", "port.ready"],
]) {
  test(
    name + " form, module composition, repeated restore and independent clock",
    async () => {
      const g = game(name),
        composed = game("base");
      composed.id = name;
      for (const m of g.modules.slice(1))
        composed.modules.push(game("modules/" + m.id));
      assert.deepEqual(g, composed);
      const a = await open(g);
      let b = await open({ ...g, modules: g.modules.toReversed() });
      assert(a.creation.fields.some((f) => f.key === field));
      assert.equal(
        a.creation.fields.some((f) => f.key === "magic.mp"),
        name === "fantasy",
      );
      for (const t of [0, 1, 2, 8, 24, 36, 72, 300]) {
        a.advance(t);
        b.advance(t);
        b = await resume(g, b);
        assert.equal(a.save(), b.save());
        assert.deepEqual(a.inspect(9), b.inspect(9));
      }
      assert.equal(a.stats.world.entries, 1);
    },
  );
}
test("overrides, forward references, aliases, placement, owned equipment and creation events", async () => {
  const g = game(),
    w = await open(g, {
      name: "岑",
      background: "port.visitor",
      values: { "magic.school": "雾", "magic.vow": "回家", "port.skill": 4 },
    });
  const id = w.resolve("$entry"),
    p = w.inspect(id);
  assert.equal(p.place, "port.pier");
  assert.equal(p.bag["port.token"].n, 2);
  assert.equal(w.inspect(1).identity.name, p.identity.name);
  assert.equal(w.inspect(1).values.skill, 5);
  assert(w.inspect(1).bag["port.seal"].worn);
  assert.equal(w.neighbors(1)[0].b, w.resolve("port.guild"));
  assert.equal(p.identity.references["port.sponsor"], 2);
  assert.equal(p.identity.properties["magic.vow"], "回家");
  assert.equal(w.resolve("port.roster#3"), 5);
  assert.equal(w.inspect(1).identity.properties["magic.vow"], "守望");
  w.intent(id, "magic.glow");
  w.advance(2);
  assert.equal(w.inspect(id).identity.properties["magic.mp"], 2);
  assert.equal(w.stats.world.entries, 1);
  assert.equal((await resume(g, w)).save(), w.save());
});
test("bad entry is atomic, guard order and point budget", async () => {
  const g = game();
  let w = await open(g);
  const original = w.save();
  for (const values of [
    { "port.skill": 0 },
    { "port.skill": 6 },
    { "magic.mp": -1 },
    { "magic.school": "ice" },
    { "magic.vow": "hidden" },
    { "port.ready": 1 },
    { "port.tags": ["restricted"] },
    { "other.x": true },
  ]) {
    await assert.rejects(async () => {
      w = await open(g, { values });
    });
    assert.equal(w.save(), original);
  }
  await assert.rejects(open(g, { background: "port.unknown" }), /background/);
  g.entry.creator.require.push({ field: "port.skill", op: "le", value: 0 });
  await assert.rejects(open(g), /constraint/);
});
test("stable stream, weighted profiles and explicit unsatisfiable generator", async () => {
  const g = game(),
    w = await open(g);
  const ids = (x) =>
    x
      .list()
      .slice(2, 8)
      .map((i) => {
        const row = x.inspect(i).identity;
        return {
          ...row,
          properties: Object.fromEntries(
            Object.entries(row.properties).filter(([k]) =>
              k.startsWith("port."),
            ),
          ),
        };
      });
  assert.deepEqual(ids(w), ids(await open(game("base"))));
  assert.notDeepEqual(ids(w), ids(await open(g, undefined, 123)));
  g.modules[0].generators[0].require[0].value = 8;
  await assert.rejects(open(g), /roster#1 unsatisfiable after 12/);
});
test("opt-in bounded rotation reaches tail targets, reads don't rotate", async () => {
  const g = {
    schema: 3,
    id: "crowd",
    profile: "small",
    spread: 1,
    entry: { mode: "observer" },
    modules: [
      {
        id: "m",
        version: "1",
        api: 1,
        capabilities: ["definitions", "actions"],
        budget: 4,
        places: [{ id: "p" }],
        kinds: [
          {
            id: "a",
            place: "m.p",
            control: "utility",
            initial: 1,
            actions: ["m.ask"],
          },
          { id: "b", place: "m.p", initial: 99, fields: { n: 0 } },
        ],
        actions: [
          {
            id: "ask",
            target: "m.b",
            duration: 1,
            effects: [["add", "target.n", 1]],
          },
        ],
      },
    ],
  };
  let w = await open(g);
  assert.equal(w.options(1).length, 16);
  assert.deepEqual(w.options(1), w.options(1));
  w.advance(21);
  w = await resume(g, w);
  w.advance(700);
  assert(w.inspect(100).values.n > 0);
  assert(w.metrics.evaluations <= w.metrics.decisions * 19 + 1);
});
test("party reassign preserves in-flight work, restores autonomous wakes, rejects unauthorized targets", async () => {
  const g = game();
  g.entry = {
    mode: "party",
    initial: ["port.guide"],
    eligible: ["port.member"],
    limit: 2,
  };
  const w = await open(g);
  assert.throws(() => w.assign([1, 1]));
  assert.throws(() => w.assign([2]));
  assert.throws(() => w.assign([1, 3, 4]));
  assert.throws(() => w.intent(3, "magic.glow"), /permission/);
  w.assign([1, 3]);
  w.intent(3, "magic.glow");
  w.assign([4]);
  assert.equal(w.inspect(3).pending.name, "magic.glow");
  assert.equal(w.inspect(1).pending.kind, "wake");
  const b = await resume(g, w);
  w.advance(2);
  b.advance(2);
  assert.equal(w.save(), b.save());
  assert.equal(w.inspect(3).values.mp, 2);
  w.assign([]);
  assert.equal(w.controllers.party.length, 0);
});
for (const mode of ["fixed", "possess", "observer"]) {
  test(mode + " permission and warmup using the exact queue", async () => {
    const g = game();
    g.entry = {
      mode,
      eligible: ["port.member"],
      initial: mode === "observer" ? [] : ["port.guide"],
    };
    g.warmup = 12;
    const w = await open(g);
    assert.equal(w.time, 12);
    assert(w.stats.events > 0);
    if (mode === "possess") {
      w.assign([4]);
      assert.deepEqual(w.controllers.party, [4]);
    } else assert.throws(() => w.assign([4]));
    assert.equal((await resume(g, w)).save(), w.save());
  });
}
for (const next of [false, true])
  test(
    "controlled removal and " + (next ? "successor" : "game over"),
    async () => {
      const g = game();
      g.entry.onLoss = "end";
      if (next) g.entry.successor = "port.guide";
      g.modules[0].events.push({
        id: "gone",
        effects: [
          ["unequip", "actor", "port.seal"],
          ["take", "actor", "port.seal", 1],
          ["remove", "actor"],
        ],
      });
      const w = await open(g);
      w.intent(9, "magic.glow");
      w.schedule("port.gone", 1, 9);
      w.advance(1);
      assert.equal(w.resolve("$entry"), null);
      assert.deepEqual(w.controllers.party, next ? [1] : []);
      assert.equal(w.controllers.ended, !next);
      assert.equal((await resume(g, w)).save(), w.save());
    },
  );
test("accept, decline, cancel and late transaction rollback", async () => {
  const g = game();
  g.modules[0].people[0].values["port.ready"] = false;
  let w = await open(g);
  w.intent(9, "social.ask", 1);
  w.withdraw(9);
  assert.equal(w.inspect(9).pending, null);
  w.intent(9, "social.ask", 1);
  w = await resume(g, w);
  w.advance(2);
  assert(w.stats.world.refusals > 0);
  assert(!w.neighbors(9).some((x) => x.a === 9 && x.b === 1));
  g.modules[0].people[0].values["port.ready"] = true;
  w = await open(g);
  w.intent(9, "social.ask", 1);
  w.advance(2);
  assert(w.neighbors(9).some((x) => x.a === 9 && x.b === 1));
  const x = g.modules.at(-1).interactions[0];
  x.costs = [["add", "actor.mp", -1]];
  g.modules.at(-1).needs.magic = "1";
  x.effects.push(["add", "actor.skill", 100]);
  w = await open(g);
  w.intent(9, "social.ask", 1);
  w.advance(2);
  assert.equal(w.inspect(9).values.mp, 4);
  assert.equal(w.stats.counts["social.ask"], 0);
  assert(!w.neighbors(9).some((x) => x.a === 9 && x.b === 1));
});
test("reject broken resources, capabilities, cycles, collisions, malformed data and hidden dependencies", async () => {
  for (const change of [
    (m) => (m.budget = 1),
    (m) => (m.api = 2),
    (m) => (m.attributes[0].slot = "skill"),
    (m) => (m.attributes[0].id = "school"),
    (m) => (m.capabilities = []),
    (m) => (m.needs = {}),
    (m) => (m.needs.magic = "1"),
    (m) => (m.script = "code"),
    (m) => (m.actions[0].when = "world.entries2"),
    (m) => (m.grants[0].action = "magic.unknown"),
  ]) {
    const g = game();
    change(g.modules[1]);
    await assert.rejects(open(g));
  }
  const g = game("council");
  g.modules = g.modules.filter((m) => m.id !== "law");
  await assert.rejects(open(g), /needs law/);
  g.modules = g.modules.filter((m) => m.id !== "service");
  assert(!(await open(g)).stats.world.opened);
});
test("bad session, forged pending authority, invalid save rows and changed packages", async () => {
  const g = game(),
    w = await open(g);
  w.intent(9, "magic.glow");
  for (const change of [
    (s) => (s.session.party = [2]),
    (s) => (s.session.generator = 2),
    (s) => (s.session.turns[700] = 1),
    (s) => (s.entities[8].values.mp = 100),
    (s) => (s.modules.magic = "2"),
    (s) => (s.entities[8].kind = "port.guild"),
    (s) => (s.session.answers.values = { "magic.mp": 100 }),
    (s) => (s.queue.at(-1).target = 100),
  ]) {
    const s = w.snapshot();
    change(s);
    await assert.rejects(
      Foundation.open(JSON.stringify(g), 0, JSON.stringify(s)),
    );
  }
  g.modules[1].version = "2";
  await assert.rejects(resume(g, w), /VERSION/);
  g.modules.splice(1, 1);
  await assert.rejects(resume(g, w), /VERSION/);
  assert.equal(
    compile(JSON.stringify(g)).spec.fields.some((x) => x.key === "magic.mp"),
    false,
  );
});
test("staged import rejects a bad late row without adopting partial indexes", async () => {
  const g = game("base");
  g.modules[0].kinds[0].initial = 1200;
  let w = await open(g);
  const s = w.snapshot(),
    before = w.save();
  let steps = 0;
  s.entities.at(-1).place = "port.missing";
  await assert.rejects(async () => {
    w = await Foundation.open(
      JSON.stringify(g),
      0,
      JSON.stringify(s),
      0,
      async () => {
        steps++;
        assert.equal(w.time, 0);
      },
    );
  });
  assert(steps >= 2);
  assert.equal(w.save(), before);
});
test("individual autonomy overrides a utility kind without overriding action validation", async () => {
  const g = game();
  g.modules[0].people[0].autonomy = false;
  g.entry = { mode: "possess", eligible: ["port.member"] };
  const w = await open(g);
  assert.equal(w.inspect(1).pending, null);
  w.assign([1]);
  assert.throws(() => w.intent(1, "magic.glow"), /INTENT/);
  w.assign([]);
  w.advance(80);
  assert.equal(w.inspect(1).pending, null);
  assert.equal((await resume(g, w)).save(), w.save());
});
