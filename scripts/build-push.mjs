import { build } from "esbuild";
import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd());
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};
await build({
  entryPoints: ["src/push/worker.ts"],
  bundle: true,
  minify: true,
  outfile: "public/push/worker.js",
  define: { PUSH_CONFIG: JSON.stringify(config) },
  platform: "browser",
  target: "es2020",
});
