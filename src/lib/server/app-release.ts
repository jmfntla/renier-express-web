import "server-only";
import { z } from "zod";
import { serverEnvironment } from "./env";

const releaseSchema = z.object({
  version: z.string().regex(/^[0-9A-Za-z.+-]{1,32}$/),
  sizeBytes: z.number().int().positive(),
});

export type AppRelease = z.infer<typeof releaseSchema>;

/** The newest published Android build, or undefined when none can be offered. */
export async function latestAppRelease(): Promise<AppRelease | undefined> {
  try {
    const { api } = serverEnvironment();
    const response = await fetch(`${api}/download/android/latest.json`, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return undefined;
    return releaseSchema.parse(await response.json());
  } catch {
    return undefined;
  }
}
