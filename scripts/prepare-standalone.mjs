import { cp } from "node:fs/promises";
import { join } from "node:path";

const standalone = ".next/standalone";
for (const [source, target] of [
  [".next/static", join(standalone, ".next/static")],
  ["public", join(standalone, "public")],
]) {
  await cp(source, target, { recursive: true, force: true });
}
