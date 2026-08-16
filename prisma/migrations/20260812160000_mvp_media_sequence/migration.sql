-- AlterEnum TaskStatus
ALTER TYPE "TaskStatus" ADD VALUE IF NOT EXISTS 'NOT_STARTED';
ALTER TYPE "TaskStatus" ADD VALUE IF NOT EXISTS 'READY';

-- DependencyType
DO $$ BEGIN
  CREATE TYPE "DependencyType" AS ENUM ('FINISH_TO_START', 'START_TO_START', 'FINISH_TO_FINISH');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "task_dependencies"
  ADD COLUMN IF NOT EXISTS "dependency_type" "DependencyType" NOT NULL DEFAULT 'FINISH_TO_START';

-- Violation enums
DO $$ BEGIN
  CREATE TYPE "ViolationType" AS ENUM ('OUT_OF_SEQUENCE', 'BLOCKED_TASK', 'UNAUTHORIZED_WORK', 'UNKNOWN_ACTIVITY');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TYPE "ViolationStatus" ADD VALUE IF NOT EXISTS 'REVIEWING';
ALTER TYPE "ViolationStatus" ADD VALUE IF NOT EXISTS 'DISMISSED';

DO $$ BEGIN
  CREATE TYPE "MediaProcessStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'COMPLETED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Media
CREATE TABLE IF NOT EXISTS "media" (
  "id" TEXT NOT NULL,
  "project_id" TEXT NOT NULL,
  "zone_id" TEXT,
  "task_id" TEXT,
  "file_path" TEXT NOT NULL,
  "media_type" TEXT NOT NULL,
  "captured_at" TIMESTAMP(3),
  "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processing_status" "MediaProcessStatus" NOT NULL DEFAULT 'UPLOADED',
  CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "media_project_id_idx" ON "media"("project_id");
CREATE INDEX IF NOT EXISTS "media_zone_id_idx" ON "media"("zone_id");
CREATE INDEX IF NOT EXISTS "media_processing_status_idx" ON "media"("processing_status");

-- Detections
CREATE TABLE IF NOT EXISTS "detections" (
  "id" TEXT NOT NULL,
  "media_id" TEXT NOT NULL,
  "class_name" TEXT NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL,
  "x1" DOUBLE PRECISION NOT NULL,
  "y1" DOUBLE PRECISION NOT NULL,
  "x2" DOUBLE PRECISION NOT NULL,
  "y2" DOUBLE PRECISION NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "detections_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "detections_media_id_idx" ON "detections"("media_id");

-- Violation columns
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "media_id" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "zone_id" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "expected_work" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "detected_work" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "reason" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "confidence" DOUBLE PRECISION;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "violation_type" "ViolationType" NOT NULL DEFAULT 'OUT_OF_SEQUENCE';
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "evidence_path" TEXT;
ALTER TABLE "violations" ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "violations_project_id_idx" ON "violations"("project_id");
CREATE INDEX IF NOT EXISTS "violations_zone_id_idx" ON "violations"("zone_id");
CREATE INDEX IF NOT EXISTS "violations_status_idx" ON "violations"("status");
CREATE INDEX IF NOT EXISTS "violations_detected_at_idx" ON "violations"("detected_at");

-- FKs (idempotent-ish)
DO $$ BEGIN
  ALTER TABLE "media" ADD CONSTRAINT "media_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "media" ADD CONSTRAINT "media_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "media" ADD CONSTRAINT "media_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "detections" ADD CONSTRAINT "detections_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "violations" ADD CONSTRAINT "violations_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "violations" ADD CONSTRAINT "violations_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
