-- AlterTable
ALTER TABLE "violations" ADD COLUMN "notes" TEXT;

-- AlterTable
ALTER TABLE "project_users" ADD COLUMN "phone" TEXT;
ALTER TABLE "project_users" ADD COLUMN "fcm_token" TEXT;
