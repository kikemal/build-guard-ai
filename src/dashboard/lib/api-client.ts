const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Typed fetch wrapper for the construction enforcement API.
 * @param path - API path beginning with /
 * @param init - fetch init
 * @returns Parsed JSON
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let code = "http_error";
    let message = response.statusText;
    try {
      const body = (await response.json()) as {
        code?: string;
        message?: string;
      };
      code = body.code ?? code;
      message = body.message ?? message;
    } catch {
      // ignore
    }
    throw new ApiError(response.status, code, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export interface Project {
  id: string;
  name: string;
  siteAddress: string;
  startDate: string;
  endDate: string;
  floorPlanUrl?: string | null;
  zones?: Zone[];
  cameras?: Camera[];
  tasks?: Task[];
}

export interface Zone {
  id: string;
  projectId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floor: number;
}

export interface Camera {
  id: string;
  projectId: string;
  zoneId: string;
  rtspUrl: string;
  label: string;
  isActive: boolean;
}

export interface Task {
  id: string;
  externalId: string;
  name: string;
  tradeType: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: string;
  zoneId?: string | null;
}

export interface Violation {
  id: string;
  projectId: string;
  frameId: string;
  description: string;
  severity: "WARNING" | "CRITICAL";
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
  swoPath?: string | null;
  detectedAt: string;
  notes?: string | null;
}

export interface ProjectStats {
  totalViolations: number;
  openViolations: number;
  violationsByTrade: Record<string, number>;
  violationsThisWeek: number;
  camerasOnline: number;
  hotZoneCount: number;
}

export interface HotZoneRow {
  id: string;
  zoneId: string;
  date: string;
  isActive: boolean;
  zone: Zone;
}

export { API_BASE };
