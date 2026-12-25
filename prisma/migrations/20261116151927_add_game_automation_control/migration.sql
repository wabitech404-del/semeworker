-- CreateTable
CREATE TABLE "game_automation_control" (
    "id" VARCHAR(20) NOT NULL DEFAULT 'global',
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_admin_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "game_automation_control_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "game_automation_control" ADD CONSTRAINT "game_automation_control_updated_by_admin_id_fkey" FOREIGN KEY ("updated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
