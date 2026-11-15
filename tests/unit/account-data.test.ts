import { describe, expect, it } from "vitest";
import { exportFileName } from "@/features/profile/data-export";
import { withoutReferences } from "@/features/notifications/inbox";

describe("Download my data", () => {
  it("names the file as the app does, with the Philippine date", () => {
    // 20:30 UTC on Nov 15 is already Nov 16 in Manila.
    expect(exportFileName(new Date("2026-11-15T20:30:00Z"))).toBe("renier-my-data-2026-11-16.json");
    expect(exportFileName(new Date("2026-11-15T01:00:00Z"))).toBe("renier-my-data-2026-11-15.json");
  });
});

describe("notification rows", () => {
  it("take the order reference and id out of the text, as the app does", () => {
    expect(withoutReferences("Order RE-1042 is out for delivery.", ["RE-1042", "order-7"])).toBe(
      "Order is out for delivery.",
    );
    expect(withoutReferences("Booking order-7 confirmed.", [undefined, "order-7"])).toBe(
      "Booking confirmed.",
    );
    expect(withoutReferences("Arriving around 10:25 AM.", ["RE-1042"])).toBe(
      "Arriving around 10:25 AM.",
    );
  });
});
