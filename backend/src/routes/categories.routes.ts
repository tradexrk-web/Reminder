import { Router, Request, Response } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate, authorize } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

const categorySchema = z.object({
  name: z.string().min(1, "Category name is required").max(60),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a valid hex code (e.g. #3B82F6)")
    .default("#3B82F6"),
  description: z.string().max(255).optional().nullable(),
});

router.get("/", authenticate, async (_req: Request, res: Response) => {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { reminders: true, emailTemplates: true },
      },
    },
  });

  return sendSuccess(res, categories);
});

router.post(
  "/",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(categorySchema),
  async (req: Request, res: Response) => {
    const { name, color, description } = req.body;
    const existing = await prisma.category.findUnique({ where: { name } });
    if (existing) {
      return sendError(res, "Category with this name already exists", 409);
    }

    const created = await prisma.category.create({
      data: { name, color, description: description ?? null },
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "CATEGORY_CREATED",
      entityType: "Category",
      entityId: created.id,
      details: { name: created.name, color: created.color },
      ipAddress: req.ip,
    });

    return sendSuccess(res, created, "Category created", 201);
  }
);

router.patch(
  "/:id",
  authenticate,
  authorize(RoleName.ADMIN),
  validateBody(categorySchema.partial()),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, "Category not found", 404);
    }

    const updated = await prisma.category.update({
      where: { id },
      data: req.body,
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "CATEGORY_UPDATED",
      entityType: "Category",
      entityId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Category updated");
  }
);

router.delete(
  "/:id",
  authenticate,
  authorize(RoleName.ADMIN),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, "Category not found", 404);
    }

    await prisma.category.delete({ where: { id } });

    await recordAuditLog({
      userId: req.user!.id,
      action: "CATEGORY_DELETED",
      entityType: "Category",
      entityId: id,
      details: { name: existing.name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, null, "Category deleted");
  }
);

export default router;
