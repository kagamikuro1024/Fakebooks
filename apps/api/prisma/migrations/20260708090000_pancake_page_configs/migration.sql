-- CreateTable
CREATE TABLE "pancake_page_configs" (
    "id" TEXT NOT NULL,
    "page_id" TEXT NOT NULL,
    "page_name" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "access_token" TEXT,
    "page_access_token" TEXT,
    "channel_name" TEXT NOT NULL DEFAULT 'pancake',
    "product_code" TEXT,
    "product" JSONB,
    "need_assistance_tag_id" TEXT,
    "need_assistance_tag_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pancake_page_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pancake_page_configs_page_id_key" ON "pancake_page_configs"("page_id");
