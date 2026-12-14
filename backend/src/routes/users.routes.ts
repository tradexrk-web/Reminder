import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate, authorize } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

const createUserSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.nativeEnum(RoleName).default(RoleName.USER),
  timezone: z.string().default("UTC"),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.nativeEnum(RoleName).optional(),
  isActive: z.boolean().optional(),
  timezone: z.string().optional(),
});

// List users (all authenticated users can list active team members for assignment dropdowns;
// Admin/Manager see full details)
router.get("/", authenticate, async (req: Request, res: Response) => {
  const isAdminOrManager =
    req.user!.role === RoleName.ADMIN || req.user!.role === RoleName.MANAGER;

  const users = await prisma.user.findMany({
    where: isAdminOrManager ? undefined : { isActive: true },
    include: { role: true },
    orderBy: { name: "asc" },
  });

  const formatted = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role.name,
    timezone: u.timezone,
    isActive: u.isActive,
    createdAt: u.createdAt,
  }));

  return sendSuccess(res, formatted);
});

router.post(
  "/",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(createUserSchema),
  async (req: Request, res: Response) => {
    const { name, email, password, role, timezone } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      return sendError(res, "A user with this email already exists", 409);
    }

    const roleRecord = await prisma.role.findUnique({ where: { name: role } });
    if (!roleRecord) {
      return sendError(res, "Invalid role", 400);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        roleId: roleRecord.id,
        timezone,
      },
      include: { role: true },
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      details: { email: created.email, role: created.role.name },
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role.name,
        timezone: created.timezone,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
      "User created successfully",
      201
    );
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(updateUserSchema),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const { name, role, isActive, timezone } = req.body;

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, "User not found", 404);
    }

    let roleId: string | undefined;
    if (role) {
      const roleRecord = await prisma.role.findUnique({ where: { name: role } });
      if (!roleRecord) return sendError(res, "Invalid role", 400);
      roleId = roleRecord.id;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(roleId !== undefined ? { roleId } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(timezone !== undefined ? { timezone } : {}),
      },
      include: { role: true },
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      details: { role: updated.role.name, isActive: updated.isActive },
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role.name,
      timezone: updated.timezone,
      isActive: updated.isActive,
      createdAt: updated.createdAt,
    });
  }
);

export default router;
