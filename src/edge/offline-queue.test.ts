import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  dequeue,
  enqueue,
  markSynced,
  openOfflineDb,
  pendingCount,
} from "@/edge/offline-queue.js";

describe("offline-queue", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enqueues, dequeues, and marks synced", () => {
    const dir = mkdtempSync(join(tmpdir(), "offline-q-"));
    dirs.push(dir);
    const db = openOfflineDb(join(dir, "offline.db"));

    enqueue(db, { cameraId: "c1", zoneId: "z1" });
    enqueue(db, { cameraId: "c2", zoneId: "z2" });
    expect(pendingCount(db)).toBe(2);

    const batch = dequeue(db, 10);
    expect(batch).toHaveLength(2);
    markSynced(db, [batch[0]!.id]);
    expect(pendingCount(db)).toBe(1);
  });
});
