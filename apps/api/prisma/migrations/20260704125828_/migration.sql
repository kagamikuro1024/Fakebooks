-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "metadata" JSONB;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "external_id" TEXT;
