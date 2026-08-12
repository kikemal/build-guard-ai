import { create } from "zustand";

import type { HotZoneRow, Violation } from "@/lib/api-client";

interface FloorPlanStore {
  activeZoneId: string | null;
  setActiveZone: (id: string | null) => void;
  hotZones: HotZoneRow[];
  setHotZones: (zones: HotZoneRow[]) => void;
  violations: Violation[];
  setViolations: (violations: Violation[]) => void;
  pushViolation: (violation: Violation) => void;
  toast: string | null;
  setToast: (message: string | null) => void;
}

export const useFloorPlanStore = create<FloorPlanStore>((set) => ({
  activeZoneId: null,
  setActiveZone: (id) => set({ activeZoneId: id }),
  hotZones: [],
  setHotZones: (hotZones) => set({ hotZones }),
  violations: [],
  setViolations: (violations) => set({ violations }),
  pushViolation: (violation) =>
    set((state) => ({
      violations: [violation, ...state.violations.filter((v) => v.id !== violation.id)],
    })),
  toast: null,
  setToast: (toast) => set({ toast }),
}));
