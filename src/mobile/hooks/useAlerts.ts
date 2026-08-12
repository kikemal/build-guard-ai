import { useCallback, useEffect, useState } from "react";

import { mobileFetch } from "@/services/api";

export interface MobileViolation {
  id: string;
  description: string;
  severity: string;
  status: string;
  detectedAt: string;
  swoPath?: string | null;
}

/**
 * Loads today's open violations for a project.
 * @param projectId - Project id
 */
export function useAlerts(projectId: string) {
  const [items, setItems] = useState<MobileViolation[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const page = await mobileFetch<{ items: MobileViolation[] }>(
        `/projects/${projectId}/violations?status=OPEN`
      );
      setItems(page.items);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { items, loading, refresh };
}
