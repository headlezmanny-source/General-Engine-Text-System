import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { sample } from "../packages/lab/load.mjs";
import { Engine } from "../packages/core/engine.ts";
import { digest } from "../packages/core/schema.ts";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  headless: true,
  args: ["--disable-gpu"],
});
const errors = [],
  checks = [];
try {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      offline: true,
      acceptDownloads: true,
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") {
        console.error(m.text());
        errors.push(m.text());
      }
    });
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const $ = (sel) => page.locator(sel);
    await page.goto(new URL("../dist/index.html", import.meta.url).href);
    await $('[data-action="goFarm"]').waitFor();
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + width + ".png",
        fullPage: true,
      });
    async function importJSON(raw, button = "#load") {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        $(button).click(),
      ]);
      await chooser.setFiles({
        name: "input.json",
        mimeType: "application/json",
        buffer: Buffer.from(raw),
      });
    }
    for (const game of ["petri-dish", "relay"]) {
      const raw = sample(game),
        w = await Engine.open(raw),
        key = game === "relay" ? "deploy" : "goFarm";
      if (game === "relay") await $("#games").selectOption("relay");
      const match = async (phase) => {
        const [d] = await Promise.all([
          page.waitForEvent("download"),
          $("#save").click(),
        ]);
        const state = readFileSync(await d.path(), "utf8");
        const a = await digest(JSON.parse(state)),
          b = await w.fingerprint();
        assert.equal(a, b);
        const reload = await Engine.open(raw, 1, state);
        assert.equal(await reload.fingerprint(), b);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        checks.push({ width, game, phase, tick: w.time, hash: a });
      };
      await $('[data-action="' + key + '"]').click();
      w.intent("you:1", key);
      await match("pending");
      await $("#next").click();
      w.advance(w.inspect("you:1").pending.at);
      await match("completed");
      assert.ok((await $("#log").textContent()).includes("you:1"));
      w.advance(w.time + 37);
      await importJSON(w.save());
      await page.waitForFunction(
        (t) => document.getElementById("time").textContent.includes(t),
        String(w.time % 24).padStart(2, "0") + " h",
      );
      await match("Node import");
      await $("#day").click();
      w.advance(w.time + 24);
      await match("resumed");
      await importJSON('{"schema":99}');
      await $("#error").waitFor({ state: "visible" });
      assert.match(await $("#error").textContent(), /VERSION/);
      await match("after failed import");
    }
    const evil = JSON.parse(sample("petri-dish"));
    const tag = '<img src=x onerror="window.pwned=1">';
    evil.manifest.title = tag;
    evil.actions.find((a) => a.id === "goFarm").text = tag;
    await importJSON(JSON.stringify(evil), "#custom");
    await page.waitForFunction(
      (s) => document.querySelector("h1").textContent === s,
      tag,
    );
    await $('[data-action="goFarm"]').click();
    await $("#next").click();
    assert.ok((await $("#log").textContent()).includes(tag));
    assert.equal(await $("img").count(), 0);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        node: process.version,
        chromium: browser.version(),
        checks,
        errors,
        xss: "literal text",
        offline: true,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
