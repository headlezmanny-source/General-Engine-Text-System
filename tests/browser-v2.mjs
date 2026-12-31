import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Foundation } from "../packages/core/foundation.ts";
import { migrateSave } from "../packages/core/runtime.ts";
import { sample } from "../packages/lab/load.mjs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--disable-gpu"],
});
const checks = [],
  errors = [];
try {
  for (const width of [1366, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: 880 },
      offline: true,
      acceptDownloads: true,
    });
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const sel = (s) => p.locator(s);
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    await sel('[data-action="goFarm"]').waitFor();
    async function upload(raw, button = "#load") {
      const [f] = await Promise.all([
        p.waitForEvent("filechooser"),
        sel(button).click(),
      ]);
      await f.setFiles({
        name: "x.json",
        mimeType: "application/json",
        buffer: Buffer.from(raw),
      });
    }
    const download = async () => {
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        sel("#save").click(),
      ]);
      return readFileSync(await d.path(), "utf8");
    };
    await upload(
      await migrateSave(
        sample(),
        readFileSync("tests/fixtures/genesis.save.txt", "utf8"),
      ),
    );
    await p.waitForFunction(() =>
      document.getElementById("time").textContent.includes("D011"),
    );
    assert.equal(JSON.parse(await download()).clock, 240);
    for (const name of ["hospital", "settlement", "expedition"]) {
      const raw = readFileSync("games/foundation/" + name + ".json", "utf8"),
        w = await Foundation.open(raw);
      await sel("#games").selectOption(name);
      await p.waitForFunction(
        (n) => document.getElementById("title").textContent === n,
        name,
      );
      async function match(phase) {
        const s = await download();
        assert.equal(s, w.save());
        const copy = await Foundation.open(raw, 0, s);
        assert.equal(await copy.fingerprint(), await w.fingerprint());
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        checks.push({
          width,
          name,
          phase,
          time: w.time,
          hash: await copy.fingerprint(),
        });
      }
      if (name === "expedition") {
        await sel('[data-action="trek.fit"]').click();
        w.intent(1, "trek.fit");
        await match("pending");
        await sel("#next").click();
        w.advance(2);
      }
      await sel("#day").click();
      w.advance(w.time + 24);
      await match("day");
      w.advance(240);
      await upload(w.save());
      await p.waitForFunction(() =>
        document.getElementById("time").textContent.includes("D011"),
      );
      await sel("#day").click();
      w.advance(264);
      await match("resumed");
      const broken = w.snapshot();
      broken.modules = {};
      await upload(JSON.stringify(broken));
      await sel("#error").waitFor({ state: "visible" });
      await match("invalid import retained state");
    }
    const mod = JSON.parse(
      readFileSync("games/foundation/settlement.json", "utf8"),
    );
    mod.modules.find((m) => m.id === "port").kinds[1].control = "manual";
    mod.modules.find((m) => m.id === "port").actions[0].label =
      '<img src=x onerror="window.pwned=1">';
    const raw = JSON.stringify(mod);
    await upload(raw, "#custom");
    await sel('[data-action="port.hire"]').first().click();
    await sel("#next").click();
    const w = await Foundation.open(raw);
    w.intent(3, "port.hire", 1);
    w.advance(3);
    assert.equal(await download(), w.save());
    assert.equal(await sel("img").count(), 0);
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        chromium: browser.version(),
        node: process.version,
        checks,
        errors,
        offline: true,
        manualTarget: true,
        migrated: true,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
