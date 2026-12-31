import { matches } from "../core/nexus.ts";
import fantasy from "../../games/anima/fantasy.json";
import modern from "../../games/anima/modern.json";
import horror from "../../games/anima/horror.json";
import council from "../../games/anima/council.json";
import { openWorld } from "../core/runtime.ts";
import { Foundation, SAVE_LIMIT } from "../core/foundation.ts";
import { CONTENT_LIMIT } from "../core/modules.ts";
import settlement from "../../games/foundation/settlement.json";
import hospital from "../../games/foundation/hospital.json";
import expedition from "../../games/foundation/expedition.json";
import { readPackage, check } from "../core/schema.ts";
import petri from "../../games/petri-dish.json";
import relay from "../../games/relay.json";
const $ = (id) => document.getElementById(id);
const games = new Map(
  [petri, relay].map((g) => [g.manifest.id, JSON.stringify(g)]),
);
for (const g of [
  settlement,
  hospital,
  expedition,
  fantasy,
  modern,
  horror,
  council,
])
  games.set(g.id, JSON.stringify(g));
let game,
  w,
  source,
  you,
  loading = false,
  packageMode = false;
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = String(text);
  return el;
}
function fields(target, obj) {
  $(target).replaceChildren(
    ...Object.entries(obj).map(([k, v]) => {
      const row = node("div", k);
      row.className = "field";
      row.append(node("b", v));
      return row;
    }),
  );
}
const place = (id) => game.locations.find((l) => l.id === id).label;
const stamp = (t) =>
  "D" +
  String(Math.floor(t / game.day) + 1).padStart(3, "0") +
  " / " +
  String(t % game.day).padStart(2, "0") +
  " h";
