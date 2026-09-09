try {
  const response = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/live`, { signal: AbortSignal.timeout(3000) });
  process.exit(response.ok && (await response.json()).status === "ok" ? 0 : 1);
} catch { process.exit(1); }
