export const budgets = Object.freeze({ lcpMs: 2500, cls: 0.1, interactionMs: 200 });

export function navigationMetrics(result) {
  const audits = result?.audits ?? {};
  return {
    lcpMs: audits["largest-contentful-paint"]?.numericValue,
    cls: audits["cumulative-layout-shift"]?.numericValue,
    // TBT is a diagnostic; it is not INP and is never used to pass INP.
    tbtMs: audits["total-blocking-time"]?.numericValue,
  };
}

export function navigationFailures(metrics) {
  return [
    ["LCP", metrics.lcpMs, budgets.lcpMs],
    ["CLS", metrics.cls, budgets.cls],
  ]
    .filter(
      ([name, value, limit]) =>
        !Number.isFinite(value) || value < 0 || (name === "LCP" && value === 0) || value >= limit,
    )
    .map(([name, value, limit]) => `${name}: ${value ?? "missing"}; must be below ${limit}`);
}

export function interactionFailures(samples, interactionCount = 0) {
  if (!samples.length && !(interactionCount > 0))
    return ["No Event Timing interaction samples or interaction count were recorded."];
  return samples
    .filter(
      (sample) => !Number.isFinite(sample.duration) || sample.duration >= budgets.interactionMs,
    )
    .map(
      (sample) => `${sample.name}: ${sample.duration}; must be below ${budgets.interactionMs} ms`,
    );
}
