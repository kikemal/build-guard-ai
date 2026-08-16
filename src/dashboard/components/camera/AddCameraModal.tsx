"use client";

import { useState, type FormEvent } from "react";

import type { CameraConnectionTest, Zone } from "@/lib/api-client";
import { apiFetch } from "@/lib/api-client";

interface AddCameraModalProps {
  projectId: string;
  zones: Zone[];
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

/**
 * Professional add-camera modal with server-side connection test.
 */
export function AddCameraModal({
  projectId,
  zones,
  open,
  onClose,
  onCreated,
}: AddCameraModalProps) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [floor, setFloor] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [rtspUrl, setRtspUrl] = useState("demo://fixtures/demo/violation-drywall.jpg");
  const [sourceType, setSourceType] = useState<"DEMO" | "LIVE">("DEMO");
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (!name.trim() || !zoneId || !rtspUrl.trim()) {
        throw new Error("Name, zone, and RTSP/demo URL are required");
      }
      if (
        sourceType === "LIVE" &&
        !/^rtsps?:\/\//i.test(rtspUrl.trim())
      ) {
        throw new Error("LIVE cameras require an rtsp:// or rtsps:// URL");
      }
      await apiFetch(`/projects/${projectId}/cameras`, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          location: location.trim() || null,
          floor: floor ? Number(floor) : null,
          zoneId,
          rtspUrl: rtspUrl.trim(),
          sourceType,
        }),
      });
      onCreated();
      onClose();
      setName("");
      setLocation("");
      setFloor("");
      setZoneId("");
      setTestResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add camera");
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    setError(null);
    setTestResult(null);
    setBusy(true);
    try {
      if (!rtspUrl.trim()) {
        throw new Error("Enter a camera source URL to test");
      }
      const result = await apiFetch<CameraConnectionTest>(`/cameras/probe`, {
        method: "POST",
        body: JSON.stringify({
          rtspUrl: rtspUrl.trim(),
          sourceType,
        }),
      });
      setTestResult(
        result.connected
          ? `Connected${result.resolution ? ` · ${result.resolution}` : ""}${
              result.latencyMs != null ? ` · ${result.latencyMs}ms` : ""
            } · ${result.sourceType}`
          : result.error ?? "Connection failed"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="w-full max-w-lg space-y-4 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-surface)] p-6 shadow-2xl"
      >
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Add Camera</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            RTSP credentials stay on the server. Prefer DEMO mode for demos
            without a physical IP camera.
          </p>
        </div>

        <label className="block space-y-1 text-sm">
          <span>Camera Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            placeholder="Camera 01"
          />
        </label>

        <label className="block space-y-1 text-sm">
          <span>Location</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            placeholder="Floor 4 corridor"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>Floor</span>
            <input
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              type="number"
              className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
              placeholder="4"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Zone</span>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              required
              className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
            >
              <option value="">Select zone</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} (Floor {z.floor})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-sm">
          <span>Source type</span>
          <select
            value={sourceType}
            onChange={(e) => {
              const next = e.target.value as "DEMO" | "LIVE";
              setSourceType(next);
              if (next === "DEMO") {
                setRtspUrl("demo://fixtures/demo/violation-drywall.jpg");
              } else if (rtspUrl.startsWith("demo://")) {
                setRtspUrl("rtsp://");
              }
            }}
            className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2"
          >
            <option value="DEMO">DEMO (no physical camera)</option>
            <option value="LIVE">LIVE RTSP</option>
          </select>
        </label>

        <label className="block space-y-1 text-sm">
          <span>{sourceType === "DEMO" ? "Demo source" : "RTSP URL"}</span>
          <input
            value={rtspUrl}
            onChange={(e) => setRtspUrl(e.target.value)}
            required
            className="w-full rounded-md border border-[var(--bg-border)] bg-[var(--bg-base)] px-3 py-2 font-mono text-xs"
            placeholder={
              sourceType === "DEMO"
                ? "demo://fixtures/demo/violation-drywall.jpg"
                : "rtsp://user:pass@host:554/stream"
            }
          />
        </label>

        {error ? (
          <p className="text-sm text-[var(--violation)]">{error}</p>
        ) : null}
        {testResult ? (
          <p className="text-sm text-slate-300">{testResult}</p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleTest()}
            className="rounded-md border border-[var(--bg-border)] px-3 py-2 text-sm"
          >
            Test Connection
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black"
          >
            Add Camera
          </button>
        </div>
      </form>
    </div>
  );
}
