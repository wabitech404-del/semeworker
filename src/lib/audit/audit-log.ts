
import "server-only";

import {
  AuditSeverity,
  type Prisma,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type AuditDatabase = Prisma.TransactionClient;

export interface WriteAuditLogInput {
  adminId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  severity?: AuditSeverity;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

const SENSITIVE_KEY_PATTERN =
  /password|passphrase|otp|totp|secret|token|authorization|cookie|credential|accountnumber|account_number|encrypted|rawpayload|raw_payload/i;

function sanitizeAuditValue(
  value: unknown,
  depth = 0,
): Prisma.InputJsonValue | null {
  if (depth > 6) return "[MAX_DEPTH]";

  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      sanitizeAuditValue(item, depth + 1),
    );
  }

  if (typeof value === "object") {
    const output: Record<string, Prisma.InputJsonValue | null> = {};

    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = "[REDACTED]";
        continue;
      }

      output[key] = sanitizeAuditValue(item, depth + 1);
    }

    return output;
  }

  return String(value);
}

function safeText(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  if (!value) return null;
  return value.trim().slice(0, maxLength) || null;
}

/**
 * Write an administrative audit record.
 *
 * Pass a Prisma transaction client when the audit entry must be committed
 * atomically with the business operation.
 */
export async function writeAuditLog(
  input: WriteAuditLogInput,
  tx?: AuditDatabase,
) {
  const action = safeText(input.action, 120);
  const entityType = safeText(input.entityType, 80);

  if (!action || !entityType) {
    throw new Error("Audit action and entity type are required.");
  }

  const client = tx ?? prisma;
  const details = input.details
    ? (sanitizeAuditValue(input.details) as Prisma.InputJsonValue)
    : undefined;

  return client.auditLog.create({
    data: {
      adminId: input.adminId ?? null,
      action,
      entityType,
      entityId: safeText(input.entityId, 80),
      severity: input.severity ?? AuditSeverity.INFO,
      ipAddress: safeText(input.ipAddress, 64),
      ...(details !== undefined ? { details } : {}),
    },
  });
}
