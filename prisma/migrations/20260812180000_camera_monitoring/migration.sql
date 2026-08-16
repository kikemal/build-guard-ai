-- CreateEnum
CREATE TYPE "CameraStatus" AS ENUM ('ONLINE', 'OFFLINE', 'UNKNOWN', 'ERROR');

-- CreateEnum
CREATE TYPE "CameraSourceType" AS ENUM ('LIVE', 'DEMO');

-- AlterTable
ALTER TABLE "cameras" ADD COLUMN "location" TEXT,
ADD COLUMN "floor" INTEGER,
ADD COLUMN "stream_path" TEXT,
ADD COLUMN "status" "CameraStatus" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "source_type" "CameraSourceType" NOT NULL DEFAULT 'LIVE',
ADD COLUMN "last_seen_at" TIMESTAMP(3),
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "cameras_project_id_label_key" ON "cameras"("project_id", "label");

-- CreateIndex
CREATE INDEX "cameras_project_id_idx" ON "cameras"("project_id");

-- CreateIndex
CREATE INDEX "cameras_zone_id_idx" ON "cameras"("zone_id");

-- CreateIndex
CREATE INDEX "cameras_status_idx" ON "cameras"("status");
