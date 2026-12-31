import test from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Foundation } from "../packages/core/foundation.ts";
const read = (k) =>
  JSON.parse(readFileSync("games/anima/" + k + ".json", "utf8"));
test("a content-only qualification, retry, pending registration, and gated service", async () => {
  const g = read("base"),
    base = JSON.stringify(g);
  g.modules.push(read("modules/academy"));
  const raw = JSON.stringify(g);
  let w = await Foundation.open(raw, 42, undefined, 512);
  const id = w.resolve("$entry"),
    guide = w.resolve("port.guide");
  assert.throws(() => w.intent(id, "academy.consult"), /INTENT/);
  w.intent(id, "academy.defend", guide);
  w.advance(3);
  assert.equal(w.inspect(id).values.skill, 3);
  assert.equal(w.inspect(id).identity.properties["academy.qualified"], false);
  w.advance(15);
  w.intent(id, "academy.defend", guide);
  w.advance(18);
  assert.equal(w.inspect(id).identity.properties["academy.qualified"], true);
  const original = w;
  w = await Foundation.open(raw, 0, w.save());
  const before = w.stats.world.certificates;
  w.advance(19);
  original.advance(19);
  assert.equal(w.save(), original.save());
  assert(w.stats.world.certificates > before);
  assert(
    original
      .history()
      .some(
        (x) => x.name === "academy.register" && x.actor === id && x.time === 19,
      ),
  );
  w.intent(id, "academy.consult");
  w.advance(25);
  assert.equal(w.inspect(id).last, "academy.consult");
  assert(!("certificates" in (await Foundation.open(base)).stats.world));
  await assert.rejects(Foundation.open(base, 0, w.save()), /VERSION/);
  g.modules[1].budget--;
  await assert.rejects(Foundation.open(JSON.stringify(g)), /definition budget/);
});
