"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch, type Project } from "@/lib/api-client";

/**
 * Loads a project (with zones/cameras/tasks) from the API.
 * @param projectId - Project id
 */
export function useProject(projectId: string) {
  return useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiFetch<Project>(`/projects/${projectId}`),
    enabled: Boolean(projectId),
  });
}

/**
 * Lists all projects.
 */
export function useProjects() {
  return useQuery({
    queryKey: ["projects"],
    queryFn: () =>
      apiFetch<{ items: Project[]; nextCursor: string | null }>("/projects"),
  });
}
