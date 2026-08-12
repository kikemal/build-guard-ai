import { describe, expect, it } from "vitest";

/**
 * Pure org isolation check used by API layering.
 */
function canAccessProject(
  projectOrgId: string,
  requesterOrgId: string
): boolean {
  return projectOrgId === requesterOrgId;
}

describe("multi-org isolation", () => {
  it("denies cross-org project access", () => {
    expect(canAccessProject("orgA", "orgA")).toBe(true);
    expect(canAccessProject("orgA", "orgB")).toBe(false);
  });
});
