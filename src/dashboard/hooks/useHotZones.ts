"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch, type HotZoneRow } from "@/lib/api-client";

/**
 * Loads today's hot zones for a project.
 * @param projectId - Project id
 */
export function useHotZones(projectId: string) {
  return useQuery({
    queryKey: ["hot-zones", projectId],
    queryFn: () =>
      apiFetch<{ date: string; items: HotZoneRow[] }>(
        `/projects/${projectId}/hot-zones`
      ),
    enabled: Boolean(projectId),
  });
}
