import { readFileSync } from "node:fs";
import { validateRuntime } from "./runtime-config.mjs";
// Public browser configuration is fixed when the image is built. Keep server
// validation and the bundled worker on exactly the same values.
Object.assign(process.env, JSON.parse(readFileSync(new URL("../public-config.json", import.meta.url), "utf8")));
try { validateRuntime(process.env); }
catch (error) { console.error(`Startup refused: ${error.message}`); process.exit(1); }
await import("../server.js");