function inspect() {
  const id = $("who").value;
  if (!id) return $("inspect").replaceChildren();
  if (w instanceof Foundation) {
    const e = w.inspect(Number(id));
    fields("inspect", describe(e));
    return;
  }
  const e = w.inspect(id);
  fields("inspect", {
    位置: place(e.at),
    行动: e.pending?.action ?? "—",
    ...e.values,
  });
}
function describe(e) {
  return {
    ...(e.identity
      ? { 名称: e.identity.name ?? e.kind, ...e.identity.properties }
      : {}),
    类型: e.kind,
    位置: e.place,
    行动: e.pending?.name || "—",
    ...e.values,
    ...Object.fromEntries(
      Object.entries(e.bag).map(([key, o]) => [
        key,
        (o.worn ? "已装备 " : "") + (o.serial ? "#" + o.serial : o.n),
      ]),
    ),
  };
}
function renderFoundation() {
  const stats = w.stats,
    ids = w.list(200),
    before = $("who").value;
  you = w.controllers
    ? w.controllers.party.includes(you)
      ? you
      : w.controllers.party[0]
    : game.manual.size
      ? w.list(10000).find((id) => game.manual.has(w.inspect(id).kind))
      : null;
  const e = you ? w.inspect(you) : null;
  $("who").replaceChildren(
    ...ids
      .filter((id) => id !== you)
      .map((id) => new Option(id + " · " + w.inspect(id).kind, id)),
  );
  if (ids.includes(Number(before)) && Number(before) !== you)
    $("who").value = before;
  $("plate").textContent =
    "WORLD / " + game.manifest.id + " · " + stats.population + " ENTITIES";
  $("location").textContent = e?.place ?? "观察模式";
  $("time").textContent = stamp(w.time);
  $("events").textContent = stats.events + " EVENTS";
  $("next").disabled = !e?.pending;
  $("requirements").hidden = true;
  fields("attrs", e ? describe(e) : { 模式: "自主模拟" });
  fields("world", {
    ...stats.world,
    关系数: stats.edges,
    失败数: stats.failures,
  });
  $("actions").replaceChildren();
  if (w.controllers) {
    for (const id of w.controllers.party)
      if (id !== you) {
        const b = node("button", "切换到 #" + id);
        b.onclick = () =>
          guard(() => {
            you = id;
            render();
          });
        $("actions").append(b);
      }
    if (
      ["possess", "party"].includes(w.controllers.mode) &&
      !w.controllers.ended
    ) {
      const ids = node("input", "");
      ids.placeholder = "角色 ID，以逗号分隔";
      ids.value = w.controllers.party.join(",");
      const b = node("button", "接管选定角色");
      b.onclick = () =>
        guard(() => {
          w.assign(ids.value.trim() ? ids.value.split(",").map(Number) : []);
          render();
        });
      $("actions").append(ids, b);
    }
    if (e?.pending) {
      const b = node("button", "撤销行动");
      b.onclick = () =>
        guard(() => {
          w.withdraw(you);
          render();
        });
      $("actions").append(b);
    }
    if (w.controllers.ended) $("actions").append(node("p", "角色控制已结束。"));
  }
  if (e?.pending)
    $("actions").append(
      node("p", e.pending.name + " · 还需 " + (e.pending.at - w.time) + " 时"),
    );
  else if (e)
    for (const a of w.options(you)) {
      const b = node("button", a.label + (a.target ? " → #" + a.target : ""));
      b.dataset.action = a.action;
      b.append(node("span", a.duration + " h"));
      b.onclick = () =>
        guard(() => {
          w.intent(you, a.action, a.target);
          render();
        });
      $("actions").append(b);
    }
  if (!$("actions").childElementCount)
    $("actions").append(node("p", "推进时间，观察独立事件和自主行动。"));
  $("log").replaceChildren(
    ...w
      .history()
      .reverse()
      .slice(0, 10)
      .map((t) =>
        node(
          "p",
          stamp(t.time) +
            " · " +
            t.kind +
            " " +
            t.name +
            " #" +
            t.actor +
            (t.target ? " → #" + t.target : "") +
            " " +
            (t.changes.join(" / ") || t.detail),
        ),
      ),
  );
  inspect();
}
function render() {
  if (w instanceof Foundation) return renderFoundation();
  const e = you && w.inspect(you),
    stats = w.stats;
  $("location").textContent = e ? place(e.at) : "观察模式";
  $("time").textContent = stamp(w.time);
  $("events").textContent = stats.events + " EVENTS";
  $("next").disabled = !e?.pending;
  fields("attrs", e?.values ?? {});
  fields("world", stats.world);
  $("actions").replaceChildren();
  $("requirements").hidden = !e;
  $("why").replaceChildren();
  if (e)
    for (const opt of w.options(you)) {
      const a = game.actions.find((a) => a.id === opt.action);
      const info = [];
      if (a.at.length) info.push(a.at.map(place).join(" / "));
      if (a.peers) info.push("同处至少 " + a.peers + " 人同行");
      for (const [k, op, v] of a.when)
        info.push(
          k +
            " " +
            { ge: "≥", le: "≤", eq: "=", lt: "<", gt: ">" }[op] +
            " " +
            v,
        );
      for (const [k, v] of Object.entries(a.cost))
        info.push("消耗 " + k + " × " + v);
      if (opt.reason === "cooldown")
        info.push("冷却至 " + stamp(e.ready[a.id]));
      if (a.to) info.push("需有相邻路线");
      const row = node(
        "p",
        (opt.reason ? "· " : "✓ ") +
          a.label +
          "　" +
          (info.join("，") || "无额外条件"),
      );
      $("why").append(row);
    }
  if (e?.pending) {
    const a = game.actions.find((x) => x.id === e.pending.action);
    $("actions").append(
      node("p", a.label + " · 还需 " + (e.pending.at - w.time) + " 时"),
    );
  } else if (e)
    for (const a of w.options(you).filter((a) => !a.reason)) {
      const b = node("button", a.label);
      b.dataset.action = a.action;
      b.append(node("span", a.duration + " h ↗"));
      b.onclick = () =>
        guard(() => {
          w.intent(you, a.action);
          render();
        });
      $("actions").append(b);
    }
  if (!$("actions").childElementCount)
    $("actions").append(node("p", "暂无可选行动，可以推进时间。"));
  const log = w
    .history()
    .filter((r) => r.text)
    .reverse();
  const rows = log.slice(0, 9);
  const personal = log.find((r) => r.actor === you);
  if (personal && !rows.includes(personal)) rows.unshift(personal);
  $("log").replaceChildren(
    ...rows.map((r) => {
      const p = node("p", r.text);
      p.prepend(node("span", stamp(r.time)));
      if (r.actor === you) p.className = "mine";
      return p;
    }),
  );
  if (!rows.length)
    $("log").append(
      node("p", "时间已暂停。选择行动后推进时间，查看世界的变化。"),
    );
  inspect();
}
function creation(spec, previous) {
  const root = $("entry");
  root.replaceChildren();
  root.hidden = !spec;
  if (!spec) return;
  const panel = node("details", ""),
    summary = node(
      "summary",
      "创建角色 · 新开局（可分配 " + spec.budget + " 点）",
    );
  panel.append(summary);
  root.append(panel);
  const controls = [];
  function add(key, label, value, choices, type, desc) {
    const row = node("label", label + " "),
      input = node(choices ? "select" : "input", "");
    if (choices) for (const v of choices) input.add(new Option(v, v));
    else input.type = type;
    input.name = key;
    input.value = String(value);
    row.append(input);
    if (desc) row.append(node("small", desc));
    panel.append(row);
    return { row, input };
  }
  const name = add(
    "name",
    "名称",
    previous?.name ?? spec.name,
    null,
    "text",
  ).input;
  const bg = spec.backgrounds.length
    ? add(
        "background",
        "背景",
        previous?.background ?? spec.backgrounds[0],
        spec.backgrounds,
      ).input
    : null;
  for (const f of spec.fields) {
    const { row, input } = add(
      f.key,
      f.label + (f.cost ? " ×" + f.cost : ""),
      previous?.values?.[f.key] ?? f.default,
      f.options ?? (f.type === "boolean" ? ["true", "false"] : null),
      f.type === "int" ? "number" : "text",
      f.description,
    );
    if (f.min != null) input.min = String(f.min);
    if (f.max != null) input.max = String(f.max);
    controls.push({ row, input, f });
  }
  const points = node("small", "");
  const read = () => {
    const values = {};
    let cost = 0;
    for (const { row, input, f } of controls) {
      row.hidden =
        !!f.showIf &&
        (!Object.hasOwn(values, f.showIf.field) || !matches(f.showIf, values));
      if (row.hidden) continue;
      values[f.key] =
        f.type === "int"
          ? Number(input.value)
          : f.type === "boolean"
            ? input.value === "true"
            : f.type === "tags"
              ? input.value.split(",").filter(Boolean)
              : input.value;
      if (f.cost) cost += f.cost * (values[f.key] - f.min);
    }
    points.textContent = cost + " / " + spec.budget + " 点";
    return {
      name: name.value,
      ...(bg ? { background: bg.value } : {}),
      values,
    };
  };
  panel.oninput = read;
  read();
  const b = node("button", "创建并重新开始");
  b.id = "create";
  b.onclick = () => guard(() => load(source, undefined, read()));
  panel.append(points, b);
}
async function load(raw, save, answers) {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  const next = answers
    ? await Foundation.open(raw, 42, undefined, 256, pause, answers)
    : await openWorld(raw, 42, save, 256, pause);
  creation(
    next.creation,
    next.creation
      ? (answers ?? (save ? JSON.parse(save).session.answers : null))
      : null,
  );
  if (next instanceof Foundation) {
    const bundle = JSON.parse(raw);
    const manual = new Set(
      bundle.modules.flatMap((m) =>
        (m.kinds ?? [])
          .filter((k) => k.control === "manual")
          .map((k) => m.id + "." + k.id),
      ),
    );
    game = { manifest: { id: bundle.id }, manual, day: next.day };
    w = next;
    source = raw;
    $("title").textContent = bundle.id;
    $("intro").textContent = bundle.modules
      .map((m) => m.id + " @ " + m.version)
      .join(" · ");
    render();
    return;
  }
  const g = readPackage(raw);
  source = raw;
  game = g;
  w = next;
  const manual = g.groups.find((p) => p.controller === "manual");
  you = manual ? manual.id + ":1" : null;
  $("title").textContent = g.manifest.title;
  $("intro").textContent = g.manifest.intro;
  $("plate").textContent =
    "WORLD / " +
    g.manifest.id.toUpperCase() +
    "　·　" +
    w.stats.population +
    " ENTITIES";
  $("who").replaceChildren(
    ...w
      .snapshot()
      .entities.filter((e) => e.id !== you)
      .slice(0, 200)
      .map((e) => new Option(e.id, e.id)),
  );
  render();
}
async function guard(fn) {
  if (loading) return;
  loading = true;
  $("error").textContent = "";
  try {
    await fn();
  } catch (e) {
    $("error").textContent = e.message;
  } finally {
    loading = false;
  }
}
$("games").onchange = () => guard(() => load(games.get($("games").value)));
$("who").onchange = inspect;
$("reset").onclick = () => guard(() => load(source));
for (const key of ["day", "hour", "next"])
  $(key).onclick = () =>
    guard(() => {
      try {
        w.advance(
          key === "next"
            ? w.inspect(you).pending.at
            : w.time + (key === "day" ? w.day : 1),
          100000,
        );
      } finally {
        render();
      }
    });
$("save").onclick = () =>
  guard(() => {
    const a = node("a", "");
    a.download = game.manifest.id + ".save.json";
    a.href = URL.createObjectURL(
      new Blob([w.save()], { type: "application/json" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
for (const k of ["load", "custom"])
  $(k).onclick = () => {
    packageMode = k === "custom";
    $("file").click();
  };
$("file").onchange = () =>
  guard(async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    check(file.size <= (packageMode ? CONTENT_LIMIT : SAVE_LIMIT), "文件过大");
    const raw = await file.text();
    if (packageMode) {
      await load(raw);
      $("games").selectedIndex = -1;
    } else await load(source, raw);
  });
guard(() => load(games.get("petri-dish")));
