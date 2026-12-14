import { Router, Request, Response } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { sendError, sendSuccess } from "../utils/apiResponse";
import { recordAuditLog } from "../services/audit.service";

const router = Router();

const templateSchema = z.object({
  name: z.string().min(1, "Template name is required").max(120),
  description: z.string().max(500).optional().nullable(),
  subject: z.string().min(1, "Subject is required").max(255),
  body: z.string().min(1, "Email body is required"),
  categoryId: z.string().uuid().optional().nullable(),
});

router.get("/", authenticate, async (req: Request, res: Response) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const categoryId =
    typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;

  const templates = await prisma.emailTemplate.findMany({
    where: {
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
              { subject: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return sendSuccess(res, templates);
});

router.get("/:id", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const template = await prisma.emailTemplate.findUnique({
    where: { id },
    include: {
      category: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!template) {
    return sendError(res, "Template not found", 404);
  }
  return sendSuccess(res, template);
});

router.post(
  "/",
  authenticate,
  validateBody(templateSchema),
  async (req: Request, res: Response) => {
    const { name, description, subject, body, categoryId } = req.body;

    const created = await prisma.emailTemplate.create({
      data: {
        name,
        description: description ?? null,
        subject,
        body,
        categoryId: categoryId ?? null,
        createdById: req.user!.id,
      },
      include: {
        category: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "TEMPLATE_CREATED",
      entityType: "EmailTemplate",
      entityId: created.id,
      details: { name: created.name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, created, "Template created", 201);
  }
);

router.patch(
  "/:id",
  authenticate,
  validateBody(templateSchema.partial()),
  async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const existing = await prisma.emailTemplate.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, "Template not found", 404);
    }

    if (
      existing.createdById !== req.user!.id &&
      req.user!.role !== RoleName.ADMIN
    ) {
      return sendError(res, "You can only edit your own templates", 403);
    }

    const updated = await prisma.emailTemplate.update({
      where: { id },
      data: req.body,
      include: {
        category: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: "TEMPLATE_UPDATED",
      entityType: "EmailTemplate",
      entityId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Template updated");
  }
);

router.post("/:id/duplicate", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.emailTemplate.findUnique({ where: { id } });
  if (!existing) {
    return sendError(res, "Template not found", 404);
  }

  const duplicated = await prisma.emailTemplate.create({
    data: {
      name: `${existing.name} (Copy)`,
      description: existing.description,
      subject: existing.subject,
      body: existing.body,
      categoryId: existing.categoryId,
      createdById: req.user!.id,
    },
    include: {
      category: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  return sendSuccess(res, duplicated, "Template duplicated", 201);
});

router.delete("/:id", authenticate, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.emailTemplate.findUnique({ where: { id } });
  if (!existing) {
    return sendError(res, "Template not found", 404);
  }

  if (
    existing.createdById !== req.user!.id &&
    req.user!.role !== RoleName.ADMIN
  ) {
    return sendError(res, "You can only delete your own templates", 403);
  }

  await prisma.emailTemplate.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.id,
    action: "TEMPLATE_DELETED",
    entityType: "EmailTemplate",
    entityId: id,
    details: { name: existing.name },
    ipAddress: req.ip,
  });

  return sendSuccess(res, null, "Template deleted");
});

export default router;
