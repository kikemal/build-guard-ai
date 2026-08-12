"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch, type Violation } from "@/lib/api-client";

/**
 * Loads project violations with optional status filter.
 * @param projectId - Project id
 * @param status - Optional status filter
 */
export function useViolations(projectId: string, status?: string) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  const qs = params.toString();

  return useQuery({
    queryKey: ["violations", projectId, status ?? "all"],
    queryFn: () =>
      apiFetch<{ items: Violation[]; nextCursor: string | null }>(
        `/projects/${projectId}/violations${qs ? `?${qs}` : ""}`
      ),
    enabled: Boolean(projectId),
  });
}

/**
 * Acknowledges a violation via the API.
 * @param projectId - Project id
 */
export function useAcknowledgeViolation(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (violationId: string) =>
      apiFetch<Violation>(
        `/projects/${projectId}/violations/${violationId}/acknowledge`,
        { method: "POST", body: JSON.stringify({}) }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["violations", projectId] });
      void qc.invalidateQueries({ queryKey: ["stats", projectId] });
    },
  });
}
