export const CONSTRUCTION_CLASSES: Record<number, string> = {
  0: "person",
  39: "bottle",
  80: "rebar",
  81: "concrete_pour",
  82: "electrical_conduit",
  83: "plumbing_pipe",
  84: "drywall_panel",
  85: "scaffolding",
  86: "formwork",
  87: "masonry_block",
};

export const CLASS_TO_TRADE: Record<string, string> = {
  rebar: "CONCRETE",
  concrete_pour: "CONCRETE",
  electrical_conduit: "ELECTRICAL",
  plumbing_pipe: "PLUMBING",
  drywall_panel: "DRYWALL",
  scaffolding: "GENERAL",
  formwork: "CONCRETE",
  masonry_block: "MASONRY",
};

/**
 * Resolves a class id to a human-readable name.
 * @param classId - Model class index
 * @returns Class name or unknown_<id>
 */
export function classNameForId(classId: number): string {
  return CONSTRUCTION_CLASSES[classId] ?? `unknown_${classId}`;
}
