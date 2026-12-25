-- CreateEnum
CREATE TYPE "BridgeDeviceStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateTable
CREATE TABLE "bridge_pairing_codes" (
    "id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "created_by_admin_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bridge_pairing_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bridge_devices" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "public_key" TEXT NOT NULL,
    "status" "BridgeDeviceStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_admin_id" UUID NOT NULL,
    "registered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bridge_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bridge_request_nonces" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "nonce" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bridge_request_nonces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bridge_pairing_codes_token_hash_key" ON "bridge_pairing_codes"("token_hash");

-- CreateIndex
CREATE INDEX "bridge_pairing_codes_expires_at_idx" ON "bridge_pairing_codes"("expires_at");

-- CreateIndex
CREATE INDEX "bridge_pairing_codes_created_by_admin_id_created_at_idx" ON "bridge_pairing_codes"("created_by_admin_id", "created_at");

-- CreateIndex
CREATE INDEX "bridge_devices_status_registered_at_idx" ON "bridge_devices"("status", "registered_at");

-- CreateIndex
CREATE INDEX "bridge_devices_created_by_admin_id_idx" ON "bridge_devices"("created_by_admin_id");

-- CreateIndex
CREATE INDEX "bridge_request_nonces_expires_at_idx" ON "bridge_request_nonces"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "bridge_request_nonces_device_id_nonce_key" ON "bridge_request_nonces"("device_id", "nonce");

-- AddForeignKey
ALTER TABLE "bridge_pairing_codes" ADD CONSTRAINT "bridge_pairing_codes_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_devices" ADD CONSTRAINT "bridge_devices_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bridge_request_nonces" ADD CONSTRAINT "bridge_request_nonces_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "bridge_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
