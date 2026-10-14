import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd());
import { writeFileSync } from "node:fs";
const keys = [
  "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY",
  "NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID",
  ...["API_KEY", "PROJECT_ID", "MESSAGING_SENDER_ID", "APP_ID", "VAPID_KEY"].map(
    (key) => `NEXT_PUBLIC_FIREBASE_${key}`,
  ),
];
writeFileSync(
  "public-config.json",
  JSON.stringify(Object.fromEntries(keys.map((key) => [key, process.env[key] ?? ""]))),
);
