import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export interface OfflineViolation {
  id: string;
  payload: string;
  capturedAt: string;
  synced: number;
}

export interface OfflineDb {
  path: string;
  rows: OfflineViolation[];
}

/**
 * Opens (or creates) a JSON-backed offline queue.
 * Uses a portable file store so edge nodes boot without native SQLite bindings.
 * On Jetson, the same API can be backed by better-sqlite3 if preferred.
 * @param dbPath - Path to queue file (`.db` or `.json`)
 * @returns Offline database handle
 */
export function openOfflineDb(dbPath: string): OfflineDb {
  mkdirSync(dirname(dbPath), { recursive: true });
  const path = dbPath.endsWith(".json") ? dbPath : `${dbPath}.json`;
  if (!existsSync(path)) {
    writeFileSync(path, JSON.stringify({ rows: [] }, null, 2));
  }
  const parsed = JSON.parse(readFileSync(path, "utf8")) as {
    rows?: OfflineViolation[];
  };
  return { path, rows: parsed.rows ?? [] };
}

function persist(db: OfflineDb): void {
  writeFileSync(db.path, JSON.stringify({ rows: db.rows }, null, 2));
}

/**
 * Enqueues a violation payload for later cloud sync.
 * @param db - Offline database
 * @param payload - Serializable violation + frame data
 */
export function enqueue(db: OfflineDb, payload: Record<string, unknown>): void {
  db.rows.push({
    id: randomUUID(),
    payload: JSON.stringify(payload),
    capturedAt: new Date().toISOString(),
    synced: 0,
  });
  persist(db);
}

/**
 * Loads unsynced violations up to a limit.
 * @param db - Offline database
 * @param limit - Max rows
 * @returns Pending offline violations
 */
export function dequeue(db: OfflineDb, limit: number): OfflineViolation[] {
  return db.rows.filter((row) => row.synced === 0).slice(0, limit);
}

/**
 * Marks offline violations as synced.
 * @param db - Offline database
 * @param ids - Violation row ids
 */
export function markSynced(db: OfflineDb, ids: string[]): void {
  const idSet = new Set(ids);
  for (const row of db.rows) {
    if (idSet.has(row.id)) row.synced = 1;
  }
  persist(db);
}

/**
 * Counts pending (unsynced) offline violations.
 * @param db - Offline database
 * @returns Pending count
 */
export function pendingCount(db: OfflineDb): number {
  return db.rows.filter((row) => row.synced === 0).length;
}
