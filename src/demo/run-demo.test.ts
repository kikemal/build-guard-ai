import { describe, expect, it } from "vitest";

import { clearCooldowns, isOnCooldown, startCooldown } from "@/alerts/cooldown.js";

describe("demo reliability helpers", () => {
  it("clears cooldown so demo can re-run immediately", () => {
    startCooldown("zone-demo");
    expect(isOnCooldown("zone-demo")).toBe(true);
    clearCooldowns();
    expect(isOnCooldown("zone-demo")).toBe(false);
  });
});
