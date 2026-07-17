-- CreateTable
CREATE TABLE "order_drafts" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "customer_name" TEXT,
    "phone" TEXT,
    "raw_address" TEXT,
    "normalized_address" TEXT,
    "address_validation" JSONB,
    "items" JSONB,
    "total_amount" DECIMAL(15,2),
    "final_confirmation_text" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_drafts_conversation_id_idx" ON "order_drafts"("conversation_id");

-- CreateIndex
CREATE INDEX "order_drafts_status_idx" ON "order_drafts"("status");

-- AddForeignKey
ALTER TABLE "order_drafts" ADD CONSTRAINT "order_drafts_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
