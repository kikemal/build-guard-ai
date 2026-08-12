import { afterEach, describe, expect, it } from "vitest";

import {
  clearCooldowns,
  isOnCooldown,
  startCooldown,
} from "@/alerts/cooldown.js";

describe("cooldown", () => {
  afterEach(() => {
    clearCooldowns();
    delete process.env.ALERT_COOLDOWN_MINUTES;
  });

  it("suppresses alerts inside the cooldown window", () => {
    process.env.ALERT_COOLDOWN_MINUTES = "30";
    expect(isOnCooldown("z1")).toBe(false);
    startCooldown("z1");
    expect(isOnCooldown("z1")).toBe(true);
  });
});
