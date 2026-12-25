
import { NextRequest, NextResponse } from "next/server";
import { AdminRole, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/admin";
import {
  hashAdminPassword,
  validateAdminPassword,
} from "@/lib/auth/passwords";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE_DEFAULT = 20;
const PAGE_SIZE_MAX = 50;

function getIpAddress(request: NextRequest) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    null
  );
}

function isAdminRole(value: unknown): value is AdminRole {
  return (
    typeof value === "string" &&
    Object.values(AdminRole).includes(value as AdminRole)
  );
}

function isPrismaError(
  error: unknown,
  code: string,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === code
  );
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") ?? "").trim();
    const roleParam = searchParams.get("role") ?? "ALL";
    const statusParam = searchParams.get("status") ?? "ALL";

    const pageValue = Number(searchParams.get("page") ?? "1");
    const limitValue = Number(
      searchParams.get("limit") ?? String(PAGE_SIZE_DEFAULT),
    );

    const page =
      Number.isFinite(pageValue) && pageValue > 0
        ? Math.floor(pageValue)
        : 1;

    const limit =
      Number.isFinite(limitValue) && limitValue > 0
        ? Math.min(Math.floor(limitValue), PAGE_SIZE_MAX)
        : PAGE_SIZE_DEFAULT;

    const role = isAdminRole(roleParam) ? roleParam : null;
    const isActive =
      statusParam === "ACTIVE"
        ? true
        : statusParam === "INACTIVE"
          ? false
          : undefined;

    const where: Prisma.AdminUserWhereInput = {
      ...(role ? { role } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search
        ? {
            OR: [
              {
                email: {
                  contains: search,
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    };

    const [total, admins] = await prisma.$transaction([
      prisma.adminUser.count({ where }),
      prisma.adminUser.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          twoFactorEnabled: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    const [activeCount, inactiveCount, ownerCount] = await Promise.all([
      prisma.adminUser.count({ where: { isActive: true } }),
      prisma.adminUser.count({ where: { isActive: false } }),
      prisma.adminUser.count({
        where: { role: "OWNER", isActive: true },
      }),
    ]);

    return NextResponse.json({
      admins,
      stats: {
        total: activeCount + inactiveCount,
        active: activeCount,
        inactive: inactiveCount,
        owners: ownerCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin users directory error:", error);
    return NextResponse.json(
      { error: "Unable to load admin users." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string" ? body.password : "";

    const role = body.role;

    if (
      !email ||
      email.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 },
      );
    }

    if (!isAdminRole(role)) {
      return NextResponse.json(
        { error: "Select a valid admin role." },
        { status: 400 },
      );
    }

    try {
      validateAdminPassword(password);
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Invalid password.",
        },
        { status: 400 },
      );
    }

    const passwordHash = await hashAdminPassword(password);
    const ipAddress = getIpAddress(request);

    const admin = await prisma.$transaction(async (tx) => {
      const created = await tx.adminUser.create({
        data: {
          email,
          passwordHash,
          role,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          twoFactorEnabled: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: auth.admin.id,
          action: "ADMIN_USER_CREATED",
          entityType: "ADMIN_USER",
          entityId: created.id,
          severity: "WARNING",
          ipAddress,
          details: {
            email: created.email,
            role: created.role,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      { ok: true, admin },
      { status: 201 },
    );
  } catch (error) {
    if (isPrismaError(error, "P2002")) {
      return NextResponse.json(
        { error: "An admin account with this email already exists." },
        { status: 409 },
      );
    }

    console.error("Admin user creation error:", error);
    return NextResponse.json(
      { error: "Unable to create admin account." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(["OWNER"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    const adminId =
      typeof body.adminId === "string" ? body.adminId : "";

    const action =
      typeof body.action === "string" ? body.action : "";

    if (!adminId || !["UPDATE_ROLE", "DEACTIVATE"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid admin management request." },
        { status: 400 },
      );
    }

    if (adminId === auth.admin.id) {
      return NextResponse.json(
        { error: "You cannot change or deactivate your own account." },
        { status: 403 },
      );
    }

    const target = await prisma.adminUser.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: "Admin account not found." },
        { status: 404 },
      );
    }

    if (!target.isActive && action === "DEACTIVATE") {
      return NextResponse.json(
        { error: "This admin account is already inactive." },
        { status: 409 },
      );
    }

    if (action === "UPDATE_ROLE" && !isAdminRole(body.role)) {
      return NextResponse.json(
        { error: "Select a valid admin role." },
        { status: 400 },
      );
    }

    const ipAddress = getIpAddress(request);

    const updated = await prisma.$transaction(
      async (tx) => {
        if (
          action === "DEACTIVATE" ||
          (action === "UPDATE_ROLE" && body.role !== target.role)
        ) {
          if (
            target.role === "OWNER" &&
            (action === "DEACTIVATE" || body.role !== "OWNER")
          ) {
            const activeOwners = await tx.adminUser.count({
              where: {
                role: "OWNER",
                isActive: true,
              },
            });

            if (activeOwners <= 1) {
              throw new Error("LAST_ACTIVE_OWNER");
            }
          }
        }

        const result =
          action === "DEACTIVATE"
            ? await tx.adminUser.update({
                where: { id: adminId },
                data: { isActive: false },
                select: {
                  id: true,
                  email: true,
                  role: true,
                  isActive: true,
                  twoFactorEnabled: true,
                  createdAt: true,
                  updatedAt: true,
                },
              })
            : await tx.adminUser.update({
                where: { id: adminId },
                data: { role: body.role as AdminRole },
                select: {
                  id: true,
                  email: true,
                  role: true,
                  isActive: true,
                  twoFactorEnabled: true,
                  createdAt: true,
                  updatedAt: true,
                },
              });

        await tx.adminSession.updateMany({
          where: {
            adminId,
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            adminId: auth.admin.id,
            action:
              action === "DEACTIVATE"
                ? "ADMIN_USER_DEACTIVATED"
                : "ADMIN_USER_ROLE_UPDATED",
            entityType: "ADMIN_USER",
            entityId: adminId,
            severity: "WARNING",
            ipAddress,
            details: {
              email: target.email,
              previousRole: target.role,
              newRole: result.role,
              previousIsActive: target.isActive,
              newIsActive: result.isActive,
            },
          },
        });

        return result;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return NextResponse.json({
      ok: true,
      admin: updated,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "LAST_ACTIVE_OWNER") {
      return NextResponse.json(
        { error: "You cannot remove or demote the last active Owner." },
        { status: 409 },
      );
    }

    console.error("Admin user update error:", error);
    return NextResponse.json(
      { error: "Unable to update admin account." },
      { status: 500 },
    );
  }
}
