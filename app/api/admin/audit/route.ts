
import { NextRequest, NextResponse } from "next/server";
import {
  AuditSeverity,
  Prisma,
} from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SEVERITIES = ["INFO", "WARNING", "CRITICAL"] as const;

function parseDate(value: string | null, endOfDay = false) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  if (endOfDay) {
    date.setHours(23, 59, 59, 999);
  } else {
    date.setHours(0, 0, 0, 0);
  }

  return date;
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);

  if (!auth.ok) return auth.response;

  try {
    const params = request.nextUrl.searchParams;

    const pageValue = Number(params.get("page") ?? "1");
    const limitValue = Number(params.get("limit") ?? "20");

    const page = Number.isInteger(pageValue)
      ? Math.max(1, pageValue)
      : 1;

    const limit = Number.isInteger(limitValue)
      ? Math.min(100, Math.max(1, limitValue))
      : 20;

    const search = (params.get("search") ?? "").trim().slice(0, 120);
    const severityValue = params.get("severity") ?? "ALL";
    const entityType = (params.get("entityType") ?? "").trim().slice(0, 80);
    const adminId = (params.get("adminId") ?? "").trim();
    const fromValue = params.get("from");
    const toValue = params.get("to");

    if (
      severityValue !== "ALL" &&
      !SEVERITIES.includes(severityValue as (typeof SEVERITIES)[number])
    ) {
      return NextResponse.json(
        { error: "Invalid audit severity." },
        { status: 400 },
      );
    }

    const from = parseDate(fromValue);
    const to = parseDate(toValue, true);

    if (fromValue && !from) {
      return NextResponse.json(
        { error: "Invalid start date." },
        { status: 400 },
      );
    }

    if (toValue && !to) {
      return NextResponse.json(
        { error: "Invalid end date." },
        { status: 400 },
      );
    }

    if (from && to && from > to) {
      return NextResponse.json(
        { error: "Start date must not be after end date." },
        { status: 400 },
      );
    }

    const baseWhere: Prisma.AuditLogWhereInput = {
      ...(entityType ? { entityType } : {}),
      ...(adminId ? { adminId } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              {
                action: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              {
                entityType: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              {
                entityId: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              {
                admin: {
                  is: {
                    email: {
                      contains: search,
                      mode: "insensitive",
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const where: Prisma.AuditLogWhereInput = {
      ...baseWhere,
      ...(severityValue !== "ALL"
        ? { severity: severityValue as AuditSeverity }
        : {}),
    };

    const skip = (page - 1) * limit;

    const [
      logs,
      total,
      infoCount,
      warningCount,
      criticalCount,
      admins,
      entityTypes,
    ] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          admin: {
            select: {
              id: true,
              email: true,
              role: true,
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
      prisma.auditLog.count({
        where: { ...baseWhere, severity: AuditSeverity.INFO },
      }),
      prisma.auditLog.count({
        where: { ...baseWhere, severity: AuditSeverity.WARNING },
      }),
      prisma.auditLog.count({
        where: { ...baseWhere, severity: AuditSeverity.CRITICAL },
      }),
      prisma.adminUser.findMany({
        where: { auditLogs: { some: {} } },
        select: {
          id: true,
          email: true,
        },
        orderBy: { email: "asc" },
      }),
      prisma.auditLog.findMany({
        distinct: ["entityType"],
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);

    return NextResponse.json(
      {
        logs,
        summary: {
          total: infoCount + warningCount + criticalCount,
          info: infoCount,
          warning: warningCount,
          critical: criticalCount,
        },
        filters: {
          admins,
          entityTypes: entityTypes.map((item) => item.entityType),
        },
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Admin audit log query failed:", error);

    return NextResponse.json(
      { error: "Unable to load audit logs." },
      { status: 500 },
    );
  }
}
