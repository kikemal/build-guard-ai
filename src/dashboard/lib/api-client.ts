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
  name: string;
  label: string;
  location: string | null;
  floor: number | null;
  zoneName: string | null;
  streamPath: string | null;
  status: "ONLINE" | "OFFLINE" | "UNKNOWN" | "ERROR";
  enabled: boolean;
  isActive: boolean;
  sourceType: "LIVE" | "DEMO";
  lastSeenAt: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  webrtcUrl: string | null;
  whepUrl: string | null;
  hlsUrl: string | null;
  previewHint: "demo" | "live" | "offline";
}

export interface CameraConnectionTest {
  cameraId: string;
  connected: boolean;
  resolution: string | null;
  fps: number | null;
  latencyMs: number | null;
  error: string | null;
  sourceType: "LIVE" | "DEMO";
  status: string;
  ok?: boolean;
}

export interface LiveCameraSummary {
  id: string;
  name: string;
  status: Camera["status"];
  enabled: boolean;
  sourceType: Camera["sourceType"];
  floor: number | null;
  zoneId: string;
  zoneName: string | null;
  lastSeenAt: string | null;
  webrtcUrl: string | null;
  whepUrl?: string | null;
  hlsUrl: string | null;
  previewHint: Camera["previewHint"];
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

export interface ViolationFrame {
  id: string;
  cameraId: string;
  storagePath: string;
  capturedAt: string;
}

export interface Violation {
  id: string;
  projectId: string;
  frameId: string;
  description: string;
  severity: "WARNING" | "CRITICAL";
  status: "OPEN" | "REVIEWING" | "ACKNOWLEDGED" | "DISMISSED" | "RESOLVED";
  swoPath?: string | null;
  detectedAt: string;
  notes?: string | null;
  frame?: ViolationFrame;
  expectedWork?: string | null;
  detectedWork?: string | null;
  confidence?: number | null;
  reason?: string | null;
}

export interface ProjectDashboard {
  project: {
    id: string;
    name: string;
    siteAddress: string;
    startDate: string;
    endDate: string;
    floorPlanUrl?: string | null;
    status: string;
    currentPhase: string;
  };
  summary: {
    tasks_today: number;
    active_zones: number;
    potential_violations: number;
    sequence_compliance: number;
    total_violations: number;
  };
  hot_zone: {
    zone_id: string | null;
    zone_name: string | null;
    floor: string | null;
    current_task: {
      id: string;
      name: string;
      trade: string;
      status: string;
    } | null;
    allowed_work: string[];
    blocked_work: string[];
  };
  zones: Zone[];
  current_tasks: Array<{
    id: string;
    name: string;
    zoneId: string | null;
    zoneName: string;
    trade: string;
    status: string;
    scheduledStart: string;
    scheduledEnd: string;
    dependencies: string[];
  }>;
  recent_inspections: Array<{
    id: string;
    uploadedAt: string;
    zoneName: string;
    detection: { className: string; confidence: number } | null;
    result: string;
    violationId: string | null;
  }>;
  recent_violations: Array<{
    id: string;
    zoneName: string;
    expectedWork: string | null;
    detectedWork: string | null;
    confidence: number | null;
    reason: string;
    displayStatus: string;
    detectedAt: string;
  }>;
  latest_evidence: {
    violationId: string;
    expectedWork: string | null;
    detectedWork: string | null;
    confidence: number | null;
    reason: string;
    zoneName: string;
  } | null;
  live_cameras?: LiveCameraSummary[];
  hot_zone_cameras?: LiveCameraSummary[];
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
