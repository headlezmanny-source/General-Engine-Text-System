import { Engine } from "./engine.ts";
import { Foundation, SAVE_LIMIT } from "./foundation.ts";
import { check, decode, canonical, SaveSchema } from "./schema.ts";
import { CONTENT_LIMIT, VERSION } from "./modules.ts";
import { z } from "zod";

export const Compatibility = z.strictObject({
  schema: z.literal(2),
  engine: z.literal(VERSION),
  mode: z.literal("genesis"),
  payload: SaveSchema,
});
export function isBundle(raw: string) {
  return [2, 3].includes(decode(raw, CONTENT_LIMIT)?.schema);
}
// Migration retains GENESIS reservation timing and stable group IDs.
export async function migrateSave(raw: string, save: string) {
  check(!isBundle(raw), "v1 state requires original v1 content", "VERSION");
  const world = await Engine.open(raw, 0, save);
  return canonical({
    schema: 2,
    engine: VERSION,
    mode: "genesis",
    payload: world.snapshot(),
  });
}
export async function openWorld(
  raw: string,
  seed = 42,
  save?: string,
  trace = 96,
  pause?: () => Promise<void>,
) {
  if (isBundle(raw)) return Foundation.open(raw, seed, save, trace, pause);
  if (save !== undefined) {
    const x = decode(save, SAVE_LIMIT);
    if (x?.schema === 2) {
      check(
        x.mode === "genesis" &&
          x.engine === VERSION &&
          Object.keys(x).length === 4 &&
          x.payload?.schema === 1,
        "expected GENESIS compatibility envelope",
        "VERSION",
      );
      save = JSON.stringify(x.payload);
    }
  }
  return Engine.open(raw, seed, save, trace);
}
