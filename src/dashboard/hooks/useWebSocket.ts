"use client";

import { useEffect } from "react";

import { getSocket, subscribeProject } from "@/lib/socket";
import type { Violation } from "@/lib/api-client";
import { useFloorPlanStore } from "@/hooks/useFloorPlanStore";

/**
 * Subscribes to project WebSocket events and updates local store/toasts.
 * @param projectId - Project id
 */
export function useWebSocket(projectId: string): void {
  const pushViolation = useFloorPlanStore((s) => s.pushViolation);
  const setToast = useFloorPlanStore((s) => s.setToast);

  useEffect(() => {
    if (!projectId) return;
    const socket = getSocket();
    subscribeProject(projectId);

    const onViolation = (payload: {
      violation: Violation;
      zone?: { name?: string } | null;
    }) => {
      pushViolation(payload.violation);
      const zoneName = payload.zone?.name ?? "Zone";
      const trade =
        payload.violation.description.match(/^([A-Z_]+) work/)?.[1] ??
        "UNKNOWN";
      setToast(`${zoneName} — ${trade} work detected out of sequence`);
      if (payload.violation.severity === "CRITICAL") {
        document.body.classList.add("violation-flash");
        window.setTimeout(() => {
          document.body.classList.remove("violation-flash");
        }, 4000);
      }
      window.setTimeout(() => setToast(null), 8000);
    };

    socket.on("violation:new", onViolation);
    return () => {
      socket.off("violation:new", onViolation);
    };
  }, [projectId, pushViolation, setToast]);
}
