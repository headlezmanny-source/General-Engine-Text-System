import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Foundation } from "../packages/core/foundation.ts";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--disable-gpu"],
});
const checks = [],
  errors = [];
try {
  for (const width of [1366, 390])
    for (const [name, action] of [
      ["fantasy", "magic.glow"],
      ["modern", "social.ask"],
      ["horror", "psyche.study"],
      ["council", "conflict.match"],
    ]) {
      const raw = readFileSync("games/anima/" + name + ".json", "utf8");
      const p = await browser.newPage({
        viewport: { width, height: 880 },
        offline: true,
        acceptDownloads: true,
      });
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      await p.goto(new URL("../dist/index.html", import.meta.url).href);
      await p.locator('[data-action="goFarm"]').waitFor();
      await p.selectOption("#games", name);
      await p.click("#entry summary");
      const answer = {
        name: "<b>北港</b>",
        background: "port.resident",
        values: {},
      };
      await p.fill('[name="name"]', answer.name);
      const spec = (await Foundation.open(raw)).creation;
      for (const f of spec.fields) {
        if (f.showIf) continue;
        answer.values[f.key] = f.default;
      }
      if (name === "fantasy") {
        await p.fill('[name="magic.mp"]', "10");
        await p.click("#create");
        await p.waitForFunction(() =>
          document.querySelector("#error").textContent.includes("budget"),
        );
        await p.fill('[name="magic.mp"]', "3");
        answer.values["magic.mp"] = 3;
        await p.selectOption('[name="magic.school"]', "雾");
        await p.fill('[name="magic.vow"]', "一路顺风");
        answer.values["magic.school"] = "雾";
        answer.values["magic.vow"] = "一路顺风";
      }
      await p.click("#create");
      await p.waitForFunction(() =>
        document.querySelector("#attrs").textContent.includes("<b>北港</b>"),
      );
      const w = await Foundation.open(
        raw,
        42,
        undefined,
        256,
        undefined,
        answer,
      );
      const id = w.controllers.party[0],
        a = w.options(id).find((o) => o.action === action);
      w.intent(id, action, a.target);
      await p
        .locator('[data-action="' + action + '"]')
        .first()
        .click();
      async function match(stage) {
        const [d] = await Promise.all([
          p.waitForEvent("download"),
          p.click("#save"),
        ]);
        const save = readFileSync(await d.path(), "utf8");
        assert.equal(save, w.save());
        checks.push({ name, width, stage, hash: await w.fingerprint() });
        return save;
      }
      const save = await match("pending");
      await p.click("#day");
      await p
        .locator("#file")
        .setInputFiles({
          name: "pending.json",
          mimeType: "application/json",
          buffer: Buffer.from(save),
        });
      await p.waitForFunction(() =>
        document.querySelector("#time").textContent.includes("D001"),
      );
      await p.click("#next");
      w.advance(2);
      await match("resume");
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.close();
    }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      { version: browser.version(), offline: true, errors, checks },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
