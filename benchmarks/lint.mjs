// Syntax plus architecture checks in addition to formatting and strict core types.
import ts from "typescript";
import { readFileSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
for (const path of readdirSync("packages", { recursive: true }).filter((x) =>
  /\.(ts|mjs)$/.test(x),
)) {
  const file = ts.createSourceFile(
    path,
    readFileSync("packages/" + path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  assert.equal(file.parseDiagnostics.length, 0, path);
  const core = path.startsWith("core");
  function visit(n) {
    const loc = () => path + " " + n.getText(file);
    if (
      ts.isIdentifier(n) &&
      [
        "eval",
        "Function",
        "innerHTML",
        "outerHTML",
        "insertAdjacentHTML",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
      ].includes(n.text)
    )
      assert.fail(loc());
    if (core) {
      if (
        ts.isIdentifier(n) &&
        [
          "Date",
          "performance",
          "document",
          "window",
          "process",
          "globalThis",
          "setTimeout",
          "setInterval",
        ].includes(n.text)
      )
        assert.fail(loc());
      if (
        ts.isPropertyAccessExpression(n) &&
        ["random", "localeCompare"].includes(n.name.text)
      )
        assert.fail(loc());
      if (ts.isImportDeclaration(n))
        assert.ok(
          [
            "zod",
            "./queue.ts",
            "./schema.ts",
            "./modules.ts",
            "./agenda.ts",
            "./foundation.ts",
            "./engine.ts",
            "./state.ts",
            "./nexus.ts",
          ].includes(n.moduleSpecifier.text),
          loc(),
        );
    }
    ts.forEachChild(n, visit);
  }
  visit(file);
}
